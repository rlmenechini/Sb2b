-- =========================================================================
-- DIAGNÓSTICO: Verificar schema da tabela commissions e testar insert
-- Rode este script no SQL Editor do Supabase para diagnosticar o problema
-- =========================================================================

-- 1. Ver colunas da tabela commissions
SELECT 
    column_name, 
    data_type, 
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public' 
  AND table_name = 'commissions'
ORDER BY ordinal_position;
