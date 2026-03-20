import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

    try {
        const supabase = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        );

        const payload = await req.json();
        console.log('[Bling Webhook] Recebido:', JSON.stringify(payload));

        /* 
          Payload example for Bling V3 (Notafiscal):
          {
            "id": "...",
            "event": "nfe.situacao",
            "data": {
              "id": 12345, // ID da nota no Bling
              "situacao": 6, // 6 = Autorizada
              "numero": "123",
              "serie": "1",
              "tipo": "S",
              "contato": { "id": 54321 },
              "numeroLoja": "ord_123...", // Nosso Order ID
              "linkPDF": "https://..."
            }
          }
        */

        const event = payload.event;
        const data = payload.data;

        if (event === 'nfe.situacao' && data) {
            const orderId = data.numeroLoja;
            const situacao = data.situacao;
            const linkPDF = data.linkPDF;

            // Situacao 6 is "Autorizada"
            if (orderId && linkPDF && situacao === 6) {
                console.log(`[Bling Webhook] Atualizando link da nota para o pedido ${orderId}`);
                
                const { error: updateError } = await supabase
                    .from('orders')
                    .update({ 
                        invoice_url: linkPDF,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', orderId);

                if (updateError) throw updateError;
                
                return new Response(JSON.stringify({ success: true, message: 'Updated invoice URL' }), {
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                });
            }
        }

        return new Response(JSON.stringify({ success: true, message: 'Event ignored or processed' }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });

    } catch (err: any) {
        console.error('[Bling Webhook] Erro:', err.message);
        return new Response(JSON.stringify({ error: err.message }), { 
            status: 400, 
            headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        });
    }
});
