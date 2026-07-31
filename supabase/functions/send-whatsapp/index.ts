import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { to, message, templateName, templateParams, phoneNumberId, accessToken } = await req.json()

    if (!to || (!message && !templateName) || !phoneNumberId || !accessToken) {
      throw new Error('Parâmetros obrigatórios: to, (message ou templateName), phoneNumberId, accessToken')
    }

    // Normaliza número: remove +, espaços, traços, parênteses
    let normalizedTo = String(to).replace(/[\s\-\+\(\)]/g, '')

    // Se tiver 10 ou 11 dígitos (ex: 11999998888 ou (11) 3333-4444), adiciona 55 (DDI Brasil) automaticamente
    if (/^\d{10,11}$/.test(normalizedTo)) {
      normalizedTo = '55' + normalizedTo
    }

    if (!/^\d{12,15}$/.test(normalizedTo)) {
      throw new Error(`Número inválido: "${to}". O número precisa ter DDD + 8 ou 9 dígitos (ex: 11999998888)`)
    }

    console.log(`[WhatsApp] Enviando para ${normalizedTo} (Modo: ${templateName ? 'Template' : 'Texto'})...`)

    // Monta o payload conforme o tipo (Template ou Texto Livre)
    let payload: any = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: normalizedTo,
    }

    if (templateName) {
      payload.type = 'template'
      payload.template = {
        name: templateName,
        language: { code: 'pt_BR' },
        components: templateParams && templateParams.length > 0 ? [
          {
            type: 'body',
            parameters: templateParams.map((val: any) => ({ type: 'text', text: String(val) }))
          }
        ] : []
      }
    } else {
      payload.type = 'text'
      payload.text = { body: message, preview_url: false }
    }

    const res = await fetch(
      `https://graph.facebook.com/v19.0/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    )

    const result = await res.json()

    if (!res.ok) {
      const errMsg = result?.error?.message || JSON.stringify(result)
      console.error(`[WhatsApp] Erro Meta API: ${errMsg}`)
      throw new Error(`Meta API error: ${errMsg}`)
    }

    const messageId = result?.messages?.[0]?.id
    console.log(`[WhatsApp] ✅ Enviado! message_id=${messageId}`)

    return new Response(
      JSON.stringify({ success: true, messageId }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    )

  } catch (error: any) {
    console.error('[WhatsApp] Erro:', error.message)
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    )
  }
})
