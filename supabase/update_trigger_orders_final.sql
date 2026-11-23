-- =========================================================================
-- ONBIO: TRIGGER DEFINITIVO DE PEDIDOS
-- 1. Cálculo da Comissão da Plataforma (3%)
-- 2. Atualização Automática de can_buy_marketing_kit (Kit Lançamento Disponível)
-- 3. Cálculo de Comissões de Afiliados/Gestores (excluindo kits não comissionáveis)
-- 4. Tratamento de Cancelamento e Estorno
-- =========================================================================

CREATE OR REPLACE FUNCTION public.trg_fn_calculate_order_commissions()
RETURNS TRIGGER AS $$
DECLARE
    v_has_marketing_kit boolean := false;
BEGIN
    IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;

    -- Identifica se o pedido contém Kit de Lançamento (produto ou variação)
    SELECT EXISTS (
        SELECT 1 
        FROM public.order_items oi
        LEFT JOIN public.products p ON p.id = oi.product_id
        WHERE oi.order_id = NEW.id
          AND (
            p.id = 'p_1791483783275'
            OR COALESCE(p.is_marketing_kit, false) = true
            OR COALESCE(p.is_one_time_purchase, false) = true
            OR COALESCE(p.name, '') ~* '(lan[^a-z]{1,2}amento|lancamento|odorizante.*tecido)'
            OR COALESCE(oi.selected_variation, '') ~* '(lan[^a-z]{1,2}amento|lancamento)'
          )
          AND p.id != 'p_kit_adesao'
          AND COALESCE(p.is_adhesion_kit, false) = false
          AND NOT (COALESCE(p.name, '') ~* '(ades[^a-z]{1,2}o|adesao)')
    ) INTO v_has_marketing_kit;

    -- =====================================================================
    -- 1. PEDIDO APROVADO / PAGO / EM TRANSPORTE / ENTREGUE
    -- =====================================================================
    IF NEW.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED') THEN
        
        -- A. Calcula a taxa da plataforma (3% sobre total - frete)
        UPDATE public.orders
           SET platform_commission = ROUND((NEW.total - COALESCE(NEW.shipping_cost, 0)) * 
               COALESCE(((SELECT rules->>'PLATFORM_COMMISSION_PERCENTAGE' FROM public.app_settings WHERE id = 'default')::numeric), 0.03), 2)
         WHERE id = NEW.id
           AND (platform_commission IS NULL OR platform_commission = 0);

        -- B. DESATIVA AUTOMATICAMENTE o Kit Lançamento para o comprador (Afiliado ou Gestor)
        IF v_has_marketing_kit THEN
            UPDATE public.users 
               SET can_buy_marketing_kit = false 
             WHERE id = NEW.customer_id
                OR (NEW.customer_email IS NOT NULL AND LOWER(TRIM(email)) = LOWER(TRIM(NEW.customer_email)));
        END IF;

        -- C. Calcula comissões de rede (se houver afiliado vinculado ao pedido)
        IF NEW.affiliate_id IS NOT NULL THEN
            PERFORM public.calculate_order_commissions_for_order(NEW.id);
        END IF;
    END IF;

    -- =====================================================================
    -- 2. PEDIDO CANCELADO OU REEMBOLSADO
    -- =====================================================================
    IF NEW.status IN ('CANCELLED', 'REFUNDED') THEN
        UPDATE public.orders SET platform_commission = 0 WHERE id = NEW.id;
        UPDATE public.commissions SET status = 'BLOCKED' WHERE order_id = NEW.id AND status = 'PENDING';

        -- Se o pedido cancelado continha Kit Lançamento e o usuário não possui outro pedido aprovado com o kit,
        -- reabilita o campo can_buy_marketing_kit = true
        IF v_has_marketing_kit THEN
            UPDATE public.users u
               SET can_buy_marketing_kit = true 
             WHERE (u.id = NEW.customer_id OR (NEW.customer_email IS NOT NULL AND LOWER(TRIM(u.email)) = LOWER(TRIM(NEW.customer_email))))
               AND NOT EXISTS (
                   SELECT 1 
                   FROM public.orders o2
                   JOIN public.order_items oi2 ON oi2.order_id = o2.id
                   LEFT JOIN public.products p2 ON p2.id = oi2.product_id
                   WHERE (o2.customer_id = u.id OR (o2.customer_email IS NOT NULL AND LOWER(TRIM(o2.customer_email)) = LOWER(TRIM(u.email))))
                     AND o2.id <> NEW.id
                     AND o2.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
                     AND (
                       p2.id = 'p_1791483783275'
                       OR COALESCE(p2.is_marketing_kit, false) = true
                       OR COALESCE(p2.is_one_time_purchase, false) = true
                       OR COALESCE(p2.name, '') ~* '(lan[^a-z]{1,2}amento|lancamento|odorizante.*tecido)'
                       OR COALESCE(oi2.selected_variation, '') ~* '(lan[^a-z]{1,2}amento|lancamento)'
                     )
                     AND p2.id != 'p_kit_adesao'
                     AND COALESCE(p2.is_adhesion_kit, false) = false
               );
        END IF;

        -- Estorna solicitações de saque automáticas relacionadas
        UPDATE public.withdrawal_requests
        SET status = 'REJECTED',
            reject_reason = 'Pedido Cancelado / Saldo Estornado para a Carteira',
            processed_at = NOW()
        WHERE (
            pix_key = 'PAGAMENTO_PEDIDO_' || NEW.id
            OR id = 'wth_auto_' || NEW.id
        )
        AND status = 'APPROVED';
    END IF;

    -- =====================================================================
    -- 3. REABERTURA DE PEDIDO ANTERIORMENTE CANCELADO
    -- =====================================================================
    IF NEW.status = 'APPROVED' AND OLD.status IN ('CANCELLED', 'REFUNDED') THEN
        IF v_has_marketing_kit THEN
            UPDATE public.users 
               SET can_buy_marketing_kit = false 
             WHERE id = NEW.customer_id
                OR (NEW.customer_email IS NOT NULL AND LOWER(TRIM(email)) = LOWER(TRIM(NEW.customer_email)));
        END IF;

        UPDATE public.withdrawal_requests
        SET status = 'APPROVED',
            reject_reason = NULL,
            processed_at = NOW()
        WHERE (
            pix_key = 'PAGAMENTO_PEDIDO_' || NEW.id
            OR id = 'wth_auto_' || NEW.id
        )
        AND status = 'REJECTED';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_fn_calculate_order_commissions() OWNER TO postgres;

-- Recria o trigger na tabela orders
DROP TRIGGER IF EXISTS trg_orders_calculate_commissions ON public.orders;
CREATE TRIGGER trg_orders_calculate_commissions
AFTER INSERT OR UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.trg_fn_calculate_order_commissions();
