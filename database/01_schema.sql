-- =====================================================================
--  MERCEARIA+ — Script de criação do banco de dados (PostgreSQL)
--  Como usar no DBeaver:
--    1. Crie o banco:  CREATE DATABASE mercearia_mais;
--    2. Conecte no banco "mercearia_mais"
--    3. Abra este arquivo e execute com Alt+X (Executar script)
--    4. Depois execute 02_views.sql e, se quiser dados de exemplo, 03_dados_exemplo.sql
-- =====================================================================

DROP TABLE IF EXISTS itens_lista_compras, listas_compras, receitas, despesas, pagamentos,
    contas_receber, itens_venda, vendas, movimentacoes_estoque, lotes, produtos,
    fornecedores, categorias, clientes, usuarios, estabelecimentos CASCADE;

-- ---------------------------------------------------------------------
-- Estabelecimentos e usuários
-- ---------------------------------------------------------------------
CREATE TABLE estabelecimentos (
    id          SERIAL PRIMARY KEY,
    nome        VARCHAR(120) NOT NULL,
    cnpj        VARCHAR(20),
    telefone    VARCHAR(20),
    endereco    VARCHAR(200),
    criado_em   TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE usuarios (
    id                 SERIAL PRIMARY KEY,
    estabelecimento_id INTEGER NOT NULL REFERENCES estabelecimentos(id) ON DELETE CASCADE,
    nome               VARCHAR(120) NOT NULL,
    email              VARCHAR(120) NOT NULL UNIQUE,
    senha_hash         VARCHAR(200) NOT NULL,
    perfil             VARCHAR(20)  NOT NULL DEFAULT 'operador'
                       CHECK (perfil IN ('admin', 'gerente', 'operador')),
    ativo              BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em          TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- Clientes
-- ---------------------------------------------------------------------
CREATE TABLE clientes (
    id                 SERIAL PRIMARY KEY,
    estabelecimento_id INTEGER NOT NULL REFERENCES estabelecimentos(id) ON DELETE CASCADE,
    nome               VARCHAR(120) NOT NULL,
    telefone           VARCHAR(20),
    endereco           VARCHAR(200),
    observacoes        TEXT,
    ativo              BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em          TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_clientes_estab_nome ON clientes (estabelecimento_id, nome);

-- ---------------------------------------------------------------------
-- Produtos, categorias, fornecedores
-- ---------------------------------------------------------------------
CREATE TABLE categorias (
    id                 SERIAL PRIMARY KEY,
    estabelecimento_id INTEGER NOT NULL REFERENCES estabelecimentos(id) ON DELETE CASCADE,
    nome               VARCHAR(80) NOT NULL,
    UNIQUE (estabelecimento_id, nome)
);

CREATE TABLE fornecedores (
    id                 SERIAL PRIMARY KEY,
    estabelecimento_id INTEGER NOT NULL REFERENCES estabelecimentos(id) ON DELETE CASCADE,
    nome               VARCHAR(120) NOT NULL,
    telefone           VARCHAR(20),
    email              VARCHAR(120),
    observacoes        TEXT
);

CREATE TABLE produtos (
    id                 SERIAL PRIMARY KEY,
    estabelecimento_id INTEGER NOT NULL REFERENCES estabelecimentos(id) ON DELETE CASCADE,
    categoria_id       INTEGER REFERENCES categorias(id) ON DELETE SET NULL,
    fornecedor_id      INTEGER REFERENCES fornecedores(id) ON DELETE SET NULL,
    codigo             VARCHAR(50),
    nome               VARCHAR(120) NOT NULL,
    descricao          TEXT,
    unidade            VARCHAR(10) NOT NULL DEFAULT 'un',
    preco_compra       NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (preco_compra >= 0),
    preco_venda        NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (preco_venda >= 0),
    quantidade         NUMERIC(12,3) NOT NULL DEFAULT 0,
    estoque_minimo     NUMERIC(12,3) NOT NULL DEFAULT 0,
    ativo              BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em          TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (estabelecimento_id, codigo)
);
CREATE INDEX idx_produtos_estab_nome ON produtos (estabelecimento_id, nome);

-- Lotes: cada entrada com validade gera um lote
CREATE TABLE lotes (
    id             SERIAL PRIMARY KEY,
    produto_id     INTEGER NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
    codigo_lote    VARCHAR(50),
    quantidade     NUMERIC(12,3) NOT NULL DEFAULT 0,
    data_validade  DATE,
    data_entrada   DATE NOT NULL DEFAULT CURRENT_DATE
);
CREATE INDEX idx_lotes_validade ON lotes (data_validade);

-- ---------------------------------------------------------------------
-- Vendas
-- ---------------------------------------------------------------------
CREATE TABLE vendas (
    id                 SERIAL PRIMARY KEY,
    estabelecimento_id INTEGER NOT NULL REFERENCES estabelecimentos(id) ON DELETE CASCADE,
    cliente_id         INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
    usuario_id         INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    data_venda         TIMESTAMP NOT NULL DEFAULT NOW(),
    valor_bruto        NUMERIC(12,2) NOT NULL DEFAULT 0,
    desconto           NUMERIC(12,2) NOT NULL DEFAULT 0,
    valor_total        NUMERIC(12,2) NOT NULL DEFAULT 0,
    forma_pagamento    VARCHAR(20) NOT NULL
                       CHECK (forma_pagamento IN ('dinheiro','pix','cartao_debito','cartao_credito','fiado')),
    status             VARCHAR(20) NOT NULL DEFAULT 'concluida'
                       CHECK (status IN ('concluida','cancelada')),
    observacoes        TEXT
);
CREATE INDEX idx_vendas_estab_data ON vendas (estabelecimento_id, data_venda);

CREATE TABLE itens_venda (
    id              SERIAL PRIMARY KEY,
    venda_id        INTEGER NOT NULL REFERENCES vendas(id) ON DELETE CASCADE,
    produto_id      INTEGER NOT NULL REFERENCES produtos(id),
    quantidade      NUMERIC(12,3) NOT NULL CHECK (quantidade > 0),
    preco_unitario  NUMERIC(12,2) NOT NULL,
    custo_unitario  NUMERIC(12,2) NOT NULL DEFAULT 0,   -- usado no cálculo do CMV
    subtotal        NUMERIC(12,2) NOT NULL
);

-- Histórico de entradas, saídas e ajustes de estoque
CREATE TABLE movimentacoes_estoque (
    id                    SERIAL PRIMARY KEY,
    estabelecimento_id    INTEGER NOT NULL REFERENCES estabelecimentos(id) ON DELETE CASCADE,
    produto_id            INTEGER NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
    lote_id               INTEGER REFERENCES lotes(id) ON DELETE SET NULL,
    venda_id              INTEGER REFERENCES vendas(id) ON DELETE SET NULL,
    usuario_id            INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    tipo                  VARCHAR(10) NOT NULL CHECK (tipo IN ('entrada','saida','ajuste')),
    quantidade            NUMERIC(12,3) NOT NULL,
    quantidade_anterior   NUMERIC(12,3) NOT NULL,
    quantidade_posterior  NUMERIC(12,3) NOT NULL,
    motivo                VARCHAR(200),
    criado_em             TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_mov_produto ON movimentacoes_estoque (produto_id, criado_em);

-- ---------------------------------------------------------------------
-- Fiado: contas a receber e pagamentos
-- ---------------------------------------------------------------------
CREATE TABLE contas_receber (
    id                 SERIAL PRIMARY KEY,
    estabelecimento_id INTEGER NOT NULL REFERENCES estabelecimentos(id) ON DELETE CASCADE,
    cliente_id         INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
    venda_id           INTEGER REFERENCES vendas(id) ON DELETE SET NULL,
    usuario_id         INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    descricao          VARCHAR(200),
    valor_original     NUMERIC(12,2) NOT NULL CHECK (valor_original > 0),
    valor_pago         NUMERIC(12,2) NOT NULL DEFAULT 0,
    data_compra        DATE NOT NULL DEFAULT CURRENT_DATE,
    data_vencimento    DATE,               -- opcional: nem todo fiado tem vencimento
    status             VARCHAR(20) NOT NULL DEFAULT 'aberta'
                       CHECK (status IN ('aberta','parcial','quitada','cancelada')),
    criado_em          TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_contas_cliente ON contas_receber (cliente_id, status);

CREATE TABLE pagamentos (
    id               SERIAL PRIMARY KEY,
    conta_id         INTEGER NOT NULL REFERENCES contas_receber(id) ON DELETE CASCADE,
    usuario_id       INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    valor            NUMERIC(12,2) NOT NULL CHECK (valor > 0),
    data_pagamento   DATE NOT NULL DEFAULT CURRENT_DATE,
    forma_pagamento  VARCHAR(20) NOT NULL DEFAULT 'dinheiro',
    observacao       VARCHAR(200),
    criado_em        TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- Financeiro: despesas e outras receitas
-- ---------------------------------------------------------------------
CREATE TABLE despesas (
    id                 SERIAL PRIMARY KEY,
    estabelecimento_id INTEGER NOT NULL REFERENCES estabelecimentos(id) ON DELETE CASCADE,
    usuario_id         INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    categoria          VARCHAR(60) NOT NULL DEFAULT 'Outros',
    descricao          VARCHAR(200) NOT NULL,
    valor              NUMERIC(12,2) NOT NULL CHECK (valor > 0),
    data_despesa       DATE NOT NULL DEFAULT CURRENT_DATE,
    forma_pagamento    VARCHAR(20) NOT NULL DEFAULT 'dinheiro',
    criado_em          TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Receitas que não vêm de vendas (ex.: recarga de celular, aluguel de freezer)
CREATE TABLE receitas (
    id                 SERIAL PRIMARY KEY,
    estabelecimento_id INTEGER NOT NULL REFERENCES estabelecimentos(id) ON DELETE CASCADE,
    usuario_id         INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    categoria          VARCHAR(60) NOT NULL DEFAULT 'Outros',
    descricao          VARCHAR(200) NOT NULL,
    valor              NUMERIC(12,2) NOT NULL CHECK (valor > 0),
    data_receita       DATE NOT NULL DEFAULT CURRENT_DATE,
    criado_em          TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- Lista de compras
-- ---------------------------------------------------------------------
CREATE TABLE listas_compras (
    id                 SERIAL PRIMARY KEY,
    estabelecimento_id INTEGER NOT NULL REFERENCES estabelecimentos(id) ON DELETE CASCADE,
    nome               VARCHAR(120) NOT NULL,
    status             VARCHAR(20) NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta','concluida')),
    criado_em          TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE itens_lista_compras (
    id                       SERIAL PRIMARY KEY,
    lista_id                 INTEGER NOT NULL REFERENCES listas_compras(id) ON DELETE CASCADE,
    produto_id               INTEGER REFERENCES produtos(id) ON DELETE SET NULL,
    descricao                VARCHAR(120) NOT NULL,
    quantidade               NUMERIC(12,3) NOT NULL DEFAULT 1,
    prioridade               VARCHAR(10) NOT NULL DEFAULT 'media' CHECK (prioridade IN ('baixa','media','alta')),
    comprado                 BOOLEAN NOT NULL DEFAULT FALSE,
    sugerido_automaticamente BOOLEAN NOT NULL DEFAULT FALSE,
    criado_em                TIMESTAMP NOT NULL DEFAULT NOW()
);
