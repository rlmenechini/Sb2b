
import { Order, User, Product } from '../../types';

/**
 * Serviço de E-mail usando Resend
 * 
 * Para configurar:
 * 1. Crie uma conta em https://resend.com
 * 2. Obtenha sua API Key
 * 3. Adicione ao seu projeto (ex: .env)
 */

const RESEND_API_KEY = 're_PLACEHOLDER'; // Substitua pela sua chave real

export const sendOrderConfirmationEmail = async (order: Order, customer: User, products: Product[]) => {
    console.log(`[Email Service] Preparando e-mail para ${customer.email} (Pedido: ${order.id})`);

    const itemsHtml = order.items.map(item => {
        const product = products.find(p => p.id === item.productId);
        return `
      <tr>
        <td style="padding: 10px; border-bottom: 1px solid #eee;">
          <strong>${product?.name || 'Produto'}</strong><br>
          <small>Qtd: ${item.quantity} | Tam: ${item.selectedSize || 'Geral'}</small>
        </td>
        <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: right;">
          R$ ${item.price.toFixed(2)}
        </td>
      </tr>
    `;
    }).join('');

    const emailHtml = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
      <div style="background-color: #002b5c; padding: 40px 20px; text-align: center; color: white;">
        <h1 style="margin: 0; font-style: italic;">Onbio</h1>
        <p style="margin: 10px 0 0; opacity: 0.8; text-transform: uppercase; font-size: 12px; letter-spacing: 2px;">Confirmação de Pedido</p>
      </div>
      
      <div style="padding: 30px;">
        <h2 style="color: #1e293b;">Olá, ${customer.name}!</h2>
        <p style="color: #64748b; line-height: 1.6;">Recebemos seu pedido com sucesso! Estamos preparando tudo com muito carinho para você.</p>
        
        <div style="margin: 30px 0; padding: 20px; background-color: #f8fafc; border-radius: 12px;">
          <p style="margin: 0; font-weight: bold; color: #002b5c;">Pedido: #${order.id.split('_')[1] || order.id}</p>
          <p style="margin: 5px 0 0; font-size: 12px; color: #64748b;">${new Date(order.createdAt).toLocaleDateString('pt-BR')}</p>
        </div>

        <table style="width: 100%; border-collapse: collapse;">
          <thead>
            <tr style="text-align: left; font-size: 12px; text-transform: uppercase; color: #94a3b8;">
              <th style="padding: 10px; border-bottom: 2px solid #e2e8f0;">Produto</th>
              <th style="padding: 10px; border-bottom: 2px solid #e2e8f0; text-align: right;">Preço</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHtml}
          </tbody>
          <tfoot>
            <tr>
              <td style="padding: 10px; font-weight: bold;">Subtotal</td>
              <td style="padding: 10px; text-align: right;">R$ ${(order.total - (order.shippingCost || 0)).toFixed(2)}</td>
            </tr>
            <tr>
              <td style="padding: 10px; font-weight: bold;">Frete</td>
              <td style="padding: 10px; text-align: right;">R$ ${order.shippingCost?.toFixed(2) || '0.00'}</td>
            </tr>
            <tr style="font-size: 20px; color: #002b5c;">
              <td style="padding: 20px 10px; font-weight: 900; font-style: italic;">TOTAL</td>
              <td style="padding: 20px 10px; text-align: right; font-weight: 900; font-style: italic;">R$ ${order.total.toFixed(2)}</td>
            </tr>
          </tfoot>
        </table>

        <div style="margin-top: 30px; border-top: 1px solid #e2e8f0; pt: 30px;">
          <p style="margin: 0; font-weight: bold; font-size: 14px; color: #002b5c;">Forma de Pagamento</p>
          <p style="margin: 5px 0 0; color: #64748b;">${order.paymentMethod}</p>
        </div>

        <div style="margin-top: 20px;">
          <p style="margin: 0; font-weight: bold; font-size: 14px; color: #002b5c;">Endereço de Entrega</p>
          <p style="margin: 5px 0 0; color: #64748b; font-size: 13px;">
            ${order.shippingAddress?.street}, ${order.shippingAddress?.number}<br>
            ${order.shippingAddress?.neighborhood} - ${order.shippingAddress?.city}/${order.shippingAddress?.state}<br>
            CEP: ${order.shippingAddress?.zipCode}
          </p>
        </div>
      </div>

      <div style="background-color: #f8fafc; padding: 30px; text-align: center; border-top: 1px solid #e2e8f0;">
        <p style="margin: 0; font-size: 12px; color: #94a3b8;">Dúvidas? Entre em contato com nosso suporte.</p>
        <p style="margin: 10px 0 0; font-weight: bold; color: #002b5c;">Equipe Onbio</p>
      </div>
    </div>
  `;

    if (RESEND_API_KEY === 're_PLACEHOLDER') {
        console.warn('[Email Service] API Key do Resend não configurada. E-mail logado no console para conferência.');
        // Em desenvolvimento, apenas logamos o conteúdo
        return;
    }

    try {
        const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${RESEND_API_KEY}`
            },
            body: JSON.stringify({
                from: 'Onbio <contato@onbio.com.br>',
                to: [customer.email],
                subject: `Pedido Confirmado #${order.id.split('_')[1] || order.id}`,
                html: emailHtml
            })
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`Resend API Error: ${JSON.stringify(errorData)}`);
        }

        console.log('[Email Service] E-mail enviado via Resend!');
    } catch (error) {
        console.error('[Email Service] Erro ao enviar e-mail:', error);
    }
};
