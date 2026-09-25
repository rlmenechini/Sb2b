import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { MercadoPagoConfig, Payment, Preference } from 'npm:mercadopago'

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-meli-session-id',
}

serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
        const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
        const supabaseClient = createClient(supabaseUrl, supabaseAnonKey)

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
        const description = body.description || `Pagamento Onbio #${orderId}`;
        const payer = body.payer;
        const items = body.items || body.order?.items || [];

        // Fetch Mercadopago config from database
        const { data: config, error: configError } = await supabaseClient
            .from('payment_config')
            .select('*')
            .single()

        if (configError || !config) {
            throw new Error('Mercado Pago configuration not found in database');
        }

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
                        title: item.title || item.name || 'Produto Onbio',
                        description: item.description || item.title || item.name || 'Produto Onbio',
                        quantity: Number(item.quantity),
                        unit_price: Number(item.price || item.unit_price),
                        currency_id: 'BRL'
                    })),
                    payer: {
                        email: payer?.email || body.payerEmail || 'cliente@onbio.eco.br'
                    },
                    external_reference: String(orderId),
                    notification_url: `${supabaseUrl}/functions/v1/mercadopago-webhook`,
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

        // Direct Payment (Credit Card or PIX)
        const payment = new Payment(client);

        // ── ANTI-DUPLICATION LOCK ────────────────────────────────────────────
        // Check if this order already has an active in-process payment to prevent
        // race conditions when users click the button multiple times or reload the page.
        if (orderId) {
            const supabaseService = createClient(
                Deno.env.get('SUPABASE_URL') ?? '',
                Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
            );
            const { data: existingOrder } = await supabaseService
                .from('orders')
                .select('payment_status, updated_at')
                .eq('id', orderId)
                .single();

            if (existingOrder) {
                const isInProcess = existingOrder.payment_status === 'in_process';
                const updatedAt = existingOrder.updated_at ? new Date(existingOrder.updated_at).getTime() : 0;
                const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;

                if (isInProcess && updatedAt > fiveMinutesAgo) {
                    console.warn(`[MP] Blocked duplicate request for order ${orderId} — already in_process`);
                    return new Response(JSON.stringify({
                        error: 'Seu pagamento já está sendo processado. Aguarde a confirmação antes de tentar novamente.'
                    }), {
                        status: 409,
                        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                    });
                }

                // Mark order as in_process BEFORE calling MP to prevent race conditions
                await supabaseService
                    .from('orders')
                    .update({ payment_status: 'in_process', updated_at: new Date().toISOString() })
                    .eq('id', orderId);
            }
        }
        // ── END ANTI-DUPLICATION LOCK ────────────────────────────────────────

        const paymentBody: any = {
            body: {
                transaction_amount: Number(amount.toFixed(2)),
                token: token || undefined,
                description: description,
                installments: installments,
                payment_method_id: paymentMethodId,
                payer: {
                    email: (payer?.email || body.payerEmail || '').trim().toLowerCase(),
                    first_name: (payer?.first_name || 'Comprador').trim().substring(0, 30),
                    last_name: (payer?.last_name || 'Onbio').trim().substring(0, 30),
                    identification: {
                        type: body.identificationType || payer?.identification?.type || 'CPF',
                        number: (body.identificationNumber || payer?.identification?.number || '').replace(/\D/g, '')
                    }
                },
                external_reference: String(orderId),
                notification_url: `${supabaseUrl}/functions/v1/mercadopago-webhook`,
                metadata: {
                    order_id: orderId,
                    device_id: deviceId
                }
            }
        };

        // Idempotency key: orderId + card token ensures exact retries are deduplicated by MP
        const idempotencyBase = token ? `${orderId}_${token.substring(0, 12)}` : `${orderId}_pix`;
        paymentBody.requestOptions = {
            idempotencyKey: `idemp_${idempotencyBase}`,
            ...(deviceId ? { extraHeaders: { 'X-Meli-Session-Id': deviceId } } : {})
        };

        // Additional Info for Items
        if (items && items.length > 0) {
            paymentBody.body.additional_info = {
                items: items.map((item: any) => ({
                    id: String(item.id || item.productId),
                    title: String(item.title || item.name || 'Produto Onbio').substring(0, 256),
                    quantity: Number(item.quantity),
                    unit_price: Number(Number(item.price || item.unit_price).toFixed(2)),
                    category_id: 'others'
                })),
                payer: {
                    first_name: paymentBody.body.payer.first_name,
                    last_name: paymentBody.body.payer.last_name,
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

        // PIX specific
        if (paymentMethodId === 'pix') {
            const expirationDate = new Date();
            expirationDate.setMinutes(expirationDate.getMinutes() + 60);
            paymentBody.body.date_of_expiration = expirationDate.toISOString();
        }

        // V6 Diagnostics: Full payload logging
        const maskedBody = { ...paymentBody.body, token: paymentBody.body.token ? `TOKEN_MASKED_${paymentBody.body.token.substring(0, 5)}...` : undefined };
        console.log(`[MP] FULL PAYLOAD (Order: ${orderId}):`, JSON.stringify(maskedBody));

        const result = await payment.create(paymentBody);
        console.log(`[MP] Result for ${orderId}: ${result.status} (${result.status_detail})`);

        return new Response(JSON.stringify(result), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200,
        });

    } catch (error: any) {
        console.error('[MP] Error:', error.message);
        const status = error.api_response?.status || 400;
        const errorResponse = error.api_response?.body || { error: error.message };

        return new Response(JSON.stringify(errorResponse), {
            status: status,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
});
