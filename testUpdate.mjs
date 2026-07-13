import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://cnftwklhxknbrncezwgi.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNuZnR3a2xoeGtuYnJuY2V6d2dpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE1OTYwMTMsImV4cCI6MjA4NzE3MjAxM30.OdUvPkgHr_aH6FEp0WOY0z3HbbvcifqPcXitmdGyhmY';
const supabase = createClient(supabaseUrl, supabaseKey);

async function testUpdate() {
  console.log('Fetching a manager...');
  const { data: users, error: err1 } = await supabase.from('users').select('*').eq('role', 'MANAGER').limit(1);
  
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
