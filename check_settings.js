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

  // Fetch app settings
  console.log('\n--- Fetching app_settings ---');
  const { data: settings, error: setErr } = await supabase
    .from('app_settings')
    .select('*');

  if (setErr) {
    console.error('Error fetching app_settings:', setErr);
  } else {
    console.log(JSON.stringify(settings, null, 2));
  }

  // Fetch commission tiers
  console.log('\n--- Fetching commission_tiers ---');
  const { data: tiers, error: tierErr } = await supabase
    .from('commission_tiers')
    .select('*');

  if (tierErr) {
    console.error('Error fetching commission_tiers:', tierErr);
  } else {
    console.log(JSON.stringify(tiers, null, 2));
  }
}

main().catch(console.error);
