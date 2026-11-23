-- ==============================================================================
-- SCRIPT DE ENDURECIMENTO DE SEGURANÇA (RLS & CREDENCIAIS) - ONBIO
-- PROJETO SUPABASE: kvidtdqphevzxbpbkadq (Produção)
-- Executar no Supabase Dashboard -> SQL Editor
-- ==============================================================================

-- 1. ZERAR HASHES DE SENHA LEGADOS NA TABELA PÚBLICA public.users
-- A autenticação é 100% gerenciada pelo Supabase Auth (auth.users).
-- Nenhuma tela do frontend consome o hash legado de password de public.users.
UPDATE public.users
SET password = NULL
WHERE password IS NOT NULL;

-- 2. AJUSTAR A FUNÇÃO RPC get_payment_config_safely
-- Primeiro descartamos a assinatura antiga para evitar o erro 42P13
DROP FUNCTION IF EXISTS public.get_payment_config_safely();

-- Recriamos a função com a assinatura segura:
-- Garante que requisições públicas (anon) recebam APENAS a chave pública (mercadopago_public_key)
-- e o status (mercadopago_enabled), omitindo ou anulando access_token e client_secret.
CREATE OR REPLACE FUNCTION public.get_payment_config_safely()
RETURNS TABLE (
    id UUID,
    mercadopago_enabled BOOLEAN,
    mercadopago_public_key TEXT,
    mercadopago_access_token TEXT,
    mercadopago_webhook_secret TEXT,
    direct_pix_key TEXT
) 
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
    is_admin BOOLEAN := FALSE;
BEGIN
    -- Verifica se o usuário autenticado é ADMIN
    IF auth.uid() IS NOT NULL THEN
        SELECT (role = 'ADMIN') INTO is_admin
        FROM public.users
        WHERE auth_id = auth.uid()
        LIMIT 1;
    END IF;

    IF is_admin IS TRUE THEN
        -- Administrador logado pode ver as chaves completas
        RETURN QUERY
        SELECT 
            p.id,
            p.mercadopago_enabled,
            p.mercadopago_public_key,
            p.mercadopago_access_token,
            p.mercadopago_webhook_secret,
            p.direct_pix_key
        FROM public.payment_config p
        LIMIT 1;
    ELSE
        -- Usuário anônimo ou cliente comum: retorna apenas chaves públicas necessárias para o checkout/SDK
        RETURN QUERY
        SELECT 
            p.id,
            p.mercadopago_enabled,
            p.mercadopago_public_key,
            CAST(NULL AS TEXT) AS mercadopago_access_token,
            CAST(NULL AS TEXT) AS mercadopago_webhook_secret,
            p.direct_pix_key
        FROM public.payment_config p
        LIMIT 1;
    END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_payment_config_safely() TO anon, authenticated;

-- 3. AJUSTAR RLS DA TABELA payment_config
-- Impede que a tabela crua seja lida diretamente via REST por anon para extrair o access token
ALTER TABLE public.payment_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payment_config_select_admin" ON public.payment_config;
DROP POLICY IF EXISTS "payment_config_all_admin" ON public.payment_config;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.payment_config;
DROP POLICY IF EXISTS "Allow anon read" ON public.payment_config;

-- Apenas admins podem ler/escrever diretamente na tabela física (via painel Admin)
CREATE POLICY "payment_config_admin_full"
ON public.payment_config
FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.users
        WHERE auth_id = auth.uid() AND role = 'ADMIN'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.users
        WHERE auth_id = auth.uid() AND role = 'ADMIN'
    )
);

-- 4. RESTRINGIR ACESSO DIRETO À TABELA bling_config
ALTER TABLE public.bling_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bling_config_admin_only" ON public.bling_config;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.bling_config;

CREATE POLICY "bling_config_admin_only"
ON public.bling_config
FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.users
        WHERE auth_id = auth.uid() AND role = 'ADMIN'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.users
        WHERE auth_id = auth.uid() AND role = 'ADMIN'
    )
);

-- ==============================================================================
-- FIM DO SCRIPT
-- ==============================================================================
