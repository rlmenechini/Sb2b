import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { MercadoPagoConfig, Payment } from 'npm:mercadopago'

serve(async (req) => {
    // Inicializa o Supabase com SERVICE_ROLE para ignorar as RLS e poder escrever
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    let job: any = null;

    try {
        const payload = await req.json();
        
        // O Webhook envia os dados na propriedade "record"
        job = payload.record;
        
        if (!job || !job.id) {
            return new Response("Formato de payload inválido", { status: 400 });
        }

        // Se por algum motivo o webhook bater duas vezes, evita processar
        if (job.status !== 'PENDING') {
            return new Response("Job já processado", { status: 200 });
        }

        // 1. Marca o job como PROCESSING
        await supabase.from('payment_queue').update({ status: 'PROCESSING' }).eq('id', job.id);

        // 2. Resgata a configuração do MP
        const { data: config, error: configError } = await supabase
            .from('payment_config')
            .select('mercadopago_access_token')
            .single();

        if (configError || !config) throw new Error('Configuração do Mercado Pago não encontrada');

        const client = new MercadoPagoConfig({
            accessToken: config.mercadopago_access_token,
            options: { timeout: 15000 } // Timeout generoso de 15s para suportar a fila
        });

        const payment = new Payment(client);
        
        // 3. Monta o payload final limpando campos internos que o MP rejeita
        const mpPayload = { ...job.payload };
        delete mpPayload.action;
        delete mpPayload.amount;
        delete mpPayload.orderId;
        delete mpPayload.attemptId;
        delete mpPayload.deviceId;
        delete mpPayload.items;
        
        // Adiciona campos obrigatórios
        mpPayload.external_reference = String(job.order_id);

        const requestOptions = {
            idempotencyKey: job.id // O próprio ID do job (UUID) serve como chave única perfeita
        };

        // 4. Efetua o pagamento no MP
        const result = await payment.create({
            body: mpPayload,
            requestOptions: requestOptions
        });

        // 5. Sucesso! (Independente se foi aprovado, recusado ou em análise pelo MP)
        // O status real do pagamento fica em result.status (approved, rejected, in_process)
        let newOrderStatus = undefined;
        if (result.status === 'rejected' || result.status === 'cancelled') {
            newOrderStatus = 'CANCELLED';
        } else if (result.status === 'approved') {
            newOrderStatus = 'APPROVED';
        }

        const updateData: any = { payment_status: result.status };
        if (newOrderStatus) {
            updateData.status = newOrderStatus;
        }

        await supabase.from('orders').update(updateData).eq('id', job.order_id);
        await supabase.from('payment_queue').update({ status: 'COMPLETED' }).eq('id', job.id);

        return new Response("Pagamento processado com sucesso", { status: 200 });

    } catch (error: any) {
        console.error(`[PAYMENT WORKER ERROR] Job ${job?.id}:`, error);

        if (!job) return new Response("Erro crasso", { status: 500 });

        // Tratamento de falhas
        const isClientError = error.status >= 400 && error.status < 500;

        if (isClientError) {
            // Erro 4xx (Cartão inválido, Saldo insuficiente, CPF errado) - Não tenta de novo.
            await supabase.from('payment_queue').update({ status: 'FAILED', error_log: JSON.stringify(error) }).eq('id', job.id);
            await supabase.from('orders').update({ payment_status: 'rejected', status: 'CANCELLED' }).eq('id', job.order_id);
            return new Response("Erro de negócio, não será retentado", { status: 200 });
        }

        // Erro 5xx ou de Rede - Cai na lógica de Backoff / Retentativa
        if (job.retry_count >= 5) {
            // Estourou as tentativas (DLQ)
            await supabase.from('payment_queue').update({ status: 'FAILED', error_log: error.message }).eq('id', job.id);
            await supabase.from('orders').update({ payment_status: 'error', status: 'CANCELLED' }).eq('id', job.order_id);
        } else {
            // Backoff Exponencial
            const nextDelayMinutes = Math.pow(2, job.retry_count); 
            await supabase.from('payment_queue')
                .update({ 
                    status: 'PENDING', 
                    retry_count: job.retry_count + 1,
                    next_retry_at: new Date(Date.now() + nextDelayMinutes * 60000).toISOString(),
                    error_log: error.message
                })
                .eq('id', job.id);
        }

        return new Response("Agendado para retentativa", { status: 200 });
    }
});
