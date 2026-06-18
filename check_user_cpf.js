import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

const CPF = '10549963936';

async function main() {
  const envFile = fs.readFileSync('.env.production', 'utf8');
  const envConfig = envFile.split('\n').reduce((acc, line) => {
    const parts = line.split('=');
    if (parts.length >= 2) acc[parts[0].trim()] = parts.slice(1).join('=').trim();
    return acc;
  }, {});

  const supabase = createClient(envConfig['VITE_SUPABASE_URL'], envConfig['VITE_SUPABASE_ANON_KEY']);

  // 1. Find the user
  const { data: user, error: userErr } = await supabase
    .from('users')
    .select('id, name, email, cpf, role')
    .eq('cpf', CPF)
    .single();

  if (userErr || !user) {
    console.log(`❌ Usuária não encontrada com CPF ${CPF}`);
    console.log(userErr?.message);
    return;
  }

  console.log(`\n👤 Usuária encontrada:`);
  console.log(`   ID    : ${user.id}`);
  console.log(`   Nome  : ${user.name}`);
  console.log(`   Email : ${user.email}`);
  console.log(`   CPF   : ${user.cpf}`);
  console.log(`   Papel : ${user.role}`);

  // 2. Check orders
  const { data: orders, error: ordErr } = await supabase
    .from('orders')
    .select('id, status, total, created_at, payment_method')
    .eq('customer_id', user.id)
    .order('created_at', { ascending: false });

  if (ordErr) {
    console.log(`\n❌ Erro ao buscar pedidos: ${ordErr.message}`);
    return;
  }

  if (!orders || orders.length === 0) {
    console.log(`\n✅ Nenhum pedido vinculado. Seguro deletar.`);
  } else {
    console.log(`\n⚠️  ${orders.length} pedido(s) encontrado(s):\n`);
    for (const o of orders) {
      console.log(`   📦 ID: ${o.id} | Status: ${o.status} | Total: R$${o.total?.toFixed(2)} | Data: ${o.created_at?.substring(0,10)}`);
    }
    console.log(`\n🚨 Para deletar, será necessário remover os pedidos antes (ou usar DELETE CASCADE).`);
  }

  // 3. Check commissions
  const { data: commissions } = await supabase
    .from('commissions')
    .select('id, amount, status')
    .eq('user_id', user.id);

  if (commissions && commissions.length > 0) {
    console.log(`\n💰 ${commissions.length} comissão(ões) vinculada(s):`);
    for (const c of commissions) {
      console.log(`   💲 ID: ${c.id} | Valor: R$${c.amount?.toFixed(2)} | Status: ${c.status}`);
    }
  } else {
    console.log(`\n✅ Nenhuma comissão vinculada.`);
  }
}

main().catch(console.error);
