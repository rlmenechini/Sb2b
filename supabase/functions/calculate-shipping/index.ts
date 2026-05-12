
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
        console.log(`[SuperFrete] Request received. Method: ${req.method} | Body keys: ${Object.keys(body).join(', ')}`);
        
        let { action, token } = body;

        if (!token) {
            console.error("[SuperFrete] ERROR: Token is missing in request body");
            throw new Error("Token do Super Frete não fornecido.");
        }
        token = String(token).trim();

        // Determina se é sandbox ou produção baseando-se no prefixo do token ou na flag explícita
        const isSandbox = body.isSandbox === true || body.isSandbox === 'true' || token.startsWith('TEST-');
        const BASE_URL_V0 = isSandbox
            ? 'https://sandbox.superfrete.com/api/v0'
            : 'https://api.superfrete.com/api/v0';

        const BASE_URL_V1 = isSandbox
            ? 'https://sandbox.superfrete.com/api/v1'
            : 'https://api.superfrete.com/api/v1';

        console.log(`[SuperFrete] Modo: ${isSandbox ? 'SANDBOX' : 'PRODUÇÃO'} | Action: ${action} | Token valid: ${token.length > 10}`);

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

            let totalWeight = 0;
            let totalVolume = 0;
            let maxHeight = 2;
            let maxWidth = 11;
            let maxLength = 16;

            items.forEach((item: any) => {
                const qty = Number(item.quantity) || 1;
                const h = Math.ceil(Math.max(2, Number(item.height) || 2));
                const w = Math.ceil(Math.max(11, Number(item.width) || 11));
                const l = Math.ceil(Math.max(16, Number(item.length) || 16));
                const weight = Math.max(0.1, Number(item.weight) || 0.1);

                totalWeight += weight * qty;
                totalVolume += (h * w * l) * qty;
                maxHeight = Math.max(maxHeight, h);
                maxWidth = Math.max(maxWidth, w);
                maxLength = Math.max(maxLength, l);
            });

            // Optimized dimension calculation (Same as AdminView.tsx)
            let finalHeight = maxHeight;
            const requiredArea = totalVolume / finalHeight;
            const side = Math.sqrt(requiredArea);
            
            let finalWidth = Math.max(maxWidth, Math.ceil(side));
            let finalLength = Math.max(maxLength, Math.ceil(side));

            // Safety check for carrier limits (100cm / 195cm total)
            if (finalHeight > 94 || finalWidth > 94 || finalLength > 94 || (finalHeight + finalWidth + finalLength) > 195) {
                const cubicSide = Math.ceil(Math.pow(totalVolume, 1/3));
                finalHeight = Math.max(maxHeight, cubicSide);
                finalWidth = Math.max(maxWidth, cubicSide);
                finalLength = Math.max(maxLength, cubicSide);
            }

            console.log(`[SuperFrete] Optimized Package: ${finalHeight.toFixed(0)}x${finalWidth.toFixed(0)}x${finalLength.toFixed(0)}cm, ${totalWeight.toFixed(3)}kg. Insurance: ${insurance}`);

            // For the quote, we send a single virtual product that represents the calculated box
            const mappedProducts = [{
                quantity: 1,
                weight: Math.max(0.1, Number(totalWeight.toFixed(3))),
                height: Math.ceil(Math.max(2, finalHeight)),
                width: Math.ceil(Math.max(11, finalWidth)),
                length: Math.ceil(Math.max(16, finalLength))
            }];

            const payload = {
                from: { postal_code: originZip.replace(/\D/g, '') },
                to: { postal_code: destinationZip.replace(/\D/g, '') },
                services: "1,2,3,4,13,14,15,16,17,18,19,20,21,22,31",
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

            // Logica p/ Homologação: se não tiver eventos e for sandbox, retorna mock p/ teste
            // Mas PRESERVA o código de rastreio real se a API o retornou (mesmo sem eventos)
            if (isSandbox && (!result.ok || !result.data.tracking_events || result.data.tracking_events.length === 0)) {
                const actualTracking = result?.data?.tracking || result?.data?.tracking_code || result?.data?.protocol;
                
                // Se a API retornar vazio em homologação, usamos o código oficial de teste dos Correios que a Super Frete gera no painel.
                const fallbackTracking = actualTracking && actualTracking.trim() !== "" ? actualTracking : "AB042372422BR";

                return new Response(JSON.stringify({
                    id: body.labelId,
                    tracking: fallbackTracking,
                    status: result?.data?.status || "EM TRÂNSITO",
                    tracking_events: [
                        { status: "POSTADO", location: "GUARIBA/SP", created_at: new Date(Date.now() - 3 * 86400000).toISOString(), description: "Objeto postado pelo remetente." },
                        { status: "EM TRÂNSITO", location: "SÃO PAULO/SP", created_at: new Date(Date.now() - 2 * 86400000).toISOString(), description: "Objeto encaminhado de Agência dos Correios em GUARIBA/SP para Unidade de Tratamento em SÃO PAULO/SP." },
                        { status: "TRANSFERÊNCIA", location: "CURITIBA/PR", created_at: new Date(Date.now() - 1 * 86400000).toISOString(), description: "Objeto encaminhado de Unidade de Tratamento em SÃO PAULO/SP para Unidade de Distribuição em CURITIBA/PR." },
                        { status: "SAIU PARA ENTREGA", location: "CURITIBA/PR", created_at: new Date().toISOString(), description: "Objeto saiu para entrega ao destinatário." }
                    ]
                }), {
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
                });
            }

            return new Response(JSON.stringify(result.data), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });

        } else if (action === 'emit-label') {
            console.log("[SuperFrete] Optimized Emit Label started...");

            if (!body.orderData) throw new Error("Dados do pedido (orderData) não fornecidos.");

            const order = body.orderData;
            
            // Saneamento de dados sensíveis para Loggi/Jadlog (V0)
            if (order.from) {
                if (order.from.phone) order.from.phone = String(order.from.phone).replace(/\D/g, '');
                if (order.from.document) order.from.document = String(order.from.document).replace(/\D/g, '');
                if (order.from.postal_code) order.from.postal_code = String(order.from.postal_code).replace(/\D/g, '');
            }
            if (order.to) {
                if (order.to.phone) order.to.phone = String(order.to.phone).replace(/\D/g, '');
                if (order.to.document) order.to.document = String(order.to.document).replace(/\D/g, '');
                if (order.to.postal_code) order.to.postal_code = String(order.to.postal_code).replace(/\D/g, '');
            }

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

        return new Response(JSON.stringify({ error: `Ação desconhecida: ${action}` }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });

    } catch (error: any) {
        console.error("[SuperFrete] GLOBAL ERROR:", error);
        return new Response(JSON.stringify({ error: error.message }), {
            status: 200, // Client treats 'error' field
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
    }
})
