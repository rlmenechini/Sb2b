import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

async function main() {
  const envFile = fs.readFileSync('.env.production', 'utf8');
  const envConfig = envFile.split('\n').reduce((acc, line) => {
    const parts = line.split('=');
    if (parts.length >= 2) acc[parts[0].trim()] = parts.slice(1).join('=').trim();
    return acc;
  }, {});

  // Usamos a service key ou a key disponível para ter acesso a updates
  const supabase = createClient(envConfig['VITE_SUPABASE_URL'], envConfig['VITE_SUPABASE_SERVICE_KEY'] || envConfig['VITE_SUPABASE_ANON_KEY']);

  console.log('🔄 Buscando cadastros de afiliados pendentes de pagamento (PENDING_PAYMENT)...');

  // 1. Obter todas as requisições pendentes
  const { data: requests, error: reqErr } = await supabase
    .from('affiliate_requests')
    .select('*')
    .eq('status', 'PENDING_PAYMENT');

  if (reqErr) {
    console.error('❌ Erro ao buscar requisições:', reqErr.message);
    return;
  }

  console.log(`📋 Encontradas ${requests.length} requisições pendentes.`);

  let updatedCount = 0;

  for (const req of requests) {
    const email = req.data?.email?.trim()?.toLowerCase();
    if (!email) {
      console.log(`⚠️  Requisição ${req.id} sem e-mail válido.`);
      continue;
    }

    console.log(`👤 Verificando convite para: ${email} | Request ID: ${req.id}`);

    // Buscar se existe um link na tabela invitation_links que foi marcado como usado por este e-mail
    // ou cujo token foi usado mas o used_by_email não foi associado corretamente
    const { data: inviteLinks, error: linkErr } = await supabase
      .from('invitation_links')
      .select('*')
      .eq('used_by_email', email);

    if (linkErr) {
      console.error(`❌ Erro ao buscar link de convite para ${email}:`, linkErr.message);
      continue;
    }

    if (inviteLinks && inviteLinks.length > 0) {
      console.log(`   ✅ Link de convite já associado corretamente ao e-mail ${email}.`);
      updatedCount++;
    } else {
      // Se não achou por e-mail, vamos buscar se há algum link 'used = true' 
      // cujo manager_id bate com o da requisição e que foi marcado como usado recentemente 
      // e tentar associar o used_by_email (caso esteja nulo).
      console.log(`   🔍 Tentando associar link órfão para ${email}...`);
      
      const { data: unusedOrphan, error: orphanErr } = await supabase
        .from('invitation_links')
        .select('*')
        .eq('used', true)
        .is('used_by_email', null)
        .eq('manager_id', req.manager_id)
        .order('used_at', { ascending: false });

      if (orphanErr) {
        console.error(`   ❌ Erro ao buscar link órfão:`, orphanErr.message);
        continue;
      }

      if (unusedOrphan && unusedOrphan.length > 0) {
        // Associa o mais recente
        const linkToUpdate = unusedOrphan[0];
        console.log(`   ✏️  Associando token '${linkToUpdate.code}' ao e-mail '${email}'...`);
        
        const { error: updErr } = await supabase
          .from('invitation_links')
          .update({ used_by_email: email })
          .eq('id', linkToUpdate.id);

        if (updErr) {
          console.error(`   ❌ Erro ao associar token:`, updErr.message);
        } else {
          console.log(`   🎉 Token associado com sucesso!`);
          updatedCount++;
        }
      } else {
        console.log(`   ⚠️  Nenhum token queimado sem e-mail foi encontrado para este gestor.`);
      }
    }
  }

  console.log(`\n✅ Processo finalizado! ${updatedCount} de ${requests.length} cadastros pendentes estão validados e prontos para uso.`);
}

main().catch(console.error);
