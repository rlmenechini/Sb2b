-- =========================================================================
-- MIGRAÇÃO DEFINITIVA: PREVENÇÃO DE E-MAILS DUPLICADOS (CASE-INSENSITIVE)
-- =========================================================================
-- Este script:
-- 1. Remove a constraint antiga 'users_email_key' (que era case-sensitive e causava erro de colisão)
-- 2. Identifica e resolve TODAS as duplicatas (ativas ou excluídas)
--    Preserva o usuário ativo com auth_id e reatribui pedidos/comissões
-- 3. Normaliza todos os e-mails para minúsculo
-- 4. Cria Trigger automática para sempre forçar e-mails em minúsculo
-- 5. Cria Índice UNIQUE (LOWER(TRIM(email))) permanente
-- =========================================================================

-- PASSO 1: Remover a constraint antiga users_email_key para permitir a normalização sem travar
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'users_email_key'
    ) THEN
        ALTER TABLE public.users DROP CONSTRAINT users_email_key;
        RAISE NOTICE 'Constraint antiga users_email_key removida com sucesso.';
    END IF;
END $$;

-- PASSO 2: Tratamento de TODAS as duplicatas (incluindo deletadas/antigas)
DO $$
DECLARE
    dup RECORD;
    keep_id TEXT;
    remove_id TEXT;
    v_total_dups INT := 0;
BEGIN
    FOR dup IN (
        SELECT LOWER(TRIM(email)) as email_norm, COUNT(*) as qtd
        FROM public.users
        WHERE email IS NOT NULL
        GROUP BY LOWER(TRIM(email))
        HAVING COUNT(*) > 1
    ) LOOP
        v_total_dups := v_total_dups + 1;

        -- Prioridade para escolher o registro principal que será mantido:
        -- 1º: deleted_at IS NULL (registro ativo)
        -- 2º: auth_id IS NOT NULL (possui login no Supabase Auth)
        -- 3º: created_at mais antigo
        SELECT id INTO keep_id
        FROM public.users
        WHERE LOWER(TRIM(email)) = dup.email_norm
        ORDER BY (deleted_at IS NULL) DESC, (auth_id IS NOT NULL) DESC, created_at ASC
        LIMIT 1;

        RAISE NOTICE 'Processando e-mail [%]: mantendo ID principal [%]', dup.email_norm, keep_id;

        -- Para cada registro secundário duplicado deste e-mail
        FOR remove_id IN (
            SELECT id
            FROM public.users
            WHERE LOWER(TRIM(email)) = dup.email_norm 
              AND id <> keep_id
        ) LOOP
            RAISE NOTICE '--> Mesclando dados do ID duplicado [%] no principal [%]', remove_id, keep_id;

            -- Transferir pedidos do cliente para o ID principal
            UPDATE public.orders 
            SET customer_id = keep_id 
            WHERE customer_id = remove_id;

            -- Transferir liderados/equipe para o ID principal
            UPDATE public.users 
            SET manager_id = keep_id 
            WHERE manager_id = remove_id;

            -- Remover comissões duplicadas do secundário caso já existam no principal
            DELETE FROM public.commissions c_old
            WHERE c_old.user_id = remove_id
              AND EXISTS (
                  SELECT 1 FROM public.commissions c_main
                  WHERE c_main.user_id = keep_id
                    AND c_main.order_id = c_old.order_id
                    AND c_main.type = c_old.type
              );

            -- Transferir comissões restantes para o ID principal
            UPDATE public.commissions 
            SET user_id = keep_id 
            WHERE user_id = remove_id;

            -- Renomear o e-mail do registro secundário para liberar o e-mail oficial
            UPDATE public.users 
            SET email = LOWER(TRIM(email)) || '_dup_' || SUBSTRING(remove_id FROM 1 FOR 8),
                deleted_at = COALESCE(deleted_at, NOW())
            WHERE id = remove_id;
        END LOOP;
    END LOOP;

    RAISE NOTICE 'Total de grupos de e-mails duplicados resolvidos: %', v_total_dups;
END $$;

-- PASSO 3: Normalizar todos os e-mails para minúsculo e sem espaços
UPDATE public.users 
SET email = LOWER(TRIM(email)) 
WHERE email IS NOT NULL AND email != LOWER(TRIM(email));

-- PASSO 4: Criar Trigger para garantir que NENHUM INSERT ou UPDATE grave e-mail em maiúsculo
CREATE OR REPLACE FUNCTION trg_users_normalize_email()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.email IS NOT NULL THEN
        NEW.email := LOWER(TRIM(NEW.email));
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_normalize_email_trigger ON public.users;
CREATE TRIGGER trg_users_normalize_email_trigger
BEFORE INSERT OR UPDATE OF email ON public.users
FOR EACH ROW
EXECUTE FUNCTION trg_users_normalize_email();

-- PASSO 5: Criar Índice UNIQUE Case-Insensitive permanente
DROP INDEX IF EXISTS idx_users_email_lower;
CREATE UNIQUE INDEX idx_users_email_lower 
ON public.users (LOWER(TRIM(email))) 
WHERE email IS NOT NULL AND deleted_at IS NULL;

DO $$
BEGIN
    RAISE NOTICE '✅ Sucesso! Constraint antiga removida, duplicatas mescladas, Trigger e Índice UNIQUE ativados.';
END $$;
