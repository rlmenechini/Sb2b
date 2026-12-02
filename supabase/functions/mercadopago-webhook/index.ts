import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-signature, x-request-id',
}

async function verifySignature(req: Request, payload: any, secret: string) {
    const xSignature = req.headers.get('x-signature');
    const xRequestId = req.headers.get('x-request-id');

    if (!xSignature || !xRequestId || !secret) {
        console.warn('[WARN] Verification headers or secret missing');
        return false;
    }

    // Parse x-signature: ts=...,v1=...
    const parts = xSignature.split(',');
    const tsPart = parts.find(p => p.startsWith('ts='));
    const v1Part = parts.find(p => p.startsWith('v1='));

    if (!tsPart || !v1Part) {
        console.warn('[WARN] Invalid x-signature format');
        return false;
    }

    const ts = tsPart.split('=')[1];
    const v1 = v1Part.split('=')[1];

    // For webhooks, Mercado Pago uses data.id if present, otherwise id
    const dataId = payload.data?.id || payload.id;

    if (!dataId) {
        console.warn('[WARN] data.id missing for verification');
        return false;
    }

    // Manifest: id:[data.id];request-id:[x-request-id];ts:[ts];
    const manifest = `id:${dataId};request-id:${xRequestId};ts:${ts};`;

    const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );

    const signatureBuffer = await crypto.subtle.sign(
        'HMAC',
        key,
        new TextEncoder().encode(manifest)
    );

    const signatureArray = Array.from(new Uint8Array(signatureBuffer));
    const calculatedV1 = signatureArray.map(b => b.toString(16).padStart(2, '0')).join('');

    return calculatedV1 === v1;
}

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        const supabaseClient = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        )

        // Parse search parameters for IPN query parameter fallbacks & multi-tenant routing
        const url = new URL(req.url);
        const urlTopic = url.searchParams.get('type') || url.searchParams.get('topic');
        const urlResourceId = url.searchParams.get('data.id') || url.searchParams.get('id');
        const urlTenantId = url.searchParams.get('tenant_id');

        let body: any = {};
        const rawBody = await req.text();
        // MED-01 fix: Do not log raw body to avoid exposing sensitive payment data in logs

        if (rawBody) {
            try {
                body = JSON.parse(rawBody);
                console.log('[LOG] Webhook parsed successfully, type:', body.type || body.action || 'unknown');
            } catch (e) {
                console.warn('[WARN] Failed to parse JSON body:', e.message);
            }
        }

        const { action, type, data } = body;
        const topic = body.topic || type || (action?.split('.')[0]) || urlTopic;
        const resourceId = data?.id || body.id || (body.resource?.split('/').pop()) || urlResourceId;

        if (!resourceId || !topic) {
            console.warn('[WARN] Missing resource identifier or topic');
            return new Response(JSON.stringify({ received: true, info: 'Missing data' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        // 1. Get payment configuration for Access Token and Webhook Secret (multi-tenant aware)
        let configQuery = supabaseClient
            .from('payment_config')
            .select('tenant_id, mercadopago_access_token, mercadopago_webhook_secret');
        if (urlTenantId) {
            configQuery = configQuery.eq('tenant_id', urlTenantId);
        }
        const { data: config, error: configError } = await configQuery.limit(1).maybeSingle();

        if (configError || !config?.mercadopago_access_token) {
            console.error('[ERROR] Payment configuration missing', { urlTenantId, configError });
            return new Response(JSON.stringify({ error: 'Config missing' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 500
            });
        }

        // 2. Verify Signature — MANDATORY (HIGH-01 fix)
        // If webhook_secret is configured, signature headers must be present and valid.
        // If webhook_secret is not configured yet, we still require the MP API double-check.
        let signatureValid = false;
        const hasSignatureHeaders = req.headers.has('x-signature') && req.headers.has('x-request-id');

        if (config.mercadopago_webhook_secret && hasSignatureHeaders) {
            const isValid = await verifySignature(req, body, config.mercadopago_webhook_secret);
            if (!isValid) {
                console.warn('[SECURITY] Webhook signature verification FAILED — rejecting request.');
                return new Response(JSON.stringify({ error: 'Invalid signature' }), {
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                    status: 401
                });
            }
            console.log('[LOG] Signature verified successfully');
            signatureValid = true;
        } else if (config.mercadopago_webhook_secret && !hasSignatureHeaders) {
            // Secret is configured but headers are missing — reject (likely a forged request)
            console.warn('[SECURITY] Webhook secret configured but signature headers missing — rejecting.');
            return new Response(JSON.stringify({ error: 'Missing signature headers' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 401
            });
        } else {
            // No secret configured: proceed with MP API double-verification only
            console.warn('[SECURITY] No webhook_secret configured. Using MP API verification only. Configure a secret for stronger security.');
            signatureValid = false;
        }

        // 3. Process Topic
        if (topic === 'payment' || topic === 'payment.created' || topic === 'payment.updated') {
            console.log(`[LOG] Processing payment update for ID: ${resourceId}`)

            const mpResponse = await fetch(`https://api.mercadopago.com/v1/payments/${resourceId}`, {
                headers: { 'Authorization': `Bearer ${config.mercadopago_access_token}` }
            })

            if (!mpResponse.ok) {
                console.error(`[ERROR] MP Payment Fetch Error: ${mpResponse.statusText}`);
                throw new Error(`MP Payment Fetch Error: ${mpResponse.statusText}`)
            }

            const paymentData = await mpResponse.json()
            const { status, status_detail, transaction_amount } = paymentData
            const orderId = paymentData.external_reference || paymentData.metadata?.order_id;

            if (orderId) {
                // Se a assinatura for inválida, fazemos validações extras para garantir a segurança
                if (!signatureValid) {
                    const { data: orderToCheck, error: orderCheckErr } = await supabaseClient
                        .from('orders')
                        .select('id, total, payment_data')
                        .eq('id', orderId)
                        .maybeSingle();

                    if (orderCheckErr || !orderToCheck) {
                        console.error(`[ERROR] Direct validation failed: Order ${orderId} not found in database.`);
                        return new Response(JSON.stringify({ error: 'Order not found' }), {
                            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                            status: 400
                        });
                    }

                    const orderTotal = Number(orderToCheck.total);
                    const mpAmount = Number(transaction_amount);
                    const splitPayments = Array.isArray(orderToCheck.payment_data?.splitPayments)
                        ? orderToCheck.payment_data.splitPayments
                        : [];
                    const matchesSplitAmount = splitPayments.some(
                        (sp: any) => Math.abs(Number(sp.amount || 0) - mpAmount) <= 2.0
                    );
                    if (Math.abs(orderTotal - mpAmount) > 2.0 && !matchesSplitAmount) {
                        console.error(`[ERROR] Direct validation failed: Amount mismatch. Order: R$ ${orderTotal}, MP: R$ ${mpAmount}`);
                        return new Response(JSON.stringify({ error: 'Amount mismatch' }), {
                            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                            status: 400
                        });
                    }

                    console.log(`[LOG] Direct validation succeeded for order ${orderId} (R$ ${mpAmount}).`);
                }

                // ── RACE CONDITION GUARD: Retry-with-backoff ─────────────────────────
                // In production the MP webhook fires almost instantly after payment approval,
                // often BEFORE the frontend finishes the orders.upsert() call.
                // We poll the DB for up to 10 seconds before giving up, so the webhook
                // is processed correctly even under high network latency.
                let currentOrder: any = null;
                const MAX_RETRIES = 5;
                const RETRY_DELAY_MS = 2000; // 2s between retries = up to 10s total

                for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
                    const { data: fetchedOrder, error: fetchOrderError } = await supabaseClient
                        .from('orders')
                        .select('status, commission_calculated, payment_data, tenant_id')
                        .eq('id', orderId)
                        .maybeSingle();

                    if (fetchOrderError) {
                        console.error(`[ERROR] Attempt ${attempt}: Failed to fetch order ${orderId}:`, fetchOrderError);
                        throw new Error(`Failed to fetch current order status: ${fetchOrderError.message}`);
                    }

                    if (fetchedOrder) {
                        currentOrder = fetchedOrder;
                        console.log(`[LOG] Attempt ${attempt}: Order ${orderId} found with status ${fetchedOrder.status}`);
                        break;
                    }

                    if (attempt < MAX_RETRIES) {
                        console.warn(`[WARN] Attempt ${attempt}/${MAX_RETRIES}: Order ${orderId} not yet in DB. Retrying in ${RETRY_DELAY_MS}ms...`);
                        await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
                    }
                }

                if (!currentOrder) {
                    // After all retries the order still doesn't exist — return 200 so MP
                    // stops retrying this webhook event (the frontend will handle it when the
                    // order is eventually persisted, or the order simply failed to save).
                    console.error(`[ERROR] Order ${orderId} not found in DB after ${MAX_RETRIES} attempts. Acknowledging webhook without processing.`);
                    return new Response(JSON.stringify({ received: true, info: 'Order not found after retries' }), {
                        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                        status: 200,
                    });
                }
                // ── END RACE CONDITION GUARD ─────────────────────────────────────────

                const currentStatus = currentOrder.status;
                let nextStatus = currentStatus;
                let nextPaymentStatus = status;
                let updatedPaymentData = currentOrder.payment_data;

                const splitPayments = Array.isArray(currentOrder.payment_data?.splitPayments)
                    ? [...currentOrder.payment_data.splitPayments]
                    : null;

                if (splitPayments && splitPayments.length > 0) {
                    const splitIdxMeta = paymentData.metadata?.split_index ? Number(paymentData.metadata.split_index) : null;
                    const matchedIdx = splitPayments.findIndex((sp: any) =>
                        String(sp.payment_id || '') === String(resourceId) ||
                        (splitIdxMeta !== null && Number(sp.index) === splitIdxMeta)
                    );

                    if (matchedIdx !== -1) {
                        splitPayments[matchedIdx] = {
                            ...splitPayments[matchedIdx],
                            payment_id: String(resourceId),
                            status,
                            status_detail
                        };
                    }

                    updatedPaymentData = {
                        ...(currentOrder.payment_data || {}),
                        splitPayments
                    };

                    const allApproved = splitPayments.every((sp: any) => sp.status === 'approved');
                    const anyRejected = splitPayments.some((sp: any) => sp.status === 'cancelled' || sp.status === 'rejected');

                    if (allApproved) {
                        if (currentStatus === 'PENDING') {
                            nextStatus = 'APPROVED';
                        }
                        nextPaymentStatus = 'approved';
                    } else if (anyRejected && currentStatus === 'PENDING') {
                        // AUTO-REFUND: Se uma das partes falhou/expirou (ex.: PIX do Cartão + Pix expirou),
                        // estornar automaticamente qualquer outra parte já aprovada no Mercado Pago.
                        for (let i = 0; i < splitPayments.length; i++) {
                            const sp = splitPayments[i];
                            if (sp.status === 'approved' && sp.payment_id && !sp.refunded) {
                                try {
                                    const refundRes = await fetch(`https://api.mercadopago.com/v1/payments/${sp.payment_id}/refunds`, {
                                        method: 'POST',
                                        headers: {
                                            'Authorization': `Bearer ${config.mercadopago_access_token}`,
                                            'Content-Type': 'application/json'
                                        }
                                    });
                                    if (refundRes.ok) {
                                        splitPayments[i] = {
                                            ...sp,
                                            status: 'refunded',
                                            refunded: true,
                                            refunded_at: new Date().toISOString()
                                        };
                                        console.log(`[MP SPLIT WEBHOOK] Auto-refunded approved part #${sp.index} (${sp.payment_id}) for order ${orderId}`);
                                    } else {
                                        const errTxt = await refundRes.text();
                                        console.error(`[MP SPLIT WEBHOOK] Auto-refund failed for ${sp.payment_id} (${refundRes.status}): ${errTxt}`);
                                        splitPayments[i] = {
                                            ...sp,
                                            refund_error: `HTTP ${refundRes.status}`
                                        };
                                    }
                                } catch (refErr: any) {
                                    console.error(`[MP SPLIT WEBHOOK] Auto-refund exception for ${sp.payment_id}:`, refErr?.message);
                                }
                            }
                        }
                        updatedPaymentData = {
                            ...(currentOrder.payment_data || {}),
                            splitPayments
                        };
                        nextStatus = 'CANCELLED';
                        nextPaymentStatus = 'rejected';
                    } else {
                        nextPaymentStatus = 'pending';
                    }
                } else {
                    if (status === 'approved') {
                        if (currentStatus === 'PENDING') {
                            nextStatus = 'APPROVED';
                        }
                    } else if (status === 'cancelled' || status === 'rejected') {
                        if (currentStatus === 'PENDING' || currentStatus === 'APPROVED') {
                            nextStatus = 'CANCELLED';
                        }
                    }
                }

                console.log(`[LOG] Attempting to update database for order ID: ${orderId} with status: ${status}. Safe next status: ${nextStatus}`);
                const orderUpdatePayload: Record<string, any> = {
                    payment_id: resourceId.toString(),
                    payment_status: nextPaymentStatus,
                    payment_status_detail: status_detail,
                    status: nextStatus
                };
                if (updatedPaymentData !== undefined) {
                    orderUpdatePayload.payment_data = updatedPaymentData;
                }
                const { data: updateData, error: updateError } = await supabaseClient
                    .from('orders')
                    .update(orderUpdatePayload)
                    .eq('id', orderId)
                    .select();

                if (updateError) {
                    console.error(`[ERROR] Supabase update failed for order ${orderId}:`, updateError);
                    throw new Error(`Database update failed: ${updateError.message}`);
                }

                if (!updateData || updateData.length === 0) {
                    console.warn(`[WARN] Update matched 0 rows for order ${orderId} — may have been processed by another webhook instance.`);
                    // Return 200 so MP does not retry; the order was already handled.
                    return new Response(JSON.stringify({ received: true, info: 'No rows updated — possibly duplicate webhook' }), {
                        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                        status: 200,
                    });
                }

                console.log(`[LOG] Order ${orderId} successfully updated to status ${nextStatus} (MP payment: ${status}) in database.`);

                // 2.0. Se aprovado e o status mudou de PENDING para APPROVED, enfileirar no Bling (pedidos que NÃO são kit)
                if (status === 'approved' && currentStatus === 'PENDING' && nextStatus === 'APPROVED' && !orderId.startsWith('ord_kit_req_')) {
                    const { error: blingQueueErr } = await supabaseClient
                        .from('bling_order_queue')
                        .insert({
                            order_id: orderId,
                            status: 'pending',
                            attempts: 0,
                            ...(currentOrder.tenant_id ? { tenant_id: currentOrder.tenant_id } : {})
                        })
                        .select()
                        .maybeSingle();

                    if (blingQueueErr && !blingQueueErr.message?.includes('duplicate')) {
                        console.error(`[ERROR] Failed to enqueue order ${orderId} to Bling:`, blingQueueErr.message);
                    } else {
                        console.log(`[LOG] Order ${orderId} enqueued to Bling queue.`);
                    }
                }

                // 2.1. Notificar apenas quando o pedido efetivamente for aprovado por completo ou recusado/cancelado
                if ((nextStatus === 'APPROVED' && status === 'approved') || status === 'rejected' || status === 'cancelled') {
                    try {
                        const { data: orderWithItems, error: orderError } = await supabaseClient
                            .from('orders')
                            .select('*, order_items(*)')
                            .eq('id', orderId)
                            .single();

                        if (orderError || !orderWithItems) {
                            console.error(`[ERROR] Notification skipped: Order ${orderId} not found or error:`, orderError);
                        } else {
                            const { data: customer } = await supabaseClient
                                .from('users')
                                .select('*')
                                .eq('id', orderWithItems.customer_id)
                                .single();

                            const customerName = customer?.name || orderWithItems.customer_name || 'Cliente';
                            const customerEmail = customer?.email || orderWithItems.customer_email;

                            if (status === 'approved') {
                                // Fetch only required products for approved order details
                                const productIds = orderWithItems.order_items.map((item: any) => item.product_id);
                                const { data: products } = await supabaseClient
                                    .from('products')
                                    .select('*')
                                    .in('id', productIds);

                                if (products) {
                                    const items = orderWithItems.order_items.map((item: any) => {
                                        const product = products.find((p: any) => p.id === item.product_id);
                                        return {
                                            name: product?.name || 'Produto',
                                            quantity: item.quantity,
                                            price: item.price,
                                            selectedSize: item.selected_size
                                        };
                                    });

                                    const recipients: string[] = [];
                                    if (customerEmail) recipients.push(customerEmail);
                                    if (currentOrder.tenant_id) {
                                        const { data: tenantSettings } = await supabaseClient
                                            .from('app_settings')
                                            .select('contact_email')
                                            .eq('tenant_id', currentOrder.tenant_id)
                                            .limit(1)
                                            .maybeSingle();
                                        if (tenantSettings?.contact_email && !recipients.includes(tenantSettings.contact_email)) {
                                            recipients.push(tenantSettings.contact_email);
                                        }
                                    }

                                    console.log(`[LOG] Sending approved order notifications to: ${recipients.join(', ')}`);

                                    const notificationPayload = {
                                        type: 'order_approved',
                                        data: {
                                            to: recipients,
                                            orderId: orderWithItems.id,
                                            customerName: customerName,
                                            total: orderWithItems.total,
                                            items,
                                            shippingAddress: orderWithItems.shipping_address
                                        }
                                    };

                                    await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-notification`, {
                                        method: 'POST',
                                        headers: {
                                            'Content-Type': 'application/json',
                                            'Authorization': `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`
                                        },
                                        body: JSON.stringify(notificationPayload)
                                    })
                                        .then(async r => {
                                            if (!r.ok) console.error(`[ERROR] Notification failed with status ${r.status}:`, await r.text());
                                            else console.log('[LOG] Notification sent successfully');
                                        })
                                        .catch(e => console.error('[ERROR] Background notification failed:', e));
                                }
                            } else if ((status === 'rejected' || status === 'cancelled') && customerEmail) {
                                // Notification for Rejection
                                console.log(`[LOG] Sending rejection notification for order ${orderId} to: ${customerEmail}`);

                                await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-notification`, {
                                    method: 'POST',
                                    headers: {
                                        'Content-Type': 'application/json',
                                        'Authorization': `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`
                                    },
                                    body: JSON.stringify({
                                        type: 'payment_rejected',
                                        data: {
                                            to: [customerEmail],
                                            orderId: orderWithItems.id,
                                            customerName: customerName,
                                            total: orderWithItems.total
                                        }
                                    })
                                })
                                    .then(r => r.ok || console.error(`[ERROR] Rejection notification failed: ${r.status}`))
                                    .catch(e => console.error('[ERROR] Background rejection notification failed:', e));
                            }
                        }
                    } catch (innerError) {
                        console.error('[ERROR] Metadata preparation failed:', innerError);
                    }
                }
            }
        }
        else if (topic === 'merchant_order') {
            console.log(`[LOG] Processing merchant_order update for ID: ${resourceId}`)

            const mpResponse = await fetch(`https://api.mercadopago.com/merchant_orders/${resourceId}`, {
                headers: { 'Authorization': `Bearer ${config.mercadopago_access_token}` }
            })

            if (mpResponse.ok) {
                const orderData = await mpResponse.json()
                const orderId = orderData.external_reference || orderData.metadata?.order_id;

                if (orderId && orderData.payments && orderData.payments.length > 0) {
                    const lastPayment = orderData.payments[orderData.payments.length - 1];

                    // Fetch current order status to prevent status regression
                    const { data: currentOrder, error: fetchOrderError } = await supabaseClient
                        .from('orders')
                        .select('status')
                        .eq('id', orderId)
                        .maybeSingle();

                    if (fetchOrderError) {
                        console.error(`[ERROR] Failed to fetch current order status for ${orderId}:`, fetchOrderError);
                        throw new Error(`Failed to fetch current order status: ${fetchOrderError.message}`);
                    }

                    const currentStatus = currentOrder?.status || 'PENDING';
                    let nextStatus = currentStatus;

                    const targetStatus = orderData.status === 'opened' ? 'PENDING' : (orderData.status === 'closed' ? 'APPROVED' : 'PENDING');
                    if (targetStatus === 'APPROVED') {
                        if (currentStatus === 'PENDING') {
                            nextStatus = 'APPROVED';
                        }
                    } else if (targetStatus === 'CANCELLED') {
                        if (currentStatus === 'PENDING' || currentStatus === 'APPROVED') {
                            nextStatus = 'CANCELLED';
                        }
                    }

                    console.log(`[LOG] Attempting to update database for merchant_order ID: ${orderId} with payment status: ${lastPayment.status}. Safe next status: ${nextStatus}`);

                    const { data: updateData, error: updateError } = await supabaseClient
                        .from('orders')
                        .update({
                            payment_id: lastPayment.id?.toString(),
                            payment_status: lastPayment.status,
                            payment_status_detail: lastPayment.status_detail,
                            status: nextStatus
                        })
                        .eq('id', orderId)
                        .select();

                    if (updateError) {
                        console.error(`[ERROR] Supabase merchant_order update failed for order ${orderId}:`, updateError);
                        throw new Error(`Database update failed: ${updateError.message}`);
                    }

                    if (!updateData || updateData.length === 0) {
                        console.error(`[ERROR] No order found in database with ID: ${orderId}. Update skipped.`);
                        throw new Error(`Order not found for ID: ${orderId}`);
                    }

                    console.log(`[LOG] Order ${orderId} (merchant_order) successfully updated to status ${nextStatus}`);
                }
            } else {
                console.error(`[ERROR] MP Merchant Order Fetch Error: ${mpResponse.statusText}`);
                throw new Error(`MP Merchant Order Fetch Error: ${mpResponse.statusText}`);
            }
        }

        return new Response(JSON.stringify({ received: true }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200,
        })

    } catch (error: any) {
        console.error('[ERROR] Webhook processing failed:', error.message)
        return new Response(JSON.stringify({ error: error.message }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 500,
        })
    }
})
