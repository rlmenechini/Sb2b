-- Adiciona novos campos na tabela campaigns para suportar desconto por categoria/subcategoria/produto
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS discount_percentage numeric;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS target_type text DEFAULT 'PRODUCT'; -- 'CATEGORY' | 'SUBCATEGORY' | 'PRODUCT' | 'ALL'
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS target_ids text[] DEFAULT '{}'; -- Array de IDs correspondentes ao target_type

-- Garante que start_date e end_date aceitam data e hora (timestamp com time zone)
ALTER TABLE campaigns ALTER COLUMN start_date TYPE timestamptz USING start_date::timestamptz;
ALTER TABLE campaigns ALTER COLUMN end_date TYPE timestamptz USING end_date::timestamptz;
