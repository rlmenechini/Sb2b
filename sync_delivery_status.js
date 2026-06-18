import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

// Status mapping
function mapStatus(rawStatus) {
  const s = (rawStatus || '').toLowerCase().trim();
  if (s.includes('entregue') || s.includes('delivered') || s.includes('retirado') ||
      s === 'delivered' || s === 'entregue' || s.includes('objeto entregue')) {
    return 'DELIVERED';
  }
  if (s.includes('postado') || s.includes('posted') || s.includes('trânsito') ||
      s.includes('transito') || s.includes('transit') || s.includes('saiu para') ||
      s.includes('out_for_delivery') || s.includes('transferência') ||
      s.includes('encaminhado') || s.includes('forwarded') ||
      s.includes('recebido') || s.includes('conferido')) {
    return 'SHIPPED';
  }
  return null;
}

async function callSF(endpoint, token) {
  const res = await fetch(endpoint, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/json',
      'User-Agent': 'Onbio App (integracao@onbio.eco.br)'
    }
  });
  try { return { ok: res.ok, status: res.status, data: await res.json() }; }
  catch { return { ok: false, status: res.status, data: null }; }
}

// BrasilAPI for Correios codes ending in BR
async function checkCorreios(trackingCode) {
  try {
    const res = await fetch(`https://brasilapi.com.br/api/rastreio/v1/${trackingCode}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data?.historico?.length > 0 ? data.historico : null;
  } catch { return null; }
}

// Jadlog tracking via BrasilAPI (codes starting with 13191...)
async function checkJadlog(trackingCode) {
  // Jadlog codes: try as barcode via BrasilAPI
  try {
    const res = await fetch(`https://brasilapi.com.br/api/rastreio/v1/${trackingCode}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data?.historico?.length > 0 ? data.historico : null;
  } catch { return null; }
}

// Loggi tracking via their public API
async function checkLoggi(trackingCode) {
  try {
    // Loggi public tracking endpoint (no auth needed for public tracking)
    const res = await fetch(`https://www.loggi.com/rastreador/api/v1/tracking/${trackingCode}`, {
      headers: { 'Accept': 'application/json' }
    });
    if (res.ok) {
      const data = await res.json();
      if (data && (data.status || data.currentStatus)) return data;
    }

    // Alternative Loggi endpoint
    const res2 = await fetch(`https://api.loggi.com/api/v1/tracking/${trackingCode}`, {
      headers: { 'Accept': 'application/json' }
    });
    if (res2.ok) return await res2.json();
  } catch {}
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

  // Fetch ALL SHIPPED orders (not DELIVERED, not CANCELLED)
  const { data: orders } = await supabase
    .from('orders')
    .select('id, status, superfrete_label_id, tracking_code, tracking_history, carrier, created_at')
    .eq('status', 'SHIPPED')
    .not('superfrete_label_id', 'is', null)
    .order('created_at', { ascending: true });

  console.log(`\n📦 Found ${orders.length} SHIPPED orders to check for DELIVERED status\n`);
  console.log('─'.repeat(70));

  const results = { delivered: [], updated: [], skipped: [], errors: [] };

  for (const order of orders) {
    const { id, status, superfrete_label_id: labelId, tracking_code, carrier } = order;
    const carrierName = (carrier || '').toLowerCase();
    const trackCode = tracking_code || '';
    
    process.stdout.write(`\n[${id}] Label: ${labelId} | Tracking: ${trackCode} | Carrier: ${carrier || 'unknown'}\n`);

    let deliveredStatus = null;
    let deliveredEvents = [];

    try {
      // 1. Try BrasilAPI for Correios codes (end in BR)
      if (trackCode.toUpperCase().endsWith('BR')) {
        process.stdout.write(`   Checking BrasilAPI (Correios)...\n`);
        const events = await checkCorreios(trackCode);
        if (events && events.length > 0) {
          const lastEvent = events[0];
          deliveredStatus = mapStatus(lastEvent.status || '');
          deliveredEvents = events.map(h => ({
            status: (h.status || '').toUpperCase(),
            location: `${h.localidade || ''}/${h.uf || ''}`.trim().replace(/\/$/, ''),
            date: h.data || new Date().toISOString(),
            description: h.detalhes || h.status
          }));
          process.stdout.write(`   BrasilAPI Last Status: "${lastEvent.status}" → ${deliveredStatus || 'UNKNOWN'}\n`);
        } else {
          process.stdout.write(`   BrasilAPI returned no events\n`);
        }
      }

      // 2. Try Loggi API for Loggi tracking codes (SLGE, GQOX, UXD4, etc.)
      if (!deliveredStatus && (
        trackCode.startsWith('SLGE') || 
        trackCode.startsWith('GQOX') || 
        trackCode.startsWith('UXD4') ||
        trackCode.startsWith('LOGGI') ||
        carrierName.includes('loggi')
      )) {
        process.stdout.write(`   Checking Loggi tracking...\n`);
        const loggiData = await checkLoggi(trackCode);
        if (loggiData) {
          const rawSt = loggiData.status || loggiData.currentStatus || '';
          deliveredStatus = mapStatus(rawSt);
          process.stdout.write(`   Loggi Status: "${rawSt}" → ${deliveredStatus || 'UNKNOWN'}\n`);
        } else {
          process.stdout.write(`   Loggi API not accessible\n`);
        }
      }

      // 3. Try Jadlog for Jadlog tracking (13191900... codes)
      if (!deliveredStatus && (
        trackCode.startsWith('13191900') ||
        carrierName.includes('jadlog')
      )) {
        process.stdout.write(`   Checking Jadlog tracking...\n`);
        const events = await checkJadlog(trackCode);
        if (events && events.length > 0) {
          const lastEvent = events[0];
          deliveredStatus = mapStatus(lastEvent.status || '');
          deliveredEvents = events.map(h => ({
            status: (h.status || '').toUpperCase(),
            location: `${h.localidade || ''}/${h.uf || ''}`.trim().replace(/\/$/, ''),
            date: h.data || new Date().toISOString(),
            description: h.detalhes || h.status
          }));
          process.stdout.write(`   Jadlog Last Status: "${lastEvent.status}" → ${deliveredStatus || 'UNKNOWN'}\n`);
        }
      }

      // 4. Fallback: Check Superfrete API for any status update
      if (!deliveredStatus) {
        const sf = await callSF(`https://api.superfrete.com/api/v0/order/info/${labelId}`, sfToken);
        if (sf.ok && sf.data?.status) {
          const sfMapped = mapStatus(sf.data.status);
          process.stdout.write(`   SF Status fallback: "${sf.data.status}" → ${sfMapped || 'UNKNOWN'}\n`);
          if (sfMapped === 'DELIVERED') deliveredStatus = 'DELIVERED';
        }
        
        // Check updated_at vs created_at for stale shipped orders  
        const createdAt = new Date(order.created_at);
        const daysSinceCreated = (Date.now() - createdAt.getTime()) / (1000 * 60 * 60 * 24);
        if (daysSinceCreated > 15 && !deliveredStatus) {
          process.stdout.write(`   ⚠️  Order is ${Math.floor(daysSinceCreated)} days old - possibly delivered but cannot confirm via API\n`);
        }
      }

      // 5. Apply update if DELIVERED confirmed
      if (deliveredStatus === 'DELIVERED') {
        const updates = { status: 'DELIVERED' };
        if (deliveredEvents.length > 0) updates.tracking_history = deliveredEvents;

        const { error } = await supabase.from('orders').update(updates).eq('id', id);
        if (error) {
          process.stdout.write(`   ❌ Update failed: ${error.message}\n`);
          results.errors.push({ id, error: error.message });
        } else {
          process.stdout.write(`   ✅ UPDATED → DELIVERED\n`);
          results.delivered.push(id);
        }
      } else {
        process.stdout.write(`   ⏭️  No delivery confirmation found\n`);
        results.skipped.push(id);
      }

    } catch (err) {
      process.stdout.write(`   ❌ Exception: ${err.message}\n`);
      results.errors.push({ id, error: err.message });
    }

    await new Promise(r => setTimeout(r, 400));
  }

  console.log('\n' + '═'.repeat(70));
  console.log('📊 DELIVERY SYNC SUMMARY');
  console.log('═'.repeat(70));
  console.log(`✅ Marked DELIVERED: ${results.delivered.length} orders`);
  console.log(`⏭️  No confirmation:  ${results.skipped.length} orders`);
  console.log(`❌ Errors:            ${results.errors.length} orders`);
  
  if (results.delivered.length > 0) {
    console.log('\n📋 ORDERS MARKED AS DELIVERED:');
    results.delivered.forEach(id => console.log(`  - ${id}`));
  }
  
  if (results.skipped.length > 0) {
    console.log('\n⚠️  ORDERS NOT CONFIRMED (may need manual review):');
    results.skipped.forEach(id => console.log(`  - ${id}`));
  }
}

main().catch(console.error);
