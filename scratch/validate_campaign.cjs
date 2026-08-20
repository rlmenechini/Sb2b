process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
  // Fetch all campaigns and filter locally
  const { data: campaigns, error: campaignErr } = await supabase.from('campaigns').select('*');
  if (campaignErr) {
    console.error('Error fetching campaigns:', campaignErr);
    return;
  }
  
  const activeCampaigns = campaigns.filter(c => {
    const start = new Date(c.start_date);
    const end = new Date(c.end_date);
    const now = new Date();
    return now >= start && now <= end;
  });
  
  console.log('Active Campaigns:', activeCampaigns.map(c => ({ id: c.id, name: c.name, type: c.type })));

  if (!activeCampaigns || activeCampaigns.length === 0) {
    console.log('No active campaigns found based on dates.');
    return;
  }

  for (const campaign of activeCampaigns) {
    console.log(`\nValidating ranking for campaign: ${campaign.name} (${campaign.id})`);
    
    const start = new Date(campaign.start_date);
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(campaign.end_date);
    end.setUTCHours(23, 59, 59, 999);

    console.log(`Date range: ${start.toISOString()} to ${end.toISOString()}`);

    const { data: orders, error: ordersErr } = await supabase
      .from('orders')
      .select('id, affiliate_id, coupon_code, status, created_at, order_items (product_id, price, quantity)')
      .eq('status', 'APPROVED')
      .not('affiliate_id', 'is', null)
      .gte('created_at', start.toISOString())
      .lte('created_at', end.toISOString());

    if (ordersErr) {
      console.error('Error fetching orders:', ordersErr);
      continue;
    }
    console.log(`Found ${orders?.length || 0} valid orders in the period.`);

    let couponCodeStr = null;
    if (campaign.coupon_id) {
      const { data: coupon } = await supabase.from('coupons').select('code').eq('id', campaign.coupon_id).maybeSingle();
      if (coupon) couponCodeStr = coupon.code;
    }

    const revenueByAffiliate = {};

    (orders || []).forEach(o => {
      const items = (o.order_items || []);
      const usedCoupon = couponCodeStr && o.coupon_code && o.coupon_code.toLowerCase() === couponCodeStr.toLowerCase();
      
      let orderValidRevenue = 0;
      let matchedItems = 0;

      const pIds = campaign.product_ids || [];

      items.forEach(item => {
        if (usedCoupon || pIds.includes(item.product_id)) {
          orderValidRevenue += (item.price * item.quantity);
          matchedItems++;
        }
      });

      if (orderValidRevenue > 0) {
        if (!revenueByAffiliate[o.affiliate_id]) revenueByAffiliate[o.affiliate_id] = 0;
        revenueByAffiliate[o.affiliate_id] += orderValidRevenue;
        console.log(`- Order ${o.id}: counted R$${orderValidRevenue} for affiliate ${o.affiliate_id} (Coupon: ${usedCoupon}, Matched Items: ${matchedItems})`);
      }
    });

    console.log('Ranking (Top 10):', Object.entries(revenueByAffiliate).sort((a, b) => b[1] - a[1]).slice(0, 10));
  }
}
main();
