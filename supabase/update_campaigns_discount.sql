-- Adiciona novos campos na tabela campaigns para suportar desconto por categoria/subcategoria/produto
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS discount_percentage numeric;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS target_type text DEFAULT 'PRODUCT'; -- 'CATEGORY' | 'SUBCATEGORY' | 'PRODUCT' | 'ALL'
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS target_ids text[] DEFAULT '{}'; -- Array de IDs correspondentes ao target_type
