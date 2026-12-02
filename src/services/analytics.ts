import { supabase } from '../lib/supabase';
import { SiteEventType, FunnelMetrics, Campaign, CampaignStatus } from '../../types';

// ==========================================
// Rastreamento de Eventos (Analytics)
// ==========================================

function getOrCreateSessionId(): string {
  let sessionId = localStorage.getItem('sb2b_session_id');
  if (!sessionId) {
    sessionId = 'sess_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
    localStorage.setItem('sb2b_session_id', sessionId);
  }
  return sessionId;
}

export async function trackEvent(eventType: SiteEventType, productId?: string, metadata?: Record<string, any>): Promise<void> {
  try {
    const sessionId = getOrCreateSessionId();
    // Tenta pegar o ID do usuário se estiver logado (pode falhar silenciosamente se não estiver)
    const { data: { session } } = await supabase.auth.getSession();
    
    // Opcional: Pegar o user_id real do banco se tiver sessão
    let userId = undefined;
    if (session?.user?.id) {
       const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('auth_id', session.user.id)
        .single();
       if (userData) {
         userId = userData.id;
       }
    }

    const { error } = await supabase.from('site_events').insert({
      event_type: eventType,
      product_id: productId || null,
      session_id: sessionId,
      user_id: userId || null,
      metadata: metadata || null
    });

    if (error) {
      console.error('Erro ao registrar evento no Supabase:', error);
    }
  } catch (err) {
    // Falha silenciosa para não quebrar a UI
    console.error('Falha no trackEvent:', err);
  }
}

export async function getFunnelMetrics(from: Date, to: Date): Promise<FunnelMetrics> {
  // Converter para formato compatível com timestamptz
  const fromStr = from.toISOString();
  const toStr = to.toISOString();

  const { data, error } = await supabase
    .from('site_events')
    .select('event_type')
    .gte('created_at', fromStr)
    .lte('created_at', toStr);

  if (error) throw error;

  let productClicks = 0;
  let addToCart = 0;
  let checkoutStart = 0;
  let paymentSuccess = 0;

  (data || []).forEach(event => {
    switch (event.event_type) {
      case 'product_click': productClicks++; break;
      case 'add_to_cart': addToCart++; break;
      case 'checkout_start': checkoutStart++; break;
      case 'payment_success': paymentSuccess++; break;
    }
  });

  const conversionClickToCart = productClicks > 0 ? (addToCart / productClicks) * 100 : 0;
  const conversionCartToCheckout = addToCart > 0 ? (checkoutStart / addToCart) * 100 : 0;
  const conversionCheckoutToPayment = checkoutStart > 0 ? (paymentSuccess / checkoutStart) * 100 : 0;
  const conversionTotal = productClicks > 0 ? (paymentSuccess / productClicks) * 100 : 0;

  // Formatar período
  const period = `${from.toLocaleDateString('pt-BR')} - ${to.toLocaleDateString('pt-BR')}`;

  return {
    period,
    productClicks,
    addToCart,
    checkoutStart,
    paymentSuccess,
    conversionClickToCart,
    conversionCartToCheckout,
    conversionCheckoutToPayment,
    conversionTotal
  };
}

export async function getEventTimeSeries(eventType: SiteEventType, from: Date, to: Date): Promise<{date: string, count: number}[]> {
  const fromStr = from.toISOString();
  const toStr = to.toISOString();

  const { data, error } = await supabase
    .from('site_events')
    .select('created_at')
    .eq('event_type', eventType)
    .gte('created_at', fromStr)
    .lte('created_at', toStr)
    .order('created_at', { ascending: true });

  if (error) throw error;

  // Agrupar por dia (YYYY-MM-DD)
  const countsByDate: Record<string, number> = {};
  
  (data || []).forEach(event => {
    const date = new Date(event.created_at).toLocaleDateString('pt-BR');
    countsByDate[date] = (countsByDate[date] || 0) + 1;
  });

  return Object.entries(countsByDate).map(([date, count]) => ({
    date,
    count
  }));
}

// ==========================================
// Gerenciamento de Campanhas
// ==========================================

export async function getCampaigns(): Promise<Campaign[]> {
  const { data, error } = await supabase
    .from('campaigns')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;

  return data.map(c => ({
    id: c.id,
    name: c.name,
    objective: c.objective,
    startDate: c.start_date,
    endDate: c.end_date,
    status: c.status as CampaignStatus,
    campaignType: c.campaign_type || 'DEFAULT',
    valueTiers: c.value_tiers || [],
    buyQuantity: c.buy_quantity || 1,
    getQuantity: c.get_quantity || 1,
    productIds: c.product_ids || [],
    couponId: c.coupon_id,
    prizeDescription: c.prize_description,
    prizes: c.prizes || [],
    salesGoal: c.sales_goal,
    revenueGoal: c.revenue_goal,
    salesAchieved: c.sales_achieved,
    revenueAchieved: c.revenue_achieved,
    createdAt: c.created_at,
    updatedAt: c.updated_at,
    discountPercentage: c.discount_percentage !== null ? parseFloat(c.discount_percentage) : undefined,
    targetDiscounts: c.target_discounts || undefined,
    targetType: c.target_type || undefined,
    targetIds: c.target_ids || []
  }));
}

export async function createCampaign(campaign: Omit<Campaign, 'id' | 'createdAt' | 'updatedAt' | 'salesAchieved' | 'revenueAchieved'>): Promise<void> {
  const payload: any = {
    name: campaign.name,
    objective: campaign.objective,
    start_date: campaign.startDate,
    end_date: campaign.endDate,
    status: campaign.status,
    campaign_type: campaign.campaignType || 'DEFAULT',
    value_tiers: campaign.valueTiers || [],
    buy_quantity: campaign.buyQuantity || 1,
    get_quantity: campaign.getQuantity || 1,
    product_ids: campaign.productIds,
    coupon_id: campaign.couponId || null,
    prize_description: campaign.prizeDescription || null,
    prizes: campaign.prizes || [],
    sales_goal: campaign.salesGoal || null,
    revenue_goal: campaign.revenueGoal || null,
    discount_percentage: campaign.discountPercentage !== undefined ? campaign.discountPercentage : null,
    target_discounts: campaign.targetDiscounts || {},
    target_type: campaign.targetType || null,
    target_ids: campaign.targetIds || []
  };

  let { error } = await supabase.from('campaigns').insert(payload);
  if (error && error.message?.includes('target_discounts')) {
    delete payload.target_discounts;
    const retry = await supabase.from('campaigns').insert(payload);
    error = retry.error;
  }

  if (error) throw error;
}

export async function updateCampaign(id: string, campaign: Partial<Campaign>): Promise<void> {
  const updateData: any = { updated_at: new Date().toISOString() };
  
  if (campaign.name !== undefined) updateData.name = campaign.name;
  if (campaign.objective !== undefined) updateData.objective = campaign.objective;
  if (campaign.startDate !== undefined) updateData.start_date = campaign.startDate;
  if (campaign.endDate !== undefined) updateData.end_date = campaign.endDate;
  if (campaign.status !== undefined) updateData.status = campaign.status;
  if (campaign.campaignType !== undefined) updateData.campaign_type = campaign.campaignType;
  if (campaign.valueTiers !== undefined) updateData.value_tiers = campaign.valueTiers;
  if (campaign.buyQuantity !== undefined) updateData.buy_quantity = campaign.buyQuantity;
  if (campaign.getQuantity !== undefined) updateData.get_quantity = campaign.getQuantity;
  if (campaign.productIds !== undefined) updateData.product_ids = campaign.productIds;
  if (campaign.couponId !== undefined) updateData.coupon_id = campaign.couponId;
  if (campaign.prizeDescription !== undefined) updateData.prize_description = campaign.prizeDescription;
  if (campaign.prizes !== undefined) updateData.prizes = campaign.prizes;
  if (campaign.salesGoal !== undefined) updateData.sales_goal = campaign.salesGoal;
  if (campaign.revenueGoal !== undefined) updateData.revenue_goal = campaign.revenueGoal;
  
  if (campaign.salesAchieved !== undefined) updateData.sales_achieved = campaign.salesAchieved;
  if (campaign.revenueAchieved !== undefined) updateData.revenue_achieved = campaign.revenueAchieved;
  if (campaign.discountPercentage !== undefined) updateData.discount_percentage = campaign.discountPercentage;
  if (campaign.targetDiscounts !== undefined) updateData.target_discounts = campaign.targetDiscounts;
  if (campaign.targetType !== undefined) updateData.target_type = campaign.targetType;
  if (campaign.targetIds !== undefined) updateData.target_ids = campaign.targetIds;
  if (campaign.revenueAchieved !== undefined) updateData.revenue_achieved = campaign.revenueAchieved;

  let { error } = await supabase
    .from('campaigns')
    .update(updateData)
    .eq('id', id);

  if (error && error.message?.includes('target_discounts')) {
    delete updateData.target_discounts;
    const retry = await supabase.from('campaigns').update(updateData).eq('id', id);
    error = retry.error;
  }

  if (error) throw error;
}

export async function deleteCampaign(id: string): Promise<void> {
  const { error } = await supabase
    .from('campaigns')
    .delete()
    .eq('id', id);

  if (error) throw error;
}

export async function getCampaignRanking(campaign: Campaign): Promise<{ affiliateId: string; affiliateName: string; revenue: number }[]> {
  const start = new Date(campaign.startDate);
  start.setUTCHours(0, 0, 0, 0);
  
  const end = new Date(campaign.endDate);
  end.setUTCHours(23, 59, 59, 999);

  // 1. Fetch Approved Orders with Affiliate in the period
  const { data: orders, error: ordersErr } = await supabase
    .from('orders')
    .select('affiliate_id, coupon_code, order_items (product_id, price, quantity, selected_size, selected_variation)')
    .eq('status', 'APPROVED')
    .not('affiliate_id', 'is', null)
    .gte('created_at', start.toISOString())
    .lte('created_at', end.toISOString());

  if (ordersErr) throw new Error(`Erro ao buscar pedidos: ${ordersErr.message}`);

  let couponCodeStr: string | null = null;
  if (campaign.couponId) {
    const { data: coupon } = await supabase.from('coupons').select('code').eq('id', campaign.couponId).maybeSingle();
    if (coupon) couponCodeStr = coupon.code;
  }

  const revenueByAffiliate: Record<string, number> = {};

  const targetList = (campaign.targetIds && campaign.targetIds.length > 0)
    ? campaign.targetIds
    : (campaign.productIds || []);

  (orders || []).forEach(o => {
    const items = (o.order_items || []) as any[];
    const usedCoupon = couponCodeStr && o.coupon_code && o.coupon_code.toLowerCase() === couponCodeStr.toLowerCase();
    
    let orderValidRevenue = 0;

    items.forEach(item => {
      // Regra: Se usou o cupom da campanha OU se o produto/variação pertence à campanha
      let itemMatches = false;
      if (usedCoupon) {
        itemMatches = true;
      } else if (campaign.targetType === 'ALL') {
        itemMatches = true;
      } else if (targetList.includes(item.product_id)) {
        itemMatches = true;
      } else {
        const size = item.selected_size;
        const variation = item.selected_variation;
        if (size && targetList.includes(`${item.product_id}:::${size}`)) {
          itemMatches = true;
        } else if (variation && targetList.includes(`${item.product_id}:::${variation}`)) {
          itemMatches = true;
        }
      }

      if (itemMatches) {
        orderValidRevenue += (item.price * item.quantity);
      }
    });

    if (orderValidRevenue > 0) {
      if (!revenueByAffiliate[o.affiliate_id]) revenueByAffiliate[o.affiliate_id] = 0;
      revenueByAffiliate[o.affiliate_id] += orderValidRevenue;
    }
  });

  const affiliateIds = Object.keys(revenueByAffiliate);
  if (affiliateIds.length === 0) return [];

  // 2. Fetch User Names
  const { data: users, error: usersErr } = await supabase
    .from('users')
    .select('id, name')
    .in('id', affiliateIds);

  if (usersErr) throw new Error(`Erro ao buscar usuários: ${usersErr.message}`);

  const userMap = new Map((users || []).map(u => [u.id, u.name]));

  // 3. Sort and return Top 10
  const ranking = affiliateIds.map(id => ({
    affiliateId: id,
    affiliateName: userMap.get(id) || 'Afiliada Desconhecida',
    revenue: revenueByAffiliate[id]
  }));

  ranking.sort((a, b) => b.revenue - a.revenue);

  return ranking.slice(0, 10);
}
