import { Campaign, Order, Product } from '../../types';

/**
 * Checks whether an order belongs to a given campaign.
 * Matches by explicit `order.campaignId` first, and falls back to campaign
 * date range and target rules (ALL, CATEGORY, SUBCATEGORY, PRODUCT/variation)
 * when `order.campaignId` is not set.
 */
export function orderMatchesCampaign(
  order: Order,
  campaign: Campaign,
  products: Product[]
): boolean {
  if (order.campaignId) {
    return order.campaignId === campaign.id;
  }

  const orderTime = new Date(order.createdAt).getTime();
  if (Number.isNaN(orderTime)) return false;

  if (campaign.startDate) {
    const startRaw = String(campaign.startDate).trim();
    const startDt = new Date(startRaw);
    if (!startRaw.includes('T') && !startRaw.includes(':')) {
      startDt.setUTCHours(0, 0, 0, 0);
    }
    if (!Number.isNaN(startDt.getTime()) && orderTime < startDt.getTime()) {
      return false;
    }
  }

  if (campaign.endDate) {
    const endRaw = String(campaign.endDate).trim();
    const endDt = new Date(endRaw);
    if (!endRaw.includes('T') && !endRaw.includes(':')) {
      endDt.setUTCHours(23, 59, 59, 999);
    }
    if (!Number.isNaN(endDt.getTime()) && orderTime > endDt.getTime()) {
      return false;
    }
  }

  if (campaign.targetType === 'ALL') {
    return true;
  }

  const targetList =
    campaign.targetIds && campaign.targetIds.length > 0
      ? campaign.targetIds
      : campaign.productIds || [];

  if (targetList.length === 0) {
    return false;
  }

  const productMap = new Map(products.map(p => [p.id, p]));

  return (order.items || []).some(item => {
    const product = productMap.get(item.productId);

    if (campaign.targetType === 'CATEGORY') {
      return Boolean(product?.categoryId && targetList.includes(String(product.categoryId)));
    }

    if (campaign.targetType === 'SUBCATEGORY') {
      return Boolean(product?.subCategoryId && targetList.includes(String(product.subCategoryId)));
    }

    if (targetList.includes(item.productId)) {
      return true;
    }

    if (item.selectedSize && targetList.includes(`${item.productId}:::${item.selectedSize}`)) {
      return true;
    }

    if (item.selectedVariation && targetList.includes(`${item.productId}:::${item.selectedVariation}`)) {
      return true;
    }

    return false;
  });
}

