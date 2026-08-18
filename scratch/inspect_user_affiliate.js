import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config({ path: '.env.production.local', override: true });

const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseKey = process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

async function inspectUser() {
  const email = 'adelfinoferreira@gmail.com';
  const { data: users, error } = await supabase
    .from('users')
    .select('*')
    .eq('email', email);

  if (error) {
    console.error("Error fetching user:", error);
    return;
  }

  if (!users || users.length === 0) {
    console.log("No user found with email:", email);
    return;
  }

  console.log("User record found:");
  console.log(JSON.stringify(users[0], null, 2));

  // Let's also check if they have any affiliate request or withdrawal request
  const userId = users[0].id;
  const { data: requests, error: reqErr } = await supabase
    .from('affiliate_requests')
    .select('*')
    .eq('id', userId); // sometimes requests use userId as the primary key, or there is a userId column

  if (reqErr) {
    // try filtering by managerId or checking table columns
    const { data: requests2, error: reqErr2 } = await supabase
      .from('affiliate_requests')
      .select('*')
      .limit(5);
    console.log("Sample affiliate requests:", requests2);
  } else {
    console.log("Affiliate requests for user:", requests);
  }
}

inspectUser().catch(console.error);
