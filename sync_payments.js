import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

async function main() {
  const envFile = fs.readFileSync('.env.production', 'utf8');
  const envConfig = envFile.split('\n').reduce((acc, line) => {
    const parts = line.split('=');
    if (parts.length >= 2) acc[parts[0].trim()] = parts.slice(1).join('=').trim();
    return acc;
  }, {});

  const supabase = createClient(envConfig['VITE_SUPABASE_URL'], envConfig['VITE_SUPABASE_ANON_KEY']);

  // 1. Fetch Payment Config
  const { data: payConfig } = await supabase
    .from('payment_config')
    .select('mercadopago_access_token')
    .single();

  const mpToken = payConfig?.mercadopago_access_token;
  if (!mpToken) {
    console.error('Erro: Token do Mercado Pago não encontrado.');
    return;
  }

  // List of known mismatches to update
  const updates = [
    {
      orderId: 'ord_kit_req_1780667716003_u53x',
      paymentId: '162632618118',
      status: 'APPROVED',
      paymentStatus: 'approved',
      paymentDetail: 'accredited'
    },
    {
      orderId: 'ord_1hla0bihs_1665',
      paymentId: '161831786145',
      status: 'APPROVED',
      paymentStatus: 'approved',
      paymentDetail: 'accredited'
    },
    {
      orderId: 'ord_kit_req_1780666123153_124v',
      paymentId: '162625307496',
      status: 'APPROVED',
      paymentStatus: 'approved',
      paymentDetail: 'accredited'
    },
    {
      orderId: 'ord_kit_req_1780662401931_je2u',
      paymentId: '162616547382',
      status: 'APPROVED',
      paymentStatus: 'approved',
      paymentDetail: 'accredited'
    },
    {
      orderId: 'ord_5u8g44ubr_0431',
      paymentId: '161817283267',
      status: 'APPROVED',
      paymentStatus: 'approved',
      paymentDetail: 'accredited'
    }
  ];

  console.log('--- INICIANDO SINCRONIZAÇÃO DE PAGAMENTOS ---');
  for (const item of updates) {
    console.log(`Atualizando pedido ${item.orderId}...`);
    const { data, error } = await supabase
      .from('orders')
      .update({
        status: item.status,
        payment_id: item.paymentId,
        payment_status: item.paymentStatus,
        payment_status_detail: item.paymentDetail
      })
      .eq('id', item.orderId)
      .select();

    if (error) {
      console.error(`Erro ao atualizar pedido ${item.orderId}:`, error);
    } else {
      console.log(`✅ Pedido ${item.orderId} atualizado com sucesso!`);
      
      // Se for pedido comum (não kit), enfileira no Bling
      if (!item.orderId.startsWith('ord_kit_req_')) {
        const { error: blingQueueErr } = await supabase
          .from('bling_order_queue')
          .insert({
            order_id: item.orderId,
            status: 'pending',
            attempts: 0,
          });
        if (blingQueueErr && !blingQueueErr.message?.includes('duplicate')) {
          console.error(`Erro ao enfileirar no Bling:`, blingQueueErr.message);
        } else {
          console.log(`  Enfileirado no Bling.`);
        }
      }
    }
  }
}

main().catch(console.error);
