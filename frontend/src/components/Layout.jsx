import {
  BarChart3, Boxes, ClipboardList, HandCoins, LayoutDashboard, LogOut, Menu, Package, Settings,
  ShoppingCart, Users, Wallet, X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth'
import { PERFIS } from '../utils'

const MENU = [
  { para: '/', rotulo: 'Painel', icone: LayoutDashboard },
  { para: '/vendas', rotulo: 'Caixa / Vendas', icone: ShoppingCart },
  { para: '/clientes', rotulo: 'Clientes', icone: Users },
  { para: '/fiado', rotulo: 'Fiado', icone: HandCoins },
  { para: '/produtos', rotulo: 'Produtos', icone: Package },
  { para: '/estoque', rotulo: 'Estoque', icone: Boxes },
  { para: '/lista-compras', rotulo: 'Lista de compras', icone: ClipboardList },
  { para: '/financeiro', rotulo: 'Financeiro', icone: Wallet, gestao: true },
  { para: '/relatorios', rotulo: 'Relatórios', icone: BarChart3, gestao: true },
  { para: '/configuracoes', rotulo: 'Configurações', icone: Settings },
]

export default function Layout() {
  const { usuario, sair, podeGerenciar } = useAuth()
  const [menuAberto, setMenuAberto] = useState(false)
  const local = useLocation()
  useEffect(() => setMenuAberto(false), [local.pathname])

  const itens = MENU.filter((m) => !m.gestao || podeGerenciar)

  return (
    <div className="app">
      <aside className={`lateral ${menuAberto ? 'aberta' : ''}`}>
        <div className="marca">
          <div className="marca-logo">M+</div>
          <div>
            <strong>Mercearia<span>+</span></strong>
            <small>Gestão inteligente</small>
          </div>
          <button className="btn-icone so-celular" onClick={() => setMenuAberto(false)} aria-label="Fechar menu">
            <X size={20} />
          </button>
        </div>
        <nav>
          {itens.map(({ para, rotulo, icone: Icone }) => (
            <NavLink key={para} to={para} end={para === '/'} className="nav-item">
              <Icone size={19} /> {rotulo}
            </NavLink>
          ))}
        </nav>
        <div className="lateral-rodape">
          <div className="usuario-info">
            <div className="avatar">{usuario.nome[0]?.toUpperCase()}</div>
            <div>
              <strong>{usuario.nome}</strong>
              <small>{PERFIS[usuario.perfil]}</small>
            </div>
          </div>
          <button className="nav-item sair" onClick={sair}><LogOut size={18} /> Sair</button>
        </div>
      </aside>
      {menuAberto && <div className="lateral-fundo" onClick={() => setMenuAberto(false)} />}

      <div className="principal">
        <header className="topo-celular">
          <button className="btn-icone" onClick={() => setMenuAberto(true)} aria-label="Abrir menu"><Menu size={22} /></button>
          <strong>Mercearia<span>+</span></strong>
          <div className="avatar pequeno">{usuario.nome[0]?.toUpperCase()}</div>
        </header>
        <main className="conteudo">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
