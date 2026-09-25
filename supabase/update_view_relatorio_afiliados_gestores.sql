-- =========================================================================
-- Atualização da View: relatorio_afiliados_gestores (Múltiplas Gerações)
-- Com Proteção de Dados ativada (security_invoker = true)
-- Mapeia do gestor direto (1ª Geração) até o 4º nível acima.
-- Baseado estritamente nas configurações de Metas cadastradas na tela:
--   - Afiliado: Meta Pessoal = R$ 50,00 (GOAL_AFFILIATE)
--   - 1º Nível (Gestor / MANAGER):
--       * Meta Pessoal = R$ 50,00 (GOAL_MANAGER_PERSONAL)
--       * Meta de Equipe = R$ 5.000,00 (team_goal ou GOAL_MANAGER_TEAM)
-- =========================================================================

-- 1. Remove a versão anterior da view
DROP VIEW IF EXISTS public.relatorio_afiliados_gestores;

-- 2. Cria a view com a cláusula de proteção de dados (security_invoker = true)
CREATE VIEW public.relatorio_afiliados_gestores 
WITH (security_invoker = true) AS
SELECT 
    -- ---------------------------------------------------------------------
    -- DADOS DO AFILIADO (BASE DA CADEIA)
    -- ---------------------------------------------------------------------
    u.affiliate_code AS codigo,
    u.name AS afiliado,
    u.email AS email_afiliado,
    u.phone,
    u.role,
    u.created_at AS data_adesao,
    
    -- Meta Individual de Venda do Afiliado
    CASE 
        WHEN u.role = 'AFFILIATE' THEN COALESCE((s.rules->>'GOAL_AFFILIATE')::numeric, 50)
        WHEN u.role = 'MANAGER' THEN COALESCE((s.rules->>'GOAL_MANAGER_PERSONAL')::numeric, 50)
        ELSE 0
    END AS meta_venda_afiliado,

    -- ---------------------------------------------------------------------
    -- 1ª GERAÇÃO (GESTOR DIRETO)
    -- ---------------------------------------------------------------------
    m1.name AS gestor_geracao_1,
    m1.role AS cargo_gestor_1,

    -- Meta de Venda da Equipe do Gestor (somente para MANAGER)
    CASE 
        WHEN m1.role = 'MANAGER' THEN COALESCE(NULLIF(m1.team_goal, 0), (s.rules->>'GOAL_MANAGER_TEAM')::numeric, 5000)
        ELSE NULL
    END AS meta_equipe_gestor_1,

    -- Meta Individual de Venda do próprio Gestor
    CASE 
        WHEN m1.role = 'MANAGER' THEN COALESCE((s.rules->>'GOAL_MANAGER_PERSONAL')::numeric, 50)
        ELSE NULL
    END AS meta_pessoal_gestor_1,

    -- ---------------------------------------------------------------------
    -- 2ª GERAÇÃO (GESTOR DO GESTOR DIRETO)
    -- ---------------------------------------------------------------------
    m2.name AS gestor_geracao_2,
    m2.role AS cargo_gestor_2,

    -- ---------------------------------------------------------------------
    -- 3ª GERAÇÃO
    -- ---------------------------------------------------------------------
    m3.name AS gestor_geracao_3,
    m3.role AS cargo_gestor_3,

    -- ---------------------------------------------------------------------
    -- 4ª GERAÇÃO
    -- ---------------------------------------------------------------------
    m4.name AS gestor_geracao_4,
    m4.role AS cargo_gestor_4

FROM public.users u
-- 1º Nível: Gestor direto do afiliado 'u'
LEFT JOIN public.users m1 ON u.manager_id = m1.id
-- 2º Nível: Gestor do gestor direto 'm1'
LEFT JOIN public.users m2 ON m1.manager_id = m2.id
-- 3º Nível: Gestor do gestor 'm2'
LEFT JOIN public.users m3 ON m2.manager_id = m3.id
-- 4º Nível: Gestor do gestor 'm3'
LEFT JOIN public.users m4 ON m3.manager_id = m4.id

-- Configurações globais (tabela de settings única)
LEFT JOIN (
    SELECT rules FROM public.app_settings WHERE id = 'default' LIMIT 1
) s ON true;

-- 3. Garante que a proteção de dados (Security Invoker) esteja ativada
ALTER VIEW public.relatorio_afiliados_gestores SET (security_invoker = true);

-- 4. Concede permissão de leitura para anon, authenticated e service_role (PowerBI / REST API)
GRANT SELECT ON public.relatorio_afiliados_gestores TO anon, authenticated, service_role;
