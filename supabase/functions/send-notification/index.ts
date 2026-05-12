
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { type, data } = await req.json()
    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')

    if (!RESEND_API_KEY) {
      throw new Error('A variável RESEND_API_KEY não está configurada no Supabase.')
    }

    let subject = ''
    let html = ''
    let to = data.to || ['contato@onbio.eco.br']

    if (type === 'new_order' || type === 'order_approved') {
      const { orderId, customerName, total, items, shippingAddress, status } = data
      const isApproved = type === 'order_approved' || status === 'APPROVED'

      subject = `${isApproved ? 'Pedido Aprovado' : 'Novo Pedido Rebecido'}: #${orderId.split('_')[1] || orderId}`

      const itemsHtml = items.map((item: any) => `
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #eee;">
            <strong>${item.name || 'Produto'}</strong><br>
            <small>Qtd: ${item.quantity} | ${item.selectedSize ? `Tam: ${item.selectedSize}` : (item.selectedVariation ? `Var: ${item.selectedVariation}` : 'Geral')}</small>
          </td>
          <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: right;">
            R$ ${Number(item.price).toFixed(2)}
          </td>
        </tr>
      `).join('')

      html = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
          <div style="background-color: #002b5c; padding: 30px; text-align: center; color: white;">
            <h1 style="margin: 0;">Onbio</h1>
            <p style="margin: 10px 0 0; opacity: 0.8; text-transform: uppercase; font-size: 12px;">${isApproved ? 'Pedido Pronto para Processamento' : 'Aguardando Aprovação de Pagamento'}</p>
          </div>
          
          <div style="padding: 30px;">
            <h2 style="color: #1e293b; margin-top: 0;">Pedido #${orderId.split('_')[1] || orderId} ${isApproved ? 'Aprovado' : 'Recebido'}</h2>
            <p style="color: #64748b;">${isApproved ? 'Um novo pedido foi aprovado e está pronto para ser processado.' : 'Um novo pedido foi realizado e aguarda a confirmação do pagamento.'}</p>
            
            <div style="margin: 20px 0; padding: 15px; background-color: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0;">
              <p style="margin: 0;"><strong>Cliente:</strong> ${customerName}</p>
              <p style="margin: 5px 0 0;"><strong>Valor Total:</strong> R$ ${Number(total).toFixed(2)}</p>
              <p style="margin: 5px 0 0;"><strong>Status:</strong> ${isApproved ? 'Aprovado' : 'Pendente'}</p>
            </div>

            <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
              <thead>
                <tr style="text-align: left; font-size: 12px; color: #94a3b8; text-transform: uppercase;">
                  <th style="padding: 10px; border-bottom: 2px solid #e2e8f0;">Item</th>
                  <th style="padding: 10px; border-bottom: 2px solid #e2e8f0; text-align: right;">Preço</th>
                </tr>
              </thead>
              <tbody>${itemsHtml}</tbody>
            </table>

            <div style="margin-top: 20px; padding: 15px; background-color: #fffbeb; border-radius: 12px; border: 1px solid #fef3c7;">
              <p style="margin: 0; font-weight: bold; color: #92400e;">Endereço de Entrega:</p>
              <p style="margin: 5px 0 0; color: #b45309; font-size: 14px;">
                ${shippingAddress.street}, ${shippingAddress.number} ${shippingAddress.complement || ''}<br>
                ${shippingAddress.neighborhood} - ${shippingAddress.city}/${shippingAddress.state}<br>
                CEP: ${shippingAddress.zipCode}
              </p>
            </div>
          </div>

          <div style="background-color: #f8fafc; padding: 20px; text-align: center; border-top: 1px solid #e2e8f0;">
            <p style="margin: 0; font-size: 12px; color: #94a3b8;">${isApproved ? 'Acesse o painel para gerar a etiqueta.' : 'Você será notificado assim que o pagamento for aprovado.'}</p>
          </div>
        </div>
      `
    } else if (type === 'payment_rejected') {
      const { orderId, customerName, total } = data
      subject = `Problema com o Pagamento: Pedido #${orderId.split('_')[1] || orderId}`

      html = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
          <div style="background-color: #dc2626; padding: 30px; text-align: center; color: white;">
            <h1 style="margin: 0;">Onbio</h1>
            <p style="margin: 10px 0 0; opacity: 0.8; text-transform: uppercase; font-size: 12px;">Aviso de Pagamento Recusado</p>
          </div>
          
          <div style="padding: 30px;">
            <h2 style="color: #1e293b; margin-top: 0;">Olá, ${customerName}</h2>
            <p style="color: #64748b;">Notamos que houve um problema no processamento do pagamento do seu pedido <strong>#${orderId.split('_')[1] || orderId}</strong>.</p>
            
            <div style="margin: 20px 0; padding: 20px; background-color: #fef2f2; border-radius: 12px; border: 1px solid #fee2e2; text-align: center;">
              <p style="margin: 0; color: #991b1b; font-weight: bold;">O pagamento de R$ ${Number(total).toFixed(2)} não foi autorizado.</p>
              <p style="margin: 5px 0 0; color: #b91c1c; font-size: 14px;">Geralmente isso ocorre por dados incorretos, limite insuficiente ou bloqueio preventivo do banco.</p>
            </div>

            <p style="color: #64748b; line-height: 1.6;">
              <strong>Não se preocupe!</strong> Seu pedido continua salvo em nosso sistema. Você pode tentar realizar o pagamento novamente acessando o link abaixo:
            </p>

            <div style="text-align: center; margin: 30px 0;">
              <a href="https://onbio.eco.br" style="background-color: #002b5c; color: white; padding: 15px 30px; text-decoration: none; border-radius: 12px; font-weight: bold;">Tentar Novamente</a>
            </div>

            <p style="color: #94a3b8; font-size: 13px; text-align: center;">
              Se o problema persistir, sugerimos tentar outro cartão ou utilizar o PIX para uma aprovação instantânea.
            </p>
          </div>

          <div style="background-color: #f8fafc; padding: 20px; text-align: center; border-top: 1px solid #e2e8f0;">
            <p style="margin: 0; font-size: 12px; color: #94a3b8;">Estamos à disposição para ajudar em caso de dúvidas.</p>
          </div>
        </div>
      `
    } else if (type === 'commission_received') {
      const { userName, userEmail, amount, orderId, releaseDate, commissionType } = data
      to = [userEmail]
      subject = `Você recebeu uma comissão! (Pedido #${orderId.split('_')[1] || orderId})`

      const typeLabel = commissionType === 'DIRECT' ? 'Venda Direta' : 'Venda de Equipe'
      const releaseFormatted = new Date(releaseDate).toLocaleDateString('pt-BR')

      html = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
          <div style="background-color: #059669; padding: 30px; text-align: center; color: white;">
            <h1 style="margin: 0;">Onbio</h1>
            <p style="margin: 10px 0 0; opacity: 0.8; text-transform: uppercase; font-size: 12px;">Nova Comissão Recebida</p>
          </div>
          
          <div style="padding: 30px;">
            <h2 style="color: #1e293b; margin-top: 0;">Parabéns, ${userName}!</h2>
            <p style="color: #64748b;">Uma nova comissão foi registrada na sua conta.</p>
            
            <div style="margin: 30px 0; text-align: center; padding: 30px; background-color: #f0fdf4; border-radius: 20px; border: 2px dashed #bbf7d0;">
              <p style="margin: 0; font-size: 14px; color: #166534; text-transform: uppercase; letter-spacing: 1px;">Valor da Comissão</p>
              <h1 style="margin: 10px 0; font-size: 48px; color: #059669;">R$ ${Number(amount).toFixed(2)}</h1>
              <p style="margin: 0; font-size: 14px; color: #166534;">Tipo: ${typeLabel}</p>
            </div>

            <div style="margin: 20px 0; padding: 15px; background-color: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0; font-size: 14px;">
              <p style="margin: 0;"><strong>Pedido de Origem:</strong> #${orderId.split('_')[1] || orderId}</p>
              <p style="margin: 5px 0 0;"><strong>Disponível para saque em:</strong> ${releaseFormatted}</p>
            </div>

            <p style="color: #64748b; font-size: 14px; line-height: 1.6;">
              O valor ficará disponível para solicitação de saque após o prazo de compensação.
            </p>
          </div>

          <div style="background-color: #f8fafc; padding: 20px; text-align: center; border-top: 1px solid #e2e8f0;">
            <p style="margin: 0; font-size: 12px; color: #94a3b8;">Continue fazendo um excelente trabalho!</p>
          </div>
        </div>
      `
    } else {
      throw new Error('Tipo de notificação inválido.')
    }

    console.log(`[Resend] Enviando notification do tipo ${type} para ${to.join(', ')}...`);

    // Enviar e-mails individuais para cada destinatário para manter a privacidade
    const sendPromises = to.map((recipient: string) =>
      fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${RESEND_API_KEY}`,
        },
        body: JSON.stringify({
          from: 'Onbio <contato@onbio.eco.br>',
          to: [recipient],
          subject: subject,
          html: html,
        }),
      })
    );

    const results = await Promise.all(sendPromises);
    const failed = [];

    for (const res of results) {
      if (!res.ok) {
        const err = await res.json();
        failed.push(err);
      }
    }

    if (failed.length > 0) {
      console.error('[Resend] Erro detalhado:', JSON.stringify(failed));
      throw new Error(`Erro no Resend para alguns destinatários: ${JSON.stringify(failed)}`);
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })

  } catch (error: any) {
    console.error('Erro ao enviar notificação:', error)
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})
