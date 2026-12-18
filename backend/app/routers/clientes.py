from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..models import Cliente, ContaReceber, Usuario, Venda
from ..schemas import ClienteIn, ClienteOut, ClienteResumo, ClienteUpdate, ContaDetalhe, VendaOut
from ..security import GESTAO, TODOS, exigir_perfil
from ..services import buscar_do_estabelecimento
from .vendas import venda_para_saida

router = APIRouter(prefix="/clientes", tags=["Clientes"])


def resumir(cliente: Cliente) -> ClienteResumo:
    abertas = [c for c in cliente.contas if c.status in ("aberta", "parcial")]
    resumo = ClienteResumo.model_validate(cliente)
    resumo.total_devido = sum((c.saldo for c in abertas), Decimal(0))
    resumo.dividas_abertas = len(abertas)
    if abertas:
        resumo.divida_mais_antiga_dias = (date.today() - min(c.data_compra for c in abertas)).days
        resumo.tem_vencida = any(c.vencida for c in abertas)
    return resumo


@router.get("", response_model=list[ClienteResumo], summary="Listar clientes com o total que cada um deve")
def listar(
    busca: str | None = Query(None, description="Parte do nome ou telefone"),
    somente_devedores: bool = False,
    incluir_inativos: bool = False,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(exigir_perfil(*TODOS)),
):
    q = (select(Cliente).options(selectinload(Cliente.contas))
         .where(Cliente.estabelecimento_id == usuario.estabelecimento_id).order_by(Cliente.nome))
    if not incluir_inativos:
        q = q.where(Cliente.ativo.is_(True))
    if busca:
        q = q.where(or_(Cliente.nome.ilike(f"%{busca}%"), Cliente.telefone.ilike(f"%{busca}%")))
    resultado = [resumir(c) for c in db.scalars(q).all()]
    if somente_devedores:
        resultado = [r for r in resultado if r.total_devido > 0]
        resultado.sort(key=lambda r: r.total_devido, reverse=True)
    return resultado


@router.post("", response_model=ClienteOut, status_code=201)
def criar(dados: ClienteIn, db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    cliente = Cliente(estabelecimento_id=usuario.estabelecimento_id, **dados.model_dump())
    db.add(cliente)
    db.commit()
    db.refresh(cliente)
    return cliente


@router.get("/{cliente_id}", response_model=ClienteResumo)
def detalhar(cliente_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    return resumir(buscar_do_estabelecimento(db, Cliente, cliente_id, usuario, "Cliente"))


@router.put("/{cliente_id}", response_model=ClienteOut)
def editar(cliente_id: int, dados: ClienteUpdate, db: Session = Depends(get_db),
           usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    cliente = buscar_do_estabelecimento(db, Cliente, cliente_id, usuario, "Cliente")
    for campo, valor in dados.model_dump(exclude_unset=True).items():
        setattr(cliente, campo, valor)
    db.commit()
    db.refresh(cliente)
    return cliente


@router.delete("/{cliente_id}", status_code=204, summary="Desativar cliente (o histórico é mantido)")
def desativar(cliente_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*GESTAO))):
    cliente = buscar_do_estabelecimento(db, Cliente, cliente_id, usuario, "Cliente")
    if any(c.status in ("aberta", "parcial") for c in cliente.contas):
        raise HTTPException(400, "Este cliente ainda tem dívidas em aberto.")
    cliente.ativo = False
    db.commit()


@router.get("/{cliente_id}/dividas", response_model=list[ContaDetalhe], summary="Todas as dívidas do cliente")
def dividas(cliente_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    buscar_do_estabelecimento(db, Cliente, cliente_id, usuario, "Cliente")
    return db.scalars(
        select(ContaReceber).options(selectinload(ContaReceber.pagamentos), selectinload(ContaReceber.cliente))
        .where(ContaReceber.cliente_id == cliente_id).order_by(ContaReceber.data_compra.desc())
    ).all()


@router.get("/{cliente_id}/compras", response_model=list[VendaOut], summary="Compras feitas pelo cliente")
def compras(cliente_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    buscar_do_estabelecimento(db, Cliente, cliente_id, usuario, "Cliente")
    vendas = db.scalars(select(Venda).where(Venda.cliente_id == cliente_id)
                        .order_by(Venda.data_venda.desc()).limit(100)).all()
    return [venda_para_saida(v) for v in vendas]
