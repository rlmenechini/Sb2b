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

  console.log('Connecting to Production DB:', supabaseUrl);
  const supabase = createClient(supabaseUrl, supabaseKey);

  // Search for users
  const searchNames = ['Clayton Vieira', 'Enivaldo Dorta', 'Edna da Conceição', 'Fabiana Lima', 'Ana Lúcia', 'Laís Milena'];
  console.log('\n--- Searching for Users in Production ---');
  
  for (const name of searchNames) {
    const { data: users, error: userErr } = await supabase
      .from('users')
      .select('*')
      .ilike('name', `%${name.split(' ')[0]}%`);

    if (userErr) {
      console.error(`Error finding user ${name}:`, userErr);
      continue;
    }

    if (users.length === 0) {
      console.log(`No user found matching: ${name}`);
      continue;
    }

    for (const user of users) {
      console.log(`\n========================================`);
      console.log(`PRODUCTION DIAGNOSTICS FOR: ${user.name} (ID: ${user.id}, Role: ${user.role}, Code: ${user.affiliate_code})`);
      console.log(`========================================`);

      // 1. Fetch commissions
      const { data: commissions, error: commErr } = await supabase
        .from('commissions')
        .select('*')
        .eq('user_id', user.id);

      if (commErr) {
        console.error('Error fetching commissions:', commErr);
      } else {
        const sumComms = commissions.reduce((acc, c) => acc + c.amount, 0);
        console.log(`Found ${commissions.length} commissions, Total: R$ ${sumComms.toFixed(2)}`);
        console.log(commissions.map(c => ({ id: c.id, order_id: c.order_id, amount: c.amount, status: c.status, type: c.type })));
      }

      // 2. Fetch orders as affiliate
      const { data: ordersAsAffiliate, error: orderErr } = await supabase
        .from('orders')
        .select('*')
        .eq('affiliate_id', user.id);

      if (orderErr) {
        console.error('Error fetching orders:', orderErr);
      } else {
        const approvedOrders = ordersAsAffiliate.filter(o => o.status === 'APPROVED' || o.status === 'LABEL_GENERATED' || o.status === 'PRINT_LABEL' || o.status === 'DELIVERED');
        const totalSalesVal = approvedOrders.reduce((acc, o) => acc + (o.total - (o.shipping_cost || 0)), 0);
        console.log(`Found ${ordersAsAffiliate.length} orders as affiliate (Approved: ${approvedOrders.length}, Net Sales: R$ ${totalSalesVal.toFixed(2)}):`);
        console.log(ordersAsAffiliate.map(o => ({ id: o.id, status: o.status, total: o.total, shipping_cost: o.shipping_cost })));
      }
    }
  }

  // Check total commissions count in DB
  console.log('\n--- Global Production DB Commission Check ---');
  const { count, error: countErr } = await supabase
    .from('commissions')
    .select('*', { count: 'exact', head: true });
  if (countErr) {
    console.error('Error getting global commissions count:', countErr);
  } else {
    console.log('Total commissions in database:', count);
  }
}

main().catch(console.error);
