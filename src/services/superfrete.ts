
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

export const emitShippingLabel = async (
    orderData: any,
    token: string
): Promise<{ tracking: string; labelUrl: string; labelId: string }> => {
    try {
        console.log("=== [SuperFrete] Iniciando geração de etiqueta ===");

        // 1. Add to cart
        console.log("[SuperFrete] Step 1: Add to cart...");
        const { data: cartData, error: cartError } = await supabase.functions.invoke('calculate-shipping', {
            body: {
                action: 'add-to-cart',
                orderData,
                token
            }
        });

        console.log("[SuperFrete] Add-to-cart response:", JSON.stringify(cartData, null, 2));
        if (cartError) console.error("[SuperFrete] Add-to-cart error:", cartError);

        if (cartError || cartData.error) {
            throw new Error(cartError?.message || cartData.error || 'Erro ao adicionar ao carrinho');
        }

        const labelId = cartData.id;
        console.log(`[SuperFrete] Label ID obtido: ${labelId}`);

        // 2. Checkout (Payment)
        console.log("[SuperFrete] Step 2: Checkout...");
        const { data: checkoutData, error: checkoutError } = await supabase.functions.invoke('calculate-shipping', {
            body: {
                action: 'checkout',
                labelId,
                token
            }
        });

        console.log("[SuperFrete] Checkout response:", JSON.stringify(checkoutData, null, 2));
        if (checkoutError) console.error("[SuperFrete] Checkout error:", checkoutError);

        if (checkoutError || checkoutData.error) {
            throw new Error(checkoutError?.message || checkoutData.error || 'Erro ao processar pagamento');
        }

        // Aguarda um pequeno tempo para o Super Frete processar o pagamento e gerar o PDF
        console.log("[SuperFrete] Aguardando processamento (2s)...");
        await new Promise(resolve => setTimeout(resolve, 2000));

        // 3. Tentar extrair URL e Tracking da resposta do Checkout (para evitar chamada extra que falha no Sandbox)
        let checkoutLabelUrl = '';
        let checkoutTracking = '';

        if (checkoutData?.purchase?.orders?.[0]) {
            const orderInfo = checkoutData.purchase.orders[0];
            checkoutLabelUrl = orderInfo.print?.url || '';
            checkoutTracking = orderInfo.tracking || orderInfo.self_tracking || '';
            console.log(`[SuperFrete] Checkout Info - URL: ${checkoutLabelUrl}, Tracking: ${checkoutTracking}`);
        }

        // Se já temos a URL e o rastreio, retornamos direto
        if (checkoutLabelUrl && checkoutTracking) {
            console.log("[SuperFrete] URL e rastreio obtidos no checkout. Retornando...");
            return {
                tracking: checkoutTracking,
                labelUrl: checkoutLabelUrl,
                labelId: String(labelId)
            };
        }

        // 3b. Se não veio no checkout, tentamos o get-info (fallback)
        console.log("[SuperFrete] URL não veio no checkout. Tentando get-info...");

        let infoData: any;
        let attempts = 0;
        const maxAttempts = 5;

        while (attempts < maxAttempts) {
            console.log(`[SuperFrete] Tentativa ${attempts + 1} de obter info final...`);
            const { data, error } = await supabase.functions.invoke('calculate-shipping', {
                body: { action: 'get-info', labelId, token }
            });

            console.log(`[SuperFrete] Response - Error:`, error);
            if (data?.rawResponse) {
                console.log(`[SuperFrete] RAW HTML Response:`, data.rawResponse.substring(0, 500)); // Logar os primeiros 500 chars
            }
            console.log(`[SuperFrete] Response - Data:`, JSON.stringify(data, null, 2));

            if (!error && data && !data.error) {
                // Tentamos extrair o código de rastreio de múltiplos campos possíveis na v0/sandbox
                const tracking = data.tracking || data.tracking_code || data.protocol || '';
                const labelUrl = data.print?.url || '';

                console.log(`[SuperFrete] Extracted - Tracking: "${tracking}", LabelUrl: "${labelUrl}"`);

                if (labelUrl) {
                    infoData = { ...data, tracking };
                    break;
                }
            } else {
                console.warn(`[SuperFrete] API Error or no data:`, data?.error || error);
            }

            attempts++;
            if (attempts < maxAttempts) await new Promise(resolve => setTimeout(resolve, 3000)); // Espera 3s entre tentativas
        }

        if (!infoData) {
            console.warn("Could not get final info after retries. Label might still be processing.");
            return { tracking: '', labelUrl: '', labelId: String(labelId) };
        }

        return {
            tracking: infoData.tracking || '',
            labelUrl: infoData.labelUrl || infoData.print?.url || '',
            labelId: String(labelId)
        };

    } catch (err: any) {
        console.error("Erro na emissão de etiqueta:", err);
        throw err;
    }
}

export const syncTrackingInfo = async (
    labelId: string,
    token: string
): Promise<{ tracking: string; status: string; history: any[] }> => {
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

        return {
            tracking: data.tracking || data.tracking_code || data.protocol || '',
            status: data.status || 'PENDENTE',
            history: formattedHistory
        };
    } catch (err) {
        console.error("Erro ao sincronizar rastreio:", err);
        throw err;
    }
}
