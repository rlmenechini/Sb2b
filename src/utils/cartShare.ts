import { CartItem, Product } from '../../types';

export interface MinifiedCartItem {
  id: string;
  qty: number;
  size?: string;
  variation?: string;
}

/**
 * Serializa os itens do carrinho em uma string Base64 segura para URL
 */
export function generateCartShareUrl(cart: CartItem[], affiliateCode?: string): string {
  if (!cart || cart.length === 0) return '';

  const minified: MinifiedCartItem[] = cart.map(item => ({
    id: item.id,
    qty: item.quantity,
    size: item.selectedSize || undefined,
    variation: item.selectedVariation || undefined
  }));

  try {
    const jsonStr = JSON.stringify(minified);
    // Base64 seguro para caracteres UTF-8
    const base64 = btoa(encodeURIComponent(jsonStr).replace(/%([0-9A-F]{2})/g, (_, p1) => {
      return String.fromCharCode(parseInt(p1, 16));
    }));

    const url = new URL(window.location.origin);
    url.searchParams.set('carrinho', base64);
    if (affiliateCode) {
      url.searchParams.set('ref', affiliateCode);
    }
    return url.toString();
  } catch (err) {
    console.error('[CartShare] Erro ao codificar carrinho:', err);
    return '';
  }
}

/**
 * Decodifica o parâmetro da URL de volta para a lista de itens
 */
export function parseCartShareParam(encoded: string): MinifiedCartItem[] {
  if (!encoded) return [];

  try {
    const binaryStr = atob(encoded);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    const decodedJson = decodeURIComponent(
      Array.from(bytes).map(byte => '%' + ('00' + byte.toString(16)).slice(-2)).join('')
    );
    const parsed = JSON.parse(decodedJson);

    if (Array.isArray(parsed)) {
      return parsed.map((item: any) => ({
        id: String(item.id || item.i || ''),
        qty: Number(item.qty || item.q || 1),
        size: item.size || item.s || undefined,
        variation: item.variation || item.v || undefined
      })).filter(item => item.id);
    }
  } catch (err) {
    console.warn('[CartShare] Falha ao decodificar carrinho compartilhado:', err);
  }
  return [];
}

/**
 * Cria a mensagem formatada para envio via WhatsApp
 */
export function generateWhatsAppCartMessage(cart: CartItem[], shareUrl: string): string {
  const itemsText = cart.map(item => {
    const details = [item.selectedSize, item.selectedVariation].filter(Boolean).join(' - ');
    return `• ${item.quantity}x ${item.name}${details ? ` (${details})` : ''}`;
  }).join('\n');

  const total = cart.reduce((acc, item) => {
    let unitPrice = item.price;
    if (item.discountPrice && item.discountPrice > 0 && item.discountPrice < item.price) {
      unitPrice = item.discountPrice;
    } else if (item.selectedSize && item.sizePrices && item.sizes) {
      const idx = item.sizes.findIndex(
        s => s.toLowerCase().trim() === (item.selectedSize || '').toLowerCase().trim()
      );
      if (idx !== -1 && item.sizePrices[idx]) {
        unitPrice = item.sizePrices[idx];
      }
    }
    return acc + (unitPrice * item.quantity);
  }, 0);

  return encodeURIComponent(
    `🌿 *Olá! Preparei um carrinho especial da Onbio para você:*\n\n` +
    `${itemsText}\n\n` +
    `💰 *Total:* R$ ${total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}\n\n` +
    `👉 *Clique no link abaixo para conferir os produtos e finalizar seu pedido:*\n` +
    `${shareUrl}`
  );
}
