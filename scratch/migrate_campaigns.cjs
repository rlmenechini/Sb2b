const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
dotenv.config({ path: '.env.local' });
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseKey = process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
  const query = `
    ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS campaign_type text DEFAULT 'DEFAULT';
    ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS value_tiers jsonb DEFAULT '[]'::jsonb;
  `;
  // Using RPC to run raw SQL if available, or just outputting the script for manual run if not.
  // Wait, Supabase js client doesn't support raw SQL from client directly unless via RPC.
  console.log("Please run this in your Supabase SQL Editor:");
  console.log(query);
}

main();
