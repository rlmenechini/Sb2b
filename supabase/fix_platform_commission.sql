-- =========================================================================
-- ONBIO: GARANTIR CÁLCULO DE COMISSÃO DA PLATAFORMA PARA TODOS OS PEDIDOS
-- =========================================================================

-- 1. Atualiza a função do trigger para SEMPRE calcular a taxa da plataforma (3%)
--    em qualquer pedido aprovado (com kit, sem kit, com ou sem afiliado)
CREATE OR REPLACE FUNCTION public.trg_fn_calculate_order_commissions()
RETURNS TRIGGER AS $$
BEGIN
    IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;

    -- 1. Calcula a Comissão da Plataforma (3% sobre total - frete)
    IF NEW.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED') THEN
        UPDATE public.orders
           SET platform_commission = ROUND((NEW.total - COALESCE(NEW.shipping_cost, 0)) * 
               COALESCE(((SELECT rules->>'PLATFORM_COMMISSION_PERCENTAGE' FROM public.app_settings WHERE id = 'default')::numeric), 0.03), 2)
         WHERE id = NEW.id
           AND (platform_commission IS NULL OR platform_commission = 0);

        -- 2. Calcula as comissões de afiliados/gestores se houver afiliado
        IF NEW.affiliate_id IS NOT NULL THEN
            PERFORM public.calculate_order_commissions_for_order(NEW.id);
        END IF;
    END IF;

    -- 3. Cancelamento ou Reembolso zera comissão da plataforma e bloqueia afiliados
    IF NEW.status IN ('CANCELLED', 'REFUNDED') THEN
        UPDATE public.orders SET platform_commission = 0 WHERE id = NEW.id;
        UPDATE public.commissions SET status = 'BLOCKED' WHERE order_id = NEW.id AND status = 'PENDING';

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

-- 2. Recalcula imediatamente a comissão da plataforma para o pedido YNQ_1760
--    e para qualquer outro pedido aprovado que esteja com ela zerada/nula
UPDATE public.orders
   SET platform_commission = ROUND((total - COALESCE(shipping_cost, 0)) * 
       COALESCE(((SELECT rules->>'PLATFORM_COMMISSION_PERCENTAGE' FROM public.app_settings WHERE id = 'default')::numeric), 0.03), 2)
 WHERE status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
   AND (platform_commission IS NULL OR platform_commission = 0);

-- 3. Exibe o resultado do pedido YNQ_1760 conferido
SELECT 
    id, 
    status, 
    total, 
    shipping_cost, 
    (total - COALESCE(shipping_cost, 0)) AS base_liquida,
    platform_commission
FROM public.orders
WHERE id LIKE '%1760%';
