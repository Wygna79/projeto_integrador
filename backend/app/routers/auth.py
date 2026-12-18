from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Estabelecimento, Usuario
from ..schemas import EstabelecimentoOut, EstabelecimentoUpdate, RegistroIn, Token, TrocaSenhaIn, UsuarioOut
from ..security import criar_token, exigir_perfil, gerar_hash, usuario_atual, verificar_senha

router = APIRouter(prefix="/auth", tags=["Autenticação"])


@router.post("/login", response_model=Token, summary="Entrar no sistema")
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    """No Swagger, use o botão **Authorize**: em *username* coloque o e-mail."""
    usuario = db.scalar(select(Usuario).where(Usuario.email == form.username.lower().strip()))
    if not usuario or not verificar_senha(form.password, usuario.senha_hash):
        raise HTTPException(status_code=401, detail="E-mail ou senha incorretos.")
    if not usuario.ativo:
        raise HTTPException(status_code=403, detail="Usuário desativado. Fale com o administrador.")
    return Token(access_token=criar_token(usuario), usuario=UsuarioOut.model_validate(usuario))


@router.post("/registrar", response_model=Token, status_code=201,
             summary="Cadastrar nova mercearia + administrador")
def registrar(dados: RegistroIn, db: Session = Depends(get_db)):
    email = dados.email.lower()
    if db.scalar(select(Usuario).where(Usuario.email == email)):
        raise HTTPException(400, "Já existe um usuário com este e-mail.")
    estab = Estabelecimento(nome=dados.nome_estabelecimento)
    db.add(estab)
    db.flush()
    usuario = Usuario(estabelecimento_id=estab.id, nome=dados.nome, email=email,
                      senha_hash=gerar_hash(dados.senha), perfil="admin")
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    return Token(access_token=criar_token(usuario), usuario=UsuarioOut.model_validate(usuario))


@router.get("/me", response_model=UsuarioOut, summary="Dados do usuário logado")
def me(usuario: Usuario = Depends(usuario_atual)):
    return usuario


@router.put("/minha-senha", status_code=204, summary="Trocar a própria senha")
def trocar_senha(dados: TrocaSenhaIn, db: Session = Depends(get_db), usuario: Usuario = Depends(usuario_atual)):
    if not verificar_senha(dados.senha_atual, usuario.senha_hash):
        raise HTTPException(400, "A senha atual está incorreta.")
    usuario.senha_hash = gerar_hash(dados.nova_senha)
    db.commit()


@router.get("/estabelecimento", response_model=EstabelecimentoOut)
def ver_estabelecimento(usuario: Usuario = Depends(usuario_atual)):
    return usuario.estabelecimento


@router.put("/estabelecimento", response_model=EstabelecimentoOut)
def editar_estabelecimento(dados: EstabelecimentoUpdate, db: Session = Depends(get_db),
                           usuario: Usuario = Depends(exigir_perfil("admin"))):
    estab = usuario.estabelecimento
    for campo, valor in dados.model_dump(exclude_unset=True).items():
        setattr(estab, campo, valor)
    db.commit()
    db.refresh(estab)
    return estab
