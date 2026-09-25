const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
dotenv.config({ path: '.env.local' });

// We need the service role key to bypass RLS, or we can use anon key if RLS allows reading.
// Wait, the previous agent might have used anon key. Let's try anon key first.
const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

async function run() {
  try {
    console.log("--- Checking order CPW_0963 ---");
    const { data: order, error: orderErr } = await supabase.from('orders').select('*').ilike('id', '%CPW_0963%').single();
    if (orderErr) console.log("Order Error:", orderErr);
    else console.log("Order:", { id: order.id, affiliate_id: order.affiliate_id, manager_id: order.manager_id, status: order.status });

    if (order) {
      console.log("\n--- Checking commissions for order ---");
      const { data: commissions, error: commErr } = await supabase.from('commissions').select('id, user_id, amount, type').eq('order_id', order.id);
      if (commErr) console.log("Commissions Error:", commErr);
      else {
        if (commissions) {
            for (let c of commissions) {
                const { data: user } = await supabase.from('users').select('name, role, manager_id').eq('id', c.user_id).single();
                console.log(`Commission: R$ ${c.amount} (${c.type}) -> User: ${user?.name} | Role: ${user?.role} | Manager: ${user?.manager_id}`);
            }
        }
      }
    }

    console.log("\n--- Checking Users (Izadora, Clayton, Maria) ---");
    const { data: users, error: userErr } = await supabase.from('users').select('id, name, role, manager_id').or('name.ilike.%Maria Ferreira%,name.ilike.%Clayton%,name.ilike.%Izadora%');
    if (userErr) console.log("Users Error:", userErr);
    else {
      console.log(users);
    }
  } catch(e) {
    console.error("Script error:", e);
  }
}

run();
