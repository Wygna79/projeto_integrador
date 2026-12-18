const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })

export const brl = (v) => moeda.format(Number(v || 0))
export const num = (v) => numero.format(Number(v || 0))

// "2026-12-17" -> "17/12/2026" (sem problemas de fuso horário)
export function dataBR(valor) {
  if (!valor) return '—'
  const [a, m, d] = String(valor).slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

export function dataHoraBR(valor) {
  if (!valor) return '—'
  const dt = new Date(valor)
  return dt.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export const hojeISO = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

export const somarDias = (iso, dias) => {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + dias)
  return d.toISOString().slice(0, 10)
}

export const inicioDoMes = () => hojeISO().slice(0, 8) + '01'

export const diasTexto = (n) => (n === 0 ? 'hoje' : n === 1 ? '1 dia' : `${n} dias`)

export const FORMAS_PAGAMENTO = {
  dinheiro: 'Dinheiro',
  pix: 'Pix',
  cartao_debito: 'Cartão de débito',
  cartao_credito: 'Cartão de crédito',
  fiado: 'Fiado',
}

export const PERFIS = { admin: 'Administrador', gerente: 'Gerente', operador: 'Operador' }

// Exporta uma tabela para CSV (abre no Excel)
export function exportarCSV(nomeArquivo, linhas, colunas) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const cab = colunas.map((c) => esc(c.titulo)).join(';')
  const corpo = linhas.map((l) => colunas.map((c) => esc(c.valor ? c.valor(l) : l[c.campo])).join(';'))
  const blob = new Blob(['\ufeff' + [cab, ...corpo].join('\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nomeArquivo
  a.click()
  URL.revokeObjectURL(a.href)
}
