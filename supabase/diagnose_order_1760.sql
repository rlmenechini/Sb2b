-- =========================================================================
-- ONBIO: DIAGNÓSTICO E CORREÇÃO DO PEDIDO YNQ_1760 E PLATFORM_COMMISSION
-- =========================================================================

-- 1. DIAGNÓSTICO: Como está o pedido YNQ_1760 agora no banco?
SELECT 
    id, 
    status, 
    total, 
    shipping_cost, 
    platform_commission,
    commission_calculated,
    affiliate_id,
    created_at
FROM public.orders
WHERE id LIKE '%1760%';

-- 2. Itens do pedido YNQ_1760
SELECT 
    oi.product_id, 
    p.name, 
    oi.price, 
    oi.quantity,
    (oi.price * oi.quantity) AS valor_total,
    public.fn_is_kit_item(oi.product_id, p.name, oi.selected_variation, p.is_adhesion_kit, p.is_marketing_kit) AS eh_kit
FROM public.order_items oi
LEFT JOIN public.products p ON p.id = oi.product_id
WHERE oi.order_id LIKE '%1760%';

-- 3. Quais triggers estão ativos atualmente na tabela orders?
SELECT 
    tgname, 
    CASE tgtype::integer & 2 WHEN 2 THEN 'BEFORE' ELSE 'AFTER' END AS timing,
    pg_get_triggerdef(oid) AS definicao
FROM pg_trigger
WHERE tgrelid = 'public.orders'::regclass
  AND NOT tgisinternal;
