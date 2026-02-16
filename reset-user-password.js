/**
 * Script para resetar senha de usuário no Supabase Auth
 * Uso: node reset-user-password.js <email> <nova-senha>
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
    console.error('❌ Erro: Variáveis de ambiente não encontradas!');
    console.error('Certifique-se de que VITE_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY estão definidas em .env.local');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});

async function resetUserPassword(email, newPassword) {
    try {
        console.log(`🔍 Buscando usuário: ${email}...`);

        // 1. Buscar usuário no Auth
        const { data: { users }, error: listError } = await supabase.auth.admin.listUsers();

        if (listError) {
            throw listError;
        }

        const user = users.find(u => u.email === email);

        if (!user) {
            console.error(`❌ Usuário ${email} não encontrado no Supabase Auth!`);
            process.exit(1);
        }

        console.log(`✅ Usuário encontrado! ID: ${user.id}`);

        // 2. Atualizar senha
        console.log(`🔐 Atualizando senha para: ${newPassword}...`);

        const { data, error } = await supabase.auth.admin.updateUserById(
            user.id,
            { password: newPassword }
        );

        if (error) {
            throw error;
        }

        console.log(`✅ Senha atualizada com sucesso!`);
        console.log(`\n📧 Email: ${email}`);
        console.log(`🔑 Nova senha: ${newPassword}`);
        console.log(`\n⚠️  O usuário pode fazer login agora com estas credenciais.`);

    } catch (error) {
        console.error('❌ Erro ao resetar senha:', error.message);
        process.exit(1);
    }
}

// Argumentos da linha de comando
const email = process.argv[2];
const newPassword = process.argv[3] || 'Onbio123';

if (!email) {
    console.error('❌ Uso: node reset-user-password.js <email> [nova-senha]');
    console.error('Exemplo: node reset-user-password.js pry@gmail.com Onbio123');
    process.exit(1);
}

resetUserPassword(email, newPassword);
