import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || '';

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkEvelin() {
  const { data, error } = await supabase
    .from('users')
    .select('id, name, email, role')
    .ilike('name', '%Evelin%Rochel%');

  if (error) {
    console.error('Error fetching user:', error);
  } else {
    console.log('Evelin user data:', data);
  }
}

checkEvelin();
