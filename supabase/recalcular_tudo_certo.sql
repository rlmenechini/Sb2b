-- =========================================================================
-- SCRIPT DEFINITIVO DE COMISSIONAMENTO (CORRIGE TODOS OS CARGOS E ACÚMULOS)
-- =========================================================================

-- 1. RECRIAR A FUNÇÃO COM AS REGRAS EXATAS
CREATE OR REPLACE FUNCTION public.calculate_order_commissions_for_order(p_order_id text)
RETURNS boolean AS $$
DECLARE
    v_order record;
    v_rules jsonb;
    v_affiliate_pct numeric;
    v_net_sales numeric;
    
    v_current_user_id text;
    v_current_role text;
    v_current_manager_id text;
    
    v_team_rate numeric;
    
    v_is_first_node boolean := true;
    v_safety_counter integer := 0;
    v_release_days integer;
    v_exists boolean;
    
    v_manager_paid boolean := false;
    v_supervisor_paid boolean := false;
    v_ambassador_paid boolean := false;
    v_director_paid boolean := false;
    v_paid_users text[] := ARRAY[]::text[];
BEGIN
    SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
    IF NOT FOUND THEN RETURN false; END IF;

    SELECT EXISTS (
        SELECT 1 FROM public.commissions WHERE order_id = p_order_id AND type = 'DIRECT'
    ) INTO v_exists;
    IF v_exists THEN RETURN false; END IF;

    IF v_order.affiliate_id IS NULL THEN RETURN false; END IF;
    IF v_order.status NOT IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED') THEN RETURN false; END IF;

    SELECT rules INTO v_rules FROM public.app_settings WHERE id = 'default';
    v_affiliate_pct := COALESCE((v_rules->>'AFFILIATE_FIXED_PERCENTAGE')::numeric, 0.15);
    v_release_days  := COALESCE((v_rules->>'RELEASE_DAYS')::integer, 7);

    v_net_sales := v_order.total - COALESCE(v_order.shipping_cost, 0);
    IF v_net_sales <= 0 THEN RETURN false; END IF;

    v_current_user_id := v_order.affiliate_id;

    WHILE v_current_user_id IS NOT NULL AND v_safety_counter < 10 LOOP
        v_safety_counter := v_safety_counter + 1;
        
        SELECT role, manager_id INTO v_current_role, v_current_manager_id 
        FROM public.users WHERE id = v_current_user_id;
        
        IF NOT FOUND THEN EXIT; END IF;
        
        -- Impede pagamento duplo ou loop infinito na mesma venda
        IF v_current_user_id = ANY(v_paid_users) THEN
            EXIT;
        END IF;
        v_paid_users := array_append(v_paid_users, v_current_user_id);

        IF v_is_first_node THEN
            -- O afiliado que fez a venda ganha a comissão Direta
            INSERT INTO public.commissions (id, order_id, user_id, amount, type, status, release_date)
            VALUES (
                'comm_' || replace(gen_random_uuid()::text, '-', ''),
                v_order.id,
                v_current_user_id,
                round((v_net_sales * v_affiliate_pct)::numeric, 2),
                'DIRECT', 'PENDING',
                v_order.created_at::timestamptz + (v_release_days || ' days')::interval
            );
        ELSE
            v_team_rate := 0;
            
            -- REGRA: Quem possuir Equipe direta (o PRIMEIRO acima do afiliado) recebe a Base Gestor (5%) E NÃO ACUMULA
            IF NOT v_manager_paid THEN
                v_team_rate := COALESCE((v_rules->>'MANAGER_BASE_PERCENTAGE')::numeric, 0.05);
                v_manager_paid := true;
            
            -- REGRA: Os demais líderes acima ganham estritamente o percentual do próprio cargo (se ainda não foi pago)
            ELSIF NOT v_supervisor_paid AND v_current_role = 'SUPERVISORA' THEN
                v_team_rate := COALESCE((v_rules->>'SUPERVISOR_PERCENTAGE')::numeric, 0.025);
                v_supervisor_paid := true;
                
            ELSIF NOT v_ambassador_paid AND v_current_role = 'EMBAIXADORA' THEN
                v_team_rate := COALESCE((v_rules->>'AMBASSADOR_PERCENTAGE')::numeric, 0.02);
                v_ambassador_paid := true;
                
            ELSIF NOT v_director_paid AND v_current_role = 'DIRETORA_EXECUTIVA' THEN
                v_team_rate := COALESCE((v_rules->>'EXECUTIVE_DIRECTOR_PERCENTAGE')::numeric, 0.015);
                v_director_paid := true;
            END IF;

            IF v_team_rate > 0 THEN
                INSERT INTO public.commissions (id, order_id, user_id, amount, type, status, release_date)
                VALUES (
                    'comm_' || replace(gen_random_uuid()::text, '-', ''),
                    v_order.id,
                    v_current_user_id,
                    round((v_net_sales * v_team_rate)::numeric, 2),
                    'INDIRECT', 'PENDING',
                    v_order.created_at::timestamptz + (v_release_days || ' days')::interval
                );
            END IF;
        END IF;

        v_is_first_node := false;
        v_current_user_id := v_current_manager_id;
    END LOOP;

    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. RECRIAR O GATILHO (Para garantir que está usando a função acima)
CREATE OR REPLACE FUNCTION public.trg_fn_calculate_order_commissions()
RETURNS TRIGGER AS $$
BEGIN
    IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;

    IF NEW.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
       AND NEW.affiliate_id IS NOT NULL THEN
        PERFORM public.calculate_order_commissions_for_order(NEW.id);
    END IF;

    IF NEW.status IN ('CANCELLED', 'REFUNDED') THEN
        UPDATE public.commissions SET status = 'BLOCKED' WHERE order_id = NEW.id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. DELETAR AS COMISSÕES PENDENTES E RECALCULAR TUDO COM A NOVA REGRA
DO $$
DECLARE
    v_order record;
    v_count integer := 0;
BEGIN
    DELETE FROM public.commissions WHERE status = 'PENDING';
    
    UPDATE public.orders 
    SET commission_calculated = false
    WHERE status IN ('APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'SHIPPED', 'DELIVERED')
      AND affiliate_id IS NOT NULL;

    FOR v_order IN 
        SELECT id FROM public.orders 
        WHERE status IN ('APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'SHIPPED', 'DELIVERED')
          AND affiliate_id IS NOT NULL
    LOOP
        PERFORM public.calculate_order_commissions_for_order(v_order.id);
        v_count := v_count + 1;
    END LOOP;
    
    UPDATE public.orders o
    SET commission_calculated = true
    WHERE o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
      AND o.affiliate_id IS NOT NULL
      AND EXISTS (
          SELECT 1 FROM public.commissions c WHERE c.order_id = o.id
      );

    RAISE NOTICE '✅ Sucesso! % pedidos foram recalculados usando a regra DEFINITIVA.', v_count;
END;
$$;
