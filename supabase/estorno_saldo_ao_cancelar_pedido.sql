-- =========================================================================
-- TRIGGER: Estorno de Saldo de Comissões ao Cancelar ou Estornar Pedido
-- Se um pedido que utilizou saldo de comissões for cancelado ou estornado,
-- o débito correspondente em withdrawal_requests é alterado para REJECTED,
-- fazendo com que o saldo retorne imediatamente para a carteira do usuário.
-- =========================================================================

CREATE OR REPLACE FUNCTION public.trg_fn_calculate_order_commissions()
RETURNS TRIGGER AS $$
BEGIN
    -- Evitar recursão de triggers
    IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;

    -- Quando o pedido for aprovado ou avançar nas etapas de envio: calcular comissões
    IF NEW.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
       AND NEW.affiliate_id IS NOT NULL THEN
        PERFORM public.calculate_order_commissions_for_order(NEW.id);
    END IF;

    -- Quando o pedido for CANCELADO ou ESTORNADO:
    IF NEW.status IN ('CANCELLED', 'REFUNDED') THEN
        -- 1. Bloqueia comissões pendentes geradas para afiliados/gestores por este pedido
        UPDATE public.commissions 
        SET status = 'BLOCKED' 
        WHERE order_id = NEW.id AND status = 'PENDING';

        -- 2. Estorna o saldo de comissões que o cliente/afiliado usou para pagar o pedido
        UPDATE public.withdrawal_requests
        SET status = 'REJECTED',
            reject_reason = 'Pedido Cancelado / Saldo Estornado para a Carteira',
            processed_at = NOW()
        WHERE (pix_key = 'PAGAMENTO_PEDIDO_' || NEW.id 
               OR pix_key LIKE '%' || NEW.id || '%' 
               OR id = 'wth_auto_' || NEW.id)
          AND status = 'APPROVED';
    END IF;

    -- Se um pedido previamente cancelado/estornado for reaberto como APPROVED:
    IF NEW.status = 'APPROVED' AND OLD.status IN ('CANCELLED', 'REFUNDED') THEN
        UPDATE public.withdrawal_requests
        SET status = 'APPROVED',
            reject_reason = NULL,
            processed_at = NOW()
        WHERE (pix_key = 'PAGAMENTO_PEDIDO_' || NEW.id 
               OR pix_key LIKE '%' || NEW.id || '%' 
               OR id = 'wth_auto_' || NEW.id)
          AND status = 'REJECTED';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_fn_calculate_order_commissions() OWNER TO postgres;

-- Garantir que o trigger está ativo na tabela orders
DROP TRIGGER IF EXISTS trg_orders_calculate_commissions ON public.orders;
CREATE TRIGGER trg_orders_calculate_commissions
AFTER INSERT OR UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.trg_fn_calculate_order_commissions();
