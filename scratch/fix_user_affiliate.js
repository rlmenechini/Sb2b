import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config({ path: '.env.production.local', override: true });

const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseKey = process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

const generateAffiliateCode = () => {
  const part1 = Date.now().toString().slice(-4);
  const part2 = Math.floor(Math.random() * 100).toString().padStart(2, '0');
  return `${part1}${part2}`;
};

async function fixUser() {
  const email = 'adelfinoferreira@gmail.com';
  
  // 1. Fetch user to verify
  const { data: users, error: fetchErr } = await supabase
    .from('users')
    .select('id, name, affiliate_code, role')
    .eq('email', email);

  if (fetchErr) {
    console.error("Error fetching user:", fetchErr);
    return;
  }

  if (!users || users.length === 0) {
    console.log("No user found with email:", email);
    return;
  }

  const user = users[0];
  if (user.affiliate_code) {
    console.log(`User ${email} already has affiliate code: ${user.affiliate_code}`);
    return;
  }

  const newCode = generateAffiliateCode();
  console.log(`Generating code ${newCode} for user ${user.name} (${user.id}, role: ${user.role})...`);

  // 2. Update user
  const { data: updated, error: updateErr } = await supabase
    .from('users')
    .update({ affiliate_code: newCode })
    .eq('id', user.id)
    .select();

  if (updateErr) {
    console.error("Error updating user:", updateErr);
  } else {
    console.log("User updated successfully:", updated[0]);
  }
}

fixUser().catch(console.error);
