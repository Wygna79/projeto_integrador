"""Autenticação: hash de senha (bcrypt), token JWT e controle de permissões."""
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import Usuario

# tokenUrl faz o botão "Authorize" do Swagger funcionar
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


def gerar_hash(senha: str) -> str:
    return bcrypt.hashpw(senha.encode(), bcrypt.gensalt()).decode()


def verificar_senha(senha: str, senha_hash: str) -> bool:
    try:
        return bcrypt.checkpw(senha.encode(), senha_hash.encode())
    except ValueError:
        return False


def criar_token(usuario: Usuario) -> str:
    expira = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    dados = {"sub": str(usuario.id), "perfil": usuario.perfil, "exp": expira}
    return jwt.encode(dados, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def usuario_atual(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> Usuario:
    erro = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Sessão inválida ou expirada. Faça login novamente.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        dados = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        usuario_id = int(dados.get("sub"))
    except (jwt.PyJWTError, TypeError, ValueError):
        raise erro
    usuario = db.get(Usuario, usuario_id)
    if not usuario or not usuario.ativo:
        raise erro
    return usuario


def exigir_perfil(*perfis: str):
    """Uso: Depends(exigir_perfil('admin', 'gerente'))"""

    def verificador(usuario: Usuario = Depends(usuario_atual)) -> Usuario:
        if usuario.perfil not in perfis:
            raise HTTPException(status_code=403, detail="Você não tem permissão para esta operação.")
        return usuario

    return verificador


# Atalhos de permissão
GESTAO = ("admin", "gerente")      # financeiro, relatórios, exclusões
TODOS = ("admin", "gerente", "operador")
