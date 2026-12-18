import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, CalendarClock, History, Package, Search, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { Abas, Cabecalho, Campo, Card, Carregando, Erro, Modal, Selo, Vazio, useCarregar, useToast } from '../components/ui'
import { dataBR, dataHoraBR, diasTexto, num } from '../utils'

const TIPOS = {
  entrada: { rotulo: 'Entrada', cor: 'verde', icone: ArrowDownCircle, ajuda: 'Chegou mercadoria (compra, reposição)' },
  saida: { rotulo: 'Saída', cor: 'vermelho', icone: ArrowUpCircle, ajuda: 'Perda, quebra, vencido, consumo próprio' },
  ajuste: { rotulo: 'Ajuste', cor: 'azul', icone: SlidersHorizontal, ajuda: 'Contei o estoque e quero corrigir a quantidade' },
}

export default function Estoque() {
  const [params] = useSearchParams()
  const [aba, setAba] = useState(params.get('aba') || 'posicao')
  const [mov, setMov] = useState(null) // { produto, tipo }
  const [versao, setVersao] = useState(0) // muda após cada movimentação para recarregar as listas

  return (
    <>
      <Cabecalho titulo="Estoque" subtitulo="Quantidades, entradas, saídas e validade" />
      <Abas ativa={aba} onTrocar={setAba} abas={[
        { id: 'posicao', rotulo: 'Posição do estoque', icone: Package },
        { id: 'baixo', rotulo: 'Estoque baixo', icone: AlertTriangle },
        { id: 'validade', rotulo: 'Validade', icone: CalendarClock },
        { id: 'historico', rotulo: 'Histórico', icone: History }]} />
      {aba === 'posicao' && <Posicao key={versao} onMovimentar={(produto, tipo) => setMov({ produto, tipo })} />}
      {aba === 'baixo' && <EstoqueBaixo key={versao} onMovimentar={(produto) => setMov({ produto, tipo: 'entrada' })} />}
      {aba === 'validade' && <Validade key={versao} />}
      {aba === 'historico' && <Historico key={versao} />}
      <ModalMovimentacao dados={mov} onFechar={() => setMov(null)} onSalvo={() => setVersao((v) => v + 1)} />
    </>
  )
}

function Posicao({ onMovimentar }) {
  const [busca, setBusca] = useState('')
  const [termo, setTermo] = useState('')
  useEffect(() => { const t = setTimeout(() => setTermo(busca), 300); return () => clearTimeout(t) }, [busca])
  const { dados, carregando, erro, recarregar } = useCarregar(() => api.get('/produtos', { busca: termo }), [termo])

  return (
    <Card>
      <div className="filtros"><div className="busca"><Search size={18} /><input placeholder="Buscar produto…" value={busca} onChange={(e) => setBusca(e.target.value)} /></div></div>
      {erro && <Erro mensagem={erro} onTentar={recarregar} />}
      {carregando ? <Carregando /> : dados?.length === 0 ? <Vazio texto="Nenhum produto." /> : (
        <div className="tabela-wrap"><table>
          <thead><tr><th>Produto</th><th className="direita">Quantidade</th><th className="direita">Mínimo</th><th>Próx. validade</th><th className="direita">Movimentar</th></tr></thead>
          <tbody>{dados?.map((p) => (
            <tr key={p.id}>
              <td className="forte">{p.nome}</td>
              <td className="direita"><Selo cor={p.quantidade <= 0 ? 'vermelho' : p.estoque_baixo ? 'amarelo' : 'verde'}>{num(p.quantidade)} {p.unidade}</Selo></td>
              <td className="direita suave">{num(p.estoque_minimo)}</td>
              <td>{p.proxima_validade ? dataBR(p.proxima_validade) : <span className="suave">—</span>}</td>
              <td><div className="acoes-linha">
                {Object.entries(TIPOS).map(([k, t]) => (
                  <button key={k} className="btn btn-sm" title={t.ajuda} onClick={() => onMovimentar(p, k)}><t.icone size={15} /> {t.rotulo}</button>
                ))}
              </div></td>
            </tr>))}
          </tbody>
        </table></div>
      )}
    </Card>
  )
}

function EstoqueBaixo({ onMovimentar }) {
  const { dados, carregando } = useCarregar(() => api.get('/estoque/alertas/estoque-baixo'))
  if (carregando) return <Carregando />
  return (
    <Card>
      {dados.length === 0 ? <Vazio texto="Nenhum produto abaixo do mínimo. 👍" /> : (
        <div className="tabela-wrap"><table>
          <thead><tr><th>Produto</th><th>Fornecedor</th><th className="direita">Tem</th><th className="direita">Mínimo</th><th className="direita">Falta</th><th></th></tr></thead>
          <tbody>{dados.map((p) => (
            <tr key={p.id}>
              <td className="forte">{p.nome}</td>
              <td>{p.fornecedor_nome || <span className="suave">—</span>}</td>
              <td className="direita"><Selo cor={p.quantidade <= 0 ? 'vermelho' : 'amarelo'}>{num(p.quantidade)} {p.unidade}</Selo></td>
              <td className="direita">{num(p.estoque_minimo)}</td>
              <td className="direita forte">{num(Math.max(p.estoque_minimo - p.quantidade, 0))}</td>
              <td className="direita"><button className="btn btn-sm" onClick={() => onMovimentar(p)}>Dar entrada</button></td>
            </tr>))}
          </tbody>
        </table></div>
      )}
    </Card>
  )
}

function Validade() {
  const [dias, setDias] = useState(30)
  const { dados, carregando } = useCarregar(() => api.get('/estoque/alertas/validade', { dias }), [dias])
  return (
    <Card>
      <div className="filtros">
        <Campo rotulo="Mostrar lotes que vencem em até">
          <select value={dias} onChange={(e) => setDias(e.target.value)}>
            {[7, 15, 30, 60, 90].map((d) => <option key={d} value={d}>{d} dias</option>)}
          </select>
        </Campo>
      </div>
      {carregando ? <Carregando /> : dados.length === 0 ? <Vazio texto="Nenhum lote perto do vencimento." /> : (
        <div className="tabela-wrap"><table>
          <thead><tr><th>Produto</th><th>Lote</th><th className="direita">Quantidade</th><th>Validade</th><th>Situação</th></tr></thead>
          <tbody>{dados.map((l) => (
            <tr key={l.lote_id}>
              <td className="forte">{l.produto_nome}</td>
              <td className="suave">{l.codigo_lote || '—'}</td>
              <td className="direita">{num(l.quantidade)}</td>
              <td>{dataBR(l.data_validade)}</td>
              <td><Selo cor={l.dias_para_vencer < 0 ? 'vermelho' : l.dias_para_vencer <= 7 ? 'amarelo' : 'azul'}>
                {l.dias_para_vencer < 0 ? `Vencido há ${diasTexto(-l.dias_para_vencer)}` : l.dias_para_vencer === 0 ? 'Vence hoje' : `Vence em ${diasTexto(l.dias_para_vencer)}`}
              </Selo></td>
            </tr>))}
          </tbody>
        </table></div>
      )}
      <p className="suave">Dica: produtos vencidos devem sair do estoque com uma <strong>Saída</strong> (motivo "vencido").</p>
    </Card>
  )
}

function Historico() {
  const [tipo, setTipo] = useState('')
  const { dados, carregando } = useCarregar(() => api.get('/estoque/movimentacoes', { tipo, limite: 300 }), [tipo])
  return (
    <Card>
      <div className="filtros">
        <Campo rotulo="Tipo"><select value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="">Todos</option>{Object.entries(TIPOS).map(([k, t]) => <option key={k} value={k}>{t.rotulo}</option>)}</select></Campo>
      </div>
      {carregando ? <Carregando /> : dados.length === 0 ? <Vazio /> : (
        <div className="tabela-wrap"><table>
          <thead><tr><th>Data</th><th>Produto</th><th>Tipo</th><th className="direita">Qtd.</th><th className="direita">Antes → Depois</th><th>Motivo</th><th>Usuário</th></tr></thead>
          <tbody>{dados.map((m) => (
            <tr key={m.id}>
              <td className="suave">{dataHoraBR(m.criado_em)}</td>
              <td className="forte">{m.produto_nome}</td>
              <td><Selo cor={TIPOS[m.tipo].cor}>{TIPOS[m.tipo].rotulo}</Selo></td>
              <td className="direita">{m.tipo === 'saida' ? '-' : m.quantidade > 0 && m.tipo === 'ajuste' ? '+' : ''}{num(m.quantidade)}</td>
              <td className="direita suave">{num(m.quantidade_anterior)} → {num(m.quantidade_posterior)}</td>
              <td>{m.motivo || '—'}</td>
              <td className="suave">{m.usuario_nome || '—'}</td>
            </tr>))}
          </tbody>
        </table></div>
      )}
    </Card>
  )
}

function ModalMovimentacao({ dados, onFechar, onSalvo }) {
  const avisar = useToast()
  const [f, setF] = useState({})
  const [enviando, setEnviando] = useState(false)
  useEffect(() => {
    if (dados) setF({ quantidade: dados.tipo === 'ajuste' ? String(dados.produto.quantidade) : '', motivo: '', data_validade: '', codigo_lote: '', preco_compra: String(dados.produto.preco_compra ?? '') })
  }, [dados])
  if (!dados) return null
  const { produto, tipo } = dados
  const t = TIPOS[tipo]
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function salvar(e) {
    e.preventDefault()
    setEnviando(true)
    try {
      const corpo = { produto_id: produto.id, tipo, quantidade: Number(String(f.quantidade).replace(',', '.')), motivo: f.motivo || null }
      if (tipo === 'entrada') {
        corpo.data_validade = f.data_validade || null
        corpo.codigo_lote = f.codigo_lote || null
        if (f.preco_compra !== '') corpo.preco_compra = Number(String(f.preco_compra).replace(',', '.'))
      }
      await api.post('/estoque/movimentacoes', corpo)
      avisar(`${t.rotulo} registrada.`)
      onSalvo(); onFechar()
    } catch (err) { avisar(err.message, 'erro') } finally { setEnviando(false) }
  }

  return (
    <Modal titulo={`${t.rotulo} — ${produto.nome}`} aberto onFechar={onFechar}>
      <form className="form" onSubmit={salvar}>
        <p className="suave" style={{ margin: 0 }}>{t.ajuda}. Hoje há <strong>{num(produto.quantidade)} {produto.unidade}</strong>.</p>
        <Campo rotulo={tipo === 'ajuste' ? 'Quantidade correta (contada)' : 'Quantidade'}>
          <input required autoFocus inputMode="decimal" value={f.quantidade} onChange={set('quantidade')} />
        </Campo>
        {tipo === 'entrada' && (
          <div className="form-linha">
            <Campo rotulo="Validade (se tiver)"><input type="date" value={f.data_validade} onChange={set('data_validade')} /></Campo>
            <Campo rotulo="Lote"><input value={f.codigo_lote} onChange={set('codigo_lote')} /></Campo>
            <Campo rotulo="Preço de compra (R$)"><input inputMode="decimal" value={f.preco_compra} onChange={set('preco_compra')} /></Campo>
          </div>
        )}
        <Campo rotulo="Motivo / observação">
          <input value={f.motivo} onChange={set('motivo')} placeholder={tipo === 'saida' ? 'Ex.: vencido, quebrou, consumo' : tipo === 'entrada' ? 'Ex.: compra no atacado' : 'Ex.: contagem do mês'} />
        </Campo>
        <div className="form-acoes">
          <button type="button" className="btn" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando}>Confirmar</button>
        </div>
      </form>
    </Modal>
  )
}
