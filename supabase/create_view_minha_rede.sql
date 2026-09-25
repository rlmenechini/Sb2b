-- =========================================================================
-- ONBIO: VIEW RECURSIVA — Rede Completa por Hierarquia (security_invoker)
-- =========================================================================
-- Cada usuário autenticado vê APENAS a sua própria rede descendente.
-- O ponto de partida da CTE é auth.uid() — o próprio usuário logado.
--
-- Colunas retornadas:
--   id_usuario         → ID único do usuário
--   nome               → Nome completo
--   email              → E-mail
--   telefone           → Telefone
--   cargo              → Role: MANAGER, AFFILIATE, etc.
--   codigo             → Código de afiliado
--   geracao            → Nível (0 = o próprio usuário, 1 = diretos, ...)
--   id_gestor_direto   → ID do gestor imediato acima
--   nome_gestor_direto → Nome do gestor imediato acima
--   caminho_nomes      → Trilha: "Clayton > Monique > João > Pedro"
--   data_adesao        → Data de cadastro
-- =========================================================================

DROP VIEW IF EXISTS public.view_minha_rede;

CREATE VIEW public.view_minha_rede
WITH (security_invoker = true) AS

WITH RECURSIVE rede AS (

    -- -----------------------------------------------------------------------
    -- Nó raiz: o próprio usuário autenticado (auth.uid())
    -- Cada um vê apenas a SUA rede a partir de si mesmo.
    -- -----------------------------------------------------------------------
    SELECT
        u.id,
        u.name,
        u.email,
        u.phone,
        u.role,
        u.affiliate_code,
        u.manager_id,
        u.created_at,
        NULL::text  AS id_gestor_direto,
        NULL::text  AS nome_gestor_direto,
        0           AS geracao,
        ARRAY[u.id] AS caminho_ids,
        u.name      AS caminho_nomes
    FROM public.users u
    WHERE u.id = auth.uid()::text    -- começa pelo usuário logado (cast uuid→text)
      AND u.deleted_at IS NULL

    UNION ALL

    -- -----------------------------------------------------------------------
    -- Nós filhos: desce recursivamente pelos subordinados diretos
    -- (quem tem manager_id = nó atual)
    -- -----------------------------------------------------------------------
    SELECT
        u.id,
        u.name,
        u.email,
        u.phone,
        u.role,
        u.affiliate_code,
        u.manager_id,
        u.created_at,
        r.id                                   AS id_gestor_direto,
        r.name                                 AS nome_gestor_direto,
        r.geracao + 1                          AS geracao,
        r.caminho_ids || u.id                  AS caminho_ids,
        r.caminho_nomes || ' > ' || u.name     AS caminho_nomes
    FROM public.users u
    JOIN rede r ON u.manager_id = r.id      -- subordinados do nó atual
    WHERE NOT u.id = ANY(r.caminho_ids)     -- proteção contra referência circular
      AND r.geracao < 4                     -- limite de até 4ª geração (0 a 4)
      AND u.deleted_at IS NULL

)

SELECT
    id                  AS id_usuario,
    name                AS nome,
    email,
    phone               AS telefone,
    role                AS cargo,
    affiliate_code      AS codigo,
    geracao,
    id_gestor_direto,
    nome_gestor_direto,
    caminho_nomes,
    created_at          AS data_adesao
FROM rede
ORDER BY geracao, nome;

-- security_invoker faz auth.uid() resolver por requisição (isolamento por usuário)
ALTER VIEW public.view_minha_rede SET (security_invoker = true);

-- Apenas usuários autenticados podem ler (anon não acessa)
GRANT SELECT ON public.view_minha_rede TO authenticated, service_role;

-- =========================================================================
-- COMO FUNCIONA O ISOLAMENTO POR USUÁRIO
-- =========================================================================
-- security_invoker = true → a view executa com as permissões do usuário
-- autenticado. auth.uid() retorna o ID do JWT do usuário logado.
--
-- Resultado por usuário logado:
--   Clayton  → vê geração 0 (ele) + 1 (Monique) + 2 (João) + 3 (Pedro)
--   Monique  → vê geração 0 (ela) + 1 (João)    + 2 (Pedro)
--   João     → vê geração 0 (ele) + 1 (Pedro)
--   Pedro    → vê só geração 0 (ele mesmo)
-- =========================================================================

-- =========================================================================
-- EXEMPLOS DE USO (no SQL Editor ou via Supabase client)
-- =========================================================================

-- 1. Ver toda a minha rede:
-- SELECT * FROM public.view_minha_rede;

-- 2. Ver somente gestores da minha rede:
-- SELECT * FROM public.view_minha_rede WHERE cargo = 'MANAGER';

-- 3. Ver somente afiliados da minha rede:
-- SELECT * FROM public.view_minha_rede WHERE cargo = 'AFFILIATE';

-- 4. Contar por nível de profundidade:
-- SELECT geracao, cargo, COUNT(*) AS total
-- FROM public.view_minha_rede
-- GROUP BY geracao, cargo
-- ORDER BY geracao, cargo;

-- 5. Ver apenas subordinados diretos (geração 1):
-- SELECT * FROM public.view_minha_rede WHERE geracao = 1;
-- =========================================================================
