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
    const { data, error } = await supabase.functions.invoke('process-payment', {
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
 * Process direct payment via Mercado Pago API (Card or PIX)
 */
export async function processDirectPayment(
    token: string | null,
    paymentMethodId: string,
    payerEmail: string,
    amount: number,
    description: string,
    installments: number,
    identificationType: string,
    identificationNumber: string,
    orderId: string,
    firstName?: string,
    lastName?: string,
    attemptId?: string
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
                first_name: firstName,
                last_name: lastName,
                identification: {
                    type: identificationType,
                    number: identificationNumber
                }
            },
            orderId,
            attemptId
        }
    });

    if (error) {
        console.error('Error invoking process-payment function:', error);
        // Extract detailed error from Edge Function response
        let errorData: any = null;
        try {
            errorData = await (error as any).context?.json?.();
            console.error('[MP Debug] Full error response:', JSON.stringify(errorData, null, 2));
        } catch (parseErr) {
            console.error('[MP Debug] Could not parse error body:', parseErr);
        }

        // Build descriptive error message
        const mpResponse = errorData?.mercadopago_response;
        const debugInfo = errorData?.debug_info;

        if (mpResponse || debugInfo) {
            const mpMsg = mpResponse?.message || 'Erro desconhecido';
            const mpCause = mpResponse?.cause?.[0]?.description || '';
            const payerEmail = debugInfo?.payer_email_sent || 'N/A';
            const payerCpf = debugInfo?.payer_cpf_sent || 'N/A';
            const tokenSuffix = debugInfo?.token_suffix || 'N/A';
            const fullDetails = `Mercado Pago: ${mpMsg}${mpCause ? ` (${mpCause})` : ''}\n\nDetalhes MP: ${JSON.stringify(mpResponse, null, 2)}\n\nDebug: Email=${payerEmail}, CPF=${payerCpf}, Token=...${tokenSuffix}`;
            throw new Error(fullDetails);
        }

        const msg = errorData?.error || errorData?.message || error.message;
        const details = errorData?.detail ? `\n\nDetalhes MP: ${JSON.stringify(errorData.detail, null, 2)}` : '';
        throw new Error(`${msg}${details}`);
    }

    if (data?.error) {
        const details = data.detail ? `\n\nDetalhes MP: ${JSON.stringify(data.detail, null, 2)}` : '';
        throw new Error(`${data.error}${details}`);
    }

    return data as PaymentResponse;
}
