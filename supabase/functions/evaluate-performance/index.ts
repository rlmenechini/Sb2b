import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const MONITORED_ROLES = ['AFFILIATE', 'MANAGER', 'SUPERVISORA', 'EMBAIXADORA', 'DIRETORA_EXECUTIVA']

const ROLE_LABELS: Record<string, string> = {
  AFFILIATE: 'Afiliado',
  MANAGER: 'Gestor',
  SUPERVISORA: 'Supervisor(a)',
  EMBAIXADORA: 'Embaixador(a)',
  DIRETORA_EXECUTIVA: 'Diretora Executiva',
}

const THRESHOLD_KEY: Record<string, string> = {
  AFFILIATE: 'PERFORMANCE_THRESHOLD_AFFILIATE',
  MANAGER: 'PERFORMANCE_THRESHOLD_MANAGER',
  SUPERVISORA: 'PERFORMANCE_THRESHOLD_SUPERVISORA',
  EMBAIXADORA: 'PERFORMANCE_THRESHOLD_EMBAIXADORA',
  DIRETORA_EXECUTIVA: 'PERFORMANCE_THRESHOLD_DIRETORA_EXECUTIVA',
}

const GOAL_KEY: Record<string, string> = {
  AFFILIATE: 'GOAL_AFFILIATE',
  MANAGER: 'GOAL_MANAGER_PERSONAL',
  SUPERVISORA: 'GOAL_SUPERVISORA_PERSONAL',
  EMBAIXADORA: 'GOAL_EMBAIXADORA_PERSONAL',
  DIRETORA_EXECUTIVA: 'GOAL_DIRETORA_PERSONAL',
}

const TEAM_GOAL_KEY: Record<string, string> = {
  MANAGER: 'GOAL_MANAGER_TEAM',
  SUPERVISORA: 'GOAL_SUPERVISORA_TEAM',
  EMBAIXADORA: 'GOAL_EMBAIXADORA_TEAM',
  DIRETORA_EXECUTIVA: 'GOAL_DIRETORA_TEAM',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const body = await req.json().catch(() => ({}))

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    // 0. Limpa a tabela de histórico antigo, pois agora a avaliação é uma "foto" atual
    await supabase.from('performance_tracking').delete().neq('user_id', '00000000-0000-0000-0000-000000000000');

    // 1. Busca configurações globais (metas e limiares por cargo)
    const { data: appSettings } = await supabase
      .from('app_settings')
      .select('rules')
      .eq('id', 'default')
      .single()

    const globalRules: Record<string, any> = appSettings?.rules ?? {}

    // 2. Busca todos os usuários monitorados
    const { data: users, error: usersErr } = await supabase
      .from('users')
      .select('id, name, role, manager_id, team_goal')
      .in('role', MONITORED_ROLES)
      .is('deleted_at', null)

    if (usersErr || !users) throw new Error(`Erro ao buscar usuários: ${usersErr?.message}`)

    const now = new Date()
    const endDateStr = now.toISOString()

    let totalEvaluated = 0
    let totalFlagged = 0
    let totalCleared = 0
    const errors: string[] = []

    // 3. Processa cada usuário
    for (const user of users) {
      try {
        const thresholdKey = THRESHOLD_KEY[user.role]
        const threshold = thresholdKey ? Number(globalRules[thresholdKey] ?? 3) : 3
        const personalGoalKey = GOAL_KEY[user.role]
        const personalGoal = personalGoalKey ? Number(globalRules[personalGoalKey] ?? 0) : 0
        const teamGoalKey = TEAM_GOAL_KEY[user.role]
        const teamGoal = teamGoalKey
          ? Number(user.team_goal ?? globalRules[teamGoalKey] ?? 0)
          : 0

        // Calcula startDate: diminuindo o threshold (meses) da data de hoje
        const startDate = new Date(now)
        startDate.setMonth(startDate.getMonth() - threshold)
        const startDateStr = startDate.toISOString()

        const { data: personalOrders } = await supabase
          .from('orders')
          .select('total, shipping_cost')
          .eq('affiliate_id', user.id)
          .in('status', ['DELIVERED', 'SHIPPED', 'APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL'])
          .gte('created_at', startDateStr)
          .lte('created_at', endDateStr)

        const personalSales = (personalOrders ?? []).reduce((acc, o: any) => {
          return acc + (Number(o.total) || 0) - (Number(o.shipping_cost) || 0)
        }, 0)

        // Calcula vendas de equipe (usuários cujo manager_id = este usuário)
        let teamSales = 0
        if (teamGoal > 0) {
          const { data: teamMembers } = await supabase
            .from('users')
            .select('id')
            .eq('manager_id', user.id)
            .is('deleted_at', null)

          const teamIds = (teamMembers ?? []).map((u: any) => u.id)
          if (teamIds.length > 0) {
            const { data: teamOrders } = await supabase
              .from('orders')
              .select('total, shipping_cost')
              .in('affiliate_id', teamIds)
              .in('status', ['DELIVERED', 'SHIPPED', 'APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL'])
              .gte('created_at', startDateStr)
              .lte('created_at', endDateStr)

            teamSales = (teamOrders ?? []).reduce((acc, o: any) => {
              return acc + (Number(o.total) || 0) - (Number(o.shipping_cost) || 0)
            }, 0)
          }
        }

        // Avalia se não atingiu a meta no acumulado do período
        const missedPersonal = personalGoal > 0 && personalSales < personalGoal
        const missedTeam = teamGoal > 0 && teamSales < teamGoal
        const missedAny = missedPersonal || missedTeam

        if (missedAny) {
          // Grava o usuário flagado na tabela, que agora é um espelho do dia
          await supabase.from('performance_tracking').upsert({
            user_id: user.id,
            year: now.getFullYear(),
            month: now.getMonth() + 1,
            personal_sales: personalSales,
            personal_goal: personalGoal,
            team_sales: teamSales,
            team_goal: teamGoal,
            missed_personal: missedPersonal,
            missed_team: missedTeam,
            consecutive_misses: threshold, // Apenas para informar quantos meses foram avaliados
            flagged_at: now.toISOString(),
            updated_at: now.toISOString(),
          }, { onConflict: 'user_id,year,month' })

          totalFlagged++
        } else {
          totalCleared++
        }

        totalEvaluated++
        console.log(`[Perf] ${user.name} (${user.role}): periodo=${threshold}m pessoal=${personalSales.toFixed(2)}/${personalGoal} equipe=${teamSales.toFixed(2)}/${teamGoal} flagged=${missedAny}`)
      } catch (err: any) {
        const msg = `${ROLE_LABELS[user.role] ?? user.role} ${user.name}: ${err.message}`
        errors.push(msg)
        console.error('[Perf] Erro em usuário:', msg)
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        period: `Período de avaliação atual`,
        totalEvaluated,
        totalFlagged,
        totalCleared,
        errors,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    )
  } catch (error: any) {
    console.error('[Perf] Erro geral:', error.message)
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    )
  }
})
