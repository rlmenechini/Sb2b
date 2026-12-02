-- Adiciona suporte a desconto percentual individual por variação de embalagem, produto, categoria ou subcategoria nas campanhas
ALTER TABLE public.campaigns
ADD COLUMN IF NOT EXISTS target_discounts JSONB DEFAULT '{}'::jsonb;
