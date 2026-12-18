import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, getToken, setToken } from './api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null)
  const [carregando, setCarregando] = useState(true)

  const sair = useCallback(() => {
    setToken(null)
    setUsuario(null)
  }, [])

  // Ao abrir o sistema, verifica se já existe uma sessão salva
  useEffect(() => {
    if (!getToken()) return setCarregando(false)
    api.get('/auth/me').then(setUsuario).catch(sair).finally(() => setCarregando(false))
  }, [sair])

  useEffect(() => {
    window.addEventListener('sessao-expirada', sair)
    return () => window.removeEventListener('sessao-expirada', sair)
  }, [sair])

  async function entrar(email, senha) {
    const r = await api.login(email, senha)
    setToken(r.access_token)
    setUsuario(r.usuario)
  }

  async function registrar(dados) {
    const r = await api.post('/auth/registrar', dados)
    setToken(r.access_token)
    setUsuario(r.usuario)
  }

  const podeGerenciar = usuario && ['admin', 'gerente'].includes(usuario.perfil)
  const ehAdmin = usuario?.perfil === 'admin'

  return (
    <AuthContext.Provider value={{ usuario, carregando, entrar, registrar, sair, podeGerenciar, ehAdmin }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
