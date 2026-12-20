import { Download } from 'lucide-react'
import { useState } from 'react'
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { api } from '../api'
import { Abas, Cabecalho, Campo, Card, Carregando, Selo, Vazio, useCarregar } from '../components/ui'
import { brl, dataBR, exportarCSV, FORMAS_PAGAMENTO, hojeISO, inicioDoMes, num } from '../utils'

const CORES = ['#f97316', '#fdba74', '#a8a29e', '#d6d3d1', '#78716c', '#fed7aa', '#57534e']

function Exportar({ nome, linhas, colunas }) {
  return <button className="btn btn-sm" disabled={!linhas?.length} onClick={() => exportarCSV(nome, linhas, colunas)}><Download size={15} /> CSV</button>
}

export default function Relatorios() {
  const [aba, setAba] = useState('vendas')
  const [inicio, setInicio] = useState(inicioDoMes())
  const [fim, setFim] = useState(hojeISO())
  const periodo = { inicio, fim }

  return (
    <>
      <Cabecalho titulo="Relatórios" subtitulo="Indicadores para ajudar nas decisões" />
      <Abas ativa={aba} onTrocar={setAba} abas={[
        { id: 'vendas', rotulo: 'Vendas' }, { id: 'produtos', rotulo: 'Produtos' }, { id: 'estoque', rotulo: 'Estoque e validade' },
        { id: 'fiado', rotulo: 'Fiado e pagamentos' }, { id: 'resultado', rotulo: 'Resultado financeiro' }]} />
      {!['estoque', 'resultado'].includes(aba) && (
        <div className="filtros">
          <Campo rotulo="De"><input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></Campo>
          <Campo rotulo="Até"><input type="date" value={fim} onChange={(e) => setFim(e.target.value)} /></Campo>
        </div>
      )}
      {aba === 'vendas' && <RelVendas {...periodo} />}
      {aba === 'produtos' && <RelProdutos {...periodo} />}
      {aba === 'estoque' && <RelEstoque />}
      {aba === 'fiado' && <RelFiado {...periodo} />}
      {aba === 'resultado' && <RelResultado {...periodo} />}
    </>
  )
}

function RelVendas({ inicio, fim }) {
  const { dados: d, carregando } = useCarregar(() => api.get('/relatorios/vendas', { inicio, fim }), [inicio, fim])
  const cats = useCarregar(() => api.get('/relatorios/categorias', { inicio, fim }), [inicio, fim])
  if (carregando) return <Carregando />
  const porDia = d.por_dia.map((x) => ({ ...x, dia: dataBR(x.data).slice(0, 5) }))
  const formas = d.por_forma_pagamento.map((f) => ({ ...f, nome: FORMAS_PAGAMENTO[f.forma] }))
  return (
    <>
      <div className="grade grade-4 mb">
        <Card><span className="suave">Faturamento</span><div className="destaque-valor">{brl(d.resumo.faturamento)}</div></Card>
        <Card><span className="suave">Nº de vendas</span><div className="destaque-valor">{d.resumo.quantidade_vendas}</div></Card>
        <Card><span className="suave">Ticket médio</span><div className="destaque-valor">{brl(d.resumo.ticket_medio)}</div></Card>
        <Card><span className="suave">Lucro bruto</span><div className="destaque-valor">{brl(d.resumo.lucro_bruto)}</div></Card>
      </div>
      <Card titulo="Vendas por dia" className="mb" acao={<Exportar nome="vendas-por-dia.csv" linhas={d.por_dia} colunas={[
        { titulo: 'Data', valor: (x) => dataBR(x.data) }, { titulo: 'Vendas', campo: 'vendas' }, { titulo: 'Recebido', campo: 'recebido' }, { titulo: 'Despesas', campo: 'despesas' }]} />}>
        <div className="grafico"><ResponsiveContainer>
          <LineChart data={porDia}>
            <CartesianGrid vertical={false} stroke="#f0eeeb" />
            <XAxis dataKey="dia" tick={{ fontSize: 11, fill: '#a8a29e' }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 11, fill: '#a8a29e' }} axisLine={false} tickLine={false} width={60} />
            <Tooltip formatter={(v) => brl(v)} /><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
            <Line type="linear" dataKey="vendas" name="Vendas" stroke="#f97316" strokeWidth={2.5} dot={false} />
            <Line type="linear" dataKey="recebido" name="Recebido" stroke="#a8a29e" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer></div>
      </Card>
      <div className="grade grade-2">
        <Card titulo="Por forma de pagamento">
          {formas.length === 0 ? <Vazio /> : (
            <div className="grafico"><ResponsiveContainer>
              <PieChart><Pie data={formas} dataKey="total" nameKey="nome" innerRadius={70} outerRadius={100} paddingAngle={2} stroke="none">
                {formas.map((_, i) => <Cell key={i} fill={CORES[i % CORES.length]} />)}</Pie>
                <Tooltip formatter={(v) => brl(v)} /><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} /></PieChart>
            </ResponsiveContainer></div>
          )}
        </Card>
        <Card titulo="Por categoria de produto">
          {!cats.dados?.length ? <Vazio /> : (
            <ul className="lista-simples">{cats.dados.map((c) => <li key={c.categoria}><span>{c.categoria}</span><strong>{brl(c.total)}</strong></li>)}</ul>
          )}
        </Card>
      </div>
    </>
  )
}

function TabelaRanking({ titulo, dados, nome }) {
  return (
    <Card titulo={titulo} acao={<Exportar nome={nome} linhas={dados} colunas={[
      { titulo: 'Produto', campo: 'produto' }, { titulo: 'Qtd. vendida', campo: 'quantidade_vendida' }, { titulo: 'Total vendido', campo: 'total_vendido' },
      { titulo: 'Lucro bruto', campo: 'lucro_bruto' }, { titulo: 'Estoque atual', campo: 'estoque_atual' }]} />}>
      {!dados?.length ? <Vazio /> : (
        <div className="tabela-wrap"><table>
          <thead><tr><th>Produto</th><th className="direita">Vendidos</th><th className="direita">Total</th><th className="direita">Lucro</th><th className="direita">Estoque</th></tr></thead>
          <tbody>{dados.map((p) => (
            <tr key={p.produto_id}><td className="forte">{p.produto}</td><td className="direita">{num(p.quantidade_vendida)}</td>
              <td className="direita">{brl(p.total_vendido)}</td><td className="direita verde">{brl(p.lucro_bruto)}</td><td className="direita">{num(p.estoque_atual)}</td></tr>))}
          </tbody>
        </table></div>
      )}
    </Card>
  )
}

function RelProdutos({ inicio, fim }) {
  const mais = useCarregar(() => api.get('/relatorios/mais-vendidos', { inicio, fim, limite: 15 }), [inicio, fim])
  const menos = useCarregar(() => api.get('/relatorios/baixa-movimentacao', { inicio, fim, limite: 15 }), [inicio, fim])
  if (mais.carregando || menos.carregando) return <Carregando />
  return (
    <>
      {mais.dados.length > 0 && (
        <Card titulo="Top 10 em quantidade" className="mb">
          <div className="grafico"><ResponsiveContainer>
            <BarChart data={mais.dados.slice(0, 10)} layout="vertical" margin={{ left: 30 }}>
              <CartesianGrid horizontal={false} stroke="#f0eeeb" />
              <XAxis type="number" tick={{ fontSize: 11, fill: '#a8a29e' }} axisLine={false} tickLine={false} /><YAxis type="category" dataKey="produto" width={140} tick={{ fontSize: 11, fill: '#a8a29e' }} axisLine={false} tickLine={false} />
              <Tooltip /><Bar dataKey="quantidade_vendida" name="Vendidos" fill="#f97316" radius={[0, 4, 4, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer></div>
        </Card>
      )}
      <div className="grade grade-2">
        <TabelaRanking titulo="Mais vendidos" dados={mais.dados} nome="mais-vendidos.csv" />
        <TabelaRanking titulo="Pouca movimentação (inclui os que não venderam)" dados={menos.dados} nome="baixa-movimentacao.csv" />
      </div>
    </>
  )
}

function RelEstoque() {
  const est = useCarregar(() => api.get('/relatorios/estoque'))
  const venc = useCarregar(() => api.get('/relatorios/vencimento', { dias: 30 }))
  if (est.carregando || venc.carregando) return <Carregando />
  const e = est.dados
  return (
    <>
      <div className="grade grade-4 mb">
        <Card><span className="suave">Produtos ativos</span><div className="destaque-valor">{e.total_produtos}</div></Card>
        <Card><span className="suave">Com estoque baixo</span><div className="destaque-valor">{e.produtos_estoque_baixo}</div></Card>
        <Card><span className="suave">Valor em estoque (custo)</span><div className="destaque-valor">{brl(e.valor_total_custo)}</div></Card>
        <Card><span className="suave">Valor em estoque (venda)</span><div className="destaque-valor">{brl(e.valor_total_venda)}</div></Card>
      </div>
      <div className="grade grade-2">
        <Card titulo="Posição do estoque" acao={<Exportar nome="estoque.csv" linhas={e.itens} colunas={[
          { titulo: 'Produto', campo: 'produto' }, { titulo: 'Categoria', campo: 'categoria' }, { titulo: 'Quantidade', campo: 'quantidade' },
          { titulo: 'Mínimo', campo: 'estoque_minimo' }, { titulo: 'Valor custo', campo: 'valor_custo' }, { titulo: 'Valor venda', campo: 'valor_venda' }]} />}>
          <div className="tabela-wrap"><table>
            <thead><tr><th>Produto</th><th className="direita">Qtd.</th><th className="direita">Valor (custo)</th></tr></thead>
            <tbody>{e.itens.map((p) => (
              <tr key={p.produto_id}><td>{p.produto} {p.estoque_baixo && <Selo cor="amarelo">baixo</Selo>}</td>
                <td className="direita">{num(p.quantidade)}</td><td className="direita">{brl(p.valor_custo)}</td></tr>))}
            </tbody>
          </table></div>
        </Card>
        <Card titulo="Vencendo em até 30 dias" acao={<Exportar nome="vencimento.csv" linhas={venc.dados} colunas={[
          { titulo: 'Produto', campo: 'produto_nome' }, { titulo: 'Lote', campo: 'codigo_lote' }, { titulo: 'Quantidade', campo: 'quantidade' },
          { titulo: 'Validade', valor: (l) => dataBR(l.data_validade) }, { titulo: 'Dias para vencer', campo: 'dias_para_vencer' }]} />}>
          {!venc.dados.length ? <Vazio texto="Nada vencendo." /> : (
            <ul className="lista-simples">{venc.dados.map((l) => (
              <li key={l.lote_id}><span>{l.produto_nome} <span className="suave">({num(l.quantidade)})</span></span>
                <Selo cor={l.dias_para_vencer < 0 ? 'vermelho' : l.dias_para_vencer <= 7 ? 'amarelo' : 'azul'}>{dataBR(l.data_validade)}</Selo></li>))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}

function RelFiado({ inicio, fim }) {
  const div = useCarregar(() => api.get('/relatorios/dividas'))
  const pag = useCarregar(() => api.get('/relatorios/pagamentos', { inicio, fim }), [inicio, fim])
  if (div.carregando || pag.carregando) return <Carregando />
  return (
    <div className="grade grade-2">
      <Card titulo={`Dívidas pendentes · ${brl(div.dados.total_a_receber)}`} acao={<Exportar nome="dividas.csv" linhas={div.dados.clientes} colunas={[
        { titulo: 'Cliente', campo: 'cliente' }, { titulo: 'Telefone', campo: 'telefone' }, { titulo: 'Total devido', campo: 'total_devido' },
        { titulo: 'Dívidas', campo: 'dividas' }, { titulo: 'Dias da mais antiga', campo: 'dias_divida_mais_antiga' }, { titulo: 'Maior atraso (dias)', campo: 'dias_maior_atraso' }]} />}>
        {!div.dados.clientes.length ? <Vazio texto="Ninguém devendo." /> : (
          <div className="tabela-wrap"><table>
            <thead><tr><th>Cliente</th><th className="direita">Deve</th><th className="direita">Mais antiga</th><th className="direita">Atraso</th></tr></thead>
            <tbody>{div.dados.clientes.map((c) => (
              <tr key={c.cliente_id}><td className="forte">{c.cliente}</td><td className="direita vermelho forte">{brl(c.total_devido)}</td>
                <td className="direita">{c.dias_divida_mais_antiga} dias</td>
                <td className="direita">{c.dias_maior_atraso > 0 ? <Selo cor="vermelho">{c.dias_maior_atraso} dias</Selo> : '—'}</td></tr>))}
            </tbody>
          </table></div>
        )}
      </Card>
      <Card titulo={`Pagamentos recebidos · ${brl(pag.dados.total)}`} acao={<Exportar nome="pagamentos.csv" linhas={pag.dados.itens} colunas={[
        { titulo: 'Data', valor: (p) => dataBR(p.data) }, { titulo: 'Cliente', campo: 'cliente' }, { titulo: 'Valor', campo: 'valor' }, { titulo: 'Forma', campo: 'forma_pagamento' }]} />}>
        {!pag.dados.itens.length ? <Vazio texto="Nenhum pagamento no período." /> : (
          <div className="tabela-wrap"><table>
            <thead><tr><th>Data</th><th>Cliente</th><th>Forma</th><th className="direita">Valor</th></tr></thead>
            <tbody>{pag.dados.itens.map((p) => (
              <tr key={p.id}><td>{dataBR(p.data)}</td><td>{p.cliente}</td><td className="suave">{FORMAS_PAGAMENTO[p.forma_pagamento]}</td>
                <td className="direita verde forte">{brl(p.valor)}</td></tr>))}
            </tbody>
          </table></div>
        )}
      </Card>
    </div>
  )
}

function RelResultado({ inicio, fim }) {
  const meses = useCarregar(() => api.get('/relatorios/resultado', { meses: 6 }))
  const rd = useCarregar(() => api.get('/relatorios/receitas-despesas', { inicio, fim }), [inicio, fim])
  if (meses.carregando || rd.carregando) return <Carregando />
  return (
    <>
      <Card titulo="Últimos 6 meses" className="mb" acao={<Exportar nome="resultado-mensal.csv" linhas={meses.dados} colunas={[
        { titulo: 'Mês', campo: 'mes' }, { titulo: 'Faturamento', campo: 'faturamento' }, { titulo: 'CMV', campo: 'cmv' }, { titulo: 'Lucro bruto', campo: 'lucro_bruto' },
        { titulo: 'Despesas', campo: 'despesas' }, { titulo: 'Lucro líquido', campo: 'lucro_liquido' }, { titulo: 'Recebido', campo: 'recebido' }]} />}>
        <div className="grafico"><ResponsiveContainer>
          <BarChart data={meses.dados}>
            <CartesianGrid vertical={false} stroke="#f0eeeb" />
            <XAxis dataKey="mes" tick={{ fontSize: 11, fill: '#a8a29e' }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 11, fill: '#a8a29e' }} axisLine={false} tickLine={false} width={60} />
            <Tooltip formatter={(v) => brl(v)} /><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="faturamento" name="Faturamento" fill="#f97316" radius={[4, 4, 0, 0]} maxBarSize={22} />
            <Bar dataKey="despesas" name="Despesas" fill="#fca5a5" radius={[4, 4, 0, 0]} maxBarSize={22} />
            <Bar dataKey="lucro_liquido" name="Lucro líquido" fill="#a8a29e" radius={[4, 4, 0, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer></div>
        <div className="tabela-wrap"><table>
          <thead><tr><th>Mês</th><th className="direita">Faturamento</th><th className="direita">CMV</th><th className="direita">Lucro bruto</th><th className="direita">Despesas</th><th className="direita">Lucro líquido</th></tr></thead>
          <tbody>{meses.dados.map((m) => (
            <tr key={m.mes}><td>{m.mes}</td><td className="direita">{brl(m.faturamento)}</td><td className="direita">{brl(m.cmv)}</td>
              <td className="direita">{brl(m.lucro_bruto)}</td><td className="direita">{brl(m.despesas)}</td>
              <td className={`direita forte ${m.lucro_liquido >= 0 ? 'verde' : 'vermelho'}`}>{brl(m.lucro_liquido)}</td></tr>))}
          </tbody>
        </table></div>
      </Card>
      <div className="grade grade-2">
        <Card titulo="Receitas (dinheiro que entrou)">
          <ul className="lista-simples">{rd.dados.receitas.map((r) => <li key={r.categoria}><span>{r.categoria}</span><strong className="verde">{brl(r.total)}</strong></li>)}</ul>
        </Card>
        <Card titulo="Despesas por categoria">
          {!rd.dados.despesas.length ? <Vazio texto="Sem despesas no período." /> : (
            <ul className="lista-simples">{rd.dados.despesas.map((r) => <li key={r.categoria}><span>{r.categoria}</span><strong className="vermelho">{brl(r.total)}</strong></li>)}</ul>
          )}
        </Card>
      </div>
    </>
  )
}
