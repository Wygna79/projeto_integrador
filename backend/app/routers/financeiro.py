from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import ContaReceber, Despesa, ItemVenda, Pagamento, Receita, Usuario, Venda
from ..schemas import DespesaIn, DespesaOut, Lancamento, ReceitaIn, ReceitaOut, ResumoFinanceiro
from ..security import GESTAO, TODOS, exigir_perfil
from ..services import buscar_do_estabelecimento

router = APIRouter(prefix="/financeiro", tags=["Financeiro"])
gestao = exigir_perfil(*GESTAO)
ZERO = Decimal(0)


def periodo(inicio: date | None, fim: date | None) -> tuple[date, date]:
    """Padrão: mês atual."""
    fim = fim or date.today()
    inicio = inicio or fim.replace(day=1)
    return inicio, fim


def _soma(db: Session, consulta) -> Decimal:
    return db.scalar(consulta) or ZERO


def calcular_resumo(db: Session, estab_id: int, inicio: date, fim: date) -> ResumoFinanceiro:
    fim_excl = fim + timedelta(days=1)
    vendas_ok = (Venda.estabelecimento_id == estab_id, Venda.status == "concluida",
                 Venda.data_venda >= inicio, Venda.data_venda < fim_excl)

    faturamento = _soma(db, select(func.sum(Venda.valor_total)).where(*vendas_ok))
    qtd_vendas = db.scalar(select(func.count(Venda.id)).where(*vendas_ok)) or 0
    fiado = _soma(db, select(func.sum(Venda.valor_total)).where(*vendas_ok, Venda.forma_pagamento == "fiado"))
    a_vista = faturamento - fiado
    cmv = _soma(db, select(func.sum(ItemVenda.custo_unitario * ItemVenda.quantidade))
                .join(Venda).where(*vendas_ok))
    recebido_fiado = _soma(db, select(func.sum(Pagamento.valor)).join(ContaReceber)
                           .where(ContaReceber.estabelecimento_id == estab_id,
                                  Pagamento.data_pagamento >= inicio, Pagamento.data_pagamento <= fim))
    outras = _soma(db, select(func.sum(Receita.valor)).where(
        Receita.estabelecimento_id == estab_id, Receita.data_receita >= inicio, Receita.data_receita <= fim))
    despesas = _soma(db, select(func.sum(Despesa.valor)).where(
        Despesa.estabelecimento_id == estab_id, Despesa.data_despesa >= inicio, Despesa.data_despesa <= fim))
    a_receber = _soma(db, select(func.sum(ContaReceber.valor_original - ContaReceber.valor_pago)).where(
        ContaReceber.estabelecimento_id == estab_id, ContaReceber.status.in_(["aberta", "parcial"])))

    lucro_bruto = faturamento - cmv
    total_recebido = a_vista + recebido_fiado + outras
    return ResumoFinanceiro(
        inicio=inicio, fim=fim, faturamento=faturamento, vendas_a_vista=a_vista, vendas_fiado=fiado,
        recebido_fiado=recebido_fiado, outras_receitas=outras, total_recebido=total_recebido,
        despesas=despesas, cmv=cmv, lucro_bruto=lucro_bruto, lucro_liquido=lucro_bruto + outras - despesas,
        saldo_caixa=total_recebido - despesas, a_receber_total=a_receber, quantidade_vendas=qtd_vendas,
        ticket_medio=(faturamento / qtd_vendas).quantize(Decimal("0.01")) if qtd_vendas else ZERO,
    )


def serie_diaria(db: Session, estab_id: int, inicio: date, fim: date) -> list[dict]:
    """Vendas, recebimentos e despesas por dia (para gráficos)."""
    dias = defaultdict(lambda: {"vendas": ZERO, "recebido": ZERO, "despesas": ZERO})
    fim_excl = fim + timedelta(days=1)
    for d, total, forma in db.execute(
        select(func.date(Venda.data_venda), func.sum(Venda.valor_total), Venda.forma_pagamento)
        .where(Venda.estabelecimento_id == estab_id, Venda.status == "concluida",
               Venda.data_venda >= inicio, Venda.data_venda < fim_excl)
        .group_by(func.date(Venda.data_venda), Venda.forma_pagamento)
    ):
        dias[d]["vendas"] += total
        if forma != "fiado":
            dias[d]["recebido"] += total
    for d, total in db.execute(
        select(Pagamento.data_pagamento, func.sum(Pagamento.valor)).join(ContaReceber)
        .where(ContaReceber.estabelecimento_id == estab_id,
               Pagamento.data_pagamento >= inicio, Pagamento.data_pagamento <= fim)
        .group_by(Pagamento.data_pagamento)
    ):
        dias[d]["recebido"] += total
    for d, total in db.execute(
        select(Despesa.data_despesa, func.sum(Despesa.valor))
        .where(Despesa.estabelecimento_id == estab_id, Despesa.data_despesa >= inicio, Despesa.data_despesa <= fim)
        .group_by(Despesa.data_despesa)
    ):
        dias[d]["despesas"] += total
    resultado, d = [], inicio
    while d <= fim:
        v = dias[d]
        resultado.append({"data": d.isoformat(), "vendas": float(v["vendas"]),
                          "recebido": float(v["recebido"]), "despesas": float(v["despesas"])})
        d += timedelta(days=1)
    return resultado


# ------------------------------------------------------------------ Resumo
@router.get("/resumo", response_model=ResumoFinanceiro, summary="Faturamento, recebido, CMV, lucro bruto e líquido")
def resumo(inicio: date | None = None, fim: date | None = None, db: Session = Depends(get_db),
           usuario: Usuario = Depends(gestao)):
    """Sem datas, considera o **mês atual**."""
    return calcular_resumo(db, usuario.estabelecimento_id, *periodo(inicio, fim))


@router.get("/serie-diaria", summary="Valores por dia (para gráficos)")
def serie(inicio: date | None = None, fim: date | None = None, db: Session = Depends(get_db),
          usuario: Usuario = Depends(gestao)):
    return serie_diaria(db, usuario.estabelecimento_id, *periodo(inicio, fim))


@router.get("/extrato", response_model=list[Lancamento], summary="Entradas e saídas de dinheiro no período")
def extrato(inicio: date | None = None, fim: date | None = None, db: Session = Depends(get_db),
            usuario: Usuario = Depends(gestao)):
    inicio, fim = periodo(inicio, fim)
    eid = usuario.estabelecimento_id
    itens: list[Lancamento] = []
    for v in db.scalars(select(Venda).where(
            Venda.estabelecimento_id == eid, Venda.status == "concluida", Venda.forma_pagamento != "fiado",
            Venda.data_venda >= inicio, Venda.data_venda < fim + timedelta(days=1))):
        itens.append(Lancamento(data=v.data_venda.date(), tipo="entrada", origem="Venda",
                                descricao=f"Venda #{v.id} ({v.forma_pagamento.replace('_', ' ')})", valor=v.valor_total))
    for p in db.scalars(select(Pagamento).join(ContaReceber).where(
            ContaReceber.estabelecimento_id == eid, Pagamento.data_pagamento >= inicio,
            Pagamento.data_pagamento <= fim)):
        itens.append(Lancamento(data=p.data_pagamento, tipo="entrada", origem="Fiado",
                                descricao=f"Pagamento de {p.conta.cliente.nome}", valor=p.valor))
    for r in db.scalars(select(Receita).where(Receita.estabelecimento_id == eid,
                                              Receita.data_receita >= inicio, Receita.data_receita <= fim)):
        itens.append(Lancamento(data=r.data_receita, tipo="entrada", origem=r.categoria,
                                descricao=r.descricao, valor=r.valor))
    for d in db.scalars(select(Despesa).where(Despesa.estabelecimento_id == eid,
                                              Despesa.data_despesa >= inicio, Despesa.data_despesa <= fim)):
        itens.append(Lancamento(data=d.data_despesa, tipo="saida", origem=d.categoria,
                                descricao=d.descricao, valor=d.valor))
    return sorted(itens, key=lambda l: l.data, reverse=True)


# ------------------------------------------------------------------ Despesas
@router.get("/despesas", response_model=list[DespesaOut])
def listar_despesas(inicio: date | None = None, fim: date | None = None, db: Session = Depends(get_db),
                    usuario: Usuario = Depends(gestao)):
    inicio, fim = periodo(inicio, fim)
    return db.scalars(select(Despesa).where(
        Despesa.estabelecimento_id == usuario.estabelecimento_id,
        Despesa.data_despesa >= inicio, Despesa.data_despesa <= fim).order_by(Despesa.data_despesa.desc())).all()


@router.post("/despesas", response_model=DespesaOut, status_code=201)
def criar_despesa(dados: DespesaIn, db: Session = Depends(get_db),
                  usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    valores = dados.model_dump()
    valores["data_despesa"] = valores["data_despesa"] or date.today()
    d = Despesa(estabelecimento_id=usuario.estabelecimento_id, usuario_id=usuario.id, **valores)
    db.add(d)
    db.commit()
    db.refresh(d)
    return d


@router.delete("/despesas/{despesa_id}", status_code=204)
def excluir_despesa(despesa_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(gestao)):
    db.delete(buscar_do_estabelecimento(db, Despesa, despesa_id, usuario, "Despesa"))
    db.commit()


# ------------------------------------------------------------------ Outras receitas
@router.get("/receitas", response_model=list[ReceitaOut])
def listar_receitas(inicio: date | None = None, fim: date | None = None, db: Session = Depends(get_db),
                    usuario: Usuario = Depends(gestao)):
    inicio, fim = periodo(inicio, fim)
    return db.scalars(select(Receita).where(
        Receita.estabelecimento_id == usuario.estabelecimento_id,
        Receita.data_receita >= inicio, Receita.data_receita <= fim).order_by(Receita.data_receita.desc())).all()


@router.post("/receitas", response_model=ReceitaOut, status_code=201)
def criar_receita(dados: ReceitaIn, db: Session = Depends(get_db), usuario: Usuario = Depends(gestao)):
    valores = dados.model_dump()
    valores["data_receita"] = valores["data_receita"] or date.today()
    r = Receita(estabelecimento_id=usuario.estabelecimento_id, usuario_id=usuario.id, **valores)
    db.add(r)
    db.commit()
    db.refresh(r)
    return r


@router.delete("/receitas/{receita_id}", status_code=204)
def excluir_receita(receita_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(gestao)):
    db.delete(buscar_do_estabelecimento(db, Receita, receita_id, usuario, "Receita"))
    db.commit()
