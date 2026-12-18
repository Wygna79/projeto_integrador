from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..models import Categoria, Fornecedor, Lote, Produto, Usuario
from ..schemas import (CategoriaIn, CategoriaOut, FornecedorIn, FornecedorOut, LoteOut, ProdutoIn,
                       ProdutoOut, ProdutoUpdate)
from ..security import GESTAO, TODOS, exigir_perfil
from ..services import buscar_do_estabelecimento, movimentar_estoque

router = APIRouter(tags=["Produtos, categorias e fornecedores"])


def produto_para_saida(p: Produto) -> ProdutoOut:
    out = ProdutoOut.model_validate(p)
    out.categoria_nome = p.categoria.nome if p.categoria else None
    out.fornecedor_nome = p.fornecedor.nome if p.fornecedor else None
    out.estoque_baixo = p.ativo and p.quantidade <= p.estoque_minimo
    validades = [l.data_validade for l in p.lotes if l.quantidade > 0 and l.data_validade]
    out.proxima_validade = min(validades) if validades else None
    return out


def _validar_relacionamentos(db: Session, dados, usuario: Usuario):
    if getattr(dados, "categoria_id", None):
        buscar_do_estabelecimento(db, Categoria, dados.categoria_id, usuario, "Categoria")
    if getattr(dados, "fornecedor_id", None):
        buscar_do_estabelecimento(db, Fornecedor, dados.fornecedor_id, usuario, "Fornecedor")


# ------------------------------------------------------------------ Categorias
@router.get("/categorias", response_model=list[CategoriaOut])
def listar_categorias(db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    return db.scalars(select(Categoria).where(Categoria.estabelecimento_id == usuario.estabelecimento_id)
                      .order_by(Categoria.nome)).all()


@router.post("/categorias", response_model=CategoriaOut, status_code=201)
def criar_categoria(dados: CategoriaIn, db: Session = Depends(get_db),
                    usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    cat = Categoria(estabelecimento_id=usuario.estabelecimento_id, nome=dados.nome.strip())
    db.add(cat)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(400, "Já existe uma categoria com esse nome.")
    db.refresh(cat)
    return cat


@router.delete("/categorias/{categoria_id}", status_code=204)
def excluir_categoria(categoria_id: int, db: Session = Depends(get_db),
                      usuario: Usuario = Depends(exigir_perfil(*GESTAO))):
    db.delete(buscar_do_estabelecimento(db, Categoria, categoria_id, usuario, "Categoria"))
    db.commit()


# ------------------------------------------------------------------ Fornecedores
@router.get("/fornecedores", response_model=list[FornecedorOut])
def listar_fornecedores(db: Session = Depends(get_db), usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    return db.scalars(select(Fornecedor).where(Fornecedor.estabelecimento_id == usuario.estabelecimento_id)
                      .order_by(Fornecedor.nome)).all()


@router.post("/fornecedores", response_model=FornecedorOut, status_code=201)
def criar_fornecedor(dados: FornecedorIn, db: Session = Depends(get_db),
                     usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    f = Fornecedor(estabelecimento_id=usuario.estabelecimento_id, **dados.model_dump())
    db.add(f)
    db.commit()
    db.refresh(f)
    return f


@router.put("/fornecedores/{fornecedor_id}", response_model=FornecedorOut)
def editar_fornecedor(fornecedor_id: int, dados: FornecedorIn, db: Session = Depends(get_db),
                      usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    f = buscar_do_estabelecimento(db, Fornecedor, fornecedor_id, usuario, "Fornecedor")
    for campo, valor in dados.model_dump().items():
        setattr(f, campo, valor)
    db.commit()
    db.refresh(f)
    return f


@router.delete("/fornecedores/{fornecedor_id}", status_code=204)
def excluir_fornecedor(fornecedor_id: int, db: Session = Depends(get_db),
                       usuario: Usuario = Depends(exigir_perfil(*GESTAO))):
    db.delete(buscar_do_estabelecimento(db, Fornecedor, fornecedor_id, usuario, "Fornecedor"))
    db.commit()


# ------------------------------------------------------------------ Produtos
@router.get("/produtos", response_model=list[ProdutoOut])
def listar_produtos(
    busca: str | None = Query(None, description="Nome ou código"),
    categoria_id: int | None = None,
    estoque_baixo: bool = False,
    incluir_inativos: bool = False,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(exigir_perfil(*TODOS)),
):
    q = (select(Produto)
         .options(selectinload(Produto.categoria), selectinload(Produto.fornecedor), selectinload(Produto.lotes))
         .where(Produto.estabelecimento_id == usuario.estabelecimento_id).order_by(Produto.nome))
    if not incluir_inativos:
        q = q.where(Produto.ativo.is_(True))
    if busca:
        q = q.where(or_(Produto.nome.ilike(f"%{busca}%"), Produto.codigo == busca.strip()))
    if categoria_id:
        q = q.where(Produto.categoria_id == categoria_id)
    if estoque_baixo:
        q = q.where(Produto.quantidade <= Produto.estoque_minimo)
    return [produto_para_saida(p) for p in db.scalars(q).all()]


@router.post("/produtos", response_model=ProdutoOut, status_code=201)
def criar_produto(dados: ProdutoIn, db: Session = Depends(get_db),
                  usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    _validar_relacionamentos(db, dados, usuario)
    valores = dados.model_dump(exclude={"quantidade_inicial", "validade_inicial"})
    if valores.get("codigo") == "":
        valores["codigo"] = None
    produto = Produto(estabelecimento_id=usuario.estabelecimento_id, quantidade=0, **valores)
    db.add(produto)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(400, "Já existe um produto com esse código.")
    if dados.quantidade_inicial > 0:
        movimentar_estoque(db, produto, "entrada", dados.quantidade_inicial, usuario,
                           motivo="Estoque inicial", data_validade=dados.validade_inicial)
    db.commit()
    db.refresh(produto)
    return produto_para_saida(produto)


@router.get("/produtos/{produto_id}", response_model=ProdutoOut)
def detalhar_produto(produto_id: int, db: Session = Depends(get_db),
                     usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    return produto_para_saida(buscar_do_estabelecimento(db, Produto, produto_id, usuario, "Produto"))


@router.put("/produtos/{produto_id}", response_model=ProdutoOut, summary="Editar produto (quantidade só pelo estoque)")
def editar_produto(produto_id: int, dados: ProdutoUpdate, db: Session = Depends(get_db),
                   usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    produto = buscar_do_estabelecimento(db, Produto, produto_id, usuario, "Produto")
    _validar_relacionamentos(db, dados, usuario)
    for campo, valor in dados.model_dump(exclude_unset=True).items():
        setattr(produto, campo, valor or None if campo == "codigo" else valor)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(400, "Já existe um produto com esse código.")
    db.refresh(produto)
    return produto_para_saida(produto)


@router.delete("/produtos/{produto_id}", status_code=204, summary="Desativar produto (o histórico é mantido)")
def desativar_produto(produto_id: int, db: Session = Depends(get_db),
                      usuario: Usuario = Depends(exigir_perfil(*GESTAO))):
    produto = buscar_do_estabelecimento(db, Produto, produto_id, usuario, "Produto")
    produto.ativo = False
    db.commit()


@router.get("/produtos/{produto_id}/lotes", response_model=list[LoteOut])
def lotes_do_produto(produto_id: int, somente_com_saldo: bool = True, db: Session = Depends(get_db),
                     usuario: Usuario = Depends(exigir_perfil(*TODOS))):
    buscar_do_estabelecimento(db, Produto, produto_id, usuario, "Produto")
    q = select(Lote).where(Lote.produto_id == produto_id).order_by(Lote.data_validade.asc().nulls_last())
    if somente_com_saldo:
        q = q.where(Lote.quantidade > 0)
    return db.scalars(q).all()
