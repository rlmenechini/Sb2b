-- migrar roles descontinuadas para MANAGER
UPDATE users 
SET role = 'MANAGER' 
WHERE role IN ('SUPERVISORA', 'EMBAIXADORA', 'DIRETORA_EXECUTIVA');
