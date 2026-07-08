import { supabase } from '../lib/supabase';
import { SiteEventType, FunnelMetrics, Campaign, CampaignStatus } from '../../types';

// ==========================================
// Rastreamento de Eventos (Analytics)
// ==========================================

function getOrCreateSessionId(): string {
  let sessionId = localStorage.getItem('onbio_session_id');
  if (!sessionId) {
    sessionId = 'sess_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
    localStorage.setItem('onbio_session_id', sessionId);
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
    productIds: c.product_ids || [],
    couponId: c.coupon_id,
    salesGoal: c.sales_goal,
    revenueGoal: c.revenue_goal,
    salesAchieved: c.sales_achieved,
    revenueAchieved: c.revenue_achieved,
    createdAt: c.created_at,
    updatedAt: c.updated_at
  }));
}

export async function createCampaign(campaign: Omit<Campaign, 'id' | 'createdAt' | 'updatedAt' | 'salesAchieved' | 'revenueAchieved'>): Promise<void> {
  const { error } = await supabase.from('campaigns').insert({
    name: campaign.name,
    objective: campaign.objective,
    start_date: campaign.startDate,
    end_date: campaign.endDate,
    status: campaign.status,
    product_ids: campaign.productIds,
    coupon_id: campaign.couponId || null,
    sales_goal: campaign.salesGoal || null,
    revenue_goal: campaign.revenueGoal || null,
  });

  if (error) throw error;
}

export async function updateCampaign(id: string, campaign: Partial<Campaign>): Promise<void> {
  const updateData: any = { updated_at: new Date().toISOString() };
  
  if (campaign.name !== undefined) updateData.name = campaign.name;
  if (campaign.objective !== undefined) updateData.objective = campaign.objective;
  if (campaign.startDate !== undefined) updateData.start_date = campaign.startDate;
  if (campaign.endDate !== undefined) updateData.end_date = campaign.endDate;
  if (campaign.status !== undefined) updateData.status = campaign.status;
  if (campaign.productIds !== undefined) updateData.product_ids = campaign.productIds;
  if (campaign.couponId !== undefined) updateData.coupon_id = campaign.couponId;
  if (campaign.salesGoal !== undefined) updateData.sales_goal = campaign.salesGoal;
  if (campaign.revenueGoal !== undefined) updateData.revenue_goal = campaign.revenueGoal;
  
  if (campaign.salesAchieved !== undefined) updateData.sales_achieved = campaign.salesAchieved;
  if (campaign.revenueAchieved !== undefined) updateData.revenue_achieved = campaign.revenueAchieved;

  const { error } = await supabase
    .from('campaigns')
    .update(updateData)
    .eq('id', id);

  if (error) throw error;
}

export async function deleteCampaign(id: string): Promise<void> {
  const { error } = await supabase
    .from('campaigns')
    .delete()
    .eq('id', id);

  if (error) throw error;
}
