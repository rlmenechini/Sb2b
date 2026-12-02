import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { MercadoPagoConfig, Payment, Preference } from 'npm:mercadopago'

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-meli-session-id, x-tenant-id',
}

serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        const supabaseService = createClient(supabaseUrl, supabaseServiceKey)

        // Parse Request Body
        let body: any;
        try {
            body = await req.json();
        } catch (e) {
            throw new Error('Corpo da requisição inválido (JSON malformado)');
        }

        // Extracted variables with fallback mapping
        const action = body.action || 'process-payment';
        const orderId = body.orderId || body.order?.id;

        // Amount logic: extract from multiple possible sources
        const rawAmount = body.transaction_amount ?? body.amount ?? body.order?.total ?? body.total;

        if (action === 'process-payment' && (rawAmount === undefined || rawAmount === null || isNaN(parseFloat(String(rawAmount))))) {
            console.error('[MP ERROR] Missing amount in body:', JSON.stringify(body));
            throw new Error(`O valor do pagamento (transaction_amount) é obrigatório.`);
        }

        const amount = rawAmount ? parseFloat(String(rawAmount)) : 0;
        const installments = parseInt(String(body.installments)) || 1;
        const paymentMethodId = body.payment_method_id || body.paymentMethodId;
        const token = body.token;
        const deviceId = req.headers.get('x-meli-session-id') || body.deviceId;
        const description = body.description || `Pagamento Pedido #${orderId}`;
        const payer = body.payer;
        const items = body.items || body.order?.items || [];

        // Multi-tenant resolution: prefer order.tenant_id, fallback to header/body x-tenant-id
        let resolvedTenantId: string | null = req.headers.get('x-tenant-id') || body.tenantId || null;
        if (orderId) {
            const { data: orderTenantRow } = await supabaseService
                .from('orders')
                .select('tenant_id')
                .eq('id', orderId)
                .maybeSingle();
            if (orderTenantRow?.tenant_id) {
                resolvedTenantId = orderTenantRow.tenant_id;
            }
        }

        // Fetch Mercadopago config from database scoped to tenant
        let configQuery = supabaseService.from('payment_config').select('*');
        if (resolvedTenantId) {
            configQuery = configQuery.eq('tenant_id', resolvedTenantId);
        }
        const { data: config, error: configError } = await configQuery.limit(1).maybeSingle();

        if (configError || !config || !config.mercadopago_access_token) {
            throw new Error('Configuração do Mercado Pago não encontrada para esta empresa.');
        }

        const effectiveTenantId = resolvedTenantId || config.tenant_id || null;
        const webhookNotificationUrl = effectiveTenantId
            ? `${supabaseUrl}/functions/v1/mercadopago-webhook?tenant_id=${encodeURIComponent(effectiveTenantId)}`
            : `${supabaseUrl}/functions/v1/mercadopago-webhook`;

        const client = new MercadoPagoConfig({
            accessToken: config.mercadopago_access_token,
            options: { timeout: 10000 }
        })

        if (action === 'create-preference') {
            const preference = new Preference(client);
            const result = await preference.create({
                body: {
                    items: items.map((item: any) => ({
                        id: item.id || item.productId,
                        title: item.title || item.name || 'Produto',
                        description: item.description || item.title || item.name || 'Produto',
                        quantity: Number(item.quantity),
                        unit_price: Number(item.price || item.unit_price),
                        currency_id: 'BRL'
                    })),
                    payer: {
                        email: payer?.email || body.payerEmail || 'cliente@sb2b.com.br'
                    },
                    external_reference: String(orderId),
                    notification_url: webhookNotificationUrl,
                    back_urls: {
                        success: `${body.siteUrl}/?payment=success`,
                        failure: `${body.siteUrl}/?payment=failure`,
                        pending: `${body.siteUrl}/?payment=pending`
                    },
                    auto_return: 'approved'
                }
            });

            return new Response(JSON.stringify(result), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200,
            });
        }

        // ── ASYNC QUEUE-FIRST MODE (high-concurrency safe) ───────────────────
        if (body.async === true) {
            if (!orderId) {
                throw new Error('orderId é obrigatório para enfileirar pagamento assíncrono.');
            }
            const isSplit = action === 'process-split-payment';
            let queueAmount = amount;
            let queueMethod = paymentMethodId === 'pix' ? 'PIX' : 'CARD';
            let queuePriority = paymentMethodId === 'pix' ? 1 : 5;

            if (isSplit) {
                const splitMode = body.splitMode;
                const amt1 = Number(body.payment1?.amount);
                const amt2 = Number(body.payment2?.amount);
                if ((splitMode !== 'CARD_PIX' && splitMode !== 'CARD_CARD') || isNaN(amt1) || isNaN(amt2) || amt1 < 5 || amt2 < 5) {
                    throw new Error('O valor mínimo para cada forma de pagamento no pagamento dividido é R$ 5,00.');
                }
                queueAmount = Number((amt1 + amt2).toFixed(2));
                queueMethod = splitMode;
                queuePriority = splitMode === 'CARD_PIX' ? 2 : 5;
            } else if (!queueAmount || queueAmount <= 0) {
                throw new Error('O valor do pagamento deve ser maior que zero.');
            }

            // Idempotency guard: if order already has an active job in queue, return it immediately
            const { data: existingJob } = await supabaseService
                .from('payment_queue')
                .select('id, status')
                .eq('order_id', String(orderId))
                .in('status', ['PENDING', 'PROCESSING'])
                .maybeSingle();

            if (existingJob) {
                return new Response(JSON.stringify({
                    queued: true,
                    alreadyQueued: true,
                    jobId: existingJob.id,
                    status: existingJob.status,
                    orderId: String(orderId)
                }), {
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                    status: 202,
                });
            }

            const jobPayload = {
                ...body,
                deviceId: deviceId || body.deviceId || '',
                tenantId: effectiveTenantId
            };

            const { data: insertedJob, error: queueErr } = await supabaseService
                .from('payment_queue')
                .insert({
                    order_id: String(orderId),
                    tenant_id: effectiveTenantId,
                    job_type: isSplit ? 'SPLIT' : 'SINGLE',
                    payment_method: queueMethod,
                    amount: queueAmount,
                    priority: queuePriority,
                    status: 'PENDING',
                    retry_count: 0,
                    max_retries: 3,
                    next_retry_at: new Date().toISOString(),
                    payload: jobPayload
                })
                .select('id, status')
                .single();

            if (queueErr || !insertedJob) {
                console.error('[ENQUEUE ERROR]', queueErr);
                throw new Error(`Falha ao enfileirar pagamento: ${queueErr?.message || 'Erro interno'}`);
            }

            // Mark order as queued/in_process immediately (reopen if previously cancelled)
            const { data: existingOrder } = await supabaseService
                .from('orders')
                .select('status')
                .eq('id', String(orderId))
                .maybeSingle();

            if (existingOrder) {
                const preUpdate: Record<string, any> = {
                    payment_status: 'in_process',
                    updated_at: new Date().toISOString()
                };
                if (existingOrder.status === 'CANCELLED') {
                    preUpdate.status = 'PENDING';
                }
                await supabaseService.from('orders').update(preUpdate).eq('id', String(orderId));
            }

            // Non-blocking nudge to payment-worker so latency stays low (~1-2s) while pg_cron acts as safety net
            const workerTrigger = fetch(`${supabaseUrl}/functions/v1/payment-worker`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${supabaseServiceKey}`
                },
                body: JSON.stringify({ mode: 'SINGLE', jobId: insertedJob.id })
            }).catch((err) => console.warn('[ENQUEUE] Worker trigger warning:', err?.message));

            if (typeof (globalThis as any).EdgeRuntime?.waitUntil === 'function') {
                (globalThis as any).EdgeRuntime.waitUntil(workerTrigger);
            } else {
                await Promise.race([workerTrigger, new Promise((r) => setTimeout(r, 150))]);
            }

            return new Response(JSON.stringify({
                queued: true,
                jobId: insertedJob.id,
                status: insertedJob.status,
                orderId: String(orderId)
            }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 202,
            });
        }
        // ── END ASYNC QUEUE-FIRST MODE ───────────────────────────────────────

        // Direct Payment (Credit Card or PIX)
        const payment = new Payment(client);

        // ── ANTI-DUPLICATION LOCK ────────────────────────────────────────────
        // Check if this order already has an active in-process payment to prevent
        // race conditions when users click the button multiple times or reload the page.
        let lockAcquired = false;

        if (orderId) {
            const { data: existingOrder } = await supabaseService
                .from('orders')
                .select('status, payment_status, updated_at')
                .eq('id', orderId)
                .maybeSingle();

            if (existingOrder) {
                const isInProcess = existingOrder.payment_status === 'in_process';
                const updatedAt = existingOrder.updated_at ? new Date(existingOrder.updated_at).getTime() : 0;
                const twoMinutesAgo = Date.now() - 2 * 60 * 1000;

                if (isInProcess && updatedAt > twoMinutesAgo) {
                    console.warn(`[MP] Blocked duplicate request for order ${orderId} — already in_process`);
                    return new Response(JSON.stringify({
                        error: 'Seu pagamento já está sendo processado. Aguarde a confirmação antes de tentar novamente.'
                    }), {
                        status: 409,
                        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                    });
                }

                // Mark order as in_process BEFORE calling MP to prevent race conditions.
                // Also if the order was previously CANCELLED (e.g. expired PIX in Pre-Cadastro),
                // reopen it as PENDING and sync the chosen payment method & total so webhook/triggers work cleanly.
                const preUpdate: Record<string, any> = {
                    payment_status: 'in_process',
                    updated_at: new Date().toISOString()
                };
                if (existingOrder.status === 'CANCELLED') {
                    preUpdate.status = 'PENDING';
                }
                if (paymentMethodId) {
                    preUpdate.payment_method = paymentMethodId === 'pix' ? 'PIX' : (String(orderId).startsWith('ord_kit_') ? 'CARD' : undefined);
                    if (!preUpdate.payment_method) delete preUpdate.payment_method;
                }
                if (amount > 0 && String(orderId).startsWith('ord_kit_')) {
                    preUpdate.total = Number(amount.toFixed(2));
                }

                await supabaseService
                    .from('orders')
                    .update(preUpdate)
                    .eq('id', orderId);
                lockAcquired = true;
            }
        }
        // ── END ANTI-DUPLICATION LOCK ────────────────────────────────────────

        const resolveCardBrandIfDefault = async (cardToken: string | undefined, pmId: string) => {
            let resolved = pmId;
            if (cardToken && resolved === 'visa') {
                try {
                    const tokenRes = await fetch(`https://api.mercadopago.com/v1/card_tokens/${encodeURIComponent(String(cardToken))}`, {
                        headers: { 'Authorization': `Bearer ${config.mercadopago_access_token}` }
                    });
                    if (tokenRes.ok) {
                        const tokenData = await tokenRes.json();
                        const bin = String(tokenData?.first_six_digits || '');
                        if (bin.length >= 6 && !bin.startsWith('4')) {
                            let detected = '';
                            try {
                                const pmRes = await fetch(`https://api.mercadopago.com/v1/payment_methods/search?bins=${bin}`, {
                                    headers: { 'Authorization': `Bearer ${config.mercadopago_access_token}` }
                                });
                                if (pmRes.ok) {
                                    const pmData = await pmRes.json();
                                    detected = pmData?.results?.[0]?.id || '';
                                }
                            } catch (_e) { }
                            if (!detected) {
                                if (bin.startsWith('5') || bin.startsWith('2')) detected = 'master';
                                else if (bin.startsWith('37') || bin.startsWith('34')) detected = 'amex';
                                else if (bin.startsWith('606282') || bin.startsWith('3841')) detected = 'hipercard';
                                else if (bin.startsWith('6') || bin.startsWith('50')) detected = 'elo';
                                else if (bin.startsWith('38') || bin.startsWith('36')) detected = 'diners';
                            }
                            if (detected) {
                                console.log(`[MP] Auto-corrected payment_method_id from 'visa' to '${detected}' for BIN ${bin}`);
                                resolved = detected;
                            }
                        }
                    }
                } catch (binErr) {
                    console.warn('[MP] Optional BIN check skipped:', binErr);
                }
            }
            return resolved;
        };

        const buildPaymentPayload = (opts: {
            txAmount: number;
            cardToken?: string;
            pmId: string;
            inst: number;
            desc: string;
            splitIndex?: number;
            splitMode?: string;
            attemptSuffix?: string;
        }) => {
            const pBody: any = {
                body: {
                    transaction_amount: Number(opts.txAmount.toFixed(2)),
                    token: opts.cardToken || undefined,
                    description: opts.desc,
                    installments: opts.pmId === 'pix' ? 1 : (opts.inst || 1),
                    payment_method_id: opts.pmId,
                    payer: {
                        email: (payer?.email || body.payerEmail || '').trim().toLowerCase(),
                        first_name: (payer?.first_name || 'Comprador').trim().substring(0, 30),
                        last_name: (payer?.last_name || 'Cliente').trim().substring(0, 30),
                        identification: {
                            type: body.identificationType || payer?.identification?.type || 'CPF',
                            number: (body.identificationNumber || payer?.identification?.number || '').replace(/\D/g, '')
                        }
                    },
                    external_reference: String(orderId),
                    notification_url: webhookNotificationUrl,
                    metadata: {
                        order_id: orderId,
                        tenant_id: effectiveTenantId,
                        device_id: deviceId,
                        ...(opts.splitIndex ? { split_index: opts.splitIndex, split_mode: opts.splitMode } : {})
                    }
                }
            };

            const suffix = opts.attemptSuffix ? `_${String(opts.attemptSuffix).slice(-16)}` : '';
            const splitPart = opts.splitIndex ? `_sp${opts.splitIndex}` : '';
            const idempBase = opts.cardToken
                ? `${orderId}${splitPart}_${opts.cardToken.substring(0, 12)}`
                : `${orderId}${splitPart}_pix${suffix}`;
            pBody.requestOptions = {
                idempotencyKey: `idemp_${idempBase}`,
                ...(deviceId ? { extraHeaders: { 'X-Meli-Session-Id': deviceId } } : {})
            };

            if (items && items.length > 0) {
                pBody.body.additional_info = {
                    items: items.map((item: any) => ({
                        id: String(item.id || item.productId),
                        title: String(item.title || item.name || 'Produto').substring(0, 256),
                        quantity: Number(item.quantity),
                        unit_price: Number(Number(item.price || item.unit_price).toFixed(2)),
                        category_id: 'others'
                    })),
                    payer: {
                        first_name: pBody.body.payer.first_name,
                        last_name: pBody.body.payer.last_name,
                        registration_date: new Date().toISOString(),
                        phone: payer?.phone ? {
                            area_code: payer.phone.area_code || '',
                            number: payer.phone.number || ''
                        } : undefined,
                        address: payer?.address ? {
                            zip_code: payer.address.zip_code || '',
                            street_name: payer.address.street_name || '',
                            street_number: payer.address.street_number || ''
                        } : undefined
                    }
                };
            }

            if (opts.pmId === 'pix') {
                const expirationDate = new Date();
                expirationDate.setMinutes(expirationDate.getMinutes() + 60);
                pBody.body.date_of_expiration = expirationDate.toISOString();
            }

            return pBody;
        };

        if (action === 'process-split-payment') {
            const splitMode = body.splitMode; // 'CARD_PIX' | 'CARD_CARD'
            const p1 = body.payment1;
            const p2 = body.payment2;

            if (!p1 || !p2 || (splitMode !== 'CARD_PIX' && splitMode !== 'CARD_CARD')) {
                throw new Error('Dados do pagamento dividido inválidos.');
            }

            const amt1 = Number(p1.amount);
            const amt2 = Number(p2.amount);
            const MIN_SPLIT_AMOUNT = 5.0;
            if (isNaN(amt1) || isNaN(amt2) || amt1 < MIN_SPLIT_AMOUNT || amt2 < MIN_SPLIT_AMOUNT) {
                throw new Error('O valor mínimo para cada forma de pagamento no pagamento dividido é R$ 5,00.');
            }

            const { data: orderRow } = await supabaseService
                .from('orders')
                .select('payment_data')
                .eq('id', orderId)
                .maybeSingle();

            const existingPaymentData = orderRow?.payment_data || {};

            // 1. Process Payment 1 (Card 1)
            const pm1 = await resolveCardBrandIfDefault(p1.token, p1.payment_method_id);
            const body1 = buildPaymentPayload({
                txAmount: amt1,
                cardToken: p1.token,
                pmId: pm1,
                inst: Number(p1.installments) || 1,
                desc: `${description} (Parte 1/2)`,
                splitIndex: 1,
                splitMode,
                attemptSuffix: body.attemptId
            });
            const res1 = await payment.create(body1);
            console.log(`[MP SPLIT] Payment 1 (${orderId}): ${res1.status} (${res1.status_detail})`);

            if (res1.status === 'rejected' || res1.status === 'cancelled') {
                await supabaseService
                    .from('orders')
                    .update({
                        payment_status: 'rejected',
                        payment_status_detail: res1.status_detail || null,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', orderId);

                return new Response(JSON.stringify({
                    splitMode,
                    payment1: res1,
                    payment2: null,
                    error: `Pagamento 1 recusado (${res1.status_detail || res1.status}).`
                }), {
                    status: 400,
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                });
            }

            // 2. Process Payment 2 (PIX or Card 2)
            let res2: any = null;
            try {
                const pm2 = p2.type === 'PIX' ? 'pix' : await resolveCardBrandIfDefault(p2.token, p2.payment_method_id);
                const body2 = buildPaymentPayload({
                    txAmount: amt2,
                    cardToken: p2.type === 'PIX' ? undefined : p2.token,
                    pmId: pm2,
                    inst: p2.type === 'PIX' ? 1 : (Number(p2.installments) || 1),
                    desc: `${description} (Parte 2/2)`,
                    splitIndex: 2,
                    splitMode,
                    attemptSuffix: body.attemptId
                });
                res2 = await payment.create(body2);
                console.log(`[MP SPLIT] Payment 2 (${orderId}): ${res2.status} (${res2.status_detail})`);
            } catch (p2Err: any) {
                console.error(`[MP SPLIT] Error on Payment 2 (${orderId}):`, p2Err);
                if (res1.id && res1.status === 'approved') {
                    try {
                        await fetch(`https://api.mercadopago.com/v1/payments/${res1.id}/refunds`, {
                            method: 'POST',
                            headers: {
                                'Authorization': `Bearer ${config.mercadopago_access_token}`,
                                'Content-Type': 'application/json'
                            }
                        });
                        console.log(`[MP SPLIT] Auto-refunded Payment 1 (${res1.id}) after Payment 2 error`);
                    } catch (refErr) {
                        console.error(`[MP SPLIT] Failed auto-refund for ${res1.id}:`, refErr);
                    }
                }
                throw new Error(`Falha no segundo pagamento: ${p2Err?.message || 'Erro desconhecido'}. O primeiro pagamento foi estornado.`);
            }

            // If Card 2 was rejected in CARD_CARD, auto-refund Card 1
            if (splitMode === 'CARD_CARD' && (res2.status === 'rejected' || res2.status === 'cancelled')) {
                if (res1.id && res1.status === 'approved') {
                    try {
                        await fetch(`https://api.mercadopago.com/v1/payments/${res1.id}/refunds`, {
                            method: 'POST',
                            headers: {
                                'Authorization': `Bearer ${config.mercadopago_access_token}`,
                                'Content-Type': 'application/json'
                            }
                        });
                        console.log(`[MP SPLIT] Auto-refunded Payment 1 (${res1.id}) because Card 2 was rejected (${res2.status_detail})`);
                    } catch (refErr) {
                        console.error(`[MP SPLIT] Failed auto-refund for ${res1.id}:`, refErr);
                    }
                }
                await supabaseService
                    .from('orders')
                    .update({
                        payment_status: 'rejected',
                        payment_status_detail: res2.status_detail || null,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', orderId);

                return new Response(JSON.stringify({
                    splitMode,
                    payment1: res1,
                    payment2: res2,
                    error: `Cartão 2 recusado (${res2.status_detail || res2.status}). O valor do Cartão 1 foi estornado automaticamente.`
                }), {
                    status: 400,
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                });
            }

            const splitPayments = [
                {
                    index: 1,
                    method: 'CARD',
                    amount: Number(amt1.toFixed(2)),
                    installments: Number(p1.installments) || 1,
                    payment_id: String(res1.id || ''),
                    status: res1.status || 'pending',
                    status_detail: res1.status_detail || null
                },
                {
                    index: 2,
                    method: splitMode === 'CARD_PIX' ? 'PIX' : 'CARD',
                    amount: Number(amt2.toFixed(2)),
                    installments: splitMode === 'CARD_PIX' ? 1 : (Number(p2.installments) || 1),
                    payment_id: String(res2.id || ''),
                    status: res2.status || 'pending',
                    status_detail: res2.status_detail || null
                }
            ];

            const bothApproved = res1.status === 'approved' && res2.status === 'approved';
            await supabaseService
                .from('orders')
                .update({
                    payment_method: splitMode,
                    payment_id: String((splitMode === 'CARD_PIX' ? res2.id : res1.id) || ''),
                    payment_status: bothApproved ? 'approved' : 'pending',
                    payment_status_detail: bothApproved ? res2.status_detail : (res2.status_detail || res1.status_detail || null),
                    status: bothApproved ? 'APPROVED' : 'PENDING',
                    payment_data: {
                        ...existingPaymentData,
                        splitMode,
                        splitPayments
                    },
                    updated_at: new Date().toISOString()
                })
                .eq('id', orderId);

            return new Response(JSON.stringify({
                splitMode,
                payment1: res1,
                payment2: res2,
                bothApproved
            }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200,
            });
        }

        // Auto-resolve card brand from token if frontend sent default 'visa' for a non-Visa card (e.g. Pre-Cadastro)
        const resolvedPaymentMethodId = await resolveCardBrandIfDefault(token, paymentMethodId);
        const paymentBody = buildPaymentPayload({
            txAmount: amount,
            cardToken: token,
            pmId: resolvedPaymentMethodId,
            inst: installments,
            desc: description,
            attemptSuffix: body.attemptId
        });

        // V6 Diagnostics: Full payload logging
        const maskedBody = { ...paymentBody.body, token: paymentBody.body.token ? `TOKEN_MASKED_${paymentBody.body.token.substring(0, 5)}...` : undefined };
        console.log(`[MP] FULL PAYLOAD (Order: ${orderId}):`, JSON.stringify(maskedBody));

        const result = await payment.create(paymentBody);
        console.log(`[MP] Result for ${orderId}: ${result.status} (${result.status_detail})`);

        // Update order payment status immediately so it never stays stuck in 'in_process'
        if (orderId) {
            try {
                const postUpdate: Record<string, any> = {
                    payment_id: result.id ? String(result.id) : undefined,
                    payment_status: result.status || 'pending',
                    payment_status_detail: result.status_detail || null,
                    updated_at: new Date().toISOString()
                };
                if (!postUpdate.payment_id) delete postUpdate.payment_id;
                if (result.status === 'approved') {
                    postUpdate.status = 'APPROVED';
                }
                await supabaseService
                    .from('orders')
                    .update(postUpdate)
                    .eq('id', orderId);
            } catch (updErr) {
                console.warn(`[MP] Post-payment order update warning for ${orderId}:`, updErr);
            }
        }

        return new Response(JSON.stringify(result), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200,
        });

    } catch (error: any) {
        console.error('[MP] Error:', error.message);

        // Release anti-duplication lock if payment.create failed so the user can retry immediately
        try {
            const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
            const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
            if (supabaseUrl && supabaseServiceKey) {
                const supabaseService = createClient(supabaseUrl, supabaseServiceKey);
                // Reset any order stuck in in_process from this failed call back to pending
                await supabaseService
                    .from('orders')
                    .update({ payment_status: 'pending', updated_at: new Date().toISOString() })
                    .eq('payment_status', 'in_process')
                    .is('payment_id', null);
            }
        } catch (_unlockErr) { }

        const status = error.api_response?.status || 400;
        const errorResponse = error.api_response?.body || { error: error.message };

        return new Response(JSON.stringify(errorResponse), {
            status: status,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
});
