-- =====================================================================
--  MERCEARIA+ — Dados de exemplo (opcional, para testes e apresentação)
--  Logins criados:
--    admin@mercearia.com     / admin123     (perfil admin)
--    operador@mercearia.com  / operador123  (perfil operador)
--  As datas são relativas a hoje, então o painel sempre parece "atual".
-- =====================================================================

INSERT INTO estabelecimentos (id, nome, telefone, endereco)
VALUES (1, 'Mercearia da Família', '(84) 99999-0000', 'Rua Principal, 100 - Centro');

INSERT INTO usuarios (estabelecimento_id, nome, email, senha_hash, perfil) VALUES
(1, 'Administradora', 'admin@mercearia.com',
    '$2b$12$UpgsvXwGkA.q9iWQ/rdQ6eJttJ/iU/rud.mxgEuPQH7Dmwe97Gs9G', 'admin'),
(1, 'Operador de Caixa', 'operador@mercearia.com',
    '$2b$12$Dk7ZpHGtA3tjh2.y7dJX3OvO7SVjF0WveOyIGbzQJZMRdugJ3eOjO', 'operador');

INSERT INTO categorias (estabelecimento_id, nome) VALUES
(1, 'Mercearia'), (1, 'Bebidas'), (1, 'Laticínios'), (1, 'Limpeza'), (1, 'Higiene'), (1, 'Padaria');

INSERT INTO fornecedores (estabelecimento_id, nome, telefone) VALUES
(1, 'Distribuidora Pau dos Ferros', '(84) 3351-0000'),
(1, 'Atacadão Regional', '(84) 3351-1111');

INSERT INTO produtos (estabelecimento_id, categoria_id, fornecedor_id, codigo, nome, unidade,
                      preco_compra, preco_venda, quantidade, estoque_minimo) VALUES
(1, 1, 1, '7890001', 'Arroz 1kg',            'un',  4.80,  6.50, 38, 10),
(1, 1, 1, '7890002', 'Feijão carioca 1kg',   'un',  6.20,  8.49,  6, 10),
(1, 1, 2, '7890003', 'Açúcar 1kg',           'un',  3.90,  5.29, 25,  8),
(1, 1, 2, '7890004', 'Café 250g',            'un',  9.50, 13.90,  4,  6),
(1, 1, 1, '7890005', 'Óleo de soja 900ml',   'un',  5.70,  7.99, 15,  6),
(1, 2, 2, '7890006', 'Refrigerante 2L',      'un',  6.00,  9.50, 20,  8),
(1, 3, 1, '7890007', 'Leite integral 1L',    'un',  4.10,  5.89, 12, 12),
(1, 3, 1, '7890008', 'Manteiga 200g',        'un',  7.80, 10.90,  9,  4),
(1, 4, 2, '7890009', 'Sabão em pó 1kg',      'un',  9.00, 13.50,  3,  5),
(1, 5, 2, '7890010', 'Papel higiênico 4un',  'un',  5.20,  7.90, 18,  6),
(1, 6, 1, '7890011', 'Pão de forma',         'un',  5.50,  8.20,  7,  5),
(1, 1, 1, '7890012', 'Macarrão 500g',        'un',  2.90,  4.49, 30, 10);

-- Lotes com validade (alguns próximos de vencer)
INSERT INTO lotes (produto_id, codigo_lote, quantidade, data_validade, data_entrada) VALUES
(7,  'L-LEITE-01', 12, CURRENT_DATE + 5,  CURRENT_DATE - 10),
(8,  'L-MANT-01',   9, CURRENT_DATE + 20, CURRENT_DATE - 15),
(11, 'L-PAO-01',    7, CURRENT_DATE + 2,  CURRENT_DATE - 3),
(1,  'L-ARROZ-01', 38, CURRENT_DATE + 240, CURRENT_DATE - 20),
(2,  'L-FEIJ-01',   6, CURRENT_DATE + 150, CURRENT_DATE - 20);

INSERT INTO movimentacoes_estoque (estabelecimento_id, produto_id, usuario_id, tipo, quantidade,
                                   quantidade_anterior, quantidade_posterior, motivo, criado_em)
SELECT 1, id, 1, 'entrada', quantidade, 0, quantidade, 'Estoque inicial', NOW() - INTERVAL '30 days'
FROM produtos;

-- Clientes
INSERT INTO clientes (estabelecimento_id, nome, telefone, endereco) VALUES
(1, 'Dona Maria José',   '(84) 98888-1111', 'Rua das Flores, 12'),
(1, 'Seu Francisco',     '(84) 98888-2222', 'Av. Central, 340'),
(1, 'Ana Paula',         '(84) 98888-3333', NULL),
(1, 'José Ribamar',      '(84) 98888-4444', 'Sítio Lagoa'),
(1, 'Francisca Lima',    '(84) 98888-5555', NULL);

-- Vendas dos últimos dias (os totais são calculados a partir dos itens logo abaixo)
INSERT INTO vendas (id, estabelecimento_id, cliente_id, usuario_id, data_venda, forma_pagamento) VALUES
(1, 1, NULL, 2, NOW() - INTERVAL '6 days', 'dinheiro'),
(2, 1, 1,    2, NOW() - INTERVAL '5 days', 'fiado'),
(3, 1, NULL, 2, NOW() - INTERVAL '4 days', 'pix'),
(4, 1, 2,    1, NOW() - INTERVAL '3 days', 'fiado'),
(5, 1, NULL, 2, NOW() - INTERVAL '2 days', 'cartao_debito'),
(6, 1, NULL, 2, NOW() - INTERVAL '1 day',  'dinheiro'),
(7, 1, 3,    2, NOW(),                     'fiado');
SELECT setval('vendas_id_seq', 7);

INSERT INTO itens_venda (venda_id, produto_id, quantidade, preco_unitario, custo_unitario, subtotal) VALUES
(1, 1, 2, 6.50, 4.80, 13.00), (1, 12, 2, 4.49, 2.90, 8.98), (1, 3, 1, 5.29, 3.90, 5.29),
(2, 4, 2, 13.90, 9.50, 27.80), (2, 2, 1, 8.49, 6.20, 8.49), (2, 6, 1, 9.50, 6.00, 9.50),
(3, 5, 2, 7.99, 5.70, 15.98), (3, 7, 3, 5.89, 4.10, 17.67),
(4, 9, 2, 13.50, 9.00, 27.00), (4, 10, 2, 7.90, 5.20, 15.80), (4, 6, 2, 9.50, 6.00, 19.00),
(5, 6, 2, 9.50, 6.00, 19.00),
(6, 8, 2, 10.90, 7.80, 21.80), (6, 11, 1, 8.20, 5.50, 8.20), (6, 12, 2, 4.49, 2.90, 8.98),
(7, 1, 2, 6.50, 4.80, 13.00), (7, 7, 1, 5.89, 4.10, 5.89);

UPDATE vendas v SET valor_bruto = t.total, valor_total = t.total
FROM (SELECT venda_id, SUM(subtotal) AS total FROM itens_venda GROUP BY venda_id) t
WHERE t.venda_id = v.id;

INSERT INTO movimentacoes_estoque (estabelecimento_id, produto_id, venda_id, usuario_id, tipo, quantidade,
                                   quantidade_anterior, quantidade_posterior, motivo, criado_em)
SELECT 1, i.produto_id, v.id, v.usuario_id, 'saida', i.quantidade, 0, 0, 'Venda #' || v.id, v.data_venda
FROM itens_venda i JOIN vendas v ON v.id = i.venda_id;

-- Fiado (ligado às vendas fiadas + uma dívida antiga lançada direto)
INSERT INTO contas_receber (id, estabelecimento_id, cliente_id, venda_id, usuario_id, descricao,
                            valor_original, valor_pago, data_compra, data_vencimento, status) VALUES
(1, 1, 1, 2, 2, 'Venda #2',  45.79, 20.00, CURRENT_DATE - 5,  CURRENT_DATE + 25, 'parcial'),
(2, 1, 2, 4, 1, 'Venda #4',  61.80,  0.00, CURRENT_DATE - 3,  NULL,              'aberta'),
(3, 1, 3, 7, 2, 'Venda #7',  18.89,  0.00, CURRENT_DATE,      CURRENT_DATE + 30, 'aberta'),
(4, 1, 4, NULL, 1, 'Compras do mês passado (caderno)', 135.50, 50.00, CURRENT_DATE - 48, CURRENT_DATE - 18, 'parcial'),
(5, 1, 5, NULL, 1, 'Feira da semana', 58.90, 58.90, CURRENT_DATE - 20, CURRENT_DATE - 5, 'quitada');
SELECT setval('contas_receber_id_seq', 5);

INSERT INTO pagamentos (conta_id, usuario_id, valor, data_pagamento, forma_pagamento, observacao) VALUES
(1, 2, 20.00, CURRENT_DATE - 2,  'dinheiro', 'Pagou uma parte'),
(4, 1, 50.00, CURRENT_DATE - 25, 'pix',      NULL),
(5, 1, 58.90, CURRENT_DATE - 6,  'dinheiro', 'Quitou');

-- Despesas e receitas avulsas
INSERT INTO despesas (estabelecimento_id, usuario_id, categoria, descricao, valor, data_despesa) VALUES
(1, 1, 'Energia',     'Conta de energia',          180.00, CURRENT_DATE - 10),
(1, 1, 'Água',        'Conta de água',              45.00, CURRENT_DATE - 9),
(1, 1, 'Fornecedores','Compra de mercadorias',     320.00, CURRENT_DATE - 20),
(1, 1, 'Outros',      'Sacolas plásticas',          25.00, CURRENT_DATE - 4);

INSERT INTO receitas (estabelecimento_id, usuario_id, categoria, descricao, valor, data_receita) VALUES
(1, 1, 'Serviços', 'Recargas de celular (comissão)', 18.50, CURRENT_DATE - 3);

-- Lista de compras
INSERT INTO listas_compras (id, estabelecimento_id, nome) VALUES (1, 1, 'Compras da semana');
SELECT setval('listas_compras_id_seq', 1);
INSERT INTO itens_lista_compras (lista_id, produto_id, descricao, quantidade, prioridade, sugerido_automaticamente) VALUES
(1, 2, 'Feijão carioca 1kg', 14, 'alta', TRUE),
(1, 4, 'Café 250g',          8,  'alta', TRUE),
(1, NULL, 'Sacolas plásticas', 2, 'media', FALSE);

-- Ajusta as sequências usadas com id explícito
SELECT setval('estabelecimentos_id_seq', (SELECT MAX(id) FROM estabelecimentos));
