import { supabase } from '../lib/supabase';

export interface WhatsAppConfig {
  id: string;
  enabled: boolean;
  phone_number_id: string;
  access_token: string;
  sender_number: string;
  updated_at?: string;
}

export interface NotificationRule {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  trigger_type: 'goal_miss' | 'no_sales' | 'monthly' | 'weekly';
  trigger_config: Record<string, any>;
  target_roles: string[];
  message_template: string;
  created_at?: string;
  updated_at?: string;
}

export interface NotificationLog {
  id: string;
  rule_id: string | null;
  rule_name: string;
  user_id: string | null;
  user_name: string;
  phone: string;
  message_sent: string;
  period_ref: string;
  sent_at: string;
  success: boolean;
  error_message: string | null;
}

export interface RunRuleResult {
  success: boolean;
  total_sent: number;
  total_skipped: number;
  errors: string[];
  message?: string;
}

// ─── WhatsApp Config ───────────────────────────────────────────

export const getWhatsAppConfig = async (): Promise<WhatsAppConfig | null> => {
  const { data, error } = await supabase
    .from('whatsapp_config')
    .select('*')
    .eq('id', 'default')
    .single();
  if (error) { console.error('[WhatsApp] getConfig:', error); return null; }
  return data;
};

export const saveWhatsAppConfig = async (config: Partial<WhatsAppConfig>): Promise<void> => {
  const { error } = await supabase
    .from('whatsapp_config')
    .upsert({ id: 'default', ...config, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
};

// ─── Notification Rules ────────────────────────────────────────

export const getNotificationRules = async (): Promise<NotificationRule[]> => {
  const { data, error } = await supabase
    .from('notification_rules')
    .select('*')
    .order('created_at', { ascending: true });
  if (error) { console.error('[WhatsApp] getRules:', error); return []; }
  return data ?? [];
};

export const createNotificationRule = async (
  rule: Omit<NotificationRule, 'id' | 'created_at' | 'updated_at'>
): Promise<NotificationRule | null> => {
  const { data, error } = await supabase
    .from('notification_rules')
    .insert(rule)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
};

export const updateNotificationRule = async (
  id: string,
  updates: Partial<Omit<NotificationRule, 'id' | 'created_at'>>
): Promise<void> => {
  const { error } = await supabase
    .from('notification_rules')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new Error(error.message);
};

export const deleteNotificationRule = async (id: string): Promise<void> => {
  const { error } = await supabase.from('notification_rules').delete().eq('id', id);
  if (error) throw new Error(error.message);
};

export const toggleNotificationRule = async (id: string, enabled: boolean): Promise<void> => {
  await updateNotificationRule(id, { enabled });
};

// ─── Run / Test ────────────────────────────────────────────────

export const runNotificationRule = async (ruleId: string): Promise<RunRuleResult> => {
  const { data, error } = await supabase.functions.invoke('run-notification-rules', {
    body: { mode: 'manual', rule_id: ruleId },
  });
  if (error) throw new Error(error.message);
  return data as RunRuleResult;
};

export const runAllNotificationRules = async (): Promise<RunRuleResult> => {
  const { data, error } = await supabase.functions.invoke('run-notification-rules', {
    body: { mode: 'manual' },
  });
  if (error) throw new Error(error.message);
  return data as RunRuleResult;
};

// ─── Logs ──────────────────────────────────────────────────────

export const getNotificationLogs = async (
  filters?: { month?: number; year?: number; ruleId?: string }
): Promise<NotificationLog[]> => {
  let query = supabase
    .from('whatsapp_notification_log')
    .select('*')
    .order('sent_at', { ascending: false })
    .limit(200);

  if (filters?.ruleId) query = query.eq('rule_id', filters.ruleId);
  if (filters?.month && filters?.year) {
    const m = String(filters.month).padStart(2, '0');
    query = query.like('period_ref', `${filters.year}-${m}%`);
  }

  const { data, error } = await query;
  if (error) { console.error('[WhatsApp] getLogs:', error); return []; }
  return data ?? [];
};
