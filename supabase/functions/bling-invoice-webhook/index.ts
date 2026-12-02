import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-tenant-id',
};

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

async function fetchBlingJson(supabase: any, config: any, url: string, accessToken: string): Promise<{ data: any; token: string }> {
    let token = accessToken;
    let res = await fetch(url, { headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' } });
    if (res.status === 401 && config.refresh_token) {
        token = await refreshBlingToken(supabase, config);
        res = await fetch(url, { headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' } });
    }
    if (!res.ok) {
        throw new Error(`Bling API ${res.status}: ${await res.text()}`);
    }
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
        console.log('[Bling NF-e Webhook] Event:', payload?.event, 'Tenant:', urlTenantId);

        const event = String(payload?.event || '').toLowerCase();
        const data = payload?.data;

        const isInvoiceEvent = event.includes('nfe') || event.includes('invoice');
        if (!isInvoiceEvent || !data) {
            return new Response(JSON.stringify({ success: true, message: 'Event ignored' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        const nfeId = data.id ? String(data.id) : null;
        let orderId: string | null = data.numeroLoja || data.numeroPedidoLoja || null;
        let situacao: number = Number(data.situacao || 0);
        let linkPDF: string | null = data.linkPDF || data.linkDanfe || null;
        let linkXML: string | null = data.xml || data.linkXml || null;
        let chaveAcesso: string | null = data.chaveAcesso || null;
        let numero: string | null = data.numero ? String(data.numero) : null;
        let serie: string | null = data.serie ? String(data.serie) : null;
        let dataEmissao: string | null = data.dataEmissao || null;
        let blingOrderId: string | null = data.pedidoVenda?.id ? String(data.pedidoVenda.id) : null;

        // Bling V3 webhooks usually send minimal payload (just id & situacao) -> fetch full NF-e details via API
        if (nfeId && (!linkPDF || !orderId || !chaveAcesso)) {
            let cfgQuery = supabase.from('bling_config').select('*').eq('enabled', true);
            if (urlTenantId) cfgQuery = cfgQuery.eq('tenant_id', urlTenantId);
            const { data: config } = await cfgQuery.limit(1).maybeSingle();

            if (config?.access_token) {
                try {
                    const token = await getValidBlingToken(supabase, config);
                    const { data: nfeDetail, token: nextToken } = await fetchBlingJson(
                        supabase,
                        config,
                        `https://www.bling.com.br/Api/v3/nfe/${encodeURIComponent(nfeId)}`,
                        token
                    );

                    if (nfeDetail) {
                        situacao = Number(nfeDetail.situacao ?? situacao);
                        linkPDF = nfeDetail.linkPDF || nfeDetail.linkDanfe || linkPDF;
                        linkXML = nfeDetail.xml || nfeDetail.linkXml || linkXML;
                        chaveAcesso = nfeDetail.chaveAcesso || chaveAcesso;
                        numero = nfeDetail.numero ? String(nfeDetail.numero) : numero;
                        serie = nfeDetail.serie ? String(nfeDetail.serie) : serie;
                        dataEmissao = nfeDetail.dataEmissao || dataEmissao;
                        orderId = nfeDetail.numeroPedidoLoja || nfeDetail.numeroLoja || orderId;
                        blingOrderId = nfeDetail.pedidoVenda?.id ? String(nfeDetail.pedidoVenda.id) : blingOrderId;

                        // If Bling NF-e didn't directly carry numeroPedidoLoja, look up via bling_order_queue
                        if (!orderId && blingOrderId) {
                            const { data: qRow } = await supabase
                                .from('bling_order_queue')
                                .select('order_id')
                                .eq('bling_order_id', blingOrderId)
                                .limit(1)
                                .maybeSingle();
                            if (qRow?.order_id) orderId = qRow.order_id;
                        }

                        // Last resort: fetch the Bling sales order to read numeroLoja
                        if (!orderId && blingOrderId) {
                            try {
                                const { data: saleOrder } = await fetchBlingJson(
                                    supabase,
                                    config,
                                    `https://www.bling.com.br/Api/v3/pedidos/vendas/${encodeURIComponent(blingOrderId)}`,
                                    nextToken
                                );
                                if (saleOrder?.numeroLoja) orderId = String(saleOrder.numeroLoja);
                            } catch (_saleErr) { }
                        }
                    }
                } catch (apiErr: any) {
                    console.warn('[Bling NF-e Webhook] API detail lookup failed:', apiErr?.message);
                }
            }
        }

        // Bling V3: situacao 5 = Autorizada, 6 = Emitida DANFE (also accept if linkPDF or chaveAcesso already present)
        const isAuthorized = situacao === 5 || situacao === 6 || Boolean(linkPDF && chaveAcesso);

        if (orderId && isAuthorized && (linkPDF || linkXML || chaveAcesso)) {
            const updatePayload: Record<string, any> = {
                updated_at: new Date().toISOString()
            };
            if (linkPDF) updatePayload.invoice_url = linkPDF;
            if (linkXML) updatePayload.invoice_xml_url = linkXML;
            if (chaveAcesso) updatePayload.invoice_key = chaveAcesso;
            if (numero) updatePayload.invoice_number = numero;
            if (serie) updatePayload.invoice_series = serie;
            if (nfeId) updatePayload.invoice_bling_id = nfeId;
            if (dataEmissao) {
                const parsed = new Date(dataEmissao);
                if (!isNaN(parsed.getTime())) updatePayload.invoice_issued_at = parsed.toISOString();
            }

            let upd = supabase.from('orders').update(updatePayload).eq('id', orderId);
            if (urlTenantId) upd = upd.eq('tenant_id', urlTenantId);
            const { error: updateError } = await upd;
            if (updateError) throw updateError;

            console.log(`[Bling NF-e Webhook] NF-e #${numero || nfeId} salva no pedido ${orderId}`);
            return new Response(JSON.stringify({
                success: true,
                orderId,
                invoiceNumber: numero,
                invoiceKey: chaveAcesso,
                hasPdf: Boolean(linkPDF),
                hasXml: Boolean(linkXML)
            }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        return new Response(JSON.stringify({
            success: true,
            message: 'NF-e ainda não autorizada ou pedido não identificado',
            orderId,
            situacao
        }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    } catch (err: any) {
        console.error('[Bling NF-e Webhook] Erro:', err?.message);
        return new Response(JSON.stringify({ error: err?.message || 'Erro no webhook de NF-e' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
    }
});
