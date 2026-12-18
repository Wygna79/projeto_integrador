from datetime import date, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..models import Cliente, ContaReceber, ItemVenda, Produto, Usuario, Venda
from ..schemas import ItemVendaOut, VendaIn, VendaOut
from ..security import GESTAO, TODOS, exigir_perfil
from ..services import buscar_do_estabelecimento, movimentar_estoque

router = APIRouter(prefix="/vendas", tags=["Vendas"])
CENTAVO = Decimal("0.01")


def venda_para_saida(v: Venda) -> VendaOut:
    out = VendaOut.model_validate(v)
    out.cliente_nome = v.cliente.nome if v.cliente else None
    out.usuario_nome = v.usuario.nome if v.usuario else None
    out.itens = []
    for i in v.itens:
        item = ItemVendaOut.model_validate(i)
        item.produto_nome = i.produto.nome if i.produto else None
        out.itens.append(item)
    return out


@router.post("", response_model=VendaOut, status_code=201, summary="Registrar venda")
def registrar(dados: VendaIn, db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    """
    Ao registrar a venda o sistema automaticamente:
    1. baixa o estoque de cada produto (dos lotes que vencem primeiro);
    2. guarda o custo de cada item (para calcular o lucro);
    3. se for **fiado**, cria a dívida do cliente.
    """
    cliente = None
    if dados.cliente_id:
        cliente = buscar_do_estabelecimento(db, Cliente, dados.cliente_id, usuario, "Cliente")
    if dados.forma_pagamento == "fiado" and not cliente:
        raise HTTPException(400, "Para vender fiado, escolha o cliente.")

    venda = Venda(estabelecimento_id=usuario.estabelecimento_id, cliente_id=dados.cliente_id,
                  usuario_id=usuario.id, forma_pagamento=dados.forma_pagamento, observacoes=dados.observacoes)
    db.add(venda)
    db.flush()

    bruto = Decimal(0)
    for item_in in dados.itens:
        produto = buscar_do_estabelecimento(db, Produto, item_in.produto_id, usuario, "Produto")
        if not produto.ativo:
            raise HTTPException(400, f"O produto '{produto.nome}' está desativado.")
        preco = item_in.preco_unitario if item_in.preco_unitario is not None else produto.preco_venda
        subtotal = (preco * item_in.quantidade).quantize(CENTAVO)
        venda.itens.append(ItemVenda(produto_id=produto.id, quantidade=item_in.quantidade, preco_unitario=preco,
                                     custo_unitario=produto.preco_compra, subtotal=subtotal))
        movimentar_estoque(db, produto, "saida", item_in.quantidade, usuario,
                           motivo=f"Venda #{venda.id}", venda_id=venda.id)
        bruto += subtotal

    if dados.desconto > bruto:
        raise HTTPException(400, "O desconto não pode ser maior que o valor da venda.")
    venda.valor_bruto = bruto
    venda.desconto = dados.desconto
    venda.valor_total = bruto - dados.desconto

    if dados.forma_pagamento == "fiado" and venda.valor_total > 0:
        db.add(ContaReceber(
            estabelecimento_id=usuario.estabelecimento_id, cliente_id=cliente.id, venda_id=venda.id,
            usuario_id=usuario.id, descricao=f"Venda #{venda.id}", valor_original=venda.valor_total,
            valor_pago=Decimal(0), data_compra=date.today(), data_vencimento=dados.data_vencimento,
            status="aberta",
        ))
    db.commit()
    db.refresh(venda)
    return venda_para_saida(venda)


@router.get("", response_model=list[VendaOut], summary="Consultar vendas por período")
def listar(
    inicio: date | None = Query(None, description="Padrão: 30 dias atrás"),
    fim: date | None = Query(None, description="Padrão: hoje"),
    forma_pagamento: str | None = None,
    incluir_canceladas: bool = False,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(exigir_perfil(*TODOS)),
):
    fim = fim or date.today()
    inicio = inicio or fim - timedelta(days=30)
    q = (select(Venda)
         .options(selectinload(Venda.itens).selectinload(ItemVenda.produto),
                  selectinload(Venda.cliente), selectinload(Venda.usuario))
         .where(Venda.estabelecimento_id == usuario.estabelecimento_id,
                Venda.data_venda >= inicio, Venda.data_venda < fim + timedelta(days=1))
         .order_by(Venda.data_venda.desc()))
    if forma_pagamento:
        q = q.where(Venda.forma_pagamento == forma_pagamento)
    if not incluir_canceladas:
        q = q.where(Venda.status == "concluida")
    return [venda_para_saida(v) for v in db.scalars(q).all()]


@router.get("/{venda_id}", response_model=VendaOut)
def detalhar(venda_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    return venda_para_saida(buscar_do_estabelecimento(db, Venda, venda_id, usuario, "Venda"))


@router.post("/{venda_id}/cancelar", response_model=VendaOut, summary="Cancelar venda (devolve o estoque)")
def cancelar(venda_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*GESTAO))):
    venda = buscar_do_estabelecimento(db, Venda, venda_id, usuario, "Venda")
    if venda.status == "cancelada":
        raise HTTPException(400, "Esta venda já foi cancelada.")
    conta = db.scalar(select(ContaReceber).where(ContaReceber.venda_id == venda.id))
    if conta and conta.valor_pago > 0:
        raise HTTPException(400, "O cliente já pagou parte deste fiado. Estorne os pagamentos antes de cancelar.")
    for item in venda.itens:
        movimentar_estoque(db, item.produto, "entrada", item.quantidade, usuario,
                           motivo=f"Cancelamento da venda #{venda.id}", venda_id=venda.id)
    if conta:
        conta.status = "cancelada"
    venda.status = "cancelada"
    db.commit()
    db.refresh(venda)
    return venda_para_saida(venda)
