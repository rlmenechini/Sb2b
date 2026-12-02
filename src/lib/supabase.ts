import { createClient } from '@supabase/supabase-js';

const rawUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

// No ambiente de produção, usamos o Proxy para evitar bloqueios de operadoras (Claro/DNS)
// O proxy resolve dinamicamente a origem atual para evitar problemas de CORS com www/sem-www
const isProd = import.meta.env.PROD;
const isVercel = typeof window !== 'undefined' && window.location.hostname.includes('vercel.app');
const proxyUrl = typeof window !== 'undefined' ? `${window.location.origin}/supabase-proxy.php` : rawUrl;
const supabaseUrl = (isProd && !isVercel) ? proxyUrl : rawUrl;

if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Missing Supabase environment variables. Please check your .env.local file.');
}

console.log('[Supabase] Init:', isProd ? 'Production (Proxy)' : 'Development', { url: supabaseUrl });

let activeTenantId: string | null = null;

export const setActiveTenantHeader = (tenantId: string | null) => {
    activeTenantId = tenantId;
};

export const getActiveTenantHeader = (): string | null => activeTenantId;

const withTenantHeader = (options?: RequestInit): RequestInit | undefined => {
    if (!activeTenantId) return options;
    const headers = new Headers(options?.headers || {});
    if (!headers.has('x-tenant-id')) {
        headers.set('x-tenant-id', activeTenantId);
    }
    return { ...options, headers };
};

const customFetch = async (url: RequestInfo | URL, options?: RequestInit) => {
    let fetchUrl = url.toString();
    
    // Storage uploads MUST bypass the proxy: the PHP proxy uses file_get_contents + CURLOPT_POSTFIELDS
    // which corrupts binary data (images/videos). Direct call to Supabase for /storage/v1/ paths.
    if (isProd && fetchUrl.includes('/storage/v1/') && fetchUrl.includes(proxyUrl)) {
        fetchUrl = fetchUrl.replace(proxyUrl, rawUrl);
    }
    
    const finalOptions = fetchUrl.includes('/storage/v1/') ? options : withTenantHeader(options);
    return fetch(fetchUrl, finalOptions);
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

// PHP proxy não suporta WebSocket (HTTP Upgrade) — bloqueia criação de WS antes mesmo do SDK tentar.
// Sobrescreve o WebSocket globalmente SOMENTE em produção não-Vercel.
if (isProd && !isVercel && typeof window !== 'undefined') {
    (window as any).__SupabaseOriginalWebSocket = window.WebSocket;
    (window as any).WebSocket = class NoOpWebSocket {
        static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
        readyState = 3; // CLOSED
        constructor(url: string) {
            // Bloqueia apenas conexões para o proxy PHP com path de realtime
            if (url.includes('supabase-proxy.php') || url.includes('/realtime/v1/')) {
                console.debug('[Supabase] WebSocket bloqueado (proxy PHP não suporta WS):', url);
                return;
            }
            // Permite outros WebSockets normalmente
            return new (window as any).__SupabaseOriginalWebSocket(url) as any;
        }
        send() {}
        close() {}
        addEventListener() {}
        removeEventListener() {}
    } as any;
}

// Cliente via Proxy (para Banco de Dados e Auth)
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
