const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

// Load environment variables manually
const envPath = path.resolve(__dirname, '../.env.production.local');
const envLocalPath = path.resolve(__dirname, '../.env.local');

let supabaseUrl = '';
let supabaseKey = '';

function parseEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf-8');
  content.split('\n').forEach(line => {
    const parts = line.split('=');
    if (parts.length >= 2) {
      const key = parts[0].trim();
      const val = parts.slice(1).join('=').trim().replace(/^["']|["']$/g, '');
      if (key === 'VITE_SUPABASE_URL') supabaseUrl = val;
      if (key === 'VITE_SUPABASE_SERVICE_ROLE_KEY' || key === 'VITE_SUPABASE_ANON_KEY') {
        if (!supabaseKey || key === 'VITE_SUPABASE_SERVICE_ROLE_KEY') {
          supabaseKey = val;
        }
      }
    }
  });
}

parseEnv(envLocalPath);
parseEnv(envPath);

console.log("Supabase URL:", supabaseUrl);
// Clean up url/key trailing escapes/whitespace
supabaseUrl = supabaseUrl.replace(/\\n/g, '').trim();
supabaseKey = supabaseKey.replace(/\\n/g, '').trim();

const supabase = createClient(supabaseUrl, supabaseKey);

async function runMigration() {
  const sql = `
    ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS discount_percentage numeric;
    ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS target_type text DEFAULT 'PRODUCT';
    ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS target_ids text[] DEFAULT '{}';
  `;

  console.log('Running SQL migration on Supabase...');
  const { data, error } = await supabase.rpc('execute_sql', { sql });
  
  if (error) {
    console.error('Error running SQL migration:', error);
  } else {
    console.log('Migration successfully completed! Result:', data);
  }
}

runMigration();
