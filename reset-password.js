import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

async function resetPassword() {
    console.log('Reading .env.local...');
    try {
        const envFile = fs.readFileSync('.env.local', 'utf8');
        const envConfig = envFile.split('\n').reduce((acc, line) => {
            const parts = line.split('=');
            if (parts.length >= 2) {
                const key = parts[0].trim();
                const value = parts.slice(1).join('=').trim();
                acc[key] = value;
            }
            return acc;
        }, {});

        const supabaseUrl = envConfig['VITE_SUPABASE_URL'];
        const supabaseServiceKey = envConfig['SUPABASE_SERVICE_ROLE_KEY'];

        if (!supabaseUrl || !supabaseServiceKey) {
            console.error('Error: Mission VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
            console.log('Checking keys present:', Object.keys(envConfig));
            return;
        }

        // Initialize Supabase Admin Client
        const supabase = createClient(supabaseUrl, supabaseServiceKey, {
            auth: {
                autoRefreshToken: false,
                persistSession: false
            }
        });

        console.log('Searching for admin@nexus.com...');
        // List users (default page size 50 covers our small user base)
        const { data: { users }, error } = await supabase.auth.admin.listUsers();

        if (error) {
            console.error('Error listing users:', error);
            return;
        }

        const admin = users.find(u => u.email === 'admin@nexus.com');

        if (!admin) {
            console.error('User admin@nexus.com not found in Auth system!');
            return;
        }

        console.log(`Found user: ${admin.id}. Reseting password...`);
        const { data: updateData, error: updateError } = await supabase.auth.admin.updateUserById(
            admin.id,
            { password: 'Mudar@123' }
        );

        if (updateError) {
            console.error('Error updating password:', updateError);
        } else {
            console.log('Password updated successfully for admin@nexus.com to: Mudar@123');
        }

    } catch (err) {
        console.error('Unexpected error:', err);
    }
}

resetPassword();
