import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.7"

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

serve(async (req) => {
  const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')

  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders })
  }

  try {
    const { email, redirectTo } = await req.json()
    console.log(`[Auth] Iniciando processo para: ${email} | Redirect: ${redirectTo}`)

    if (!email) {
      throw new Error('Email is required')
    }

    if (!RESEND_API_KEY) {
      console.error('[Auth] Erro: RESEND_API_KEY não encontrada nos Secrets')
      throw new Error('Configuração do servidor incompleta (API Key ausente)')
    }

    const supabaseAdmin = createClient(
      SUPABASE_URL!,
      SUPABASE_SERVICE_ROLE_KEY!
    )

    // 1. Gerar o link de recuperação oficial do Supabase
    console.log(`[Auth] Gerando link de recuperação...`)
    const { data, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email,
      options: { redirectTo: redirectTo || SUPABASE_URL }
    })

    if (linkError) {
      console.error(`[Auth] Erro ao gerar link:`, linkError.message)
      throw linkError
    }

    // Em vez de usar action_link que força redirecionamento via Supabase (.supabase.co)
    // Vamos usar o hashed_token e direcionar diretamente para o frontend do cliente
    // Isso evita erros de DNS_PROBE_FINISHED_NXDOMAIN em certas conexões de celular 4G.
    const tokenHash = data.properties.hashed_token;
    
    // Fallback: se por algum motivo não houver hashed_token, usa o original
    const recoveryLink = tokenHash 
      ? `${redirectTo}?token_hash=${tokenHash}&type=recovery` 
      : data.properties.action_link;

    console.log(`[Auth] Link gerado com sucesso.`)

    // 2. Enviar o e-mail via Resend API
    console.log(`[Auth] Enviando e-mail via Resend API...`)
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: 'Onbio <contato@onbio.eco.br>',
        to: [email],
        subject: 'Redefinir sua senha - Onbio',
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px;">
            <h2 style="color: #1e293b;">Olá!</h2>
            <p style="color: #64748b;">Recebemos uma solicitação para redefinir a senha da sua conta na <strong>Onbio</strong>.</p>
            <p style="color: #64748b;">Para escolher uma nova senha, clique no botão abaixo:</p>
            
            <div style="text-align: center; margin: 30px 0;">
              <a href="${recoveryLink}" style="background-color: #002b5c; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">Redefinir Minha Senha</a>
            </div>
            
            <p style="font-size: 12px; color: #94a3b8;">Se você não solicitou esta alteração, pode ignorar este e-mail com segurança.</p>
            <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;">
            <p style="font-size: 12px; color: #94a3b8; text-align: center;">
              Onbio<br>
              CNPJ: 10.747.518/0001-47<br>
              <a href="https://www.onbio.eco.br" style="color: #002b5c;">www.onbio.eco.br</a>
            </p>
          </div>
        `,
      }),
    })

    const resData = await res.json()
    if (!res.ok) {
      console.error(`[Auth] Resend API rejeitou o envio:`, resData)
      throw new Error(resData.message || resData.error || 'Erro ao enviar e-mail via Resend')
    }

    console.log(`[Auth] E-mail enviado com sucesso!`)
    return new Response(JSON.stringify({ success: true, data: resData }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })

  } catch (error: any) {
    console.error(`[Auth] Erro:`, error.message)
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})
