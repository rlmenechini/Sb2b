-- Criação da tabela de campanhas (Campaigns)
CREATE TABLE IF NOT EXISTS public.campaigns (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    name text NOT NULL,
    objective text,
    start_date timestamptz NOT NULL,
    end_date timestamptz NOT NULL,
    status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'ACTIVE', 'PAUSED', 'ENDED')),
    product_ids text[] DEFAULT '{}',
    coupon_id uuid, -- Opcional: Referência a um cupom de desconto associado
    prize_description text,
    prizes jsonb DEFAULT '[]'::jsonb, -- Armazena posições e prêmios: [{ "position": 1, "description": "TV" }]
    
    -- Tipo de Campanha
    campaign_type text DEFAULT 'DEFAULT',
    value_tiers jsonb DEFAULT '[]'::jsonb,
    
    -- Configuração Leve X Pague Y (BOGO)
    buy_quantity integer DEFAULT 1,
    get_quantity integer DEFAULT 1,
    
    sales_goal numeric,
    revenue_goal numeric,
    sales_achieved numeric DEFAULT 0,
    revenue_achieved numeric DEFAULT 0,
    
    -- Configuração de descontos da campanha
    discount_percentage numeric,
    target_type text DEFAULT 'PRODUCT' CHECK (target_type IN ('CATEGORY', 'SUBCATEGORY', 'PRODUCT', 'ALL')),
    target_ids text[] DEFAULT '{}',
    
    -- Timestamps
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);

-- Habilitar a política de segurança de linha (RLS)
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;

-- Política 1: Todos podem ver campanhas
-- Caso você queira que clientes vejam promoções ativas no site
CREATE POLICY "Leitura publica de campanhas" 
ON public.campaigns FOR SELECT 
USING (true);

-- Política 2: Somente administradores podem criar, editar e deletar campanhas
CREATE POLICY "Admins controlam campanhas"
ON public.campaigns
FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.users 
        WHERE users.auth_id = auth.uid() 
        AND users.role = 'ADMIN'
    )
);

-- Função para atualizar automaticamente a coluna updated_at
CREATE OR REPLACE FUNCTION public.update_campaign_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger para invocar a função a cada update na tabela
DROP TRIGGER IF EXISTS trg_campaigns_updated_at ON public.campaigns;
CREATE TRIGGER trg_campaigns_updated_at
BEFORE UPDATE ON public.campaigns
FOR EACH ROW
EXECUTE FUNCTION public.update_campaign_updated_at();

-- Se você possuir uma tabela de "coupons", descomente a linha abaixo para criar a Chave Estrangeira:
-- ALTER TABLE public.campaigns ADD CONSTRAINT fk_campaign_coupon FOREIGN KEY (coupon_id) REFERENCES public.coupons(id) ON DELETE SET NULL;
