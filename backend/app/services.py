"""Regras de negócio compartilhadas entre os módulos (estoque, fiado, vendas)."""
from datetime import date
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import ContaReceber, Lote, MovimentacaoEstoque, Pagamento, Produto, Usuario

ZERO = Decimal(0)


def buscar_do_estabelecimento(db: Session, modelo, id_: int, usuario: Usuario, nome: str = "Registro"):
    """Busca um registro garantindo que ele pertence ao estabelecimento do usuário."""
    obj = db.get(modelo, id_)
    if not obj or getattr(obj, "estabelecimento_id", None) != usuario.estabelecimento_id:
        raise HTTPException(status_code=404, detail=f"{nome} não encontrado.")
    return obj


# ------------------------------------------------------------------ Estoque
def _consumir_lotes(db: Session, produto: Produto, quantidade: Decimal) -> None:
    """Baixa dos lotes que vencem primeiro (FEFO: first expire, first out)."""
    restante = quantidade
    lotes = db.scalars(
        select(Lote)
        .where(Lote.produto_id == produto.id, Lote.quantidade > 0)
        .order_by(Lote.data_validade.asc().nulls_last(), Lote.id)
    ).all()
    for lote in lotes:
        if restante <= 0:
            break
        usado = min(lote.quantidade, restante)
        lote.quantidade -= usado
        restante -= usado


def movimentar_estoque(
    db: Session,
    produto: Produto,
    tipo: str,
    quantidade: Decimal,
    usuario: Usuario,
    motivo: str | None = None,
    venda_id: int | None = None,
    codigo_lote: str | None = None,
    data_validade: date | None = None,
    permitir_negativo: bool = False,
) -> MovimentacaoEstoque:
    """Registra entrada, saída ou ajuste e atualiza a quantidade do produto."""
    quantidade = Decimal(quantidade)
    anterior = produto.quantidade or ZERO
    lote = None

    if tipo == "entrada":
        if quantidade <= 0:
            raise HTTPException(400, "A quantidade de entrada deve ser maior que zero.")
        posterior = anterior + quantidade
        if data_validade or codigo_lote:
            lote = Lote(produto=produto, codigo_lote=codigo_lote, quantidade=quantidade,
                        data_validade=data_validade, data_entrada=date.today())
            db.add(lote)
    elif tipo == "saida":
        if quantidade <= 0:
            raise HTTPException(400, "A quantidade de saída deve ser maior que zero.")
        if not permitir_negativo and quantidade > anterior:
            raise HTTPException(
                400, f"Estoque insuficiente de '{produto.nome}': disponível {anterior.normalize()}, "
                     f"solicitado {quantidade.normalize()}."
            )
        posterior = anterior - quantidade
        _consumir_lotes(db, produto, quantidade)
    elif tipo == "ajuste":
        if quantidade < 0:
            raise HTTPException(400, "A quantidade ajustada não pode ser negativa.")
        posterior = quantidade
        if posterior < anterior:
            _consumir_lotes(db, produto, anterior - posterior)
        quantidade = posterior - anterior  # registra a diferença
    else:
        raise HTTPException(400, "Tipo de movimentação inválido.")

    produto.quantidade = posterior
    mov = MovimentacaoEstoque(
        estabelecimento_id=produto.estabelecimento_id, produto=produto,
        venda_id=venda_id, usuario_id=usuario.id, tipo=tipo, quantidade=quantidade,
        quantidade_anterior=anterior, quantidade_posterior=posterior, motivo=motivo,
    )
    db.add(mov)
    db.flush()
    if lote is not None:
        mov.lote_id = lote.id
    return mov


# ------------------------------------------------------------------ Fiado
def atualizar_status_conta(conta: ContaReceber) -> None:
    if conta.status == "cancelada":
        return
    if conta.valor_pago >= conta.valor_original:
        conta.status = "quitada"
    elif conta.valor_pago > 0:
        conta.status = "parcial"
    else:
        conta.status = "aberta"


def registrar_pagamento(
    db: Session, conta: ContaReceber, valor: Decimal, forma: str, usuario: Usuario,
    data_pagamento: date | None = None, observacao: str | None = None,
) -> Pagamento:
    if conta.status in ("quitada", "cancelada"):
        raise HTTPException(400, f"Esta dívida já está {conta.status}.")
    if valor > conta.saldo:
        raise HTTPException(400, f"Valor maior que o saldo devedor (R$ {conta.saldo:.2f}).")
    pagamento = Pagamento(conta=conta, valor=valor, forma_pagamento=forma, usuario_id=usuario.id,
                          data_pagamento=data_pagamento or date.today(), observacao=observacao)
    db.add(pagamento)
    conta.valor_pago = (conta.valor_pago or ZERO) + valor
    atualizar_status_conta(conta)
    return pagamento
