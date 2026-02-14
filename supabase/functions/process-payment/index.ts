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
            // @ts-ignore
            Deno.env.get('SUPABASE_URL') ?? '',
            // @ts-ignore
            Deno.env.get('SUPABASE_ANON_KEY') ?? '',
            { global: { headers: { Authorization: req.headers.get('Authorization')! } } }
        )

        const {
            token: cardToken,
            payment_method_id: paymentMethodId,
            transaction_amount: amount,
            installments,
            description,
            payer,
            orderId
        } = await req.json()

        const email = payer?.email;

        console.log(`[LOG] Processing payment for order: ${orderId}`)
        console.log(`[LOG] Payment details:`, {
            amount,
            method: paymentMethodId,
            installments,
            hasToken: !!cardToken,
            email
        })

        // 1. Get payment configuration
        const { data: config, error: configError } = await supabaseClient
            .from('payment_config')
            .select('mercadopago_access_token')
            .single()

        if (configError || !config?.mercadopago_access_token) {
            console.error('[ERROR] Payment configuration missing')
            throw new Error('Configuração de pagamento não encontrada')
        }

        const accessToken = config.mercadopago_access_token;
        const isTestToken = accessToken.startsWith('TEST-');
        const isProdToken = accessToken.startsWith('APP_USR-');

        console.log(`[LOG] Using Access Token type: ${isTestToken ? 'TEST' : (isProdToken ? 'PRODUCTION' : 'UNKNOWN')}`)

        // 2. Prepare payment data according to official docs
        // Ref: https://www.mercadopago.com.br/developers/pt/reference/payments/_payments/post
        const paymentData = {
            transaction_amount: Number(amount),
            token: cardToken,
            description: description,
            installments: Number(installments),
            payment_method_id: paymentMethodId,
            payer: {
                email: email
            }
        };

        console.log('[LOG] Calling Mercado Pago API /v1/payments')

        // 3. Call Mercado Pago API
        const response = await fetch('https://api.mercadopago.com/v1/payments', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                'X-Idempotency-Key': `payment_${orderId}` // Prevent duplicate charges
            },
            body: JSON.stringify(paymentData)
        })

        const paymentResult = await response.json()

        console.log('[LOG] Mercado Pago Response Status:', response.status)

        if (paymentResult.status === 'rejected') {
            console.error('[WARN] Payment Rejected:', JSON.stringify(paymentResult, null, 2));
        }

        // Handle specific errors
        if (!response.ok) {
            console.error('[ERROR] Mercado Pago API Error:', JSON.stringify(paymentResult, null, 2))

            const errorMessage = paymentResult.message || 'Erro ao processar pagamento';
            const errorCause = paymentResult.cause?.[0]?.description || paymentResult.error || '';

            // Check for credential mismatch
            if (errorMessage === 'Unauthorized use of live credentials') {
                throw new Error('ERRO DE CONFIGURAÇÃO: Você está usando credenciais de PRODUÇÃO com dados de TESTE (ou vice-versa). Verifique seu Access Token no Painel Admin.')
            }

            throw new Error(`Mercado Pago: ${errorMessage} ${errorCause ? `(${errorCause})` : ''}`)
        }

        console.log('[LOG] Payment approved/processed:', paymentResult.status)

        // 4. Update order status
        const { error: updateError } = await supabaseClient
            .from('orders')
            .update({
                payment_id: paymentResult.id.toString(),
                payment_status: paymentResult.status,
                payment_status_detail: paymentResult.status_detail,
                status: paymentResult.status === 'approved' ? 'CONFIRMED' : 'PENDING' // Update based on status
            })
            .eq('id', orderId)

        if (updateError) {
            console.error('[ERROR] Failed to update order:', updateError)
        }

        return new Response(
            JSON.stringify(paymentResult),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('[ERROR] Function error:', error)
        return new Response(
            JSON.stringify({ error: error.message }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
        )
    }
})
