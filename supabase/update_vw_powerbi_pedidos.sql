-- =========================================================================
-- UPDATE: vw_powerbi_pedidos
-- Adiciona hierarquia completa (1ª a 4ª geração) e comissões por nível
-- Mantém todos os campos existentes para compatibilidade com relatórios
-- =========================================================================

DROP VIEW IF EXISTS public.vw_powerbi_pedidos;

CREATE OR REPLACE VIEW public.vw_powerbi_pedidos
WITH (security_invoker = on) AS
WITH order_metrics AS (
  SELECT
    order_items.order_id,
    SUM(order_items.price * order_items.quantity::numeric) AS items_sum
  FROM order_items
  GROUP BY order_items.order_id
)
SELECT
  -- -----------------------------------------------------------------------
  -- IDENTIFICAÇÃO DO PEDIDO
  -- -----------------------------------------------------------------------
  o.id AS pedido_id,
  TO_CHAR(
    (o.created_at AT TIME ZONE 'America/Sao_Paulo'),
    'DD/MM/YYYY HH24:MI'
  ) AS data_compra,
  DATE((o.created_at AT TIME ZONE 'America/Sao_Paulo')) AS data_compra_date,
  EXTRACT(YEAR FROM (o.created_at AT TIME ZONE 'America/Sao_Paulo'))::integer AS ano,
  EXTRACT(MONTH FROM (o.created_at AT TIME ZONE 'America/Sao_Paulo'))::integer AS mes,

  -- -----------------------------------------------------------------------
  -- DADOS DO CLIENTE
  -- -----------------------------------------------------------------------
  COALESCE(cu.name, o.customer_name) AS cliente_nome,
  o.customer_email AS cliente_email,
  cu.phone AS cliente_telefone,
  COALESCE(cu.address->>'city', '') ||
    CASE WHEN (cu.address->>'state') IS NOT NULL
      THEN ' - ' || (cu.address->>'state') ELSE '' END AS cliente_cidade_estado,

  -- -----------------------------------------------------------------------
  -- DADOS DO PRODUTO / ITEM
  -- -----------------------------------------------------------------------
  cat.name AS produto_categoria,
  p.name AS produto_nome,
  COALESCE(
    p.variation_skus->>(oi.selected_size),
    p.variation_skus->>(oi.selected_variation),
    p.sku
  ) AS produto_sku,
  NULLIF(oi.selected_size, '') AS variacao_tamanho,
  NULLIF(oi.selected_variation, '') AS variacao_cor_aroma,
  oi.quantity AS quantidade,
  ROUND(calc_table.preco_tabela_unitario, 2) AS preco_tabela_unitario,
  ROUND(
    oi.price * CASE
      WHEN om.items_sum > 0 THEN (o.total - COALESCE(o.shipping_cost, 0)) / om.items_sum
      ELSE 1
    END, 2
  ) AS preco_pago_unitario,
  ROUND(
    oi.price * oi.quantity::numeric * CASE
      WHEN om.items_sum > 0 THEN (o.total - COALESCE(o.shipping_cost, 0)) / om.items_sum
      ELSE 1
    END, 2
  ) AS valor_total_item,
  ROUND(
    (
      calc_table.preco_tabela_unitario -
      oi.price * CASE
        WHEN om.items_sum > 0 THEN (o.total - COALESCE(o.shipping_cost, 0)) / om.items_sum
        ELSE 1
      END
    ) * oi.quantity::numeric, 2
  ) AS desconto_item,
  CASE
    WHEN calc_table.preco_tabela_unitario > 0 THEN ROUND(
      (
        calc_table.preco_tabela_unitario -
        oi.price * CASE
          WHEN om.items_sum > 0 THEN (o.total - COALESCE(o.shipping_cost, 0)) / om.items_sum
          ELSE 1
        END
      ) / calc_table.preco_tabela_unitario * 100, 1
    )
    ELSE 0
  END AS desconto_percentual,

  -- -----------------------------------------------------------------------
  -- TOTAIS DO PEDIDO
  -- -----------------------------------------------------------------------
  ROUND(o.total, 2) AS total_pedido,
  ROUND(COALESCE(o.shipping_cost, 0), 2) AS valor_frete,
  o.coupon_code AS cupom_utilizado,
  o.status AS status_pedido,
  o.payment_method AS forma_pagamento,
  COALESCE(o.installments, 1) AS parcelas,
  o.tracking_code AS codigo_rastreio,
  o.carrier AS transportadora,
  o.estimated_delivery AS previsao_entrega,

  -- -----------------------------------------------------------------------
  -- AFILIADO / VENDEDOR (GERAÇÃO 0 — comissão DIRETA 15%)
  -- -----------------------------------------------------------------------
  ua.name AS afiliado_nome,
  ua.email AS afiliado_email,
  ua.affiliate_code AS afiliado_codigo,
  ua.role AS afiliado_cargo,
  o.commission_calculated AS comissao_calculada,
  ROUND(COALESCE(comm_af.amount, 0), 2) AS comissao_afiliado,

  -- -----------------------------------------------------------------------
  -- 1ª GERAÇÃO — gestor direto do afiliado (comissão INDIRETA 5%)
  -- -----------------------------------------------------------------------
  ug1.name AS g1_nome,
  ug1.email AS g1_email,
  ug1.role AS g1_cargo,
  ROUND(COALESCE(comm_g1.amount, 0), 2) AS g1_comissao,

  -- -----------------------------------------------------------------------
  -- 2ª GERAÇÃO — gestor do gestor (comissão INDIRETA 2,5%)
  -- -----------------------------------------------------------------------
  ug2.name AS g2_nome,
  ug2.email AS g2_email,
  ug2.role AS g2_cargo,
  ROUND(COALESCE(comm_g2.amount, 0), 2) AS g2_comissao,

  -- -----------------------------------------------------------------------
  -- 3ª GERAÇÃO — (comissão INDIRETA 2%)
  -- -----------------------------------------------------------------------
  ug3.name AS g3_nome,
  ug3.email AS g3_email,
  ug3.role AS g3_cargo,
  ROUND(COALESCE(comm_g3.amount, 0), 2) AS g3_comissao,

  -- -----------------------------------------------------------------------
  -- 4ª GERAÇÃO — (comissão INDIRETA 1%)
  -- -----------------------------------------------------------------------
  ug4.name AS g4_nome,
  ug4.email AS g4_email,
  ug4.role AS g4_cargo,
  ROUND(COALESCE(comm_g4.amount, 0), 2) AS g4_comissao,

  -- -----------------------------------------------------------------------
  -- CAMPOS LEGADOS (mantidos para compatibilidade com relatórios existentes)
  -- gestor_nome/email usa o.manager_id (pode diferir de ua.manager_id em casos raros)
  -- -----------------------------------------------------------------------
  um.name AS gestor_nome,
  um.email AS gestor_email,
  ROUND(COALESCE(comm_mg.amount, 0), 2) AS comissao_gestor

FROM orders o
JOIN order_items oi ON oi.order_id = o.id
LEFT JOIN order_metrics om ON om.order_id = o.id
LEFT JOIN products p ON p.id = oi.product_id
LEFT JOIN categories cat ON cat.id = p.category_id
LEFT JOIN users cu ON cu.id = o.customer_id

-- Afiliado (vendedor direto — geração 0)
LEFT JOIN users ua ON ua.id = o.affiliate_id

-- Gestor legado via o.manager_id (compatibilidade)
LEFT JOIN users um ON um.id = o.manager_id

-- Cadeia de hierarquia pelo manager_id do afiliado (1ª a 4ª geração)
LEFT JOIN users ug1 ON ug1.id = ua.manager_id
LEFT JOIN users ug2 ON ug2.id = ug1.manager_id
LEFT JOIN users ug3 ON ug3.id = ug2.manager_id
LEFT JOIN users ug4 ON ug4.id = ug3.manager_id

-- Comissão DIRETA do afiliado (vendedor)
LEFT JOIN commissions comm_af
  ON comm_af.order_id = o.id
  AND comm_af.user_id = o.affiliate_id
  AND comm_af.type = 'DIRECT'::commission_type

-- Comissão INDIRETA — 1ª geração
LEFT JOIN commissions comm_g1
  ON comm_g1.order_id = o.id
  AND comm_g1.user_id = ug1.id
  AND comm_g1.type = 'INDIRECT'::commission_type

-- Comissão INDIRETA — 2ª geração
LEFT JOIN commissions comm_g2
  ON comm_g2.order_id = o.id
  AND comm_g2.user_id = ug2.id
  AND comm_g2.type = 'INDIRECT'::commission_type

-- Comissão INDIRETA — 3ª geração
LEFT JOIN commissions comm_g3
  ON comm_g3.order_id = o.id
  AND comm_g3.user_id = ug3.id
  AND comm_g3.type = 'INDIRECT'::commission_type

-- Comissão INDIRETA — 4ª geração
LEFT JOIN commissions comm_g4
  ON comm_g4.order_id = o.id
  AND comm_g4.user_id = ug4.id
  AND comm_g4.type = 'INDIRECT'::commission_type

-- Comissão INDIRETA legada via o.manager_id (compatibilidade)
LEFT JOIN commissions comm_mg
  ON comm_mg.order_id = o.id
  AND comm_mg.user_id = o.manager_id
  AND comm_mg.type = 'INDIRECT'::commission_type

CROSS JOIN LATERAL (
  SELECT
    CASE
      WHEN oi.price > p.price THEN COALESCE(
        (
          SELECT val.value::text::numeric
          FROM jsonb_array_elements(p.size_prices) val(value)
          WHERE val.value::text::numeric >= oi.price
          ORDER BY val.value::text::numeric
          LIMIT 1
        ),
        oi.price
      )
      ELSE p.price
    END AS preco_tabela_unitario
) calc_table

WHERE o.status <> 'CANCELLED'::order_status
ORDER BY o.created_at DESC;
