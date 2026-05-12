import { createClient } from '@supabase/supabase-js';

const rawUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// No ambiente de produo, usamos o Proxy para evitar bloqueios de operadoras (Claro/DNS)
// O proxy est em onbio.eco.br/supabase-proxy.php
const isProd = import.meta.env.PROD;
const proxyUrl = 'https://onbio.eco.br/supabase-proxy.php';
const supabaseUrl = isProd ? proxyUrl : rawUrl;

if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Missing Supabase environment variables. Please check your .env.local file.');
}

console.log('[Supabase] Init:', isProd ? 'Production (Proxy)' : 'Development', { url: supabaseUrl });

const customFetch = async (url: RequestInfo | URL, options?: RequestInit) => {
    let fetchUrl = url.toString();
    
    if (isProd) {
        try {
            const role = window.localStorage.getItem('onbio_role');
            
            // Se for Administrador ou Gestor, ignoramos o proxy para evitar gargalos ou falhas de cabeçalho
            // Mantemos o proxy apenas para clientes (CUSTOMER) para evitar bloqueios de operadoras (Vivo/Claro)
            if (role && role !== 'CUSTOMER') {
                fetchUrl = fetchUrl.replace(proxyUrl, rawUrl);
            }
        } catch (e) {
            console.error('Erro ao ler role no proxy:', e);
        }
    }
    
    return fetch(fetchUrl, options);
};

// Cliente via Proxy (para Banco de Dados e Auth)
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
        persistSession: true,
        autoRefreshToken: true,
    },
    realtime: {
        enabled: false
    },
    global: {
        fetch: customFetch
    }
});

// Cliente Direto (para Edge Functions - evita erros 401/403 do Proxy)
// OTIMIZAÇÃO: Usamos o supabaseUrl (que trata o proxy) para evitar bloqueios de operadoras
export const supabaseDirect = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
        persistSession: false, // O carrossel de auth já é gerenciado pelo cliente principal
    },
    realtime: {
        enabled: false
    },
    global: {
        fetch: customFetch
    }
});
