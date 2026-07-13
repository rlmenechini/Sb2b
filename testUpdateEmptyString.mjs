import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://cnftwklhxknbrncezwgi.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNuZnR3a2xoeGtuYnJuY2V6d2dpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE1OTYwMTMsImV4cCI6MjA4NzE3MjAxM30.OdUvPkgHr_aH6FEp0WOY0z3HbbvcifqPcXitmdGyhmY';
const supabase = createClient(supabaseUrl, supabaseKey);

async function testUpdate() {
  const { data: users, error: err1 } = await supabase.from('users').select('*').limit(1);
  const user = users[0];
  
  const finalPayload = { manager_id: '' };
  const { data, error: err2 } = await supabase.from('users').update(finalPayload).eq('id', user.id).select();
  
  console.log('Update result data:', data);
  console.log('Update result error:', err2);
}

testUpdate();
