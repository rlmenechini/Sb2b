import { createClient } from '@supabase/supabase-js';

// Lê variáveis de ambiente injetadas pelo node --env-file
const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseServiceKey = process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;

console.log('=== DIAGNÓSTICO TRIGGER handle_new_user ===');
console.log('URL:', supabaseUrl ? supabaseUrl.substring(0, 40) + '...' : 'AUSENTE');
console.log('Service Key:', supabaseServiceKey ? 'PRESENTE' : 'AUSENTE');
console.log('Anon Key:', supabaseAnonKey ? 'PRESENTE' : 'AUSENTE');
console.log('');

const EMAIL = 'teste86@gmail.com';
const CPF_CLEAN = '55693138003';

// Usar service_role para ter acesso total (bypass RLS)
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

async function run() {
  // 1. Tentar um signUp de teste e capturar o erro real
  const supabaseAnon = createClient(supabaseUrl, supabaseAnonKey);
  
  console.log('1. Tentando signUp com supabase anon para capturar o erro real...');
  const { data, error: signUpError } = await supabaseAnon.auth.signUp({
    email: EMAIL,
    password: 'Teste@123456',
    options: {
      data: {
        name: 'Teste Diagnóstico',
        cpf: CPF_CLEAN,
        gender: 'M',
        birth_date: '1990-01-01',
        phone: '11999999999',
        address: {
          street: 'Rua Teste',
          number: '123',
          neighborhood: 'Bairro Teste',
          city: 'São Paulo',
          state: 'SP',
          zipCode: '01310000'
        }
      }
    }
  });

  if (signUpError) {
    console.log('   ERRO NO SIGNUP:', signUpError.message);
    console.log('   Status:', signUpError.status);
    console.log('   Detalhes:', JSON.stringify(signUpError, null, 2));
  } else if (data.user) {
    console.log('   OK - signUp retornou user:', data.user.id);
    console.log('   identities:', data.user.identities?.length, 'item(s)');
    
    if (data.user.identities?.length === 0) {
      console.log('   AVISO: identities vazio = email já existe no auth!');
    }
    
    // Tentar limpar o usuário de teste usando admin
    console.log('\n   Limpando usuário de teste...');
    const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(data.user.id);
    if (delErr) console.log('   Falha ao limpar:', delErr.message);
    else console.log('   Usuário de teste removido.');
  }

  console.log('\n2. Verificando tabela users (admin - bypass RLS)...');
  
  if (!supabaseServiceKey) {
    console.log('   ATENÇÃO: VITE_SUPABASE_SERVICE_ROLE_KEY não está definida no .env.local');
    console.log('   Não é possível verificar o estado interno sem a service_role key.');
    return;
  }
  
  const { data: usersData, error: usersErr } = await supabaseAdmin
    .from('users')
    .select('id, email, cpf, role, created_at, auth_id')
    .or(`email.ilike.${EMAIL},cpf.eq.${CPF_CLEAN}`)
    .limit(5);

  if (usersErr) console.log('   ERRO:', usersErr.message);
  else if (usersData?.length > 0) {
    console.log('   ENCONTRADO em users:');
    usersData.forEach(u => console.log(`     id=${u.id} email=${u.email} cpf=${u.cpf} role=${u.role} auth_id=${u.auth_id}`));
  } else {
    console.log('   OK - Não encontrado em users. O trigger provavelmente está falhando.');
  }

  // 3. Verificar se existe no auth.users via admin
  console.log('\n3. Verificando auth.users via admin...');
  if (supabaseServiceKey) {
    const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.listUsers();
    if (authErr) {
      console.log('   ERRO ao listar auth users:', authErr.message);
    } else {
      const found = authData.users?.find(u => u.email?.toLowerCase() === EMAIL.toLowerCase());
      if (found) {
        console.log('   ENCONTRADO no auth.users:', found.id, found.email, 'confirmed:', found.email_confirmed_at ? 'SIM' : 'NÃO');
        console.log('   Isso significa que o auth.users tem o email mas o trigger falhou ao criar em users!');
      } else {
        console.log('   Não encontrado em auth.users');
      }
    }
  }

  console.log('\n=== FIM DO DIAGNÓSTICO ===');
}

run().catch(console.error);
