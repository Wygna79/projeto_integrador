"""Schemas Pydantic — definem o formato dos dados que entram e saem da API (e aparecem no Swagger)."""
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, PlainSerializer

# Decimal no banco, número (float) no JSON
Num = Annotated[Decimal, PlainSerializer(lambda v: float(v), return_type=float, when_used="json")]

FormaPagamento = Literal["dinheiro", "pix", "cartao_debito", "cartao_credito", "fiado"]
FormaRecebimento = Literal["dinheiro", "pix", "cartao_debito", "cartao_credito"]
Perfil = Literal["admin", "gerente", "operador"]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ------------------------------------------------------------------ Auth / usuários
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    usuario: "UsuarioOut"


class RegistroIn(BaseModel):
    """Cria o estabelecimento e o primeiro usuário (administrador)."""
    nome_estabelecimento: str = Field(min_length=2, max_length=120)
    nome: str = Field(min_length=2, max_length=120)
    email: EmailStr
    senha: str = Field(min_length=6)


class UsuarioIn(BaseModel):
    nome: str = Field(min_length=2, max_length=120)
    email: EmailStr
    senha: str = Field(min_length=6)
    perfil: Perfil = "operador"


class UsuarioUpdate(BaseModel):
    nome: str | None = None
    perfil: Perfil | None = None
    ativo: bool | None = None
    senha: str | None = Field(default=None, min_length=6)


class TrocaSenhaIn(BaseModel):
    senha_atual: str
    nova_senha: str = Field(min_length=6)


class UsuarioOut(ORM):
    id: int
    nome: str
    email: str
    perfil: str
    ativo: bool
    estabelecimento_id: int


class EstabelecimentoOut(ORM):
    id: int
    nome: str
    cnpj: str | None
    telefone: str | None
    endereco: str | None


class EstabelecimentoUpdate(BaseModel):
    nome: str | None = None
    cnpj: str | None = None
    telefone: str | None = None
    endereco: str | None = None


# ------------------------------------------------------------------ Clientes
class ClienteIn(BaseModel):
    nome: str = Field(min_length=2, max_length=120)
    telefone: str | None = None
    endereco: str | None = None
    observacoes: str | None = None


class ClienteUpdate(BaseModel):
    nome: str | None = None
    telefone: str | None = None
    endereco: str | None = None
    observacoes: str | None = None
    ativo: bool | None = None


class ClienteOut(ORM):
    id: int
    nome: str
    telefone: str | None
    endereco: str | None
    observacoes: str | None
    ativo: bool
    criado_em: datetime


class ClienteResumo(ClienteOut):
    total_devido: Num = Decimal(0)
    dividas_abertas: int = 0
    divida_mais_antiga_dias: int | None = None
    tem_vencida: bool = False


# ------------------------------------------------------------------ Fiado
class ContaIn(BaseModel):
    cliente_id: int
    valor: Decimal = Field(gt=0)
    descricao: str | None = None
    data_compra: date | None = None
    data_vencimento: date | None = None


class PagamentoIn(BaseModel):
    valor: Decimal = Field(gt=0)
    forma_pagamento: FormaRecebimento = "dinheiro"
    data_pagamento: date | None = None
    observacao: str | None = None


class PagamentoOut(ORM):
    id: int
    conta_id: int
    valor: Num
    data_pagamento: date
    forma_pagamento: str
    observacao: str | None


class ContaOut(ORM):
    id: int
    cliente_id: int
    cliente_nome: str | None
    venda_id: int | None
    descricao: str | None
    valor_original: Num
    valor_pago: Num
    saldo: Num
    data_compra: date
    data_vencimento: date | None
    dias_decorridos: int
    dias_atraso: int
    vencida: bool
    status: str


class ContaDetalhe(ContaOut):
    pagamentos: list[PagamentoOut] = []


class PagamentoClienteIn(PagamentoIn):
    """Pagamento abatido das dívidas mais antigas do cliente primeiro."""


# ------------------------------------------------------------------ Produtos
class CategoriaIn(BaseModel):
    nome: str = Field(min_length=2, max_length=80)


class CategoriaOut(ORM):
    id: int
    nome: str


class FornecedorIn(BaseModel):
    nome: str = Field(min_length=2, max_length=120)
    telefone: str | None = None
    email: str | None = None
    observacoes: str | None = None


class FornecedorOut(ORM):
    id: int
    nome: str
    telefone: str | None
    email: str | None
    observacoes: str | None


class ProdutoIn(BaseModel):
    nome: str = Field(min_length=2, max_length=120)
    codigo: str | None = None
    descricao: str | None = None
    categoria_id: int | None = None
    fornecedor_id: int | None = None
    unidade: str = "un"
    preco_compra: Decimal = Field(default=Decimal(0), ge=0)
    preco_venda: Decimal = Field(default=Decimal(0), ge=0)
    estoque_minimo: Decimal = Field(default=Decimal(0), ge=0)
    quantidade_inicial: Decimal = Field(default=Decimal(0), ge=0)
    validade_inicial: date | None = None


class ProdutoUpdate(BaseModel):
    nome: str | None = None
    codigo: str | None = None
    descricao: str | None = None
    categoria_id: int | None = None
    fornecedor_id: int | None = None
    unidade: str | None = None
    preco_compra: Decimal | None = Field(default=None, ge=0)
    preco_venda: Decimal | None = Field(default=None, ge=0)
    estoque_minimo: Decimal | None = Field(default=None, ge=0)
    ativo: bool | None = None


class ProdutoOut(ORM):
    id: int
    nome: str
    codigo: str | None
    descricao: str | None
    categoria_id: int | None
    fornecedor_id: int | None
    unidade: str
    preco_compra: Num
    preco_venda: Num
    quantidade: Num
    estoque_minimo: Num
    ativo: bool
    categoria_nome: str | None = None
    fornecedor_nome: str | None = None
    estoque_baixo: bool = False
    proxima_validade: date | None = None


class LoteOut(ORM):
    id: int
    produto_id: int
    codigo_lote: str | None
    quantidade: Num
    data_validade: date | None
    data_entrada: date


class MovimentacaoIn(BaseModel):
    produto_id: int
    tipo: Literal["entrada", "saida", "ajuste"]
    quantidade: Decimal = Field(description="Entrada/saída: quantidade movimentada. Ajuste: nova quantidade total.")
    motivo: str | None = None
    codigo_lote: str | None = None
    data_validade: date | None = None
    preco_compra: Decimal | None = Field(default=None, ge=0, description="Atualiza o preço de custo na entrada")


class MovimentacaoOut(ORM):
    id: int
    produto_id: int
    produto_nome: str | None = None
    tipo: str
    quantidade: Num
    quantidade_anterior: Num
    quantidade_posterior: Num
    motivo: str | None
    venda_id: int | None
    usuario_nome: str | None = None
    criado_em: datetime


class AlertaValidade(BaseModel):
    lote_id: int
    produto_id: int
    produto_nome: str
    codigo_lote: str | None
    quantidade: Num
    data_validade: date
    dias_para_vencer: int


# ------------------------------------------------------------------ Lista de compras
class ListaIn(BaseModel):
    nome: str = Field(min_length=2, max_length=120)


class ItemListaIn(BaseModel):
    produto_id: int | None = None
    descricao: str | None = Field(default=None, description="Obrigatório se não informar produto_id")
    quantidade: Decimal = Field(default=Decimal(1), gt=0)
    prioridade: Literal["baixa", "media", "alta"] = "media"


class ItemListaUpdate(BaseModel):
    quantidade: Decimal | None = Field(default=None, gt=0)
    prioridade: Literal["baixa", "media", "alta"] | None = None
    comprado: bool | None = None


class ItemListaOut(ORM):
    id: int
    produto_id: int | None
    descricao: str
    quantidade: Num
    prioridade: str
    comprado: bool
    sugerido_automaticamente: bool


class ListaOut(ORM):
    id: int
    nome: str
    status: str
    criado_em: datetime
    itens: list[ItemListaOut] = []


# ------------------------------------------------------------------ Vendas
class ItemVendaIn(BaseModel):
    produto_id: int
    quantidade: Decimal = Field(gt=0)
    preco_unitario: Decimal | None = Field(default=None, ge=0, description="Se vazio, usa o preço de venda do produto")


class VendaIn(BaseModel):
    itens: list[ItemVendaIn] = Field(min_length=1)
    forma_pagamento: FormaPagamento
    cliente_id: int | None = Field(default=None, description="Obrigatório quando a venda é fiado")
    desconto: Decimal = Field(default=Decimal(0), ge=0)
    data_vencimento: date | None = Field(default=None, description="Vencimento do fiado (opcional)")
    observacoes: str | None = None


class ItemVendaOut(ORM):
    id: int
    produto_id: int
    produto_nome: str | None = None
    quantidade: Num
    preco_unitario: Num
    subtotal: Num


class VendaOut(ORM):
    id: int
    cliente_id: int | None
    cliente_nome: str | None = None
    usuario_nome: str | None = None
    data_venda: datetime
    valor_bruto: Num
    desconto: Num
    valor_total: Num
    forma_pagamento: str
    status: str
    observacoes: str | None
    itens: list[ItemVendaOut] = []


# ------------------------------------------------------------------ Financeiro
class DespesaIn(BaseModel):
    descricao: str = Field(min_length=2, max_length=200)
    valor: Decimal = Field(gt=0)
    categoria: str = "Outros"
    data_despesa: date | None = None
    forma_pagamento: str = "dinheiro"


class DespesaOut(ORM):
    id: int
    descricao: str
    valor: Num
    categoria: str
    data_despesa: date
    forma_pagamento: str


class ReceitaIn(BaseModel):
    descricao: str = Field(min_length=2, max_length=200)
    valor: Decimal = Field(gt=0)
    categoria: str = "Outros"
    data_receita: date | None = None


class ReceitaOut(ORM):
    id: int
    descricao: str
    valor: Num
    categoria: str
    data_receita: date


class ResumoFinanceiro(BaseModel):
    inicio: date
    fim: date
    faturamento: Num          # total vendido (inclui fiado)
    vendas_a_vista: Num       # recebido na hora
    vendas_fiado: Num         # vendido a prazo no período
    recebido_fiado: Num       # pagamentos de fiado recebidos no período
    outras_receitas: Num
    total_recebido: Num       # dinheiro que de fato entrou
    despesas: Num
    cmv: Num                  # custo das mercadorias vendidas
    lucro_bruto: Num          # faturamento - CMV
    lucro_liquido: Num        # lucro bruto + outras receitas - despesas
    saldo_caixa: Num          # total recebido - despesas
    a_receber_total: Num      # todo o fiado pendente (independente do período)
    quantidade_vendas: int
    ticket_medio: Num


class Lancamento(BaseModel):
    data: date
    tipo: Literal["entrada", "saida"]
    origem: str
    descricao: str
    valor: Num


Token.model_rebuild()
