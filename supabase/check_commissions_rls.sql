-- =========================================================================
-- CORREÇÃO: RLS DA TABELA COMMISSIONS + REEXECUÇÃO DO BACKFILL
-- ONBIO - v3 (Fix RLS + Backfill correto)
-- =========================================================================

-- 1. VERIFICAR RLS ATUAL DA TABELA COMMISSIONS
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE tablename = 'commissions';

-- 2. LISTAR TODAS AS POLICIES EXISTENTES
SELECT policyname, cmd, roles, qual, with_check
FROM pg_policies 
WHERE tablename = 'commissions';
