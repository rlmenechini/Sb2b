-- Adiciona o campo campaign_id na tabela orders
ALTER TABLE public.orders 
ADD COLUMN IF NOT EXISTS campaign_id UUID REFERENCES public.campaigns(id) ON DELETE SET NULL;

-- Atualiza a visualização ou cache (opcional mas recomendado)
NOTIFY pgrst, 'reload schema';
