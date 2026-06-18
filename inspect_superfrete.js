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

  // Fetch all orders with superfrete_label_id
  console.log('\n--- Fetching all orders with superfrete_label_id ---');
  const { data: orders, error: orderErr } = await supabase
    .from('orders')
    .select('id, status, superfrete_label_id, tracking_code, tracking_history, created_at')
    .not('superfrete_label_id', 'is', null)
    .order('created_at', { ascending: false });

  if (orderErr) {
    console.error('Error fetching orders:', orderErr);
    return;
  }

  console.log(`Total orders found: ${orders.length}`);

  const analysis = {
    starts_with_01: { total: 0, statuses: {} },
    others: { total: 0, statuses: {} }
  };

  orders.forEach(o => {
    const labelId = o.superfrete_label_id;
    const isUlid = labelId && labelId.startsWith('01');
    const group = isUlid ? analysis.starts_with_01 : analysis.others;

    group.total++;
    group.statuses[o.status] = (group.statuses[o.status] || 0) + 1;
  });

  console.log('\nAnalysis by Label ID structure:');
  console.log(JSON.stringify(analysis, null, 2));

  // Let's also print 5 orders starting with '01' and 5 orders not starting with '01' to compare their tracking history
  console.log('\n--- Sample orders starting with 01 ---');
  console.log(JSON.stringify(orders.filter(o => o.superfrete_label_id.startsWith('01')).slice(0, 5), null, 2));

  console.log('\n--- Sample orders NOT starting with 01 ---');
  console.log(JSON.stringify(orders.filter(o => !o.superfrete_label_id.startsWith('01')).slice(0, 5), null, 2));
}

main().catch(console.error);
