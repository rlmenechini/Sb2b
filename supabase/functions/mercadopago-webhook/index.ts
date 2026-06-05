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

    try {
        const supabaseClient = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        )

        const rawBody = await req.text();
        console.log('[LOG] Webhook Raw Body:', rawBody);

        if (!rawBody) {
            return new Response(JSON.stringify({ received: true, info: 'Empty body' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        const body = JSON.parse(rawBody);
        console.log('[LOG] Webhook Parsed JSON:', JSON.stringify(body))

        const { action, type, data } = body
        // Topic can be in multiple places depending on notification type (Webhook vs IPN)
        const topic = body.topic || type || (action?.split('.')[0])
        const resourceId = data?.id || body.id || (body.resource?.split('/').pop())

        if (!resourceId || !topic) {
            console.warn('[WARN] Missing resource identifier or topic');
            return new Response(JSON.stringify({ received: true, info: 'Missing data' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            })
        }

        // 1. Get payment configuration for Access Token and Webhook Secret
        const { data: config, error: configError } = await supabaseClient
            .from('payment_config')
            .select('mercadopago_access_token, mercadopago_webhook_secret')
            .single()

        if (configError || !config?.mercadopago_access_token) {
            console.error('[ERROR] Payment configuration missing');
            return new Response(JSON.stringify({ error: 'Config missing' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        // 2. Verify Signature (if secret is configured)
        if (config.mercadopago_webhook_secret) {
            const isValid = await verifySignature(req, body, config.mercadopago_webhook_secret);
            if (!isValid) {
                console.error('[ERROR] Invalid Webhook Signature');
                return new Response(JSON.stringify({ error: 'Invalid signature' }), {
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                    status: 200
                });
            }
            console.log('[LOG] Signature verified successfully');
        }

        // 3. Process Topic
        if (topic === 'payment' || topic === 'payment.created' || topic === 'payment.updated') {
            console.log(`[LOG] Processing payment update for ID: ${resourceId}`)

            const mpResponse = await fetch(`https://api.mercadopago.com/v1/payments/${resourceId}`, {
                headers: { 'Authorization': `Bearer ${config.mercadopago_access_token}` }
            })

            if (!mpResponse.ok) throw new Error(`MP Payment Fetch Error: ${mpResponse.statusText}`)

            const paymentData = await mpResponse.json()
            const { status, status_detail, external_reference: orderId } = paymentData

            if (orderId) {
                console.log(`[LOG] Attempting to update database for order ID: ${orderId} with status: ${status}`);
                const { data: updateData, error: updateError } = await supabaseClient
                    .from('orders')
                    .update({
                        payment_id: resourceId.toString(),
                        payment_status: status,
                        payment_status_detail: status_detail,
                        status: status === 'approved' ? 'APPROVED' : (status === 'cancelled' || status === 'rejected' ? 'CANCELLED' : 'PENDING')
                    })
                    .eq('id', orderId)
                    .select();

                if (updateError) {
                    console.error(`[ERROR] Supabase update failed for order ${orderId}:`, updateError);
                    throw new Error(`Database update failed: ${updateError.message}`);
                }

                if (!updateData || updateData.length === 0) {
                    console.error(`[ERROR] No order found in database with ID: ${orderId}. Update skipped.`);
                    throw new Error(`Order not found for ID: ${orderId}`);
                }

                console.log(`[LOG] Order ${orderId} successfully updated to ${status} in database.`);

                // 2.0. Se aprovado, enfileirar no Bling (pedidos que NÃO são kit)
                if (status === 'approved' && !orderId.startsWith('ord_kit_req_')) {
                    const { error: blingQueueErr } = await supabaseClient
                        .from('bling_order_queue')
                        .insert({
                            order_id: orderId,
                            status: 'pending',
                            attempts: 0,
                        })
                        .select()
                        .maybeSingle();

                    if (blingQueueErr && !blingQueueErr.message?.includes('duplicate')) {
                        console.error(`[ERROR] Failed to enqueue order ${orderId} to Bling:`, blingQueueErr.message);
                    } else {
                        console.log(`[LOG] Order ${orderId} enqueued to Bling queue.`);
                    }
                }

                // 2.1. Notificar se o pagamento foi aprovado ou recusado
                if (status === 'approved' || status === 'rejected' || status === 'cancelled') {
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

                                    const recipients = ['contato@onbio.eco.br'];
                                    if (customerEmail) recipients.push(customerEmail);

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

                                    // Use direct fetch to avoid potential 401 issues with invoke in some environments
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
                const orderId = orderData.external_reference

                if (orderId && orderData.payments && orderData.payments.length > 0) {
                    const lastPayment = orderData.payments[orderData.payments.length - 1];
                    console.log(`[LOG] Attempting to update database for merchant_order ID: ${orderId} with payment status: ${lastPayment.status}`);

                    const { data: updateData, error: updateError } = await supabaseClient
                        .from('orders')
                        .update({
                            payment_id: lastPayment.id?.toString(),
                            payment_status: lastPayment.status,
                            payment_status_detail: lastPayment.status_detail,
                            status: orderData.status === 'opened' ? 'PENDING' : (orderData.status === 'closed' ? 'APPROVED' : 'PENDING')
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

                    console.log(`[LOG] Order ${orderId} (merchant_order) successfully updated`);
                }
            }
        }

        return new Response(JSON.stringify({ received: true }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200,
        })

    } catch (error) {
        console.error('[ERROR] Webhook processing failed:', error.message)
        return new Response(JSON.stringify({ error: error.message }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200,
        })
    }
})
