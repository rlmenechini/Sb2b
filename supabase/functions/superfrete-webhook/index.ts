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

        const rawBody = await req.text();
        console.log('[LOG] SuperFrete Webhook Raw Body:', rawBody);

        if (!rawBody) {
            return new Response(JSON.stringify({ received: true, info: 'Empty body' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        const body = JSON.parse(rawBody);
        console.log('[LOG] SuperFrete Webhook Parsed JSON:', JSON.stringify(body))

        // Extrai dados da requisição. Pode variar conforme a versão da API da SuperFrete.
        // Tentamos capturar diversas possibilidades de payloads conhecidos.
        const labelId = body.id || body.pedido_id || body.label_id?.toString();
        const trackingCode = body.tracking || body.tracking_code || body.codigo_rastreio;
        const status = body.status || body.status_name;

        let trackingHistory = null;
        if (body.tracking_events) {
            trackingHistory = body.tracking_events.map((ev: any) => ({
                status: ev.status || 'ATUALIZAÇÃO',
                location: ev.location || 'EM TRÂNSITO',
                date: ev.created_at ? new Date(ev.created_at).toLocaleString('pt-BR') : new Date().toLocaleString('pt-BR'),
                description: ev.description || ev.message || 'Objeto em movimentação.'
            }));
        }

        if (labelId) {
            // Busca o pedido que possui essa etiqueta
            const { data: orderData, error: orderError } = await supabaseClient
                .from('orders')
                .select('*')
                .eq('labelId', String(labelId))
                .single();

            if (orderData && !orderError) {
                const updates: any = {};
                if (trackingCode && orderData.trackingCode !== trackingCode) {
                    updates.trackingCode = trackingCode;
                }

                if (trackingHistory && trackingHistory.length > 0) {
                    updates.trackingHistory = trackingHistory;
                } else if (status) {
                    updates.trackingHistory = [
                        ...(orderData.trackingHistory || []),
                        {
                            status: status.toUpperCase(),
                            location: "Atualização SuperFrete",
                            date: new Date().toLocaleString('pt-BR'),
                            description: `Status atualizado para: ${status}`
                        }
                    ];
                }

                if (Object.keys(updates).length > 0) {
                    await supabaseClient
                        .from('orders')
                        .update(updates)
                        .eq('labelId', String(labelId));

                    console.log(`[LOG] Pedido atualizado com sucesso. LabelID: ${labelId}`);
                }
            } else {
                console.log(`[WARN] Pedido não encontrado ou erro na busca para LabelID: ${labelId}`);
            }
        }

        return new Response(JSON.stringify({ received: true }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200,
        })

    } catch (error) {
        console.error('[ERROR] SuperFrete Webhook processing failed:', error.message)
        return new Response(JSON.stringify({ error: error.message }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200,
        })
    }
})
