import { HandCoins, Package, Plus, Receipt, Trash2, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { Abas, Cabecalho, Campo, Card, Carregando, Indicador, Modal, Selo, Vazio, useCarregar, useToast } from '../components/ui'
import { brl, dataBR, exportarCSV, hojeISO, inicioDoMes } from '../utils'

const CATEGORIAS_DESPESA = ['Fornecedores', 'Energia', 'Água', 'Aluguel', 'Internet/Telefone', 'Funcionários', 'Impostos', 'Transporte', 'Manutenção', 'Outros']
const CATEGORIAS_RECEITA = ['Serviços', 'Recargas', 'Aluguel', 'Outros']

export default function Financeiro() {
  const [params, setParams] = useSearchParams()
  const [inicio, setInicio] = useState(inicioDoMes())
  const [fim, setFim] = useState(hojeISO())
  const [aba, setAba] = useState('extrato')
  const [modal, setModal] = useState(params.get('despesa') === '1' ? 'despesa' : null)
  const [versao, setVersao] = useState(0)
  const deps = [inicio, fim, versao]
  const resumo = useCarregar(() => api.get('/financeiro/resumo', { inicio, fim }), deps)
  const r = resumo.dados

  return (
    <>
      <Cabecalho titulo="Financeiro" subtitulo="Vendas, recebimentos, despesas e lucro">
        <button className="btn" onClick={() => setModal('receita')}><Plus size={16} /> Outra receita</button>
        <button className="btn btn-primario" onClick={() => setModal('despesa')}><Plus size={18} /> Registrar despesa</button>
      </Cabecalho>

      <div className="filtros">
        <Campo rotulo="De"><input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></Campo>
        <Campo rotulo="Até"><input type="date" value={fim} onChange={(e) => setFim(e.target.value)} /></Campo>
        <button className="btn" onClick={() => { setInicio(inicioDoMes()); setFim(hojeISO()) }}>Este mês</button>
      </div>

      {resumo.carregando && !r ? <Carregando /> : r && (
        <>
          <div className="grade-indicadores">
            <Indicador icone={TrendingUp} rotulo="Faturamento (vendido)" valor={brl(r.faturamento)} detalhe={`${r.quantidade_vendas} vendas · inclui fiado`} />
            <Indicador icone={Wallet} rotulo="Dinheiro que entrou" valor={brl(r.total_recebido)} cor="verde" detalhe="À vista + fiado recebido + outras" />
            <Indicador icone={HandCoins} rotulo="Ainda a receber (fiado)" valor={brl(r.a_receber_total)} cor="amarelo" detalhe="Total pendente hoje" />
            <Indicador icone={TrendingDown} rotulo="Despesas" valor={brl(r.despesas)} cor="vermelho" />
          </div>

          <div className="grade grade-2 mb">
            <Card titulo="Resultado do período">
              <div className="linha-resumo"><span>Faturamento</span><span>{brl(r.faturamento)}</span></div>
              <div className="linha-resumo"><span>(−) Custo das mercadorias vendidas (CMV)</span><span className="vermelho">{brl(r.cmv)}</span></div>
              <div className="linha-resumo forte"><span>= Lucro bruto</span><span>{brl(r.lucro_bruto)}</span></div>
              <div className="linha-resumo"><span>(+) Outras receitas</span><span className="verde">{brl(r.outras_receitas)}</span></div>
              <div className="linha-resumo"><span>(−) Despesas</span><span className="vermelho">{brl(r.despesas)}</span></div>
              <div className="linha-resumo total"><span>= Lucro líquido</span><span className={r.lucro_liquido >= 0 ? 'verde' : 'vermelho'}>{brl(r.lucro_liquido)}</span></div>
            </Card>
            <Card titulo="Entrada de dinheiro (caixa)">
              <div className="linha-resumo"><span>Vendas à vista</span><span>{brl(r.vendas_a_vista)}</span></div>
              <div className="linha-resumo"><span>Fiado recebido no período</span><span>{brl(r.recebido_fiado)}</span></div>
              <div className="linha-resumo"><span>Outras receitas</span><span>{brl(r.outras_receitas)}</span></div>
              <div className="linha-resumo forte"><span>Total recebido</span><span className="verde">{brl(r.total_recebido)}</span></div>
              <div className="linha-resumo"><span>(−) Despesas pagas</span><span className="vermelho">{brl(r.despesas)}</span></div>
              <div className="linha-resumo total"><span>Saldo do caixa</span><span className={r.saldo_caixa >= 0 ? 'verde' : 'vermelho'}>{brl(r.saldo_caixa)}</span></div>
              <p className="suave">Vendido fiado no período: {brl(r.vendas_fiado)} (entra no faturamento, mas só entra no caixa quando o cliente paga).</p>
            </Card>
          </div>
        </>
      )}

      <Card>
        <Abas ativa={aba} onTrocar={setAba} abas={[
          { id: 'extrato', rotulo: 'Extrato', icone: Receipt }, { id: 'despesas', rotulo: 'Despesas', icone: TrendingDown },
          { id: 'receitas', rotulo: 'Outras receitas', icone: Package }]} />
        {aba === 'extrato' && <Extrato inicio={inicio} fim={fim} versao={versao} />}
        {aba === 'despesas' && <ListaLancamentos tipo="despesas" inicio={inicio} fim={fim} versao={versao} onMudou={() => setVersao((v) => v + 1)} />}
        {aba === 'receitas' && <ListaLancamentos tipo="receitas" inicio={inicio} fim={fim} versao={versao} onMudou={() => setVersao((v) => v + 1)} />}
      </Card>

      <ModalLancamento tipo={modal} onFechar={() => { setModal(null); setParams({}) }} onSalvo={() => setVersao((v) => v + 1)} />
    </>
  )
}

function Extrato({ inicio, fim, versao }) {
  const { dados, carregando } = useCarregar(() => api.get('/financeiro/extrato', { inicio, fim }), [inicio, fim, versao])
  if (carregando) return <Carregando />
  if (!dados.length) return <Vazio texto="Nenhuma movimentação no período." />
  return (
    <>
      <div className="form-acoes" style={{ marginTop: 0, marginBottom: 10 }}>
        <button className="btn btn-sm" onClick={() => exportarCSV('extrato.csv', dados, [
          { titulo: 'Data', valor: (l) => dataBR(l.data) }, { titulo: 'Tipo', campo: 'tipo' }, { titulo: 'Origem', campo: 'origem' },
          { titulo: 'Descrição', campo: 'descricao' }, { titulo: 'Valor', valor: (l) => String(l.valor).replace('.', ',') }])}>Exportar</button>
      </div>
      <div className="tabela-wrap"><table>
        <thead><tr><th>Data</th><th>Origem</th><th>Descrição</th><th className="direita">Valor</th></tr></thead>
        <tbody>{dados.map((l, i) => (
          <tr key={i}>
            <td>{dataBR(l.data)}</td>
            <td><Selo cor={l.tipo === 'entrada' ? 'verde' : 'vermelho'}>{l.origem}</Selo></td>
            <td>{l.descricao}</td>
            <td className={`direita forte ${l.tipo === 'entrada' ? 'verde' : 'vermelho'}`}>{l.tipo === 'entrada' ? '+' : '−'} {brl(l.valor)}</td>
          </tr>))}
        </tbody>
      </table></div>
    </>
  )
}

function ListaLancamentos({ tipo, inicio, fim, versao, onMudou }) {
  const avisar = useToast()
  const { dados, carregando } = useCarregar(() => api.get(`/financeiro/${tipo}`, { inicio, fim }), [tipo, inicio, fim, versao])
  async function excluir(l) {
    if (!window.confirm(`Excluir "${l.descricao}"?`)) return
    try { await api.del(`/financeiro/${tipo}/${l.id}`); avisar('Excluído.'); onMudou() } catch (e) { avisar(e.message, 'erro') }
  }
  if (carregando) return <Carregando />
  if (!dados.length) return <Vazio texto="Nada registrado no período." />
  return (
    <div className="tabela-wrap"><table>
      <thead><tr><th>Data</th><th>Categoria</th><th>Descrição</th><th className="direita">Valor</th><th></th></tr></thead>
      <tbody>{dados.map((l) => (
        <tr key={l.id}>
          <td>{dataBR(l.data_despesa || l.data_receita)}</td>
          <td><Selo>{l.categoria}</Selo></td>
          <td>{l.descricao}</td>
          <td className="direita forte">{brl(l.valor)}</td>
          <td className="direita"><button className="btn-icone perigo" onClick={() => excluir(l)}><Trash2 size={16} /></button></td>
        </tr>))}
      </tbody>
    </table></div>
  )
}

function ModalLancamento({ tipo, onFechar, onSalvo }) {
  const avisar = useToast()
  const despesa = tipo === 'despesa'
  const [f, setF] = useState({ descricao: '', valor: '', categoria: 'Outros', data: hojeISO() })
  const [enviando, setEnviando] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function salvar(e) {
    e.preventDefault()
    setEnviando(true)
    try {
      const corpo = { descricao: f.descricao, valor: Number(String(f.valor).replace(',', '.')), categoria: f.categoria }
      corpo[despesa ? 'data_despesa' : 'data_receita'] = f.data
      await api.post(despesa ? '/financeiro/despesas' : '/financeiro/receitas', corpo)
      avisar(despesa ? 'Despesa registrada.' : 'Receita registrada.')
      setF({ descricao: '', valor: '', categoria: 'Outros', data: hojeISO() })
      onSalvo(); onFechar()
    } catch (err) { avisar(err.message, 'erro') } finally { setEnviando(false) }
  }

  return (
    <Modal titulo={despesa ? 'Registrar despesa' : 'Registrar outra receita'} aberto={!!tipo} onFechar={onFechar}>
      <form className="form" onSubmit={salvar}>
        <Campo rotulo="Descrição *"><input required minLength={2} autoFocus value={f.descricao} onChange={set('descricao')}
          placeholder={despesa ? 'Ex.: conta de energia' : 'Ex.: comissão de recargas'} /></Campo>
        <div className="form-linha">
          <Campo rotulo="Valor (R$) *"><input required inputMode="decimal" value={f.valor} onChange={set('valor')} /></Campo>
          <Campo rotulo="Data"><input type="date" value={f.data} onChange={set('data')} /></Campo>
        </div>
        <Campo rotulo="Categoria"><select value={f.categoria} onChange={set('categoria')}>
          {(despesa ? CATEGORIAS_DESPESA : CATEGORIAS_RECEITA).map((c) => <option key={c}>{c}</option>)}</select></Campo>
        <div className="form-acoes">
          <button type="button" className="btn" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando}>Salvar</button>
        </div>
      </form>
    </Modal>
  )
}
