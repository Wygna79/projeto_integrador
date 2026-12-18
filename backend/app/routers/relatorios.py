from datetime import date, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from ..config import settings
from ..database import get_db
from ..models import (Categoria, Cliente, ContaReceber, Despesa, ItemVenda, Pagamento, Produto, Receita,
                      Usuario, Venda)
from ..security import GESTAO, TODOS, exigir_perfil
from .estoque import buscar_lotes_vencendo
from .financeiro import calcular_resumo, periodo, serie_diaria

router = APIRouter(prefix="/relatorios", tags=["Relatórios e indicadores"])
gestao = exigir_perfil(*GESTAO)
f = float


def ranking_produtos(db: Session, estab_id: int, inicio: date, fim: date, ordem_desc=True, limite=10,
                     incluir_sem_venda=False):
    vendidos = (select(ItemVenda.produto_id, func.sum(ItemVenda.quantidade).label("qtd"),
                       func.sum(ItemVenda.subtotal).label("total"),
                       func.sum(ItemVenda.subtotal - ItemVenda.custo_unitario * ItemVenda.quantidade).label("lucro"))
                .join(Venda).where(Venda.estabelecimento_id == estab_id, Venda.status == "concluida",
                                   Venda.data_venda >= inicio, Venda.data_venda < fim + timedelta(days=1))
                .group_by(ItemVenda.produto_id).subquery())
    qtd = func.coalesce(vendidos.c.qtd, 0)
    q = (select(Produto, qtd, func.coalesce(vendidos.c.total, 0), func.coalesce(vendidos.c.lucro, 0))
         .outerjoin(vendidos, vendidos.c.produto_id == Produto.id)
         .where(Produto.estabelecimento_id == estab_id, Produto.ativo.is_(True))
         .order_by(qtd.desc() if ordem_desc else qtd.asc(), Produto.nome).limit(limite))
    if not incluir_sem_venda:
        q = q.where(vendidos.c.qtd.is_not(None))
    return [{"produto_id": p.id, "produto": p.nome, "quantidade_vendida": f(q_), "total_vendido": f(t),
             "lucro_bruto": f(l), "estoque_atual": f(p.quantidade)} for p, q_, t, l in db.execute(q)]


@router.get("/vendas", summary="Relatório de vendas do período")
def vendas(inicio: date | None = None, fim: date | None = None, db: Session = Depends(get_db),
           usuario: Usuario = Depends(gestao)):
    inicio, fim = periodo(inicio, fim)
    por_forma = db.execute(
        select(Venda.forma_pagamento, func.count(Venda.id), func.sum(Venda.valor_total))
        .where(Venda.estabelecimento_id == usuario.estabelecimento_id, Venda.status == "concluida",
               Venda.data_venda >= inicio, Venda.data_venda < fim + timedelta(days=1))
        .group_by(Venda.forma_pagamento)
    ).all()
    return {
        "inicio": inicio, "fim": fim,
        "por_forma_pagamento": [{"forma": fp, "quantidade": n, "total": f(t)} for fp, n, t in por_forma],
        "por_dia": serie_diaria(db, usuario.estabelecimento_id, inicio, fim),
        "resumo": calcular_resumo(db, usuario.estabelecimento_id, inicio, fim),
    }


@router.get("/mais-vendidos", summary="Produtos mais vendidos")
def mais_vendidos(inicio: date | None = None, fim: date | None = None, limite: int = Query(10, le=100),
                  db: Session = Depends(get_db), usuario: Usuario = Depends(gestao)):
    return ranking_produtos(db, usuario.estabelecimento_id, *periodo(inicio, fim), limite=limite)


@router.get("/baixa-movimentacao", summary="Produtos que quase não vendem (inclui os que não venderam nada)")
def baixa_movimentacao(inicio: date | None = None, fim: date | None = None, limite: int = Query(10, le=100),
                       db: Session = Depends(get_db), usuario: Usuario = Depends(gestao)):
    fim = fim or date.today()
    inicio = inicio or fim - timedelta(days=30)
    return ranking_produtos(db, usuario.estabelecimento_id, inicio, fim, ordem_desc=False, limite=limite,
                            incluir_sem_venda=True)


@router.get("/estoque", summary="Posição do estoque e valor investido")
def estoque(db: Session = Depends(get_db), usuario: Usuario = Depends(gestao)):
    produtos = db.scalars(select(Produto).options(selectinload(Produto.categoria))
                          .where(Produto.estabelecimento_id == usuario.estabelecimento_id, Produto.ativo.is_(True))
                          .order_by(Produto.nome)).all()
    linhas = [{
        "produto_id": p.id, "produto": p.nome, "categoria": p.categoria.nome if p.categoria else None,
        "quantidade": f(p.quantidade), "estoque_minimo": f(p.estoque_minimo),
        "estoque_baixo": p.quantidade <= p.estoque_minimo,
        "valor_custo": f(p.quantidade * p.preco_compra), "valor_venda": f(p.quantidade * p.preco_venda),
    } for p in produtos]
    return {
        "itens": linhas,
        "total_produtos": len(linhas),
        "produtos_estoque_baixo": sum(1 for l in linhas if l["estoque_baixo"]),
        "valor_total_custo": round(sum(l["valor_custo"] for l in linhas), 2),
        "valor_total_venda": round(sum(l["valor_venda"] for l in linhas), 2),
    }


@router.get("/vencimento", summary="Produtos próximos do vencimento")
def vencimento(dias: int = Query(30, ge=0), db: Session = Depends(get_db),
               usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    return buscar_lotes_vencendo(db, usuario, dias)


@router.get("/dividas", summary="Dívidas pendentes por cliente")
def dividas(db: Session = Depends(get_db), usuario: Usuario = Depends(gestao)):
    contas = db.scalars(select(ContaReceber).options(selectinload(ContaReceber.cliente))
                        .where(ContaReceber.estabelecimento_id == usuario.estabelecimento_id,
                               ContaReceber.status.in_(["aberta", "parcial"]))).all()
    por_cliente: dict[int, dict] = {}
    for c in contas:
        r = por_cliente.setdefault(c.cliente_id, {
            "cliente_id": c.cliente_id, "cliente": c.cliente.nome, "telefone": c.cliente.telefone,
            "total_devido": 0.0, "dividas": 0, "dias_divida_mais_antiga": 0, "dias_maior_atraso": 0})
        r["total_devido"] = round(r["total_devido"] + f(c.saldo), 2)
        r["dividas"] += 1
        r["dias_divida_mais_antiga"] = max(r["dias_divida_mais_antiga"], c.dias_decorridos)
        r["dias_maior_atraso"] = max(r["dias_maior_atraso"], c.dias_atraso)
    linhas = sorted(por_cliente.values(), key=lambda r: r["total_devido"], reverse=True)
    return {"clientes": linhas, "total_a_receber": round(sum(r["total_devido"] for r in linhas), 2)}


@router.get("/pagamentos", summary="Pagamentos de fiado recebidos")
def pagamentos(inicio: date | None = None, fim: date | None = None, db: Session = Depends(get_db),
               usuario: Usuario = Depends(gestao)):
    inicio, fim = periodo(inicio, fim)
    rows = db.execute(
        select(Pagamento, Cliente.nome).join(ContaReceber, Pagamento.conta_id == ContaReceber.id)
        .join(Cliente, Cliente.id == ContaReceber.cliente_id)
        .where(ContaReceber.estabelecimento_id == usuario.estabelecimento_id,
               Pagamento.data_pagamento >= inicio, Pagamento.data_pagamento <= fim)
        .order_by(Pagamento.data_pagamento.desc())
    ).all()
    itens = [{"id": p.id, "data": p.data_pagamento, "cliente": nome, "valor": f(p.valor),
              "forma_pagamento": p.forma_pagamento, "observacao": p.observacao} for p, nome in rows]
    return {"itens": itens, "total": round(sum(i["valor"] for i in itens), 2)}


@router.get("/receitas-despesas", summary="Receitas e despesas por categoria")
def receitas_despesas(inicio: date | None = None, fim: date | None = None, db: Session = Depends(get_db),
                      usuario: Usuario = Depends(gestao)):
    inicio, fim = periodo(inicio, fim)
    eid = usuario.estabelecimento_id
    desp = db.execute(select(Despesa.categoria, func.sum(Despesa.valor))
                      .where(Despesa.estabelecimento_id == eid, Despesa.data_despesa.between(inicio, fim))
                      .group_by(Despesa.categoria).order_by(func.sum(Despesa.valor).desc())).all()
    rec = db.execute(select(Receita.categoria, func.sum(Receita.valor))
                     .where(Receita.estabelecimento_id == eid, Receita.data_receita.between(inicio, fim))
                     .group_by(Receita.categoria)).all()
    resumo = calcular_resumo(db, eid, inicio, fim)
    receitas = [{"categoria": "Vendas à vista", "total": f(resumo.vendas_a_vista)},
                {"categoria": "Fiado recebido", "total": f(resumo.recebido_fiado)}]
    receitas += [{"categoria": c, "total": f(t)} for c, t in rec]
    return {"inicio": inicio, "fim": fim, "receitas": receitas,
            "despesas": [{"categoria": c, "total": f(t)} for c, t in desp]}


@router.get("/resultado", summary="Resultado financeiro mês a mês (últimos meses)")
def resultado(meses: int = Query(6, ge=1, le=24), db: Session = Depends(get_db),
              usuario: Usuario = Depends(gestao)):
    hoje = date.today()
    linhas = []
    ano, mes = hoje.year, hoje.month
    for _ in range(meses):
        inicio = date(ano, mes, 1)
        prox = date(ano + (mes == 12), mes % 12 + 1, 1)
        fim = min(prox - timedelta(days=1), hoje)
        r = calcular_resumo(db, usuario.estabelecimento_id, inicio, fim)
        linhas.append({"mes": inicio.strftime("%m/%Y"), "faturamento": f(r.faturamento), "cmv": f(r.cmv),
                       "lucro_bruto": f(r.lucro_bruto), "despesas": f(r.despesas),
                       "lucro_liquido": f(r.lucro_liquido), "recebido": f(r.total_recebido)})
        ano, mes = (ano - 1, 12) if mes == 1 else (ano, mes - 1)
    return list(reversed(linhas))


@router.get("/categorias", summary="Vendas por categoria")
def por_categoria(inicio: date | None = None, fim: date | None = None, db: Session = Depends(get_db),
                  usuario: Usuario = Depends(gestao)):
    inicio, fim = periodo(inicio, fim)
    rows = db.execute(
        select(func.coalesce(Categoria.nome, "Sem categoria"), func.sum(ItemVenda.subtotal))
        .select_from(ItemVenda).join(Venda).join(Produto, Produto.id == ItemVenda.produto_id)
        .outerjoin(Categoria, Categoria.id == Produto.categoria_id)
        .where(Venda.estabelecimento_id == usuario.estabelecimento_id, Venda.status == "concluida",
               Venda.data_venda >= inicio, Venda.data_venda < fim + timedelta(days=1))
        .group_by(Categoria.nome).order_by(func.sum(ItemVenda.subtotal).desc())
    ).all()
    return [{"categoria": c, "total": f(t)} for c, t in rows]
