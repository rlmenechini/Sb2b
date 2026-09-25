DO $$ 
DECLARE
  trg RECORD;
BEGIN
  FOR trg IN 
    SELECT tgname, pg_get_triggerdef(oid) as def 
    FROM pg_trigger 
    WHERE tgrelid = 'users'::regclass
  LOOP
    RAISE NOTICE 'TRIGGER: % | DEF: %', trg.tgname, trg.def;
  END LOOP;
END $$;
