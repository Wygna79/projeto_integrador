import { Pencil, Plus, Search, Tags, Trash2, Truck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import { Cabecalho, Campo, Card, Carregando, Erro, Modal, Selo, Vazio, limpar, useCarregar, useToast } from '../components/ui'
import { brl, dataBR, num } from '../utils'

const VAZIO = { nome: '', codigo: '', descricao: '', categoria_id: '', fornecedor_id: '', unidade: 'un', preco_compra: '', preco_venda: '', estoque_minimo: '', quantidade_inicial: '', validade_inicial: '' }
const NUMERICOS = ['preco_compra', 'preco_venda', 'estoque_minimo', 'quantidade_inicial', 'categoria_id', 'fornecedor_id']

export default function Produtos() {
  const avisar = useToast()
  const { podeGerenciar } = useAuth()
  const [params, setParams] = useSearchParams()
  const [busca, setBusca] = useState('')
  const [termo, setTermo] = useState('')
  const [categoria, setCategoria] = useState('')
  const [editando, setEditando] = useState(params.get('novo') === '1' ? {} : null)
  const [cadastros, setCadastros] = useState(null) // 'categorias' | 'fornecedores'

  useEffect(() => { const t = setTimeout(() => setTermo(busca), 300); return () => clearTimeout(t) }, [busca])
  const produtos = useCarregar(() => api.get('/produtos', { busca: termo, categoria_id: categoria }), [termo, categoria])
  const categorias = useCarregar(() => api.get('/categorias'))
  const fornecedores = useCarregar(() => api.get('/fornecedores'))

  async function desativar(p) {
    if (!window.confirm(`Desativar "${p.nome}"? Ele some das listas, mas o histórico continua salvo.`)) return
    try { await api.del(`/produtos/${p.id}`); avisar('Produto desativado.'); produtos.recarregar() } catch (e) { avisar(e.message, 'erro') }
  }

  return (
    <>
      <Cabecalho titulo="Produtos" subtitulo="Mercadorias vendidas na mercearia">
        <button className="btn" onClick={() => setCadastros('categorias')}><Tags size={16} /> Categorias</button>
        <button className="btn" onClick={() => setCadastros('fornecedores')}><Truck size={16} /> Fornecedores</button>
        <button className="btn btn-primario" onClick={() => setEditando({})}><Plus size={18} /> Novo produto</button>
      </Cabecalho>

      <Card>
        <div className="filtros">
          <div className="busca"><Search size={18} /><input placeholder="Buscar por nome ou código de barras…" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
          <select style={{ maxWidth: 220 }} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            <option value="">Todas as categorias</option>
            {categorias.dados?.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </div>
        {produtos.erro && <Erro mensagem={produtos.erro} onTentar={produtos.recarregar} />}
        {produtos.carregando ? <Carregando /> : produtos.dados?.length === 0 ? (
          <Vazio texto="Nenhum produto encontrado."><button className="btn btn-primario" onClick={() => setEditando({})}>Cadastrar produto</button></Vazio>
        ) : (
          <div className="tabela-wrap"><table>
            <thead><tr><th>Produto</th><th>Categoria</th><th className="direita">Custo</th><th className="direita">Venda</th><th className="direita">Margem</th><th className="direita">Estoque</th><th>Validade</th><th></th></tr></thead>
            <tbody>{produtos.dados?.map((p) => {
              const margem = p.preco_venda > 0 ? ((p.preco_venda - p.preco_compra) / p.preco_venda) * 100 : 0
              return (
                <tr key={p.id}>
                  <td><span className="forte">{p.nome}</span>{p.codigo && <div className="suave">Cód. {p.codigo}</div>}</td>
                  <td>{p.categoria_nome || <span className="suave">—</span>}</td>
                  <td className="direita">{brl(p.preco_compra)}</td>
                  <td className="direita forte">{brl(p.preco_venda)}</td>
                  <td className="direita"><span className={margem < 15 ? 'vermelho' : 'verde'}>{margem.toFixed(0)}%</span></td>
                  <td className="direita"><Selo cor={p.quantidade <= 0 ? 'vermelho' : p.estoque_baixo ? 'amarelo' : 'verde'}>{num(p.quantidade)} {p.unidade}</Selo></td>
                  <td>{p.proxima_validade ? dataBR(p.proxima_validade) : <span className="suave">—</span>}</td>
                  <td><div className="acoes-linha">
                    <button className="btn-icone" title="Editar" onClick={() => setEditando(p)}><Pencil size={17} /></button>
                    {podeGerenciar && <button className="btn-icone perigo" title="Desativar" onClick={() => desativar(p)}><Trash2 size={17} /></button>}
                  </div></td>
                </tr>)
            })}</tbody>
          </table></div>
        )}
      </Card>

      <ModalProduto produto={editando} categorias={categorias.dados || []} fornecedores={fornecedores.dados || []}
        onFechar={() => { setEditando(null); setParams({}) }} onSalvo={produtos.recarregar} />
      <ModalCadastros tipo={cadastros} onFechar={() => setCadastros(null)}
        onMudou={() => { categorias.recarregar(); fornecedores.recarregar() }} />
    </>
  )
}

function ModalProduto({ produto, categorias, fornecedores, onFechar, onSalvo }) {
  const avisar = useToast()
  const editar = produto?.id
  const [f, setF] = useState(VAZIO)
  const [enviando, setEnviando] = useState(false)
  useEffect(() => {
    if (!produto) return
    const base = { ...VAZIO }
    for (const k of Object.keys(base)) if (produto[k] != null) base[k] = String(produto[k])
    setF(base)
  }, [produto])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function salvar(e) {
    e.preventDefault()
    setEnviando(true)
    try {
      const dados = limpar(f, NUMERICOS)
      for (const k of ['estoque_minimo', 'preco_compra', 'preco_venda', 'quantidade_inicial']) dados[k] = dados[k] || 0
      if (editar) {
        delete dados.quantidade_inicial; delete dados.validade_inicial
        await api.put(`/produtos/${produto.id}`, dados)
      } else {
        await api.post('/produtos', dados)
      }
      avisar(editar ? 'Produto atualizado.' : 'Produto cadastrado.')
      onSalvo(); onFechar()
    } catch (err) { avisar(err.message, 'erro') } finally { setEnviando(false) }
  }

  return (
    <Modal titulo={editar ? 'Editar produto' : 'Novo produto'} aberto={!!produto} onFechar={onFechar} largo>
      <form className="form" onSubmit={salvar}>
        <div className="form-linha">
          <Campo rotulo="Nome *"><input required minLength={2} autoFocus value={f.nome} onChange={set('nome')} /></Campo>
          <Campo rotulo="Código / código de barras"><input value={f.codigo} onChange={set('codigo')} /></Campo>
        </div>
        <div className="form-linha">
          <Campo rotulo="Categoria"><select value={f.categoria_id} onChange={set('categoria_id')}>
            <option value="">—</option>{categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Campo>
          <Campo rotulo="Fornecedor"><select value={f.fornecedor_id} onChange={set('fornecedor_id')}>
            <option value="">—</option>{fornecedores.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Campo>
          <Campo rotulo="Unidade"><select value={f.unidade} onChange={set('unidade')}>
            {['un', 'kg', 'g', 'l', 'ml', 'pct', 'cx', 'dz'].map((u) => <option key={u}>{u}</option>)}</select></Campo>
        </div>
        <div className="form-linha">
          <Campo rotulo="Preço de compra (R$)"><input inputMode="decimal" value={f.preco_compra} onChange={set('preco_compra')} placeholder="0,00" /></Campo>
          <Campo rotulo="Preço de venda (R$)"><input inputMode="decimal" value={f.preco_venda} onChange={set('preco_venda')} placeholder="0,00" /></Campo>
          <Campo rotulo="Estoque mínimo" ajuda="Abaixo disso, entra no alerta"><input inputMode="decimal" value={f.estoque_minimo} onChange={set('estoque_minimo')} /></Campo>
        </div>
        {!editar && (
          <div className="form-linha">
            <Campo rotulo="Quantidade inicial em estoque"><input inputMode="decimal" value={f.quantidade_inicial} onChange={set('quantidade_inicial')} /></Campo>
            <Campo rotulo="Validade (se tiver)"><input type="date" value={f.validade_inicial} onChange={set('validade_inicial')} /></Campo>
          </div>
        )}
        {editar && <p className="aviso">Para mudar a quantidade em estoque, use a tela <strong>Estoque</strong> (entrada, saída ou ajuste). Assim fica registrado no histórico.</p>}
        <Campo rotulo="Descrição"><textarea value={f.descricao} onChange={set('descricao')} /></Campo>
        <div className="form-acoes">
          <button type="button" className="btn" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando}>Salvar</button>
        </div>
      </form>
    </Modal>
  )
}

function ModalCadastros({ tipo, onFechar, onMudou }) {
  const avisar = useToast()
  const { podeGerenciar } = useAuth()
  const lista = useCarregar(() => (tipo ? api.get(`/${tipo}`) : Promise.resolve([])), [tipo])
  const [f, setF] = useState({ nome: '', telefone: '' })

  async function adicionar(e) {
    e.preventDefault()
    try {
      await api.post(`/${tipo}`, tipo === 'categorias' ? { nome: f.nome } : limpar(f))
      setF({ nome: '', telefone: '' }); lista.recarregar(); onMudou()
    } catch (err) { avisar(err.message, 'erro') }
  }
  async function excluir(item) {
    if (!window.confirm(`Excluir "${item.nome}"?`)) return
    try { await api.del(`/${tipo}/${item.id}`); lista.recarregar(); onMudou() } catch (err) { avisar(err.message, 'erro') }
  }

  return (
    <Modal titulo={tipo === 'categorias' ? 'Categorias' : 'Fornecedores'} aberto={!!tipo} onFechar={onFechar}>
      <form className="filtros" onSubmit={adicionar}>
        <input required minLength={2} placeholder="Nome" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} style={{ flex: 2 }} />
        {tipo === 'fornecedores' && <input placeholder="Telefone" value={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.value })} style={{ flex: 1 }} />}
        <button className="btn btn-primario"><Plus size={16} /> Adicionar</button>
      </form>
      {lista.carregando ? <Carregando /> : (
        <ul className="lista-simples">
          {lista.dados?.map((i) => (
            <li key={i.id}><span>{i.nome} {i.telefone && <span className="suave">· {i.telefone}</span>}</span>
              {podeGerenciar && <button className="btn-icone perigo" onClick={() => excluir(i)}><Trash2 size={16} /></button>}</li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
