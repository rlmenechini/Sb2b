import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Mapa de cargos legível
const ROLE_LABELS: Record<string, string> = {
  AFFILIATE: 'Afiliado',
  MANAGER: 'Gestor',
  SUPERVISORA: 'Supervisor(a)',
  EMBAIXADORA: 'Embaixador(a)',
  DIRETORA_EXECUTIVA: 'Diretora Executiva',
  ADMIN: 'Administrador',
}

// Interpola variáveis na mensagem: {nome}, {cargo}, {valor_vendas}, etc.
function interpolate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? `{${key}}`)
}

// Formata valor monetário
function formatCurrency(value: number): string {
  return value.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

// Calcula referência de período para deduplicação
function getPeriodRef(triggerType: string, now: Date): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const week = Math.ceil(now.getDate() / 7)
  if (triggerType === 'monthly' || triggerType === 'goal_miss' || triggerType === 'no_sales') {
    return `${y}-${m}`
  }
  return `${y}-W${week}`
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const body = await req.json().catch(() => ({}))
    const mode: string = body.mode ?? 'cron'
    const specificRuleId: string | null = body.rule_id ?? null

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    // 1. Busca configuração global do WhatsApp
    const { data: waConfig, error: waErr } = await supabase
      .from('whatsapp_config')
      .select('*')
      .eq('id', 'default')
      .single()

    if (waErr || !waConfig) throw new Error('Configuração WhatsApp não encontrada.')
    if (!waConfig.enabled) {
      console.log('[NotifEngine] WhatsApp desativado. Abortando.')
      return new Response(JSON.stringify({ success: true, message: 'WhatsApp desativado.' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    if (!waConfig.phone_number_id || !waConfig.access_token) {
      throw new Error('phone_number_id e access_token precisam estar configurados.')
    }

    // 2. Busca regras de notificação
    let rulesQuery = supabase.from('notification_rules').select('*').eq('enabled', true)
    if (specificRuleId) rulesQuery = rulesQuery.eq('id', specificRuleId)
    const { data: rules, error: rulesErr } = await rulesQuery
    if (rulesErr) throw rulesErr
    if (!rules || rules.length === 0) {
      return new Response(JSON.stringify({ success: true, message: 'Nenhuma regra ativa.' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // 3. Busca configurações de meta do app_settings
    const { data: appSettings } = await supabase
      .from('app_settings')
      .select('rules')
      .eq('id', 'default')
      .single()
    const goalRules = appSettings?.rules ?? {}

    const now = new Date()
    let totalSent = 0
    let totalSkipped = 0
    const errors: string[] = []

    // 4. Processa cada regra
    for (const rule of rules) {
      try {
        console.log(`[NotifEngine] Processando regra: "${rule.name}" (${rule.trigger_type})`)

        // Verifica se esta regra deve rodar hoje (modo cron)
        if (mode === 'cron' && !shouldRunToday(rule, now)) {
          console.log(`[NotifEngine] Regra "${rule.name}" não é hoje. Pulando.`)
          continue
        }

        const periodRef = getPeriodRef(rule.trigger_type, now)

        // Normaliza roles para compatibilidade com a enum do Postgres (ex: AFILIADO -> AFFILIATE)
        const normalizedRoles = (rule.target_roles ?? []).map((r: string) => r === 'AFILIADO' ? 'AFFILIATE' : r)

        // Busca usuários elegíveis com telefone cadastrado
        const { data: allUsers, error: usersErr } = await supabase
          .from('users')
          .select('id, name, role, phone')
          .in('role', normalizedRoles)
          .is('deleted_at', null)

        if (usersErr || !allUsers) {
          console.error(`[NotifEngine] Erro ao buscar usuários:`, usersErr)
          errors.push(`Regra "${rule.name}": erro ao buscar usuários (${usersErr?.message || 'Sem dados'})`)
          continue
        }

        // Filtra em memória os usuários com telefone preenchido
        const users = allUsers.filter(u => u.phone && String(u.phone).trim() !== '')

        // Calcula mês de referência para análise
        const refDate = new Date(now.getFullYear(), now.getMonth() - (rule.trigger_config?.month_offset ?? 1), 1)
        const refYear = refDate.getFullYear()
        const refMonth = refDate.getMonth() + 1

        for (const user of users) {
          try {
            // Verifica se já enviou neste período
            const { data: existingLog } = await supabase
              .from('whatsapp_notification_log')
              .select('id')
              .eq('rule_id', rule.id)
              .eq('user_id', user.id)
              .eq('period_ref', periodRef)
              .maybeSingle()

            if (existingLog) {
              totalSkipped++
              continue
            }

            // Avalia critério da regra
            const evalResult = await evaluateRule(rule, user, goalRules, refYear, refMonth, supabase)
            if (!evalResult.shouldSend) {
              totalSkipped++
              continue
            }

            // Interpola mensagem
            const message = interpolate(rule.message_template, {
              nome: user.name?.split(' ')[0] ?? user.name ?? 'Parceiro',
              cargo: ROLE_LABELS[user.role] ?? user.role,
              valor_vendas: formatCurrency(evalResult.personalSales),
              meta_pessoal: formatCurrency(evalResult.personalGoal),
              valor_equipe: formatCurrency(evalResult.teamSales),
              meta_equipe: formatCurrency(evalResult.teamGoal),
              dias_sem_venda: String(evalResult.daysSinceLastSale),
            })

            // Prepara parâmetros do modelo Meta se configurado
            const templateName = rule.trigger_config?.template_name?.trim() || null
            const templateParams = templateName ? [
              user.name,
              formatCurrency(evalResult.personalSales),
              formatCurrency(evalResult.personalGoal),
              ROLE_LABELS[user.role] || user.role,
            ] : undefined

            // Envia mensagem via send-whatsapp
            const sendRes = await supabase.functions.invoke('send-whatsapp', {
              body: {
                to: user.phone,
                message,
                templateName,
                templateParams,
                phoneNumberId: waConfig.phone_number_id,
                accessToken: waConfig.access_token,
              },
            })

            let success = false
            let errorMsg: string | null = null

            if (sendRes.error) {
              try {
                const errBody = await sendRes.error.context?.json()
                errorMsg = errBody?.error || sendRes.error.message
              } catch {
                errorMsg = sendRes.error.message
              }
            } else if (sendRes.data?.success === false) {
              errorMsg = sendRes.data?.error || 'Falha no envio'
            } else {
              success = true
            }

            // Grava log
            await supabase.from('whatsapp_notification_log').upsert({
              rule_id: rule.id,
              rule_name: rule.name,
              user_id: user.id,
              user_name: user.name,
              phone: user.phone,
              message_sent: message,
              period_ref: periodRef,
              success,
              error_message: success ? null : errorMsg,
            }, { onConflict: 'rule_id,user_id,period_ref', ignoreDuplicates: true })

            if (success) totalSent++
            else errors.push(`${user.name}: ${errorMsg}`)

          } catch (userErr: any) {
            errors.push(`${user.name}: ${userErr.message}`)
          }
        }

      } catch (ruleErr: any) {
        errors.push(`Regra "${rule.name}": ${ruleErr.message}`)
      }
    }

    const summary = { success: true, total_sent: totalSent, total_skipped: totalSkipped, errors }
    console.log('[NotifEngine] Resumo:', summary)

    return new Response(JSON.stringify(summary), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })

  } catch (error: any) {
    console.error('[NotifEngine] Erro crítico:', error.message)
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    )
  }
})

// Verifica se a regra deve rodar hoje
function shouldRunToday(rule: any, now: Date): boolean {
  const cfg = rule.trigger_config ?? {}
  const day = now.getDate()
  const weekday = now.getDay() // 0=Dom

  switch (rule.trigger_type) {
    case 'monthly':
    case 'goal_miss':
      return day === (cfg.day ?? 1)
    case 'weekly':
      return weekday === (cfg.weekday ?? 1)
    case 'no_sales':
      return weekday === (cfg.weekday ?? 1) // checa semanalmente
    default:
      return false
  }
}

// Avalia se o usuário deve receber a notificação
async function evaluateRule(
  rule: any,
  user: any,
  goalRules: any,
  refYear: number,
  refMonth: number,
  supabase: any
): Promise<{
  shouldSend: boolean
  personalSales: number
  personalGoal: number
  teamSales: number
  teamGoal: number
  daysSinceLastSale: number
}> {
  const defaults = { shouldSend: false, personalSales: 0, personalGoal: 0, teamSales: 0, teamGoal: 0, daysSinceLastSale: 0 }
  const cfg = rule.trigger_config ?? {}

  // Metas por cargo
  const goalMap: Record<string, { personal: number; team: number }> = {
    AFFILIATE:           { personal: goalRules.GOAL_AFFILIATE ?? 0,             team: 0 },
    MANAGER:             { personal: goalRules.GOAL_MANAGER_PERSONAL ?? 0,      team: goalRules.GOAL_MANAGER_TEAM ?? 0 },
    SUPERVISORA:         { personal: goalRules.GOAL_SUPERVISOR_PERSONAL ?? 0,   team: goalRules.GOAL_SUPERVISOR_TEAM ?? 0 },
    EMBAIXADORA:         { personal: goalRules.GOAL_AMBASSADOR_PERSONAL ?? 0,   team: goalRules.GOAL_AMBASSADOR_TEAM ?? 0 },
    DIRETORA_EXECUTIVA:  { personal: goalRules.GOAL_EXECUTIVE_PERSONAL ?? 0,    team: goalRules.GOAL_EXECUTIVE_TEAM ?? 0 },
  }
  const userGoals = goalMap[user.role] ?? { personal: 0, team: 0 }

  if (rule.trigger_type === 'no_sales') {
    // Verifica último pedido do usuário
    const days = cfg.days ?? 30
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
    const { data: recentOrders } = await supabase
      .from('orders')
      .select('id, created_at')
      .eq('user_id', user.id)
      .gte('created_at', since)
      .limit(1)

    const daysSince = recentOrders?.length === 0 ? days : 0
    return { ...defaults, shouldSend: daysSince >= days, daysSinceLastSale: daysSince }
  }

  if (rule.trigger_type === 'goal_miss') {
    // Busca vendas do mês de referência (sem frete)
    const startDate = `${refYear}-${String(refMonth).padStart(2, '0')}-01`
    const endDate = new Date(refYear, refMonth, 0).toISOString().split('T')[0]

    const { data: orders } = await supabase
      .from('orders')
      .select('total, shipping_cost, user_id')
      .eq('user_id', user.id)
      .in('status', ['DELIVERED', 'SHIPPED', 'APPROVED', 'PAID'])
      .gte('created_at', startDate)
      .lte('created_at', endDate + 'T23:59:59Z')

    const personalSales = (orders ?? []).reduce((acc: number, o: any) => {
      return acc + (Number(o.total) || 0) - (Number(o.shipping_cost) || 0)
    }, 0)

    // Vendas de equipe (usuários que têm este usuário como upline)
    let teamSales = 0
    if (cfg.check_team && userGoals.team > 0) {
      const { data: teamUsers } = await supabase
        .from('users')
        .select('id')
        .eq('upline_id', user.id)
        .is('deleted_at', null)

      if (teamUsers && teamUsers.length > 0) {
        const teamIds = teamUsers.map((u: any) => u.id)
        const { data: teamOrders } = await supabase
          .from('orders')
          .select('total, shipping_cost')
          .in('user_id', teamIds)
          .in('status', ['DELIVERED', 'SHIPPED', 'APPROVED', 'PAID'])
          .gte('created_at', startDate)
          .lte('created_at', endDate + 'T23:59:59Z')

        teamSales = (teamOrders ?? []).reduce((acc: number, o: any) => {
          return acc + (Number(o.total) || 0) - (Number(o.shipping_cost) || 0)
        }, 0)
      }
    }

    // Lógica "only_zero": só envia se não houve NENHUMA venda
    if (cfg.only_zero && personalSales > 0) {
      return { ...defaults, personalSales, personalGoal: userGoals.personal, teamSales, teamGoal: userGoals.team }
    }

    const personalMiss = cfg.check_personal && userGoals.personal > 0 && personalSales < userGoals.personal
    const teamMiss     = cfg.check_team    && userGoals.team > 0     && teamSales < userGoals.team

    const shouldSend = cfg.only_zero ? personalSales === 0 : (personalMiss || teamMiss)

    return { shouldSend, personalSales, personalGoal: userGoals.personal, teamSales, teamGoal: userGoals.team, daysSinceLastSale: 0 }
  }

  // Regras monthly/weekly: envia para todos do grupo sem critério
  if (rule.trigger_type === 'monthly' || rule.trigger_type === 'weekly') {
    return { ...defaults, shouldSend: true }
  }

  return defaults
}
