-- Função para calcular comissões baseadas em percentuais exatos (Por Vaga / Slot)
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
    
    -- Flags para controle de pagamento por Vaga (Slot)
    v_manager_paid boolean := false;
    v_supervisor_paid boolean := false;
    v_ambassador_paid boolean := false;
    v_director_paid boolean := false;
BEGIN
    -- Carregar Pedido
    SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
    IF NOT FOUND THEN RETURN false; END IF;

    -- Verificar se já existe comissão calculada
    SELECT EXISTS (
        SELECT 1 FROM public.commissions WHERE order_id = p_order_id AND type = 'DIRECT'
    ) INTO v_exists;
    IF v_exists THEN RETURN false; END IF;

    IF v_order.affiliate_id IS NULL THEN RETURN false; END IF;
    IF v_order.status NOT IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED') THEN RETURN false; END IF;

    -- Carregar Regras
    SELECT rules INTO v_rules FROM public.app_settings WHERE id = 'default';
    v_affiliate_pct := COALESCE((v_rules->>'AFFILIATE_FIXED_PERCENTAGE')::numeric, 0.15);
    v_release_days  := COALESCE((v_rules->>'RELEASE_DAYS')::integer, 7);

    v_net_sales := v_order.total - COALESCE(v_order.shipping_cost, 0);
    IF v_net_sales <= 0 THEN RETURN false; END IF;

    -- Iniciar a subida na árvore
    v_current_user_id := v_order.affiliate_id;

    WHILE v_current_user_id IS NOT NULL AND v_safety_counter < 10 LOOP
        v_safety_counter := v_safety_counter + 1;
        
        -- Carregar usuário atual
        SELECT role, manager_id INTO v_current_role, v_current_manager_id 
        FROM public.users WHERE id = v_current_user_id;
        
        IF NOT FOUND THEN EXIT; END IF;

        IF v_is_first_node THEN
            -- Primeiro nível: Afiliada (ou qualquer parceiro que realizou a venda diretamente) ganha sempre 15% (ou valor configurado)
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
            -- Níveis superiores: Pagamento por VAGA (Slot) e não por Cargo Fixo
            v_team_rate := 0;
            
            -- Se a vaga de Gestor ainda não foi paga, o PRIMEIRO líder (não importa o cargo) recebe a comissão de Gestor
            IF NOT v_manager_paid THEN
                v_team_rate := COALESCE((v_rules->>'MANAGER_BASE_PERCENTAGE')::numeric, 0.05);
                v_manager_paid := true;
            
            -- Se a vaga de Gestor já foi paga, a PRÓXIMA líder que for Supervisora ou superior recebe a vaga de Supervisora
            ELSIF NOT v_supervisor_paid AND v_current_role IN ('SUPERVISORA', 'EMBAIXADORA', 'DIRETORA_EXECUTIVA') THEN
                v_team_rate := COALESCE((v_rules->>'SUPERVISOR_PERCENTAGE')::numeric, 0.025);
                v_supervisor_paid := true;
                
            -- Se a vaga de Supervisora já foi paga, a PRÓXIMA líder que for Embaixadora ou superior recebe a vaga de Embaixadora
            ELSIF NOT v_ambassador_paid AND v_current_role IN ('EMBAIXADORA', 'DIRETORA_EXECUTIVA') THEN
                v_team_rate := COALESCE((v_rules->>'AMBASSADOR_PERCENTAGE')::numeric, 0.02);
                v_ambassador_paid := true;
                
            -- Se a vaga de Embaixadora já foi paga, a PRÓXIMA líder que for Diretora Executiva recebe a vaga dela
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
        
        -- Subir para o próximo líder
        v_current_user_id := v_current_manager_id;
    END LOOP;

    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

