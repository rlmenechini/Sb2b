import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

async function main() {
  const envFile = fs.readFileSync('.env.production', 'utf8');
  const envConfig = envFile.split('\n').reduce((acc, line) => {
    const parts = line.split('=');
    if (parts.length >= 2) acc[parts[0].trim()] = parts.slice(1).join('=').trim();
    return acc;
  }, {});

  const supabase = createClient(envConfig['VITE_SUPABASE_URL'], envConfig['VITE_SUPABASE_ANON_KEY']);

  const { data: config, error } = await supabase
    .from('logistics_config')
    .select('*')
    .single();

  if (error) {
    console.error('Error fetching logistics config:', error);
    return;
  }

  console.log('Logistics Config:', JSON.stringify({
    ...config,
    superfrete_token: config.superfrete_token ? `MASKED_${config.superfrete_token.substring(0, 10)}...` : null
  }, null, 2));
}

main().catch(console.error);
