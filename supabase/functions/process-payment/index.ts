import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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

        const body = await req.json()
        const {
            token: cardToken,
            payment_method_id: paymentMethodId,
            transaction_amount: amount,
            installments,
            description,
            payer,
            orderId,
            action = 'process-payment' // Default to direct payment
        } = body

        console.log(`[LOG] Action: ${action} for order: ${orderId}`)

        // 1. Get payment configuration
        const { data: config, error: configError } = await supabaseClient
            .from('payment_config')
            .select('*')
            .single()

        if (configError || !config?.mercadopago_access_token) {
            console.error('[ERROR] Payment configuration missing')
            throw new Error('Configuração de pagamento não encontrada')
        }

        const urlObj = new URL(req.url);
        const webhookUrl = `${urlObj.origin}/functions/v1/mercadopago-webhook`;
        const accessToken = config.mercadopago_access_token;
        const isTestToken = accessToken.startsWith('TEST-');

        console.log(`[LOG] Mercado Pago Config - Token Prefix: ${accessToken.substring(0, 15)}... | Type: ${isTestToken ? 'SANDBOX' : 'PRODUCTION'}`)
        console.log(`[LOG] Project Webhook URL: ${webhookUrl}`)

        if (action === 'create-preference') {
            // Implementation for Checkout Pro (Redirect)
            console.log('[LOG] Creating preference...')
            const preferenceData = {
                items: body.items.map((item: any) => ({
                    id: item.id,
                    title: item.title,
                    quantity: Number(item.quantity),
                    unit_price: Number(item.unit_price),
                    currency_id: 'BRL'
                })),
                back_urls: {
                    success: `${body.siteUrl}/dashboard?payment=success`,
                    failure: `${body.siteUrl}/checkout?payment=failure`,
                    pending: `${body.siteUrl}/dashboard?payment=pending`
                },
                auto_return: 'approved',
                external_reference: orderId,
                notification_url: webhookUrl,
                payer: {
                    email: body.payer?.email || body.order?.customerEmail || payer?.email
                }
            }

            const response = await fetch('https://api.mercadopago.com/checkout/preferences', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(preferenceData)
            })

            const result = await response.json()
            if (!response.ok) {
                console.error('[ERROR] MP Preference Error:', JSON.stringify(result, null, 2))
                throw new Error(`MP Preference: ${result.message || 'Erro desconhecido'}`)
            }

            return new Response(
                JSON.stringify(result),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Default: Process Direct Payment (Card Token)
        console.log(`[LOG] Processing direct payment:`, {
            amount,
            method: paymentMethodId,
            installments,
            hasToken: !!cardToken,
            email: payer?.email,
            identification: payer?.identification?.number ? 'PROVIDED' : 'MISSING'
        })

        // Use a stable attemptId based on the cardToken (or random if not present/pix)
        // This ensures retries of the SAME request (same token) use the SAME idempotency key.
        const providedAttemptId = body.attemptId;
        const stableAttemptId = providedAttemptId || (cardToken ? cardToken.substring(cardToken.length - 8) : crypto.randomUUID().substring(0, 8));

        console.log(`[MP] Processing payment for order ${orderId} (Stable Attempt: ${stableAttemptId})`);

        let paymentData = {
            transaction_amount: Number(Number(amount).toFixed(2)),
            token: cardToken,
            description: description || `Pedido Onbio #${orderId}`,
            installments: Number(installments) || 1,
            payment_method_id: paymentMethodId,
            payer: {
                email: payer?.email?.trim(),
                first_name: payer?.first_name || 'Comprador',
                last_name: payer?.last_name || 'Teste',
                identification: {
                    type: payer?.identification?.type || 'CPF',
                    number: payer?.identification?.number?.replace(/\D/g, '') || '19119119100'
                }
            },
            notification_url: webhookUrl,
            // external_reference must be stable for the same attempt to avoid "Duplicate external_reference"
            external_reference: `${orderId}_${stableAttemptId}`
        };

        // Create a truly stable and fixed-length idempotency key
        const tokenSuffix = cardToken ? cardToken.substring(cardToken.length - 8) : 'pix';
        const idempotencyKey = body.attemptId ? `idemp_${orderId.substring(orderId.length - 6)}_${tokenSuffix}_${body.attemptId.substring(body.attemptId.length - 6)}` : `idemp_auto_${crypto.randomUUID().substring(0, 8)}`;

        console.log('--- START PAYMENT ATTEMPT ---');
        console.log(`[MP_DIAGNOSTIC] Order: ${orderId}`);
        console.log(`[MP_DIAGNOSTIC] Token: ${cardToken}`);
        console.log(`[MP_DIAGNOSTIC] Email: ${payer?.email}`);
        console.log(`[MP_DIAGNOSTIC] Key: ${idempotencyKey}`);
        console.log('---');

        let response = await fetch('https://api.mercadopago.com/v1/payments', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                'X-Idempotency-Key': idempotencyKey
            },
            body: JSON.stringify(paymentData)
        })

        const responseHeaders = Object.fromEntries(response.headers.entries());
        console.log('[MP] Response Status:', response.status);
        console.log('[MP] Response Headers:', JSON.stringify(responseHeaders));

        let paymentResult = await response.json()

        if (!response.ok) {
            console.error('[ERROR] MP Direct Payment Error:', JSON.stringify(paymentResult, null, 2))
            const errorMessage = paymentResult.message || 'Erro ao processar pagamento';
            const errorStr = JSON.stringify(paymentResult);

            if (errorMessage === 'Unauthorized use of live credentials') {
                throw new Error('ERRO DE CONFIGURAÇÃO: Credenciais inválidas para o ambiente (Sandbox vs Produção).')
            }
            if (errorStr.includes('4390') || errorStr.includes('Payer email forbidden') || errorStr.includes('2034') || errorStr.includes('Invalid users involved') || errorStr.includes('3061') || errorStr.includes('Token is locked')) {
                throw new Error('Ambiente de Teste: O e-mail ou o cartão estão sendo rejeitados. O erro "Card Token is locked" no Sandbox geralmente indica que você está usando um e-mail pessoal (como o dono da conta) em vez de um "E-mail de Teste" (@testuser.com) ou o cartão foi bloqueado por múltiplas tentativas com dados não-teste.');
            }
            if (errorStr.includes('3001') || errorStr.includes('cc_rejected')) {
                throw new Error(`Pagamento recusado: ${paymentResult.status_detail || errorMessage}. Verifique os dados do cartão.`);
            }

            const errorCause = paymentResult.cause ? JSON.stringify(paymentResult.cause) : '';
            throw new Error(`Mercado Pago (${response.status}): ${errorMessage}. Detalhes: ${errorCause || JSON.stringify(paymentResult)}`)
        }

        console.log('[LOG] Payment Result Status:', paymentResult.status, '| Detail:', paymentResult.status_detail)

        // Log full body if not approved to help debug rejections like cc_rejected_other_reason
        if (paymentResult.status !== 'approved') {
            console.log('[LOG] Detailed Rejection Info:', JSON.stringify(paymentResult, null, 2))

            // Update order before returning error
            await supabaseClient
                .from('orders')
                .update({
                    payment_id: paymentResult.id?.toString(),
                    payment_status: paymentResult.status,
                    payment_status_detail: paymentResult.status_detail,
                    status: 'PENDING'
                })
                .eq('id', orderId)

            return new Response(
                JSON.stringify({
                    error: `Pagamento ${paymentResult.status}: ${paymentResult.status_detail}.`,
                    detail: paymentResult
                }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
            )
        }

        // 4. Update order status (Approved)
        const { error: updateError } = await supabaseClient
            .from('orders')
            .update({
                payment_id: paymentResult.id?.toString(),
                payment_status: paymentResult.status,
                payment_status_detail: paymentResult.status_detail,
                status: 'APPROVED'
            })
            .eq('id', orderId)

        if (updateError) console.error('[ERROR] Order sync error:', updateError)

        return new Response(
            JSON.stringify(paymentResult),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('[ERROR] Function exception:', error)
        return new Response(
            JSON.stringify({ error: error.message }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
        )
    }
})
