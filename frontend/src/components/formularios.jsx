// Formulários usados em mais de uma tela
import { useEffect, useState } from 'react'
import { api } from '../api'
import { brl, FORMAS_PAGAMENTO, hojeISO, somarDias } from '../utils'
import { Campo, Modal, limpar, useToast } from './ui'

/* ---------- Cliente ---------- */
export function ModalCliente({ aberto, cliente, onFechar, onSalvo }) {
  const avisar = useToast()
  const vazio = { nome: '', telefone: '', endereco: '', observacoes: '' }
  const [f, setF] = useState(vazio)
  const [enviando, setEnviando] = useState(false)
  useEffect(() => { if (aberto) setF(cliente ? { ...vazio, ...cliente } : vazio) }, [aberto, cliente]) // eslint-disable-line
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function salvar(e) {
    e.preventDefault()
    setEnviando(true)
    try {
      const dados = limpar({ nome: f.nome, telefone: f.telefone, endereco: f.endereco, observacoes: f.observacoes })
      const r = cliente ? await api.put(`/clientes/${cliente.id}`, dados) : await api.post('/clientes', dados)
      avisar(cliente ? 'Cliente atualizado.' : 'Cliente cadastrado.')
      onSalvo?.(r)
      onFechar()
    } catch (err) { avisar(err.message, 'erro') } finally { setEnviando(false) }
  }

  return (
    <Modal titulo={cliente ? 'Editar cliente' : 'Novo cliente'} aberto={aberto} onFechar={onFechar}>
      <form className="form" onSubmit={salvar}>
        <Campo rotulo="Nome *"><input required minLength={2} autoFocus value={f.nome} onChange={set('nome')} /></Campo>
        <Campo rotulo="Telefone / WhatsApp"><input value={f.telefone || ''} onChange={set('telefone')} placeholder="(84) 9 9999-9999" /></Campo>
        <Campo rotulo="Endereço"><input value={f.endereco || ''} onChange={set('endereco')} /></Campo>
        <Campo rotulo="Observações"><textarea value={f.observacoes || ''} onChange={set('observacoes')} /></Campo>
        <div className="form-acoes">
          <button type="button" className="btn" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando}>Salvar</button>
        </div>
      </form>
    </Modal>
  )
}

/* ---------- Nova dívida (fiado avulso) ---------- */
export function ModalDivida({ aberto, clienteId, onFechar, onSalvo }) {
  const avisar = useToast()
  const [clientes, setClientes] = useState([])
  const inicial = () => ({ cliente_id: clienteId || '', valor: '', descricao: '', data_compra: hojeISO(), com_vencimento: false, data_vencimento: somarDias(hojeISO(), 30) })
  const [f, setF] = useState(inicial)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (!aberto) return
    setF(inicial())
    if (!clienteId) api.get('/clientes').then(setClientes).catch(() => {})
  }, [aberto, clienteId]) // eslint-disable-line
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  async function salvar(e) {
    e.preventDefault()
    setEnviando(true)
    try {
      const r = await api.post('/fiado', {
        cliente_id: Number(f.cliente_id),
        valor: Number(String(f.valor).replace(',', '.')),
        descricao: f.descricao || null,
        data_compra: f.data_compra,
        data_vencimento: f.com_vencimento ? f.data_vencimento : null,
      })
      avisar('Fiado registrado.')
      onSalvo?.(r)
      onFechar()
    } catch (err) { avisar(err.message, 'erro') } finally { setEnviando(false) }
  }

  return (
    <Modal titulo="Registrar compra fiada" aberto={aberto} onFechar={onFechar}>
      <form className="form" onSubmit={salvar}>
        {!clienteId && (
          <Campo rotulo="Cliente *">
            <select required value={f.cliente_id} onChange={set('cliente_id')}>
              <option value="">Escolha o cliente…</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </Campo>
        )}
        <div className="form-linha">
          <Campo rotulo="Valor (R$) *"><input required inputMode="decimal" value={f.valor} onChange={set('valor')} placeholder="0,00" /></Campo>
          <Campo rotulo="Data da compra"><input type="date" value={f.data_compra} max={hojeISO()} onChange={set('data_compra')} /></Campo>
        </div>
        <Campo rotulo="Descrição" ajuda="Ex.: feira da semana, compras do caderno…"><input value={f.descricao} onChange={set('descricao')} /></Campo>
        <label style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <input type="checkbox" checked={f.com_vencimento} onChange={set('com_vencimento')} />
          Combinar data para pagar (vencimento)
        </label>
        {f.com_vencimento && (
          <Campo rotulo="Vencimento"><input type="date" value={f.data_vencimento} min={f.data_compra} onChange={set('data_vencimento')} /></Campo>
        )}
        <div className="form-acoes">
          <button type="button" className="btn" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando}>Registrar fiado</button>
        </div>
      </form>
    </Modal>
  )
}

/* ---------- Pagamento ----------
   conta: paga uma dívida específica
   cliente: abate das dívidas mais antigas do cliente */
export function ModalPagamento({ aberto, conta, cliente, onFechar, onSalvo }) {
  const avisar = useToast()
  const saldo = conta ? conta.saldo : cliente?.total_devido || 0
  const [f, setF] = useState({ valor: '', forma_pagamento: 'dinheiro', observacao: '', data_pagamento: hojeISO() })
  const [enviando, setEnviando] = useState(false)
  useEffect(() => { if (aberto) setF({ valor: '', forma_pagamento: 'dinheiro', observacao: '', data_pagamento: hojeISO() }) }, [aberto])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function salvar(e) {
    e.preventDefault()
    setEnviando(true)
    try {
      const dados = { ...limpar(f, ['valor']) }
      const r = conta
        ? await api.post(`/fiado/${conta.id}/pagamentos`, dados)
        : await api.post(`/fiado/cliente/${cliente.id}/pagar`, dados)
      avisar(Number(dados.valor) >= saldo ? 'Dívida quitada! ✅' : 'Pagamento registrado.')
      onSalvo?.(r)
      onFechar()
    } catch (err) { avisar(err.message, 'erro') } finally { setEnviando(false) }
  }

  return (
    <Modal titulo="Registrar pagamento" aberto={aberto} onFechar={onFechar}>
      <form className="form" onSubmit={salvar}>
        <div className="linha-resumo"><span>{conta ? 'Saldo desta dívida' : `Total devido por ${cliente?.nome}`}</span><strong className="vermelho">{brl(saldo)}</strong></div>
        {!conta && <p className="aviso">O valor será abatido das dívidas mais antigas primeiro.</p>}
        <div className="form-linha">
          <Campo rotulo="Valor pago (R$) *"><input required autoFocus inputMode="decimal" value={f.valor} onChange={set('valor')} placeholder="0,00" /></Campo>
          <Campo rotulo="Data"><input type="date" value={f.data_pagamento} max={hojeISO()} onChange={set('data_pagamento')} /></Campo>
        </div>
        <button type="button" className="btn btn-sm" onClick={() => setF({ ...f, valor: String(saldo.toFixed(2)) })}>Pagar tudo ({brl(saldo)})</button>
        <Campo rotulo="Forma de pagamento">
          <select value={f.forma_pagamento} onChange={set('forma_pagamento')}>
            {Object.entries(FORMAS_PAGAMENTO).filter(([k]) => k !== 'fiado').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Observação"><input value={f.observacao} onChange={set('observacao')} /></Campo>
        <div className="form-acoes">
          <button type="button" className="btn" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-verde" disabled={enviando}>Confirmar pagamento</button>
        </div>
      </form>
    </Modal>
  )
}

/* ---------- Selo da situação de uma dívida ---------- */
export function situacaoDivida(c) {
  if (c.status === 'quitada') return { cor: 'verde', texto: 'Quitada' }
  if (c.status === 'cancelada') return { cor: 'cinza', texto: 'Cancelada' }
  if (c.vencida) return { cor: 'vermelho', texto: `Atrasada ${c.dias_atraso} dia(s)` }
  if (c.status === 'parcial') return { cor: 'amarelo', texto: 'Pago em parte' }
  return { cor: 'laranja', texto: 'Em aberto' }
}
