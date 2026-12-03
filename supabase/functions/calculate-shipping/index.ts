import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-tenant-id',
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

        // Calcula a soma declarada exatamente como o motor interno da SuperFrete:
        // soma em ponto flutuante IEEE-754 de (unitary_value * quantity) e trunca a representação string em 2 casas decimais.
        // Evita tanto a divergência de centavos inteiros (ex: 224.80 vs 224.79) quanto o bug de Math.floor(129.98 * 100) = 12997.
        const calcSuperFreteDeclaredSum = (products: any[]): number => {
            const rawFloatSum = products.reduce((acc: number, p: any) => {
                const price = Number(p.unitary_value || 0);
                const qty = Number(p.quantity) || 1;
                return acc + (price * qty);
            }, 0);
            const [intPart, decPart = ''] = String(rawFloatSum).split('.');
            return Number(`${intPart}.${decPart.slice(0, 2).padEnd(2, '0')}`);
        };

        const postCartWithInsuranceRetry = async (orderPayload: any) => {
            let res = await callSuperFrete(`${BASE_URL_V0}/cart`, 'POST', orderPayload);
            if (!res.ok && res.text) {
                const match = res.text.match(/valor declarado dos produtos\s*\((\d+(?:[.,]\d+)?)\)/i);
                if (match && match[1]) {
                    const expectedInsurance = Number(match[1].replace(',', '.'));
                    if (!isNaN(expectedInsurance) && expectedInsurance > 0) {
                        if (!orderPayload.options) orderPayload.options = {};
                        console.warn(`[SuperFrete] Auto-ajuste de insurance_value: ${orderPayload.options.insurance_value} -> ${expectedInsurance}`);
                        orderPayload.options.insurance_value = expectedInsurance;
                        res = await callSuperFrete(`${BASE_URL_V0}/cart`, 'POST', orderPayload);
                    }
                }
            }
            return res;
        };

        if (action === 'calculate') {
            const { items, originZip, destinationZip, totalValue } = body;
            const originClean = String(originZip || '').replace(/\D/g, '');
            const destClean = String(destinationZip || '').replace(/\D/g, '');

            // Regra de capacidade por variação: 5 litros = máx 4/etiqueta (2 unidades de capacidade); 2 litros = máx 8/etiqueta (1 unidade de capacidade)
            const MAX_CAPACITY_UNITS = 8;
            const getCapacityUnits = (selectedSize?: string): number => {
                const s = String(selectedSize || '').trim().toLowerCase();
                if (!s) return 0;
                if (/\b5\s*(litros?|l|lt)\b/.test(s) || s === '5l' || s === '5lt') return 2;
                if (/\b2\s*(litros?|l|lt)\b/.test(s) || s === '2l' || s === '2lt') return 1;
                return 0;
            };

            // 1. Expand items into individual units
            const units: any[] = [];
            (items || []).forEach((item: any) => {
                const qty = Number(item.quantity) || 1;
                const h = Math.ceil(Math.max(2, Number(item.height) || 2));
                const w = Math.ceil(Math.max(11, Number(item.width) || 11));
                const l = Math.ceil(Math.max(16, Number(item.length) || 16));
                const weight = Math.max(0.1, Number(item.weight) || 0.1);
                const val = Number(item.unitary_value || item.price) || 0;
                const capacityUnits = getCapacityUnits(item.selectedSize || item.selected_size);

                for (let i = 0; i < qty; i++) {
                    units.push({
                        name: item.name || 'Produto',
                        selectedSize: item.selectedSize || item.selected_size || '',
                        capacityUnits,
                        quantity: 1,
                        height: h,
                        width: w,
                        length: l,
                        weight,
                        unitary_value: val
                    });
                }
            });

            // 2. Separate heavy items (> 30kg) each in its own package;
            // pack remaining items in packages <= 30kg and within variation capacity limits
            const MAX_WEIGHT_PER_PACKAGE = 30.0;
            const packageGroups: any[][] = [];
            const normalUnits: any[] = [];

            units.forEach(u => {
                if (u.weight > MAX_WEIGHT_PER_PACKAGE) {
                    packageGroups.push([u]);
                } else {
                    normalUnits.push(u);
                }
            });

            let currentPkg: any[] = [];
            let currentPkgWeight = 0;
            let currentPkgCapacity = 0;

            normalUnits.forEach(u => {
                const exceedsWeight = currentPkgWeight + u.weight > MAX_WEIGHT_PER_PACKAGE;
                const exceedsCapacity = currentPkgCapacity + (u.capacityUnits || 0) > MAX_CAPACITY_UNITS;
                if (currentPkg.length > 0 && (exceedsWeight || exceedsCapacity)) {
                    packageGroups.push(currentPkg);
                    currentPkg = [u];
                    currentPkgWeight = u.weight;
                    currentPkgCapacity = u.capacityUnits || 0;
                } else {
                    currentPkg.push(u);
                    currentPkgWeight += u.weight;
                    currentPkgCapacity += u.capacityUnits || 0;
                }
            });

            if (currentPkg.length > 0) {
                packageGroups.push(currentPkg);
            }

            // Fallback: If no items, provide 1 default minimal package
            if (packageGroups.length === 0) {
                packageGroups.push([{
                    quantity: 1,
                    height: 2,
                    width: 11,
                    length: 16,
                    weight: 0.1,
                    unitary_value: 0
                }]);
            }

            console.log(`[SuperFrete] Calculando frete dividido em ${packageGroups.length} pacote(s)`);

            // Proporção de seguro por pacote baseada no valor dos itens ou totalValue
            const totalUnitsVal = units.reduce((acc, u) => acc + (u.unitary_value || 0), 0);
            const totalDeclaredValue = Math.max(25.63, Number(totalValue) || totalUnitsVal || 25.63);

            // 3. Calculate quotes for each package
            const allPackageQuotes: any[][] = [];

            for (let pIdx = 0; pIdx < packageGroups.length; pIdx++) {
                const pkgItems = packageGroups[pIdx];
                let pkgWeight = 0;
                let pkgVolume = 0;
                let maxHeight = 2;
                let maxWidth = 11;
                let maxLength = 16;
                let pkgVal = 0;

                pkgItems.forEach(item => {
                    pkgWeight += item.weight;
                    pkgVolume += (item.height * item.width * item.length);
                    maxHeight = Math.max(maxHeight, item.height);
                    maxWidth = Math.max(maxWidth, item.width);
                    maxLength = Math.max(maxLength, item.length);
                    pkgVal += (item.unitary_value || 0);
                });

                let finalHeight = maxHeight;
                const requiredArea = pkgVolume / finalHeight;
                const side = Math.sqrt(requiredArea);

                let finalWidth = Math.max(maxWidth, Math.ceil(side));
                let finalLength = Math.max(maxLength, Math.ceil(side));

                if (finalHeight > 94 || finalWidth > 94 || finalLength > 94 || (finalHeight + finalWidth + finalLength) > 195) {
                    const cubicSide = Math.ceil(Math.pow(pkgVolume, 1 / 3));
                    finalHeight = Math.max(maxHeight, cubicSide);
                    finalWidth = Math.max(maxWidth, cubicSide);
                    finalLength = Math.max(maxLength, cubicSide);
                }

                const pkgInsurance = totalUnitsVal > 0
                    ? Math.max(25.63, Number(((pkgVal / totalUnitsVal) * totalDeclaredValue).toFixed(2)))
                    : Math.max(25.63, Number((totalDeclaredValue / packageGroups.length).toFixed(2)));

                const mappedProduct = [{
                    quantity: 1,
                    weight: Math.max(0.1, Number(pkgWeight.toFixed(3))),
                    height: Math.ceil(Math.max(2, finalHeight)),
                    width: Math.ceil(Math.max(11, finalWidth)),
                    length: Math.ceil(Math.max(16, finalLength))
                }];

                const payload = {
                    from: { postal_code: originClean },
                    to: { postal_code: destClean },
                    services: "1,2,3,4,13,14,15,16,17,18,19,20,21,22,31",
                    options: {
                        own_hand: false,
                        receipt: false,
                        use_insurance_value: true,
                        insurance_value: pkgInsurance,
                        non_commercial: true
                    },
                    products: mappedProduct
                };

                const result = await callSuperFrete(`${BASE_URL_V0}/calculator`, 'POST', payload);
                if (result.ok && Array.isArray(result.data)) {
                    allPackageQuotes.push(result.data);
                } else if (result.data && !result.data.error) {
                    allPackageQuotes.push(Array.isArray(result.data) ? result.data : [result.data]);
                } else {
                    console.error(`[SuperFrete] Erro ao calcular pacote ${pIdx + 1}:`, result.data);
                    return new Response(JSON.stringify(result.data || { error: 'Falha no cálculo de frete para um dos pacotes' }), {
                        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                        status: 200
                    });
                }
            }

            // 4. Combine quotes across all packages by service ID
            // Price = soma dos preços de todos os pacotes
            // Delivery time = max(delivery_time dos pacotes)
            if (allPackageQuotes.length === 1) {
                return new Response(JSON.stringify(allPackageQuotes[0]), {
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                    status: 200
                });
            }

            const baseQuotes = allPackageQuotes[0];
            const combinedQuotes: any[] = [];

            baseQuotes.forEach(baseService => {
                const serviceId = baseService.id;
                let totalPrice = parseFloat(String(baseService.custom_price || baseService.price || '0').replace(/[^\d,.]/g, '').replace(',', '.')) || 0;
                let maxDeliveryTime = Number(baseService.delivery_time) || 0;
                let maxMinRange = baseService.delivery_range ? Number(baseService.delivery_range.min) || 0 : 0;
                let maxMaxRange = baseService.delivery_range ? Number(baseService.delivery_range.max) || 0 : 0;
                let allPackagesValid = true;

                for (let i = 1; i < allPackageQuotes.length; i++) {
                    const match = allPackageQuotes[i].find(s => s.id === serviceId);
                    if (!match || match.has_error || match.error) {
                        allPackagesValid = false;
                        break;
                    }
                    const matchPrice = parseFloat(String(match.custom_price || match.price || '0').replace(/[^\d,.]/g, '').replace(',', '.')) || 0;
                    totalPrice += matchPrice;
                    maxDeliveryTime = Math.max(maxDeliveryTime, Number(match.delivery_time) || 0);
                    if (match.delivery_range) {
                        maxMinRange = Math.max(maxMinRange, Number(match.delivery_range.min) || 0);
                        maxMaxRange = Math.max(maxMaxRange, Number(match.delivery_range.max) || 0);
                    }
                }

                if (allPackagesValid) {
                    const formattedPrice = totalPrice.toFixed(2);
                    combinedQuotes.push({
                        ...baseService,
                        price: formattedPrice,
                        custom_price: formattedPrice,
                        delivery_time: maxDeliveryTime,
                        custom_delivery_time: maxDeliveryTime,
                        delivery_range: baseService.delivery_range ? {
                            min: maxMinRange,
                            max: maxMaxRange
                        } : baseService.delivery_range,
                        custom_delivery_range: baseService.custom_delivery_range ? {
                            min: maxMinRange,
                            max: maxMaxRange
                        } : baseService.custom_delivery_range,
                        packages_count: packageGroups.length
                    });
                }
            });

            return new Response(JSON.stringify(combinedQuotes), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        } else if (action === 'add-to-cart') {
            const order = body.orderData || {};
            if (order.products && Array.isArray(order.products) && order.products.length > 0) {
                let declaredSum = calcSuperFreteDeclaredSum(order.products);

                if (declaredSum > 0 && declaredSum < 25.63) {
                    const sumCents = Math.round(declaredSum * 100);
                    const diffCents = 2563 - sumCents;
                    const firstQty = Number(order.products[0].quantity) || 1;
                    order.products[0].unitary_value = (Math.round(Number(order.products[0].unitary_value) * 100) + Math.ceil(diffCents / firstQty)) / 100;
                    declaredSum = calcSuperFreteDeclaredSum(order.products);
                }

                if (!order.options) {
                    order.options = {};
                }
                if (order.options.use_insurance_value !== false) {
                    order.options.use_insurance_value = true;
                    order.options.insurance_value = declaredSum;
                }
            }
            const result = await postCartWithInsuranceRetry(order);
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
            // options.insurance_value DEVE ser estritamente igual ao valor declarado calculado pela SuperFrete.
            if (order.products && Array.isArray(order.products) && order.products.length > 0) {
                let declaredSum = calcSuperFreteDeclaredSum(order.products);

                // SuperFrete exige valor declarado mínimo de R$ 25.63
                if (declaredSum > 0 && declaredSum < 25.63) {
                    const sumCents = Math.round(declaredSum * 100);
                    const diffCents = 2563 - sumCents;
                    const firstQty = Number(order.products[0].quantity) || 1;
                    order.products[0].unitary_value = (Math.round(Number(order.products[0].unitary_value) * 100) + Math.ceil(diffCents / firstQty)) / 100;
                    declaredSum = calcSuperFreteDeclaredSum(order.products);
                }

                if (!order.options) {
                    order.options = {};
                }
                if (order.options.use_insurance_value !== false) {
                    order.options.use_insurance_value = true;
                    order.options.insurance_value = declaredSum;
                }
            }

            // 1. Add to cart (with automatic retry if SuperFrete reports an insurance_value rounding discrepancy)
            const cartRes = await postCartWithInsuranceRetry(order);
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

            // 3. Polling for PDF/Info (Maximum 5 attempts, wait for tracking + released URL)
            console.log("[SuperFrete] Polling for final info...");
            let finalInfo = checkoutRes.data;
            let attempts = 0;
            const maxAttempts = 5;

            while (attempts < maxAttempts) {
                const infoRes = await callSuperFrete(`${BASE_URL_V0}/order/info/${labelId}`, 'GET');
                if (infoRes.ok) {
                    const hasUrl = Boolean(infoRes.data.print?.url || infoRes.data.receipt?.url);
                    const hasTracking = Boolean(infoRes.data.tracking || infoRes.data.tracking_code);
                    const isReleased = infoRes.data.status === 'released' || infoRes.data.status === 'posted';
                    if (hasUrl || hasTracking) {
                        finalInfo = infoRes.data;
                    }
                    if (hasUrl && (hasTracking || isReleased)) {
                        break;
                    }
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
