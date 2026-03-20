
import { supabase } from '../lib/supabase';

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
    totalValue?: number
): Promise<ShippingQuoteResponse[]> => {
    try {
        console.log("=== [CHECKOUT] Calculando Frete ===");
        console.log("Items enviados:", JSON.stringify(items, null, 2));
        console.log("Origin:", originZip, "Destination:", destinationZip);
        console.log("Total Value:", totalValue);

        const { data, error } = await supabase.functions.invoke('calculate-shipping', {
            body: {
                action: 'calculate',
                items,
                originZip,
                destinationZip,
                token,
                totalValue
            }
        });

        if (error) {
            console.error("Supabase Function Error:", error);
            throw new Error(error.message || 'Erro ao conectar com serviço de frete');
        }

        if (data && data.error) {
            throw new Error(data.error);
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
    token: string
): Promise<{ tracking: string; labelUrl: string; labelId: string }> => {
    try {
        console.log("=== [SuperFrete] Iniciando geração de etiqueta otimizada ===");

        const { data, error } = await supabase.functions.invoke('calculate-shipping', {
            body: {
                action: 'emit-label',
                orderData,
                token
            }
        });

        if (error || data?.error) {
            const errorMsg = error?.message || data?.error || 'Erro desconhecido na geração da etiqueta';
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
    token: string
): Promise<{ tracking: string; status: string; history: any[]; labelUrl?: string }> => {
    try {
        const { data, error } = await supabase.functions.invoke('calculate-shipping', {
            body: {
                action: 'sync-tracking',
                labelId,
                token
            }
        });

        if (error || data.error) throw new Error(error?.message || data.error);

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
            labelUrl
        };
    } catch (err) {
        console.error("Erro ao sincronizar rastreio:", err);
        throw err;
    }
}
