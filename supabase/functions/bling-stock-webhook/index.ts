import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-tenant-id',
};

async function refreshBlingToken(supabase: any, config: any): Promise<string> {
    if (!config.client_id || !config.client_secret || !config.refresh_token) {
        throw new Error('Credenciais OAuth do Bling incompletas.');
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

async function fetchBlingJson(supabase: any, config: any, url: string, accessToken: string): Promise<{ data: any; token: string }> {
    let token = accessToken;
    let res = await fetch(url, { headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' } });
    if (res.status === 401 && config.refresh_token) {
        token = await refreshBlingToken(supabase, config);
        res = await fetch(url, { headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' } });
    }
    if (!res.ok) throw new Error(`Bling API ${res.status}: ${await res.text()}`);
    const json = await res.json();
    return { data: json?.data ?? json, token };
}

serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method === 'GET' || req.method === 'HEAD') return new Response('ok', { headers: corsHeaders });

    try {
        const supabase = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        );

        const url = new URL(req.url);
        const urlTenantId = url.searchParams.get('tenant_id') || req.headers.get('x-tenant-id') || null;

        const payload = await req.json();
        const event = String(payload?.event || '').toLowerCase();
        const data = payload?.data;

        if (!event.includes('stock') && !event.includes('estoque')) {
            return new Response(JSON.stringify({ success: true, message: 'Event ignored' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        const blingProductId = Number(data?.produto?.id || data?.idProduto || 0);
        let sku: string | null = data?.produto?.codigo ? String(data.produto.codigo).trim() : null;
        let saldoVirtual: number | null = data?.saldoVirtualTotal !== undefined ? Number(data.saldoVirtualTotal) : null;

        // Fetch Bling config for this tenant to look up SKU / saldoVirtualTotal if missing in webhook payload
        let cfgQuery = supabase.from('bling_config').select('*').eq('enabled', true);
        if (urlTenantId) cfgQuery = cfgQuery.eq('tenant_id', urlTenantId);
        const { data: config } = await cfgQuery.limit(1).maybeSingle();

        if (!config) {
            return new Response(JSON.stringify({ success: false, message: 'Bling config not found' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        const tenantId = urlTenantId || config.tenant_id;

        if (blingProductId > 0 && (!sku || saldoVirtual === null) && config.access_token) {
            let token = await getValidBlingToken(supabase, config);

            if (!sku) {
                const prodRes = await fetchBlingJson(supabase, config, `https://www.bling.com.br/Api/v3/produtos/${blingProductId}`, token);
                token = prodRes.token;
                if (prodRes.data?.codigo) sku = String(prodRes.data.codigo).trim();
            }

            if (saldoVirtual === null) {
                const balRes = await fetchBlingJson(supabase, config, `https://www.bling.com.br/Api/v3/estoques/saldos?idsProdutos[]=${blingProductId}`, token);
                const first = Array.isArray(balRes.data) ? balRes.data[0] : balRes.data;
                if (first) {
                    saldoVirtual = Number(first.saldoVirtualTotal ?? first.saldoFisicoTotal ?? 0);
                }
            }
        }

        if (!sku || saldoVirtual === null || isNaN(saldoVirtual)) {
            return new Response(JSON.stringify({ success: true, message: 'SKU ou saldoVirtualTotal indisponível', blingProductId }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        const safeQty = Math.max(0, Math.floor(saldoVirtual));
        const skuLower = sku.toLowerCase();

        // Update matching simple products AND variation products for this tenant
        const { data: tenantProducts } = await supabase
            .from('products')
            .select('id, sku, stock, variation_skus, variation_stock, track_stock')
            .eq('tenant_id', tenantId);

        let updatedCount = 0;
        for (const p of (tenantProducts || [])) {
            if (p.track_stock === false) continue;

            const vSkus = p.variation_skus && typeof p.variation_skus === 'object' ? p.variation_skus : null;
            let matchedVariation = false;
            if (vSkus) {
                const updatedVarStock: Record<string, number> = { ...(p.variation_stock || {}) };
                for (const [sizeKey, rawSku] of Object.entries(vSkus)) {
                    if (String(rawSku || '').trim().toLowerCase() === skuLower) {
                        updatedVarStock[sizeKey] = safeQty;
                        matchedVariation = true;
                    }
                }
                if (matchedVariation) {
                    const totalStock = Object.values(updatedVarStock).reduce((s, v) => s + (Number(v) || 0), 0);
                    await supabase.from('products').update({
                        variation_stock: updatedVarStock,
                        stock: totalStock,
                        updated_at: new Date().toISOString()
                    }).eq('id', p.id);
                    updatedCount++;
                    continue;
                }
            }

            if (p.sku && String(p.sku).trim().toLowerCase() === skuLower) {
                await supabase.from('products').update({
                    stock: safeQty,
                    updated_at: new Date().toISOString()
                }).eq('id', p.id);
                updatedCount++;
            }
        }

        return new Response(JSON.stringify({
            success: true,
            sku,
            saldoVirtualTotal: safeQty,
            updatedProducts: updatedCount
        }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    } catch (err: any) {
        console.error('[Bling Stock Webhook] Erro:', err?.message);
        return new Response(JSON.stringify({ error: err?.message || 'Erro no webhook de estoque' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
    }
});
