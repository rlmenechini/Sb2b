-- =========================================================================
-- DIAGNÓSTICO: por que o Passo 1 da limpeza de kits veio vazio?
-- Rode cada bloco separadamente e me envie o resultado.
-- =========================================================================

-- A) Os produtos Lançamento / Kit estão realmente marcados no cadastro?
SELECT id, name, is_adhesion_kit, is_marketing_kit
FROM public.products
WHERE is_adhesion_kit = true
   OR is_marketing_kit = true
   OR lower(name) LIKE '%lançamento%' OR lower(name) LIKE '%lancamento%'
   OR lower(name) LIKE '%kit%'
ORDER BY name;


-- B) Pedidos que contêm esses produtos (com ou sem comissão) e quantas
--    comissões cada um tem hoje
SELECT
    o.id, o.status, o.created_at, o.affiliate_id, o.commission_calculated,
    COUNT(DISTINCT oi.id)  AS itens,
    STRING_AGG(DISTINCT COALESCE(p.name, oi.product_id), ' | ') AS produtos,
    (SELECT COUNT(*) FROM public.commissions c WHERE c.order_id = o.id) AS qtd_comissoes,
    (SELECT COALESCE(SUM(c.amount),0) FROM public.commissions c WHERE c.order_id = o.id) AS valor_comissoes
FROM public.orders o
JOIN public.order_items oi ON oi.order_id = o.id
LEFT JOIN public.products p ON p.id = oi.product_id
WHERE p.is_adhesion_kit = true
   OR p.is_marketing_kit = true
   OR lower(p.name) LIKE '%lançamento%' OR lower(p.name) LIKE '%lancamento%'
   OR oi.product_id = 'p_kit_adesao'
GROUP BY o.id, o.status, o.created_at, o.affiliate_id, o.commission_calculated
ORDER BY o.created_at DESC
LIMIT 50;


-- C) Comissões recentes cujo pedido NÃO tem linhas em order_items
--    (esses pedidos ficam invisíveis para o Passo 1)
SELECT c.order_id, c.user_id, c.type, c.status, c.amount, o.created_at
FROM public.commissions c
JOIN public.orders o ON o.id = c.order_id
WHERE NOT EXISTS (SELECT 1 FROM public.order_items oi WHERE oi.order_id = c.order_id)
ORDER BY o.created_at DESC
LIMIT 50;


-- D) Pedidos mais recentes com comissão (para localizar visualmente os de kit)
SELECT o.id, o.created_at, o.total, o.status,
       STRING_AGG(DISTINCT COALESCE(p.name, oi.product_id), ' | ') AS produtos,
       SUM(c.amount) AS comissao
FROM public.commissions c
JOIN public.orders o ON o.id = c.order_id
LEFT JOIN public.order_items oi ON oi.order_id = o.id
LEFT JOIN public.products p ON p.id = oi.product_id
GROUP BY o.id, o.created_at, o.total, o.status
ORDER BY o.created_at DESC
LIMIT 30;
