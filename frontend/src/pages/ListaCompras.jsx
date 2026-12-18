import { CheckCheck, MessageCircle, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../api'
import { Cabecalho, Campo, Card, Carregando, Selo, Vazio, useCarregar, useToast } from '../components/ui'
import { dataBR, num } from '../utils'

const PRIORIDADE = { alta: { cor: 'vermelho', rotulo: 'Alta' }, media: { cor: 'amarelo', rotulo: 'Média' }, baixa: { cor: 'cinza', rotulo: 'Baixa' } }

export default function ListaCompras() {
  const avisar = useToast()
  const listas = useCarregar(() => api.get('/listas-compras', { status: 'aberta' }))
  const produtos = useCarregar(() => api.get('/produtos'))
  const [atualId, setAtualId] = useState(null)
  const [novoNome, setNovoNome] = useState('')
  const [item, setItem] = useState({ produto_id: '', descricao: '', quantidade: '1', prioridade: 'media' })

  useEffect(() => {
    if (listas.dados?.length && !listas.dados.find((l) => l.id === atualId)) setAtualId(listas.dados[0].id)
  }, [listas.dados]) // eslint-disable-line
  const lista = listas.dados?.find((l) => l.id === atualId)

  const atualizarLista = (nova) => listas.setDados((ls) => ls.map((l) => (l.id === nova.id ? nova : l)))
  const recarregarAtual = async () => atualizarLista(await api.get(`/listas-compras/${atualId}`))
  const tentar = (fn) => async (...a) => { try { await fn(...a) } catch (e) { avisar(e.message, 'erro') } }

  const criarLista = tentar(async (e) => {
    e.preventDefault()
    const l = await api.post('/listas-compras', { nome: novoNome || `Compras de ${dataBR(new Date().toISOString())}` })
    setNovoNome(''); listas.setDados((ls) => [l, ...(ls || [])]); setAtualId(l.id)
  })
  const sugerir = tentar(async () => {
    const antes = lista.itens.length
    const l = await api.post(`/listas-compras/${lista.id}/sugerir`)
    atualizarLista(l)
    avisar(l.itens.length > antes ? `${l.itens.length - antes} produto(s) com estoque baixo adicionado(s).` : 'Nenhum produto novo abaixo do mínimo.')
  })
  const adicionar = tentar(async (e) => {
    e.preventDefault()
    await api.post(`/listas-compras/${lista.id}/itens`, {
      produto_id: item.produto_id ? Number(item.produto_id) : null, descricao: item.descricao || null,
      quantidade: Number(String(item.quantidade).replace(',', '.')) || 1, prioridade: item.prioridade })
    setItem({ produto_id: '', descricao: '', quantidade: '1', prioridade: 'media' })
    recarregarAtual()
  })
  const marcar = tentar(async (i) => { await api.put(`/listas-compras/itens/${i.id}`, { comprado: !i.comprado }); recarregarAtual() })
  const remover = tentar(async (i) => { await api.del(`/listas-compras/itens/${i.id}`); recarregarAtual() })
  const concluir = tentar(async () => {
    if (!window.confirm('Concluir esta lista? Ela sai das listas abertas.')) return
    await api.post(`/listas-compras/${lista.id}/concluir`)
    avisar('Lista concluída. Lembre de dar entrada no estoque do que chegou!')
    listas.recarregar()
  })
  const excluir = tentar(async () => {
    if (!window.confirm('Excluir esta lista?')) return
    await api.del(`/listas-compras/${lista.id}`); listas.recarregar()
  })

  function whatsapp() {
    const pendentes = lista.itens.filter((i) => !i.comprado)
    const texto = `*${lista.nome}*\n` + pendentes.map((i) => `• ${num(i.quantidade)}x ${i.descricao}${i.prioridade === 'alta' ? ' (urgente)' : ''}`).join('\n')
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank')
  }

  if (listas.carregando && !listas.dados) return <Carregando />
  const ordenados = lista ? [...lista.itens].sort((a, b) => a.comprado - b.comprado || ['alta', 'media', 'baixa'].indexOf(a.prioridade) - ['alta', 'media', 'baixa'].indexOf(b.prioridade)) : []
  const comprados = lista?.itens.filter((i) => i.comprado).length || 0

  return (
    <>
      <Cabecalho titulo="Lista de compras" subtitulo="O que precisa ser comprado ou reposto">
        <form onSubmit={criarLista} style={{ display: 'flex', gap: 8 }}>
          <input placeholder="Nome da nova lista" value={novoNome} onChange={(e) => setNovoNome(e.target.value)} style={{ maxWidth: 220 }} />
          <button className="btn btn-primario"><Plus size={18} /> Nova lista</button>
        </form>
      </Cabecalho>

      {listas.dados?.length === 0 ? <Card><Vazio texto="Nenhuma lista aberta. Crie uma acima." /></Card> : (
        <>
          {listas.dados?.length > 1 && (
            <div className="abas">{listas.dados.map((l) => (
              <button key={l.id} className={l.id === atualId ? 'aba ativa' : 'aba'} onClick={() => setAtualId(l.id)}>{l.nome}</button>))}
            </div>
          )}
          {lista && (
            <Card titulo={`${lista.nome} · ${comprados}/${lista.itens.length} comprados`} acao={
              <div className="cabecalho-acoes">
                <button className="btn btn-sm" onClick={sugerir}><Sparkles size={15} /> Sugerir pelo estoque</button>
                <button className="btn btn-sm" onClick={whatsapp} disabled={!lista.itens.length}><MessageCircle size={15} /> WhatsApp</button>
                <button className="btn btn-sm btn-verde" onClick={concluir}><CheckCheck size={15} /> Concluir</button>
                <button className="btn btn-sm btn-perigo" onClick={excluir}><Trash2 size={15} /></button>
              </div>}>
              <form className="filtros" onSubmit={adicionar}>
                <Campo rotulo="Produto cadastrado">
                  <select value={item.produto_id} onChange={(e) => setItem({ ...item, produto_id: e.target.value })}>
                    <option value="">— outro item —</option>
                    {produtos.dados?.map((p) => <option key={p.id} value={p.id}>{p.nome} (tem {num(p.quantidade)})</option>)}
                  </select>
                </Campo>
                {!item.produto_id && <Campo rotulo="Ou escreva o item"><input value={item.descricao} onChange={(e) => setItem({ ...item, descricao: e.target.value })} placeholder="Ex.: sacolas" /></Campo>}
                <Campo rotulo="Qtd."><input style={{ width: 90 }} inputMode="decimal" value={item.quantidade} onChange={(e) => setItem({ ...item, quantidade: e.target.value })} /></Campo>
                <Campo rotulo="Prioridade"><select value={item.prioridade} onChange={(e) => setItem({ ...item, prioridade: e.target.value })}>
                  {Object.entries(PRIORIDADE).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}</select></Campo>
                <button className="btn btn-primario" disabled={!item.produto_id && !item.descricao}><Plus size={16} /> Adicionar</button>
              </form>

              {ordenados.length === 0 ? <Vazio texto='Lista vazia. Adicione itens ou clique em "Sugerir pelo estoque".' /> : (
                <ul className="lista-simples">
                  {ordenados.map((i) => (
                    <li key={i.id}>
                      <label style={{ display: 'flex', gap: 12, alignItems: 'center', cursor: 'pointer', flex: 1 }}>
                        <input type="checkbox" checked={i.comprado} onChange={() => marcar(i)} />
                        <span className={i.comprado ? 'riscado' : ''}><strong>{num(i.quantidade)}×</strong> {i.descricao}</span>
                        {i.sugerido_automaticamente && <Selo cor="azul">automático</Selo>}
                      </label>
                      <Selo cor={PRIORIDADE[i.prioridade].cor}>{PRIORIDADE[i.prioridade].rotulo}</Selo>
                      <button className="btn-icone perigo" onClick={() => remover(i)}><Trash2 size={16} /></button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </>
      )}
    </>
  )
}
