"""Modelos SQLAlchemy — espelham as tabelas de database/01_schema.sql."""
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (Boolean, Date, DateTime, ForeignKey, Index, Numeric, String, Text, UniqueConstraint,
                        func)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base

Dinheiro = Numeric(12, 2)
Qtd = Numeric(12, 3)


class Estabelecimento(Base):
    __tablename__ = "estabelecimentos"
    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(120))
    cnpj: Mapped[str | None] = mapped_column(String(20))
    telefone: Mapped[str | None] = mapped_column(String(20))
    endereco: Mapped[str | None] = mapped_column(String(200))
    criado_em: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class Usuario(Base):
    __tablename__ = "usuarios"
    id: Mapped[int] = mapped_column(primary_key=True)
    estabelecimento_id: Mapped[int] = mapped_column(ForeignKey("estabelecimentos.id", ondelete="CASCADE"))
    nome: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(120), unique=True)
    senha_hash: Mapped[str] = mapped_column(String(200))
    perfil: Mapped[str] = mapped_column(String(20), default="operador")
    ativo: Mapped[bool] = mapped_column(Boolean, default=True)
    criado_em: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    estabelecimento: Mapped[Estabelecimento] = relationship()


class Cliente(Base):
    __tablename__ = "clientes"
    __table_args__ = (Index("idx_clientes_estab_nome", "estabelecimento_id", "nome"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    estabelecimento_id: Mapped[int] = mapped_column(ForeignKey("estabelecimentos.id", ondelete="CASCADE"))
    nome: Mapped[str] = mapped_column(String(120))
    telefone: Mapped[str | None] = mapped_column(String(20))
    endereco: Mapped[str | None] = mapped_column(String(200))
    observacoes: Mapped[str | None] = mapped_column(Text)
    ativo: Mapped[bool] = mapped_column(Boolean, default=True)
    criado_em: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    contas: Mapped[list["ContaReceber"]] = relationship(back_populates="cliente")


class Categoria(Base):
    __tablename__ = "categorias"
    __table_args__ = (UniqueConstraint("estabelecimento_id", "nome"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    estabelecimento_id: Mapped[int] = mapped_column(ForeignKey("estabelecimentos.id", ondelete="CASCADE"))
    nome: Mapped[str] = mapped_column(String(80))


class Fornecedor(Base):
    __tablename__ = "fornecedores"
    id: Mapped[int] = mapped_column(primary_key=True)
    estabelecimento_id: Mapped[int] = mapped_column(ForeignKey("estabelecimentos.id", ondelete="CASCADE"))
    nome: Mapped[str] = mapped_column(String(120))
    telefone: Mapped[str | None] = mapped_column(String(20))
    email: Mapped[str | None] = mapped_column(String(120))
    observacoes: Mapped[str | None] = mapped_column(Text)


class Produto(Base):
    __tablename__ = "produtos"
    __table_args__ = (UniqueConstraint("estabelecimento_id", "codigo"), Index("idx_produtos_estab_nome", "estabelecimento_id", "nome"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    estabelecimento_id: Mapped[int] = mapped_column(ForeignKey("estabelecimentos.id", ondelete="CASCADE"))
    categoria_id: Mapped[int | None] = mapped_column(ForeignKey("categorias.id", ondelete="SET NULL"))
    fornecedor_id: Mapped[int | None] = mapped_column(ForeignKey("fornecedores.id", ondelete="SET NULL"))
    codigo: Mapped[str | None] = mapped_column(String(50))
    nome: Mapped[str] = mapped_column(String(120))
    descricao: Mapped[str | None] = mapped_column(Text)
    unidade: Mapped[str] = mapped_column(String(10), default="un")
    preco_compra: Mapped[Decimal] = mapped_column(Dinheiro, default=0)
    preco_venda: Mapped[Decimal] = mapped_column(Dinheiro, default=0)
    quantidade: Mapped[Decimal] = mapped_column(Qtd, default=0)
    estoque_minimo: Mapped[Decimal] = mapped_column(Qtd, default=0)
    ativo: Mapped[bool] = mapped_column(Boolean, default=True)
    criado_em: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    categoria: Mapped[Categoria | None] = relationship()
    fornecedor: Mapped[Fornecedor | None] = relationship()
    lotes: Mapped[list["Lote"]] = relationship(back_populates="produto", cascade="all, delete-orphan")


class Lote(Base):
    __tablename__ = "lotes"
    __table_args__ = (Index("idx_lotes_validade", "data_validade"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    produto_id: Mapped[int] = mapped_column(ForeignKey("produtos.id", ondelete="CASCADE"))
    codigo_lote: Mapped[str | None] = mapped_column(String(50))
    quantidade: Mapped[Decimal] = mapped_column(Qtd, default=0)
    data_validade: Mapped[date | None] = mapped_column(Date)
    data_entrada: Mapped[date] = mapped_column(Date, server_default=func.current_date())

    produto: Mapped[Produto] = relationship(back_populates="lotes")


class MovimentacaoEstoque(Base):
    __tablename__ = "movimentacoes_estoque"
    __table_args__ = (Index("idx_mov_produto", "produto_id", "criado_em"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    estabelecimento_id: Mapped[int] = mapped_column(ForeignKey("estabelecimentos.id", ondelete="CASCADE"))
    produto_id: Mapped[int] = mapped_column(ForeignKey("produtos.id", ondelete="CASCADE"))
    lote_id: Mapped[int | None] = mapped_column(ForeignKey("lotes.id", ondelete="SET NULL"))
    venda_id: Mapped[int | None] = mapped_column(ForeignKey("vendas.id", ondelete="SET NULL"))
    usuario_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))
    tipo: Mapped[str] = mapped_column(String(10))
    quantidade: Mapped[Decimal] = mapped_column(Qtd)
    quantidade_anterior: Mapped[Decimal] = mapped_column(Qtd)
    quantidade_posterior: Mapped[Decimal] = mapped_column(Qtd)
    motivo: Mapped[str | None] = mapped_column(String(200))
    criado_em: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    produto: Mapped[Produto] = relationship()
    usuario: Mapped[Usuario | None] = relationship()


class Venda(Base):
    __tablename__ = "vendas"
    __table_args__ = (Index("idx_vendas_estab_data", "estabelecimento_id", "data_venda"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    estabelecimento_id: Mapped[int] = mapped_column(ForeignKey("estabelecimentos.id", ondelete="CASCADE"))
    cliente_id: Mapped[int | None] = mapped_column(ForeignKey("clientes.id", ondelete="SET NULL"))
    usuario_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))
    data_venda: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    valor_bruto: Mapped[Decimal] = mapped_column(Dinheiro, default=0)
    desconto: Mapped[Decimal] = mapped_column(Dinheiro, default=0)
    valor_total: Mapped[Decimal] = mapped_column(Dinheiro, default=0)
    forma_pagamento: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(20), default="concluida")
    observacoes: Mapped[str | None] = mapped_column(Text)

    cliente: Mapped[Cliente | None] = relationship()
    usuario: Mapped[Usuario | None] = relationship()
    itens: Mapped[list["ItemVenda"]] = relationship(back_populates="venda", cascade="all, delete-orphan")


class ItemVenda(Base):
    __tablename__ = "itens_venda"
    id: Mapped[int] = mapped_column(primary_key=True)
    venda_id: Mapped[int] = mapped_column(ForeignKey("vendas.id", ondelete="CASCADE"))
    produto_id: Mapped[int] = mapped_column(ForeignKey("produtos.id"))
    quantidade: Mapped[Decimal] = mapped_column(Qtd)
    preco_unitario: Mapped[Decimal] = mapped_column(Dinheiro)
    custo_unitario: Mapped[Decimal] = mapped_column(Dinheiro, default=0)
    subtotal: Mapped[Decimal] = mapped_column(Dinheiro)

    venda: Mapped[Venda] = relationship(back_populates="itens")
    produto: Mapped[Produto] = relationship()


class ContaReceber(Base):
    __tablename__ = "contas_receber"
    __table_args__ = (Index("idx_contas_cliente", "cliente_id", "status"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    estabelecimento_id: Mapped[int] = mapped_column(ForeignKey("estabelecimentos.id", ondelete="CASCADE"))
    cliente_id: Mapped[int] = mapped_column(ForeignKey("clientes.id", ondelete="CASCADE"))
    venda_id: Mapped[int | None] = mapped_column(ForeignKey("vendas.id", ondelete="SET NULL"))
    usuario_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))
    descricao: Mapped[str | None] = mapped_column(String(200))
    valor_original: Mapped[Decimal] = mapped_column(Dinheiro)
    valor_pago: Mapped[Decimal] = mapped_column(Dinheiro, default=0)
    data_compra: Mapped[date] = mapped_column(Date, server_default=func.current_date())
    data_vencimento: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), default="aberta")
    criado_em: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    cliente: Mapped[Cliente] = relationship(back_populates="contas")
    pagamentos: Mapped[list["Pagamento"]] = relationship(
        back_populates="conta", cascade="all, delete-orphan", order_by="Pagamento.data_pagamento"
    )

    # ---- Regras de negócio calculadas ----
    @property
    def saldo(self) -> Decimal:
        return (self.valor_original or 0) - (self.valor_pago or 0)

    @property
    def dias_decorridos(self) -> int:
        """Dias desde a compra (vale para qualquer fiado)."""
        return (date.today() - self.data_compra).days

    @property
    def dias_atraso(self) -> int:
        """Dias de atraso — só existe quando há vencimento definido."""
        if self.status in ("quitada", "cancelada") or not self.data_vencimento:
            return 0
        return max(0, (date.today() - self.data_vencimento).days)

    @property
    def vencida(self) -> bool:
        return self.dias_atraso > 0

    @property
    def cliente_nome(self) -> str | None:
        return self.cliente.nome if self.cliente else None


class Pagamento(Base):
    __tablename__ = "pagamentos"
    id: Mapped[int] = mapped_column(primary_key=True)
    conta_id: Mapped[int] = mapped_column(ForeignKey("contas_receber.id", ondelete="CASCADE"))
    usuario_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))
    valor: Mapped[Decimal] = mapped_column(Dinheiro)
    data_pagamento: Mapped[date] = mapped_column(Date, server_default=func.current_date())
    forma_pagamento: Mapped[str] = mapped_column(String(20), default="dinheiro")
    observacao: Mapped[str | None] = mapped_column(String(200))
    criado_em: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    conta: Mapped[ContaReceber] = relationship(back_populates="pagamentos")


class Despesa(Base):
    __tablename__ = "despesas"
    id: Mapped[int] = mapped_column(primary_key=True)
    estabelecimento_id: Mapped[int] = mapped_column(ForeignKey("estabelecimentos.id", ondelete="CASCADE"))
    usuario_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))
    categoria: Mapped[str] = mapped_column(String(60), default="Outros")
    descricao: Mapped[str] = mapped_column(String(200))
    valor: Mapped[Decimal] = mapped_column(Dinheiro)
    data_despesa: Mapped[date] = mapped_column(Date, server_default=func.current_date())
    forma_pagamento: Mapped[str] = mapped_column(String(20), default="dinheiro")
    criado_em: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class Receita(Base):
    __tablename__ = "receitas"
    id: Mapped[int] = mapped_column(primary_key=True)
    estabelecimento_id: Mapped[int] = mapped_column(ForeignKey("estabelecimentos.id", ondelete="CASCADE"))
    usuario_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))
    categoria: Mapped[str] = mapped_column(String(60), default="Outros")
    descricao: Mapped[str] = mapped_column(String(200))
    valor: Mapped[Decimal] = mapped_column(Dinheiro)
    data_receita: Mapped[date] = mapped_column(Date, server_default=func.current_date())
    criado_em: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class ListaCompras(Base):
    __tablename__ = "listas_compras"
    id: Mapped[int] = mapped_column(primary_key=True)
    estabelecimento_id: Mapped[int] = mapped_column(ForeignKey("estabelecimentos.id", ondelete="CASCADE"))
    nome: Mapped[str] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(20), default="aberta")
    criado_em: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    itens: Mapped[list["ItemListaCompras"]] = relationship(
        back_populates="lista", cascade="all, delete-orphan", order_by="ItemListaCompras.id"
    )


class ItemListaCompras(Base):
    __tablename__ = "itens_lista_compras"
    id: Mapped[int] = mapped_column(primary_key=True)
    lista_id: Mapped[int] = mapped_column(ForeignKey("listas_compras.id", ondelete="CASCADE"))
    produto_id: Mapped[int | None] = mapped_column(ForeignKey("produtos.id", ondelete="SET NULL"))
    descricao: Mapped[str] = mapped_column(String(120))
    quantidade: Mapped[Decimal] = mapped_column(Qtd, default=1)
    prioridade: Mapped[str] = mapped_column(String(10), default="media")
    comprado: Mapped[bool] = mapped_column(Boolean, default=False)
    sugerido_automaticamente: Mapped[bool] = mapped_column(Boolean, default=False)
    criado_em: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    lista: Mapped[ListaCompras] = relationship(back_populates="itens")
