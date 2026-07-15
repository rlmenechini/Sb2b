-- =========================================================================
-- SCRIPT DE RECÁLCULO GERAL DE COMISSÕES (CORREÇÃO DE ACÚMULO)
-- =========================================================================

DO $$
DECLARE
    v_order record;
    v_count integer := 0;
BEGIN
    -- 1. Apagar todas as comissões que ainda não foram pagas (PENDING)
    DELETE FROM public.commissions WHERE status = 'PENDING';
    
    -- 2. Resetar a flag de cálculo de todos os pedidos válidos
    UPDATE public.orders 
    SET commission_calculated = false
    WHERE status IN ('APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'SHIPPED', 'DELIVERED')
      AND affiliate_id IS NOT NULL;

    -- 3. Recalcular as comissões pedido por pedido usando a FUNÇÃO OFICIAL (Sistema de Vagas/Slots)
    FOR v_order IN 
        SELECT id FROM public.orders 
        WHERE status IN ('APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'SHIPPED', 'DELIVERED')
          AND affiliate_id IS NOT NULL
    LOOP
        -- Chama a função que sobe a árvore pagando 1 única vaga por líder
        PERFORM public.calculate_order_commissions_for_order(v_order.id);
        v_count := v_count + 1;
    END LOOP;
    
    -- 4. Marcar os pedidos como calculados novamente
    UPDATE public.orders o
    SET commission_calculated = true
    WHERE o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
      AND o.affiliate_id IS NOT NULL
      AND EXISTS (
          SELECT 1 FROM public.commissions c WHERE c.order_id = o.id
      );

    RAISE NOTICE '✅ Sucesso! % pedidos foram recalculados usando a nova regra de Vagas.', v_count;
END;
$$;
