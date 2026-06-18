import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

const envFile = fs.readFileSync('.env.production', 'utf8');
const envConfig = envFile.split('\n').reduce((acc, line) => {
  const parts = line.split('=');
  if (parts.length >= 2) acc[parts[0].trim()] = parts.slice(1).join('=').trim();
  return acc;
}, {});

const supabase = createClient(envConfig['VITE_SUPABASE_URL'], envConfig['VITE_SUPABASE_ANON_KEY']);

const orderIds = [
  'ord_moadaroy4_3961',
  'ord_zatce5jxx_0894',
  'ord_813etomux_2815',
];

for (const id of orderIds) {
  // Step 1: Check if the record exists and current status
  const { data: existing, error: readErr } = await supabase
    .from('orders')
    .select('id, status')
    .eq('id', id)
    .maybeSingle();

  if (readErr) {
    console.log(`READ ERROR ${id}: ${readErr.message}`);
    continue;
  }
  if (!existing) {
    console.log(`NOT FOUND in DB: ${id}`);
    continue;
  }
  console.log(`FOUND ${id} - current status: ${existing.status}`);

  // Step 2: Update to DELIVERED
  const { data, error } = await supabase
    .from('orders')
    .update({ status: 'DELIVERED' })
    .eq('id', id)
    .select('id, status');

  if (error) {
    console.log(`UPDATE ERROR ${id}: ${error.code} - ${error.message}`);
  } else if (data?.length) {
    console.log(`UPDATED ${id} -> ${data[0].status}`);
  } else {
    console.log(`UPDATE NO-OP ${id} (RLS blocked or no change - status was: ${existing.status})`);
  }
}
