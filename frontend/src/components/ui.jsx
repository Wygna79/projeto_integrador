// Componentes visuais reutilizados em todas as telas
import { AlertCircle, CheckCircle2, Inbox, Loader2, X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useState } from 'react'

/* ---------- Avisos rápidos (toast) ---------- */
const ToastContext = createContext(() => {})

export function ToastProvider({ children }) {
  const [avisos, setAvisos] = useState([])
  const avisar = useCallback((texto, tipo = 'sucesso') => {
    const id = Date.now() + Math.random()
    setAvisos((a) => [...a, { id, texto, tipo }])
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), tipo === 'erro' ? 6000 : 3500)
  }, [])
  return (
    <ToastContext.Provider value={avisar}>
      {children}
      <div className="toasts">
        {avisos.map((a) => (
          <div key={a.id} className={`toast toast-${a.tipo}`}>
            {a.tipo === 'erro' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
            <span>{a.texto}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
export const useToast = () => useContext(ToastContext)

/* ---------- Busca de dados com estado de carregamento ---------- */
export function useCarregar(funcao, deps = []) {
  const [dados, setDados] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const recarregar = useCallback(() => {
    setCarregando(true)
    setErro(null)
    return funcao()
      .then(setDados)
      .catch((e) => setErro(e.message))
      .finally(() => setCarregando(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => {
    recarregar()
  }, [recarregar])
  return { dados, carregando, erro, recarregar, setDados }
}

/* ---------- Peças de layout ---------- */
export function Carregando({ tela = false }) {
  return (
    <div className={tela ? 'carregando tela' : 'carregando'}>
      <Loader2 className="girar" size={28} />
      <span>Carregando…</span>
    </div>
  )
}

export function Erro({ mensagem, onTentar }) {
  return (
    <div className="erro-box">
      <AlertCircle size={20} />
      <span>{mensagem}</span>
      {onTentar && <button className="btn btn-sm" onClick={onTentar}>Tentar de novo</button>}
    </div>
  )
}

export function Vazio({ texto = 'Nada por aqui ainda.', children }) {
  return (
    <div className="vazio">
      <Inbox size={36} />
      <p>{texto}</p>
      {children}
    </div>
  )
}

export function Cabecalho({ titulo, subtitulo, children }) {
  return (
    <div className="cabecalho">
      <div>
        <h1>{titulo}</h1>
        {subtitulo && <p className="subtitulo">{subtitulo}</p>}
      </div>
      {children && <div className="cabecalho-acoes">{children}</div>}
    </div>
  )
}

export function Card({ titulo, acao, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(titulo || acao) && (
        <div className="card-topo">
          {titulo && <h2>{titulo}</h2>}
          {acao}
        </div>
      )}
      {children}
    </section>
  )
}

export function Indicador({ icone: Icone, rotulo, valor, detalhe, cor = 'laranja', onClick }) {
  return (
    <div className={`indicador cor-${cor} ${onClick ? 'clicavel' : ''}`} onClick={onClick}>
      <div className="indicador-icone">{Icone && <Icone size={22} />}</div>
      <div>
        <span className="indicador-rotulo">{rotulo}</span>
        <strong className="indicador-valor">{valor}</strong>
        {detalhe && <span className="indicador-detalhe">{detalhe}</span>}
      </div>
    </div>
  )
}

export function Selo({ cor = 'cinza', children }) {
  return <span className={`selo selo-${cor}`}>{children}</span>
}

export function Modal({ titulo, aberto, onFechar, children, largo = false }) {
  useEffect(() => {
    if (!aberto) return
    const esc = (e) => e.key === 'Escape' && onFechar()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [aberto, onFechar])
  if (!aberto) return null
  return (
    <div className="modal-fundo" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div className={`modal ${largo ? 'modal-largo' : ''}`} role="dialog" aria-modal="true">
        <div className="modal-topo">
          <h2>{titulo}</h2>
          <button className="btn-icone" onClick={onFechar} aria-label="Fechar"><X size={20} /></button>
        </div>
        <div className="modal-corpo">{children}</div>
      </div>
    </div>
  )
}

export function Campo({ rotulo, ajuda, children, className = '' }) {
  return (
    <label className={`campo ${className}`}>
      <span className="campo-rotulo">{rotulo}</span>
      {children}
      {ajuda && <span className="campo-ajuda">{ajuda}</span>}
    </label>
  )
}

export function Abas({ abas, ativa, onTrocar }) {
  return (
    <div className="abas">
      {abas.map((a) => (
        <button key={a.id} className={ativa === a.id ? 'aba ativa' : 'aba'} onClick={() => onTrocar(a.id)}>
          {a.icone && <a.icone size={16} />} {a.rotulo}
        </button>
      ))}
    </div>
  )
}

/* Formulário simples controlado por objeto */
export function useFormulario(inicial) {
  const [valores, setValores] = useState(inicial)
  const campo = (nome) => ({
    value: valores[nome] ?? '',
    onChange: (e) => setValores((v) => ({ ...v, [nome]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })),
  })
  return { valores, setValores, campo, resetar: () => setValores(inicial) }
}

/* Converte '' em null e textos numéricos em número antes de enviar */
export function limpar(obj, numericos = []) {
  const r = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v === '' || v === undefined) r[k] = null
    else if (numericos.includes(k)) r[k] = Number(String(v).replace(',', '.'))
    else r[k] = v
  }
  return r
}
