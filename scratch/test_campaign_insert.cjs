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

async function testInsert() {
  const payload = {
    name: "Test Campaign",
    objective: "Test objective",
    start_date: "2026-07-23T12:00:00Z",
    end_date: "2026-07-24T12:00:00Z",
    status: "DRAFT",
    product_ids: [],
    coupon_id: null,
    prize_description: null,
    prizes: [],
    sales_goal: null,
    revenue_goal: null,
    discount_percentage: 0.15,
    target_type: "PRODUCT",
    target_ids: []
  };

  console.log("Testing insert on 'campaigns' table...");
  const { data, error } = await supabase.from('campaigns').insert(payload).select();
  if (error) {
    console.error("Insert Error:", error);
  } else {
    console.log("Insert Success:", data);
    // clean up
    if (data && data[0]) {
      const { error: delErr } = await supabase.from('campaigns').delete().eq('id', data[0].id);
      console.log("Cleaned up test campaign:", delErr ? "failed" : "success");
    }
  }
}

testInsert();
