import { LogIn, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../auth'
import { Campo } from '../components/ui'

export default function Login() {
  const { entrar, registrar } = useAuth()
  const [modo, setModo] = useState('entrar')
  const [form, setForm] = useState({ email: '', senha: '', nome: '', nome_estabelecimento: '' })
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  async function enviar(e) {
    e.preventDefault()
    setErro('')
    setEnviando(true)
    try {
      if (modo === 'entrar') await entrar(form.email, form.senha)
      else await registrar(form)
    } catch (err) {
      setErro(err.message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="login-pagina">
      <div className="login-form-area">
        <form className="login-caixa form" onSubmit={enviar}>
          <div>
            <h2>{modo === 'entrar' ? 'Entrar no Mercearia+' : 'Cadastrar mercearia'}</h2>
            <p className="subtitulo">
              {modo === 'entrar' ? 'Gestão simples para a sua mercearia.' : 'Crie a conta da sua mercearia e o seu acesso de administrador.'}
            </p>
          </div>
          {erro && <div className="erro-box">{erro}</div>}

          {modo === 'registrar' && (
            <>
              <Campo rotulo="Nome da mercearia">
                <input required value={form.nome_estabelecimento} onChange={set('nome_estabelecimento')} placeholder="Ex.: Mercearia da Família" />
              </Campo>
              <Campo rotulo="Seu nome">
                <input required value={form.nome} onChange={set('nome')} />
              </Campo>
            </>
          )}
          <Campo rotulo="E-mail">
            <input type="email" required autoComplete="username" value={form.email} onChange={set('email')} />
          </Campo>
          <Campo rotulo="Senha" ajuda={modo === 'registrar' ? 'Mínimo de 6 caracteres' : null}>
            <input type="password" required minLength={modo === 'registrar' ? 6 : undefined}
              autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} value={form.senha} onChange={set('senha')} />
          </Campo>

          <button className="btn btn-primario btn-grande" disabled={enviando}>
            {modo === 'entrar' ? <><LogIn size={18} /> Entrar</> : <><UserPlus size={18} /> Criar conta</>}
          </button>
          <button type="button" className="btn" onClick={() => { setModo(modo === 'entrar' ? 'registrar' : 'entrar'); setErro('') }}>
            {modo === 'entrar' ? 'Ainda não tem conta? Cadastrar mercearia' : 'Já tenho conta'}
          </button>

          {modo === 'entrar' && (
            <div className="login-dica">
              Exemplo: admin@mercearia.com · admin123
            </div>
          )}
        </form>
      </div>
    </div>
  )
}
