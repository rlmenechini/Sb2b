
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

        if (!token) {
            throw new Error("Token do Super Frete não fornecido.");
        }

        // Determina se é sandbox ou produção baseando-se no prefixo do token
        const isSandbox = token.startsWith('TEST-');
        const BASE_URL_V0 = isSandbox
            ? 'https://sandbox.superfrete.com/api/v0'
            : 'https://api.superfrete.com/api/v0';

        const BASE_URL_V1 = isSandbox
            ? 'https://sandbox.superfrete.com/api/v1'
            : 'https://api.superfrete.com/api/v1';

        console.log(`[SuperFrete] Modo: ${isSandbox ? 'SANDBOX' : 'PRODUÇÃO'} | Action: ${action}`);

        // Função auxiliar para fazer chamadas à API Super Frete
        const callSuperFrete = async (endpoint: string, method: string, payload: any = null) => {
            console.log(`[SuperFrete] Calling: ${method} ${endpoint}`);
            if (!endpoint) {
                console.error("[SuperFrete] ERROR: Empty endpoint passed to callSuperFrete");
                throw new Error("Endpoint vazio na chamada ao Super Frete");
            }

            try {
                const res = await fetch(endpoint, {
                    method: method,
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                        'Accept': 'application/json'
                    },
                    body: payload ? JSON.stringify(payload) : undefined
                });

                const text = await res.text();
                let data;
                let parseError = false;

                try {
                    data = JSON.parse(text);
                } catch (e) {
                    parseError = true;
                    // Se não for JSON, capturamos o início para diagnóstico
                    const sample = text.substring(0, 200).replace(/[\n\r]/g, ' ');
                    data = { 
                        error: "JSON_PARSE_ERROR", 
                        status: res.status,
                        sample: sample,
                        message: `A API retornou um conteúdo inesperado (HTML/Texto) em vez de JSON. Status: ${res.status}`
                    };
                }

                console.log(`[SuperFrete] Response ${res.status}: ${parseError ? 'INVALID_JSON (' + data.sample + '...)' : text.substring(0, 100) + '...'}`);
                return { status: res.status, ok: res.ok && !parseError, data, text };
            } catch (fetchErr: any) {
                console.error(`[SuperFrete] Fetch Error for ${endpoint}:`, fetchErr);
                throw new Error(`Erro na requisição ao Super Frete: ${fetchErr.message}`);
            }
        };

        if (action === 'calculate') {
            const { items, originZip, destinationZip, totalValue } = body;
            const insurance = Math.max(0.1, Number(totalValue) || 0);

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

            const payload = {
                from: { postal_code: originZip.replace(/\D/g, '') },
                to: { postal_code: destinationZip.replace(/\D/g, '') },
                services: "1,2,3,4,13,14,15,16,17,18,19,20,21,22",
                options: {
                    own_hand: false,
                    receipt: false,
                    use_insurance_value: true,
                    insurance_value: insurance,
                    non_commercial: true
                },
                products: mappedProducts
            };

            const result = await callSuperFrete(`${BASE_URL_V0}/calculator`, 'POST', payload);
            return new Response(JSON.stringify(result.data), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });

        } else if (action === 'add-to-cart') {
            const result = await callSuperFrete(`${BASE_URL_V0}/cart`, 'POST', body.orderData);
            return new Response(JSON.stringify(result.data), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });

        } else if (action === 'checkout') {
            const payload = { orders: Array.isArray(body.labelId) ? body.labelId : [body.labelId] };
            const result = await callSuperFrete(`${BASE_URL_V0}/checkout`, 'POST', payload);
            return new Response(JSON.stringify(result.data), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });

        } else if (action === 'get-info' || action === 'sync-tracking') {
            // Tenta primeiro v0 (padrão)
            let result = await callSuperFrete(`${BASE_URL_V0}/tag/${body.labelId}`, 'GET');
            
            // Se não encontrar ou parse der erro, tenta v1 (alguns IDs novos só funcionam em v1 ou vice-versa)
            if (!result.ok || result.status === 404) {
                console.log(`[SuperFrete] Attempting fallback to v1 for tag ${body.labelId}...`);
                const resultV1 = await callSuperFrete(`${BASE_URL_V1}/tag/${body.labelId}`, 'GET');
                if (resultV1.ok) {
                    result = resultV1;
                }
            }

            return new Response(JSON.stringify(result.data), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });

        } else if (action === 'emit-label') {
            console.log("[SuperFrete] Optimized Emit Label started...");

            if (!body.orderData) throw new Error("Dados do pedido (orderData) não fornecidos.");

            // 1. Add to cart
            const cartRes = await callSuperFrete(`${BASE_URL_V0}/cart`, 'POST', body.orderData);
            if (!cartRes.ok) {
                console.error("[SuperFrete] Add to cart failed:", cartRes.data);
                return new Response(JSON.stringify({ error: cartRes.data.error || "Erro ao adicionar ao carrinho", details: cartRes.data }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
            }

            const labelId = cartRes.data.id;
            if (!labelId) {
                console.error("[SuperFrete] No ID returned from cart");
                return new Response(JSON.stringify({ error: "ID da etiqueta não retornado pelo Super Frete" }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
            }
            console.log(`[SuperFrete] Label ID: ${labelId}`);

            // 2. Checkout
            const checkoutRes = await callSuperFrete(`${BASE_URL_V0}/checkout`, 'POST', { orders: [labelId] });
            if (!checkoutRes.ok) {
                console.error("[SuperFrete] Checkout failed:", checkoutRes.data);
                return new Response(JSON.stringify({ error: checkoutRes.data.error || "Erro no checkout/pagamento", details: checkoutRes.data }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
            }

            // 3. Polling for PDF/Info (Maximum 3 attempts)
            console.log("[SuperFrete] Polling for final info...");
            let finalInfo = checkoutRes.data;
            let attempts = 0;
            const maxAttempts = 3;

            while (attempts < maxAttempts) {
                const infoRes = await callSuperFrete(`${BASE_URL_V0}/tag/${labelId}`, 'GET');
                if (infoRes.ok && (infoRes.data.print?.url || infoRes.data.receipt?.url || infoRes.data.tracking)) {
                    finalInfo = infoRes.data;
                    console.log(`[SuperFrete] Success on attempt ${attempts + 1}`);
                    break;
                }
                attempts++;
                if (attempts < maxAttempts) {
                    const waitTime = attempts * 1000 + 500; // 0.5s, 1.5s
                    console.log(`[SuperFrete] Waiting ${waitTime}ms for attempt ${attempts + 1}...`);
                    await new Promise(r => setTimeout(r, waitTime));
                }
            }

            return new Response(JSON.stringify({ ...finalInfo, id: labelId }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
        }

        return new Response(JSON.stringify({ error: "Ação desconhecida" }), {
            status: 400,
            headers: corsHeaders
        });

    } catch (error: any) {
        console.error("[SuperFrete] GLOBAL ERROR:", error);
        return new Response(JSON.stringify({ error: error.message }), {
            status: 200, // Client treats 'error' field
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
    }
})
