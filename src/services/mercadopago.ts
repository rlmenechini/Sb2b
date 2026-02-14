import { supabase } from '../lib/supabase';
import { Order, CartItem, PaymentResponse } from '../../types';

export interface MercadoPagoPreferenceResponse {
    id: string;
    init_point: string;
    sandbox_init_point: string;
}

/**
 * Calls the Supabase Edge Function to create a Mercado Pago preference.
 */
export async function createMercadoPagoPreference(order: Order, items: CartItem[]): Promise<MercadoPagoPreferenceResponse> {
    const { data, error } = await supabase.functions.invoke('mercadopago', {
        body: {
            action: 'create-preference',
            siteUrl: window.location.origin,
            order: {
                id: order.id,
                total: order.total,
                shippingCost: order.shippingCost,
                customerEmail: order.shippingAddress && 'email' in order.shippingAddress ? (order.shippingAddress as any).email : '',
            },
            items: items.map(item => ({
                id: item.id,
                title: item.name,
                quantity: item.quantity,
                unit_price: item.price,
                description: `${item.selectedVariation || ''} ${item.selectedSize || ''}`.trim()
            }))
        }
    });

    if (error) {
        console.error('Error invoking Mercado Pago function:', error);
        throw new Error('Erro ao processar pagamento com Mercado Pago.');
    }

    if (data.error) {
        throw new Error(data.error);
    }

    return data as MercadoPagoPreferenceResponse;
}

/**
 * Process direct payment via Mercado Pago API
 */
export async function processDirectPayment(
    token: string,
    paymentMethodId: string,
    payerEmail: string,
    amount: number,
    description: string,
    installments: number,
    identificationType: string,
    identificationNumber: string,
    orderId: string
): Promise<any> {
    const numericAmount = Number(amount);
    const numericInstallments = Number(installments);

    if (isNaN(numericAmount)) throw new Error("Valor inválido");

    const { data, error } = await supabase.functions.invoke('process-payment', {
        body: {
            token,
            payment_method_id: paymentMethodId,
            transaction_amount: numericAmount,
            installments: numericInstallments,
            description,
            payer: {
                email: payerEmail,
                identification: {
                    type: identificationType,
                    number: identificationNumber
                }
            },
            orderId
        }
    });

    if (error) {
        console.error('Error invoking process-payment function:', error);
        throw new Error('Erro ao processar pagamento.');
    }

    if (data.error) {
        throw new Error(data.error);
    }

    return data as PaymentResponse;
}
