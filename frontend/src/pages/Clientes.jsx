import { Phone, Plus, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { ModalCliente } from '../components/formularios'
import { Cabecalho, Card, Carregando, Erro, Selo, Vazio, useCarregar } from '../components/ui'
import { brl, diasTexto } from '../utils'

export default function Clientes() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const [busca, setBusca] = useState('')
  const [devedores, setDevedores] = useState(false)
  const [modal, setModal] = useState(params.get('novo') === '1')
  const [termo, setTermo] = useState('')

  useEffect(() => { const t = setTimeout(() => setTermo(busca), 300); return () => clearTimeout(t) }, [busca])
  const { dados, carregando, erro, recarregar } = useCarregar(
    () => api.get('/clientes', { busca: termo, somente_devedores: devedores || undefined }), [termo, devedores])

  const fecharModal = () => { setModal(false); if (params.get('novo')) setParams({}) }

  return (
    <>
      <Cabecalho titulo="Clientes" subtitulo="Cadastro e situação de cada cliente">
        <button className="btn btn-primario" onClick={() => setModal(true)}><Plus size={18} /> Novo cliente</button>
      </Cabecalho>

      <Card>
        <div className="filtros">
          <div className="busca"><Search size={18} /><input placeholder="Buscar por nome ou telefone…" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={devedores} onChange={(e) => setDevedores(e.target.checked)} /> Só quem está devendo
          </label>
        </div>

        {erro && <Erro mensagem={erro} onTentar={recarregar} />}
        {carregando ? <Carregando /> : dados?.length === 0 ? (
          <Vazio texto="Nenhum cliente encontrado."><button className="btn btn-primario" onClick={() => setModal(true)}>Cadastrar cliente</button></Vazio>
        ) : (
          <div className="tabela-wrap">
            <table>
              <thead><tr><th>Cliente</th><th>Telefone</th><th>Situação</th><th className="direita">Deve</th></tr></thead>
              <tbody>
                {dados?.map((c) => (
                  <tr key={c.id} className="clicavel" onClick={() => nav(`/clientes/${c.id}`)}>
                    <td className="forte">{c.nome}</td>
                    <td>{c.telefone ? <span className="suave"><Phone size={13} /> {c.telefone}</span> : <span className="suave">—</span>}</td>
                    <td>
                      {c.total_devido > 0 ? (
                        <Selo cor={c.tem_vencida ? 'vermelho' : 'laranja'}>
                          {c.dividas_abertas} dívida(s) · desde {diasTexto(c.divida_mais_antiga_dias)}{c.tem_vencida ? ' · atrasada' : ''}
                        </Selo>
                      ) : <Selo cor="verde">Em dia</Selo>}
                    </td>
                    <td className={`direita forte ${c.total_devido > 0 ? 'vermelho' : ''}`}>{brl(c.total_devido)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ModalCliente aberto={modal} onFechar={fecharModal} onSalvo={(c) => nav(`/clientes/${c.id}`)} />
    </>
  )
}
