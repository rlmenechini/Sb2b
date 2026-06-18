import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

async function callSuperFrete(endpoint, token) {
  const res = await fetch(endpoint, {
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/json',
      'User-Agent': 'Onbio App (integracao@onbio.eco.br)'
    }
  });
  const text = await res.text();
  try { return { ok: res.ok, status: res.status, data: JSON.parse(text) }; }
  catch { return { ok: false, status: res.status, data: null, raw: text.substring(0, 300) }; }
}

async function getTrackingInfo(labelId, token) {
  const BASE = 'https://api.superfrete.com/api/v0';
  const BASE_V1 = 'https://api.superfrete.com/api/v1';
  let result = await callSuperFrete(`${BASE}/order/info/${labelId}`, token);
  if (!result.ok || !result.data) result = await callSuperFrete(`${BASE}/tag/${labelId}`, token);
  if (!result.ok || !result.data) result = await callSuperFrete(`${BASE_V1}/tag/${labelId}`, token);
  return result;
}

async function main() {
  const envFile = fs.readFileSync('.env.production', 'utf8');
  const envConfig = envFile.split('\n').reduce((acc, line) => {
    const parts = line.split('=');
    if (parts.length >= 2) acc[parts[0].trim()] = parts.slice(1).join('=').trim();
    return acc;
  }, {});

  const supabase = createClient(envConfig['VITE_SUPABASE_URL'], envConfig['VITE_SUPABASE_ANON_KEY']);

  const { data: logConfig } = await supabase
    .from('logistics_config')
    .select('super_frete_token')
    .eq('id', 1)
    .single();
  const sfToken = logConfig.super_frete_token;

  // Search for specific orders
  const targets = ['OY4_3961', 'JXX_0894', 'MUX_2815'];
  for (const code of targets) {
    const { data: orders } = await supabase
      .from('orders')
      .select('id, status, superfrete_label_id, tracking_code')
      .ilike('id', `%${code}%`);
    
    if (!orders || orders.length === 0) {
      console.log(`\n❌ Order not found: ${code}`);
      continue;
    }

    for (const order of orders) {
      console.log(`\n${'='.repeat(60)}`);
      console.log(`Order: ${order.id}`);
      console.log(`DB Status: ${order.status} | Label: ${order.superfrete_label_id} | Tracking: ${order.tracking_code}`);

      if (!order.superfrete_label_id) {
        console.log('  ⚠️  No superfrete_label_id');
        continue;
      }

      const result = await getTrackingInfo(order.superfrete_label_id, sfToken);
      console.log(`SF API HTTP: ${result.status}`);
      if (result.data) {
        console.log(`SF Raw Status: "${result.data.status}"`);
        console.log(`SF Tracking: ${result.data.tracking || result.data.tracking_code}`);
        console.log(`SF Full Data:`, JSON.stringify(result.data, null, 2));
      } else {
        console.log(`SF Raw Response: ${result.raw}`);
      }
    }
  }
}

main().catch(console.error);
