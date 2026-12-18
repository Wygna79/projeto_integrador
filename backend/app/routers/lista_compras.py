from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..models import ItemListaCompras, ListaCompras, Produto, Usuario
from ..schemas import ItemListaIn, ItemListaOut, ItemListaUpdate, ListaIn, ListaOut
from ..security import TODOS, exigir_perfil
from ..services import buscar_do_estabelecimento

router = APIRouter(prefix="/listas-compras", tags=["Lista de compras"])
qualquer = exigir_perfil(*TODOS)


def _item(db: Session, item_id: int, usuario: Usuario) -> ItemListaCompras:
    item = db.get(ItemListaCompras, item_id)
    if not item or item.lista.estabelecimento_id != usuario.estabelecimento_id:
        raise HTTPException(404, "Item não encontrado.")
    return item


@router.get("", response_model=list[ListaOut])
def listar(status: str | None = "aberta", db: Session = Depends(get_db), usuario: Usuario = Depends(qualquer)):
    q = (select(ListaCompras).options(selectinload(ListaCompras.itens))
         .where(ListaCompras.estabelecimento_id == usuario.estabelecimento_id)
         .order_by(ListaCompras.criado_em.desc()))
    if status:
        q = q.where(ListaCompras.status == status)
    return db.scalars(q).all()


@router.post("", response_model=ListaOut, status_code=201)
def criar(dados: ListaIn, db: Session = Depends(get_db), usuario: Usuario = Depends(qualquer)):
    lista = ListaCompras(estabelecimento_id=usuario.estabelecimento_id, nome=dados.nome)
    db.add(lista)
    db.commit()
    db.refresh(lista)
    return lista


@router.get("/{lista_id}", response_model=ListaOut)
def detalhar(lista_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(qualquer)):
    return buscar_do_estabelecimento(db, ListaCompras, lista_id, usuario, "Lista")


@router.post("/{lista_id}/concluir", response_model=ListaOut)
def concluir(lista_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(qualquer)):
    lista = buscar_do_estabelecimento(db, ListaCompras, lista_id, usuario, "Lista")
    lista.status = "concluida"
    db.commit()
    db.refresh(lista)
    return lista


@router.delete("/{lista_id}", status_code=204)
def excluir(lista_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(qualquer)):
    db.delete(buscar_do_estabelecimento(db, ListaCompras, lista_id, usuario, "Lista"))
    db.commit()


@router.post("/{lista_id}/itens", response_model=ItemListaOut, status_code=201)
def adicionar_item(lista_id: int, dados: ItemListaIn, db: Session = Depends(get_db),
                   usuario: Usuario = Depends(qualquer)):
    lista = buscar_do_estabelecimento(db, ListaCompras, lista_id, usuario, "Lista")
    descricao = (dados.descricao or "").strip()
    if dados.produto_id:
        produto = buscar_do_estabelecimento(db, Produto, dados.produto_id, usuario, "Produto")
        descricao = descricao or produto.nome
    if not descricao:
        raise HTTPException(400, "Informe um produto ou uma descrição.")
    item = ItemListaCompras(lista=lista, produto_id=dados.produto_id, descricao=descricao,
                            quantidade=dados.quantidade, prioridade=dados.prioridade)
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/itens/{item_id}", response_model=ItemListaOut, summary="Editar item / marcar como comprado")
def editar_item(item_id: int, dados: ItemListaUpdate, db: Session = Depends(get_db),
                usuario: Usuario = Depends(qualquer)):
    item = _item(db, item_id, usuario)
    for campo, valor in dados.model_dump(exclude_unset=True).items():
        setattr(item, campo, valor)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/itens/{item_id}", status_code=204)
def remover_item(item_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(qualquer)):
    db.delete(_item(db, item_id, usuario))
    db.commit()


@router.post("/{lista_id}/sugerir", response_model=ListaOut,
             summary="Adicionar automaticamente produtos abaixo do estoque mínimo")
def sugerir(lista_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(qualquer)):
    lista = buscar_do_estabelecimento(db, ListaCompras, lista_id, usuario, "Lista")
    ja_na_lista = {i.produto_id for i in lista.itens if i.produto_id and not i.comprado}
    produtos = db.scalars(
        select(Produto).where(Produto.estabelecimento_id == usuario.estabelecimento_id, Produto.ativo.is_(True),
                              Produto.quantidade <= Produto.estoque_minimo)
    ).all()
    for p in produtos:
        if p.id in ja_na_lista:
            continue
        # repõe até o dobro do mínimo (ou ao menos 1 unidade)
        sugerido = max(p.estoque_minimo * 2 - p.quantidade, Decimal(1))
        prioridade = "alta" if p.quantidade <= 0 or p.quantidade < p.estoque_minimo / 2 else "media"
        db.add(ItemListaCompras(lista=lista, produto_id=p.id, descricao=p.nome, quantidade=sugerido,
                                prioridade=prioridade, sugerido_automaticamente=True))
    db.commit()
    db.refresh(lista)
    return lista
