
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

// Load env vars
// Parsing .env file manually because dotenv might not be installed or configured for this script location
const envFile = fs.readFileSync('.env.local', 'utf8');
const envConfig = envFile.split('\n').reduce((acc, line) => {
    const [key, value] = line.split('=');
    if (key && value) {
        acc[key.trim()] = value.trim().replace(/"/g, '').replace(/\r/g, '');
    }
    return acc;
}, {});

const supabaseUrl = envConfig['VITE_SUPABASE_URL'];
const supabaseKey = envConfig['VITE_SUPABASE_ANON_KEY'];

if (!supabaseUrl || !supabaseKey) {
    console.error('Missing Supabase credentials in .env');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function migrate() {
    console.log('Starting migration...');

    // 1. Fetch users without auth_id
    const { data: users, error } = await supabase
        .from('users')
        .select('*')
        .is('auth_id', null);

    if (error) {
        console.error('Error fetching users:', error);
        return;
    }

    console.log(`Found ${users.length} users to migrate.`);

    for (const user of users) {
        console.log(`Migrating ${user.email}...`);

        // 2. Sign Up
        const { data: authData, error: authError } = await supabase.auth.signUp({
            email: user.email,
            password: 'Mudar@123', // Temporary password
            options: {
                data: {
                    name: user.name,
                    role: user.role // storing role in metadata too
                }
            }
        });

        let authId = authData.user?.id;

        if (authError) {
            console.warn(`  - SignUp Error for ${user.email}:`, authError.message);
            // If user already exists, we can't get ID with anon key easily.
            // But we can try to signIn to get the ID?
            if (authError.message.includes('already registered')) {
                console.log(`  - Attempting sign in to get ID...`);
                const { data: loginData, error: loginError } = await supabase.auth.signInWithPassword({
                    email: user.email,
                    password: 'Mudar@123'
                });
                if (loginData.user) {
                    authId = loginData.user.id;
                    console.log(`  - Retrieved ID via login: ${authId}`);
                } else {
                    console.error(`  - Could not retrieve ID for existing user. They might have a different password.`);
                    continue;
                }
            } else {
                continue;
            }
        }

        if (authId) {
            // 3. Update public.users
            const { error: updateError } = await supabase
                .from('users')
                .update({ auth_id: authId })
                .eq('id', user.id);

            if (updateError) {
                console.error(`  - Failed to update public.users:`, updateError);
            } else {
                console.log(`  - Success! Linked to Auth ID: ${authId}`);
            }
        }
    }
    console.log('Migration finished.');
}

migrate();
