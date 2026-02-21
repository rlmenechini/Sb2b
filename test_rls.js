require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function testQuery() {
    const email = 'test_user5418718666135794346@testuser.com';

    // Test as anonymous
    console.log('Testing as anon...');
    let res = await supabase.from('users').select('*').eq('email', email);
    console.log('Anon Result length:', res.data ? res.data.length : 0, 'Error:', res.error);

    // Authenticate
    const { data, error } = await supabase.auth.signInWithPassword({
        email: email,
        password: 'Onbio123' // Or test password, let's just see anon first
    });

    if (data.user) {
        console.log('Authenticated successfully. Testing as auth user...');
        res = await supabase.from('users').select('*').eq('email', email);
        console.log('Auth Result length:', res.data ? res.data.length : 0, 'Error:', res.error);
    } else {
        console.log('Auth failed', error);
    }
}

testQuery();
