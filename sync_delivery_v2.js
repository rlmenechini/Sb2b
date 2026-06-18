import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

async function callSF(endpoint, token) {
  const res = await fetch(endpoint, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/json',
      'User-Agent': 'Onbio App (integracao@onbio.eco.br)'
    }
  });
  const text = await res.text();
  try { return { ok: res.ok, status: res.status, data: JSON.parse(text) }; }
  catch { return { ok: false, status: res.status, data: null, raw: text.substring(0, 300) }; }
}

function mapStatus(rawStatus) {
  const s = (rawStatus || '').toLowerCase().trim();
  if (s.includes('entregue') || s.includes('delivered') || s.includes('retirado') ||
      s.includes('objeto entregue') || s.includes('delivery_done')) return 'DELIVERED';
  if (s.includes('postado') || s.includes('posted') || s.includes('trânsito') ||
      s.includes('transito') || s.includes('transit') || s.includes('saiu para') ||
      s.includes('out_for_delivery') || s.includes('transferência') ||
      s.includes('encaminhado')) return 'SHIPPED';
  return null;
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
  const BASE_V0 = 'https://api.superfrete.com/api/v0';
  const BASE_V1 = 'https://api.superfrete.com/api/v1';

  // PART 1: Fetch all SHIPPED orders
  const { data: orders } = await supabase
    .from('orders')
    .select('id, status, superfrete_label_id, tracking_code, carrier, created_at, tracking_history')
    .eq('status', 'SHIPPED')
    .not('superfrete_label_id', 'is', null)
    .order('created_at', { ascending: true });

  console.log(`\n🔍 Probing ${orders.length} SHIPPED orders via Superfrete V1 tracking endpoints...\n`);

  const deliveredOrders = [];
  
  for (const order of orders) {
    const { id, superfrete_label_id: labelId, tracking_code, carrier, created_at } = order;
    const daysSince = Math.floor((Date.now() - new Date(created_at).getTime()) / (1000 * 60 * 60 * 24));
    
    process.stdout.write(`\n[${id}] Label:${labelId} Tracking:${tracking_code} (${daysSince}d old)\n`);

    let status = null;
    let trackingEvents = [];

    // Try V1 tag endpoint (sometimes has more tracking events)
    const v1Tag = await callSF(`${BASE_V1}/tag/${labelId}`, sfToken);
    if (v1Tag.ok && v1Tag.data) {
      const rawStatus = v1Tag.data.status || v1Tag.data.order_status || '';
      status = mapStatus(rawStatus);
      if (rawStatus) process.stdout.write(`  V1 tag status: "${rawStatus}" → ${status || 'UNKNOWN'}\n`);
      
      // Check for tracking_events inside V1 response
      if (v1Tag.data.tracking_events?.length > 0) {
        const lastEvStatus = v1Tag.data.tracking_events[v1Tag.data.tracking_events.length - 1]?.status || '';
        process.stdout.write(`  V1 tracking events last: "${lastEvStatus}"\n`);
        if (mapStatus(lastEvStatus) === 'DELIVERED') status = 'DELIVERED';
        trackingEvents = v1Tag.data.tracking_events;
      }
    }

    // Try V0 user orders endpoint
    if (!status || status !== 'DELIVERED') {
      const v0Info = await callSF(`${BASE_V0}/order/info/${labelId}`, sfToken);
      if (v0Info.ok && v0Info.data) {
        const rawSt = v0Info.data.status || '';
        const mapped = mapStatus(rawSt);
        if (rawSt && rawSt !== 'posted') process.stdout.write(`  V0 info status: "${rawSt}" → ${mapped || 'UNKNOWN'}\n`);
        if (mapped === 'DELIVERED') status = 'DELIVERED';
        
        // Check service_delivered field
        if (v0Info.data.service_delivered) {
          process.stdout.write(`  V0 service_delivered field found!\n`);
          status = 'DELIVERED';
        }
      }
    }

    // Try Jadlog API directly for Jadlog codes
    if (status !== 'DELIVERED' && (tracking_code || '').startsWith('1319190')) {
      try {
        const jadlogRes = await fetch(`https://www.jadlog.com.br/jadlog/api/tracking.jad?cte=${tracking_code}`);
        if (jadlogRes.ok) {
          const jadlogData = await jadlogRes.json();
          process.stdout.write(`  Jadlog API data: ${JSON.stringify(jadlogData).substring(0, 200)}\n`);
          const jadlogStatus = jadlogData?.tracking?.lastOccurrence?.status || '';
          if (mapStatus(jadlogStatus) === 'DELIVERED') status = 'DELIVERED';
        }
      } catch {}
    }

    if (status === 'DELIVERED') {
      deliveredOrders.push({ id, labelId, tracking_code, trackingEvents });
      process.stdout.write(`  ✅ CONFIRMED DELIVERED!\n`);
    } else {
      process.stdout.write(`  ⏭️  Not confirmed as delivered\n`);
    }

    await new Promise(r => setTimeout(r, 300));
  }

  // PART 2: Update confirmed delivered orders
  if (deliveredOrders.length > 0) {
    console.log(`\n\n🚀 Updating ${deliveredOrders.length} confirmed delivered orders...`);
    for (const order of deliveredOrders) {
      const updates = { status: 'DELIVERED' };
      if (order.trackingEvents.length > 0) {
        updates.tracking_history = order.trackingEvents.map(ev => ({
          status: (ev.status || '').toUpperCase(),
          location: ev.location || 'SUPERFRETE',
          date: ev.created_at ? new Date(ev.created_at).toLocaleString('pt-BR') : new Date().toLocaleString('pt-BR'),
          description: ev.description || ev.message || ev.status
        }));
      }
      const { error } = await supabase.from('orders').update(updates).eq('id', order.id);
      if (error) console.log(`  ❌ Failed ${order.id}: ${error.message}`);
      else console.log(`  ✅ Updated ${order.id} → DELIVERED`);
    }
  }

  // PART 3: Summary  
  console.log('\n' + '═'.repeat(70));
  console.log(`📊 RESULT: ${deliveredOrders.length} orders confirmed as DELIVERED`);
  if (deliveredOrders.length === 0) {
    console.log('\n⚠️  CONCLUSION: Superfrete API does NOT expose delivery status from carriers.');
    console.log('   The delivery events are only available via Superfrete WEBHOOK.');
    console.log('\n   WEBHOOK URL to configure in Superfrete panel:');
    console.log('   https://kvidtdqphevzxbpbkadq.supabase.co/functions/v1/superfrete-webhook');
    console.log('\n   The webhook must be configured to send ALL tracking events including:');
    console.log('   - entregue / delivered events');
    console.log('   - postado / posted events');
    console.log('   - em trânsito / in transit events');
  }
}

main().catch(console.error);
