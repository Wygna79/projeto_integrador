from datetime import date, timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..config import settings
from ..database import get_db
from ..models import Lote, MovimentacaoEstoque, Produto, Usuario
from ..schemas import AlertaValidade, MovimentacaoIn, MovimentacaoOut, ProdutoOut
from ..security import TODOS, exigir_perfil
from ..services import buscar_do_estabelecimento, movimentar_estoque
from .produtos import produto_para_saida

router = APIRouter(prefix="/estoque", tags=["Estoque"])


def mov_para_saida(m: MovimentacaoEstoque) -> MovimentacaoOut:
    out = MovimentacaoOut.model_validate(m)
    out.produto_nome = m.produto.nome if m.produto else None
    out.usuario_nome = m.usuario.nome if m.usuario else None
    return out


@router.post("/movimentacoes", response_model=MovimentacaoOut, status_code=201,
             summary="Registrar entrada, saída ou ajuste de estoque")
def movimentar(dados: MovimentacaoIn, db: Session = Depends(get_db),
               usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    """
    - **entrada**: soma ao estoque (pode criar um lote com validade)
    - **saida**: retira do estoque (perda, consumo, vencido...)
    - **ajuste**: define a quantidade exata após uma contagem
    """
    produto = buscar_do_estabelecimento(db, Produto, dados.produto_id, usuario, "Produto")
    if dados.tipo == "entrada" and dados.preco_compra is not None:
        produto.preco_compra = dados.preco_compra
    mov = movimentar_estoque(db, produto, dados.tipo, dados.quantidade, usuario, dados.motivo,
                             codigo_lote=dados.codigo_lote, data_validade=dados.data_validade)
    db.commit()
    db.refresh(mov)
    return mov_para_saida(mov)


@router.get("/movimentacoes", response_model=list[MovimentacaoOut], summary="Histórico de movimentações")
def historico(
    produto_id: int | None = None,
    tipo: str | None = Query(None, pattern="^(entrada|saida|ajuste)$"),
    inicio: date | None = None,
    fim: date | None = None,
    limite: int = Query(200, le=1000),
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(exigir_perfil(*TODOS)),
):
    q = (select(MovimentacaoEstoque)
         .options(selectinload(MovimentacaoEstoque.produto), selectinload(MovimentacaoEstoque.usuario))
         .where(MovimentacaoEstoque.estabelecimento_id == usuario.estabelecimento_id)
         .order_by(MovimentacaoEstoque.criado_em.desc()).limit(limite))
    if produto_id:
        q = q.where(MovimentacaoEstoque.produto_id == produto_id)
    if tipo:
        q = q.where(MovimentacaoEstoque.tipo == tipo)
    if inicio:
        q = q.where(MovimentacaoEstoque.criado_em >= inicio)
    if fim:
        q = q.where(MovimentacaoEstoque.criado_em < fim + timedelta(days=1))
    return [mov_para_saida(m) for m in db.scalars(q).all()]


@router.get("/alertas/estoque-baixo", response_model=list[ProdutoOut])
def estoque_baixo(db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    q = (select(Produto)
         .options(selectinload(Produto.categoria), selectinload(Produto.fornecedor), selectinload(Produto.lotes))
         .where(Produto.estabelecimento_id == usuario.estabelecimento_id, Produto.ativo.is_(True),
                Produto.quantidade <= Produto.estoque_minimo)
         .order_by((Produto.quantidade - Produto.estoque_minimo).asc()))
    return [produto_para_saida(p) for p in db.scalars(q).all()]


def buscar_lotes_vencendo(db: Session, usuario: Usuario, dias: int) -> list[AlertaValidade]:
    limite = date.today() + timedelta(days=dias)
    lotes = db.scalars(
        select(Lote).join(Produto).options(selectinload(Lote.produto))
        .where(Produto.estabelecimento_id == usuario.estabelecimento_id, Produto.ativo.is_(True),
               Lote.quantidade > 0, Lote.data_validade.is_not(None), Lote.data_validade <= limite)
        .order_by(Lote.data_validade)
    ).all()
    return [AlertaValidade(lote_id=l.id, produto_id=l.produto_id, produto_nome=l.produto.nome,
                           codigo_lote=l.codigo_lote, quantidade=l.quantidade, data_validade=l.data_validade,
                           dias_para_vencer=(l.data_validade - date.today()).days) for l in lotes]


@router.get("/alertas/validade", response_model=list[AlertaValidade],
            summary="Lotes vencidos ou que vencem nos próximos dias")
def validade(dias: int | None = Query(None, description="Padrão: DIAS_ALERTA_VALIDADE do .env"),
             db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    return buscar_lotes_vencendo(db, usuario, dias if dias is not None else settings.DIAS_ALERTA_VALIDADE)
