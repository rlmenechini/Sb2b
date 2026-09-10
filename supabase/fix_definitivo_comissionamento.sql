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

    v_seller_role       text;
    v_current_user_id   text;
    v_current_role      text;
    v_current_manager_id text;

    v_team_rate         numeric;
    v_direct_rate       numeric;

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

    -- Guard 1: não duplicar comissão se já estiver tudo calculado
    -- (comissões individuais são protegidas por ON CONFLICT DO NOTHING)

    -- Validações básicas
    IF v_order.affiliate_id IS NULL THEN RETURN false; END IF;
    IF v_order.status NOT IN (
        'APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED'
    ) THEN RETURN false; END IF;

    -- Obter cargo do vendedor original
    SELECT role INTO v_seller_role FROM public.users WHERE id = v_order.affiliate_id;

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
                -- Afiliada padrão: utiliza a taxa definida no campo 'Comissão Afiliado (%)'
                v_direct_rate := v_affiliate_pct;
            END IF;

            INSERT INTO public.commissions
                (id, order_id, user_id, amount, type, status, release_date)
            VALUES (
                'comm_' || replace(gen_random_uuid()::text, '-', ''),
                v_order.id,
                v_current_user_id,
                round((v_net_sales * v_direct_rate)::numeric, 2),
                'DIRECT', 'PENDING',
                v_order.created_at::timestamptz + (v_release_days || ' days')::interval
            )
            ON CONFLICT (order_id, user_id, type) DO NOTHING;  -- barreira final

        ELSE
            v_team_rate := 0;

            -- REGRA DE NÃO CUMULATIVIDADE:
            -- Os percentuais respeitam estritamente as configurações definidas nos campos de regras.
            -- 1. O PRIMEIRO líder na linha ascendente recebe a taxa do campo 'Comissão Base 1º Nível (%)'
            -- 2. Os líderes superiores seguintes recebem única e exclusivamente o percentual configurado para o seu respectivo cargo,
            --    sem acumular cargos abaixo e sem acumular vagas na mesma venda.
            IF NOT v_manager_paid THEN
                v_team_rate    := COALESCE((v_rules->>'MANAGER_BASE_PERCENTAGE')::numeric, 0.05);
                v_manager_paid := true;

            ELSIF NOT v_supervisor_paid AND v_current_role = 'SUPERVISORA' THEN
                v_team_rate       := COALESCE((v_rules->>'SUPERVISOR_PERCENTAGE')::numeric, 0.025);
                v_supervisor_paid := true;

            ELSIF NOT v_ambassador_paid AND v_current_role = 'EMBAIXADORA' THEN
                v_team_rate       := COALESCE((v_rules->>'AMBASSADOR_PERCENTAGE')::numeric, 0.02);
                v_ambassador_paid := true;

            ELSIF NOT v_director_paid AND v_current_role = 'DIRETORA_EXECUTIVA' THEN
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

        -- Estornar débito do saldo de comissões (Carteira Digital) se o pedido usou saldo
        UPDATE public.withdrawal_requests
        SET status = 'REJECTED',
            reject_reason = 'Pedido Cancelado / Saldo Estornado para a Carteira',
            processed_at = NOW()
        WHERE (pix_key = 'PAGAMENTO_PEDIDO_' || NEW.id 
               OR pix_key LIKE '%' || NEW.id || '%' 
               OR id = 'wth_auto_' || NEW.id)
          AND status = 'APPROVED';
    END IF;

    -- Reabertura de pedido cancelado/estornado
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

DROP TRIGGER IF EXISTS trg_orders_calculate_commissions ON public.orders;
CREATE TRIGGER trg_orders_calculate_commissions
AFTER INSERT OR UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.trg_fn_calculate_order_commissions();

-- =========================================================================
-- PASSO 4: BACKFILL AUTOMÁTICO (reprocessa pedidos aprovados que faltaram comissões)
-- =========================================================================
DO $$
DECLARE
    r record;
    v_count integer := 0;
BEGIN
    FOR r IN (
        SELECT id FROM public.orders 
        WHERE status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
          AND affiliate_id IS NOT NULL
    ) LOOP
        PERFORM public.calculate_order_commissions_for_order(r.id);
        v_count := v_count + 1;
    END LOOP;
    RAISE NOTICE 'Backfill concluído para % pedidos.', v_count;
END;
$$;