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

  // Inspect commissions columns
  console.log('\n--- Inspecting Commissions Schema ---');
  const { data: cols, error: colErr } = await supabase
    .rpc('inspect_table_columns', { table_name_param: 'commissions' });

  if (colErr) {
    console.log('RPC check failed (normal if function not exists). Running fallback query...');
    // Fallback: Query pg_attribute using custom SQL via supabase.rpc or a direct metadata query if possible
    // Since we don't have custom SQL rpc, let's fetch a single record if exists (which is empty)
    // or try querying an arbitrary schema table.
    // Let's run a raw SQL query by creating a temporary function or running a script that gets table schema info
    // Wait, let's write a simple script that executes a Postgres command or checks by inserting a test row
  } else {
    console.log(cols);
  }

  // Let's try to query the postgres catalog tables if allowed via REST (usually RLS blocks it, but worth a try)
  const { data: test, error: testErr } = await supabase
    .from('commissions')
    .select('*')
    .limit(1);
    
  console.log('Commissions query success, error status:', testErr ? testErr.message : 'No error');
}

main().catch(console.error);
