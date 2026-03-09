
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        const body = await req.json();
        const { action, token } = body;

        // Determina se é sandbox ou produção baseando-se no prefixo do token
        const isSandbox = token.startsWith('TEST-');
        const BASE_URL = isSandbox
            ? 'https://sandbox.superfrete.com/api/v0'
            : 'https://api.superfrete.com/api/v0';

        console.log(`[SuperFrete] Modo: ${isSandbox ? 'SANDBOX' : 'PRODUÇÃO'} | URL base: ${BASE_URL}`);

        let endpoint = '';
        let method = 'POST';
        let payload: any = null;

        if (action === 'calculate') {
            endpoint = `${BASE_URL}/calculator`;
        } else if (action === 'add-to-cart') {
            endpoint = `${BASE_URL}/cart`;
        } else if (action === 'checkout') {
            endpoint = `${BASE_URL}/checkout`;
        } else if (action === 'get-info' || action === 'sync-tracking') {
            endpoint = `${BASE_URL}/tag/${body.labelId}`;
            method = 'GET';
        }

        if (action === 'calculate') {
            const { items, originZip, destinationZip, totalValue } = body;
            // Correios minimum insurance value is ~R$ 25,63. 
            // Only use insurance if totalValue satisfies this threshold to prevent rejecting quotes.
            const insurance = Number(totalValue) >= 26 ? Number(totalValue) : 0;

            const mappedProducts = items.map((item: any) => {
                const qty = Number(item.quantity) || 1;
                return {
                    quantity: 1,
                    weight: Math.max(0.1, (Number(item.weight) || 0.1) * qty),
                    height: Math.ceil(Math.max(2, (Number(item.height) || 2) * qty)),
                    width: Math.ceil(Math.max(11, Number(item.width) || 11)),
                    length: Math.ceil(Math.max(16, Number(item.length) || 16))
                };
            });

            payload = {
                from: { postal_code: originZip.replace(/\D/g, '') },
                to: { postal_code: destinationZip.replace(/\D/g, '') },
                // 1=PAC, 2=SEDEX, 3/4=Jadlog, 14/15/etc=Loggi, 17=Mini
                services: "1,2,3,4,13,14,15,16,17,18,19,20,21,22",
                options: {
                    own_hand: false,
                    receipt: false,
                    use_insurance_value: insurance > 0,
                    insurance_value: insurance,
                    non_commercial: true // ALIGNED WITH LABEL GENERATION
                },
                products: mappedProducts
            };
        } else if (action === 'add-to-cart') {
            payload = body.orderData;
        } else if (action === 'checkout') {
            payload = { orders: [body.labelId] };
        }

        console.log(`[SuperFrete] Action: ${action} | URL: ${endpoint} | Payload: ${JSON.stringify(payload)}`);

        const response = await fetch(endpoint, {
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'Accept': 'application/json'
            },
            body: payload ? JSON.stringify(payload) : undefined
        });

        const responseText = await response.text();
        console.log(`[SuperFrete] Status: ${response.status} | Body: ${responseText.substring(0, 1000)}`);

        const trimmedResponse = responseText.trim().toLowerCase();
        if (trimmedResponse.startsWith('<!doctype') || trimmedResponse.startsWith('<html')) {
            return new Response(JSON.stringify({
                error: `O servidor da Super Frete retornou uma página HTML (Status ${response.status}).`,
                rawResponse: responseText.substring(0, 500)
            }), {
                status: 200,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
        }

        let data;
        try {
            data = JSON.parse(responseText);
        } catch (e) {
            data = { error: "Resposta inválida: " + responseText.substring(0, 200) };
        }

        if (!response.ok || (data && (data.error || data.errors))) {
            // Retornar o objeto de erro completo se possível
            return new Response(JSON.stringify({
                error: data.message || data.error || "Erro na API Super Frete",
                details: data.errors || data,
                status: response.status
            }), {
                status: 200,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
        }

        return new Response(JSON.stringify(data), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });

    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
    }
})
