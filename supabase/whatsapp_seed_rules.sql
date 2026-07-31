-- ============================================================
-- ONBIO — WhatsApp Notification Rules — SEED para Produção
-- Execute APÓS o whatsapp_setup.sql estar rodando
-- ============================================================
-- Este script insere as regras iniciais de notificação.
-- Você pode editar/adicionar mais regras pelo painel Admin
-- sem precisar rodar SQL novamente.
-- ============================================================

-- Limpa regras existentes (apenas na primeira vez / reset)
-- DELETE FROM notification_rules; -- descomente se quiser resetar

INSERT INTO notification_rules (
  name,
  description,
  enabled,
  trigger_type,
  trigger_config,
  target_roles,
  message_template
)
VALUES
  -- REGRA 1: Meta pessoal mensal não atingida
  (
    'Meta mensal não atingida',
    'Enviada no início de cada mês para afiliados/gestores que não atingiram a meta pessoal de vendas no mês anterior.',
    false, -- começa desativada até configurar credenciais WhatsApp
    'goal_miss',
    '{"month_offset": 1, "check_personal": true, "check_team": false}'::jsonb,
    ARRAY['AFFILIATE', 'MANAGER', 'SUPERVISORA', 'EMBAIXADORA', 'DIRETORA_EXECUTIVA'],
    'Olá, {nome}! 👋

Passando para lembrar que no mês passado suas vendas pessoais foram de *R$ {valor_vendas}*, abaixo da meta de *R$ {meta_pessoal}* estabelecida para {cargo}.

Você tem esse mês para retomar o ritmo! Qualquer dúvida, fale com seu gestor. 💪

*Equipe Onbio*'
  ),

  -- REGRA 2: Sem nenhuma venda no mês anterior
  (
    'Sem vendas no mês anterior',
    'Enviada para quem não realizou nenhuma venda ou compra pessoal no mês anterior.',
    false,
    'goal_miss',
    '{"month_offset": 1, "check_personal": true, "check_team": false, "only_zero": true}'::jsonb,
    ARRAY['AFFILIATE', 'MANAGER', 'SUPERVISORA', 'EMBAIXADORA', 'DIRETORA_EXECUTIVA'],
    'Olá, {nome}! 🌿

Notamos que no mês passado não identificamos nenhuma venda ou compra pessoal registrada em seu cadastro.

Se precisar de apoio para retomar suas atividades, entre em contato com seu gestor. Estamos aqui para ajudar! 💚

*Equipe Onbio*'
  ),

  -- REGRA 3: Meta de equipe não atingida (apenas líderes)
  (
    'Meta de equipe não atingida',
    'Enviada a gestores, supervisores, embaixadores e diretores quando a meta de equipe não foi atingida.',
    false,
    'goal_miss',
    '{"month_offset": 1, "check_personal": false, "check_team": true}'::jsonb,
    ARRAY['MANAGER', 'SUPERVISORA', 'EMBAIXADORA', 'DIRETORA_EXECUTIVA'],
    'Olá, {nome}! 📊

A equipe sob sua liderança teve vendas de *R$ {valor_equipe}* no mês passado, abaixo da meta de *R$ {meta_equipe}* para {cargo}.

Que tal um momento de apoio com seu time esta semana? Juntos chegamos lá! 🚀

*Equipe Onbio*'
  )

ON CONFLICT DO NOTHING;

-- ============================================================
-- ✅ Regras inseridas com sucesso!
-- Para ativá-las:
--   1. Configure as credenciais WhatsApp no painel Admin
--   2. Ative cada regra individualmente no painel Admin
--   3. Ou atualize diretamente: UPDATE notification_rules SET enabled = true WHERE name = '...';
-- ============================================================
