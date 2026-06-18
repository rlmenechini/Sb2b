import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Status hierarchy to prevent regressions
const STATUS_RANK: Record<string, number> = {
    'PENDING': 0, 'APPROVED': 1, 'LABEL_GENERATED': 2,
    'SHIPPED': 3, 'DELIVERED': 4, 'CANCELLED': 5
};

function mapSuperFreteStatus(rawStatus: string): 'DELIVERED' | 'SHIPPED' | null {
    const s = rawStatus.toLowerCase().trim();
    const deliveredKeywords = ['entregue', 'delivered', 'retirado', 'objeto entregue', 'delivery_done'];
    const shippedKeywords = ['postado', 'posted', 'trânsito', 'transito', 'transit', 'saiu para', 'out_for_delivery', 'transferência', 'transferencia', 'encaminhado', 'forwarded', 'recebido', 'conferido'];
    if (deliveredKeywords.some(k => s.includes(k))) return 'DELIVERED';
    if (shippedKeywords.some(k => s.includes(k))) return 'SHIPPED';
    return null;
}

async function callSuperFrete(endpoint: string, token: string) {
    try {
        const res = await fetch(endpoint, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Accept': 'application/json',
                'User-Agent': 'Onbio App (integracao@onbio.eco.br)'
            }
        });
        if (!res.ok) return null;
        return await res.json();
    } catch { return null; }
}

async function checkBrasilAPI(trackingCode: string): Promise<string | null> {
    try {
        const res = await fetch(`https://brasilapi.com.br/api/rastreio/v1/${trackingCode}`);
        if (!res.ok) return null;
        const data = await res.json();
        if (data?.historico?.length > 0) {
            const last = data.historico[0];
            return mapSuperFreteStatus(last.status || '') === 'DELIVERED' ? 'DELIVERED' :
                   mapSuperFreteStatus(last.status || '') === 'SHIPPED' ? 'SHIPPED' : null;
        }
        return null;
    } catch { return null; }
}

async function checkJadlog(trackingCode: string): Promise<string | null> {
    try {
        // Try Jadlog API formats
        const endpoints = [
            `https://www.jadlog.com.br/jadlog/api/tracking.jad?cte=${trackingCode}`,
            `https://jadlog.com.br/jadlog/api/tracking.jad?cte=${trackingCode}`,
        ];
        for (const url of endpoints) {
            const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
            if (res.ok) {
                const data = await res.json();
                const st = data?.tracking?.lastOccurrence?.status || data?.status || '';
                if (st) return mapSuperFreteStatus(st);
            }
        }
    } catch {}
    return null;
}

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    const runId = crypto.randomUUID().substring(0, 8);
    console.log(`[${runId}] sync-order-tracking started`);

    try {
        const supabaseClient = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        );

        // Fetch Superfrete token
        const { data: logConfig } = await supabaseClient
            .from('logistics_config')
            .select('super_frete_token, tracking_webhook_enabled')
            .eq('id', 1)
            .single();

        if (!logConfig?.super_frete_token) {
            return new Response(JSON.stringify({ error: 'No super_frete_token configured' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200
            });
        }

        const sfToken = logConfig.super_frete_token;
        const BASE_V0 = 'https://api.superfrete.com/api/v0';
        const BASE_V1 = 'https://api.superfrete.com/api/v1';

        // Fetch all non-final orders with a label
        const { data: orders, error: ordersErr } = await supabaseClient
            .from('orders')
            .select('id, status, superfrete_label_id, tracking_code, carrier, created_at')
            .not('superfrete_label_id', 'is', null)
            .not('status', 'in', '("DELIVERED","CANCELLED")')
            .order('created_at', { ascending: true });

        if (ordersErr || !orders) {
            return new Response(JSON.stringify({ error: ordersErr?.message }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200
            });
        }

        console.log(`[${runId}] Processing ${orders.length} orders...`);

        const stats = { updated: 0, skipped: 0, errors: 0 };

        for (const order of orders) {
            const { id, status: currentStatus, superfrete_label_id: labelId, tracking_code, carrier } = order;
            const carrierLower = (carrier || '').toLowerCase();
            const trackCode = tracking_code || '';

            try {
                let newStatus: string | null = null;

                // 1. Query Superfrete API (primary)
                let sfData = await callSuperFrete(`${BASE_V0}/order/info/${labelId}`, sfToken);
                if (!sfData) sfData = await callSuperFrete(`${BASE_V1}/tag/${labelId}`, sfToken);

                if (sfData?.status) {
                    newStatus = mapSuperFreteStatus(sfData.status);
                }

                // If SF still shows "posted", try carrier-specific APIs
                if (!newStatus || newStatus === currentStatus) {
                    // Correios (ends in BR)
                    if (trackCode.toUpperCase().endsWith('BR')) {
                        newStatus = await checkBrasilAPI(trackCode);
                    }
                    // Jadlog (numeric codes starting 131919)
                    else if (trackCode.startsWith('1319') || carrierLower.includes('jadlog')) {
                        newStatus = await checkJadlog(trackCode);
                    }
                }

                // Apply update only if status advances in hierarchy
                if (newStatus) {
                    const currentRank = STATUS_RANK[currentStatus] ?? 0;
                    const newRank = STATUS_RANK[newStatus] ?? 0;

                    if (newRank > currentRank) {
                        const { error } = await supabaseClient
                            .from('orders')
                            .update({ status: newStatus })
                            .eq('id', id);

                        if (!error) {
                            console.log(`[${runId}] ${id}: ${currentStatus} → ${newStatus}`);
                            stats.updated++;
                        } else {
                            console.error(`[${runId}] ${id} update error: ${error.message}`);
                            stats.errors++;
                        }
                    } else {
                        stats.skipped++;
                    }
                } else {
                    stats.skipped++;
                }

                // Throttle to avoid rate limiting
                await new Promise(r => setTimeout(r, 250));

            } catch (err: any) {
                console.error(`[${runId}] ${id} exception: ${err.message}`);
                stats.errors++;
            }
        }

        const result = {
            runId,
            processed: orders.length,
            ...stats,
            timestamp: new Date().toISOString()
        };

        console.log(`[${runId}] Completed:`, JSON.stringify(result));

        return new Response(JSON.stringify(result), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200,
        });

    } catch (error: any) {
        console.error(`[${runId}] FATAL: ${error.message}`);
        return new Response(JSON.stringify({ error: error.message }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 500,
        });
    }
})
