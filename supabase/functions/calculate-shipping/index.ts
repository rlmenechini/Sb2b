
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

        const BASE_URL = 'https://sandbox.superfrete.com/api/v0';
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
            const insurance = Number(totalValue) > 0 ? Number(totalValue) : 0;

            let totalWeight = 0;
            let maxHeight = 0;
            let maxWidth = 0;
            let totalLength = 0;

            items.forEach((item: any) => {
                const q = Number(item.quantity) || 1;
                totalWeight += (Number(item.weight) || 0.1) * q;

                const dims = [Number(item.height) || 1, Number(item.width) || 1, Number(item.length) || 1].sort((a, b) => b - a);
                maxHeight = Math.max(maxHeight, dims[0]);
                maxWidth = Math.max(maxWidth, dims[1]);
                totalLength += dims[2] * q;
            });

            payload = {
                from: { postal_code: originZip.replace(/\D/g, '') },
                to: { postal_code: destinationZip.replace(/\D/g, '') },
                services: "1,2,17",
                options: {
                    own_hand: false,
                    receipt: false,
                    use_insurance_value: insurance > 0,
                    insurance_value: insurance,
                    non_commercial: true // ALIGNED WITH LABEL GENERATION
                },
                products: [{
                    quantity: 1,
                    weight: Math.max(0.1, totalWeight), // STANDARDIZED TO 0.1
                    height: Math.ceil(Math.max(2, maxHeight)),
                    width: Math.ceil(Math.max(11, maxWidth)),
                    length: Math.ceil(Math.max(16, totalLength))
                }]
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
