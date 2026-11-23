-- =========================================================================
-- ONBIO: Neutraliza o trigger legado de comissões (calculava sobre o total
-- do pedido, ignorando kits). Mantém platform_commission e o estorno em
-- cancelamento. A criação de comissões fica só na função
-- calculate_order_commissions_for_order (já exclui kits).
--
-- ORDEM DE EXECUÇÃO:
--   1) update_commissions_exclude_kits.sql (atualizado, com payment_date)
--   2) este arquivo
-- =========================================================================

CREATE OR REPLACE FUNCTION public.calculate_order_commissions()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_rules jsonb;
    v_platform_rate numeric;
    v_base_amount numeric;
BEGIN
    IF (NEW.status IN ('CANCELLED', 'REFUNDED') AND (TG_OP = 'INSERT' OR OLD.status NOT IN ('CANCELLED', 'REFUNDED'))) THEN
        DELETE FROM public.commissions WHERE order_id = NEW.id;
        NEW.platform_commission := 0;
        NEW.commission_calculated := false;
        RETURN NEW;
    END IF;

    IF (NEW.status IN ('APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'SHIPPED', 'DELIVERED')) THEN
        SELECT rules INTO v_rules FROM public.app_settings WHERE id = 'default';
        v_platform_rate := COALESCE((v_rules->>'PLATFORM_COMMISSION_PERCENTAGE')::numeric, 0.03);
        v_base_amount := NEW.total - COALESCE(NEW.shipping_cost, 0);
        NEW.platform_commission := ROUND(v_base_amount * v_platform_rate, 2);
    END IF;

    RETURN NEW;
END;
$function$;


-- Recalcula os pedidos mistos ainda não pagos
DO $$
DECLARE r record;
BEGIN
    FOR r IN
        SELECT order_id FROM public.vw_kit_commission_audit
         WHERE kit_items < total_items AND commission_protected = 0
    LOOP
        DELETE FROM public.commissions
         WHERE order_id = r.order_id AND status::text IN ('PENDING','BLOCKED');
        UPDATE public.orders SET commission_calculated = false WHERE id = r.order_id;
        PERFORM public.calculate_order_commissions_for_order(r.order_id);
    END LOOP;
END $$;

-- Conferência
SELECT type, amount, status, payment_date
FROM public.commissions WHERE order_id = 'ord_33p8iicnu_8306';
