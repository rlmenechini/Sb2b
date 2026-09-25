require('dotenv').config({ path: '.env.vercel.check' });
const { createClient } = require('@supabase/supabase-js');
const supabase = createClient('https://cnftwklhxknbrncezwgi.supabase.co', process.env.VITE_SUPABASE_ANON_KEY.replace(/\\n|\"/g, '').trim());
supabase.from('payment_queue').select('*').order('created_at', { ascending: false }).limit(5).then(res => console.log(JSON.stringify(res.data, null, 2)));
