from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Usuario
from ..schemas import UsuarioIn, UsuarioOut, UsuarioUpdate
from ..security import exigir_perfil, gerar_hash

router = APIRouter(prefix="/usuarios", tags=["Usuários (família)"])
somente_admin = exigir_perfil("admin")


@router.get("", response_model=list[UsuarioOut])
def listar(db: Session = Depends(get_db), usuario: Usuario = Depends(somente_admin)):
    return db.scalars(select(Usuario).where(Usuario.estabelecimento_id == usuario.estabelecimento_id)
                      .order_by(Usuario.nome)).all()


@router.post("", response_model=UsuarioOut, status_code=201)
def criar(dados: UsuarioIn, db: Session = Depends(get_db), usuario: Usuario = Depends(somente_admin)):
    email = dados.email.lower()
    if db.scalar(select(Usuario).where(Usuario.email == email)):
        raise HTTPException(400, "Já existe um usuário com este e-mail.")
    novo = Usuario(estabelecimento_id=usuario.estabelecimento_id, nome=dados.nome, email=email,
                   senha_hash=gerar_hash(dados.senha), perfil=dados.perfil)
    db.add(novo)
    db.commit()
    db.refresh(novo)
    return novo


@router.put("/{usuario_id}", response_model=UsuarioOut)
def editar(usuario_id: int, dados: UsuarioUpdate, db: Session = Depends(get_db),
           usuario: Usuario = Depends(somente_admin)):
    alvo = db.get(Usuario, usuario_id)
    if not alvo or alvo.estabelecimento_id != usuario.estabelecimento_id:
        raise HTTPException(404, "Usuário não encontrado.")
    if alvo.id == usuario.id and (dados.ativo is False or (dados.perfil and dados.perfil != "admin")):
        raise HTTPException(400, "Você não pode desativar nem rebaixar o seu próprio usuário.")
    valores = dados.model_dump(exclude_unset=True)
    if senha := valores.pop("senha", None):
        alvo.senha_hash = gerar_hash(senha)
    for campo, valor in valores.items():
        setattr(alvo, campo, valor)
    db.commit()
    db.refresh(alvo)
    return alvo
