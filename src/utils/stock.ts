import type { Product } from '../../types';

/**
 * Returns the stock of a product variation (size), or `undefined` when the
 * variation is not stock-controlled (no value set in `variationStock`).
 * Matching is case/whitespace-insensitive, mirroring the DB trigger.
 */
export function getVariationStock(product: Pick<Product, 'variationStock'>, size?: string): number | undefined {
  if (!size || !product.variationStock) return undefined;
  const target = size.trim().toLowerCase();
  const key = Object.keys(product.variationStock).find(k => k.trim().toLowerCase() === target);
  if (key === undefined) return undefined;
  const value = product.variationStock[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export function isVariationSoldOut(product: Pick<Product, 'variationStock'>, size?: string): boolean {
  const stock = getVariationStock(product, size);
  return stock !== undefined && stock <= 0;
}

export interface StockCheckItem {
  id: string;
  name: string;
  quantity: number;
  selectedSize?: string;
  selectedVariation?: string;
  variationStock?: Record<string, number>;
}

/**
 * Validates selected cart/order items against live catalog variation stock.
 * Aggregates quantities per (productId, size/variation) and returns human-readable errors.
 */
export function validateCartItemsStock(
  items: StockCheckItem[],
  catalogProducts: Array<Pick<Product, 'id' | 'name' | 'variationStock'>>
): string[] {
  const grouped = new Map<string, { item: StockCheckItem; totalQty: number; sizeKey: string }>();

  for (const item of items) {
    const sizeKey = (item.selectedSize || item.selectedVariation || '').trim();
    const mapKey = `${item.id}::${sizeKey.toLowerCase()}`;
    const existing = grouped.get(mapKey);
    if (existing) {
      existing.totalQty += item.quantity;
    } else {
      grouped.set(mapKey, { item, totalQty: item.quantity, sizeKey });
    }
  }

  const errors: string[] = [];
  for (const { item, totalQty, sizeKey } of grouped.values()) {
    const catalogProd = catalogProducts.find(p => p.id === item.id) || item;
    const available = getVariationStock(catalogProd, sizeKey);
    if (available === undefined) continue;

    const label = sizeKey ? `${item.name} (${sizeKey})` : item.name;
    if (available <= 0) {
      errors.push(`O produto "${label}" está esgotado no momento. Remova-o do carrinho para continuar.`);
    } else if (totalQty > available) {
      errors.push(`Estoque insuficiente para "${label}": apenas ${available} unidade(s) disponível(is).`);
    }
  }

  return errors;
}
