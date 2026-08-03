-- 1. Adiciona a coluna target_role à tabela contracts se não existir
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS target_role user_role;

-- 1.1 Remove restrição de unicidade antiga da versão e cria uma composta com a função
ALTER TABLE contracts DROP CONSTRAINT IF EXISTS contracts_version_key;
DROP INDEX IF EXISTS contracts_version_role_idx;
DROP INDEX IF EXISTS contracts_version_null_role_idx;

CREATE UNIQUE INDEX contracts_version_role_idx ON contracts (version, target_role) WHERE target_role IS NOT NULL;
CREATE UNIQUE INDEX contracts_version_null_role_idx ON contracts (version) WHERE target_role IS NULL;

-- 1.2 Remove versões anteriores da função RPC para evitar conflito de sobrecarga (overloading)
DROP FUNCTION IF EXISTS check_contract_status(text);
DROP FUNCTION IF EXISTS check_contract_status(uuid);

-- 2. Atualiza a função check_contract_status para filtrar de acordo com o cargo do usuário
CREATE OR REPLACE FUNCTION check_contract_status(p_user_id text)
RETURNS json AS $$
DECLARE
  v_user_role user_role;
  v_active_contract record;
  v_has_accepted boolean;
  v_acceptance record;
BEGIN
  -- Obtém o cargo do usuário
  SELECT role INTO v_user_role FROM users WHERE id = p_user_id;
  
  -- Busca o contrato ativo para o cargo do usuário. Se não houver, busca um contrato ativo Geral (target_role IS NULL)
  SELECT * INTO v_active_contract 
  FROM contracts
  WHERE is_active = true 
    AND (target_role = v_user_role OR (target_role IS NULL))
  ORDER BY 
    CASE WHEN target_role = v_user_role THEN 1 ELSE 2 END,
    created_at DESC
  LIMIT 1;

  IF v_active_contract.id IS NULL THEN
    RETURN json_build_object(
      'hasAccepted', true,
      'contract', null,
      'userId', p_user_id
    );
  END IF;

  -- Verifica se o usuário já aceitou este contrato específico
  SELECT * INTO v_acceptance 
  FROM contract_acceptances
  WHERE user_id = p_user_id AND contract_id = v_active_contract.id;

  IF v_acceptance.id IS NOT NULL THEN
    v_has_accepted := true;
  ELSE
    v_has_accepted := false;
  END IF;

  RETURN json_build_object(
    'hasAccepted', v_has_accepted,
    'contract', json_build_object(
      'id', v_active_contract.id,
      'version', v_active_contract.version,
      'content', v_active_contract.content,
      'content_hash', v_active_contract.content_hash,
      'is_active', v_active_contract.is_active,
      'target_role', v_active_contract.target_role,
      'created_at', v_active_contract.created_at
    ),
    'userId', p_user_id,
    'acceptance', CASE WHEN v_acceptance.id IS NOT NULL THEN row_to_json(v_acceptance) ELSE null END
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
