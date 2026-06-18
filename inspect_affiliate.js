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

  console.log('Connecting to:', supabaseUrl);
  const supabase = createClient(supabaseUrl, supabaseKey);

  // 1. Search for user "Lais Milena" or similar
  console.log('\n--- Searching for Affiliate ---');
  const { data: users, error: userErr } = await supabase
    .from('users')
    .select('*')
    .ilike('name', '%milena%');

  if (userErr) {
    console.error('Error finding user:', userErr);
    return;
  }
  console.log('Found users:', users.map(u => ({ id: u.id, name: u.name, role: u.role, code: u.affiliate_code })));

  if (users.length === 0) {
    console.log('No user found');
    return;
  }

  for (const user of users) {
    console.log('\n========================================');
    console.log(`DIAGNOSTICS FOR: ${user.name} (ID: ${user.id}, Role: ${user.role}, Code: ${user.affiliate_code})`);
    console.log('========================================');

    // 2. Fetch commissions for this user
    console.log('\n--- Fetching Commissions ---');
    const { data: commissions, error: commErr } = await supabase
      .from('commissions')
      .select('*')
      .eq('user_id', user.id);

    if (commErr) {
      console.error('Error fetching commissions:', commErr);
    } else {
      console.log(`Found ${commissions.length} commissions:`);
      console.log(commissions.map(c => ({ id: c.id, order_id: c.order_id, amount: c.amount, status: c.status, type: c.type })));
    }

    // 3. Query orders directly for this user as affiliate or customer
    console.log('\n--- Fetching Orders directly (where user is affiliate) ---');
    const { data: ordersAsAffiliate, error: orderErr } = await supabase
      .from('orders')
      .select('*')
      .eq('affiliate_id', user.id);

    if (orderErr) {
      console.error('Error fetching orders:', orderErr);
    } else {
      console.log(`Found ${ordersAsAffiliate.length} orders as affiliate:`);
      console.log(ordersAsAffiliate.map(o => ({ id: o.id, customer_id: o.customer_id, total: o.total, shipping_cost: o.shipping_cost, status: o.status, affiliate_id: o.affiliate_id })));
    }

    console.log('\n--- Fetching Orders directly (where user is customer) ---');
    const { data: ordersAsCustomer, error: orderCustErr } = await supabase
      .from('orders')
      .select('*')
      .eq('customer_id', user.id);

    if (orderCustErr) {
      console.error('Error fetching orders as customer:', orderCustErr);
    } else {
      console.log(`Found ${ordersAsCustomer.length} orders as customer:`);
      console.log(ordersAsCustomer.map(o => ({ id: o.id, customer_id: o.customer_id, total: o.total, status: o.status })));
    }
  }

  // Check total commissions count in DB
  console.log('\n--- Global DB Commission Check ---');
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
