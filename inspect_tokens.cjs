const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({path: '.env.local'});

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

async function main() {
  const { data, error } = await supabase.from('invitation_links').select('*').limit(1);
  if (error) {
    console.error(error);
    return;
  }
  console.log('Invitation Link Row:', data);
}

main();
