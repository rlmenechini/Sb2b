import { Product, CartItem } from '../../types';

/**
 * Identifica se um produto ou item do carrinho é de compra única / quantidade limitada a 1.
 * Aplica-se ao Kit de Adesão, Kit Lançamento (incluindo Kit Odorizante) e produtos com isOneTimePurchase = true.
 */
export function isSingleUnitProduct(product?: Partial<Product> | Partial<CartItem> | null): boolean {
  if (!product) return false;

  // Se o cadastro do produto definiu explicitamente como NÃO compra única
  if (product.isOneTimePurchase === false || (product as any).is_one_time_purchase === false) {
    if (!product.isAdhesionKit && !(product as any).is_adhesion_kit && product.id !== 'p_kit_adesao' && (product as any).productId !== 'p_kit_adesao') {
      return false;
    }
  }

  // 1. Flag explícita no cadastro
  if (product.isOneTimePurchase) return true;
  if (product.isAdhesionKit) return true;
  if ((product as any).is_one_time_purchase) return true;
  if ((product as any).is_adhesion_kit) return true;
  if (product.id === 'p_kit_adesao' || (product as any).productId === 'p_kit_adesao') return true;

  // 2. Verificação por nome do produto
  const name = (product.name || '').toLowerCase();
  
  // Regra específica: KIT LANÇAMENTO / ODORIZANTE DE AMBIENTE E TECIDOS
  if (name.includes('lançamento') || name.includes('lancamento')) {
    return true;
  }

  if (name.includes('adesão') || name.includes('adesao')) {
    return true;
  }

  // 3. Verificação por variação
  const variation = ((product as any).selectedVariation || '').toLowerCase();
  if (variation.includes('adesão') || variation.includes('adesao') || variation.includes('lançamento') || variation.includes('lancamento')) {
    return true;
  }

  return false;
}
