import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config({ path: '.env.production.local', override: true });

const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseKey = process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

async function testUpdate() {
  console.log('Fetching a manager...');
  const { data: users, error: err1 } = await supabase.from('users').select('*').limit(1);
  
  if (err1 || !users || users.length === 0) {
    console.error('Error fetching users:', err1);
    return;
  }
  
  const user = users[0];
  console.log('Updating role to SUPERVISORA for user:', user.email);
  
  const { error: err2 } = await supabase.from('users').update({ role: 'SUPERVISORA' }).eq('id', user.id);
  
  if (err2) {
    console.error('Error updating:', JSON.stringify(err2, null, 2));
  } else {
    console.log('Update successful! Reverting...');
    await supabase.from('users').update({ role: user.role }).eq('id', user.id);
    console.log('Reverted.');
  }
}

testUpdate();
