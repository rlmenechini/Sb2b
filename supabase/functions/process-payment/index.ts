import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { MercadoPagoConfig, Payment, Preference } from 'npm:mercadopago'

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    const supabaseClient = createClient(
        Deno.env.get('SUPABASE_URL') ?? '',
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    const authHeader = req.headers.get('Authorization');

    let body: any = null;
    try {
        try {
            body = await req.json()
        } catch (e) {
            throw new Error('Corpo da requisição inválido (JSON malformado)')
        }
        const {
            token: cardToken,
            payment_method_id: paymentMethodId,
            transaction_amount: amount,
            installments,
            description,
            payer,
            orderId,
            deviceId,
            items,
            action = 'process-payment'
        } = body

        // 1. Get payment configuration
        const { data: config, error: configError } = await supabaseClient
            .from('payment_config')
            .select('*')
            .single()

        if (configError || !config?.mercadopago_access_token) {
            throw new Error('Configuração de pagamento não encontrada')
        }

        const accessToken = config.mercadopago_access_token.trim();
        const client = new MercadoPagoConfig({ accessToken, options: { timeout: 5000 } });
        const payment = new Payment(client);
        const preference = new Preference(client);

        const urlObj = new URL(req.url);
        const webhookUrl = `${urlObj.origin.replace('http://', 'https://')}/functions/v1/mercadopago-webhook`;

        if (action === 'create-preference') {
            const result = await preference.create({
                body: {
                    items: items.map((item: any) => ({
                        id: item.id,
                        title: item.title,
                        quantity: Number(item.quantity),
                        unit_price: Number(Number(item.unit_price).toFixed(2)),
                        currency_id: 'BRL'
                    })),
                    payer: {
                        email: body.order?.customerEmail || 'cliente@onbio.eco.br'
                    },
                    external_reference: String(body.order?.id),
                    notification_url: webhookUrl,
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
                status: 200
            })
        }



        // Default: Process Direct Payment
        const numericAmount = parseFloat(String(amount).replace(',', '.'));
        const numericInstallments = parseInt(String(installments)) || 1;
        const identificationNumber = payer?.identification?.number?.replace(/\D/g, '');

        if (!accessToken.startsWith('TEST-') && (!identificationNumber || identificationNumber === '19119119100')) {
            throw new Error('CPF válido é obrigatório para pagamentos em produção.');
        }

        const idempotencyKey = body.attemptId
            ? `idemp_${String(orderId).substring(String(orderId).length - 6)}_${String(body.attemptId).substring(String(body.attemptId).length - 6)}`
            : `idemp_auto_${crypto.randomUUID().substring(0, 8)}`;

        const paymentBody: any = {
            transaction_amount: Number(numericAmount.toFixed(2)),
            token: cardToken || undefined,
            description: description || `Pedido Onbio #${orderId}`,
            installments: numericInstallments,
            payment_method_id: paymentMethodId,
            payer: {
                email: (payer?.email || '').trim().toLowerCase(),
                first_name: (payer?.first_name || 'Comprador').trim().substring(0, 30),
                last_name: (payer?.last_name || 'Onbio').trim().substring(0, 30),
                identification: {
                    type: payer?.identification?.type || 'CPF',
                    number: identificationNumber || '19119119100'
                },
                ...(payer?.phone && { phone: payer.phone }),
                ...(payer?.address && { address: payer.address })
            },
            external_reference: String(orderId),
            statement_descriptor: 'ONBIO ECO',
            notification_url: webhookUrl,
            metadata: {
                device_id: deviceId,
                items: items || []
            }
        };

        if (items && items.length > 0) {
            paymentBody.additional_info = {
                items: items.map((i: any) => ({
                    id: String(i.id),
                    title: String(i.title).substring(0, 256),
                    description: String(i.description || i.title).substring(0, 256),
                    category_id: i.category_id || 'others',
                    quantity: Number(i.quantity),
                    unit_price: Number(Number(i.unit_price).toFixed(2))
                })),
                payer: {
                    first_name: paymentBody.payer.first_name,
                    last_name: paymentBody.payer.last_name,
                    registration_date: new Date().toISOString()
                }
            };
        }

        if (paymentMethodId === 'pix') {
            const expirationDate = new Date();
            expirationDate.setMinutes(expirationDate.getMinutes() + 60);
            paymentBody.date_of_expiration = expirationDate.toISOString();
        }

        const result = await payment.create({
            body: paymentBody,
            requestOptions: {
                idempotencyKey,
                extraHeaders: {
                    'X-Device-Session-Id': deviceId || ''
                }
            }
        });

        // Update database with status
        const isApproved = result.status === 'approved';
        const isPixPending = paymentMethodId === 'pix' && result.status === 'pending';

        await supabaseClient
            .from('orders')
            .update({
                payment_id: result.id?.toString(),
                payment_status: result.status,
                payment_status_detail: result.status_detail,
                status: isApproved ? 'APPROVED' : 'PENDING'
            })
            .eq('id', orderId);

        // Notify if approved (same logic as before)
        if (isApproved) {
            // Simplified notification trigger (can be expanded if needed)
            /*
            supabaseClient.functions.invoke('send-notification', {
                body: { type: 'order_approved', data: { orderId } }
            }).catch(e => console.error('Notification failed:', e));
            */
            console.log(`[LOG] Email notifications disabled temporarily.`);
        }

        return new Response(JSON.stringify(result), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: isApproved || isPixPending ? 200 : 400
        });

    } catch (error: any) {
        console.error('[ERROR] Process Payment:', error.message);
        return new Response(JSON.stringify({
            error: error.message,
            debug_info: { timestamp: new Date().toISOString() }
        }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 400
        });
    }
})
