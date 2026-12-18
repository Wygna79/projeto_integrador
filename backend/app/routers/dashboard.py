from datetime import date, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from ..config import settings
from ..database import get_db
from ..models import ContaReceber, ItemListaCompras, ListaCompras, Produto, Usuario, Venda
from ..security import GESTAO, TODOS, exigir_perfil
from .estoque import buscar_lotes_vencendo
from .financeiro import calcular_resumo, serie_diaria
from .relatorios import ranking_produtos

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("", summary="Painel principal com os indicadores mais importantes")
def painel(db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    eid = usuario.estabelecimento_id
    hoje = date.today()

    # Fiado
    contas = db.scalars(select(ContaReceber).options(selectinload(ContaReceber.cliente))
                        .where(ContaReceber.estabelecimento_id == eid,
                               ContaReceber.status.in_(["aberta", "parcial"]))).all()
    vencidas = sorted([c for c in contas if c.vencida], key=lambda c: c.dias_atraso, reverse=True)
    maiores = {}
    for c in contas:
        m = maiores.setdefault(c.cliente_id, {"cliente_id": c.cliente_id, "cliente": c.cliente.nome,
                                              "total": 0.0, "dias": 0})
        m["total"] = round(m["total"] + float(c.saldo), 2)
        m["dias"] = max(m["dias"], c.dias_decorridos)

    # Estoque
    baixo = db.scalars(select(Produto).where(Produto.estabelecimento_id == eid, Produto.ativo.is_(True),
                                             Produto.quantidade <= Produto.estoque_minimo)
                       .order_by(Produto.quantidade)).all()
    vencendo = buscar_lotes_vencendo(db, usuario, settings.DIAS_ALERTA_VALIDADE)
    itens_comprar = db.scalar(select(func.count(ItemListaCompras.id)).join(ListaCompras)
                              .where(ListaCompras.estabelecimento_id == eid, ListaCompras.status == "aberta",
                                     ItemListaCompras.comprado.is_(False))) or 0

    # Vendas de hoje
    vendas_hoje = db.execute(select(func.count(Venda.id), func.coalesce(func.sum(Venda.valor_total), 0))
                             .where(Venda.estabelecimento_id == eid, Venda.status == "concluida",
                                    Venda.data_venda >= hoje, Venda.data_venda < hoje + timedelta(days=1))).one()

    dados = {
        "hoje": hoje,
        "vendas_hoje": {"quantidade": vendas_hoje[0], "total": float(vendas_hoje[1])},
        "fiado": {
            "total_a_receber": round(sum(float(c.saldo) for c in contas), 2),
            "dividas_pendentes": len(contas),
            "clientes_devendo": len(maiores),
            "dividas_vencidas": len(vencidas),
            "valor_vencido": round(sum(float(c.saldo) for c in vencidas), 2),
            "maiores_devedores": sorted(maiores.values(), key=lambda m: m["total"], reverse=True)[:5],
        },
        "estoque": {
            "produtos_estoque_baixo": len(baixo),
            "lista_estoque_baixo": [{"id": p.id, "nome": p.nome, "quantidade": float(p.quantidade),
                                     "estoque_minimo": float(p.estoque_minimo), "unidade": p.unidade}
                                    for p in baixo[:8]],
            "lotes_vencendo": len(vencendo),
            "lista_vencendo": [v.model_dump(mode="json") for v in vencendo[:8]],
            "itens_para_comprar": itens_comprar,
        },
        "financeiro": None,
    }

    # Números financeiros só para quem gerencia
    if usuario.perfil in GESTAO:
        inicio_mes = hoje.replace(day=1)
        dados["financeiro"] = calcular_resumo(db, eid, inicio_mes, hoje).model_dump(mode="json")
        dados["grafico_14_dias"] = serie_diaria(db, eid, hoje - timedelta(days=13), hoje)
        dados["mais_vendidos_mes"] = ranking_produtos(db, eid, inicio_mes, hoje, limite=5)
    return dados
