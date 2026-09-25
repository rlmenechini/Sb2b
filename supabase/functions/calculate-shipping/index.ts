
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



        // Função auxiliar para fazer chamadas à API Super Frete
        const callSuperFrete = async (endpoint: string, method: string, payload: any = null) => {
            if (!endpoint) {
                throw new Error("Endpoint vazio na chamada ao Super Frete");
            }

            try {
                const res = await fetch(endpoint, {
                    method: method,
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                        'Accept': 'application/json',
                        'User-Agent': 'Onbio App (integracao@onbio.eco.br)'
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
                    const sample = text.substring(0, 500).replace(/[\n\r]/g, ' ');
                    data = {
                        error: "JSON_PARSE_ERROR",
                        status: res.status,
                        sample: sample,
                        message: `A API retornou um conteúdo inesperado (HTML/Texto) em vez de JSON. Status: ${res.status}. Início do conteúdo: ${sample}`
                    };
                }

                if (parseError) {
                    console.error(`[SuperFrete] JSON_PARSE_ERROR | Status: ${res.status}`);
                }

                return { status: res.status, ok: res.ok && !parseError, data, text, parseError };
            } catch (fetchErr: any) {
                console.error(`[SuperFrete] Fetch Error for ${endpoint}:`, fetchErr);
                throw new Error(`Erro na requisição ao Super Frete: ${fetchErr.message}`);
            }
        };

        if (action === 'calculate') {
            const { items, originZip, destinationZip, totalValue } = body;
            const insurance = Math.max(25.63, Number(totalValue) || 0);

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
                const cubicSide = Math.ceil(Math.pow(totalVolume, 1 / 3));
                finalHeight = Math.max(maxHeight, cubicSide);
                finalWidth = Math.max(maxWidth, cubicSide);
                finalLength = Math.max(maxLength, cubicSide);
            }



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
            const order = body.orderData || {};
            if (order.products && Array.isArray(order.products) && order.products.length > 0) {
                let declaredSum = Number(order.products.reduce((acc: number, p: any) => {
                    const price = Number(p.unitary_value) || 0;
                    const qty = Number(p.quantity) || 1;
                    return acc + (price * qty);
                }, 0).toFixed(2));

                if (declaredSum > 0 && declaredSum < 25.63) {
                    const diff = Number((25.63 - declaredSum).toFixed(2));
                    const firstQty = Number(order.products[0].quantity) || 1;
                    order.products[0].unitary_value = Number((Number(order.products[0].unitary_value) + (diff / firstQty)).toFixed(2));
                    declaredSum = Number(order.products.reduce((acc: number, p: any) => {
                        const price = Number(p.unitary_value) || 0;
                        const qty = Number(p.quantity) || 1;
                        return acc + (price * qty);
                    }, 0).toFixed(2));
                }

                if (!order.options) {
                    order.options = {};
                }
                if (order.options.use_insurance_value !== false) {
                    order.options.use_insurance_value = true;
                    order.options.insurance_value = declaredSum;
                }
            }
            const result = await callSuperFrete(`${BASE_URL_V0}/cart`, 'POST', order);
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
            let result = await callSuperFrete(`${BASE_URL_V0}/order/info/${body.labelId}`, 'GET');

            if (!result.ok || result.status === 404 || result.parseError) {
                const resultV0 = await callSuperFrete(`${BASE_URL_V0}/tag/${body.labelId}`, 'GET');
                if (resultV0.ok) { result = resultV0; }
                else {
                    const resultV1 = await callSuperFrete(`${BASE_URL_V1}/tag/${body.labelId}`, 'GET');
                    if (resultV1.ok) { result = resultV1; }
                }
            }

            const trackingCode = result.data?.tracking || result.data?.tracking_code || result.data?.protocol;
            if (result.ok && trackingCode && trackingCode.toUpperCase().endsWith('BR')) {
                try {
                    const resp = await fetch(`https://brasilapi.com.br/api/rastreio/v1/${trackingCode}`);
                    if (resp.ok) {
                        const data = await resp.json();
                        result.data.tracking_events = data.historico.map((h: any) => ({
                            status: h.status,
                            location: `${h.localidade}/${h.uf}`,
                            created_at: h.data,
                            description: h.detalhes
                        }));
                    }
                } catch (_e) {
                }
            }

            if (result.ok && result.data && !result.data.tracking_events) {
                let location = "Super Frete";
                if (result.data.from?.city && result.data.from?.state_abbr) {
                    location = `${result.data.from.city}/${result.data.from.state_abbr}`;
                }
                result.data.tracking_events = [{
                    status: result.data.status ? result.data.status.toUpperCase() : "ATUALIZAÇÃO",
                    location: location,
                    created_at: result.data.updated_at || result.data.created_at || new Date().toISOString(),
                    description: "Status atualizado a partir das informações do pedido."
                }];
            }

            if (isSandbox && (!result.ok || !result.data?.tracking_events || result.data.tracking_events.length === 0)) {

                // Se a API retornar vazio em homologação, usamos o código oficial de teste dos Correios que a Super Frete gera no painel.
                const fallbackTracking = trackingCode && String(trackingCode).trim() !== "" ? trackingCode : "AB042372422BR";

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

            // FALLBACK PRODUÇÃO: Se a API da Super Frete retornar HTML (parseError), 
            // não quebramos a tela do admin. Retornamos um aviso amigável.
            if (!isSandbox && result.parseError) {

                return new Response(JSON.stringify({
                    id: body.labelId,
                    status: "SISTEMA INDISPONÍVEL",
                    tracking_events: [
                        {
                            status: "API INDISPONÍVEL",
                            location: "Super Frete",
                            created_at: new Date().toISOString(),
                            description: "A API da Super Frete está retornando instabilidade (HTML inesperado). O rastreio será atualizado em breve."
                        }
                    ]
                }), {
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
                });
            }

            return new Response(JSON.stringify(result.data), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });

        } else if (action === 'emit-label') {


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

            // Saneamento e garantia de paridade centesimal para SuperFrete:
            // options.insurance_value DEVE ser estritamente igual à soma de (unitary_value * quantity) de todos os produtos
            if (order.products && Array.isArray(order.products) && order.products.length > 0) {
                let declaredSum = Number(order.products.reduce((acc: number, p: any) => {
                    const price = Number(p.unitary_value) || 0;
                    const qty = Number(p.quantity) || 1;
                    return acc + (price * qty);
                }, 0).toFixed(2));

                // SuperFrete exige valor declarado mínimo de R$ 25.63
                if (declaredSum > 0 && declaredSum < 25.63) {
                    const diff = Number((25.63 - declaredSum).toFixed(2));
                    const firstQty = Number(order.products[0].quantity) || 1;
                    order.products[0].unitary_value = Number((Number(order.products[0].unitary_value) + (diff / firstQty)).toFixed(2));
                    declaredSum = Number(order.products.reduce((acc: number, p: any) => {
                        const price = Number(p.unitary_value) || 0;
                        const qty = Number(p.quantity) || 1;
                        return acc + (price * qty);
                    }, 0).toFixed(2));
                }

                if (!order.options) {
                    order.options = {};
                }
                if (order.options.use_insurance_value !== false) {
                    order.options.use_insurance_value = true;
                    order.options.insurance_value = declaredSum;
                }
            }

            // 1. Add to cart
            const cartRes = await callSuperFrete(`${BASE_URL_V0}/cart`, 'POST', order);
            if (!cartRes.ok) {
                console.error("[SuperFrete] Add to cart failed:", cartRes.data);
                return new Response(JSON.stringify({ error: cartRes.data.error || "Erro ao adicionar ao carrinho", details: cartRes.data }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
            }

            const labelId = cartRes.data.id;
            if (!labelId) {
                return new Response(JSON.stringify({ error: "ID da etiqueta não retornado pelo Super Frete" }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
            }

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
                const infoRes = await callSuperFrete(`${BASE_URL_V0}/order/info/${labelId}`, 'GET');
                if (infoRes.ok && (infoRes.data.print?.url || infoRes.data.receipt?.url || infoRes.data.tracking)) {
                    finalInfo = infoRes.data;
                    break;
                }
                attempts++;
                if (attempts < maxAttempts) {
                    const waitTime = attempts * 1000 + 500;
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
