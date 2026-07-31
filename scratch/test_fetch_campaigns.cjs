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

async function testFetch() {
  const { data, error } = await supabase.from('campaigns').select('*');
  if (error) {
    console.error("Fetch Error:", error);
  } else {
    console.log("Raw Campaigns in DB:", data);
    try {
      const mapped = data.map(c => ({
        id: c.id,
        name: c.name,
        objective: c.objective,
        startDate: c.start_date,
        endDate: c.end_date,
        status: c.status,
        productIds: c.product_ids || [],
        couponId: c.coupon_id,
        prizeDescription: c.prize_description,
        prizes: c.prizes || [],
        salesGoal: c.sales_goal,
        revenueGoal: c.revenue_goal,
        salesAchieved: c.sales_achieved,
        revenueAchieved: c.revenue_achieved,
        createdAt: c.created_at,
        updatedAt: c.updated_at,
        discountPercentage: c.discount_percentage !== null ? parseFloat(c.discount_percentage) : undefined,
        targetType: c.target_type || undefined,
        targetIds: c.target_ids || []
      }));
      console.log("Mapped Campaigns successfully:", mapped);
    } catch (e) {
      console.error("Mapping Error:", e);
    }
  }
}

testFetch();
