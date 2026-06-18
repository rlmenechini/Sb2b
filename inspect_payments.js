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
  const { data: payConfig, error: configErr } = await supabase
    .from('payment_config')
    .select('mercadopago_access_token')
    .single();

  if (configErr || !payConfig?.mercadopago_access_token) {
    console.error('Erro ao buscar token do Mercado Pago no BD:', configErr);
    return;
  }

  const mpToken = payConfig.mercadopago_access_token;
  console.log('Token do Mercado Pago recuperado com sucesso.');

  // 2. Fetch specific order info for Janaína
  const { data: orders, error: orderErr } = await supabase
    .from('orders')
    .select('*')
    .ilike('customer_name', '%jan%')
    .order('created_at', { ascending: false });

  if (orderErr) {
    console.error('Erro ao buscar pedidos da Janaina:', orderErr);
    return;
  }

  console.log(`\n=== PEDIDOS ENCONTRADOS COM "JAN" no nome (${orders?.length || 0}) ===`);
  for (const o of orders || []) {
    console.log(`\nPedido: ${o.id}`);
    console.log(`  Cliente: ${o.customer_name} | Email: ${o.customer_email || 'N/A'}`);
    console.log(`  Total: R$${o.total}`);
    console.log(`  Status no Banco: ${o.status}`);
    console.log(`  Payment Status no Banco: ${o.payment_status}`);
    console.log(`  Payment ID no Banco: ${o.payment_id || 'SEM ID'}`);
    console.log(`  Payment Method: ${o.payment_method || 'N/A'}`);
    console.log(`  Criado em: ${o.created_at}`);

    if (o.payment_id) {
      console.log(`  Consultando ID de pagamento ${o.payment_id} no Mercado Pago...`);
      try {
        const res = await fetch(`https://api.mercadopago.com/v1/payments/${o.payment_id}`, {
          headers: {
            'Authorization': `Bearer ${mpToken}`
          }
        });
        if (res.ok) {
          const mpData = await res.json();
          console.log(`    Status MP: ${mpData.status}`);
          console.log(`    Status Detail MP: ${mpData.status_detail}`);
          console.log(`    Paiement Method MP: ${mpData.payment_method_id} / ${mpData.payment_type_id}`);
          console.log(`    Valor MP: R$${mpData.transaction_amount}`);
          console.log(`    Data de aprovação: ${mpData.date_approved || 'Ainda não aprovado'}`);
        } else {
          console.error(`    Erro ao consultar MP para o ID ${o.payment_id}: ${res.status} ${res.statusText}`);
        }
      } catch (err) {
        console.error(`    Erro na requisição ao MP para ${o.payment_id}:`, err);
      }
    }
  }

  // 3. Search Mercado Pago for recent payments associated with "Janaína" or amount
  console.log('\n=== BUSCANDO PAGAMENTOS RECENTES NO MERCADO PAGO ===');
  try {
    const searchUrl = 'https://api.mercadopago.com/v1/payments/search?sort=date_created&criteria=desc&limit=30';
    const searchRes = await fetch(searchUrl, {
      headers: {
        'Authorization': `Bearer ${mpToken}`
      }
    });

    if (searchRes.ok) {
      const searchData = await searchRes.json();
      console.log(`Encontrados ${searchData.results?.length || 0} pagamentos recentes no MP.`);
      for (const p of searchData.results || []) {
        const email = p.payer?.email || '';
        const id = p.id;
        const status = p.status;
        const statusDetail = p.status_detail;
        const amount = p.transaction_amount;
        const dateCreated = p.date_created;
        
        // Se bater com "jan", "pereira", "teixeira" ou e-mail
        if (email.toLowerCase().includes('jan') || 
            (p.payer?.first_name?.toLowerCase() || '').includes('jan') || 
            (p.payer?.last_name?.toLowerCase() || '').includes('pereira') ||
            (p.payer?.last_name?.toLowerCase() || '').includes('teixeira') ||
            amount === 108.70 || amount === 105.62 || amount === 106.28 || amount === 163.8) {
          console.log(`  MP Payment ID: ${id}`);
          console.log(`    Payer: ${p.payer?.first_name} ${p.payer?.last_name} (${email})`);
          console.log(`    Status: ${status} (${statusDetail})`);
          console.log(`    Amount: R$${amount} | Method: ${p.payment_method_id}`);
          console.log(`    Created: ${dateCreated} | Approved: ${p.date_approved || 'N/A'}`);
          console.log(`    External Ref: ${p.external_reference || 'N/A'}`);
        }
      }
    } else {
      console.error('Erro ao buscar pagamentos no MP:', searchRes.status, searchRes.statusText);
    }
  } catch (err) {
    console.error('Erro na requisição de busca do MP:', err);
  }
}

main().catch(console.error);
