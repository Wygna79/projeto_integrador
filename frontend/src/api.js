// Comunicação com a API (FastAPI). Todas as chamadas passam por aqui.
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

const TOKEN_KEY = 'mercearia_token'
export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY))

function mensagemDeErro(corpo, status) {
  if (!corpo) return `Erro ${status}`
  const { detail } = corpo
  if (typeof detail === 'string') return detail
  // Erros de validação do FastAPI (422) chegam como lista
  if (Array.isArray(detail)) {
    return detail.map((d) => `${d.loc?.slice(1).join(' > ') || 'campo'}: ${d.msg}`).join('\n')
  }
  return `Erro ${status}`
}

async function request(method, path, body, { form = false } = {}) {
  const headers = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let payload
  if (form) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded'
    payload = new URLSearchParams(body)
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  let resp
  try {
    resp = await fetch(`${API_URL}${path}`, { method, headers, body: payload })
  } catch {
    throw new Error('Não foi possível conectar ao servidor. Verifique se o backend está rodando.')
  }

  if (resp.status === 401 && path !== '/auth/login') {
    setToken(null)
    window.dispatchEvent(new Event('sessao-expirada'))
  }
  if (resp.status === 204) return null
  const corpo = await resp.json().catch(() => null)
  if (!resp.ok) throw new Error(mensagemDeErro(corpo, resp.status))
  return corpo
}

// Monta "?a=1&b=2" ignorando valores vazios
export function qs(params = {}) {
  const p = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
  return p.length ? '?' + new URLSearchParams(p).toString() : ''
}

export const api = {
  get: (path, params) => request('GET', path + qs(params)),
  post: (path, body) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
  del: (path) => request('DELETE', path),
  login: (email, senha) => request('POST', '/auth/login', { username: email, password: senha }, { form: true }),
}
