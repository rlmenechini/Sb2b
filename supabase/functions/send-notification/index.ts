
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

    const to = data.to || ['contato@onbio.eco.br'];
    const results = [];
    console.log(`[Resend] Enviando notification do tipo ${type} para ${to.join(', ')}...`);

    for (const recipient of to) {
      let subject = '';
      let html = '';
      const isAdmin = recipient === 'contato@onbio.eco.br';

      if (type === 'new_order' || type === 'order_approved') {
        const { orderId, customerName, total, items, shippingAddress, status } = data;
        const isApproved = type === 'order_approved' || status === 'APPROVED';
        const displayId = orderId.split('_')[1] || orderId;

        // Custom Subject
        if (isAdmin) {
          subject = `${isApproved ? '💰 Pagamento Aprovado' : '🛒 Novo Pedido'}: #${displayId}`;
        } else {
          subject = `${isApproved ? '✅ Pagamento Confirmado!' : '📦 Recebemos seu pedido!'} - #${displayId}`;
        }

        const itemsHtml = items.map((item: any) => `
          <tr>
            <td style="padding: 12px 0; border-bottom: 1px solid #f1f5f9;">
              <div style="font-weight: 600; color: #1e293b;">${item.name || 'Produto'}</div>
              <div style="font-size: 12px; color: #64748b; margin-top: 2px;">
                Qtd: ${item.quantity} | ${item.selectedSize ? `Tam: ${item.selectedSize}` : (item.selectedVariation ? `Var: ${item.selectedVariation}` : 'Geral')}
              </div>
            </td>
            <td style="padding: 12px 0; border-bottom: 1px solid #f1f5f9; text-align: right; font-weight: 600; color: #1e293b;">
              R$ ${Number(item.price).toFixed(2)}
            </td>
          </tr>
        `).join('');

        const mainTitle = isAdmin 
          ? (isApproved ? 'Pagamento Aprovado' : 'Novo Pedido Recebido')
          : (isApproved ? `Olá, ${customerName.split(' ')[0]}! Seu pagamento foi confirmado.` : `Olá, ${customerName.split(' ')[0]}! Recebemos seu pedido.`);
        
        const mainDesc = isAdmin
          ? (isApproved ? 'Um novo pagamento foi identificado e o pedido está pronto para processamento.' : 'Um novo pedido foi realizado e aguarda confirmação de pagamento.')
          : (isApproved ? 'Tudo certo! Recebemos a confirmação do seu pagamento e já estamos preparando seu pedido com muito carinho.' : 'Seu pedido foi registrado com sucesso. Assim que o pagamento for confirmado, iniciaremos a preparação para o envio.');

        const statusLabel = isApproved ? 'Pagamento Confirmado' : 'Aguardando Pagamento';
        const statusColor = isApproved ? '#10b981' : '#f59e0b';

        html = `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <style>
              @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');
            </style>
          </head>
          <body style="font-family: 'Inter', sans-serif; background-color: #f8fafc; margin: 0; padding: 40px 20px;">
            <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 24px; overflow: hidden; shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);">
              <!-- Header -->
              <div style="background-color: #002b5c; padding: 40px; text-align: center;">
                <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -1px;">ONBIO</h1>
                <div style="display: inline-block; margin-top: 15px; padding: 6px 16px; background-color: rgba(255,255,255,0.1); border-radius: 100px; color: #ffffff; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px;">
                  ${isApproved ? '✓ Pagamento Confirmado' : '⌛ Aguardando Pagamento'}
                </div>
              </div>

              <!-- Body -->
              <div style="padding: 40px;">
                <h2 style="color: #0f172a; margin: 0 0 12px; font-size: 22px; font-weight: 700; line-height: 1.2;">${mainTitle}</h2>
                <p style="color: #475569; margin: 0 0 30px; line-height: 1.6; font-size: 15px;">${mainDesc}</p>

                <!-- Order Summary Card -->
                <div style="background-color: #f1f5f9; border-radius: 20px; padding: 24px; margin-bottom: 30px;">
                  <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                    <span style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase;">Número do Pedido</span>
                    <span style="font-size: 12px; font-weight: 700; color: #0f172a;">#${displayId}</span>
                  </div>
                  <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                    <span style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase;">Status Atual</span>
                    <span style="font-size: 12px; font-weight: 700; color: ${statusColor}; text-transform: uppercase;">${statusLabel}</span>
                  </div>
                  <div style="display: flex; justify-content: space-between; padding-top: 8px; border-top: 1px solid #e2e8f0;">
                    <span style="font-size: 14px; font-weight: 700; color: #0f172a;">Total do Pedido</span>
                    <span style="font-size: 16px; font-weight: 800; color: #002b5c;">R$ ${Number(total).toFixed(2)}</span>
                  </div>
                </div>

                <!-- Items Table -->
                <table style="width: 100%; border-collapse: collapse; margin-bottom: 30px;">
                  <thead>
                    <tr>
                      <th style="text-align: left; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; padding-bottom: 12px; border-bottom: 2px solid #f1f5f9;">Itens</th>
                      <th style="text-align: right; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; padding-bottom: 12px; border-bottom: 2px solid #f1f5f9;">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>${itemsHtml}</tbody>
                </table>

                <!-- Shipping Address -->
                <div style="border: 1px solid #e2e8f0; border-radius: 20px; padding: 24px;">
                  <h3 style="margin: 0 0 12px; font-size: 13px; font-weight: 700; color: #0f172a; text-transform: uppercase; display: flex; align-items: center;">
                    📍 Endereço de Entrega
                  </h3>
                  <div style="color: #475569; font-size: 14px; line-height: 1.5;">
                    ${shippingAddress.street}, ${shippingAddress.number} ${shippingAddress.complement || ''}<br>
                    ${shippingAddress.neighborhood} - ${shippingAddress.city}/${shippingAddress.state}<br>
                    CEP: ${shippingAddress.zipCode}
                  </div>
                </div>

                ${!isAdmin && isApproved ? `
                  <div style="margin-top: 30px; text-align: center;">
                    <a href="https://onbio.eco.br" style="display: inline-block; background-color: #002b5c; color: #ffffff; padding: 16px 32px; border-radius: 14px; text-decoration: none; font-weight: 700; font-size: 14px;">Acompanhar meu pedido</a>
                  </div>
                ` : ''}
              </div>

              <!-- Footer -->
              <div style="background-color: #f8fafc; padding: 30px; text-align: center; border-top: 1px solid #f1f5f9;">
                <p style="margin: 0; font-size: 12px; color: #94a3b8; line-height: 1.6;">
                  ${isAdmin ? 'Acesse o painel administrativo para processar este pedido.' : 'Este é um e-mail automático. Caso tenha dúvidas, entre em contato através de nossos canais oficiais.'}
                </p>
                <p style="margin: 10px 0 0; font-size: 11px; color: #cbd5e1; font-weight: 600; text-transform: uppercase;">
                  © ${new Date().getFullYear()} Onbio - Cosméticos Ecológicos
                </p>
              </div>
            </div>
          </body>
          </html>
        `;
      } else if (type === 'payment_rejected') {
        const { orderId, customerName, total } = data;
        const displayId = orderId.split('_')[1] || orderId;
        subject = `⚠️ Problema com o Pagamento: #${displayId}`;

        html = `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <style>
              @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');
            </style>
          </head>
          <body style="font-family: 'Inter', sans-serif; background-color: #fef2f2; margin: 0; padding: 40px 20px;">
            <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 24px; overflow: hidden; shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);">
              <div style="background-color: #dc2626; padding: 40px; text-align: center;">
                <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -1px;">ONBIO</h1>
                <div style="display: inline-block; margin-top: 15px; padding: 6px 16px; background-color: rgba(255,255,255,0.2); border-radius: 100px; color: #ffffff; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px;">
                  ⚠️ Pagamento Recusado
                </div>
              </div>
              <div style="padding: 40px;">
                <h2 style="color: #0f172a; margin: 0 0 12px; font-size: 22px; font-weight: 700;">Olá, ${customerName.split(' ')[0]}!</h2>
                <p style="color: #475569; margin: 0 0 24px; line-height: 1.6;">Infelizmente seu pagamento não foi autorizado pela operadora.</p>
                <div style="background-color: #fff1f2; border: 1px solid #fecdd3; border-radius: 20px; padding: 24px; text-align: center; margin-bottom: 24px;">
                  <p style="margin: 0; color: #9f1239; font-weight: 700; font-size: 16px;">O valor de R$ ${Number(total).toFixed(2)} não foi aprovado.</p>
                  <p style="margin: 8px 0 0; color: #e11d48; font-size: 13px;">Verifique os dados do cartão, o limite disponível ou tente pagar via PIX para aprovação imediata.</p>
                </div>
                <div style="text-align: center;">
                  <a href="https://onbio.eco.br" style="display: inline-block; background-color: #002b5c; color: #ffffff; padding: 16px 32px; border-radius: 14px; text-decoration: none; font-weight: 700; font-size: 14px;">Tentar novamente</a>
                </div>
              </div>
            </div>
          </body>
          </html>
        `;
      } else if (type === 'commission_received') {
        const { userName, userEmail, amount, orderId, releaseDate, commissionType } = data;
        const displayId = orderId.split('_')[1] || orderId;
        subject = `🎉 Você recebeu uma comissão! (#${displayId})`;
        const typeLabel = commissionType === 'DIRECT' ? 'Venda Direta' : 'Venda de Equipe';
        const releaseFormatted = new Date(releaseDate).toLocaleDateString('pt-BR');

        html = `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <style>
              @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');
            </style>
          </head>
          <body style="font-family: 'Inter', sans-serif; background-color: #ecfdf5; margin: 0; padding: 40px 20px;">
            <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 24px; overflow: hidden; shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);">
              <div style="background-color: #059669; padding: 40px; text-align: center;">
                <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: 800;">ONBIO</h1>
                <div style="display: inline-block; margin-top: 15px; padding: 6px 16px; background-color: rgba(255,255,255,0.2); border-radius: 100px; color: #ffffff; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px;">
                  💸 Nova Comissão
                </div>
              </div>
              <div style="padding: 40px; text-align: center;">
                <h2 style="color: #064e3b; margin: 0 0 8px; font-size: 22px; font-weight: 700;">Parabéns, ${userName.split(' ')[0]}!</h2>
                <p style="color: #065f46; margin: 0 0 30px;">Sua comissão acaba de ser registrada.</p>
                <div style="background-color: #f0fdf4; border: 2px dashed #10b981; border-radius: 30px; padding: 40px; margin-bottom: 24px;">
                   <div style="font-size: 48px; font-weight: 800; color: #059669; line-height: 1;">R$ ${Number(amount).toFixed(2)}</div>
                   <div style="font-size: 14px; color: #059669; font-weight: 700; margin-top: 10px; text-transform: uppercase; letter-spacing: 1px;">${typeLabel}</div>
                </div>
                <div style="color: #065f46; font-size: 14px;">
                  Pedido: #${displayId} • Disponível em: ${releaseFormatted}
                </div>
              </div>
            </div>
          </body>
          </html>
        `;
      } else if (type === 'welcome_email') {
        const { userName, userEmail } = data;
        subject = `🌱 Seja bem-vindo à Onbio! Cadastro Aprovado`;

        html = `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <style>
              @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');
            </style>
          </head>
          <body style="font-family: 'Inter', sans-serif; background-color: #f8fafc; margin: 0; padding: 40px 20px;">
            <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 24px; overflow: hidden; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);">
              <!-- Header -->
              <div style="background-color: #002b5c; padding: 40px; text-align: center;">
                <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -1px;">ONBIO</h1>
                <div style="display: inline-block; margin-top: 15px; padding: 6px 16px; background-color: rgba(16, 185, 129, 0.2); border-radius: 100px; color: #10b981; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px;">
                  ✓ Cadastro Aprovado
                </div>
              </div>

              <!-- Body -->
              <div style="padding: 40px;">
                <h2 style="color: #0f172a; margin: 0 0 12px; font-size: 22px; font-weight: 700; line-height: 1.2;">Olá, ${userName}!</h2>
                <p style="color: #475569; margin: 0 0 24px; line-height: 1.6; font-size: 15px;">
                  Seja muito bem-vindo à <strong>Onbio</strong>! É com grande alegria que informamos que o seu cadastro como **Parceiro de Rede** foi <strong>aprovado com sucesso!</strong>
                </p>
                
                <div style="background-color: #ecfdf5; border: 1px solid #d1fae5; border-radius: 20px; padding: 24px; margin-bottom: 30px;">
                  <h3 style="margin: 0 0 8px; font-size: 14px; font-weight: 700; color: #065f46; text-transform: uppercase;">
                    📦 Seu Kit de Adesão está a caminho!
                  </h3>
                  <p style="margin: 0; color: #065f46; font-size: 13px; line-height: 1.5;">
                    Nosso time de logística já foi notificado e está preparando o envio do seu Kit de Adesão com muito carinho. Em breve, você receberá o código de rastreio para acompanhar a entrega diretamente no seu e-mail.
                  </p>
                </div>

                <h3 style="color: #0f172a; font-size: 14px; font-weight: 700; text-transform: uppercase; margin: 0 0 12px;">🔑 Seus Dados de Acesso</h3>
                <div style="background-color: #f1f5f9; border-radius: 20px; padding: 24px; margin-bottom: 30px;">
                  <table style="width: 100%; border-collapse: collapse;">
                    <tr>
                      <td style="padding: 8px 0; color: #64748b; font-size: 13px; font-weight: 600; text-transform: uppercase;">Plataforma:</td>
                      <td style="padding: 8px 0; color: #0f172a; font-size: 14px; font-weight: 700; text-align: right;">Onbio Oficina Virtual</td>
                    </tr>
                    <tr>
                      <td style="padding: 8px 0; color: #64748b; font-size: 13px; font-weight: 600; text-transform: uppercase;">Usuário/E-mail:</td>
                      <td style="padding: 8px 0; color: #0f172a; font-size: 14px; font-weight: 700; text-align: right;">${userEmail}</td>
                    </tr>
                    <tr>
                      <td style="padding: 8px 0; color: #64748b; font-size: 13px; font-weight: 600; text-transform: uppercase;">Senha Provisória:</td>
                      <td style="padding: 8px 0; color: #002b5c; font-size: 14px; font-weight: 800; text-align: right;">Onbio123</td>
                    </tr>
                  </table>
                </div>

                <div style="background-color: #fef3c7; border: 1px solid #fde68a; border-radius: 16px; padding: 16px; margin-bottom: 30px; color: #92400e; font-size: 12px; font-weight: 600; line-height: 1.5;">
                  ⚠️ IMPORTANTE: Por segurança, no seu primeiro login você será solicitado a cadastrar uma nova senha pessoal de sua preferência.
                </div>

                <div style="text-align: center;">
                  <a href="https://onbio.eco.br" style="display: inline-block; background-color: #002b5c; color: #ffffff; padding: 16px 32px; border-radius: 14px; text-decoration: none; font-weight: 700; font-size: 14px;">Acessar Escritório Virtual</a>
                </div>
              </div>

              <!-- Footer -->
              <div style="background-color: #f8fafc; padding: 30px; text-align: center; border-top: 1px solid #f1f5f9;">
                <p style="margin: 0; font-size: 12px; color: #94a3b8; line-height: 1.6;">
                  Este é um e-mail automático. Caso tenha dúvidas, entre em contato através de nossos canais oficiais de suporte.
                </p>
                <p style="margin: 10px 0 0; font-size: 11px; color: #cbd5e1; font-weight: 600; text-transform: uppercase;">
                  © ${new Date().getFullYear()} Onbio - Cosméticos Ecológicos
                </p>
              </div>
            </div>
          </body>
          </html>
        `;
      } else {
        throw new Error('Tipo de notificação inválido.');
      }

      const res = await fetch('https://api.resend.com/emails', {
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
      });

      if (!res.ok) {
        failed.push(await res.json());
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
