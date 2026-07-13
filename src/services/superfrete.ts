import { supabase } from '../lib/supabase';

const SUPABASE_RAW_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Nova implementação híbrida: usa proxy apenas se for ambiente de produção fora da Vercel (Hostinger)
const invokeEdgeFunction = async (functionName: string, body: any): Promise<any> => {
    let url = `${SUPABASE_RAW_URL}/functions/v1/${functionName}`;
    let payload = body;

    // Detectar se está rodando no domínio de produção (Hostinger) ou na Vercel
    if (typeof window !== 'undefined' && import.meta.env.PROD) {
        const hostname = window.location.hostname;
        const isVercel = hostname.includes('vercel.app');
        
        // Se for produção E NÃO for Vercel, assume que é Hostinger e usa o proxy PHP
        if (!isVercel) {
            const EDGE_PROXY_URL = `${window.location.origin}/edge-function-proxy.php`;
            url = `${EDGE_PROXY_URL}?v=${Date.now()}`;
            payload = { ...body, _fn: functionName }; // o proxy exige _fn para saber qual função chamar
        }
    }

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
            'apikey': SUPABASE_ANON_KEY,
        },
        body: JSON.stringify(payload)
    });
    
    if (!response.ok) {
        const errText = await response.text().catch(() => response.statusText);
        throw new Error(`[v1.2.1] Edge Function error (${response.status}): ${errText.substring(0, 200)}`);
    }
    
    try {
        return await response.json();
    } catch (e) {
        const text = await response.text().catch(() => 'No body');
        throw new Error(`[v1.2.1] Erro ao processar JSON: ${text.substring(0, 300)}`);
    }
};

export interface ShippingItem {
    weight: number; // kg
    height: number; // cm
    width: number; // cm
    length: number; // cm
    quantity: number;
}

export interface ShippingQuoteResponse {
    id: number;
    name: string;
    price: string;
    custom_price: string;
    discount: string;
    currency: string;
    delivery_time: number;
    delivery_range: {
        min: number;
        max: number;
    };
    custom_delivery_time: number;
    custom_delivery_range: {
        min: number;
        max: number;
    };
    packages: any[];
    additional_services: {
        receipt: boolean;
        own_hand: boolean;
        collect: boolean;
    };
    company: {
        id: number;
        name: string;
        picture: string;
    };
    error?: string;
    has_error?: boolean;
}

export const calculateFreight = async (
    items: ShippingItem[],
    originZip: string,
    destinationZip: string,
    token: string,
    isSandbox?: boolean,
    totalValue?: number
): Promise<ShippingQuoteResponse[]> => {
    try {
        console.log("=== [CHECKOUT] Calculando Frete ===");
        console.log("Items enviados:", JSON.stringify(items, null, 2));
        console.log("Origin:", originZip, "Destination:", destinationZip);
        console.log("Total Value:", totalValue);

        const data = await invokeEdgeFunction('calculate-shipping', {
                action: 'calculate',
                items,
                originZip,
                destinationZip,
                token,
                isSandbox,
                totalValue
            });

        if (data && (data.error || data.message)) {
            if (!Array.isArray(data)) {
                throw new Error(data.error || data.message);
            }
        }

        return Array.isArray(data) ? data : (data ? [data] : []);
    } catch (err: any) {
        console.error("Erro no cálculo de frete:", err);
        throw err;
    }
};

const findLabelUrl = (obj: any): string => {
    if (!obj) return '';
    if (typeof obj === 'string') {
        const lower = obj.toLowerCase();
        if (lower.startsWith('http') && (lower.includes('pdf') || lower.includes('print') || lower.includes('etiqueta') || lower.includes('tagview') || lower.includes('receipt'))) {
            return obj;
        }
        return '';
    }
    if (Array.isArray(obj)) {
        for (const item of obj) {
            const url = findLabelUrl(item);
            if (url) return url;
        }
    } else if (typeof obj === 'object') {
        for (const key of Object.keys(obj)) {
            const url = findLabelUrl(obj[key]);
            if (url) return url;
        }
    }
    return '';
};

export const emitShippingLabel = async (
    orderData: any,
    token: string,
    isSandbox?: boolean
): Promise<{ tracking: string; labelUrl: string; labelId: string }> => {
    try {
        console.log("=== [SuperFrete] Iniciando geração de etiqueta otimizada ===");

        const data = await invokeEdgeFunction('calculate-shipping', {
                action: 'emit-label',
                orderData,
                token,
                isSandbox
            });

        if (data?.error || data?.message) {
            const errorMsg = data?.error || data?.message || 'Erro desconhecido na geração da etiqueta';
            const details = data?.details ? JSON.stringify(data.details) : '';
            throw new Error(`${errorMsg} ${details}`);
        }

        console.log("[SuperFrete] Resposta da geração otimizada:", JSON.stringify(data, null, 2));

        const labelId = String(data.id || '');
        const tracking = data.tracking || data.tracking_code || data.protocol || '';
        const labelUrl = findLabelUrl(data) || data.print?.url || data.receipt?.url || data.receipt || '';

        console.log(`[SuperFrete] Geração concluída - ID: ${labelId}, Tracking: ${tracking}, URL: ${labelUrl}`);

        return {
            tracking,
            labelUrl,
            labelId
        };

    } catch (err: any) {
        console.error("Erro na emissão de etiqueta:", err);
        throw err;
    }
}

export const syncTrackingInfo = async (
    labelId: string,
    token: string,
    isSandbox?: boolean,
    orderCreatedAt?: string
): Promise<{ tracking: string; status: string; history: any[]; labelUrl?: string; isSandboxMock?: boolean }> => {
    try {
        const data = await invokeEdgeFunction('calculate-shipping', {
                action: 'sync-tracking',
                labelId,
                token,
                isSandbox,
                orderCreatedAt
            });

        console.log("[SuperFrete] syncTrackingInfo response data:", data);

        if (data.error || data.message) {
            const errorMsg = data.message || data.error || 'Erro desconhecido na sincronização';
            throw new Error(errorMsg);
        }

        // Mapear eventos da Super Frete para o nosso formato TrackingEvent
        // Nota: A estrutura real depende da resposta da API.
        // Baseado em padrões v0/v1, costuma vir em data.tracking_events ou similar.
        const events = data.tracking_events || [];
        const formattedHistory = events.map((ev: any) => ({
            status: ev.status || 'ATUALIZAÇÃO',
            location: ev.location || 'EM TRÂNSITO',
            date: ev.created_at ? new Date(ev.created_at).toLocaleString('pt-BR') : new Date().toLocaleString('pt-BR'),
            description: ev.description || ev.message || 'Objeto em movimentação.'
        }));

        const labelUrl = findLabelUrl(data) || data.print?.url || data.receipt?.url || data.receipt || '';
        
        return {
            tracking: data.tracking || data.tracking_code || data.protocol || '',
            status: data.status || 'PENDENTE',
            history: formattedHistory,
            labelUrl,
            isSandboxMock: data.is_sandbox_mock
        };
    } catch (err) {
        console.error("Erro ao sincronizar rastreio:", err);
        throw err;
    }
}
