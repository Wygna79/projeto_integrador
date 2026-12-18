import { KeyRound, Pencil, Plus, Store, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
import { Abas, Cabecalho, Campo, Card, Carregando, Modal, Selo, useCarregar, useToast } from '../components/ui'
import { PERFIS } from '../utils'

export default function Configuracoes() {
  const { ehAdmin } = useAuth()
  const [aba, setAba] = useState(ehAdmin ? 'usuarios' : 'senha')
  const abas = [
    ...(ehAdmin ? [{ id: 'usuarios', rotulo: 'Usuários da família', icone: Users }, { id: 'mercearia', rotulo: 'Dados da mercearia', icone: Store }] : []),
    { id: 'senha', rotulo: 'Minha senha', icone: KeyRound },
  ]
  return (
    <>
      <Cabecalho titulo="Configurações" />
      <Abas ativa={aba} onTrocar={setAba} abas={abas} />
      {aba === 'usuarios' && <Usuarios />}
      {aba === 'mercearia' && <Mercearia />}
      {aba === 'senha' && <MinhaSenha />}
    </>
  )
}

function Usuarios() {
  const avisar = useToast()
  const { usuario: eu } = useAuth()
  const { dados, carregando, recarregar } = useCarregar(() => api.get('/usuarios'))
  const [editando, setEditando] = useState(null)
  const [f, setF] = useState({})
  useEffect(() => { if (editando) setF({ nome: editando.nome || '', email: editando.email || '', senha: '', perfil: editando.perfil || 'operador', ativo: editando.ativo ?? true }) }, [editando])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  async function salvar(e) {
    e.preventDefault()
    try {
      if (editando.id) {
        const corpo = { nome: f.nome, perfil: f.perfil, ativo: f.ativo }
        if (f.senha) corpo.senha = f.senha
        await api.put(`/usuarios/${editando.id}`, corpo)
      } else {
        await api.post('/usuarios', { nome: f.nome, email: f.email, senha: f.senha, perfil: f.perfil })
      }
      avisar('Usuário salvo.'); setEditando(null); recarregar()
    } catch (err) { avisar(err.message, 'erro') }
  }

  if (carregando) return <Carregando />
  return (
    <Card titulo="Quem pode acessar o sistema" acao={<button className="btn btn-primario btn-sm" onClick={() => setEditando({})}><Plus size={16} /> Novo usuário</button>}>
      <p className="suave" style={{ marginTop: 0 }}>
        <strong>Administrador</strong>: tudo · <strong>Gerente</strong>: tudo, menos usuários · <strong>Operador</strong>: caixa, clientes, fiado e estoque (sem financeiro).
      </p>
      <div className="tabela-wrap"><table>
        <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Situação</th><th></th></tr></thead>
        <tbody>{dados.map((u) => (
          <tr key={u.id}>
            <td className="forte">{u.nome} {u.id === eu.id && <span className="suave">(você)</span>}</td>
            <td>{u.email}</td>
            <td><Selo cor={u.perfil === 'admin' ? 'laranja' : u.perfil === 'gerente' ? 'azul' : 'cinza'}>{PERFIS[u.perfil]}</Selo></td>
            <td>{u.ativo ? <Selo cor="verde">Ativo</Selo> : <Selo cor="vermelho">Desativado</Selo>}</td>
            <td className="direita"><button className="btn-icone" onClick={() => setEditando(u)}><Pencil size={16} /></button></td>
          </tr>))}
        </tbody>
      </table></div>

      <Modal titulo={editando?.id ? 'Editar usuário' : 'Novo usuário'} aberto={!!editando} onFechar={() => setEditando(null)}>
        <form className="form" onSubmit={salvar}>
          <Campo rotulo="Nome *"><input required minLength={2} value={f.nome || ''} onChange={set('nome')} /></Campo>
          <Campo rotulo="E-mail (login) *"><input type="email" required disabled={!!editando?.id} value={f.email || ''} onChange={set('email')} /></Campo>
          <Campo rotulo={editando?.id ? 'Nova senha (deixe vazio para manter)' : 'Senha *'}>
            <input type="password" minLength={6} required={!editando?.id} value={f.senha || ''} onChange={set('senha')} autoComplete="new-password" />
          </Campo>
          <Campo rotulo="Perfil"><select value={f.perfil} onChange={set('perfil')} disabled={editando?.id === eu.id}>
            {Object.entries(PERFIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>
          {editando?.id && editando.id !== eu.id && (
            <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={!!f.ativo} onChange={set('ativo')} /> Usuário ativo</label>
          )}
          <div className="form-acoes">
            <button type="button" className="btn" onClick={() => setEditando(null)}>Cancelar</button>
            <button className="btn btn-primario">Salvar</button>
          </div>
        </form>
      </Modal>
    </Card>
  )
}

function Mercearia() {
  const avisar = useToast()
  const { dados, carregando, setDados } = useCarregar(() => api.get('/auth/estabelecimento'))
  if (carregando) return <Carregando />
  const set = (k) => (e) => setDados({ ...dados, [k]: e.target.value })
  async function salvar(e) {
    e.preventDefault()
    try {
      await api.put('/auth/estabelecimento', { nome: dados.nome, cnpj: dados.cnpj || null, telefone: dados.telefone || null, endereco: dados.endereco || null })
      avisar('Dados salvos.')
    } catch (err) { avisar(err.message, 'erro') }
  }
  return (
    <Card>
      <form className="form" onSubmit={salvar} style={{ maxWidth: 560 }}>
        <Campo rotulo="Nome da mercearia"><input required value={dados.nome || ''} onChange={set('nome')} /></Campo>
        <div className="form-linha">
          <Campo rotulo="CNPJ"><input value={dados.cnpj || ''} onChange={set('cnpj')} /></Campo>
          <Campo rotulo="Telefone"><input value={dados.telefone || ''} onChange={set('telefone')} /></Campo>
        </div>
        <Campo rotulo="Endereço"><input value={dados.endereco || ''} onChange={set('endereco')} /></Campo>
        <div className="form-acoes" style={{ justifyContent: 'flex-start' }}><button className="btn btn-primario">Salvar</button></div>
      </form>
    </Card>
  )
}

function MinhaSenha() {
  const avisar = useToast()
  const [f, setF] = useState({ senha_atual: '', nova_senha: '', confirmar: '' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function salvar(e) {
    e.preventDefault()
    if (f.nova_senha !== f.confirmar) return avisar('A confirmação não bate com a nova senha.', 'erro')
    try {
      await api.put('/auth/minha-senha', { senha_atual: f.senha_atual, nova_senha: f.nova_senha })
      avisar('Senha alterada.'); setF({ senha_atual: '', nova_senha: '', confirmar: '' })
    } catch (err) { avisar(err.message, 'erro') }
  }
  return (
    <Card>
      <form className="form" onSubmit={salvar} style={{ maxWidth: 400 }}>
        <Campo rotulo="Senha atual"><input type="password" required value={f.senha_atual} onChange={set('senha_atual')} autoComplete="current-password" /></Campo>
        <Campo rotulo="Nova senha"><input type="password" required minLength={6} value={f.nova_senha} onChange={set('nova_senha')} autoComplete="new-password" /></Campo>
        <Campo rotulo="Confirmar nova senha"><input type="password" required minLength={6} value={f.confirmar} onChange={set('confirmar')} autoComplete="new-password" /></Campo>
        <div className="form-acoes" style={{ justifyContent: 'flex-start' }}><button className="btn btn-primario">Trocar senha</button></div>
      </form>
    </Card>
  )
}
