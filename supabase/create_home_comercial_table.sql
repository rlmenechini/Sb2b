-- Criar a tabela de versões da Home Comercial
CREATE TABLE IF NOT EXISTS public.home_comercial_versions (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    config JSONB NOT NULL,
    is_active BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

-- Indexar para busca rápida da versão ativa
CREATE INDEX IF NOT EXISTS idx_home_comercial_versions_active ON public.home_comercial_versions (is_active) WHERE is_active = true;

-- Habilitar RLS (Row Level Security)
ALTER TABLE public.home_comercial_versions ENABLE ROW LEVEL SECURITY;

-- Remover políticas antigas se existirem
DROP POLICY IF EXISTS "Permitir leitura pública da versão ativa" ON public.home_comercial_versions;
DROP POLICY IF EXISTS "Permitir controle total para administradores" ON public.home_comercial_versions;

-- Criar políticas de RLS
CREATE POLICY "Permitir leitura pública da versão ativa" ON public.home_comercial_versions
    FOR SELECT USING (true);

CREATE POLICY "Permitir controle total para administradores" ON public.home_comercial_versions
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE users.auth_id = auth.uid() AND users.role = 'ADMIN'
        )
    );
