import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

async function main() {
  const envFile = fs.readFileSync('.env.production', 'utf8');
  const envConfig = envFile.split('\n').reduce((acc, line) => {
    const parts = line.split('=');
    if (parts.length >= 2) {
      const key = parts[0].trim();
      const value = parts.slice(1).join('=').trim();
      acc[key] = value;
    }
    return acc;
  }, {});

  const supabaseUrl = envConfig['VITE_SUPABASE_URL'];
  const supabaseKey = envConfig['VITE_SUPABASE_ANON_KEY'];
  const supabase = createClient(supabaseUrl, supabaseKey);

  console.log('=== DIAGNÓSTICO DA TABELA COMMISSIONS ===\n');

  // 1. Tentar inserir um registro de teste com todos os campos possíveis
  // para descobrir quais colunas existem
  const testId = 'test_diag_' + Date.now();
  
  // Laís Milena order: ord_izzeawkjh_2894, affiliate: u_auth_01cc8af0-a02
  const testPayload = {
    id: testId,
    order_id: 'ord_izzeawkjh_2894',
    user_id: 'u_auth_01cc8af0-a02',
    amount: 8.40,
    type: 'DIRECT',
    status: 'PENDING',
    release_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    created_at: new Date().toISOString(),
    payment_date: null
  };

  console.log('Tentando inserir registro de teste:', testPayload);
  
  const { data: insertData, error: insertError } = await supabase
    .from('commissions')
    .insert(testPayload)
    .select();

  if (insertError) {
    console.error('\n❌ ERRO no INSERT:', JSON.stringify(insertError, null, 2));
    console.log('\n📋 Diagnóstico: O erro acima revela o problema no schema ou RLS.');
    
    // Try without created_at
    console.log('\n--- Tentando sem created_at ---');
    const { id: _, created_at: __, ...payloadNoCreatedAt } = testPayload;
    const testId2 = 'test_diag2_' + Date.now();
    const { data: d2, error: e2 } = await supabase
      .from('commissions')
      .insert({ ...payloadNoCreatedAt, id: testId2 })
      .select();
    
    if (e2) {
      console.error('❌ ERRO sem created_at:', JSON.stringify(e2, null, 2));
    } else {
      console.log('✅ Funcionou sem created_at! Inserido:', d2);
      // Clean up
      await supabase.from('commissions').delete().eq('id', testId2);
    }

    // Try without payment_date
    console.log('\n--- Tentando sem payment_date e sem created_at ---');
    const testId3 = 'test_diag3_' + Date.now();
    const minimalPayload = {
      id: testId3,
      order_id: 'ord_izzeawkjh_2894',
      user_id: 'u_auth_01cc8af0-a02',
      amount: 8.40,
      type: 'DIRECT',
      status: 'PENDING',
      release_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    };
    const { data: d3, error: e3 } = await supabase
      .from('commissions')
      .insert(minimalPayload)
      .select();
    
    if (e3) {
      console.error('❌ ERRO minimal:', JSON.stringify(e3, null, 2));
    } else {
      console.log('✅ Payload mínimo funcionou! Inserido:', d3);
      // Clean up test record
      await supabase.from('commissions').delete().eq('id', testId3);
      console.log('🧹 Registro de teste removido.');
    }
  } else {
    console.log('✅ INSERT bem-sucedido:', insertData);
    // Clean up
    await supabase.from('commissions').delete().eq('id', testId);
    console.log('🧹 Registro de teste removido.');
    console.log('\n✅ Schema OK! O problema está em outro lugar (provavelmente RLS da função SQL no Supabase).');
  }

  // 2. Checar contagem total de commissions
  console.log('\n=== CONTAGEM TOTAL DE COMMISSIONS ===');
  const { count, error: countErr } = await supabase
    .from('commissions')
    .select('*', { count: 'exact', head: true });
  
  if (countErr) {
    console.error('❌ Erro ao contar:', countErr);
  } else {
    console.log('Total de registros em commissions:', count);
  }

  // 3. Verificar se o pedido de Laís está como commission_calculated
  console.log('\n=== STATUS commission_calculated PARA PEDIDOS DE LAÍS ===');
  const { data: laisOrders, error: laisErr } = await supabase
    .from('orders')
    .select('id, status, affiliate_id, commission_calculated')
    .eq('affiliate_id', 'u_auth_01cc8af0-a02');
  
  if (laisErr) {
    console.error('❌ Erro ao buscar pedidos de Laís:', laisErr);
  } else {
    console.log(JSON.stringify(laisOrders, null, 2));
  }
}

main().catch(console.error);
