-- =====================================================================
--  MERCEARIA+ — Views para consulta rápida no DBeaver
--  Execute depois do 01_schema.sql
-- =====================================================================

-- Dívidas em aberto com saldo, dias decorridos e dias de atraso
CREATE OR REPLACE VIEW vw_dividas_abertas AS
SELECT
    cr.id,
    cr.estabelecimento_id,
    c.nome                                   AS cliente,
    c.telefone,
    cr.descricao,
    cr.valor_original,
    cr.valor_pago,
    (cr.valor_original - cr.valor_pago)      AS saldo,
    cr.data_compra,
    cr.data_vencimento,
    (CURRENT_DATE - cr.data_compra)          AS dias_decorridos,
    CASE
        WHEN cr.data_vencimento IS NOT NULL AND CURRENT_DATE > cr.data_vencimento
        THEN CURRENT_DATE - cr.data_vencimento
        ELSE 0
    END                                      AS dias_atraso,
    cr.status
FROM contas_receber cr
JOIN clientes c ON c.id = cr.cliente_id
WHERE cr.status IN ('aberta', 'parcial');

-- Quanto cada cliente deve no total
CREATE OR REPLACE VIEW vw_saldo_clientes AS
SELECT
    c.id,
    c.estabelecimento_id,
    c.nome,
    c.telefone,
    COUNT(cr.id)                                         AS dividas_abertas,
    COALESCE(SUM(cr.valor_original - cr.valor_pago), 0)  AS total_devido,
    MIN(cr.data_compra)                                  AS divida_mais_antiga
FROM clientes c
LEFT JOIN contas_receber cr
       ON cr.cliente_id = c.id AND cr.status IN ('aberta', 'parcial')
GROUP BY c.id;

-- Produtos com estoque no mínimo ou abaixo
CREATE OR REPLACE VIEW vw_estoque_baixo AS
SELECT
    p.id, p.estabelecimento_id, p.codigo, p.nome, p.unidade,
    p.quantidade, p.estoque_minimo,
    (p.estoque_minimo - p.quantidade) AS falta
FROM produtos p
WHERE p.ativo AND p.quantidade <= p.estoque_minimo;

-- Lotes que vencem nos próximos 30 dias (ou já vencidos) e ainda têm quantidade
CREATE OR REPLACE VIEW vw_lotes_vencendo AS
SELECT
    l.id AS lote_id, p.estabelecimento_id, p.id AS produto_id, p.nome AS produto,
    l.codigo_lote, l.quantidade, l.data_validade,
    (l.data_validade - CURRENT_DATE) AS dias_para_vencer
FROM lotes l
JOIN produtos p ON p.id = l.produto_id
WHERE l.quantidade > 0
  AND l.data_validade IS NOT NULL
  AND l.data_validade <= CURRENT_DATE + 30
ORDER BY l.data_validade;

-- Resumo financeiro mensal
CREATE OR REPLACE VIEW vw_resumo_mensal AS
WITH v AS (
    SELECT estabelecimento_id, DATE_TRUNC('month', data_venda)::date AS mes,
           SUM(valor_total) AS faturamento
    FROM vendas WHERE status = 'concluida' GROUP BY 1, 2
), cmv AS (
    SELECT v.estabelecimento_id, DATE_TRUNC('month', v.data_venda)::date AS mes,
           SUM(i.custo_unitario * i.quantidade) AS cmv
    FROM vendas v JOIN itens_venda i ON i.venda_id = v.id
    WHERE v.status = 'concluida' GROUP BY 1, 2
), d AS (
    SELECT estabelecimento_id, DATE_TRUNC('month', data_despesa)::date AS mes,
           SUM(valor) AS despesas
    FROM despesas GROUP BY 1, 2
)
SELECT
    COALESCE(v.estabelecimento_id, d.estabelecimento_id) AS estabelecimento_id,
    COALESCE(v.mes, d.mes)                               AS mes,
    COALESCE(v.faturamento, 0)                           AS faturamento,
    COALESCE(cmv.cmv, 0)                                 AS cmv,
    COALESCE(v.faturamento, 0) - COALESCE(cmv.cmv, 0)    AS lucro_bruto,
    COALESCE(d.despesas, 0)                              AS despesas,
    COALESCE(v.faturamento, 0) - COALESCE(cmv.cmv, 0) - COALESCE(d.despesas, 0) AS lucro_liquido
FROM v
LEFT JOIN cmv ON cmv.estabelecimento_id = v.estabelecimento_id AND cmv.mes = v.mes
FULL JOIN d   ON d.estabelecimento_id = v.estabelecimento_id AND d.mes = v.mes
ORDER BY mes DESC;
