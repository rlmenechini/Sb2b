
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { name, email, phone, message } = await req.json()

    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')

    if (!RESEND_API_KEY) {
      throw new Error('A variável RESEND_API_KEY não está configurada no Supabase.')
    }

    const emailHtml = `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
        <div style="background-color: #002b5c; padding: 40px 20px; text-align: center; color: white;">
          <h1 style="margin: 0; font-style: italic;">Onbio</h1>
          <p style="margin: 10px 0 0; opacity: 0.8; text-transform: uppercase; font-size: 12px; letter-spacing: 2px;">Dúvida Fale conosco</p>
        </div>
        
        <div style="padding: 30px;">
          <h2 style="color: #1e293b; margin-top: 0;">Nova mensagem de contato</h2>
          <p style="color: #64748b; line-height: 1.6;">Você recebeu uma nova mensagem através do formulário Fale Conosco do site.</p>
          
          <div style="margin: 30px 0; padding: 20px; background-color: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0;">
            <p style="margin: 0 0 10px 0;"><strong>Nome:</strong> ${name}</p>
            <p style="margin: 0 0 10px 0;"><strong>E-mail:</strong> ${email}</p>
            <p style="margin: 0 0 10px 0;"><strong>Telefone:</strong> ${phone}</p>
            <p style="margin: 0;"><strong>Horário:</strong> ${new Date().toLocaleString('pt-BR')}</p>
          </div>

          <div style="margin-top: 20px;">
            <p style="margin: 0 0 10px 0; font-weight: bold; color: #002b5c;">Mensagem:</p>
            <div style="padding: 20px; background-color: white; border: 1px solid #e2e8f0; border-radius: 12px; color: #1e293b; line-height: 1.6; white-space: pre-wrap;">
              ${message}
            </div>
          </div>
        </div>

        <div style="background-color: #f8fafc; padding: 30px; text-align: center; border-top: 1px solid #e2e8f0;">
          <p style="margin: 0; font-size: 12px; color: #94a3b8;">Esta é uma mensagem automática gerada pelo sistema Onbio.</p>
        </div>
      </div>
    `;

    console.log(`[Resend] Enviando e-mail de ${name} (${email})...`);

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: 'Onbio <contato@onbio.eco.br>',
        to: ['contato@onbio.eco.br'],
        subject: `Dúvida Fale conosco: ${name}`,
        html: emailHtml,
        reply_to: email,
      }),
    })

    const data = await res.json()

    if (!res.ok) {
      console.error('[Resend] Erro detalhado:', JSON.stringify(data));
      throw new Error(`Erro no Resend: ${JSON.stringify(data)}`)
    }

    return new Response(JSON.stringify({ success: true, id: data.id }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })

  } catch (error: any) {
    console.error('Erro ao enviar e-mail:', error)
    return new Response(JSON.stringify({ 
      error: error.message,
      details: error.stack
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})
