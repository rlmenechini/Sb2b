const fs = require('fs');

const envFile = fs.readFileSync('.env.local', 'utf8');
const urlMatch = envFile.match(/VITE_SUPABASE_URL=(.*)/);
const keyMatch = envFile.match(/VITE_SUPABASE_ANON_KEY=(.*)/);

if (!urlMatch || !keyMatch) {
  console.error('Missing credentials');
  process.exit(1);
}, body: JSON.stringify({ name: 'GABRIELLY JACOMO MENECHINI TESTE' })

const url = urlMatch[1].trim();
const key = keyMatch[1].trim();

async function run() {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
  
  // Fetch users
  const res = await fetch(`${url}, body: JSON.stringify({ name: 'GABRIELLY JACOMO MENECHINI TESTE' })/rest/v1/users?id=eq.u_1774374061988select=id,name,role,manager_id,auth_id&limit=5`, {
    method: 'PATCH', headers: { 'Prefer': 'return=representation', 'Content-Type': 'application/json',
      'apikey': key,
      'Authorization': `Bearer ${key}, body: JSON.stringify({ name: 'GABRIELLY JACOMO MENECHINI TESTE' })`
    }, body: JSON.stringify({ name: 'GABRIELLY JACOMO MENECHINI TESTE' })
  }, body: JSON.stringify({ name: 'GABRIELLY JACOMO MENECHINI TESTE' }));
  
  const data = await res.json();
  console.log('Users:', JSON.stringify(data, null, 2));
}, body: JSON.stringify({ name: 'GABRIELLY JACOMO MENECHINI TESTE' })
run();
