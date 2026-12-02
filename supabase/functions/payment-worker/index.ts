import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { MercadoPagoConfig, Payment } from 'npm:mercadopago'

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-tenant-id',
}

// Fast retry backoff in seconds (fits well inside MP's ~5min card token validity)
const RETRY_DELAYS_SECONDS = [5, 15, 30];

async function resolveCardBrandIfDefault(accessToken: string, cardToken: string | undefined, pmId: string): Promise<string> {
    let resolved = pmId;
    if (cardToken && resolved === 'visa') {
        try {
            const tokenRes = await fetch(`https://api.mercadopago.com/v1/card_tokens/${encodeURIComponent(String(cardToken))}`, {
                headers: { 'Authorization': `Bearer ${accessToken}` }
            });
            if (tokenRes.ok) {
                const tokenData = await tokenRes.json();
                const bin = String(tokenData?.first_six_digits || '');
                if (bin.length >= 6 && !bin.startsWith('4')) {
                    let detected = '';
                    try {
                        const pmRes = await fetch(`https://api.mercadopago.com/v1/payment_methods/search?bins=${bin}`, {
                            headers: { 'Authorization': `Bearer ${accessToken}` }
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
                    if (detected) resolved = detected;
                }
            }
        } catch (_binErr) { }
    }
    return resolved;
}

async function refundMpPayment(accessToken: string, mpPaymentId: string | number): Promise<boolean> {
    try {
        const res = await fetch(`https://api.mercadopago.com/v1/payments/${mpPaymentId}/refunds`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            }
        });
        return res.ok;
    } catch (_e) {
        return false;
    }
}

async function processClaimedJob(supabase: any, supabaseUrl: string, job: any) {
    const body = job.payload || {};
    const orderId = String(job.order_id);
    const tenantId = job.tenant_id || body.tenantId || null;

    // 1. Load tenant payment config
    let configQuery = supabase.from('payment_config').select('*');
    if (tenantId) configQuery = configQuery.eq('tenant_id', tenantId);
    const { data: config, error: configError } = await configQuery.limit(1).maybeSingle();

    if (configError || !config?.mercadopago_access_token) {
        throw Object.assign(new Error('Configuração do Mercado Pago não encontrada para esta empresa.'), { isBusinessError: true });
    }

    const effectiveTenantId = tenantId || config.tenant_id || null;
    const webhookNotificationUrl = effectiveTenantId
        ? `${supabaseUrl}/functions/v1/mercadopago-webhook?tenant_id=${encodeURIComponent(effectiveTenantId)}`
        : `${supabaseUrl}/functions/v1/mercadopago-webhook`;

    const mpClient = new MercadoPagoConfig({
        accessToken: config.mercadopago_access_token,
        options: { timeout: 15000 }
    });
    const payment = new Payment(mpClient);

    const payer = body.payer || {};
    const items = body.items || [];
    const deviceId = body.deviceId || '';
    const description = body.description || `Pagamento Pedido #${orderId}`;

    const buildPayload = (opts: {
        txAmount: number;
        cardToken?: string;
        pmId: string;
        inst: number;
        desc: string;
        splitIndex?: number;
        splitMode?: string;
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
                external_reference: orderId,
                notification_url: webhookNotificationUrl,
                metadata: {
                    order_id: orderId,
                    tenant_id: effectiveTenantId,
                    job_id: job.id,
                    device_id: deviceId,
                    ...(opts.splitIndex ? { split_index: opts.splitIndex, split_mode: opts.splitMode } : {})
                }
            }
        };

        // Deterministic idempotency key per job & split part -> retries NEVER duplicate charges!
        const partSuffix = opts.splitIndex ? `_p${opts.splitIndex}` : '';
        pBody.requestOptions = {
            idempotencyKey: `job_${job.id}${partSuffix}`,
            ...(deviceId ? { extraHeaders: { 'X-Meli-Session-Id': deviceId } } : {})
        };

        if (Array.isArray(items) && items.length > 0) {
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
            const exp = new Date();
            exp.setMinutes(exp.getMinutes() + 60);
            pBody.body.date_of_expiration = exp.toISOString();
        }

        return pBody;
    };

    // ── SPLIT JOB (CARD_PIX / CARD_CARD) ─────────────────────────────────────
    if (job.job_type === 'SPLIT' || body.action === 'process-split-payment') {
        const splitMode = body.splitMode;
        const p1 = body.payment1;
        const p2 = body.payment2;
        const amt1 = Number(p1?.amount);
        const amt2 = Number(p2?.amount);

        if ((splitMode !== 'CARD_PIX' && splitMode !== 'CARD_CARD') || isNaN(amt1) || isNaN(amt2) || amt1 < 5 || amt2 < 5) {
            throw Object.assign(new Error('O valor mínimo para cada forma de pagamento no pagamento dividido é R$ 5,00.'), { isBusinessError: true });
        }

        const { data: orderRow } = await supabase
            .from('orders')
            .select('payment_data')
            .eq('id', orderId)
            .maybeSingle();
        const existingPaymentData = orderRow?.payment_data || {};

        // Part 1: Card 1
        const pm1 = await resolveCardBrandIfDefault(config.mercadopago_access_token, p1.token, p1.payment_method_id);
        const res1 = await payment.create(buildPayload({
            txAmount: amt1,
            cardToken: p1.token,
            pmId: pm1,
            inst: Number(p1.installments) || 1,
            desc: `${description} (Parte 1/2)`,
            splitIndex: 1,
            splitMode
        }));

        if (res1.status === 'rejected' || res1.status === 'cancelled') {
            const msg = `Cartão 1 recusado (${res1.status_detail || res1.status}).`;
            await supabase.from('orders').update({
                payment_status: 'rejected',
                payment_status_detail: res1.status_detail || null,
                updated_at: new Date().toISOString()
            }).eq('id', orderId);

            await supabase.from('payment_queue').update({
                status: 'FAILED',
                error_log: msg,
                result: { splitMode, status: res1.status, status_detail: res1.status_detail, error: msg },
                locked_at: null,
                locked_by: null,
                completed_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            }).eq('id', job.id);
            return;
        }

        // Part 2: PIX or Card 2
        let res2: any = null;
        try {
            const pm2 = p2.type === 'PIX' ? 'pix' : await resolveCardBrandIfDefault(config.mercadopago_access_token, p2.token, p2.payment_method_id);
            res2 = await payment.create(buildPayload({
                txAmount: amt2,
                cardToken: p2.type === 'PIX' ? undefined : p2.token,
                pmId: pm2,
                inst: p2.type === 'PIX' ? 1 : (Number(p2.installments) || 1),
                desc: `${description} (Parte 2/2)`,
                splitIndex: 2,
                splitMode
            }));
        } catch (p2Err: any) {
            if (res1.id && res1.status === 'approved') {
                await refundMpPayment(config.mercadopago_access_token, res1.id);
            }
            const msg = `Falha no segundo pagamento: ${p2Err?.message || 'Erro desconhecido'}. O primeiro pagamento foi estornado.`;
            await supabase.from('orders').update({
                payment_status: 'rejected',
                payment_status_detail: 'split_part2_error',
                updated_at: new Date().toISOString()
            }).eq('id', orderId);

            await supabase.from('payment_queue').update({
                status: 'FAILED',
                error_log: msg,
                result: { splitMode, error: msg },
                locked_at: null,
                locked_by: null,
                completed_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            }).eq('id', job.id);
            return;
        }

        if (splitMode === 'CARD_CARD' && (res2.status === 'rejected' || res2.status === 'cancelled')) {
            if (res1.id && res1.status === 'approved') {
                await refundMpPayment(config.mercadopago_access_token, res1.id);
            }
            const msg = `Cartão 2 recusado (${res2.status_detail || res2.status}). O valor do Cartão 1 foi estornado automaticamente.`;
            await supabase.from('orders').update({
                payment_status: 'rejected',
                payment_status_detail: res2.status_detail || null,
                updated_at: new Date().toISOString()
            }).eq('id', orderId);

            await supabase.from('payment_queue').update({
                status: 'FAILED',
                error_log: msg,
                result: { splitMode, status: res2.status, status_detail: res2.status_detail, error: msg },
                locked_at: null,
                locked_by: null,
                completed_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            }).eq('id', job.id);
            return;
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
        const txData = res2?.point_of_interaction?.transaction_data;

        await supabase.from('orders').update({
            payment_method: splitMode,
            payment_id: String((splitMode === 'CARD_PIX' ? res2.id : res1.id) || ''),
            payment_status: bothApproved ? 'approved' : 'pending',
            payment_status_detail: bothApproved ? res2.status_detail : (res2.status_detail || res1.status_detail || null),
            status: bothApproved ? 'APPROVED' : 'PENDING',
            payment_data: {
                ...existingPaymentData,
                splitMode,
                splitPayments,
                ...(txData?.qr_code ? { qr_code: txData.qr_code, qr_code_base64: txData.qr_code_base64 } : {})
            },
            updated_at: new Date().toISOString()
        }).eq('id', orderId);

        await supabase.from('payment_queue').update({
            status: 'COMPLETED',
            result: {
                splitMode,
                bothApproved,
                payment1: { id: res1.id, status: res1.status, status_detail: res1.status_detail },
                payment2: {
                    id: res2.id,
                    status: res2.status,
                    status_detail: res2.status_detail,
                    ...(txData ? { point_of_interaction: { transaction_data: { qr_code: txData.qr_code, qr_code_base64: txData.qr_code_base64 } } } : {})
                }
            },
            locked_at: null,
            locked_by: null,
            completed_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        }).eq('id', job.id);
        return;
    }

    // ── SINGLE PAYMENT JOB (CARD or PIX) ─────────────────────────────────────
    const rawAmount = body.transaction_amount ?? body.amount ?? job.amount;
    const txAmount = Number(rawAmount);
    const pmId = body.payment_method_id || body.paymentMethodId || (job.payment_method === 'PIX' ? 'pix' : 'visa');
    const resolvedPm = pmId === 'pix' ? 'pix' : await resolveCardBrandIfDefault(config.mercadopago_access_token, body.token, pmId);

    const result = await payment.create(buildPayload({
        txAmount,
        cardToken: pmId === 'pix' ? undefined : body.token,
        pmId: resolvedPm,
        inst: Number(body.installments) || 1,
        desc: description
    }));

    const txData = result?.point_of_interaction?.transaction_data;

    const { data: orderRow } = await supabase
        .from('orders')
        .select('payment_data')
        .eq('id', orderId)
        .maybeSingle();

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
    if (txData?.qr_code) {
        postUpdate.payment_data = {
            ...(orderRow?.payment_data || {}),
            qr_code: txData.qr_code,
            qr_code_base64: txData.qr_code_base64
        };
    }

    await supabase.from('orders').update(postUpdate).eq('id', orderId);

    await supabase.from('payment_queue').update({
        status: 'COMPLETED',
        result: {
            id: result.id,
            status: result.status,
            status_detail: result.status_detail,
            ...(txData ? { point_of_interaction: { transaction_data: { qr_code: txData.qr_code, qr_code_base64: txData.qr_code_base64 } } } : {})
        },
        locked_at: null,
        locked_by: null,
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
    }).eq('id', job.id);
}

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    try {
        let reqBody: any = {};
        try { reqBody = await req.json(); } catch (_e) { }

        const mode = reqBody.mode || 'BATCH';
        const batchSize = mode === 'SINGLE' && reqBody.jobId ? 1 : Math.min(Math.max(Number(reqBody.batchSize) || 10, 1), 20);
        const targetJobId = mode === 'SINGLE' && reqBody.jobId ? reqBody.jobId : null;
        const workerId = `worker_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

        // Legacy compatibility: if a DB webhook still sends { record: { id } }
        const effectiveJobId = targetJobId || reqBody.record?.id || null;

        const { data: claimedJobs, error: claimErr } = await supabase.rpc('claim_payment_jobs', {
            p_batch_size: effectiveJobId ? 1 : batchSize,
            p_worker_id: workerId,
            p_job_id: effectiveJobId
        });

        if (claimErr) {
            throw new Error(`Erro ao reservar lote na fila: ${claimErr.message}`);
        }

        const jobs = Array.isArray(claimedJobs) ? claimedJobs : [];
        if (jobs.length === 0) {
            return new Response(JSON.stringify({ processed: 0, message: 'Nenhum job pendente na fila.' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        let completed = 0;
        let retried = 0;
        let failed = 0;

        // Process in controlled concurrent chunks of 5 to avoid MP 429 rate-limits
        const CONCURRENCY = 5;
        for (let i = 0; i < jobs.length; i += CONCURRENCY) {
            const chunk = jobs.slice(i, i + CONCURRENCY);
            await Promise.allSettled(chunk.map(async (job: any) => {
                try {
                    await processClaimedJob(supabase, supabaseUrl, job);
                    completed++;
                } catch (err: any) {
                    const httpStatus = Number(err?.status || err?.api_response?.status || 0);
                    const isBusinessErr = Boolean(err?.isBusinessError) || (httpStatus >= 400 && httpStatus < 500 && httpStatus !== 429);
                    const detailMsg = err?.api_response?.body?.message || err?.api_response?.body?.cause?.[0]?.description || err?.message || 'Erro ao processar pagamento';
                    const retryCount = Number(job.retry_count || 0);
                    const maxRetries = Number(job.max_retries || 3);

                    if (isBusinessErr || retryCount >= maxRetries) {
                        failed++;
                        await supabase.from('payment_queue').update({
                            status: 'FAILED',
                            error_log: detailMsg,
                            result: { error: detailMsg, httpStatus: httpStatus || undefined },
                            locked_at: null,
                            locked_by: null,
                            completed_at: new Date().toISOString(),
                            updated_at: new Date().toISOString()
                        }).eq('id', job.id);

                        await supabase.from('orders').update({
                            payment_status: isBusinessErr ? 'rejected' : 'error',
                            payment_status_detail: String(detailMsg).slice(0, 120),
                            updated_at: new Date().toISOString()
                        }).eq('id', job.order_id);
                    } else {
                        retried++;
                        const delaySec = RETRY_DELAYS_SECONDS[Math.min(retryCount, RETRY_DELAYS_SECONDS.length - 1)];
                        const nextRetry = new Date(Date.now() + delaySec * 1000).toISOString();
                        await supabase.from('payment_queue').update({
                            status: 'PENDING',
                            retry_count: retryCount + 1,
                            next_retry_at: nextRetry,
                            error_log: `[Tentativa ${retryCount + 1}/${maxRetries}] ${detailMsg}`,
                            locked_at: null,
                            locked_by: null,
                            updated_at: new Date().toISOString()
                        }).eq('id', job.id);
                    }
                }
            }));
        }

        return new Response(JSON.stringify({
            workerId,
            claimed: jobs.length,
            completed,
            retried,
            failed
        }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200
        });
    } catch (error: any) {
        console.error('[PAYMENT-WORKER FATAL]', error?.message);
        return new Response(JSON.stringify({ error: error?.message || 'Erro no worker de pagamentos' }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 500
        });
    }
});
