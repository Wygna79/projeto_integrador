import { ArrowLeft, HandCoins, MapPin, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import { ModalCliente, ModalDivida, ModalPagamento, situacaoDivida } from '../components/formularios'
import { Abas, Cabecalho, Card, Carregando, Erro, Indicador, Selo, Vazio, useCarregar, useToast } from '../components/ui'
import { brl, dataBR, dataHoraBR, diasTexto, FORMAS_PAGAMENTO } from '../utils'

export default function ClienteDetalhe() {
  const { id } = useParams()
  const nav = useNavigate()
  const avisar = useToast()
  const { podeGerenciar } = useAuth()
  const [aba, setAba] = useState('pendentes')
  const [modal, setModal] = useState(null) // 'editar' | 'divida' | 'pagar' | {conta}

  const cliente = useCarregar(() => api.get(`/clientes/${id}`), [id])
  const dividas = useCarregar(() => api.get(`/clientes/${id}/dividas`), [id])
  const compras = useCarregar(() => api.get(`/clientes/${id}/compras`), [id])
  const recarregarTudo = () => { cliente.recarregar(); dividas.recarregar(); compras.recarregar() }

  if (cliente.carregando && !cliente.dados) return <Carregando />
  if (cliente.erro) return <Erro mensagem={cliente.erro} />
  const c = cliente.dados
  const lista = (dividas.dados || []).filter((d) =>
    aba === 'pendentes' ? ['aberta', 'parcial'].includes(d.status) : !['aberta', 'parcial'].includes(d.status))

  async function desativar() {
    if (!window.confirm(`Desativar o cliente ${c.nome}? O histórico continua salvo.`)) return
    try { await api.del(`/clientes/${id}`); avisar('Cliente desativado.'); nav('/clientes') } catch (e) { avisar(e.message, 'erro') }
  }

  return (
    <>
      <button className="btn btn-sm mb" onClick={() => nav('/clientes')}><ArrowLeft size={16} /> Clientes</button>
      <Cabecalho titulo={c.nome}>
        <button className="btn" onClick={() => setModal('editar')}><Pencil size={16} /> Editar</button>
        {podeGerenciar && <button className="btn btn-perigo" onClick={desativar}><Trash2 size={16} /> Desativar</button>}
      </Cabecalho>
      <div className="info-cliente mb">
        {c.telefone && <span><Phone size={15} /> {c.telefone}</span>}
        {c.endereco && <span><MapPin size={15} /> {c.endereco}</span>}
        {c.observacoes && <span>📝 {c.observacoes}</span>}
      </div>

      <div className="grade-indicadores">
        <Indicador icone={HandCoins} rotulo="Total devido" valor={brl(c.total_devido)} cor={c.total_devido > 0 ? 'vermelho' : 'verde'}
          detalhe={c.dividas_abertas ? `${c.dividas_abertas} dívida(s) em aberto` : 'Nenhuma dívida em aberto'} />
        <Indicador icone={HandCoins} rotulo="Dívida mais antiga"
          valor={c.divida_mais_antiga_dias != null ? diasTexto(c.divida_mais_antiga_dias) : '—'} cor={c.tem_vencida ? 'vermelho' : 'amarelo'}
          detalhe={c.tem_vencida ? 'Há dívida atrasada' : 'Desde a compra'} />
      </div>

      <div className="cabecalho-acoes mb">
        <button className="btn btn-primario" onClick={() => setModal('divida')}><Plus size={18} /> Registrar fiado</button>
        <button className="btn btn-verde" disabled={c.total_devido <= 0} onClick={() => setModal('pagar')}><HandCoins size={18} /> Receber pagamento</button>
      </div>

      <Card>
        <Abas ativa={aba} onTrocar={setAba} abas={[
          { id: 'pendentes', rotulo: 'Dívidas em aberto' }, { id: 'historico', rotulo: 'Quitadas / canceladas' }, { id: 'compras', rotulo: 'Compras' }]} />

        {aba === 'compras' ? (
          compras.carregando ? <Carregando /> : compras.dados?.length === 0 ? <Vazio texto="Nenhuma compra registrada pelo caixa." /> : (
            <div className="tabela-wrap"><table>
              <thead><tr><th>Data</th><th>Itens</th><th>Pagamento</th><th className="direita">Total</th></tr></thead>
              <tbody>{compras.dados.map((v) => (
                <tr key={v.id}>
                  <td>{dataHoraBR(v.data_venda)}</td>
                  <td className="suave">{v.itens.map((i) => `${Number(i.quantidade)}× ${i.produto_nome}`).join(', ')}</td>
                  <td><Selo cor={v.forma_pagamento === 'fiado' ? 'laranja' : 'cinza'}>{FORMAS_PAGAMENTO[v.forma_pagamento]}</Selo>{v.status === 'cancelada' && <Selo>Cancelada</Selo>}</td>
                  <td className="direita forte">{brl(v.valor_total)}</td>
                </tr>))}
              </tbody>
            </table></div>
          )
        ) : dividas.carregando ? <Carregando /> : lista.length === 0 ? <Vazio texto={aba === 'pendentes' ? 'Nenhuma dívida em aberto.' : 'Nada no histórico.'} /> : (
          <div className="tabela-wrap"><table>
            <thead><tr><th>Compra</th><th>Descrição</th><th>Tempo</th><th>Vencimento</th><th>Situação</th><th className="direita">Valor</th><th className="direita">Pago</th><th className="direita">Saldo</th><th></th></tr></thead>
            <tbody>{lista.map((d) => {
              const s = situacaoDivida(d)
              return (
                <tr key={d.id}>
                  <td>{dataBR(d.data_compra)}</td>
                  <td>{d.descricao || '—'}
                    {d.pagamentos.length > 0 && <div className="suave">{d.pagamentos.map((p) => `${dataBR(p.data_pagamento)}: ${brl(p.valor)}`).join(' · ')}</div>}
                  </td>
                  <td className="suave">{diasTexto(d.dias_decorridos)}</td>
                  <td>{d.data_vencimento ? dataBR(d.data_vencimento) : <span className="suave">sem prazo</span>}</td>
                  <td><Selo cor={s.cor}>{s.texto}</Selo></td>
                  <td className="direita">{brl(d.valor_original)}</td>
                  <td className="direita verde">{brl(d.valor_pago)}</td>
                  <td className="direita forte">{brl(d.saldo)}</td>
                  <td className="direita">{['aberta', 'parcial'].includes(d.status) &&
                    <button className="btn btn-sm" onClick={() => setModal({ conta: d })}>Pagar</button>}</td>
                </tr>)
            })}</tbody>
          </table></div>
        )}
      </Card>

      <ModalCliente aberto={modal === 'editar'} cliente={c} onFechar={() => setModal(null)} onSalvo={cliente.recarregar} />
      <ModalDivida aberto={modal === 'divida'} clienteId={c.id} onFechar={() => setModal(null)} onSalvo={recarregarTudo} />
      <ModalPagamento aberto={modal === 'pagar'} cliente={c} onFechar={() => setModal(null)} onSalvo={recarregarTudo} />
      <ModalPagamento aberto={!!modal?.conta} conta={modal?.conta} onFechar={() => setModal(null)} onSalvo={recarregarTudo} />
    </>
  )
}
