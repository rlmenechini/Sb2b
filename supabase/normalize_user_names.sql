-- Padroniza os nomes de todos os usuários na tabela public.users:
-- Tudo em minúscula com a primeira letra de nome e sobrenome em maiúscula,
-- mantendo preposições comuns (da, de, do, das, dos, e) em minúscula quando não forem a primeira palavra.

CREATE OR REPLACE FUNCTION public.format_person_name_ptbr(input_name TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  cleaned TEXT;
  words TEXT[];
  w TEXT;
  idx INT;
  result_words TEXT[] := '{}';
BEGIN
  IF input_name IS NULL THEN
    RETURN NULL;
  END IF;

  cleaned := regexp_replace(btrim(lower(input_name)), '\s+', ' ', 'g');
  IF cleaned = '' THEN
    RETURN '';
  END IF;

  words := string_to_array(cleaned, ' ');
  FOR idx IN 1 .. array_length(words, 1) LOOP
    w := words[idx];
    IF idx > 1 AND w = ANY (ARRAY['da', 'de', 'do', 'das', 'dos', 'e']) THEN
      result_words := array_append(result_words, w);
    ELSE
      result_words := array_append(result_words, upper(left(w, 1)) || substr(w, 2));
    END IF;
  END LOOP;

  RETURN array_to_string(result_words, ' ');
END;
$$;

-- Atualiza todos os usuários já cadastrados no banco
UPDATE public.users
SET name = public.format_person_name_ptbr(name)
WHERE name IS NOT NULL
  AND name <> public.format_person_name_ptbr(name);

-- Garante a padronização automática também em novos cadastros ou edições diretas no banco
CREATE OR REPLACE FUNCTION public.trg_normalize_user_name()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.name IS NOT NULL THEN
    NEW.name := public.format_person_name_ptbr(NEW.name);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_normalize_name ON public.users;

CREATE TRIGGER trg_users_normalize_name
BEFORE INSERT OR UPDATE OF name ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.trg_normalize_user_name();

