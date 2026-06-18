import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-superfrete-signature',
}

// Robust status mapping covering all Superfrete/carrier event types
function mapStatus(rawStatus: string): 'DELIVERED' | 'SHIPPED' | null {
    const s = rawStatus.toLowerCase().trim();

    const deliveredKeywords = [
        'entregue', 'delivered', 'retirado', 'objeto entregue', 
        'delivery_done', 'entrega efetuada', 'entregue ao destinatário'
    ];
    const shippedKeywords = [
        'postado', 'posted', 'trânsito', 'transito', 'transit',
        'saiu para entrega', 'saiu para a entrega', 'out_for_delivery',
        'transferência', 'transferencia', 'transfer', 'encaminhado',
        'forwarded', 'recebido', 'conferido', 'retirada', 'triagem',
        'aguardando coleta', 'em rota', 'coletado', 'collected',
        'processing', 'processando', 'in_transit', 'picked_up'
    ];

    if (deliveredKeywords.some(k => s.includes(k))) return 'DELIVERED';
    if (shippedKeywords.some(k => s.includes(k))) return 'SHIPPED';
    return null;
}

// Status hierarchy to prevent regressions
const STATUS_RANK: Record<string, number> = {
    'PENDING': 0,
    'APPROVED': 1,
    'LABEL_GENERATED': 2,
    'SHIPPED': 3,
    'DELIVERED': 4,
    'CANCELLED': 5
};

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    const startTime = Date.now();
    const requestId = crypto.randomUUID().substring(0, 8);

    try {
        const supabaseClient = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        )

        // Log all incoming requests for debugging
        const headers: Record<string, string> = {};
        req.headers.forEach((value, key) => { headers[key] = value; });
        console.log(`[${requestId}] Method: ${req.method} | Headers: ${JSON.stringify(headers)}`);

        // 0. Check if auto-tracking is enabled
        const { data: config } = await supabaseClient
            .from('logistics_config')
            .select('tracking_webhook_enabled')
            .eq('id', 1)
            .maybeSingle();

        if (!config?.tracking_webhook_enabled) {
            console.log(`[${requestId}] Webhook disabled in config.`);
            return new Response(JSON.stringify({ received: true, info: 'Tracking webhook disabled' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        const rawBody = await req.text();
        console.log(`[${requestId}] Payload (${rawBody.length} bytes): ${rawBody.substring(0, 2000)}`);

        if (!rawBody || rawBody.trim() === '') {
            return new Response(JSON.stringify({ received: true, info: 'Empty body' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        let body: any;
        try {
            body = JSON.parse(rawBody);
        } catch {
            console.error(`[${requestId}] Invalid JSON body: ${rawBody.substring(0, 200)}`);
            return new Response(JSON.stringify({ received: true, info: 'Invalid JSON' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        // 1. Extract identifiers - support all known Superfrete payload formats
        const dataObj = body.data || body;
        const labelId =
            dataObj.id ||
            dataObj.pedido_id ||
            dataObj.label_id?.toString() ||
            dataObj.order_id?.toString() ||
            body.id ||
            body.pedido_id ||
            body.label_id?.toString() ||
            body.order_id?.toString() ||
            null;

        const trackingCode =
            dataObj.tracking ||
            dataObj.tracking_code ||
            dataObj.codigo_rastreio ||
            dataObj.rastreio ||
            body.tracking ||
            body.tracking_code ||
            body.codigo_rastreio ||
            body.rastreio ||
            null;

        const rawStatus = (
            dataObj.status ||
            dataObj.status_name ||
            dataObj.event_status ||
            dataObj.tracking_status ||
            body.status ||
            body.status_name ||
            body.event_status ||
            body.tracking_status ||
            ''
        ).toString().trim();

        console.log(`[${requestId}] Extracted - labelId: ${labelId} | trackingCode: ${trackingCode} | status: "${rawStatus}"`);

        if (!labelId && !trackingCode) {
            console.log(`[${requestId}] No identifier found in payload`);
            return new Response(JSON.stringify({ received: true, info: 'No identifier found' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        // 2. Find the order
        let orderData: any = null;

        if (labelId) {
            const { data } = await supabaseClient
                .from('orders')
                .select('id, status, tracking_history, tracking_code')
                .eq('superfrete_label_id', String(labelId))
                .maybeSingle();
            orderData = data;
        }

        if (!orderData && trackingCode) {
            const { data } = await supabaseClient
                .from('orders')
                .select('id, status, tracking_history, tracking_code')
                .eq('tracking_code', String(trackingCode))
                .maybeSingle();
            orderData = data;
        }

        if (!orderData) {
            console.log(`[${requestId}] Order not found for labelId:${labelId} / tracking:${trackingCode}`);
            return new Response(JSON.stringify({ received: true, info: 'Order not found' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        console.log(`[${requestId}] Found order: ${orderData.id} (current status: ${orderData.status})`);

        const updates: Record<string, any> = {};

        // 3. Update tracking code if changed
        if (trackingCode && orderData.tracking_code !== trackingCode) {
            updates.tracking_code = trackingCode;
        }

        // 4. Map status with regression protection
        const mappedStatus = mapStatus(rawStatus);
        if (mappedStatus) {
            const currentRank = STATUS_RANK[orderData.status] ?? 0;
            const newRank = STATUS_RANK[mappedStatus] ?? 0;
            if (newRank > currentRank) {
                updates.status = mappedStatus;
                console.log(`[${requestId}] Status: ${orderData.status} → ${mappedStatus}`);
            } else {
                console.log(`[${requestId}] Status NOT downgraded (${orderData.status} rank:${currentRank} >= ${mappedStatus} rank:${newRank})`);
            }
        } else {
            console.log(`[${requestId}] Unknown status "${rawStatus}" — logged in history but not mapped`);
        }

        // 5. Build tracking history entry
        const eventDate = dataObj.created_at || dataObj.date || body.created_at || body.date || new Date().toISOString();
        const formattedDate = new Date(eventDate).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });

        const newEvent = {
            status: rawStatus.toUpperCase() || 'ATUALIZAÇÃO',
            location: dataObj.location || dataObj.local || body.location || body.local || 'SUPERFRETE',
            date: formattedDate,
            description: dataObj.description || dataObj.message || dataObj.detalhes ||
                body.description || body.message || body.detalhes ||
                `Atualização de status: ${rawStatus || 'N/A'}`
        };

        const isDuplicate = (orderData.tracking_history || []).some((h: any) =>
            h.description === newEvent.description && h.status === newEvent.status
        );

        if (!isDuplicate) {
            updates.tracking_history = [
                ...(orderData.tracking_history || []),
                newEvent
            ];
        }

        // 6. Persist
        if (Object.keys(updates).length > 0) {
            const { error: updateErr } = await supabaseClient
                .from('orders')
                .update(updates)
                .eq('id', orderData.id);

            if (updateErr) {
                console.error(`[${requestId}] DB update error: ${updateErr.message}`);
            } else {
                const ms = Date.now() - startTime;
                console.log(`[${requestId}] SUCCESS: ${orderData.id} updated in ${ms}ms | changes: ${JSON.stringify(Object.keys(updates))}`);
            }
        } else {
            console.log(`[${requestId}] No changes to persist`);
        }

        return new Response(JSON.stringify({ success: true, requestId }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200,
        });

    } catch (error: any) {
        console.error(`[${requestId}] FATAL ERROR: ${error.message}`, error.stack)
        return new Response(JSON.stringify({ error: error.message }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 500,
        });
    }
})
