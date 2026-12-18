from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .routers import (auth, clientes, dashboard, estoque, fiado, financeiro, lista_compras, produtos,
                      relatorios, usuarios, vendas)

descricao = """
API do **Mercearia+** — Sistema de Gestão Inteligente para Pequenas Mercearias.

### Como testar pelo Swagger
1. Clique em **Authorize** (cadeado no canto direito).
2. Em *username* coloque o e-mail e em *password* a senha
   (dados de exemplo: `admin@mercearia.com` / `admin123`).
3. Pronto: todas as rotas passam a enviar o token automaticamente.

### Perfis de acesso
- **admin**: tudo, inclusive cadastrar usuários da família
- **gerente**: tudo, menos gerenciar usuários
- **operador**: caixa, clientes, fiado, estoque e lista de compras (sem relatórios financeiros)
"""

app = FastAPI(
    title="Mercearia+ API",
    description=descricao,
    version="1.0.0",
    swagger_ui_parameters={"docExpansion": "none", "persistAuthorization": True},
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (auth, usuarios, dashboard, clientes, fiado, produtos, estoque, lista_compras, vendas,
          financeiro, relatorios):
    app.include_router(r.router)


@app.get("/", tags=["Status"])
def status():
    return {"sistema": "Mercearia+", "status": "online", "documentacao": "/docs"}
