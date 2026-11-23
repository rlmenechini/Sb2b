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
                description: `${item.selectedVariation || ''} ${item.selectedSize || ''}`.trim() || item.name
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

    if (paymentMethodId === 'pix') {
        console.log('[MP Service] Processando PIX de forma síncrona:', JSON.stringify(payload, null, 2));
        const { data, error } = await supabaseDirect.functions.invoke('process-payment', {
            body: payload
        });

        if (error) throw new Error(`Erro ao processar PIX: ${error.message}`);
        if (data?.error) throw new Error(data.error);

        return data as PaymentResponse;
    }

    console.log('[MP Service] Calling process-payment directly for card.');

    const { data: cardData, error: cardError } = await supabaseDirect.functions.invoke('process-payment', {
        body: payload
    });

    if (cardError) {
        console.error('Error invoking process-payment for card:', cardError);
        let errorData: any = null;
        try {
            if ((cardError as any).context?.json) {
                errorData = await (cardError as any).context.json();
            } else if ((cardError as any).message && (cardError as any).message.includes('{')) {
                const jsonMatch = (cardError as any).message.match(/\{.*\}/);
                if (jsonMatch) errorData = JSON.parse(jsonMatch[0]);
            }
        } catch (parseErr) {
            console.error('[MP Debug] Could not parse card error body:', parseErr);
        }
        const detailMsg = errorData?.error || errorData?.message || errorData?.cause?.[0]?.description;
        throw new Error(detailMsg || `Erro ao iniciar processamento de pagamento. Verifique sua conexão.`);
    }

    if (cardData?.error) throw new Error(cardData.error);

    return cardData as PaymentResponse;
}

export interface SplitPaymentPartInput {
    type: 'CARD' | 'PIX';
    amount: number;
    token?: string | null;
    payment_method_id: string;
    installments?: number;
}

export async function processSplitPayment(params: {
    splitMode: 'CARD_PIX' | 'CARD_CARD';
    payment1: SplitPaymentPartInput;
    payment2: SplitPaymentPartInput;
    payerEmail: string;
    description: string;
    identificationType: string;
    identificationNumber: string;
    orderId: string;
    firstName?: string;
    lastName?: string;
    attemptId?: string;
    deviceId?: string;
    items?: any[];
    address?: any;
    phone?: string;
}): Promise<any> {
    const cleanPhone = params.phone ? params.phone.replace(/\D/g, '') : '';
    const payload = {
        action: 'process-split-payment',
        splitMode: params.splitMode,
        payment1: {
            ...params.payment1,
            amount: Number(params.payment1.amount.toFixed(2)),
            installments: Number(params.payment1.installments || 1)
        },
        payment2: {
            ...params.payment2,
            amount: Number(params.payment2.amount.toFixed(2)),
            installments: Number(params.payment2.installments || 1)
        },
        description: params.description,
        payer: {
            email: params.payerEmail,
            first_name: params.firstName,
            last_name: params.lastName,
            identification: {
                type: params.identificationType,
                number: params.identificationNumber.replace(/\D/g, '')
            },
            phone: cleanPhone.length >= 10 ? {
                area_code: cleanPhone.substring(0, 2),
                number: cleanPhone.substring(2)
            } : undefined,
            address: params.address ? {
                zip_code: (params.address.zipCode || params.address.zip_code || '').replace(/\D/g, ''),
                street_name: params.address.street || params.address.street_name || '',
                street_number: params.address.number || params.address.street_number || '',
                neighborhood: params.address.neighborhood || '',
                city: params.address.city || '',
                federal_unit: params.address.state || params.address.federal_unit || ''
            } : undefined
        },
        orderId: params.orderId,
        attemptId: params.attemptId,
        deviceId: params.deviceId,
        items: params.items
    };

    const { data, error } = await supabaseDirect.functions.invoke('process-payment', {
        body: payload
    });

    if (error) {
        let errorData: any = null;
        try {
            if ((error as any).context?.json) {
                errorData = await (error as any).context.json();
            } else if ((error as any).message && (error as any).message.includes('{')) {
                const jsonMatch = (error as any).message.match(/\{.*\}/);
                if (jsonMatch) errorData = JSON.parse(jsonMatch[0]);
            }
        } catch (_parseErr) { }
        const detailMsg = errorData?.error || errorData?.message || errorData?.cause?.[0]?.description;
        throw new Error(detailMsg || error.message || 'Erro ao processar pagamento dividido.');
    }

    if (data?.error) throw new Error(data.error);
    return data;
}
