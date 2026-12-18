import { Minus, Plus, Receipt, Search, ShoppingCart, Trash2, XCircle } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
import { Abas, Cabecalho, Campo, Card, Carregando, Modal, Selo, Vazio, useCarregar, useToast } from '../components/ui'
import { brl, dataHoraBR, FORMAS_PAGAMENTO, hojeISO, num, somarDias } from '../utils'

export default function Vendas() {
  const [aba, setAba] = useState('caixa')
  return (
    <>
      <Cabecalho titulo="Caixa / Vendas" subtitulo="Registre vendas: o estoque e o fiado são atualizados sozinhos" />
      <Abas ativa={aba} onTrocar={setAba} abas={[{ id: 'caixa', rotulo: 'Caixa', icone: ShoppingCart }, { id: 'historico', rotulo: 'Vendas realizadas', icone: Receipt }]} />
      {aba === 'caixa' ? <Caixa /> : <Historico />}
    </>
  )
}

function Caixa() {
  const avisar = useToast()
  const produtos = useCarregar(() => api.get('/produtos'))
  const clientes = useCarregar(() => api.get('/clientes'))
  const [busca, setBusca] = useState('')
  const [carrinho, setCarrinho] = useState([])
  const [forma, setForma] = useState('dinheiro')
  const [clienteId, setClienteId] = useState('')
  const [desconto, setDesconto] = useState('')
  const [recebido, setRecebido] = useState('')
  const [vencimento, setVencimento] = useState('')
  const [enviando, setEnviando] = useState(false)
  const buscaRef = useRef(null)

  const filtrados = useMemo(() => {
    const t = busca.trim().toLowerCase()
    const lista = produtos.dados || []
    return (t ? lista.filter((p) => p.nome.toLowerCase().includes(t) || p.codigo === busca.trim()) : lista).slice(0, 40)
  }, [busca, produtos.dados])

  function adicionar(p) {
    const noCarrinho = carrinho.find((i) => i.produto.id === p.id)?.quantidade || 0
    if (noCarrinho + 1 > p.quantidade) return avisar(`Estoque insuficiente de ${p.nome} (tem ${num(p.quantidade)}).`, 'erro')
    setCarrinho((c) => noCarrinho ? c.map((i) => (i.produto.id === p.id ? { ...i, quantidade: i.quantidade + 1 } : i)) : [...c, { produto: p, quantidade: 1 }])
    setBusca('')
    buscaRef.current?.focus()
  }
  const mudarQtd = (id, q) => setCarrinho((c) => c.map((i) => (i.produto.id === id ? { ...i, quantidade: Math.max(0, q) } : i)).filter((i) => i.quantidade > 0 || q === ''))
  const remover = (id) => setCarrinho((c) => c.filter((i) => i.produto.id !== id))

  // Enter na busca: se bater exatamente com um código de barras (ou só houver 1 resultado), adiciona
  function enterNaBusca(e) {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const exato = produtos.dados?.find((p) => p.codigo && p.codigo === busca.trim())
    if (exato) adicionar(exato)
    else if (filtrados.length === 1) adicionar(filtrados[0])
  }

  const bruto = carrinho.reduce((s, i) => s + i.quantidade * i.produto.preco_venda, 0)
  const desc = Number(String(desconto).replace(',', '.')) || 0
  const total = Math.max(bruto - desc, 0)
  const troco = (Number(String(recebido).replace(',', '.')) || 0) - total

  async function finalizar() {
    if (!carrinho.length) return
    if (forma === 'fiado' && !clienteId) return avisar('Escolha o cliente para vender fiado.', 'erro')
    setEnviando(true)
    try {
      const v = await api.post('/vendas', {
        itens: carrinho.filter((i) => i.quantidade > 0).map((i) => ({ produto_id: i.produto.id, quantidade: Number(i.quantidade) })),
        forma_pagamento: forma, cliente_id: clienteId ? Number(clienteId) : null, desconto: desc,
        data_vencimento: forma === 'fiado' && vencimento ? vencimento : null,
      })
      avisar(`Venda #${v.id} registrada: ${brl(v.valor_total)}${forma === 'fiado' ? ' (lançado no fiado)' : ''}`)
      setCarrinho([]); setDesconto(''); setRecebido(''); setClienteId(''); setForma('dinheiro'); setVencimento('')
      produtos.recarregar()
    } catch (e) { avisar(e.message, 'erro') } finally { setEnviando(false) }
  }

  return (
    <div className="pdv">
      <Card>
        <div className="busca mb"><Search size={18} />
          <input ref={buscaRef} autoFocus placeholder="Digite o nome ou passe o código de barras e aperte Enter…" value={busca}
            onChange={(e) => setBusca(e.target.value)} onKeyDown={enterNaBusca} />
        </div>
        {produtos.carregando ? <Carregando /> : (
          <div className="pdv-resultados">
            {filtrados.length === 0 && <Vazio texto="Nenhum produto encontrado." />}
            {filtrados.map((p) => (
              <div key={p.id} className={`produto-opcao ${p.quantidade <= 0 ? 'sem-estoque' : ''}`} onClick={() => p.quantidade > 0 && adicionar(p)}>
                <div><strong>{p.nome}</strong><div className="suave">{p.quantidade > 0 ? `${num(p.quantidade)} ${p.unidade} em estoque` : 'Sem estoque'}</div></div>
                <strong>{brl(p.preco_venda)}</strong>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card titulo="Venda atual" className="carrinho">
        {carrinho.length === 0 ? <p className="suave">Clique nos produtos para adicionar.</p> : carrinho.map((i) => (
          <div key={i.produto.id} className="carrinho-item">
            <div><strong>{i.produto.nome}</strong><div className="suave">{brl(i.produto.preco_venda)} cada</div></div>
            <strong>{brl(i.quantidade * i.produto.preco_venda)}</strong>
            <div className="qtd-controle">
              <button className="btn-icone" onClick={() => mudarQtd(i.produto.id, i.quantidade - 1)}><Minus size={16} /></button>
              <input inputMode="decimal" value={i.quantidade} onChange={(e) => {
                const q = e.target.value.replace(',', '.')
                if (Number(q) > i.produto.quantidade) return avisar(`Só há ${num(i.produto.quantidade)} em estoque.`, 'erro')
                setCarrinho((c) => c.map((x) => (x.produto.id === i.produto.id ? { ...x, quantidade: q === '' ? '' : Number(q) } : x)))
              }} />
              <button className="btn-icone" onClick={() => adicionar(i.produto)}><Plus size={16} /></button>
            </div>
            <div className="direita"><button className="btn-icone perigo" onClick={() => remover(i.produto.id)}><Trash2 size={16} /></button></div>
          </div>
        ))}

        <div className="form mt">
          <Campo rotulo="Desconto (R$)"><input inputMode="decimal" value={desconto} onChange={(e) => setDesconto(e.target.value)} placeholder="0,00" /></Campo>
        </div>
        <div className="carrinho-total"><span>Total</span><span>{brl(total)}</span></div>

        <span className="campo-rotulo">Forma de pagamento</span>
        <div className="formas">
          {Object.entries(FORMAS_PAGAMENTO).map(([k, v]) => (
            <button key={k} type="button" className={`forma ${forma === k ? 'ativa' : ''}`} onClick={() => setForma(k)}>{v}</button>
          ))}
        </div>

        <div className="form">
          <Campo rotulo={forma === 'fiado' ? 'Cliente *' : 'Cliente (opcional)'}>
            <select value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
              <option value="">{forma === 'fiado' ? 'Escolha o cliente…' : 'Cliente não identificado'}</option>
              {clientes.dados?.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.total_devido > 0 ? ` (deve ${brl(c.total_devido)})` : ''}</option>)}
            </select>
          </Campo>
          {forma === 'fiado' && (
            <Campo rotulo="Combinar vencimento (opcional)">
              <div style={{ display: 'flex', gap: 6 }}>
                <input type="date" value={vencimento} min={hojeISO()} onChange={(e) => setVencimento(e.target.value)} />
                <button type="button" className="btn btn-sm" onClick={() => setVencimento(somarDias(hojeISO(), 30))}>+30 dias</button>
              </div>
            </Campo>
          )}
          {forma === 'dinheiro' && (
            <Campo rotulo="Valor recebido (para calcular o troco)">
              <input inputMode="decimal" value={recebido} onChange={(e) => setRecebido(e.target.value)} placeholder="0,00" />
            </Campo>
          )}
          {forma === 'dinheiro' && recebido && <div className="linha-resumo"><span>Troco</span><strong className={troco < 0 ? 'vermelho' : 'verde'}>{brl(troco)}</strong></div>}
          <button className="btn btn-primario btn-grande btn-bloco" disabled={!carrinho.length || enviando || total <= 0} onClick={finalizar}>
            Finalizar venda · {brl(total)}
          </button>
        </div>
      </Card>
    </div>
  )
}

function Historico() {
  const avisar = useToast()
  const { podeGerenciar } = useAuth()
  const [inicio, setInicio] = useState(somarDias(hojeISO(), -7))
  const [fim, setFim] = useState(hojeISO())
  const [forma, setForma] = useState('')
  const [canceladas, setCanceladas] = useState(false)
  const [detalhe, setDetalhe] = useState(null)
  const { dados, carregando, recarregar } = useCarregar(
    () => api.get('/vendas', { inicio, fim, forma_pagamento: forma, incluir_canceladas: canceladas || undefined }), [inicio, fim, forma, canceladas])

  async function cancelar(v) {
    if (!window.confirm(`Cancelar a venda #${v.id}? Os produtos voltam para o estoque.`)) return
    try { await api.post(`/vendas/${v.id}/cancelar`); avisar('Venda cancelada.'); setDetalhe(null); recarregar() } catch (e) { avisar(e.message, 'erro') }
  }

  const total = (dados || []).filter((v) => v.status === 'concluida').reduce((s, v) => s + v.valor_total, 0)
  return (
    <Card>
      <div className="filtros">
        <Campo rotulo="De"><input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></Campo>
        <Campo rotulo="Até"><input type="date" value={fim} onChange={(e) => setFim(e.target.value)} /></Campo>
        <Campo rotulo="Pagamento"><select value={forma} onChange={(e) => setForma(e.target.value)}>
          <option value="">Todas</option>{Object.entries(FORMAS_PAGAMENTO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 42 }}>
          <input type="checkbox" checked={canceladas} onChange={(e) => setCanceladas(e.target.checked)} /> Mostrar canceladas</label>
      </div>
      {carregando ? <Carregando /> : dados.length === 0 ? <Vazio texto="Nenhuma venda no período." /> : (
        <>
          <p><strong>{dados.filter((v) => v.status === 'concluida').length}</strong> venda(s) · total <strong>{brl(total)}</strong></p>
          <div className="tabela-wrap"><table>
            <thead><tr><th>#</th><th>Data</th><th>Cliente</th><th>Itens</th><th>Pagamento</th><th className="direita">Total</th></tr></thead>
            <tbody>{dados.map((v) => (
              <tr key={v.id} className="clicavel" onClick={() => setDetalhe(v)}>
                <td className="suave">{v.id}</td>
                <td>{dataHoraBR(v.data_venda)}</td>
                <td>{v.cliente_nome || <span className="suave">—</span>}</td>
                <td className="suave">{v.itens.length} item(ns)</td>
                <td><Selo cor={v.forma_pagamento === 'fiado' ? 'laranja' : 'cinza'}>{FORMAS_PAGAMENTO[v.forma_pagamento]}</Selo>
                  {v.status === 'cancelada' && <Selo cor="vermelho">Cancelada</Selo>}</td>
                <td className={`direita forte ${v.status === 'cancelada' ? 'riscado' : ''}`}>{brl(v.valor_total)}</td>
              </tr>))}
            </tbody>
          </table></div>
        </>
      )}

      <Modal titulo={detalhe ? `Venda #${detalhe.id}` : ''} aberto={!!detalhe} onFechar={() => setDetalhe(null)}>
        {detalhe && (
          <>
            <p className="suave" style={{ marginTop: 0 }}>{dataHoraBR(detalhe.data_venda)} · por {detalhe.usuario_nome || '—'}{detalhe.cliente_nome ? ` · cliente ${detalhe.cliente_nome}` : ''}</p>
            {detalhe.itens.map((i) => (
              <div key={i.id} className="linha-resumo"><span>{num(i.quantidade)}× {i.produto_nome} <span className="suave">({brl(i.preco_unitario)})</span></span><span>{brl(i.subtotal)}</span></div>
            ))}
            {detalhe.desconto > 0 && <div className="linha-resumo"><span>Desconto</span><span className="vermelho">- {brl(detalhe.desconto)}</span></div>}
            <div className="linha-resumo total"><span>Total ({FORMAS_PAGAMENTO[detalhe.forma_pagamento]})</span><span>{brl(detalhe.valor_total)}</span></div>
            {podeGerenciar && detalhe.status === 'concluida' && (
              <div className="form-acoes"><button className="btn btn-perigo" onClick={() => cancelar(detalhe)}><XCircle size={16} /> Cancelar venda</button></div>
            )}
          </>
        )}
      </Modal>
    </Card>
  )
}
