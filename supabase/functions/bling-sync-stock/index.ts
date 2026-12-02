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
                skusChecked: 0,
                productsUpdated: 0,
                unchanged: 0,
                notFoundInBling: 0,
                message: 'Integração Bling não habilitada ou não conectada para esta empresa.'
            }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        let totalSkusChecked = 0;
        let totalProductsUpdated = 0;
        let totalUnchanged = 0;
        let totalNotFound = 0;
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

            // 1. Load all stock-tracked products for this tenant
            const { data: products, error: prodErr } = await supabase
                .from('products')
                .select('id, sku, stock, sizes, variation_skus, variation_stock, track_stock')
                .eq('tenant_id', tenantId);

            if (prodErr) {
                errors.push(`Tenant ${tenantId} products: ${prodErr.message}`);
                continue;
            }

            const trackedProducts = (products || []).filter((p: any) => p.track_stock !== false);

            // Build unique SKU set (original case for query + lower-case lookup)
            const skuListMap = new Map<string, string>(); // lower -> original
            for (const p of trackedProducts) {
                const vSkus = p.variation_skus && typeof p.variation_skus === 'object' ? p.variation_skus : null;
                const hasVariationSkus = vSkus && Object.values(vSkus).some((v: any) => typeof v === 'string' && v.trim() !== '');

                if (hasVariationSkus) {
                    for (const rawSku of Object.values(vSkus)) {
                        const trimmed = String(rawSku || '').trim();
                        if (trimmed) skuListMap.set(trimmed.toLowerCase(), trimmed);
                    }
                } else if (p.sku && String(p.sku).trim()) {
                    const trimmed = String(p.sku).trim();
                    skuListMap.set(trimmed.toLowerCase(), trimmed);
                }
            }

            const allSkus = Array.from(skuListMap.values());
            if (allSkus.length === 0) {
                await supabase.from('bling_config').update({
                    stock_last_synced_at: new Date().toISOString(),
                    stock_sync_summary: { skusChecked: 0, productsUpdated: 0, unchanged: 0, notFoundInBling: 0 }
                }).eq('id', config.id);
                continue;
            }

            // 2. Resolve Bling Product IDs in batches of 20 SKUs via /Api/v3/produtos?codigos[]=...
            const blingIdBySkuLower = new Map<string, number>();
            const skuLowerByBlingId = new Map<number, string>();

            for (let i = 0; i < allSkus.length; i += 20) {
                const batch = allSkus.slice(i, i + 20);
                const params = batch.map(sku => `codigos[]=${encodeURIComponent(sku)}`).join('&');
                const prodRes = await fetchBlingJson(
                    supabase,
                    config,
                    `https://www.bling.com.br/Api/v3/produtos?${params}&limite=100`,
                    accessToken
                );
                accessToken = prodRes.token;
                await delay(350);

                if (Array.isArray(prodRes.data)) {
                    for (const bp of prodRes.data) {
                        const code = String(bp?.codigo || '').trim().toLowerCase();
                        const bpId = Number(bp?.id);
                        if (code && bpId > 0) {
                            blingIdBySkuLower.set(code, bpId);
                            skuLowerByBlingId.set(bpId, code);
                        }
                    }
                }
            }

            // 3. Query virtual stock balances in batches of 50 Bling IDs via /Api/v3/estoques/saldos
            const stockBySkuLower = new Map<string, number>();
            const blingIds = Array.from(skuLowerByBlingId.keys());

            for (let i = 0; i < blingIds.length; i += 50) {
                const batchIds = blingIds.slice(i, i + 50);
                const params = batchIds.map(id => `idsProdutos[]=${id}`).join('&');
                const stockRes = await fetchBlingJson(
                    supabase,
                    config,
                    `https://www.bling.com.br/Api/v3/estoques/saldos?${params}`,
                    accessToken
                );
                accessToken = stockRes.token;
                await delay(350);

                if (Array.isArray(stockRes.data)) {
                    for (const entry of stockRes.data) {
                        const bpId = Number(entry?.produto?.id);
                        const skuLower = skuLowerByBlingId.get(bpId);
                        if (!skuLower) continue;
                        // Saldo Virtual Total (discounts open/reserved Bling orders to avoid overselling)
                        const rawVirtual = entry?.saldoVirtualTotal ?? entry?.saldoFisicoTotal ?? 0;
                        const safeQty = Math.max(0, Math.floor(Number(rawVirtual) || 0));
                        stockBySkuLower.set(skuLower, safeQty);
                    }
                }
            }

            // 4. Diff and update local products (only write rows whose stock changed)
            let tenantUpdated = 0;
            let tenantUnchanged = 0;
            let tenantNotFound = allSkus.length - stockBySkuLower.size;

            for (const p of trackedProducts) {
                const vSkus = p.variation_skus && typeof p.variation_skus === 'object' ? p.variation_skus : null;
                const hasVariationSkus = vSkus && Object.values(vSkus).some((v: any) => typeof v === 'string' && v.trim() !== '');

                if (hasVariationSkus) {
                    const currentVarStock: Record<string, number> = { ...(p.variation_stock || {}) };
                    let anyVarMatched = false;
                    let anyVarChanged = false;

                    for (const [sizeKey, rawSku] of Object.entries(vSkus)) {
                        const skuLower = String(rawSku || '').trim().toLowerCase();
                        if (!skuLower || !stockBySkuLower.has(skuLower)) continue;
                        anyVarMatched = true;
                        const newQty = stockBySkuLower.get(skuLower)!;
                        if (Number(currentVarStock[sizeKey]) !== newQty) {
                            currentVarStock[sizeKey] = newQty;
                            anyVarChanged = true;
                        }
                    }

                    if (!anyVarMatched) continue;

                    const summedTotal = Object.values(currentVarStock).reduce((sum, val) => sum + (Number(val) || 0), 0);
                    if (anyVarChanged || Number(p.stock) !== summedTotal) {
                        const { error: updErr } = await supabase
                            .from('products')
                            .update({
                                variation_stock: currentVarStock,
                                stock: summedTotal,
                                updated_at: new Date().toISOString()
                            })
                            .eq('id', p.id);
                        if (updErr) errors.push(`Product ${p.id}: ${updErr.message}`);
                        else tenantUpdated++;
                    } else {
                        tenantUnchanged++;
                    }
                } else if (p.sku && String(p.sku).trim()) {
                    const skuLower = String(p.sku).trim().toLowerCase();
                    if (!stockBySkuLower.has(skuLower)) continue;
                    const newQty = stockBySkuLower.get(skuLower)!;
                    if (Number(p.stock) !== newQty) {
                        const { error: updErr } = await supabase
                            .from('products')
                            .update({
                                stock: newQty,
                                updated_at: new Date().toISOString()
                            })
                            .eq('id', p.id);
                        if (updErr) errors.push(`Product ${p.id}: ${updErr.message}`);
                        else tenantUpdated++;
                    } else {
                        tenantUnchanged++;
                    }
                }
            }

            const tenantSummary = {
                skusChecked: allSkus.length,
                productsUpdated: tenantUpdated,
                unchanged: tenantUnchanged,
                notFoundInBling: Math.max(0, tenantNotFound)
            };

            await supabase.from('bling_config').update({
                stock_last_synced_at: new Date().toISOString(),
                stock_sync_summary: tenantSummary
            }).eq('id', config.id);

            totalSkusChecked += tenantSummary.skusChecked;
            totalProductsUpdated += tenantSummary.productsUpdated;
            totalUnchanged += tenantSummary.unchanged;
            totalNotFound += tenantSummary.notFoundInBling;
        }

        return new Response(JSON.stringify({
            skusChecked: totalSkusChecked,
            productsUpdated: totalProductsUpdated,
            unchanged: totalUnchanged,
            notFoundInBling: totalNotFound,
            errors
        }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200
        });
    } catch (err: any) {
        console.error('[Bling Sync Stock] Fatal:', err?.message);
        return new Response(JSON.stringify({ error: err?.message || 'Erro ao sincronizar estoque com o Bling' }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
    }
});
