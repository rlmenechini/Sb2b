import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

// ── Status mapping (mirrors superfrete-webhook logic) ─────────────────────────
function mapSuperFreteStatus(rawStatus) {
  const s = (rawStatus || '').toLowerCase();
  if (
    s.includes('entregue') || s.includes('delivered') || s.includes('retirado')
  ) return 'DELIVERED';
  if (
    s.includes('postado') || s.includes('posted') ||
    s.includes('trânsito') || s.includes('transito') || s.includes('transit') ||
    s.includes('saiu para entrega') || s.includes('out_for_delivery') ||
    s.includes('transferência') || s.includes('transferencia') || s.includes('transfer') ||
    s.includes('encaminhado') || s.includes('forwarded') ||
    s.includes('recebido') || s.includes('conferido') || s.includes('retirada')
  ) return 'SHIPPED';
  return null; // unknown → skip
}

// ── Superfrete API helper ──────────────────────────────────────────────────────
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
  try { return { ok: res.ok, data: JSON.parse(text) }; } catch { return { ok: false, data: null }; }
}

async function getTrackingInfo(labelId, token) {
  const BASE = 'https://api.superfrete.com/api/v0';
  let result = await callSuperFrete(`${BASE}/order/info/${labelId}`, token);
  if (!result.ok || !result.data) {
    result = await callSuperFrete(`${BASE}/tag/${labelId}`, token);
  }
  if (!result.ok || !result.data) {
    const BASE_V1 = 'https://api.superfrete.com/api/v1';
    result = await callSuperFrete(`${BASE_V1}/tag/${labelId}`, token);
  }
  return result;
}

// ── BrasilAPI Correios helper ──────────────────────────────────────────────────
async function getBrasilAPITracking(trackingCode) {
  try {
    const res = await fetch(`https://brasilapi.com.br/api/rastreio/v1/${trackingCode}`);
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

// ── Main ───────────────────────────────────────────────────────────────────────
async function main() {
  const envFile = fs.readFileSync('.env.production', 'utf8');
  const envConfig = envFile.split('\n').reduce((acc, line) => {
    const parts = line.split('=');
    if (parts.length >= 2) acc[parts[0].trim()] = parts.slice(1).join('=').trim();
    return acc;
  }, {});

  const supabase = createClient(envConfig['VITE_SUPABASE_URL'], envConfig['VITE_SUPABASE_ANON_KEY']);

  // 1. Fetch Superfrete token
  const { data: logConfig, error: logErr } = await supabase
    .from('logistics_config')
    .select('super_frete_token, is_sandbox')
    .eq('id', 1)
    .single();

  if (logErr || !logConfig?.super_frete_token) {
    console.error('❌ Failed to fetch logistics config:', logErr);
    return;
  }
  const sfToken = logConfig.super_frete_token;
  console.log('✅ Superfrete token loaded. Sandbox:', logConfig.is_sandbox);

  // 2. Fetch all non-final orders that have a superfrete_label_id
  const { data: orders, error: ordersErr } = await supabase
    .from('orders')
    .select('id, status, superfrete_label_id, tracking_code, tracking_history, carrier')
    .not('superfrete_label_id', 'is', null)
    .not('status', 'in', '("DELIVERED","CANCELLED")')
    .order('created_at', { ascending: true });

  if (ordersErr) {
    console.error('❌ Error fetching orders:', ordersErr);
    return;
  }

  console.log(`\n📦 Found ${orders.length} active orders to sync (DELIVERED & CANCELLED excluded)\n`);
  console.log('─'.repeat(70));

  const results = { updated: [], skipped: [], errors: [] };

  for (const order of orders) {
    const { id, status: currentStatus, superfrete_label_id: labelId, tracking_code, tracking_history } = order;
    process.stdout.write(`\n[${id}] Label: ${labelId} | Current: ${currentStatus}\n`);

    try {
      // 3. Query Superfrete API
      const sfResult = await getTrackingInfo(labelId, sfToken);
      let sfStatus = null;
      let sfTrackingCode = tracking_code;
      let trackingEvents = [];

      if (sfResult.ok && sfResult.data) {
        sfStatus = sfResult.data.status || null;
        sfTrackingCode = sfResult.data.tracking || sfResult.data.tracking_code || sfResult.data.protocol || tracking_code;
        
        // Build tracking events from Superfrete
        if (sfResult.data.tracking_events) {
          trackingEvents = sfResult.data.tracking_events;
        }

        process.stdout.write(`   SF Status: ${sfStatus} | SF Tracking: ${sfTrackingCode}\n`);
      } else {
        process.stdout.write(`   ⚠️  Superfrete API returned no data for label ${labelId}\n`);
      }

      // 4. Query BrasilAPI for Correios (tracking code ending with BR)
      const trackCode = sfTrackingCode || tracking_code || '';
      if (trackCode && trackCode.toUpperCase().endsWith('BR')) {
        process.stdout.write(`   Querying BrasilAPI for ${trackCode}...\n`);
        const brasilData = await getBrasilAPITracking(trackCode);
        if (brasilData?.historico?.length > 0) {
          // Use the most recent event from BrasilAPI
          const lastEvent = brasilData.historico[0];
          const brasilStatus = lastEvent.status || '';
          
          // BrasilAPI events override Superfrete for status mapping
          sfStatus = brasilStatus;
          
          // Build full history from BrasilAPI
          trackingEvents = brasilData.historico.map(h => ({
            status: h.status,
            location: `${h.localidade || ''}/${h.uf || ''}`.trim().replace(/\/$/, ''),
            created_at: h.data,
            description: h.detalhes || h.status
          }));
          
          process.stdout.write(`   BrasilAPI Last Status: ${brasilStatus} | Events: ${trackingEvents.length}\n`);
        } else {
          process.stdout.write(`   BrasilAPI returned no events for ${trackCode}\n`);
        }
      }

      // 5. Map raw status to our system status
      const newSystemStatus = mapSuperFreteStatus(sfStatus);
      process.stdout.write(`   Mapped Status: ${newSystemStatus || 'UNKNOWN (skip)'}\n`);

      // 6. Build updates
      const updates = {};

      // Update tracking code if changed
      if (sfTrackingCode && sfTrackingCode !== tracking_code) {
        updates.tracking_code = sfTrackingCode;
      }

      // Update status if it changed and we have a valid mapping
      if (newSystemStatus && newSystemStatus !== currentStatus) {
        updates.status = newSystemStatus;
      }

      // Build tracking history (merge new events, avoid duplicates)
      if (trackingEvents.length > 0) {
        const formattedHistory = trackingEvents.map(ev => ({
          status: (ev.status || 'ATUALIZAÇÃO').toUpperCase(),
          location: ev.location || ev.localidade || 'SUPERFRETE',
          date: ev.created_at ? new Date(ev.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : new Date().toLocaleString('pt-BR'),
          description: ev.description || ev.detalhes || ev.message || `Status: ${ev.status}`
        }));

        // Always set full history from API (authoritative source)
        updates.tracking_history = formattedHistory;
      }

      // 7. Apply updates if any
      if (Object.keys(updates).length > 0) {
        const { error: updateErr } = await supabase
          .from('orders')
          .update(updates)
          .eq('id', id);

        if (updateErr) {
          process.stdout.write(`   ❌ Update failed: ${updateErr.message}\n`);
          results.errors.push({ id, error: updateErr.message });
        } else {
          const changes = Object.keys(updates).join(', ');
          process.stdout.write(`   ✅ Updated: ${changes}\n`);
          results.updated.push({
            id,
            from: currentStatus,
            to: updates.status || currentStatus,
            changes
          });
        }
      } else {
        process.stdout.write(`   ⏭️  No changes needed\n`);
        results.skipped.push({ id, reason: 'no changes' });
      }

      // Small delay to avoid rate limiting
      await new Promise(r => setTimeout(r, 300));

    } catch (err) {
      process.stdout.write(`   ❌ Exception: ${err.message}\n`);
      results.errors.push({ id, error: err.message });
    }
  }

  // 8. Summary
  console.log('\n' + '═'.repeat(70));
  console.log('📊 SYNC SUMMARY');
  console.log('═'.repeat(70));
  console.log(`✅ Updated:  ${results.updated.length} orders`);
  console.log(`⏭️  Skipped:  ${results.skipped.length} orders (no changes)`);
  console.log(`❌ Errors:   ${results.errors.length} orders`);

  if (results.updated.length > 0) {
    console.log('\n📋 UPDATED ORDERS:');
    results.updated.forEach(r => {
      const statusChange = r.from !== r.to ? `${r.from} → ${r.to}` : r.from;
      console.log(`  - ${r.id} | ${statusChange} | Fields: ${r.changes}`);
    });
  }

  if (results.errors.length > 0) {
    console.log('\n⚠️  ERRORS:');
    results.errors.forEach(r => console.log(`  - ${r.id}: ${r.error}`));
  }
}

main().catch(console.error);
