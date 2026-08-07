-- SQL para adicionar a coluna show_fragrance na tabela products
ALTER TABLE products ADD COLUMN show_fragrance BOOLEAN DEFAULT TRUE;
