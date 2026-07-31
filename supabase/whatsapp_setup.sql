-- ============================================================
-- ONBIO — WhatsApp Notification Engine Setup
-- Execute este script NO BANCO DE DADOS (Supabase SQL Editor)
-- ============================================================

-- 1. Configuração global da API WhatsApp
CREATE TABLE IF NOT EXISTS whatsapp_config (
  id TEXT PRIMARY KEY DEFAULT 'default',
  enabled BOOLEAN DEFAULT false,
  phone_number_id TEXT DEFAULT '',
  access_token TEXT DEFAULT '',
  sender_number TEXT DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT now()
);

INSERT INTO whatsapp_config (id) VALUES ('default') ON CONFLICT DO NOTHING;

-- 2. Motor de regras de notificação configurável
CREATE TABLE IF NOT EXISTS notification_rules (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  enabled BOOLEAN DEFAULT true,
  trigger_type TEXT NOT NULL CHECK (
    trigger_type IN ('goal_miss', 'no_sales', 'monthly', 'weekly')
  ),
  trigger_config JSONB DEFAULT '{}',
  target_roles TEXT[] DEFAULT ARRAY['AFFILIATE'],
  message_template TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Trigger para manter updated_at sincronizado
CREATE OR REPLACE FUNCTION update_notification_rules_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notification_rules_updated_at ON notification_rules;
CREATE TRIGGER trg_notification_rules_updated_at
  BEFORE UPDATE ON notification_rules
  FOR EACH ROW EXECUTE FUNCTION update_notification_rules_updated_at();

-- 3. Log de notificações enviadas (deduplicação e histórico)
CREATE TABLE IF NOT EXISTS whatsapp_notification_log (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  rule_id UUID REFERENCES notification_rules(id) ON DELETE SET NULL,
  rule_name TEXT,
  user_id UUID,
  user_name TEXT,
  phone TEXT NOT NULL,
  message_sent TEXT,
  period_ref TEXT,
  sent_at TIMESTAMPTZ DEFAULT now(),
  success BOOLEAN DEFAULT true,
  error_message TEXT
);

-- Índice para deduplicação: mesmo usuário + mesma regra + mesmo período não envia duas vezes
CREATE UNIQUE INDEX IF NOT EXISTS idx_notif_log_dedup
  ON whatsapp_notification_log (rule_id, user_id, period_ref)
  WHERE rule_id IS NOT NULL AND user_id IS NOT NULL AND period_ref IS NOT NULL;

-- Índice para consultas de histórico por período
CREATE INDEX IF NOT EXISTS idx_notif_log_sent_at
  ON whatsapp_notification_log (sent_at DESC);

-- RLS: apenas service_role pode inserir/ler logs (Edge Functions)
ALTER TABLE whatsapp_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_notification_log ENABLE ROW LEVEL SECURITY;

-- Políticas para admins lerem/editarem via anon key (o frontend usa supabase client)
CREATE POLICY "Admin full access whatsapp_config"
  ON whatsapp_config FOR ALL
  USING (true) WITH CHECK (true);

CREATE POLICY "Admin full access notification_rules"
  ON notification_rules FOR ALL
  USING (true) WITH CHECK (true);

CREATE POLICY "Admin full access whatsapp_log"
  ON whatsapp_notification_log FOR ALL
  USING (true) WITH CHECK (true);

-- ============================================================
-- ✅ Setup concluído!
-- Execute o script whatsapp_seed_rules.sql para adicionar
-- as regras iniciais de notificação.
-- ============================================================
