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
