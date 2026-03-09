import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config();

const supabase = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!);

async function checkOrders() {
    const { data, error } = await supabase
        .from('orders')
        .select('id, status, payment_id, payment_status, payment_status_detail, created_at')
        .in('id', ['S_1894', 'G_3924']);

    if (error) {
        console.error("Error fetching orders:", error);
    } else {
        console.log("Orders Data:", JSON.stringify(data, null, 2));
    }
}

checkOrders();
