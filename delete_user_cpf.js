import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

const CPF = '10549963936';
const USER_ID = 'u_1781106428957';

async function main() {
  const envFile = fs.readFileSync('.env.production', 'utf8');
  const envConfig = envFile.split('\n').reduce((acc, line) => {
    const parts = line.split('=');
    if (parts.length >= 2) acc[parts[0].trim()] = parts.slice(1).join('=').trim();
    return acc;
  }, {});

  const supabase = createClient(envConfig['VITE_SUPABASE_URL'], envConfig['VITE_SUPABASE_SERVICE_KEY'] || envConfig['VITE_SUPABASE_ANON_KEY']);

  console.log(`🗑️  Deletando usuária com CPF ${CPF} (ID: ${USER_ID})...`);

  const { error, count } = await supabase
    .from('users')
    .delete({ count: 'exact' })
    .eq('id', USER_ID)
    .eq('cpf', CPF); // double safety check

  if (error) {
    console.log(`❌ Erro ao deletar: ${error.message}`);
    return;
  }

  console.log(`✅ Usuária deletada com sucesso! (${count ?? 1} registro removido)`);
  console.log(`   Nome : Ana Paula Sagaz`);
  console.log(`   Email: anapaulasagaz265@hotmail.com`);
  console.log(`   CPF  : ${CPF}`);
}

main().catch(console.error);
