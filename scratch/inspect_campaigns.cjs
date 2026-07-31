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

supabaseUrl = supabaseUrl.replace(/\\n/g, '').trim();
supabaseKey = supabaseKey.replace(/\\n/g, '').trim();

const supabase = createClient(supabaseUrl, supabaseKey);

async function inspectCampaigns() {
  const { data, error } = await supabase.from('campaigns').select('name, start_date, end_date').limit(5);
  if (error) {
    console.error(error);
  } else {
    console.log("Raw Campaigns Dates from DB:", data);
  }
}

inspectCampaigns();
