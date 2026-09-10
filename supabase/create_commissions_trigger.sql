-- =========================================================================
-- ONBIO v4: FIX COMPLETO - RLS + BACKFILL DIRETO + TRIGGER CORRIGIDO
-- =========================================================================

-- -------------------------------------------------------------------------
-- PASSO 1: RESETAR A FLAG commission_calculated (desfazer runs anteriores)
-- -------------------------------------------------------------------------
UPDATE public.orders 
SET commission_calculated = false
WHERE status IN ('APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'SHIPPED', 'DELIVERED')
  AND affiliate_id IS NOT NULL;

-- -------------------------------------------------------------------------
-- PASSO 2: ADICIONAR POLICIES RLS PARA O TRIGGER FUNCIONAR NO FUTURO
-- -------------------------------------------------------------------------

-- Permite que o service_role e postgres insiram comissões (necessário para o trigger)
DO $$
BEGIN
    -- DROP policies conflitantes se existirem
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'commissions' AND policyname = 'system_can_insert_commissions') THEN
        EXECUTE 'DROP POLICY system_can_insert_commissions ON public.commissions';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'commissions' AND policyname = 'system_can_update_commissions') THEN
        EXECUTE 'DROP POLICY system_can_update_commissions ON public.commissions';
    END IF;
END;
$$;

CREATE POLICY system_can_insert_commissions
ON public.commissions
FOR INSERT
TO postgres, service_role
WITH CHECK (true);

CREATE POLICY system_can_update_commissions
ON public.commissions
FOR UPDATE
TO postgres, service_role
USING (true)
WITH CHECK (true);

-- -------------------------------------------------------------------------
-- PASSO 3: RECRIAR A FUNÇÃO COM ALTER OWNER PARA GARANTIR BYPASS RLS
-- -------------------------------------------------------------------------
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
    v_direct_rate numeric;
    v_seller_role text;
    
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

    SELECT role INTO v_seller_role FROM public.users WHERE id = v_order.affiliate_id;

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
        
        IF v_current_user_id = ANY(v_paid_users) THEN
            -- Evita pagar a mesma pessoa duas vezes na mesma venda (caso de loop ou self-reference)
            EXIT;
        END IF;
        v_paid_users := array_append(v_paid_users, v_current_user_id);

        IF v_is_first_node THEN
            -- Se o vendedor direto tiver cargo de liderança (1º ao 4º Nível),
            -- aplica a taxa do seu cargo na comissão DIRETA.
            -- As cotas de equipe (INDIRECT) da linha ascendente permanecem disponíveis,
            -- garantindo que o primeiro líder acima receba a 'Comissão Base 1º Nível (%)'.
            IF v_seller_role = 'MANAGER' THEN
                v_direct_rate := COALESCE((v_rules->>'MANAGER_BASE_PERCENTAGE')::numeric, 0.05);
            ELSIF v_seller_role = 'SUPERVISORA' THEN
                v_direct_rate := COALESCE((v_rules->>'SUPERVISOR_PERCENTAGE')::numeric, 0.025);
            ELSIF v_seller_role = 'EMBAIXADORA' THEN
                v_direct_rate := COALESCE((v_rules->>'AMBASSADOR_PERCENTAGE')::numeric, 0.02);
            ELSIF v_seller_role = 'DIRETORA_EXECUTIVA' THEN
                v_direct_rate := COALESCE((v_rules->>'EXECUTIVE_DIRECTOR_PERCENTAGE')::numeric, 0.01);
            ELSE
                -- Afiliada padrão
                v_direct_rate := v_affiliate_pct;
            END IF;

            INSERT INTO public.commissions (id, order_id, user_id, amount, type, status, release_date)
            VALUES (
                'comm_' || replace(gen_random_uuid()::text, '-', ''),
                v_order.id,
                v_current_user_id,
                round((v_net_sales * v_direct_rate)::numeric, 2),
                'DIRECT', 'PENDING',
                v_order.created_at::timestamptz + (v_release_days || ' days')::interval
            );
        ELSE
            v_team_rate := 0;
            
            -- O PRIMEIRO líder acima do afiliado ganha a taxa configurada no campo 'Comissão Base 1º Nível'
            IF NOT v_manager_paid THEN
                v_team_rate := COALESCE((v_rules->>'MANAGER_BASE_PERCENTAGE')::numeric, 0.05);
                v_manager_paid := true;
            -- Os líderes acima do Gestor Direto recebem APENAS a cota do seu próprio cargo
            ELSIF NOT v_supervisor_paid AND v_current_role = 'SUPERVISORA' THEN
                v_team_rate := COALESCE((v_rules->>'SUPERVISOR_PERCENTAGE')::numeric, 0.025);
                v_supervisor_paid := true;
            ELSIF NOT v_ambassador_paid AND v_current_role = 'EMBAIXADORA' THEN
                v_team_rate := COALESCE((v_rules->>'AMBASSADOR_PERCENTAGE')::numeric, 0.02);
                v_ambassador_paid := true;
            ELSIF NOT v_director_paid AND v_current_role = 'DIRETORA_EXECUTIVA' THEN
                v_team_rate := COALESCE((v_rules->>'EXECUTIVE_DIRECTOR_PERCENTAGE')::numeric, 0.01);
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

-- Garantir que o dono é postgres (superusuário que bypassa RLS)
ALTER FUNCTION public.calculate_order_commissions_for_order(text) OWNER TO postgres;

-- -------------------------------------------------------------------------
-- PASSO 4: RECRIAR TRIGGER FUNCTION
-- -------------------------------------------------------------------------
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

ALTER FUNCTION public.trg_fn_calculate_order_commissions() OWNER TO postgres;

-- Recriar trigger
DROP TRIGGER IF EXISTS trg_orders_calculate_commissions ON public.orders;
CREATE TRIGGER trg_orders_calculate_commissions
AFTER INSERT OR UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.trg_fn_calculate_order_commissions();

-- -------------------------------------------------------------------------
-- PASSO 5: BACKFILL DIRETO VIA INSERT SELECT (sem função, sem RLS)
-- -------------------------------------------------------------------------
-- Buscar regras atuais
DO $$
DECLARE
    v_rules jsonb;
    v_affiliate_pct numeric;
    v_manager_pct numeric;
    v_release_days integer;
    v_inserted_direct integer;
    v_inserted_indirect integer;
BEGIN
    SELECT rules INTO v_rules FROM public.app_settings WHERE id = 'default';
    v_affiliate_pct := COALESCE((v_rules->>'AFFILIATE_FIXED_PERCENTAGE')::numeric, 0.15);
    v_manager_pct   := COALESCE((v_rules->>'MANAGER_BASE_PERCENTAGE')::numeric, 0.10);
    v_release_days  := COALESCE((v_rules->>'RELEASE_DAYS')::integer, 7);

    RAISE NOTICE 'Taxas: Afiliado=%, Gestor=%, Dias=%', v_affiliate_pct, v_manager_pct, v_release_days;

    -- Inserir comissões DIRETAS para todos os afiliados
    WITH inserted AS (
        INSERT INTO public.commissions (id, order_id, user_id, amount, type, status, release_date)
        SELECT
            'comm_' || replace(gen_random_uuid()::text, '-', ''),
            o.id,
            o.affiliate_id,
            round(((o.total - COALESCE(o.shipping_cost, 0)) * v_affiliate_pct)::numeric, 2),
            'DIRECT',
            'PENDING',
            o.created_at::timestamptz + (v_release_days || ' days')::interval
        FROM public.orders o
        WHERE o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
          AND o.affiliate_id IS NOT NULL
          AND (o.total - COALESCE(o.shipping_cost, 0)) > 0
          AND NOT EXISTS (
              SELECT 1 FROM public.commissions c 
              WHERE c.order_id = o.id AND c.type = 'DIRECT'
          )
        RETURNING 1
    )
    SELECT COUNT(*) INTO v_inserted_direct FROM inserted;

    RAISE NOTICE '✅ Comissões DIRETAS inseridas: %', v_inserted_direct;

    -- Inserir comissões INDIRETAS para os gestores
    WITH inserted AS (
        INSERT INTO public.commissions (id, order_id, user_id, amount, type, status, release_date)
        SELECT
            'comm_' || replace(gen_random_uuid()::text, '-', ''),
            o.id,
            COALESCE(o.manager_id, u.manager_id),
            round(((o.total - COALESCE(o.shipping_cost, 0)) * v_manager_pct)::numeric, 2),
            'INDIRECT',
            'PENDING',
            o.created_at::timestamptz + (v_release_days || ' days')::interval
        FROM public.orders o
        JOIN public.users u ON u.id = o.affiliate_id
        WHERE o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
          AND o.affiliate_id IS NOT NULL
          AND COALESCE(o.manager_id, u.manager_id) IS NOT NULL
          AND COALESCE(o.manager_id, u.manager_id) <> o.affiliate_id
          AND (o.total - COALESCE(o.shipping_cost, 0)) > 0
          AND NOT EXISTS (
              SELECT 1 FROM public.commissions c 
              WHERE c.order_id = o.id AND c.type = 'INDIRECT'
          )
        RETURNING 1
    )
    SELECT COUNT(*) INTO v_inserted_indirect FROM inserted;

    RAISE NOTICE '✅ Comissões INDIRETAS inseridas: %', v_inserted_indirect;

    -- Marcar todos os pedidos processados como commission_calculated = true
    UPDATE public.orders o
    SET commission_calculated = true
    WHERE o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
      AND o.affiliate_id IS NOT NULL
      AND EXISTS (
          SELECT 1 FROM public.commissions c WHERE c.order_id = o.id
      );

    RAISE NOTICE '🎉 Backfill concluído! Diretas: %, Indiretas: %', v_inserted_direct, v_inserted_indirect;
END;
$$;

-- -------------------------------------------------------------------------
-- VERIFICAÇÃO FINAL: Quantas comissões foram geradas?
-- -------------------------------------------------------------------------
SELECT 
    COUNT(*) AS total_comissoes,
    COUNT(*) FILTER (WHERE type = 'DIRECT') AS diretas,
    COUNT(*) FILTER (WHERE type = 'INDIRECT') AS indiretas,
    round(SUM(amount)::numeric, 2) AS valor_total_comissoes
FROM public.commissions;
