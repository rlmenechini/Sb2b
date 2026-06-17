import { createClient } from '@supabase/supabase-js';

const rawUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// No ambiente de produção, usamos o Proxy para evitar bloqueios de operadoras (Claro/DNS)
// O proxy resolve dinamicamente a origem atual para evitar problemas de CORS com www/sem-www
const isProd = import.meta.env.PROD;
const isVercel = typeof window !== 'undefined' && window.location.hostname.includes('vercel.app');
const proxyUrl = typeof window !== 'undefined' ? `${window.location.origin}/supabase-proxy.php` : 'https://onbio.eco.br/supabase-proxy.php';
const supabaseUrl = (isProd && !isVercel) ? proxyUrl : rawUrl;

if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Missing Supabase environment variables. Please check your .env.local file.');
}

console.log('[Supabase] Init:', isProd ? 'Production (Proxy)' : 'Development', { url: supabaseUrl });

const customFetch = async (url: RequestInfo | URL, options?: RequestInit) => {
    let fetchUrl = url.toString();
    
    if (isProd) {
        try {
            const role = window.localStorage.getItem('onbio_role');
            
            // OTIMIZAÇÃO: Apenas Administradores ignoram o proxy. 
            // Afiliados e Gestores DEVEM usar o proxy para evitar bloqueios de operadoras (Vivo/Claro) em mobile.
            if (role === 'ADMIN') {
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
    } as any,
    global: {
        fetch: customFetch
    }
});

// Cliente Direto (para Edge Functions - SEMPRE usa URL direta do Supabase)
// ⚠️ Edge Functions NÃO podem passar pelo proxy PHP pois ele não roteia /functions/v1/*
// O proxy retornaria o index.html do site em vez da resposta da função.
const directFetch = async (url: RequestInfo | URL, options?: RequestInit) => {
    let fetchUrl = url.toString();
    // Garante que Edge Functions sempre usem a URL real do Supabase, nunca o proxy
    if (isProd && fetchUrl.includes(proxyUrl)) {
        fetchUrl = fetchUrl.replace(proxyUrl, rawUrl);
    }
    return fetch(fetchUrl, options);
};

export const supabaseDirect = createClient(rawUrl, supabaseAnonKey, {
    auth: {
        persistSession: false,
    },
    realtime: {
        enabled: false
    } as any,
    global: {
        fetch: directFetch
    }
});
