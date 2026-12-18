from datetime import date
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..models import Cliente, ContaReceber, Usuario
from ..schemas import ContaDetalhe, ContaIn, ContaOut, PagamentoClienteIn, PagamentoIn, PagamentoOut
from ..security import GESTAO, TODOS, exigir_perfil
from ..services import buscar_do_estabelecimento, registrar_pagamento

router = APIRouter(prefix="/fiado", tags=["Fiado e dívidas"])


def _query_contas(usuario: Usuario):
    return (select(ContaReceber)
            .options(selectinload(ContaReceber.cliente), selectinload(ContaReceber.pagamentos))
            .where(ContaReceber.estabelecimento_id == usuario.estabelecimento_id))


@router.get("", response_model=list[ContaOut], summary="Listar dívidas")
def listar(
    situacao: Literal["pendentes", "vencidas", "quitadas", "todas"] = "pendentes",
    cliente_id: int | None = None,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(exigir_perfil(*TODOS)),
):
    q = _query_contas(usuario).order_by(ContaReceber.data_compra.asc())
    if cliente_id:
        q = q.where(ContaReceber.cliente_id == cliente_id)
    if situacao in ("pendentes", "vencidas"):
        q = q.where(ContaReceber.status.in_(["aberta", "parcial"]))
    elif situacao == "quitadas":
        q = q.where(ContaReceber.status == "quitada")
    contas = db.scalars(q).all()
    if situacao == "vencidas":
        contas = [c for c in contas if c.vencida]
    return contas


@router.post("", response_model=ContaDetalhe, status_code=201, summary="Registrar compra fiada (sem passar pelo caixa)")
def criar(dados: ContaIn, db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    """Use para lançar dívidas antigas do caderno ou compras fiadas avulsas.
    Vendas fiadas feitas pelo caixa criam a dívida automaticamente."""
    buscar_do_estabelecimento(db, Cliente, dados.cliente_id, usuario, "Cliente")
    data_compra = dados.data_compra or date.today()
    if dados.data_vencimento and dados.data_vencimento < data_compra:
        raise HTTPException(400, "O vencimento não pode ser antes da data da compra.")
    conta = ContaReceber(
        estabelecimento_id=usuario.estabelecimento_id, cliente_id=dados.cliente_id, usuario_id=usuario.id,
        descricao=dados.descricao, valor_original=dados.valor, valor_pago=Decimal(0),
        data_compra=data_compra, data_vencimento=dados.data_vencimento, status="aberta",
    )
    db.add(conta)
    db.commit()
    db.refresh(conta)
    return conta


@router.get("/{conta_id}", response_model=ContaDetalhe)
def detalhar(conta_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    return buscar_do_estabelecimento(db, ContaReceber, conta_id, usuario, "Dívida")


@router.post("/{conta_id}/pagamentos", response_model=ContaDetalhe, summary="Registrar pagamento (parcial ou total)")
def pagar(conta_id: int, dados: PagamentoIn, db: Session = Depends(get_db),
          usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    conta = buscar_do_estabelecimento(db, ContaReceber, conta_id, usuario, "Dívida")
    registrar_pagamento(db, conta, dados.valor, dados.forma_pagamento, usuario,
                        dados.data_pagamento, dados.observacao)
    db.commit()
    db.refresh(conta)
    return conta


@router.post("/cliente/{cliente_id}/pagar", response_model=list[PagamentoOut],
             summary="Pagamento do cliente abatendo as dívidas mais antigas primeiro")
def pagar_cliente(cliente_id: int, dados: PagamentoClienteIn, db: Session = Depends(get_db),
                  usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    buscar_do_estabelecimento(db, Cliente, cliente_id, usuario, "Cliente")
    contas = db.scalars(
        _query_contas(usuario).where(ContaReceber.cliente_id == cliente_id,
                                     ContaReceber.status.in_(["aberta", "parcial"]))
        .order_by(ContaReceber.data_compra, ContaReceber.id)
    ).all()
    total = sum((c.saldo for c in contas), Decimal(0))
    if not contas:
        raise HTTPException(400, "Este cliente não tem dívidas em aberto.")
    if dados.valor > total:
        raise HTTPException(400, f"O valor é maior que o total devido (R$ {total:.2f}).")
    restante, pagamentos = dados.valor, []
    for conta in contas:
        if restante <= 0:
            break
        parte = min(conta.saldo, restante)
        pagamentos.append(registrar_pagamento(db, conta, parte, dados.forma_pagamento, usuario,
                                              dados.data_pagamento, dados.observacao))
        restante -= parte
    db.commit()
    for p in pagamentos:
        db.refresh(p)
    return pagamentos


@router.post("/{conta_id}/cancelar", response_model=ContaOut, summary="Cancelar dívida lançada por engano")
def cancelar(conta_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*GESTAO))):
    conta = buscar_do_estabelecimento(db, ContaReceber, conta_id, usuario, "Dívida")
    if conta.pagamentos:
        raise HTTPException(400, "Não é possível cancelar uma dívida que já recebeu pagamentos.")
    if conta.venda_id:
        raise HTTPException(400, "Esta dívida veio de uma venda. Cancele a venda.")
    conta.status = "cancelada"
    db.commit()
    db.refresh(conta)
    return conta


@router.get("/resumo/geral", summary="Totais do fiado")
def resumo(db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    contas = db.scalars(_query_contas(usuario).where(ContaReceber.status.in_(["aberta", "parcial"]))).all()
    vencidas = [c for c in contas if c.vencida]
    return {
        "total_a_receber": float(sum((c.saldo for c in contas), Decimal(0))),
        "dividas_pendentes": len(contas),
        "clientes_devendo": len({c.cliente_id for c in contas}),
        "dividas_vencidas": len(vencidas),
        "valor_vencido": float(sum((c.saldo for c in vencidas), Decimal(0))),
    }
