import { supabase, supabaseDirect, getActiveTenantHeader } from '../lib/supabase';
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

export interface PaymentJobPollResult {
    id: string;
    orderId: string;
    status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
    retryCount: number;
    maxRetries: number;
    result: any;
    errorLog?: string | null;
}

/**
 * Polls public.get_payment_job_status until the async worker finishes (or timeout).
 * If the queue is under extreme load and exceeds timeoutMs, returns a safe
 * { queuedInBackground: true } object so the customer is never prompted to pay twice.
 */
export async function waitForPaymentJob(
    jobId: string,
    onProgress?: (label: string) => void,
    timeoutMs: number = 45000
): Promise<any> {
    const start = Date.now();
    const intervalMs = 1500;

    onProgress?.('Pedido na fila segura...');

    while (Date.now() - start < timeoutMs) {
        await new Promise((r) => setTimeout(r, intervalMs));

        const { data, error } = await supabase.rpc('get_payment_job_status', { p_job_id: jobId });
        if (error) {
            console.warn('[MP Queue Poll] Transient poll warning:', error.message);
            continue;
        }
        const job = data as PaymentJobPollResult | null;
        if (!job) continue;

        if (job.status === 'PENDING') {
            onProgress?.(job.retryCount > 0
                ? `Reprocessando pagamento (tentativa ${job.retryCount + 1})...`
                : 'Aguardando na fila de pagamento...');
        } else if (job.status === 'PROCESSING') {
            onProgress?.('Autorizando no Mercado Pago...');
        } else if (job.status === 'COMPLETED') {
            return job.result || { status: 'in_process', jobId };
        } else if (job.status === 'FAILED') {
            const msg = job.result?.error || job.errorLog || 'Pagamento recusado ou falhou no processamento.';
            throw new Error(msg);
        }
    }

    return {
        queuedInBackground: true,
        jobId,
        status: 'in_process',
        status_detail: 'queued_background'
    };
}

/**
 * Triggers the payment-worker manually (used by Admin Queue Monitor)
 */
export async function triggerPaymentWorker(batchSize: number = 10, jobId?: string): Promise<any> {
    const tenantHeader = getActiveTenantHeader();
    const { data, error } = await supabaseDirect.functions.invoke('payment-worker', {
        body: jobId ? { mode: 'SINGLE', jobId } : { mode: 'BATCH', batchSize },
        ...(tenantHeader ? { headers: { 'x-tenant-id': tenantHeader } } : {})
    });
    if (error) throw new Error(error.message || 'Erro ao acionar worker da fila');
    return data;
}

/**
 * Triggers the Mercado Pago reconciler (used by Admin Queue Monitor)
 */
export async function triggerPaymentReconciler(orderId?: string): Promise<any> {
    const tenantHeader = getActiveTenantHeader();
    const { data, error } = await supabaseDirect.functions.invoke('reconcile-payments', {
        body: {
            ...(orderId ? { orderId } : { limit: 50 }),
            ...(tenantHeader ? { tenantId: tenantHeader } : {})
        },
        ...(tenantHeader ? { headers: { 'x-tenant-id': tenantHeader } } : {})
    });
    if (error) throw new Error(error.message || 'Erro ao reconciliar pagamentos');
    return data;
}

/**
 * Process direct payment via Mercado Pago API (Card or PIX) — Async Queue-First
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
    phone?: string,
    onProgress?: (label: string) => void
): Promise<any> {
    const numericAmount = Number(amount);
    const numericInstallments = Number(installments);

    if (isNaN(numericAmount)) throw new Error("Valor inválido");

    const cleanPhone = phone ? phone.replace(/\D/g, '') : '';
    const tenantHeader = getActiveTenantHeader();

    const payload = {
        async: true,
        tenantId: tenantHeader || undefined,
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

    onProgress?.('Enviando pagamento para fila segura...');

    const { data, error } = await supabaseDirect.functions.invoke('process-payment', {
        body: payload,
        ...(tenantHeader ? { headers: { 'x-tenant-id': tenantHeader } } : {})
    });

    if (error) {
        console.error('Error invoking process-payment:', error);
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
        throw new Error(detailMsg || `Erro ao iniciar processamento de pagamento. Verifique sua conexão.`);
    }

    if (data?.error) throw new Error(data.error);

    if (data?.queued && data?.jobId) {
        return await waitForPaymentJob(data.jobId, onProgress);
    }

    return data as PaymentResponse;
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
    onProgress?: (label: string) => void;
}): Promise<any> {
    const cleanPhone = params.phone ? params.phone.replace(/\D/g, '') : '';
    const tenantHeader = getActiveTenantHeader();
    const payload = {
        async: true,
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
        tenantId: tenantHeader || undefined,
        attemptId: params.attemptId,
        deviceId: params.deviceId,
        items: params.items
    };

    params.onProgress?.('Enviando pagamento dividido para fila...');

    const { data, error } = await supabaseDirect.functions.invoke('process-payment', {
        body: payload,
        ...(tenantHeader ? { headers: { 'x-tenant-id': tenantHeader } } : {})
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

    if (data?.queued && data?.jobId) {
        return await waitForPaymentJob(data.jobId, params.onProgress);
    }

    return data;
}
