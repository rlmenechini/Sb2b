import { createClient } from '@supabase/supabase-js';

// Get these from your local environment since dotenv wasn't working
const supabaseUrl = process.argv[2];
const supabaseKey = process.argv[3];

if (!supabaseUrl || !supabaseKey) {
    console.error("Please provide URL and KEY as arguments.");
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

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
