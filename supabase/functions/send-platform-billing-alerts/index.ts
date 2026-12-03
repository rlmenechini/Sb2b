import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-tenant-id',
}

function formatBRL(value: number): string {
  return Number(value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatDateBR(isoDate?: string | null): string {
  if (!isoDate) return '---'
  const parts = String(isoDate).slice(0, 10).split('-')
  if (parts.length !== 3) return isoDate
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

function normalizeBrPhone(raw: string): string | null {
  let digits = String(raw || '').replace(/\D/g, '')
  if (/^\d{10,11}$/.test(digits)) {
    digits = '55' + digits
  }
  if (!/^\d{12,15}$/.test(digits)) return null
  return digits
}

function buildEmailHtml(item: any): { subject: string; html: string } {
  const alert = item.alert || {}
  const stage = alert.stage || 'UPCOMING'
  const isCritical = stage === 'OVERDUE' || stage === 'DEACTIVATION_RISK'
  const badgeColor = isCritical ? '#dc2626' : '#d97706'
  const badgeBg = isCritical ? '#fef2f2' : '#fffbeb'
  const badgeBorder = isCritical ? '#fecaca' : '#fde68a'
  const subjectPrefix = stage === 'DEACTIVATION_RISK'
    ? '[URGENTE - RISCO DE DESATIVAÇÃO]'
    : stage === 'OVERDUE'
      ? '[ATRASO]'
      : stage === 'DUE_TODAY'
        ? '[VENCE HOJE]'
        : '[LEMBRETE]'

  const subject = `${subjectPrefix} ${alert.title || 'Vencimento da Plataforma'} — ${item.tenantName}`

  const html = `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head><meta charset="utf-8" /></head>
    <body style="margin:0;padding:32px 16px;background-color:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#000000;">
      <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e5e7eb;">
        <div style="background:#1d1d1f;padding:28px 32px;color:#ffffff;">
          <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#34d399;">
            Aviso Financeiro da Plataforma
          </p>
          <h1 style="margin:0;font-size:20px;font-weight:800;line-height:1.3;color:#ffffff;">
            ${alert.title || 'Lembrete de Pagamento'}
          </h1>
        </div>

        <div style="padding:28px 32px;">
          <p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#111827;">
            Olá, <strong>${item.ownerName || item.tenantName}</strong>.
          </p>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#374151;">
            ${alert.message || ''}
          </p>

          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:18px 20px;margin-bottom:20px;">
            <table style="width:100%;border-collapse:collapse;font-size:13px;">
              <tr>
                <td style="padding:4px 0;color:#64748b;font-weight:600;">Empresa:</td>
                <td style="padding:4px 0;text-align:right;font-weight:800;color:#000000;">${item.tenantName}</td>
              </tr>
              <tr>
                <td style="padding:4px 0;color:#64748b;font-weight:600;">Valor previsto / em aberto:</td>
                <td style="padding:4px 0;text-align:right;font-size:16px;font-weight:800;color:#059669;">R$ ${formatBRL(alert.amountDue)}</td>
              </tr>
              <tr>
                <td style="padding:4px 0;color:#64748b;font-weight:600;">Vencimento:</td>
                <td style="padding:4px 0;text-align:right;font-weight:800;color:#000000;">${formatDateBR(alert.dueDate)}</td>
              </tr>
              ${alert.pixKey ? `
              <tr>
                <td style="padding:8px 0 4px;border-top:1px solid #e2e8f0;color:#64748b;font-weight:600;">Chave PIX (${alert.bankName || 'Plataforma'}):</td>
                <td style="padding:8px 0 4px;border-top:1px solid #e2e8f0;text-align:right;font-family:monospace;font-weight:800;color:#000000;">${alert.pixKey}</td>
              </tr>
              <tr>
                <td style="padding:2px 0;color:#64748b;font-weight:600;">Beneficiário:</td>
                <td style="padding:2px 0;text-align:right;font-weight:700;color:#111827;">${alert.beneficiaryName || 'Plataforma'}</td>
              </tr>
              ` : ''}
            </table>
          </div>

          <div style="background:${badgeBg};border:1px solid ${badgeBorder};border-left:4px solid ${badgeColor};border-radius:12px;padding:14px 16px;margin-bottom:22px;">
            <p style="margin:0 0 4px;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.8px;color:${badgeColor};">
              Informativo sobre Desativação
            </p>
            <p style="margin:0;font-size:13px;line-height:1.55;color:#1f2937;font-weight:600;">
              ${alert.deactivationNotice || 'Caso o pagamento não seja realizado dentro do prazo de carência, o acesso à plataforma poderá ser desativado até a regularização.'}
            </p>
          </div>

          <p style="margin:0;font-size:12px;color:#6b7280;line-height:1.5;">
            Você pode conferir o detalhamento completo acessando seu Painel Administrativo em <strong>Saque Plataforma</strong> ou <strong>Saques Parceiros</strong>. Caso já tenha efetuado o pagamento, desconsidere este aviso.
          </p>
        </div>
      </div>
    </body>
    </html>
  `
  return { subject, html }
}

function buildWhatsappText(item: any): string {
  const alert = item.alert || {}
  const lines = [
    `*${alert.title || 'Aviso de Pagamento da Plataforma'}*`,
    ``,
    `Olá, *${item.ownerName || item.tenantName}*!`,
    `${alert.message || ''}`,
    ``,
    `• *Empresa:* ${item.tenantName}`,
    `• *Valor:* R$ ${formatBRL(alert.amountDue)}`,
    `• *Vencimento:* ${formatDateBR(alert.dueDate)}`,
  ]
  if (alert.pixKey) {
    lines.push(`• *Chave PIX:* ${alert.pixKey} (${alert.beneficiaryName || 'Plataforma'})`)
  }
  lines.push(``)
  lines.push(`⚠️ *Informativo de desativação:* ${alert.deactivationNotice || 'Caso o pagamento não seja realizado, sua plataforma poderá ser desativada até a regularização.'}`)
  lines.push(``)
  lines.push(`Confira os detalhes no seu Painel Admin > *Saque Plataforma*.`)
  return lines.join('\n')
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error('SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY não configurados.')
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey)

    let body: any = {}
    try {
      body = await req.json()
    } catch {
      body = {}
    }

    const targetTenantId = body?.tenantId || null
    const force = Boolean(body?.force)

    const { data: pending, error: pendingErr } = await supabase.rpc('get_tenants_pending_billing_alerts', {
      p_tenant_id: targetTenantId,
    })

    if (pendingErr) throw pendingErr

    const items: any[] = pending?.items || []
    const emailEnabled = Boolean(pending?.alertEmailEnabled)
    const waEnabled = Boolean(pending?.alertWhatsappEnabled)
    const senderEmail = pending?.alertSenderEmail || Deno.env.get('RESEND_FROM_EMAIL') || 'Financeiro Plataforma <onboarding@resend.dev>'
    const resendKey = Deno.env.get('RESEND_API_KEY') || ''

    // Resolve WhatsApp credentials (env vars or default tenant app_settings)
    let waPhoneId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') || ''
    let waToken = Deno.env.get('WHATSAPP_ACCESS_TOKEN') || ''
    if (!waPhoneId || !waToken) {
      const { data: defTenant } = await supabase
        .from('tenants')
        .select('id')
        .eq('is_default', true)
        .limit(1)
        .maybeSingle()

      if (defTenant?.id) {
        const { data: settings } = await supabase
          .from('app_settings')
          .select('whatsapp_config')
          .eq('tenant_id', defTenant.id)
          .limit(1)
          .maybeSingle()
        const wc = (settings as any)?.whatsapp_config
        if (wc?.phoneNumberId && wc?.accessToken) {
          waPhoneId = wc.phoneNumberId
          waToken = wc.accessToken
        }
      }
    }

    const results: any[] = []

    for (const item of items) {
      const alert = item.alert || {}
      const itemResult: any = {
        tenantId: item.tenantId,
        tenantName: item.tenantName,
        stage: alert.stage,
        email: 'skipped',
        whatsapp: 'skipped',
      }

      // 1) EMAIL
      if (emailEnabled && item.ownerEmail && (force || !item.emailSentToday)) {
        if (!resendKey) {
          itemResult.email = 'skipped_no_resend_key'
          await supabase.from('platform_billing_alert_logs').insert({
            tenant_id: item.tenantId,
            due_date: alert.dueDate,
            alert_stage: alert.stage,
            channel: 'EMAIL',
            recipient: item.ownerEmail,
            amount_due: alert.amountDue || 0,
            days_to_due: alert.daysToDue || 0,
            status: 'SKIPPED',
            error_message: 'RESEND_API_KEY não configurada',
          })
        } else {
          try {
            const { subject, html } = buildEmailHtml(item)
            const res = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${resendKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                from: senderEmail,
                to: [item.ownerEmail],
                subject,
                html,
              }),
            })
            const resData = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(resData?.message || `HTTP ${res.status}`)

            itemResult.email = 'sent'
            await supabase.from('platform_billing_alert_logs').insert({
              tenant_id: item.tenantId,
              due_date: alert.dueDate,
              alert_stage: alert.stage,
              channel: 'EMAIL',
              recipient: item.ownerEmail,
              amount_due: alert.amountDue || 0,
              days_to_due: alert.daysToDue || 0,
              status: 'SENT',
            })
          } catch (e: any) {
            itemResult.email = `failed: ${e.message}`
            await supabase.from('platform_billing_alert_logs').insert({
              tenant_id: item.tenantId,
              due_date: alert.dueDate,
              alert_stage: alert.stage,
              channel: 'EMAIL',
              recipient: item.ownerEmail,
              amount_due: alert.amountDue || 0,
              days_to_due: alert.daysToDue || 0,
              status: 'FAILED',
              error_message: e.message,
            })
          }
        }
      }

      // 2) WHATSAPP
      const normalizedPhone = normalizeBrPhone(item.ownerPhone)
      if (waEnabled && normalizedPhone && (force || !item.whatsappSentToday)) {
        if (!waPhoneId || !waToken) {
          itemResult.whatsapp = 'skipped_no_whatsapp_creds'
          await supabase.from('platform_billing_alert_logs').insert({
            tenant_id: item.tenantId,
            due_date: alert.dueDate,
            alert_stage: alert.stage,
            channel: 'WHATSAPP',
            recipient: normalizedPhone,
            amount_due: alert.amountDue || 0,
            days_to_due: alert.daysToDue || 0,
            status: 'SKIPPED',
            error_message: 'Credenciais WhatsApp Meta API não configuradas',
          })
        } else {
          try {
            const textBody = buildWhatsappText(item)
            const waRes = await fetch(`https://graph.facebook.com/v19.0/${waPhoneId}/messages`, {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${waToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                messaging_product: 'whatsapp',
                recipient_type: 'individual',
                to: normalizedPhone,
                type: 'text',
                text: { body: textBody, preview_url: false },
              }),
            })
            const waJson = await waRes.json().catch(() => ({}))
            if (!waRes.ok) throw new Error(waJson?.error?.message || `HTTP ${waRes.status}`)

            itemResult.whatsapp = 'sent'
            await supabase.from('platform_billing_alert_logs').insert({
              tenant_id: item.tenantId,
              due_date: alert.dueDate,
              alert_stage: alert.stage,
              channel: 'WHATSAPP',
              recipient: normalizedPhone,
              amount_due: alert.amountDue || 0,
              days_to_due: alert.daysToDue || 0,
              status: 'SENT',
            })
          } catch (e: any) {
            itemResult.whatsapp = `failed: ${e.message}`
            await supabase.from('platform_billing_alert_logs').insert({
              tenant_id: item.tenantId,
              due_date: alert.dueDate,
              alert_stage: alert.stage,
              channel: 'WHATSAPP',
              recipient: normalizedPhone,
              amount_due: alert.amountDue || 0,
              days_to_due: alert.daysToDue || 0,
              status: 'FAILED',
              error_message: e.message,
            })
          }
        }
      }

      results.push(itemResult)
    }

    return new Response(
      JSON.stringify({
        success: true,
        processed: results.length,
        results,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    )
  } catch (err: any) {
    console.error('[PlatformBillingAlerts] Erro:', err?.message || err)
    return new Response(
      JSON.stringify({ success: false, error: err?.message || 'Erro interno ao processar alertas' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    )
  }
})
