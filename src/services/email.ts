import { supabase, supabaseDirect } from '../lib/supabase';
import { Order, User, Product } from '../../types';

export const sendOrderConfirmationEmail = async (order: Order, customer: User, products: Product[]) => {
  console.log(`[Email Service] Enviando e-mail de confirmação para ${customer.email} (Pedido: ${order.id})`);

  const items = order.items.map(item => {
    const product = products.find(p => p.id === item.productId);
    return {
      name: product?.name || 'Produto',
      quantity: item.quantity,
      price: item.price,
      selectedSize: item.selectedSize,
      selectedVariation: item.selectedVariation
    };
  });

  try {
    const { data: result, error } = await supabaseDirect.functions.invoke('send-notification', {
      body: {
        type: 'new_order',
        data: {
          to: [customer.email],
          orderId: order.id,
          customerName: customer.name,
          total: order.total,
          items,
          shippingAddress: order.shippingAddress,
          status: order.status
        }
      }
    });

    if (error) throw new Error(error.message);
    return result;
  } catch (error) {
    console.error('[Email Service] Erro ao enviar confirmação para o cliente:', error);
    return null;
  }
};

export const sendContactEmail = async (data: { name: string, email: string, phone: string, message: string }) => {
  console.log(`[Email Service] Chamando Edge Function para e-mail de contato de ${data.name}`);

  try {
    const { data: result, error } = await supabaseDirect.functions.invoke('send-contact-email', {
      body: data
    });

    if (error) {
      throw new Error(`Erro na Edge Function: ${error.message}`);
    }

    console.log('[Email Service] E-mail de contato enviado com sucesso via Edge Function!');
    return result;
  } catch (error) {
    console.error('[Email Service] Erro ao enviar e-mail de contato:', error);
    throw error;
  }
};

export const sendOrderNotification = async (order: Order, customer: User, products: Product[], recipients: string[]) => {
  console.log(`[Email Service] Enviando notificações de pedido ${order.id} para: ${recipients.join(', ')}`);

  const items = order.items.map(item => {
    const product = products.find(p => p.id === item.productId);
    return {
      name: product?.name || 'Produto',
      quantity: item.quantity,
      price: item.price,
      selectedSize: item.selectedSize,
      selectedVariation: item.selectedVariation
    };
  });

  try {
    const { data: result, error } = await supabaseDirect.functions.invoke('send-notification', {
      body: {
        type: 'new_order',
        data: {
          to: recipients,
          orderId: order.id,
          customerName: customer.name,
          total: order.total,
          items,
          shippingAddress: order.shippingAddress,
          status: order.status
        }
      }
    });

    if (error) throw new Error(error.message);
    return result;
  } catch (error) {
    console.error('[Email Service] Erro ao enviar notificações de pedido:', error);
    return null;
  }
};

export const sendAdminOrderNotification = async (order: Order, customer: User, products: Product[]) => {
  return sendOrderNotification(order, customer, products, ['contato@onbio.eco.br']);
};

export const sendCommissionNotification = async (user: User, commission: any, orderId: string) => {
  console.log(`[Email Service] Enviando notificação de comissão para ${user.email}`);

  try {
    const { data: result, error } = await supabaseDirect.functions.invoke('send-notification', {
      body: {
        type: 'commission_received',
        data: {
          userName: user.name,
          userEmail: user.email,
          amount: commission.amount,
          orderId,
          releaseDate: commission.releaseDate,
          commissionType: commission.type
        }
      }
    });

    if (error) throw new Error(error.message);
    return result;
  } catch (error) {
    console.error('[Email Service] Erro ao enviar notificação de comissão:', error);
    return null;
  }
};

export const sendWelcomeEmail = async (user: User) => {
  console.log(`[Email Service] Enviando e-mail de boas-vindas para ${user.email}`);

  try {
    const { data: result, error } = await supabaseDirect.functions.invoke('send-notification', {
      body: {
        type: 'welcome_email',
        data: {
          userName: user.name,
          userEmail: user.email
        }
      }
    });

    if (error) throw new Error(error.message);
    return result;
  } catch (error) {
    console.error('[Email Service] Erro ao enviar e-mail de boas-vindas:', error);
    return null;
  }
};

export const sendInactivityAlertEmail = async (user: User, daysInactive: number, goal: number) => {
  console.log(`[Email Service] Enviando alerta de inatividade (${daysInactive} dias) para ${user.email}`);

  try {
    const { data: result, error } = await supabaseDirect.functions.invoke('send-notification', {
      body: {
        type: 'inactivity_alert',
        data: {
          userName: user.name,
          userEmail: user.email,
          daysInactive: daysInactive,
          goal: goal
        }
      }
    });

    if (error) throw new Error(error.message);
    return result;
  } catch (error) {
    console.error('[Email Service] Erro ao enviar alerta de inatividade:', error);
    return null;
  }
};
