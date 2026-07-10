import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.production') });

const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || '';

const supabase = createClient(supabaseUrl, supabaseKey);

async function test() {
  try {
    const { data: campaigns } = await supabase.from('campaigns').select('id, start_date, end_date, coupon_id').limit(1);
    if (!campaigns || campaigns.length === 0) {
      console.log('No campaigns found');
      return;
    }
    const campaign = campaigns[0];
    console.log('Testing campaign:', campaign.id);

    const { data: orders, error: ordersErr } = await supabase
      .from('orders')
      .select('affiliate_id, coupon_code, items')
      .eq('status', 'APPROVED')
      .not('affiliate_id', 'is', null)
      .gte('created_at', new Date(campaign.start_date).toISOString())
      .lte('created_at', new Date(campaign.end_date + 'T23:59:59.999Z').toISOString());

    if (ordersErr) throw new Error(`OrdersErr: ${ordersErr.message}`);

    console.log('Orders found:', orders?.length);

    console.log('Success');
  } catch (err: any) {
    console.error('Error:', err.message);
  }
}

test();
