import {
  AlertTriangle, CalendarClock, ClipboardList, HandCoins, PackagePlus, Receipt, ShoppingCart, TrendingUp,
  UserPlus, Wallet,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../api'
import { useAuth } from '../auth'
import { Cabecalho, Card, Carregando, Erro, Indicador, Selo, useCarregar } from '../components/ui'
import { brl, dataBR, diasTexto, num } from '../utils'

export default function Dashboard() {
  const { usuario, podeGerenciar } = useAuth()
  const nav = useNavigate()
  const { dados: d, carregando, erro, recarregar } = useCarregar(() => api.get('/dashboard'))

  if (carregando) return <Carregando />
  if (erro) return <Erro mensagem={erro} onTentar={recarregar} />

  const fin = d.financeiro
  const grafico = (d.grafico_14_dias || []).map((x) => ({ ...x, dia: dataBR(x.data).slice(0, 5) }))

  return (
    <>
      <Cabecalho titulo={`Olá, ${usuario.nome.split(' ')[0]}`} subtitulo={`Resumo de hoje, ${dataBR(d.hoje)}`} />

      <div className="atalhos">
        <button className="atalho" onClick={() => nav('/vendas')}><ShoppingCart /> Nova venda</button>
        <button className="atalho claro" onClick={() => nav('/fiado?novo=1')}><HandCoins /> Fiado</button>
        <button className="atalho claro" onClick={() => nav('/produtos?novo=1')}><PackagePlus /> Produto</button>
        <button className="atalho claro" onClick={() => nav('/clientes?novo=1')}><UserPlus /> Cliente</button>
        <button className="atalho claro" onClick={() => nav('/lista-compras')}><ClipboardList /> Lista de compras</button>
        {podeGerenciar && <button className="atalho claro" onClick={() => nav('/financeiro?despesa=1')}><Receipt /> Despesa</button>}
      </div>

      <div className="grade-indicadores">
        <Indicador icone={ShoppingCart} rotulo="Vendas hoje" valor={brl(d.vendas_hoje.total)}
          detalhe={`${d.vendas_hoje.quantidade} venda(s)`} onClick={() => nav('/vendas')} />
        <Indicador icone={HandCoins} rotulo="Fiado a receber" valor={brl(d.fiado.total_a_receber)}
          detalhe={d.fiado.dividas_vencidas ? `${brl(d.fiado.valor_vencido)} em atraso` : `${d.fiado.clientes_devendo} cliente(s)`}
          onClick={() => nav(d.fiado.dividas_vencidas ? '/fiado?situacao=vencidas' : '/fiado')} />
        <Indicador icone={AlertTriangle} rotulo="Estoque baixo" valor={d.estoque.produtos_estoque_baixo}
          detalhe="produto(s) abaixo do mínimo" onClick={() => nav('/estoque?aba=baixo')} />
        <Indicador icone={CalendarClock} rotulo="Validade próxima" valor={d.estoque.lotes_vencendo}
          detalhe="lote(s) vencendo" onClick={() => nav('/estoque?aba=validade')} />
      </div>

      {fin && (
        <div className="grade-indicadores">
          <Indicador icone={TrendingUp} rotulo="Faturamento do mês" valor={brl(fin.faturamento)} detalhe={`${fin.quantidade_vendas} vendas · ticket ${brl(fin.ticket_medio)}`} />
          <Indicador icone={Wallet} rotulo="Recebido no mês" valor={brl(fin.total_recebido)} detalhe="dinheiro que entrou" />
          <Indicador icone={Receipt} rotulo="Despesas do mês" valor={brl(fin.despesas)} />
          <Indicador icone={TrendingUp} rotulo="Lucro líquido" valor={brl(fin.lucro_liquido)}
            detalhe={`bruto ${brl(fin.lucro_bruto)}`} cor={fin.lucro_liquido >= 0 ? 'verde' : 'vermelho'} />
        </div>
      )}

      {fin && (
        <Card titulo="Últimos 14 dias" className="mb">
          <div className="grafico">
            <ResponsiveContainer>
              <BarChart data={grafico} barGap={3} barCategoryGap="28%">
                <CartesianGrid vertical={false} stroke="#f0eeeb" />
                <XAxis dataKey="dia" tick={{ fontSize: 11, fill: '#a8a29e' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#a8a29e' }} width={44} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v) => brl(v)} cursor={{ fill: '#f5f4f2' }}
                  contentStyle={{ borderRadius: 10, border: '1px solid #eeece9', fontSize: 12, boxShadow: '0 8px 24px rgba(0,0,0,.06)' }} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: '#78716c' }} />
                <Bar dataKey="vendas" name="Vendas" fill="#f97316" radius={[4, 4, 0, 0]} maxBarSize={14} />
                <Bar dataKey="recebido" name="Recebido" fill="#d6d3d1" radius={[4, 4, 0, 0]} maxBarSize={14} />
                <Bar dataKey="despesas" name="Despesas" fill="#fca5a5" radius={[4, 4, 0, 0]} maxBarSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      <div className="grade grade-3">
        <Card titulo="Quem mais está devendo" acao={<button className="voltar" style={{ margin: 0 }} onClick={() => nav('/fiado')}>Ver fiado →</button>}>
          {d.fiado.maiores_devedores.length === 0 ? <p className="suave">Ninguém devendo. </p> : (
            <ul className="lista-simples">
              {d.fiado.maiores_devedores.map((m) => (
                <li key={m.cliente_id} className="clicavel" onClick={() => nav(`/clientes/${m.cliente_id}`)} style={{ cursor: 'pointer' }}>
                  <div><strong>{m.cliente}</strong><div className="suave">há {diasTexto(m.dias)}</div></div>
                  <strong className="vermelho">{brl(m.total)}</strong>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card titulo="Estoque baixo" acao={<button className="voltar" style={{ margin: 0 }} onClick={() => nav('/lista-compras')}>Repor →</button>}>
          {d.estoque.lista_estoque_baixo.length === 0 ? <p className="suave">Estoque em dia.</p> : (
            <ul className="lista-simples">
              {d.estoque.lista_estoque_baixo.map((p) => (
                <li key={p.id}>
                  <span>{p.nome}</span>
                  <Selo cor={p.quantidade <= 0 ? 'vermelho' : 'amarelo'}>{num(p.quantidade)} / mín. {num(p.estoque_minimo)}</Selo>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card titulo="Validade próxima" acao={<button className="voltar" style={{ margin: 0 }} onClick={() => nav('/estoque?aba=validade')}>Ver todos →</button>}>
          {d.estoque.lista_vencendo.length === 0 ? <p className="suave">Nenhum produto perto de vencer.</p> : (
            <ul className="lista-simples">
              {d.estoque.lista_vencendo.map((l) => (
                <li key={l.lote_id}>
                  <div><span>{l.produto_nome}</span><div className="suave">{num(l.quantidade)} un · {dataBR(l.data_validade)}</div></div>
                  <Selo cor={l.dias_para_vencer < 0 ? 'vermelho' : l.dias_para_vencer <= 7 ? 'amarelo' : 'azul'}>
                    {l.dias_para_vencer < 0 ? `vencido há ${diasTexto(-l.dias_para_vencer)}` : l.dias_para_vencer === 0 ? 'vence hoje' : `em ${diasTexto(l.dias_para_vencer)}`}
                  </Selo>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {d.mais_vendidos_mes?.length > 0 && (
        <Card titulo="Mais vendidos do mês" className="mt">
          <ul className="lista-simples">
            {d.mais_vendidos_mes.map((p, i) => (
              <li key={p.produto_id}>
                <span><strong>{i + 1}º</strong> {p.produto}</span>
                <span className="suave">{num(p.quantidade_vendida)} vendidos · {brl(p.total_vendido)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}
