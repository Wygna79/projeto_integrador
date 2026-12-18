import { AlertTriangle, HandCoins, Plus, Users, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import { ModalDivida, ModalPagamento, situacaoDivida } from '../components/formularios'
import { Abas, Cabecalho, Card, Carregando, Erro, Indicador, Selo, Vazio, useCarregar, useToast } from '../components/ui'
import { brl, dataBR, diasTexto, exportarCSV } from '../utils'

export default function Fiado() {
  const [params, setParams] = useSearchParams()
  const avisar = useToast()
  const { podeGerenciar } = useAuth()
  const [situacao, setSituacao] = useState(params.get('situacao') || 'pendentes')
  const [novo, setNovo] = useState(params.get('novo') === '1')
  const [pagar, setPagar] = useState(null)

  const resumo = useCarregar(() => api.get('/fiado/resumo/geral'))
  const contas = useCarregar(() => api.get('/fiado', { situacao }), [situacao])
  const recarregar = () => { resumo.recarregar(); contas.recarregar() }

  async function cancelar(c) {
    if (!window.confirm(`Cancelar a dívida de ${brl(c.valor_original)} de ${c.cliente_nome}?`)) return
    try { await api.post(`/fiado/${c.id}/cancelar`); avisar('Dívida cancelada.'); recarregar() } catch (e) { avisar(e.message, 'erro') }
  }

  const r = resumo.dados
  return (
    <>
      <Cabecalho titulo="Fiado" subtitulo="Quem está devendo, quanto e há quanto tempo">
        {contas.dados?.length > 0 && <button className="btn" onClick={() => exportarCSV('fiado.csv', contas.dados, [
          { titulo: 'Cliente', campo: 'cliente_nome' }, { titulo: 'Data da compra', valor: (c) => dataBR(c.data_compra) },
          { titulo: 'Vencimento', valor: (c) => dataBR(c.data_vencimento) }, { titulo: 'Dias', campo: 'dias_decorridos' },
          { titulo: 'Dias de atraso', campo: 'dias_atraso' }, { titulo: 'Valor', campo: 'valor_original' },
          { titulo: 'Pago', campo: 'valor_pago' }, { titulo: 'Saldo', campo: 'saldo' }])}>Exportar</button>}
        <button className="btn btn-primario" onClick={() => setNovo(true)}><Plus size={18} /> Registrar fiado</button>
      </Cabecalho>

      {r && (
        <div className="grade-indicadores">
          <Indicador icone={HandCoins} rotulo="Total a receber" valor={brl(r.total_a_receber)} detalhe={`${r.dividas_pendentes} dívida(s)`} />
          <Indicador icone={Users} rotulo="Clientes devendo" valor={r.clientes_devendo} cor="azul" />
          <Indicador icone={AlertTriangle} rotulo="Em atraso" valor={brl(r.valor_vencido)} detalhe={`${r.dividas_vencidas} dívida(s) vencida(s)`} cor="vermelho"
            onClick={() => setSituacao('vencidas')} />
        </div>
      )}

      <Card>
        <Abas ativa={situacao} onTrocar={(s) => { setSituacao(s); setParams({}) }} abas={[
          { id: 'pendentes', rotulo: 'Em aberto' }, { id: 'vencidas', rotulo: 'Atrasadas' },
          { id: 'quitadas', rotulo: 'Quitadas' }, { id: 'todas', rotulo: 'Todas' }]} />
        <p className="suave" style={{ marginTop: 0 }}>
          <strong>Tempo</strong> = dias desde a compra. <strong>Atraso</strong> só existe quando foi combinada uma data de vencimento.
        </p>
        {contas.erro && <Erro mensagem={contas.erro} onTentar={contas.recarregar} />}
        {contas.carregando ? <Carregando /> : contas.dados?.length === 0 ? <Vazio texto="Nenhuma dívida nesta lista." /> : (
          <div className="tabela-wrap"><table>
            <thead><tr><th>Cliente</th><th>Compra</th><th>Tempo</th><th>Vencimento</th><th>Situação</th><th className="direita">Valor</th><th className="direita">Saldo</th><th></th></tr></thead>
            <tbody>{contas.dados?.map((c) => {
              const s = situacaoDivida(c)
              return (
                <tr key={c.id}>
                  <td><Link to={`/clientes/${c.cliente_id}`} className="forte">{c.cliente_nome}</Link><div className="suave">{c.descricao}</div></td>
                  <td>{dataBR(c.data_compra)}</td>
                  <td>{diasTexto(c.dias_decorridos)}</td>
                  <td>{c.data_vencimento ? dataBR(c.data_vencimento) : <span className="suave">sem prazo</span>}</td>
                  <td><Selo cor={s.cor}>{s.texto}</Selo></td>
                  <td className="direita">{brl(c.valor_original)}</td>
                  <td className="direita forte">{brl(c.saldo)}</td>
                  <td><div className="acoes-linha">
                    {['aberta', 'parcial'].includes(c.status) && <button className="btn btn-sm btn-verde" onClick={() => setPagar(c)}>Pagar</button>}
                    {podeGerenciar && c.status === 'aberta' && !c.venda_id && c.valor_pago === 0 &&
                      <button className="btn-icone perigo" title="Cancelar dívida" onClick={() => cancelar(c)}><XCircle size={18} /></button>}
                  </div></td>
                </tr>)
            })}</tbody>
          </table></div>
        )}
      </Card>

      <ModalDivida aberto={novo} onFechar={() => { setNovo(false); setParams({}) }} onSalvo={recarregar} />
      <ModalPagamento aberto={!!pagar} conta={pagar} onFechar={() => setPagar(null)} onSalvo={recarregar} />
    </>
  )
}
