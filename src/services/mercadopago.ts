import { supabase, supabaseDirect } from '../lib/supabase';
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
    const { data, error } = await supabaseDirect.functions.invoke('process-payment', {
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
                unit_price: item.discountPrice || item.price,
                description: `${item.selectedVariation || ''} ${item.selectedSize || ''}`.trim()
            }))
        }
    });

    if (error) {
        console.error('Error invoking Mercado Pago function:', error);
        
        let errorData: any = null;
        try {
            if ((error as any).context?.json) {
                errorData = await (error as any).context.json();
            } else if ((error as any).message && (error as any).message.includes('{')) {
                const jsonMatch = (error as any).message.match(/\{.*\}/);
                if (jsonMatch) errorData = JSON.parse(jsonMatch[0]);
            }
        } catch (parseErr) {
            console.error('[MP Debug] Could not parse error body:', parseErr);
        }

        const msg = errorData?.error || errorData?.message || error.message;
        throw new Error(`Erro ao processar pagamento com Mercado Pago: ${msg}`);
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
    attemptId?: string,
    deviceId?: string,
    items?: any[],
    address?: any,
    phone?: string
): Promise<any> {
    const numericAmount = Number(amount);
    const numericInstallments = Number(installments);

    if (isNaN(numericAmount)) throw new Error("Valor inválido");

    const cleanPhone = phone ? phone.replace(/\D/g, '') : '';

    const payload = {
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
                number: identificationNumber.replace(/\D/g, '')
            },
            phone: cleanPhone.length >= 10 ? {
                area_code: cleanPhone.substring(0, 2),
                number: cleanPhone.substring(2)
            } : undefined,
            address: address ? {
                zip_code: (address.zipCode || address.zip_code || '').replace(/\D/g, ''),
                street_name: address.street || address.street_name || '',
                street_number: address.number || address.street_number || '',
                neighborhood: address.neighborhood || '',
                city: address.city || '',
                federal_unit: address.state || address.federal_unit || ''
            } : undefined
        },
        orderId,
        attemptId,
        deviceId,
        items
    };

    console.log('[MP Service] Invoking process-payment with payload:', JSON.stringify(payload, null, 2));

    const { data, error } = await supabaseDirect.functions.invoke('process-payment', {
        body: payload
    });

    if (error) {
        console.error('Error invoking process-payment function:', error);

        let errorData: any = null;
        try {
            // Superior error extraction for Supabase Edge Functions
            if ((error as any).context?.json) {
                errorData = await (error as any).context.json();
            } else if ((error as any).message && (error as any).message.includes('{')) {
                // Sometimes the error message itself contains the JSON string
                const jsonMatch = (error as any).message.match(/\{.*\}/);
                if (jsonMatch) errorData = JSON.parse(jsonMatch[0]);
            }

            if (errorData) {
                console.error('[MP Debug] Extracted error data:', JSON.stringify(errorData, null, 2));
            }
        } catch (parseErr) {
            console.error('[MP Debug] Could not parse error body:', parseErr);
        }

        const msg = errorData?.error || errorData?.message || error.message;

        const collectorInfo = errorData?.debug_info?.collector_extracted
            ? `\n\nID do seu Token (Extraído): ${errorData.debug_info.collector_extracted}${errorData.debug_info.actual_owner_id ? `\nID Real da sua Conta: ${errorData.debug_info.actual_owner_id} (${errorData.debug_info.site_id || '?'})` : ''}${errorData.debug_info.email_id_payer ? `\nID do seu E-mail de Teste: ${errorData.debug_info.email_id_payer}` : ''}`
            : '';

        const mpDetails = (errorData?.mp_error || errorData?.mercadopago_response)
            ? `\n\nDetalhes MP: ${JSON.stringify(errorData.mp_error || errorData.mercadopago_response, null, 2)}`
            : '';

        const payloadDetails = (errorData?.mp_payload || errorData?.sent_payload)
            ? `\n\nPayload Encomendo ao MP: ${JSON.stringify(errorData?.mp_payload || errorData?.sent_payload, null, 2)}`
            : '';

        const tip = errorData?.debug_info?.tip
            ? `\n\nDICA: ${errorData.debug_info.tip}`
            : '';

        throw new Error(`${msg}${collectorInfo}${tip}${mpDetails}${payloadDetails}`);
    }

    if (data?.error) {
        const details = data.detail ? `\n\nDetalhes MP: ${JSON.stringify(data.detail, null, 2)}` : '';
        throw new Error(`${data.error}${details}`);
    }

    return data as PaymentResponse;
}
