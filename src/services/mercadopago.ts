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

    console.log('[MP Service] Inserting payment job to queue:', JSON.stringify(payload, null, 2));

    if (!orderId) {
        throw new Error('O ID do pedido é obrigatório para processamento em fila.');
    }

    // 1. Insere na fila do banco de dados (que vai disparar a Edge Function via Trigger)
    const { error: insertError } = await supabaseDirect.from('payment_queue').insert({
        order_id: orderId,
        payload: payload
    });

    if (insertError) {
        console.error('Error inserting payment to queue:', insertError);
        throw new Error(`Erro ao iniciar processamento de pagamento. Verifique sua conexão.`);
    }

    console.log('[MP Service] Payment queued successfully. Polling for results...');

    // 2. Fica perguntando ao banco de dados pelo resultado (Polling de até 40s)
    const maxAttempts = 20; // 20 tentativas * 2s = 40 segundos
    for (let i = 0; i < maxAttempts; i++) {
        await new Promise(resolve => setTimeout(resolve, 2000)); // Espera 2 segundos
        
        // Verifica o status do Job na fila
        const { data: job, error: jobError } = await supabaseDirect
            .from('payment_queue')
            .select('status, error_log')
            .eq('order_id', orderId)
            .order('created_at', { ascending: false })
            .limit(1)
            .single();

        if (jobError || !job) continue;

        if (job.status === 'COMPLETED') {
            // Sucesso! Pega o status real no pedido e retorna como se fosse a resposta da API
            const { data: order } = await supabaseDirect.from('orders').select('payment_status').eq('id', orderId).single();
            return { status: order?.payment_status || 'approved' } as PaymentResponse;
        }

        if (job.status === 'FAILED') {
            // Ocorreu um erro de negócio (ex: cartão recusado)
            let errorData: any = null;
            try {
                if (job.error_log && job.error_log.includes('{')) {
                    const jsonMatch = job.error_log.match(/\{.*\}/s);
                    if (jsonMatch) errorData = JSON.parse(jsonMatch[0]);
                }
            } catch (e) {}

            const msg = errorData?.error || errorData?.message || job.error_log || "Pagamento recusado";
            const mpDetails = (errorData?.mp_error || errorData?.mercadopago_response)
                ? `\n\nDetalhes MP: ${JSON.stringify(errorData.mp_error || errorData.mercadopago_response, null, 2)}`
                : '';
                
            throw new Error(`${msg}${mpDetails}`);
        }
    }

    // Se esgotar o tempo (Mercado Pago demorando demais), libera o usuário com 'in_process'
    // O Worker continuará tentando em background sem prender o navegador!
    console.warn('[MP Service] Polling timeout reached. Releasing UI as in_process.');
    return { status: 'in_process' } as PaymentResponse;
}
