import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function testLogin() {
    console.log('Attempting login for ricardomenechini@gmail.com...');
    const { data, error } = await supabase.auth.signInWithPassword({
        email: 'ricardomenechini@gmail.com',
        password: 'Onbio123'
    });

    if (error) {
        console.error('Login Failed:', error);
    } else {
        console.log('Login Succeeded!', data.user.id);
    }
}

testLogin();
