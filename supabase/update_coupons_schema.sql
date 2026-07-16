-- Migração para aprimorar os Cupons de Desconto com vigência temporal, restrições de produtos/categorias/subcategorias e uso único.

-- Adiciona a coluna start_date
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS start_date DATE;

-- Adiciona a coluna end_date
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS end_date DATE;

-- Adiciona a coluna start_time
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS start_time TIME WITHOUT TIME ZONE;

-- Adiciona a coluna end_time
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS end_time TIME WITHOUT TIME ZONE;

-- Adiciona a coluna is_single_use
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS is_single_use BOOLEAN DEFAULT false;

-- Adiciona a coluna is_active
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;

-- Adiciona a coluna applicable_products (Array de IDs de produtos)
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS applicable_products TEXT[] DEFAULT '{}'::TEXT[];

-- Adiciona a coluna applicable_categories (Array de IDs de categorias)
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS applicable_categories TEXT[] DEFAULT '{}'::TEXT[];

-- Adiciona a coluna applicable_subcategories (Array de IDs de subcategorias)
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS applicable_subcategories TEXT[] DEFAULT '{}'::TEXT[];

-- Adiciona a coluna max_uses (Quantidade limite que o cupom pode ser utilizado)
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS max_uses INTEGER;

-- Comentários explicativos para documentação da tabela
COMMENT ON COLUMN coupons.start_date IS 'Data de início em que o cupom passa a ser válido';
COMMENT ON COLUMN coupons.end_date IS 'Data limite em que o cupom expira';
COMMENT ON COLUMN coupons.start_time IS 'Hora do dia de início da vigência do cupom';
COMMENT ON COLUMN coupons.end_time IS 'Hora do dia do término da vigência do cupom';
COMMENT ON COLUMN coupons.is_single_use IS 'Define se o cupom deve ser inativado logo após o primeiro uso';
COMMENT ON COLUMN coupons.is_active IS 'Status atual do cupom (permitindo desativação manual ou automática)';
COMMENT ON COLUMN coupons.applicable_products IS 'Lista de IDs de produtos aos quais o cupom se aplica';
COMMENT ON COLUMN coupons.applicable_categories IS 'Lista de IDs de categorias às quais o cupom se aplica';
COMMENT ON COLUMN coupons.applicable_subcategories IS 'Lista de IDs de subcategorias às quais o cupom se aplica';
COMMENT ON COLUMN coupons.max_uses IS 'Quantidade máxima de utilizações permitidas para o cupom';
