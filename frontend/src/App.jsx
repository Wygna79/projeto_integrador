import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth'
import Layout from './components/Layout'
import { Carregando } from './components/ui'
import ClienteDetalhe from './pages/ClienteDetalhe'
import Clientes from './pages/Clientes'
import Configuracoes from './pages/Configuracoes'
import Dashboard from './pages/Dashboard'
import Estoque from './pages/Estoque'
import Fiado from './pages/Fiado'
import Financeiro from './pages/Financeiro'
import ListaCompras from './pages/ListaCompras'
import Login from './pages/Login'
import Produtos from './pages/Produtos'
import Relatorios from './pages/Relatorios'
import Vendas from './pages/Vendas'

function Protegida({ children, gestao = false }) {
  const { usuario, podeGerenciar } = useAuth()
  if (!usuario) return <Navigate to="/login" replace />
  if (gestao && !podeGerenciar) return <Navigate to="/" replace />
  return children
}

export default function App() {
  const { usuario, carregando } = useAuth()
  if (carregando) return <Carregando tela />

  return (
    <Routes>
      <Route path="/login" element={usuario ? <Navigate to="/" replace /> : <Login />} />
      <Route element={<Protegida><Layout /></Protegida>}>
        <Route index element={<Dashboard />} />
        <Route path="vendas" element={<Vendas />} />
        <Route path="clientes" element={<Clientes />} />
        <Route path="clientes/:id" element={<ClienteDetalhe />} />
        <Route path="fiado" element={<Fiado />} />
        <Route path="produtos" element={<Produtos />} />
        <Route path="estoque" element={<Estoque />} />
        <Route path="lista-compras" element={<ListaCompras />} />
        <Route path="financeiro" element={<Protegida gestao><Financeiro /></Protegida>} />
        <Route path="relatorios" element={<Protegida gestao><Relatorios /></Protegida>} />
        <Route path="configuracoes" element={<Configuracoes />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
