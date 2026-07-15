-- =========================================================================
-- ✅ FIX DEFINITIVO: SISTEMA DE COMISSIONAMENTO ONBIO
-- =========================================================================
-- PROBLEMA RAIZ: Existem 3 scripts diferentes gerando comissões de formas
-- conflitantes (create_commissions_trigger.sql Passo 5, recalcular_tudo_certo.sql,
-- update_commissions_differential.sql). O Passo 5 do backfill não tem guard
-- por usuário individual, causando duplicatas.
--
-- SOLUÇÃO: 
--   1. Adicionar UNIQUE CONSTRAINT em (order_id, user_id, type) no banco
--   2. Limpar TODAS as comissões duplicadas
--   3. Recriar a função DEFINITIVA com v_paid_users como guard extra
--   4. Recalcular tudo com a função correta
-- =========================================================================

-- =========================================================================
-- PASSO 0: DIAGNÓSTICO — pedidos com problema
-- =========================================================================
SELECT 
    c.order_id,
    c.type,
    c.amount,
    c.status,
    c.created_at,
    u.name   AS usuario,
    u.role   AS cargo
FROM public.commissions c
JOIN public.users u ON u.id = c.user_id
WHERE c.order_id IN ('ORD-V_6489', 'ORD-0_2536')
ORDER BY c.order_id, c.type, c.created_at;

-- =========================================================================
-- PASSO 1: ADICIONAR UNIQUE CONSTRAINT PARA PREVENIR DUPLICATAS NO NÍVEL DO BD
-- (Execute apenas uma vez - se já existir, ignore o erro)
-- =========================================================================
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'uq_commissions_order_user_type'
          AND conrelid = 'public.commissions'::regclass
    ) THEN
        -- Remove duplicatas primeiro (mantém a mais antiga por combo)
        WITH ranked AS (
            SELECT id,
                   ROW_NUMBER() OVER (
                       PARTITION BY order_id, user_id, type
                       ORDER BY created_at ASC
                   ) AS rn
            FROM public.commissions
        )
        DELETE FROM public.commissions
        WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

        -- Agora adiciona a constraint
        ALTER TABLE public.commissions
            ADD CONSTRAINT uq_commissions_order_user_type
            UNIQUE (order_id, user_id, type);

        RAISE NOTICE '✅ UNIQUE constraint adicionada em (order_id, user_id, type)';
    ELSE
        RAISE NOTICE 'ℹ️  UNIQUE constraint já existe. Apenas removendo duplicatas.';
        
        -- Remove duplicatas mesmo assim
        WITH ranked AS (
            SELECT id,
                   ROW_NUMBER() OVER (
                       PARTITION BY order_id, user_id, type
                       ORDER BY created_at ASC
                   ) AS rn
            FROM public.commissions
        )
        DELETE FROM public.commissions
        WHERE id IN (SELECT id FROM ranked WHERE rn > 1);
    END IF;
END;
$$;

-- =========================================================================
-- PASSO 2: VERSÃO DEFINITIVA DA FUNÇÃO DE COMISSIONAMENTO
-- Guard duplo: (1) type=DIRECT no banco, (2) v_paid_users no loop
-- ON CONFLICT DO NOTHING como última barreira
-- =========================================================================
CREATE OR REPLACE FUNCTION public.calculate_order_commissions_for_order(p_order_id text)
RETURNS boolean AS $$
DECLARE
    v_order             record;
    v_rules             jsonb;
    v_affiliate_pct     numeric;
    v_net_sales         numeric;

    v_current_user_id   text;
    v_current_role      text;
    v_current_manager_id text;

    v_team_rate         numeric;

    v_is_first_node     boolean := true;
    v_safety_counter    integer := 0;
    v_release_days      integer;
    v_exists            boolean;

    -- Controle de slots (vagas) por posição na hierarquia
    v_manager_paid      boolean := false;
    v_supervisor_paid   boolean := false;
    v_ambassador_paid   boolean := false;
    v_director_paid     boolean := false;

    -- Guard contra pagar a mesma pessoa duas vezes
    v_paid_users        text[] := ARRAY[]::text[];
BEGIN
    -- Carregar pedido
    SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
    IF NOT FOUND THEN RETURN false; END IF;

    -- Guard 1: já existe comissão DIRETA → já foi calculado, sair
    SELECT EXISTS (
        SELECT 1 FROM public.commissions
        WHERE order_id = p_order_id AND type = 'DIRECT'
    ) INTO v_exists;
    IF v_exists THEN RETURN false; END IF;

    -- Validações básicas
    IF v_order.affiliate_id IS NULL THEN RETURN false; END IF;
    IF v_order.status NOT IN (
        'APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED'
    ) THEN RETURN false; END IF;

    -- Carregar regras de comissionamento
    SELECT rules INTO v_rules FROM public.app_settings WHERE id = 'default';
    v_affiliate_pct := COALESCE((v_rules->>'AFFILIATE_FIXED_PERCENTAGE')::numeric, 0.15);
    v_release_days  := COALESCE((v_rules->>'RELEASE_DAYS')::integer, 7);

    -- Base de cálculo = total - frete
    v_net_sales := v_order.total - COALESCE(v_order.shipping_cost, 0);
    IF v_net_sales <= 0 THEN RETURN false; END IF;

    -- Subir na árvore de hierarquia
    v_current_user_id := v_order.affiliate_id;

    WHILE v_current_user_id IS NOT NULL AND v_safety_counter < 10 LOOP
        v_safety_counter := v_safety_counter + 1;

        SELECT role, manager_id
        INTO v_current_role, v_current_manager_id
        FROM public.users
        WHERE id = v_current_user_id;

        IF NOT FOUND THEN EXIT; END IF;

        -- Guard 2: mesma pessoa não recebe duas vezes na mesma venda
        IF v_current_user_id = ANY(v_paid_users) THEN EXIT; END IF;
        v_paid_users := array_append(v_paid_users, v_current_user_id);

        IF v_is_first_node THEN
            -- Afiliada que realizou a venda → DIRETA (15% configurável)
            INSERT INTO public.commissions
                (id, order_id, user_id, amount, type, status, release_date)
            VALUES (
                'comm_' || replace(gen_random_uuid()::text, '-', ''),
                v_order.id,
                v_current_user_id,
                round((v_net_sales * v_affiliate_pct)::numeric, 2),
                'DIRECT', 'PENDING',
                v_order.created_at::timestamptz + (v_release_days || ' days')::interval
            )
            ON CONFLICT (order_id, user_id, type) DO NOTHING;  -- barreira final

        ELSE
            v_team_rate := 0;

            -- SLOT 1: primeiro líder acima da afiliada → sempre recebe a taxa de Gestor (5%)
            --         independente do cargo real da pessoa
            IF NOT v_manager_paid THEN
                v_team_rate    := COALESCE((v_rules->>'MANAGER_BASE_PERCENTAGE')::numeric, 0.05);
                v_manager_paid := true;

            -- Demais níveis: por CARGO EXATO (não por posição/slot)
            -- Garante que Diretora Executiva nunca cai na taxa da Embaixadora

            ELSIF NOT v_supervisor_paid AND v_current_role = 'SUPERVISORA' THEN
                v_team_rate       := COALESCE((v_rules->>'SUPERVISOR_PERCENTAGE')::numeric, 0.025);
                v_supervisor_paid := true;

            ELSIF NOT v_ambassador_paid AND v_current_role = 'EMBAIXADORA' THEN
                v_team_rate       := COALESCE((v_rules->>'AMBASSADOR_PERCENTAGE')::numeric, 0.02);
                v_ambassador_paid := true;

            ELSIF NOT v_director_paid AND v_current_role = 'DIRETORA_EXECUTIVA' THEN
                -- Usa o valor configurado no painel (EXECUTIVE_DIRECTOR_PERCENTAGE)
                v_team_rate     := COALESCE((v_rules->>'EXECUTIVE_DIRECTOR_PERCENTAGE')::numeric, 0.01);
                v_director_paid := true;
            END IF;

            IF v_team_rate > 0 THEN
                INSERT INTO public.commissions
                    (id, order_id, user_id, amount, type, status, release_date)
                VALUES (
                    'comm_' || replace(gen_random_uuid()::text, '-', ''),
                    v_order.id,
                    v_current_user_id,
                    round((v_net_sales * v_team_rate)::numeric, 2),
                    'INDIRECT', 'PENDING',
                    v_order.created_at::timestamptz + (v_release_days || ' days')::interval
                )
                ON CONFLICT (order_id, user_id, type) DO NOTHING;  -- barreira final
            END IF;
        END IF;

        v_is_first_node   := false;
        v_current_user_id := v_current_manager_id;
    END LOOP;

    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.calculate_order_commissions_for_order(text) OWNER TO postgres;

-- =========================================================================
-- PASSO 3: RECRIAR O TRIGGER (garantir que usa a função acima)
-- =========================================================================
CREATE OR REPLACE FUNCTION public.trg_fn_calculate_order_commissions()
RETURNS TRIGGER AS $$
BEGIN
    -- Evitar recursão de triggers
    IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;

    IF NEW.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
       AND NEW.affiliate_id IS NOT NULL THEN
        PERFORM public.calculate_order_commissions_for_order(NEW.id);
    END IF;

    IF NEW.status IN ('CANCELLED', 'REFUNDED') THEN
        UPDATE public.commissions SET status = 'BLOCKED' WHERE order_id = NEW.id AND status = 'PENDING';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_fn_calculate_order_commissions() OWNER TO postgres;

DROP TRIGGER IF EXISTS trg_orders_calculate_commissions ON public.orders;
CREATE TRIGGER trg_orders_calculate_commissions
AFTER INSERT OR UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.trg_fn_calculate_order_commissions();

-- =========================================================================
-- PASSO 4: RECALCULAR TUDO DO ZERO COM A FUNÇÃO CORRETA
-- (Apaga apenas PENDING, preserva PAID/BLOCKED)
-- =========================================================================
DO $$
DECLARE
    v_order   record;
    v_count   integer := 0;
BEGIN
    -- Apagar apenas comissões PENDING (não mexe em pagas/bloqueadas)
    DELETE FROM public.commissions WHERE status = 'PENDING';

    -- Resetar flag para que o loop recalcule tudo
    UPDATE public.orders
    SET commission_calculated = false
    WHERE status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
      AND affiliate_id IS NOT NULL;

    -- Recalcular pedido por pedido
    FOR v_order IN
        SELECT id FROM public.orders
        WHERE status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
          AND affiliate_id IS NOT NULL
        ORDER BY created_at ASC   -- mais antigos primeiro para consistência
    LOOP
        PERFORM public.calculate_order_commissions_for_order(v_order.id);
        v_count := v_count + 1;
    END LOOP;

    -- Marcar como calculados
    UPDATE public.orders o
    SET commission_calculated = true
    WHERE o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
      AND o.affiliate_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.commissions c WHERE c.order_id = o.id);

    RAISE NOTICE '✅ % pedidos recalculados com sucesso. UNIQUE constraint garante que nunca mais haverá duplicatas.', v_count;
END;
$$;

-- =========================================================================
-- PASSO 5: VERIFICAÇÃO FINAL - PEDIDO ORD-V_6489
-- =========================================================================
SELECT 
    c.type,
    u.name   AS usuario,
    u.role   AS cargo,
    c.amount,
    c.status,
    c.created_at
FROM public.commissions c
JOIN public.users u ON u.id = c.user_id
WHERE c.order_id = 'ORD-V_6489'
ORDER BY c.type, c.created_at;

-- =========================================================================
-- PASSO 6: VERIFICAÇÃO GERAL - Checar se ainda existe alguma duplicata
-- (Esperado: zero linhas)
-- =========================================================================
SELECT
    order_id,
    user_id,
    type,
    COUNT(*) AS qtd
FROM public.commissions
GROUP BY order_id, user_id, type
HAVING COUNT(*) > 1
ORDER BY qtd DESC;
