import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        const supabaseClient = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        )

        // 0. Verifica se o RASTREIO AUTOMÁTICO está ativo no banco
        const { data: config } = await supabaseClient
            .from('logistics_config')
            .select('tracking_webhook_enabled')
            .eq('id', 1)
            .maybeSingle();

        if (!config?.tracking_webhook_enabled) {
            console.log('[LOG] Webhook recebido, mas o RASTREIO AUTOMÁTICO está DESATIVADO no banco.');
            return new Response(JSON.stringify({ received: true, info: 'Tracking webhook disabled' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        const rawBody = await req.text();
        console.log('[LOG] SuperFrete Webhook Payload:', rawBody);

        if (!rawBody) {
            return new Response(JSON.stringify({ received: true, info: 'Empty body' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        const body = JSON.parse(rawBody);
        
        // 1. Identificação do Pedido
        const labelId = body.id || body.pedido_id || body.label_id?.toString();
        const trackingCode = body.tracking || body.tracking_code || body.codigo_rastreio;
        const rawStatus = (body.status || body.status_name || '').toLowerCase();

        if (!labelId) {
            return new Response(JSON.stringify({ received: true, info: 'No labelId found' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        // 2. Busca o pedido no banco
        const { data: orderData, error: orderError } = await supabaseClient
            .from('orders')
            .select('id, status, tracking_history, tracking_code')
            .eq('superfrete_label_id', String(labelId))
            .maybeSingle();

        if (!orderData || orderError) {
            return new Response(JSON.stringify({ received: true, info: 'Order not found' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        const updates: any = {};
        
        // 3. Atualiza Código de Rastreio se disponível
        if (trackingCode && orderData.tracking_code !== trackingCode) {
            updates.tracking_code = trackingCode;
        }

        // 4. Mapeamento de Status
        let newStatus = orderData.status;
        if (rawStatus.includes('postado') || rawStatus.includes('posted') || rawStatus.includes('trânsito') || rawStatus.includes('transit')) {
            newStatus = 'SHIPPED';
        } else if (rawStatus.includes('entregue') || rawStatus.includes('delivered')) {
            newStatus = 'DELIVERED';
        }

        if (newStatus !== orderData.status) {
            updates.status = newStatus;
        }

        // 5. Histórico de Rastreio
        const eventDate = body.created_at || new Date().toISOString();
        const formattedDate = new Date(eventDate).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
        
        const newEvent = {
            status: rawStatus.toUpperCase(),
            location: body.location || "SUPERFRETE",
            date: formattedDate,
            description: body.description || body.message || `Atualização de status: ${rawStatus}`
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

        // 6. Persistência
        if (Object.keys(updates).length > 0) {
            await supabaseClient.from('orders').update(updates).eq('id', orderData.id);
            console.log(`[SUCCESS] Pedido ${orderData.id} atualizado via Webhook.`);
        }

        return new Response(JSON.stringify({ success: true }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200,
        });

    } catch (error) {
        console.error('[ERROR] Fatal Webhook Error:', error.message)
        return new Response(JSON.stringify({ error: error.message }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200,
        });
    }
})
