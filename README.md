# Caderneta Digital — Sistema de Gestão Inteligente para Pequenas Mercearias

Sistema web para controlar **fiado, clientes, produtos, estoque, validade, lista de compras, vendas e financeiro** de uma pequena mercearia.

| Camada | Tecnologias |
|---|---|
| Banco de dados | PostgreSQL (scripts SQL para rodar no **DBeaver**) |
| Backend / API | Python, FastAPI, SQLAlchemy, Alembic, JWT — documentação automática no **Swagger** |
| Frontend | React (JSX) + Vite, Recharts (gráficos), Lucide React (ícones), CSS próprio com Poppins |

```
Caderneta Digital/
├── database/              ← scripts SQL (abrir no DBeaver)
│   ├── 01_schema.sql         cria as 15 tabelas
│   ├── 02_views.sql          consultas prontas (dívidas, estoque baixo, validade, resumo mensal)
│   └── 03_dados_exemplo.sql  dados para teste/apresentação (opcional)
├── backend/               ← API em Python (FastAPI)
│   ├── app/
│   │   ├── main.py           inicia a API
│   │   ├── config.py         lê o arquivo .env
│   │   ├── database.py       conexão com o PostgreSQL
│   │   ├── models.py         tabelas em Python (SQLAlchemy)
│   │   ├── schemas.py        formato dos dados da API (Pydantic)
│   │   ├── security.py       login, senha, token JWT e permissões
│   │   ├── services.py       regras de negócio (baixa de estoque, pagamentos)
│   │   └── routers/          um arquivo por módulo (clientes, fiado, produtos, estoque…)
│   ├── alembic/              controle de alterações futuras no banco
│   └── requirements.txt
└── frontend/              ← interface em React (JSX)
    └── src/
        ├── api.js            todas as chamadas para a API
        ├── auth.jsx          login / sessão
        ├── components/       peças reutilizáveis (layout, modal, cards, formulários)
        └── pages/            uma tela por arquivo
```

---

## 1. Pré-requisitos

- **PostgreSQL** 14 ou mais novo
- **DBeaver** (Community)
- **Python** 3.11 ou mais novo
- **Node.js** 18 ou mais novo

## 2. Banco de dados (DBeaver)

1. No DBeaver, conecte no seu PostgreSQL (usuário `postgres`).
2. Clique com o botão direito em *Databases* → **Create New Database** → nome `mercearia_mais`.
3. Selecione o banco `mercearia_mais`, abra um **SQL Editor** (`Ctrl+]`).
4. Abra o arquivo `database/01_schema.sql` e execute **como script**: `Alt+X`.
5. Faça o mesmo com `02_views.sql`.
6. (Opcional) Execute `03_dados_exemplo.sql` para ter dados de teste.
7. Em *Tables* aparecem as tabelas; em *Views* ficam as consultas prontas (ex.: `vw_dividas_abertas`).
   Para ver o diagrama: botão direito no schema `public` → **View Diagram**.

> ⚠️ O `01_schema.sql` apaga e recria as tabelas. Rode de novo só se quiser zerar o banco.

## 3. Backend (Python + FastAPI + Swagger)

```bash
cd backend
python -m venv venv
# Windows:            venv\Scripts\activate
# Linux / Mac:        source venv/bin/activate
pip install -r requirements.txt

# configure a conexão
copy .env.example .env        # Windows  (Linux/Mac: cp .env.example .env)
# abra o .env e ajuste usuário/senha do PostgreSQL na DATABASE_URL

# avisa o Alembic que o banco já foi criado pelo script SQL (só na primeira vez)
alembic stamp head

uvicorn app.main:app --reload
```

- API: http://localhost:8000
- **Swagger: http://localhost:8000/docs**
  1. Clique em **Authorize** (cadeado).
  2. *username* = `admin@mercearia.com`, *password* = `admin123` (dados de exemplo).
  3. Teste qualquer rota com **Try it out**.

## 4. Frontend (React JSX)

Em outro terminal:

```bash
cd frontend
npm install
copy .env.example .env        # (Linux/Mac: cp .env.example .env)
npm run dev
```

Acesse **http://localhost:5173**. Logins de exemplo:

| E-mail | Senha | Perfil |
|---|---|---|
| admin@mercearia.com | admin123 | Administrador |
| operador@mercearia.com | operador123 | Operador (sem financeiro) |

Sem os dados de exemplo, use **"Cadastrar mercearia"** na tela de login.

Para abrir no celular na mesma rede Wi-Fi: use o IP do computador (ex.: `http://192.168.0.10:5173`),
coloque `VITE_API_URL=http://192.168.0.10:8000` no `.env` do frontend, adicione esse endereço em
`CORS_ORIGINS` no `.env` do backend e rode o backend com `uvicorn app.main:app --reload --host 0.0.0.0`.

---

## 5. Funcionalidades

| Módulo | O que faz |
|---|---|
| **Painel** | Vendas do dia, fiado a receber/vencido, estoque baixo, validade, faturamento, lucro, gráfico de 14 dias, atalhos |
| **Caixa / Vendas** | Venda com vários produtos, leitor de código de barras (Enter), desconto, troco, 5 formas de pagamento. Baixa o estoque e, se for fiado, cria a dívida sozinho. Histórico e cancelamento (devolve o estoque) |
| **Clientes** | Cadastro, busca, total devido, histórico de dívidas e compras |
| **Fiado** | Lançar dívida (inclusive antigas do caderno), vencimento opcional, **dias desde a compra × dias de atraso**, pagamento parcial/total, pagamento que abate as dívidas mais antigas primeiro |
| **Produtos** | Cadastro com categoria, fornecedor, código, preço de compra/venda, margem, estoque mínimo |
| **Estoque** | Entrada (com lote e validade), saída, ajuste por contagem, histórico com usuário responsável, alertas de estoque baixo e vencimento. A baixa usa primeiro os lotes que vencem antes (FEFO) |
| **Lista de compras** | Itens manuais ou automáticos (produtos abaixo do mínimo), prioridade, marcar comprado, enviar pelo WhatsApp |
| **Financeiro** | Despesas, outras receitas, extrato, **faturamento × recebido × a receber**, CMV, lucro bruto e líquido |
| **Relatórios** | Vendas, mais vendidos, baixa movimentação, estoque, validade, dívidas, pagamentos, receitas × despesas, resultado mensal — com gráficos e exportação CSV (Excel) |
| **Configurações** | Usuários da família com perfis, dados da mercearia, troca de senha |

### Perfis de acesso
- **Administrador**: tudo, inclusive cadastrar usuários.
- **Gerente**: tudo, menos usuários.
- **Operador**: caixa, clientes, fiado, produtos, estoque e lista de compras. Não vê financeiro nem relatórios.

### Regras de negócio importantes
- **Tempo da dívida ≠ atraso.** `dias_decorridos` conta desde a compra (todo fiado tem). `dias_atraso` só existe quando foi combinado um vencimento e ele já passou.
- **Faturamento ≠ dinheiro recebido.** Venda fiado entra no faturamento no dia da venda, mas só entra no caixa quando o cliente paga.
- **Lucro bruto** = faturamento − custo das mercadorias vendidas (o custo de cada item fica gravado na venda).
  **Lucro líquido** = lucro bruto + outras receitas − despesas.
- A quantidade do produto só muda por movimentação (venda, entrada, saída, ajuste), então todo o estoque tem histórico.
- Cada movimentação, venda, pagamento e despesa guarda o usuário que fez.
- Cada mercearia só vê os próprios dados (campo `estabelecimento_id`).

---

## 6. Rotas principais da API

| Grupo | Rotas |
|---|---|
| Autenticação | `POST /auth/login` · `POST /auth/registrar` · `GET /auth/me` · `PUT /auth/minha-senha` |
| Usuários | `GET/POST /usuarios` · `PUT /usuarios/{id}` |
| Dashboard | `GET /dashboard` |
| Clientes | `GET/POST /clientes` · `GET/PUT/DELETE /clientes/{id}` · `/clientes/{id}/dividas` · `/clientes/{id}/compras` |
| Fiado | `GET/POST /fiado` · `POST /fiado/{id}/pagamentos` · `POST /fiado/cliente/{id}/pagar` · `POST /fiado/{id}/cancelar` · `GET /fiado/resumo/geral` |
| Produtos | `/produtos` · `/categorias` · `/fornecedores` · `/produtos/{id}/lotes` |
| Estoque | `POST/GET /estoque/movimentacoes` · `/estoque/alertas/estoque-baixo` · `/estoque/alertas/validade` |
| Lista de compras | `/listas-compras` · `/listas-compras/{id}/itens` · `/listas-compras/{id}/sugerir` · `/listas-compras/{id}/concluir` |
| Vendas | `POST/GET /vendas` · `POST /vendas/{id}/cancelar` |
| Financeiro | `/financeiro/resumo` · `/financeiro/extrato` · `/financeiro/serie-diaria` · `/financeiro/despesas` · `/financeiro/receitas` |
| Relatórios | `/relatorios/vendas` · `/mais-vendidos` · `/baixa-movimentacao` · `/estoque` · `/vencimento` · `/dividas` · `/pagamentos` · `/receitas-despesas` · `/resultado` · `/categorias` |

Todas aparecem com exemplos no Swagger (`/docs`).

## 7. Alterando o banco depois (Alembic)

O `models.py` está alinhado com o `01_schema.sql`. Para acrescentar uma coluna, por exemplo:

```bash
# 1. edite app/models.py
alembic revision --autogenerate -m "adiciona coluna x"
alembic upgrade head
```

## 8. Git (fluxo combinado no projeto)

```bash
git checkout -b develop
git checkout -b feature/fiado develop
# ... commits ...
git push origin feature/fiado     # abrir Pull Request para develop
```

Sugestão de divisão pelas pastas: **Integrante 1** → `routers/produtos.py`, `estoque.py`, `lista_compras.py` e as telas `Produtos`, `Estoque`, `ListaCompras`, `Dashboard`.
**Integrante 2** → `routers/clientes.py`, `fiado.py`, `financeiro.py`, `relatorios.py` e as telas `Clientes`, `ClienteDetalhe`, `Fiado`, `Financeiro`, `Relatorios`.
**Juntos** → `vendas.py` / `Vendas.jsx`, `auth.py`, `models.py`, `schemas.py`.
