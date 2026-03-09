import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const delay = (ms: number) => new Promise(res => setTimeout(res, ms));

serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

    try {
        const supabase = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        );

        const { data: config, error: configError } = await supabase
            .from('bling_config').select('*').eq('id', 'default').single();

        if (configError || !config || !config.enabled) throw new Error('Bling integration disabled or not configured.');
        const BLING_API_KEY = config.access_token;
        if (!BLING_API_KEY) throw new Error('Bling access token missing.');

        console.log('[Sync V26] Início do processamento...');

        const { data: queueItems, error: queryError } = await supabase
            .from('bling_order_queue')
            .select(`
        id, order_id, attempts, status,
        orders!bling_order_queue_order_id_fkey (
          id, total, shipping_cost, discount_applied, created_at,
          customer:users!orders_customer_id_fkey (id, name, cpf, rg, email, phone, address),
          order_items (
            quantity, price, selected_variation, selected_size,
            product:products (sku, name, variation_skus)
          )
        )
      `)
            .eq('status', 'pending')
            .order('updated_at', { ascending: true })
            .limit(5);

        if (queryError) throw queryError;

        console.log(`[Sync V26] Itens na fila: ${queueItems?.length || 0}`);

        let processedCount = 0;

        for (const item of queueItems || []) {
            const orderRaw = (item as any).orders;
            const order = Array.isArray(orderRaw) ? orderRaw[0] : orderRaw;

            if (!order) {
                console.warn(`[Sync V26] Pedido ${item.order_id} ignorado (join null).`);
                continue;
            }

            console.log(`[Sync V26] Processando: ${order.id}`);

            try {
                const customer = order.customer || {};
                const cpfDigits = (customer.cpf || '').replace(/\D/g, '');
                const name = (customer.name || 'Cliente Onbio').trim();
                const addr = customer.address || {};
                let contactId = null;

                if (!cpfDigits) throw new Error('ORD_ERR: CPF ausente');

                // 1. Search Contact by CPF
                const searchRes = await fetch(`https://www.bling.com.br/Api/v3/contatos?numeroDocumento=${cpfDigits}`, {
                    headers: { 'Authorization': `Bearer ${BLING_API_KEY}` }
                });
                if (searchRes.status === 401) throw new Error('BLING_401: Token expirado');
                const searchData = await searchRes.json();
                if (searchRes.ok && searchData.data && searchData.data.length > 0) {
                    contactId = searchData.data[0].id;
                }

                // 2. Create Contact with full customer data
                if (!contactId) {
                    const isPJ = cpfDigits.length === 14;
                    const contactPayload: any = {
                        nome: name, tipo: isPJ ? 'J' : 'F', numeroDocumento: cpfDigits,
                        email: customer.email || '', telefone: customer.phone || '',
                        situacao: 'A', indicadorIe: 9
                    };
                    if (customer.rg) contactPayload.rg = customer.rg;
                    if (addr.street || addr.city) {
                        contactPayload.endereco = {
                            geral: {
                                endereco: addr.street || '', numero: addr.number || 'S/N',
                                bairro: addr.neighborhood || '', municipio: addr.city || '',
                                uf: addr.state || '', cep: (addr.zipCode || '').replace(/\D/g, ''),
                                complemento: addr.complement || ''
                            }
                        };
                    }
                    const createRes = await fetch('https://www.bling.com.br/Api/v3/contatos', {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${BLING_API_KEY}`, 'Content-Type': 'application/json' },
                        body: JSON.stringify(contactPayload)
                    });
                    const createData = await createRes.json();
                    if (createRes.ok) { contactId = createData.data?.id; }
                    else { throw new Error(`CONT_ERR: ${JSON.stringify(createData)}`); }
                }

                // 3. Build sale items - look up each product in Bling by SKU to get its Bling ID
                const orderItems = order.order_items || [];
                const saleItems = [];

                for (const it of orderItems) {
                    // Resolve variation SKU
                    let itemSku = it.product?.sku || '';
                    const variationSkus = it.product?.variation_skus;
                    if (variationSkus && typeof variationSkus === 'object') {
                        if (it.selected_size && variationSkus[it.selected_size]) {
                            itemSku = variationSkus[it.selected_size];
                        } else if (it.selected_variation && variationSkus[it.selected_variation]) {
                            itemSku = variationSkus[it.selected_variation];
                        }
                    }

                    // Search for product in Bling by code/SKU
                    let blingProductId = null;
                    if (itemSku) {
                        const prodSearch = await fetch(`https://www.bling.com.br/Api/v3/produtos?codigo=${encodeURIComponent(itemSku)}`, {
                            headers: { 'Authorization': `Bearer ${BLING_API_KEY}` }
                        });
                        const prodData = await prodSearch.json();
                        if (prodSearch.ok && prodData.data && prodData.data.length > 0) {
                            blingProductId = prodData.data[0].id;
                        }
                    }

                    const saleItem: any = {
                        quantidade: Number(it.quantity),
                        valor: Number(Number(it.price).toFixed(2))
                    };

                    if (blingProductId) {
                        // Use Bling product ID (existing product)
                        saleItem.produto = { id: Number(blingProductId) };
                    } else {
                        // Fallback: use codigo + descricao for new products
                        saleItem.codigo = itemSku || 'SEM-SKU';
                        saleItem.descricao = it.product?.name || 'Produto Onbio';
                    }

                    saleItems.push(saleItem);
                }

                const sumItems = orderItems.reduce((sum: number, it: any) => sum + (Number(it.price) * Number(it.quantity)), 0);
                const shipping = Number(order.shipping_cost || 0);
                const discountValue = Math.max(0, (sumItems + shipping) - Number(order.total));

                const salePayload: any = {
                    data: new Date(order.created_at).toISOString().split('T')[0],
                    contato: { id: Number(contactId) },
                    itens: saleItems,
                    parcelas: [{
                        dataVencimento: new Date().toISOString().split('T')[0],
                        valor: Number(Number(order.total).toFixed(2))
                    }],
                    transporte: { frete: Number(shipping.toFixed(2)) },
                    observacoes: `Onbio: ${order.id}`
                };

                if (discountValue > 0.01) {
                    salePayload.desconto = { valor: Number(discountValue.toFixed(2)), unidade: 'REAL' };
                }

                const saleRes = await fetch('https://www.bling.com.br/Api/v3/pedidos/vendas', {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${BLING_API_KEY}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify(salePayload)
                });

                const saleResult = await saleRes.json();
                if (saleRes.ok) {
                    await supabase.from('bling_order_queue').update({
                        status: 'success', bling_order_id: saleResult.data?.id?.toString(),
                        last_error: null, updated_at: new Date().toISOString()
                    }).eq('id', item.id);
                    processedCount++;
                } else {
                    throw new Error(`SALE_ERR: ${JSON.stringify(saleResult)}`);
                }

            } catch (err: any) {
                console.error(`[Sync V26] Erro ${item.order_id}:`, err.message);
                await supabase.from('bling_order_queue').update({
                    attempts: item.attempts + 1,
                    status: item.attempts + 1 >= 10 ? 'error' : 'pending',
                    last_error: err.message.substring(0, 900),
                    updated_at: new Date().toISOString()
                }).eq('id', item.id);
            }
            await delay(500);
        }

        return new Response(JSON.stringify({ success: true, processed: processedCount }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });

    } catch (err: any) {
        return new Response(JSON.stringify({ error: err.message }), { status: 400, headers: corsHeaders });
    }
});
