-- =========================================================================
-- ONBIO: LIMPEZA RETROATIVA DE COMISSÕES DE KIT ADESÃO / LANÇAMENTO-KIT
-- =========================================================================
-- Pré-requisito: já ter rodado supabase/update_commissions_exclude_kits.sql
-- (a função de cálculo precisa ignorar kits antes do recálculo abaixo).
--
-- O que faz:
--   1) PASSO 1 (somente leitura): lista os pedidos afetados.
--   2) PASSO 2: pedidos SÓ com kits  -> remove as comissões ainda não pagas.
--   3) PASSO 3: pedidos MISTOS       -> remove as comissões não pagas e
--                                       recalcula só sobre itens comissionáveis.
--
-- Rode o PASSO 1 primeiro, confira, e só então rode os PASSOS 2 e 3.
-- Comissões PAGAS não são alteradas (aparecem no PASSO 1 para análise manual).
-- =========================================================================


-- -------------------------------------------------------------------------
-- Função auxiliar: identifica item de kit (adesão / lançamento)
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_is_kit_item(
    p_product_id text, p_name text, p_variation text,
    p_adhesion boolean, p_marketing boolean
) RETURNS boolean AS $$
    SELECT
        p_product_id = 'p_kit_adesao'
        OR COALESCE(p_adhesion, false)
        OR COALESCE(p_marketing, false)
        OR COALESCE(p_name, '')      ~* '(ades[^a-z]{1,2}o|adesao)'
        OR COALESCE(p_variation, '') ~* '(ades[^a-z]{1,2}o|adesao)'
        OR COALESCE(p_name, '')      ~* '(lan[^a-z]{1,2}amento|lancamento)';
$$ LANGUAGE sql IMMUTABLE;

-- Marca de forma permanente os produtos de lançamento/kit no cadastro
UPDATE public.products SET is_marketing_kit = true
 WHERE name ~* '(lan[^a-z]{1,2}amento|lancamento)' AND COALESCE(is_marketing_kit, false) = false;


-- -------------------------------------------------------------------------
-- Visão de apoio: classificação de cada pedido que possui comissão
-- -------------------------------------------------------------------------
DROP VIEW IF EXISTS public.vw_kit_commission_audit;
CREATE VIEW public.vw_kit_commission_audit AS
SELECT
    o.id                                           AS order_id,
    o.status                                       AS order_status,
    o.created_at,
    COUNT(oi.*)                                    AS total_items,
    COUNT(*) FILTER (WHERE public.fn_is_kit_item(
        oi.product_id, p.name, oi.selected_variation,
        p.is_adhesion_kit, p.is_marketing_kit))    AS kit_items,
    (SELECT COALESCE(SUM(c.amount), 0)
       FROM public.commissions c WHERE c.order_id = o.id) AS commission_total,
    (SELECT COALESCE(SUM(c.amount), 0)
       FROM public.commissions c
      WHERE c.order_id = o.id AND c.status::text NOT IN ('PENDING','BLOCKED')) AS commission_protected
FROM public.orders o
JOIN public.order_items oi ON oi.order_id = o.id
LEFT JOIN public.products p ON p.id = oi.product_id
WHERE EXISTS (SELECT 1 FROM public.commissions c WHERE c.order_id = o.id)
GROUP BY o.id, o.status, o.created_at
HAVING COUNT(*) FILTER (WHERE public.fn_is_kit_item(
        oi.product_id, p.name, oi.selected_variation,
        p.is_adhesion_kit, p.is_marketing_kit)) > 0;


-- =========================================================================
-- PASSO 1 — PRÉVIA (somente leitura). Rode e confira antes de continuar.
-- =========================================================================
SELECT
    order_id, order_status, created_at, total_items, kit_items,
    CASE WHEN kit_items = total_items THEN 'SÓ KIT (remover tudo)'
         ELSE 'MISTO (recalcular)' END AS acao,
    commission_total, commission_protected
FROM public.vw_kit_commission_audit
ORDER BY created_at DESC;


-- =========================================================================
-- PASSO 2 — Pedidos SÓ com kit: remover comissões não pagas
-- =========================================================================
DELETE FROM public.commissions c
USING public.vw_kit_commission_audit a
WHERE c.order_id = a.order_id
  AND a.kit_items = a.total_items
  AND c.status::text IN ('PENDING','BLOCKED');

UPDATE public.orders o
   SET commission_calculated = true
  FROM public.vw_kit_commission_audit a
 WHERE o.id = a.order_id AND a.kit_items = a.total_items;


-- =========================================================================
-- PASSO 3 — Pedidos MISTOS: apagar comissões não pagas e recalcular
--           (a função só considera os itens comissionáveis)
-- =========================================================================
DO $$
DECLARE r record;
BEGIN
    FOR r IN
        SELECT order_id FROM public.vw_kit_commission_audit
         WHERE kit_items < total_items AND commission_protected = 0
    LOOP
        DELETE FROM public.commissions
         WHERE order_id = r.order_id
           AND status::text IN ('PENDING','BLOCKED');

        UPDATE public.orders SET commission_calculated = false WHERE id = r.order_id;
        PERFORM public.calculate_order_commissions_for_order(r.order_id);
    END LOOP;
END $$;


-- =========================================================================
-- VERIFICAÇÃO FINAL — pedidos só-kit não devem ter mais comissão
-- =========================================================================
SELECT order_id, kit_items, total_items, commission_total, commission_protected
FROM public.vw_kit_commission_audit
WHERE kit_items = total_items AND commission_total > 0;
