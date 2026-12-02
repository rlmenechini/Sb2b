import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-tenant-id',
};

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function refreshBlingToken(supabase: any, config: any): Promise<string> {
    if (!config.client_id || !config.client_secret || !config.refresh_token) {
        throw new Error('Credenciais OAuth do Bling incompletas para refresh.');
    }
    const credentials = btoa(`${config.client_id}:${config.client_secret}`);
    const tokenRes = await fetch('https://www.bling.com.br/Api/v3/oauth/token', {
        method: 'POST',
        headers: {
            'Authorization': `Basic ${credentials}`,
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': '1.0'
        },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(config.refresh_token)}`
    });
    if (!tokenRes.ok) {
        throw new Error(`Bling OAuth Refresh Error (${tokenRes.status}): ${await tokenRes.text()}`);
    }
    const tokenData = await tokenRes.json();
    await supabase.from('bling_config').update({
        access_token: tokenData.access_token,
        refresh_token: tokenData.refresh_token,
        expires_in: tokenData.expires_in,
        token_updated_at: new Date().toISOString()
    }).eq('id', config.id);

    return tokenData.access_token;
}

async function getValidBlingToken(supabase: any, config: any): Promise<string> {
    const tokenDate = config.token_updated_at ? new Date(config.token_updated_at).getTime() : 0;
    const expiresMs = (Number(config.expires_in) || 21600) * 1000;
    const isExpired = !config.access_token || (tokenDate + expiresMs - 5 * 60 * 1000) < Date.now();
    if (isExpired && config.refresh_token) {
        return await refreshBlingToken(supabase, config);
    }
    return config.access_token;
}

async function fetchBlingJson(supabase: any, config: any, url: string, accessToken: string): Promise<{ data: any; token: string; status: number }> {
    let token = accessToken;
    let res = await fetch(url, { headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' } });
    if (res.status === 401 && config.refresh_token) {
        token = await refreshBlingToken(supabase, config);
        res = await fetch(url, { headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' } });
    }
    if (!res.ok) {
        return { data: null, token, status: res.status };
    }
    const json = await res.json();
    return { data: json?.data ?? json, token, status: res.status };
}

serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

    try {
        const supabase = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        );

        let body: any = {};
        try { body = await req.json(); } catch (_e) { }

        const filterTenantId: string | null = req.headers.get('x-tenant-id') || body.tenantId || null;
        const filterOrderId: string | null = body.orderId || null;
        const limit = Math.min(Math.max(Number(body.limit) || 25, 1), 60);

        // Load enabled Bling configs (scoped by tenant if provided)
        let cfgQuery = supabase
            .from('bling_config')
            .select('*')
            .eq('enabled', true)
            .not('access_token', 'is', null);

        if (filterTenantId) cfgQuery = cfgQuery.eq('tenant_id', filterTenantId);

        const { data: configs, error: cfgErr } = await cfgQuery;
        if (cfgErr) throw cfgErr;

        if (!configs || configs.length === 0) {
            return new Response(JSON.stringify({
                checked: 0,
                updated: 0,
                waiting: 0,
                skipped: 0,
                message: 'Integração Bling não habilitada ou não conectada para esta empresa.'
            }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        let checked = 0;
        let updated = 0;
        let waiting = 0;
        let skipped = 0;
        const errors: string[] = [];

        for (const config of configs) {
            const tenantId = config.tenant_id;
            let accessToken: string;
            try {
                accessToken = await getValidBlingToken(supabase, config);
            } catch (tokErr: any) {
                errors.push(`Tenant ${tenantId}: ${tokErr?.message}`);
                continue;
            }

            // Find orders for this tenant that need NF-e sync
            let ordersQuery = supabase
                .from('orders')
                .select('id, status, invoice_url, invoice_bling_id')
                .eq('tenant_id', tenantId)
                .order('created_at', { ascending: false })
                .limit(limit);

            if (filterOrderId) {
                ordersQuery = ordersQuery.eq('id', filterOrderId);
            } else {
                const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
                ordersQuery = ordersQuery
                    .is('invoice_url', null)
                    .in('status', ['APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'SHIPPED', 'DELIVERED'])
                    .gte('created_at', thirtyDaysAgo);
            }

            const { data: orders, error: ordErr } = await ordersQuery;
            if (ordErr) {
                errors.push(`Tenant ${tenantId} query: ${ordErr.message}`);
                continue;
            }
            if (!orders || orders.length === 0) continue;

            // Load bling_order_id mappings from bling_order_queue for these orders
            const orderIds = orders.map((o: any) => o.id);
            const { data: queueRows } = await supabase
                .from('bling_order_queue')
                .select('order_id, bling_order_id')
                .in('order_id', orderIds)
                .not('bling_order_id', 'is', null);

            const blingIdByOrder = new Map<string, string>();
            (queueRows || []).forEach((q: any) => {
                if (q.order_id && q.bling_order_id) blingIdByOrder.set(q.order_id, String(q.bling_order_id));
            });

            for (const order of orders) {
                checked++;
                try {
                    let nfeId: string | null = order.invoice_bling_id || null;
                    let blingOrderId = blingIdByOrder.get(order.id) || null;

                    // 1. If we don't have bling_order_id yet, search Bling sales orders by numeroLoja
                    if (!nfeId && !blingOrderId) {
                        const searchRes = await fetchBlingJson(
                            supabase,
                            config,
                            `https://www.bling.com.br/Api/v3/pedidos/vendas?numeroLoja=${encodeURIComponent(order.id)}`,
                            accessToken
                        );
                        accessToken = searchRes.token;
                        await delay(350);

                        const foundOrder = Array.isArray(searchRes.data) ? searchRes.data[0] : null;
                        if (foundOrder?.id) {
                            blingOrderId = String(foundOrder.id);
                        }
                    }

                    // 2. Fetch Bling sales order detail to extract notaFiscal.id
                    if (!nfeId && blingOrderId) {
                        const saleRes = await fetchBlingJson(
                            supabase,
                            config,
                            `https://www.bling.com.br/Api/v3/pedidos/vendas/${encodeURIComponent(blingOrderId)}`,
                            accessToken
                        );
                        accessToken = saleRes.token;
                        await delay(350);

                        const nfRef = saleRes.data?.notaFiscal?.id;
                        if (nfRef && Number(nfRef) > 0) {
                            nfeId = String(nfRef);
                        }
                    }

                    if (!nfeId) {
                        waiting++;
                        continue;
                    }

                    // 3. Fetch full NF-e record from Bling V3 API
                    const nfeRes = await fetchBlingJson(
                        supabase,
                        config,
                        `https://www.bling.com.br/Api/v3/nfe/${encodeURIComponent(nfeId)}`,
                        accessToken
                    );
                    accessToken = nfeRes.token;
                    await delay(350);

                    const nfe = nfeRes.data;
                    if (!nfe) {
                        waiting++;
                        continue;
                    }

                    const situacao = Number(nfe.situacao || 0);
                    const linkPDF = nfe.linkPDF || nfe.linkDanfe || null;
                    const linkXML = nfe.xml || nfe.linkXml || null;
                    const chaveAcesso = nfe.chaveAcesso || null;
                    const numero = nfe.numero ? String(nfe.numero) : null;
                    const serie = nfe.serie ? String(nfe.serie) : null;
                    const dataEmissao = nfe.dataEmissao || null;

                    // Bling V3: 5 = Autorizada, 6 = Emitida DANFE
                    const isAuthorized = situacao === 5 || situacao === 6 || Boolean(linkPDF && chaveAcesso);
                    if (!isAuthorized || (!linkPDF && !linkXML && !chaveAcesso)) {
                        waiting++;
                        continue;
                    }

                    const updatePayload: Record<string, any> = {
                        invoice_bling_id: nfeId,
                        updated_at: new Date().toISOString()
                    };
                    if (linkPDF) updatePayload.invoice_url = linkPDF;
                    if (linkXML) updatePayload.invoice_xml_url = linkXML;
                    if (chaveAcesso) updatePayload.invoice_key = chaveAcesso;
                    if (numero) updatePayload.invoice_number = numero;
                    if (serie) updatePayload.invoice_series = serie;
                    if (dataEmissao) {
                        const dt = new Date(dataEmissao);
                        if (!isNaN(dt.getTime())) updatePayload.invoice_issued_at = dt.toISOString();
                    }

                    const { error: updErr } = await supabase
                        .from('orders')
                        .update(updatePayload)
                        .eq('id', order.id);

                    if (updErr) {
                        errors.push(`Order ${order.id}: ${updErr.message}`);
                    } else {
                        updated++;
                    }
                } catch (itemErr: any) {
                    errors.push(`Order ${order.id}: ${itemErr?.message || 'Erro'}`);
                }
            }
        }

        return new Response(JSON.stringify({
            checked,
            updated,
            waiting,
            skipped,
            errors
        }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200
        });
    } catch (err: any) {
        console.error('[Bling Sync Invoices] Fatal:', err?.message);
        return new Response(JSON.stringify({ error: err?.message || 'Erro ao sincronizar NF-e com o Bling' }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
    }
});
