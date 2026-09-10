-- Execute APENAS esta query e me mostre o resultado completo
-- (copie o texto da coluna "definicao" e cole aqui no chat)

SELECT pg_get_functiondef(oid) AS definicao
FROM pg_proc
WHERE proname = 'handle_new_user';
