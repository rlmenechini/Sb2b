const fs = require('fs');

const envFile = fs.readFileSync('.env.local', 'utf8');
const urlMatch = envFile.match(/VITE_SUPABASE_URL=(.*)/);
const keyMatch = envFile.match(/VITE_SUPABASE_ANON_KEY=(.*)/);

if (!urlMatch || !keyMatch) {
  console.error('Missing credentials');
  process.exit(1);
}

const url = urlMatch[1].trim();
const key = keyMatch[1].trim();

async function run() {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
  
  // Fetch users
  const res = await fetch(`${url}/rest/v1/users?select=id,name,role,manager_id,auth_id&limit=5`, {
    headers: {
      'apikey': key,
      'Authorization': `Bearer ${key}`
    }
  });
  
  const data = await res.json();
  console.log('Users:', JSON.stringify(data, null, 2));
}
run();
