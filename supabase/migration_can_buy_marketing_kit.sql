-- =========================================================================
-- ONBIO: CONTROLE DE LIBERAÇÃO DE COMPRA DE KIT LANÇAMENTO POR AFILIADO
-- =========================================================================

-- 1. Cria a coluna can_buy_marketing_kit na tabela users se ainda não existir
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS can_buy_marketing_kit BOOLEAN NOT NULL DEFAULT true;

-- 2. Atualiza o trigger de pedidos:
--    - Ao aprovar um pedido contendo Kit Lançamento, marca can_buy_marketing_kit = false para o comprador
--    - Se o pedido for cancelado ou recusado, reabilita can_buy_marketing_kit = true (se não houver outro aprovado)
CREATE OR REPLACE FUNCTION public.trg_fn_calculate_order_commissions()
RETURNS TRIGGER AS $$
DECLARE
    v_has_marketing_kit boolean := false;
BEGIN
    IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;

    -- Verifica se o pedido contém Kit de Lançamento
    SELECT EXISTS (
        SELECT 1 
        FROM public.order_items oi
        LEFT JOIN public.products p ON p.id = oi.product_id
        WHERE oi.order_id = NEW.id
          AND (
            COALESCE(p.is_marketing_kit, false) = true
            OR COALESCE(p.name, '') ~* '(lan[^a-z]{1,2}amento|lancamento)'
            OR COALESCE(oi.selected_variation, '') ~* '(lan[^a-z]{1,2}amento|lancamento)'
          )
    ) INTO v_has_marketing_kit;

    -- 1. PEDIDO APROVADO
    IF NEW.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED') THEN
        -- Calcula comissão da plataforma (3%)
        UPDATE public.orders
           SET platform_commission = ROUND((NEW.total - COALESCE(NEW.shipping_cost, 0)) * 
               COALESCE(((SELECT rules->>'PLATFORM_COMMISSION_PERCENTAGE' FROM public.app_settings WHERE id = 'default')::numeric), 0.03), 2)
         WHERE id = NEW.id
           AND (platform_commission IS NULL OR platform_commission = 0);

        -- Desativa o Kit Lançamento para o comprador (marca can_buy_marketing_kit = false)
        IF v_has_marketing_kit AND NEW.customer_id IS NOT NULL THEN
            UPDATE public.users 
               SET can_buy_marketing_kit = false 
             WHERE id = NEW.customer_id;
        END IF;

        -- Calcula comissões de afiliados/gestores para itens normais
        IF NEW.affiliate_id IS NOT NULL THEN
            PERFORM public.calculate_order_commissions_for_order(NEW.id);
        END IF;
    END IF;

    -- 2. PEDIDO CANCELADO OU REEMBOLSADO
    IF NEW.status IN ('CANCELLED', 'REFUNDED') THEN
        UPDATE public.orders SET platform_commission = 0 WHERE id = NEW.id;
        UPDATE public.commissions SET status = 'BLOCKED' WHERE order_id = NEW.id AND status = 'PENDING';

        -- Se o pedido cancelado tinha Kit Lançamento, reabilita o afiliado a comprar (se não tiver outro aprovado)
        IF v_has_marketing_kit AND NEW.customer_id IS NOT NULL THEN
            IF NOT EXISTS (
                SELECT 1 
                FROM public.orders o2
                JOIN public.order_items oi2 ON oi2.order_id = o2.id
                LEFT JOIN public.products p2 ON p2.id = oi2.product_id
                WHERE o2.customer_id = NEW.customer_id
                  AND o2.id <> NEW.id
                  AND o2.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
                  AND (
                    COALESCE(p2.is_marketing_kit, false) = true
                    OR COALESCE(p2.name, '') ~* '(lan[^a-z]{1,2}amento|lancamento)'
                    OR COALESCE(oi2.selected_variation, '') ~* '(lan[^a-z]{1,2}amento|lancamento)'
                  )
            ) THEN
                UPDATE public.users 
                   SET can_buy_marketing_kit = true 
                 WHERE id = NEW.customer_id;
            END IF;
        END IF;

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

    IF NEW.status = 'APPROVED' AND OLD.status IN ('CANCELLED', 'REFUNDED') THEN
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

-- 3. Atualiza os usuários que JÁ compraram o kit e tiveram o pedido APROVADO anteriormente
UPDATE public.users u
   SET can_buy_marketing_kit = false
 WHERE EXISTS (
    SELECT 1 
    FROM public.orders o
    JOIN public.order_items oi ON oi.order_id = o.id
    LEFT JOIN public.products p ON p.id = oi.product_id
    WHERE o.customer_id = u.id
      AND o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
      AND (
        COALESCE(p.is_marketing_kit, false) = true
        OR COALESCE(p.name, '') ~* '(lan[^a-z]{1,2}amento|lancamento)'
        OR COALESCE(oi.selected_variation, '') ~* '(lan[^a-z]{1,2}amento|lancamento)'
      )
 );
