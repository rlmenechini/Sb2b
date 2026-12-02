import React, { useState, useEffect } from 'react';
import { getCampaigns, createCampaign, updateCampaign, deleteCampaign, getCampaignRanking } from '../src/services/analytics';
import { Campaign, CampaignStatus, Product, Coupon, CampaignPrize } from '../types';
import { Megaphone, Plus, Edit, Trash2, Calendar, Target, CheckCircle, Activity, Search, X, Ticket, Trophy, Trash, ChevronDown, ChevronRight, Layers } from 'lucide-react';
import { supabase } from '../src/lib/supabase';

interface AdminCampaignsProps {
  products: Product[];
  coupons: Coupon[];
  categories: any[];
}

export const AdminCampaigns: React.FC<AdminCampaignsProps> = ({ products, coupons, categories = [] }) => {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  // Ranking Modal State
  const [rankingModalOpen, setRankingModalOpen] = useState(false);
  const [activeRanking, setActiveRanking] = useState<{affiliateId: string, affiliateName: string, revenue: number}[]>([]);
  const [loadingRanking, setLoadingRanking] = useState(false);
  const [selectedCampaignName, setSelectedCampaignName] = useState('');

  // Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [expandedProducts, setExpandedProducts] = useState<Record<string, boolean>>({});
  const [formData, setFormData] = useState({
    name: '',
    objective: '',
    startDate: '',
    startTime: '00:00',
    endDate: '',
    endTime: '23:59',
    status: 'DRAFT' as CampaignStatus,
    productIds: [] as string[],
    couponId: '',
    prizeDescription: '',
    prizes: [] as CampaignPrize[],
    salesGoal: '',
    revenueGoal: '',
    discountPercentage: '',
    targetDiscounts: {} as Record<string, string>,
    targetType: 'PRODUCT' as 'CATEGORY' | 'SUBCATEGORY' | 'PRODUCT' | 'ALL',
    targetIds: [] as string[],
    campaignType: 'DEFAULT' as 'DEFAULT' | 'VALUE_TIERS' | 'BOGO',
    valueTiers: [] as { minValue: string, message: string, giftDescription: string }[],
    buyQuantity: '1',
    getQuantity: '1'
  });

  const handleOpenRanking = async (camp: Campaign) => {
    setSelectedCampaignName(camp.name);
    setRankingModalOpen(true);
    setLoadingRanking(true);
    try {
      const ranking = await getCampaignRanking(camp);
      setActiveRanking(ranking);
    } catch (err: any) {
      console.error(err);
      alert('Erro ao buscar ranking: ' + (err.message || JSON.stringify(err)));
    } finally {
      setLoadingRanking(false);
    }
  };

  const loadCampaigns = async () => {
    setLoading(true);
    try {
      const data = await getCampaigns();
      
      // Apuração automática
      const updatedCampaigns = await Promise.all(data.map(async (camp) => {
        // Auto-desativar se passou o período
        if (camp.status === 'ACTIVE' && new Date() > new Date(camp.endDate)) {
          try {
            await updateCampaign(camp.id, { status: 'ENDED' });
            camp.status = 'ENDED';
          } catch (e) {
            console.error("Failed to auto-deactivate campaign:", e);
          }
        }

        if (camp.status === 'ACTIVE' || camp.status === 'ENDED') {
          // Calculate actuals
          const startDt = new Date(camp.startDate);
          const endDt = new Date(camp.endDate);
          endDt.setHours(23, 59, 59, 999); // Garante que cobre até o último segundo do dia final

          const { data: orders, error: ordersErr } = await supabase
            .from('orders')
            .select('status, order_items(product_id, quantity, price, selected_size, selected_variation, products(category_id, sub_category_id))')
            .in('status', ['APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'DELIVERED', 'PENDING'])
            .gte('created_at', startDt.toISOString())
            .lte('created_at', endDt.toISOString());
            
          if (ordersErr) {
            console.error('Error fetching orders for campaign', camp.name, ordersErr);
          }

          let sales = 0;
          let rev = 0;
          
          (orders || []).forEach(o => {
            const items = o.order_items as any[];
            (items || []).forEach(item => {
              const productId = item.product_id;
              const categoryId = item.products?.category_id;
              const subCategoryId = item.products?.sub_category_id;

              let matches = false;
              if (camp.targetType === 'ALL') {
                matches = true;
              } else if (camp.targetType === 'CATEGORY') {
                matches = (camp.targetIds || []).includes(String(categoryId));
              } else if (camp.targetType === 'SUBCATEGORY') {
                matches = (camp.targetIds || []).includes(String(subCategoryId));
              } else if (camp.targetType === 'PRODUCT') {
                const targetList = (camp.targetIds && camp.targetIds.length > 0) ? camp.targetIds : (camp.productIds || []);
                if (targetList.includes(productId)) {
                  matches = true;
                } else {
                  const size = item.selected_size;
                  const variation = item.selected_variation;
                  if (size && targetList.includes(`${productId}:::${size}`)) {
                    matches = true;
                  } else if (variation && targetList.includes(`${productId}:::${variation}`)) {
                    matches = true;
                  }
                }
              } else {
                matches = (camp.productIds || []).includes(productId);
              }

              if (matches) {
                sales += item.quantity;
                rev += (item.price * item.quantity);
              }
            });
          });
          
          return { ...camp, salesAchieved: sales, revenueAchieved: rev };
        }
        return camp;
      }));
      
      setCampaigns(updatedCampaigns);
    } catch (err) {
      console.error('Error fetching campaigns:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCampaigns();
  }, []);

  const openModal = (campaign?: Campaign) => {
    if (campaign) {
      setEditingId(campaign.id);
      
      let startDatePart = '';
      let startTimePart = '00:00';
      if (campaign.startDate) {
        const d = new Date(campaign.startDate);
        if (!isNaN(d.getTime())) {
          startDatePart = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          startTimePart = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        }
      }
      
      let endDatePart = '';
      let endTimePart = '23:59';
      if (campaign.endDate) {
        const d = new Date(campaign.endDate);
        if (!isNaN(d.getTime())) {
          endDatePart = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          endTimePart = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        }
      }

      const initialTargetIds = campaign.targetIds || campaign.productIds || [];
      const initialExpanded: Record<string, boolean> = {};
      initialTargetIds.forEach(id => {
        if (id.includes(':::')) {
          const pId = id.split(':::')[0];
          initialExpanded[pId] = true;
        }
      });
      setExpandedProducts(initialExpanded);
      setProductSearch('');

      setFormData({
        name: campaign.name,
        objective: campaign.objective,
        startDate: startDatePart,
        startTime: startTimePart,
        endDate: endDatePart,
        endTime: endTimePart,
        status: campaign.status,
        productIds: campaign.productIds || [],
        couponId: campaign.couponId || '',
        prizeDescription: campaign.prizeDescription || '',
        prizes: campaign.prizes || [],
        salesGoal: campaign.salesGoal?.toString() || '',
        revenueGoal: campaign.revenueGoal?.toString() || '',
        discountPercentage: campaign.discountPercentage !== undefined ? (campaign.discountPercentage * 100).toString() : '',
        targetDiscounts: campaign.targetDiscounts
          ? Object.fromEntries(
              Object.entries(campaign.targetDiscounts)
                .filter(([, v]) => v !== undefined && v !== null)
                .map(([k, v]) => [k, (Number(v) * 100).toString()])
            )
          : {},
        targetType: campaign.targetType || 'PRODUCT',
        targetIds: initialTargetIds,
        campaignType: campaign.campaignType || 'DEFAULT',
        valueTiers: campaign.valueTiers ? campaign.valueTiers.map(t => ({ minValue: t.minValue.toString(), message: t.message, giftDescription: t.giftDescription })) : [],
        buyQuantity: campaign.buyQuantity?.toString() || '1',
        getQuantity: campaign.getQuantity?.toString() || '1'
      });
    } else {
      setEditingId(null);
      setExpandedProducts({});
      setProductSearch('');
      setFormData({
        name: '', objective: '', startDate: '', startTime: '00:00', endDate: '', endTime: '23:59', status: 'DRAFT', productIds: [], couponId: '', prizeDescription: '', prizes: [], salesGoal: '', revenueGoal: '',
        discountPercentage: '', targetDiscounts: {}, targetType: 'PRODUCT', targetIds: [], campaignType: 'DEFAULT', valueTiers: [], buyQuantity: '1', getQuantity: '1'
      });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let startDateTime = '';
    if (formData.startDate) {
      const [year, month, day] = formData.startDate.split('-').map(Number);
      const [hours, minutes] = (formData.startTime || '00:00').split(':').map(Number);
      const localDate = new Date(year, month - 1, day, hours, minutes);
      startDateTime = localDate.toISOString();
    }
    
    let endDateTime = '';
    if (formData.endDate) {
      const [year, month, day] = formData.endDate.split('-').map(Number);
      const [hours, minutes] = (formData.endTime || '23:59').split(':').map(Number);
      const localDate = new Date(year, month - 1, day, hours, minutes);
      endDateTime = localDate.toISOString();
    }
    
    const baseProductIds = formData.targetType === 'PRODUCT'
      ? Array.from(new Set(formData.targetIds.map(id => id.split(':::')[0])))
      : [];

    const payload = {
      name: formData.name,
      objective: formData.objective,
      startDate: startDateTime,
      endDate: endDateTime,
      status: formData.status,
      productIds: baseProductIds,
      couponId: formData.couponId || undefined,
      prizeDescription: formData.prizeDescription || undefined,
      prizes: formData.prizes,
      salesGoal: formData.salesGoal ? Number(formData.salesGoal) : undefined,
      revenueGoal: formData.revenueGoal ? Number(formData.revenueGoal) : undefined,
      discountPercentage: formData.discountPercentage ? parseFloat(formData.discountPercentage) / 100 : undefined,
      targetDiscounts: Object.fromEntries(
        Object.entries(formData.targetDiscounts || {})
          .filter(([k, v]) => formData.targetIds.includes(k) && v !== '' && !isNaN(parseFloat(v)) && parseFloat(v) > 0)
          .map(([k, v]) => [k, parseFloat(v) / 100])
      ),
      targetType: formData.targetType,
      targetIds: formData.targetIds,
      campaignType: formData.campaignType,
      valueTiers: formData.campaignType === 'VALUE_TIERS' ? formData.valueTiers.map(t => ({ minValue: Number(t.minValue), message: t.message, giftDescription: t.giftDescription })) : [],
      buyQuantity: formData.campaignType === 'BOGO' ? Number(formData.buyQuantity) : undefined,
      getQuantity: formData.campaignType === 'BOGO' ? Number(formData.getQuantity) : undefined
    };

    try {
      if (editingId) {
        await updateCampaign(editingId, payload);
      } else {
        await createCampaign(payload as any);
      }
      setIsModalOpen(false);
      loadCampaigns();
    } catch (err) {
      console.error('Error saving campaign:', err);
      alert('Erro ao salvar campanha');
    }
  };

  const getStatusBadge = (status: CampaignStatus, startDate?: string, endDate?: string) => {
    let finalStatus = status;
    const now = new Date();
    
    if (status === 'ACTIVE') {
      if (startDate && new Date(startDate) > now) {
        return <span className="text-[10px] px-2.5 py-1 rounded-full font-black uppercase tracking-wider border bg-blue-100 text-blue-700 border-blue-200">Agendada</span>;
      }
      if (endDate && new Date(endDate) < now) {
        return <span className="text-[10px] px-2.5 py-1 rounded-full font-black uppercase tracking-wider border bg-indigo-100 text-indigo-700 border-indigo-200">Encerrada</span>;
      }
    }

    const map = {
      DRAFT: { label: 'Rascunho', color: 'bg-slate-100 text-slate-700 border-slate-200' },
      ACTIVE: { label: 'Ativa', color: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
      PAUSED: { label: 'Pausada', color: 'bg-amber-100 text-amber-700 border-amber-200' },
      ENDED: { label: 'Encerrada', color: 'bg-indigo-100 text-indigo-700 border-indigo-200' }
    };
    const s = map[finalStatus];
    return <span className={`text-[10px] px-2.5 py-1 rounded-full font-black uppercase tracking-wider border ${s.color}`}>{s.label}</span>;
  };

  const isOriginallyEnded = editingId ? campaigns.find(c => c.id === editingId)?.status === 'ENDED' : false;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-800 tracking-tight">Campanhas de Vendas</h2>
          <p className="text-sm text-slate-500 font-medium">Crie e monitore metas para promoções específicas</p>
        </div>
        <button 
          onClick={() => openModal()}
          className="flex items-center gap-2 bg-indigo-600 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 transition-colors"
        >
          <Plus size={18} />
          Nova Campanha
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
        </div>
      ) : campaigns.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-100 p-12 text-center shadow-sm">
          <Megaphone size={48} className="mx-auto text-slate-300 mb-4" />
          <h3 className="text-lg font-bold text-slate-700 mb-2">Nenhuma campanha cadastrada</h3>
          <p className="text-slate-500 font-medium max-w-md mx-auto">
            Crie sua primeira campanha para rastrear o desempenho de um grupo de produtos em um período específico.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="p-4 text-[10px] font-black uppercase tracking-wider text-slate-500">Campanha / Objetivo</th>
                  <th className="p-4 text-[10px] font-black uppercase tracking-wider text-slate-500">Período</th>
                  <th className="p-4 text-[10px] font-black uppercase tracking-wider text-slate-500">Vínculos</th>
                  <th className="p-4 text-[10px] font-black uppercase tracking-wider text-slate-500 w-1/4">Progresso / Metas</th>
                  <th className="p-4 text-[10px] font-black uppercase tracking-wider text-slate-500 text-center">Status</th>
                  <th className="p-4 text-[10px] font-black uppercase tracking-wider text-slate-500 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {campaigns.map(camp => {
                  const revenueProgress = camp.revenueGoal ? (camp.revenueAchieved / camp.revenueGoal) * 100 : 0;
                  const salesProgress = camp.salesGoal ? (camp.salesAchieved / camp.salesGoal) * 100 : 0;
                  const linkedCoupon = coupons.find(c => c.id === camp.couponId);
                  
                  return (
                    <tr key={camp.id} className="hover:bg-slate-50 transition-colors group">
                      <td className="p-4 align-top">
                        <div className="font-black text-slate-800 text-sm">{camp.name}</div>
                        <div className="text-xs text-slate-500 font-medium mt-1 max-w-[200px] truncate" title={camp.objective}>
                          {camp.objective}
                        </div>
                        {(camp.prizeDescription || (camp.prizes && camp.prizes.length > 0)) && (
                          <div className="mt-2 flex items-center gap-1 text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full inline-flex border border-amber-100" title={camp.prizeDescription || 'Contém prêmios estruturados'}>
                            <Trophy size={10} /> Premiação Ativa
                          </div>
                        )}
                      </td>
                      
                      <td className="p-4 align-top">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 whitespace-nowrap">
                          <Calendar size={12} className="text-indigo-400" />
                          {new Date(camp.startDate).toLocaleDateString('pt-BR')} - {new Date(camp.endDate).toLocaleDateString('pt-BR')}
                        </div>
                      </td>

                      <td className="p-4 align-top">
                        <div className="space-y-1">
                          <div className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full inline-block">
                            {camp.targetType === 'ALL'
                              ? 'Loja toda'
                              : camp.targetType === 'CATEGORY'
                                ? `${camp.targetIds?.length || 0} categoria(s)`
                                : camp.targetType === 'SUBCATEGORY'
                                  ? `${camp.targetIds?.length || 0} subcategoria(s)`
                                  : `${(camp.targetIds && camp.targetIds.length > 0) ? camp.targetIds.length : camp.productIds.length} ${(camp.targetIds || []).some(id => id.includes(':::')) ? 'item(s)/variação(ões)' : 'produto(s)'}`}
                          </div>
                          {linkedCoupon && (
                            <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full inline-flex border border-emerald-100">
                              <Ticket size={10} /> Cupom: {linkedCoupon.code}
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="p-4 align-top">
                        <div className="space-y-3">
                          {camp.revenueGoal && (
                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px]">
                                <span className="font-bold text-slate-500">Faturamento</span>
                                <span className="font-black text-slate-800 whitespace-nowrap">R$ {camp.revenueAchieved.toFixed(2)} / R$ {camp.revenueGoal.toFixed(2)}</span>
                              </div>
                              <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                <div className="bg-emerald-500 h-1.5 rounded-full transition-all" style={{ width: `${Math.min(revenueProgress, 100)}%` }} />
                              </div>
                            </div>
                          )}

                          {camp.salesGoal && (
                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px]">
                                <span className="font-bold text-slate-500">Vendas</span>
                                <span className="font-black text-slate-800 whitespace-nowrap">{camp.salesAchieved} / {camp.salesGoal} unid.</span>
                              </div>
                              <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                <div className="bg-indigo-500 h-1.5 rounded-full transition-all" style={{ width: `${Math.min(salesProgress, 100)}%` }} />
                              </div>
                            </div>
                          )}

                          {!camp.revenueGoal && !camp.salesGoal && (
                            <span className="text-[10px] text-slate-400 italic">Sem metas atreladas</span>
                          )}
                        </div>
                      </td>

                      <td className="p-4 align-top text-center">
                        {getStatusBadge(camp.status, camp.startDate, camp.endDate)}
                      </td>

                      <td className="p-4 align-top text-right">
                        <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => handleOpenRanking(camp)} className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors" title="Ver Ranking">
                            <Trophy size={16} />
                          </button>
                          <button onClick={() => openModal(camp)} className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors" title="Editar">
                            <Edit size={16} />
                          </button>
                          <button onClick={async () => {
                            if (confirm('Excluir esta campanha?')) {
                              await deleteCampaign(camp.id);
                              loadCampaigns();
                            }
                          }} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Excluir">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-xl font-black text-slate-800">{editingId ? 'Editar Campanha' : 'Nova Campanha'}</h3>
              <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-slate-100 rounded-full text-slate-400"><X size={20}/></button>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              <form id="campaign-form" onSubmit={handleSubmit} className="space-y-5">
                <fieldset disabled={isOriginallyEnded}>
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Nome da Campanha *</label>
                    <input required value={formData.name} onChange={e=>setFormData({...formData, name: e.target.value})} type="text" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" placeholder="Ex: Black Friday 2026" />
                  </div>
                  <div className="col-span-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Objetivo *</label>
                    <input required value={formData.objective} onChange={e=>setFormData({...formData, objective: e.target.value})} type="text" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" placeholder="Ex: Queima de estoque de lavanda" />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Data Inicial *</label>
                    <input required value={formData.startDate} onChange={e=>setFormData({...formData, startDate: e.target.value})} type="date" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Hora Inicial *</label>
                    <input required value={formData.startTime} onChange={e=>setFormData({...formData, startTime: e.target.value})} type="time" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Data Final *</label>
                    <input required value={formData.endDate} onChange={e=>setFormData({...formData, endDate: e.target.value})} type="date" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Hora Final *</label>
                    <input required value={formData.endTime} onChange={e=>setFormData({...formData, endTime: e.target.value})} type="time" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Status</label>
                    <select value={formData.status} onChange={e=>setFormData({...formData, status: e.target.value as CampaignStatus})} className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500">
                      <option value="DRAFT">Rascunho</option>
                      <option value="ACTIVE">Ativa</option>
                      <option value="PAUSED">Pausada</option>
                      <option value="ENDED">Encerrada</option>
                    </select>
                  </div>
                  <div className="col-span-2 grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Vincular Cupom (Opcional)</label>
                      <select value={formData.couponId} onChange={e=>setFormData({...formData, couponId: e.target.value})} className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500">
                        <option value="">Nenhum cupom</option>
                        {coupons.map(c => (
                          <option key={c.id} value={c.id}>{c.code} ({c.type === 'PERCENT' ? `${c.value}%` : `R$ ${c.value.toFixed(2)}`})</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Tipo de Campanha</label>
                      <select value={formData.campaignType} onChange={e=>setFormData({...formData, campaignType: e.target.value as 'DEFAULT' | 'VALUE_TIERS' | 'BOGO'})} className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500">
                        <option value="DEFAULT">Padrão / Descontos</option>
                        <option value="VALUE_TIERS">Brindes por Valor de Pedido</option>
                        <option value="BOGO">Leve X, Pague Y (BOGO)</option>
                      </select>
                    </div>
                  </div>

                  {formData.campaignType === 'BOGO' && (
                    <div className="col-span-2 border-t border-slate-100 pt-5 mt-2 grid grid-cols-2 gap-4">
                      <div className="col-span-2">
                        <h4 className="text-sm font-bold text-slate-800">Configuração Leve X, Pague Y</h4>
                        <p className="text-xs text-slate-500 mb-2">Quantos itens o cliente precisa adicionar no carrinho e quantos sairão com 100% de desconto?</p>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Qtd Total no Carrinho (Ex: Leve 3)</label>
                        <input value={formData.buyQuantity} onChange={e=>setFormData({...formData, buyQuantity: e.target.value})} type="number" min="1" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" placeholder="Ex: 3" />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Qtd que sai de Graça (Ex: Ganhe 1)</label>
                        <input value={formData.getQuantity} onChange={e=>setFormData({...formData, getQuantity: e.target.value})} type="number" min="1" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" placeholder="Ex: 1" />
                      </div>
                    </div>
                  )}

                  {formData.campaignType === 'VALUE_TIERS' && (
                    <div className="col-span-2 border-t border-slate-100 pt-5 mt-2">
                      <div className="flex items-center justify-between mb-3">
                        <label className="text-xs font-bold text-indigo-600 uppercase tracking-wider block m-0">Níveis de Premiação (Brindes)</label>
                        {formData.valueTiers.length < 3 && (
                          <button type="button" onClick={() => setFormData({...formData, valueTiers: [...formData.valueTiers, { minValue: '', message: '', giftDescription: '' }]})} className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 bg-indigo-50 px-3 py-1.5 rounded-lg">
                            <Plus size={12} /> Adicionar Nível
                          </button>
                        )}
                      </div>
                      
                      {formData.valueTiers.length === 0 ? (
                        <div className="text-xs text-slate-400 italic bg-slate-50 p-4 rounded-xl border border-slate-100 text-center">Nenhum nível cadastrado. Adicione até 3 níveis para exibir mensagens de brinde no carrinho.</div>
                      ) : (
                        <div className="space-y-4">
                          {formData.valueTiers.map((tier, idx) => (
                            <div key={idx} className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-4 relative group">
                              <button type="button" onClick={() => {
                                const newTiers = formData.valueTiers.filter((_, i) => i !== idx);
                                setFormData({...formData, valueTiers: newTiers});
                              }} className="absolute top-3 right-3 p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors opacity-0 group-hover:opacity-100">
                                <Trash size={16} />
                              </button>
                              
                              <h4 className="text-xs font-black text-indigo-900 mb-3 uppercase tracking-widest">Nível {idx + 1}</h4>
                              <div className="grid grid-cols-2 gap-4">
                                <div className="col-span-2 sm:col-span-1">
                                  <label className="text-[10px] font-bold text-slate-500 block mb-1">Valor Mínimo (R$)</label>
                                  <input type="number" step="0.01" min="0" required value={tier.minValue} onChange={e => {
                                    const newTiers = [...formData.valueTiers];
                                    newTiers[idx].minValue = e.target.value;
                                    setFormData({...formData, valueTiers: newTiers});
                                  }} placeholder="Ex: 100.00" className="w-full border border-slate-200 rounded-lg p-2 text-sm focus:ring-2 focus:ring-indigo-500 bg-white" />
                                </div>
                                <div className="col-span-2 sm:col-span-1">
                                  <label className="text-[10px] font-bold text-slate-500 block mb-1">Descrição do Brinde</label>
                                  <input type="text" required value={tier.giftDescription} onChange={e => {
                                    const newTiers = [...formData.valueTiers];
                                    newTiers[idx].giftDescription = e.target.value;
                                    setFormData({...formData, valueTiers: newTiers});
                                  }} placeholder="Ex: Necessaire Exclusiva" className="w-full border border-slate-200 rounded-lg p-2 text-sm focus:ring-2 focus:ring-indigo-500 bg-white" />
                                </div>
                                <div className="col-span-2">
                                  <label className="text-[10px] font-bold text-slate-500 block mb-1">Mensagem de Sucesso no Carrinho</label>
                                  <input type="text" required value={tier.message} onChange={e => {
                                    const newTiers = [...formData.valueTiers];
                                    newTiers[idx].message = e.target.value;
                                    setFormData({...formData, valueTiers: newTiers});
                                  }} placeholder="Ex: Parabéns! Você ganhou uma Necessaire Exclusiva." className="w-full border border-slate-200 rounded-lg p-2 text-sm focus:ring-2 focus:ring-indigo-500 bg-white" />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="col-span-2 border-t border-slate-100 pt-5 mt-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 block">Metas de Vendas (Opcional)</label>
                    <div className="grid grid-cols-2 gap-4 mb-4">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 block mb-1">Qtd. Vendas (Unidades)</label>
                        <input value={formData.salesGoal} onChange={e=>setFormData({...formData, salesGoal: e.target.value})} type="number" placeholder="Ex: 500" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 block mb-1">Faturamento (R$)</label>
                        <input value={formData.revenueGoal} onChange={e=>setFormData({...formData, revenueGoal: e.target.value})} type="number" placeholder="Ex: 15000.00" step="0.01" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                      </div>
                    </div>
                  </div>

                  <div className="col-span-2 border-t border-slate-100 pt-5 mt-2">
                    <div className="flex items-center justify-between mb-3">
                      <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block m-0">Premiações do Ranking</label>
                      <button type="button" onClick={() => setFormData({...formData, prizes: [...formData.prizes, { position: formData.prizes.length + 1, description: '' }]})} className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1">
                        <Plus size={12} /> Adicionar Prêmio
                      </button>
                    </div>
                    {formData.prizes.length === 0 ? (
                      <div className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-lg border border-slate-100 text-center">Nenhum prêmio estruturado configurado. Adicione prêmios para exibi-los no ranking ao lado da afiliada.</div>
                    ) : (
                      <div className="space-y-2">
                        {formData.prizes.map((prize, idx) => (
                          <div key={idx} className="flex gap-2">
                            <div className="w-20">
                              <input type="number" min="1" value={prize.position} onChange={e => {
                                const newPrizes = [...formData.prizes];
                                newPrizes[idx].position = Number(e.target.value);
                                setFormData({...formData, prizes: newPrizes});
                              }} placeholder="Pos" className="w-full border border-slate-200 rounded-lg p-2 text-sm text-center focus:ring-2 focus:ring-indigo-500" />
                            </div>
                            <div className="flex-1 flex gap-2">
                              <input type="text" value={prize.description} onChange={e => {
                                const newPrizes = [...formData.prizes];
                                newPrizes[idx].description = e.target.value;
                                setFormData({...formData, prizes: newPrizes});
                              }} placeholder="Ex: Viagem, R$ 500, iPhone..." className="w-full border border-slate-200 rounded-lg p-2 text-sm focus:ring-2 focus:ring-indigo-500" />
                              <button type="button" onClick={() => {
                                const newPrizes = formData.prizes.filter((_, i) => i !== idx);
                                setFormData({...formData, prizes: newPrizes});
                              }} className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                                <Trash size={16} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    
                    <div className="mt-4">
                      <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Anotação Geral (Opcional)</label>
                      <input value={formData.prizeDescription} onChange={e=>setFormData({...formData, prizeDescription: e.target.value})} type="text" placeholder="Ex: Válido apenas para o mês de Julho" className="w-full border border-slate-200 rounded-lg p-2 font-medium text-xs focus:ring-2 focus:ring-indigo-500" />
                    </div>
                  </div>

                  {/* DESCONTO E ALVO DA CAMPANHA */}
                  <div className="col-span-2 border-t border-slate-100 pt-5 mt-2 grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Desconto de Afiliado na Campanha (%)</label>
                      <input 
                        value={formData.discountPercentage} 
                        onChange={e=>setFormData({...formData, discountPercentage: e.target.value})} 
                        type="number" 
                        placeholder="Ex: 15 para 15% de desconto" 
                        className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" 
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Aplicar Desconto da Campanha em:</label>
                      <select 
                        value={formData.targetType} 
                        onChange={e=>{
                          const type = e.target.value as any;
                          setFormData({...formData, targetType: type, targetIds: [], targetDiscounts: {}});
                        }} 
                        className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="PRODUCT">Produtos Específicos</option>
                        <option value="CATEGORY">Categorias Específicas</option>
                        <option value="SUBCATEGORY">Subcategorias Específicas</option>
                        <option value="ALL">Todos os Produtos da Loja</option>
                      </select>
                    </div>
                  </div>

                  {formData.targetType !== 'ALL' && (
                    <div className="col-span-2 border-t border-slate-100 pt-5 mt-2">
                      <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 block">
                        {formData.targetType === 'PRODUCT' && 'Produtos e Variações Participantes'}
                        {formData.targetType === 'CATEGORY' && 'Categorias Participantes'}
                        {formData.targetType === 'SUBCATEGORY' && 'Subcategorias Participantes'}
                      </label>

                      {formData.targetType === 'PRODUCT' && (
                        <div className="space-y-2 mb-2">
                          <div className="relative">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                              type="text"
                              placeholder="Buscar produto por nome, SKU ou variação..."
                              value={productSearch}
                              onChange={e => setProductSearch(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 pl-9 pr-8 py-2 rounded-xl text-xs font-medium focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                            />
                            {productSearch && (
                              <button
                                type="button"
                                onClick={() => setProductSearch('')}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                              >
                                <X size={13} />
                              </button>
                            )}
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 px-1">
                            <span>
                              {formData.targetIds.length} seleção(ões) ativa(s)
                            </span>
                            {formData.targetIds.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setFormData({ ...formData, targetIds: [], targetDiscounts: {} })}
                                className="text-red-500 hover:text-red-700 text-[10px] font-bold hover:underline"
                              >
                                Limpar seleção
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1.5">
                        {formData.targetType === 'PRODUCT' && products
                          .filter(p => {
                            if (p.is_enabled === false || p.id === 'p_kit_adesao' || p.isAdhesionKit) return false;
                            if (!productSearch.trim()) return true;
                            const term = productSearch.toLowerCase().trim();
                            const nameMatch = p.name?.toLowerCase().includes(term);
                            const skuMatch = p.sku?.toLowerCase().includes(term);
                            const sizeMatch = (p.sizes || []).some(s => s.toLowerCase().includes(term));
                            const varMatch = (p.variations || []).some(v => v.toLowerCase().includes(term));
                            return nameMatch || skuMatch || sizeMatch || varMatch;
                          })
                          .map(p => {
                            const variations = (p.sizes && p.sizes.length > 0) ? p.sizes : (p.variations || []);
                            const hasVariations = variations.length > 0;
                            const isWholeProductSelected = formData.targetIds.includes(p.id);
                            const selectedVariationsCount = isWholeProductSelected
                              ? variations.length
                              : variations.filter(v => formData.targetIds.includes(`${p.id}:::${v}`)).length;
                            const isPartiallySelected = !isWholeProductSelected && selectedVariationsCount > 0 && selectedVariationsCount < variations.length;
                            const isAllVariationsSelected = isWholeProductSelected || (hasVariations && selectedVariationsCount === variations.length);
                            const isExpanded = !!expandedProducts[p.id];

                            return (
                              <div key={p.id} className="border border-slate-200/80 rounded-xl overflow-hidden bg-white hover:border-indigo-200 transition-all">
                                <div className="flex items-center justify-between p-2.5 hover:bg-slate-50/80 transition-colors">
                                  <div className="flex items-center gap-3 flex-1 min-w-0">
                                    <input
                                      type="checkbox"
                                      checked={isAllVariationsSelected}
                                      ref={el => {
                                        if (el) el.indeterminate = isPartiallySelected;
                                      }}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          const toAdd = [p.id, ...variations.map(v => `${p.id}:::${v}`)];
                                          const newTargetIds = Array.from(new Set([...formData.targetIds, ...toAdd]));
                                          setFormData({ ...formData, targetIds: newTargetIds });
                                        } else {
                                          const newTargetIds = formData.targetIds.filter(id => id !== p.id && !id.startsWith(`${p.id}:::`));
                                          setFormData({ ...formData, targetIds: newTargetIds });
                                        }
                                      }}
                                      className="rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 w-4 h-4 cursor-pointer shrink-0"
                                    />
                                    {p.images?.[0] && (
                                      <img src={p.images[0]} alt="" className="w-8 h-8 rounded-lg object-contain bg-slate-50 border border-slate-100 shrink-0" />
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-xs font-bold text-slate-800 truncate">{p.name}</span>
                                        {hasVariations && (
                                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                                            isAllVariationsSelected
                                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                              : isPartiallySelected
                                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                                : 'bg-slate-100 text-slate-500'
                                          }`}>
                                            {isAllVariationsSelected
                                              ? 'Todas as variações'
                                              : isPartiallySelected
                                                ? `${selectedVariationsCount} de ${variations.length} variações`
                                                : `${variations.length} variações`}
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-[10px] text-slate-400 font-medium">
                                        {p.sku ? `SKU: ${p.sku} • ` : ''}R$ {p.price?.toFixed(2)}
                                      </p>
                                    </div>
                                  </div>

                                  {!hasVariations && isWholeProductSelected && formData.campaignType === 'DEFAULT' && (
                                    <div className="flex items-center gap-1 mr-1" onClick={e => e.stopPropagation()}>
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        max="100"
                                        placeholder={formData.discountPercentage || '0'}
                                        value={formData.targetDiscounts[p.id] ?? ''}
                                        onChange={e => setFormData({
                                          ...formData,
                                          targetDiscounts: { ...formData.targetDiscounts, [p.id]: e.target.value }
                                        })}
                                        className="w-16 bg-white border border-indigo-200 rounded-lg px-2 py-1 text-xs font-bold text-indigo-700 text-right outline-none focus:border-indigo-500"
                                        title="Desconto % específico para este produto (opcional)"
                                      />
                                      <span className="text-[10px] font-bold text-slate-400">%</span>
                                    </div>
                                  )}

                                  {hasVariations && (
                                    <button
                                      type="button"
                                      onClick={() => setExpandedProducts(prev => ({ ...prev, [p.id]: !prev[p.id] }))}
                                      className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors flex items-center gap-1 text-[11px] font-bold"
                                      title="Ver variações"
                                    >
                                      <span className="hidden sm:inline text-[10px]">Variações</span>
                                      {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                    </button>
                                  )}
                                </div>

                                {hasVariations && isExpanded && (
                                  <div className="bg-slate-50/80 border-t border-slate-100 p-2.5 pl-6 sm:pl-9 space-y-1.5 animate-in slide-in-from-top-1 duration-150">
                                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                                      <Layers size={11} /> Selecione as variações participantes:
                                    </div>
                                    {variations.map((v, vIdx) => {
                                      const varId = `${p.id}:::${v}`;
                                      const isVarChecked = isWholeProductSelected || formData.targetIds.includes(varId);
                                      const varPrice = p.sizePrices?.[vIdx];
                                      const varSku = p.variationSkus?.[v];
                                      const varImg = p.variationImages?.[v];

                                      return (
                                        <label
                                          key={varId}
                                          className={`flex items-center justify-between p-2 rounded-lg cursor-pointer border transition-colors ${
                                            isVarChecked ? 'bg-indigo-50/70 border-indigo-200 shadow-xs' : 'bg-white border-slate-200/60 hover:bg-slate-50'
                                          }`}
                                        >
                                          <div className="flex items-center gap-2.5">
                                            <input
                                              type="checkbox"
                                              checked={isVarChecked}
                                              onChange={(e) => {
                                                if (e.target.checked) {
                                                  const updated = Array.from(new Set([...formData.targetIds, varId]));
                                                  const allSelected = variations.every(otherV => otherV === v || updated.includes(`${p.id}:::${otherV}`));
                                                  if (allSelected) {
                                                    updated.push(p.id);
                                                  }
                                                  setFormData({ ...formData, targetIds: updated });
                                                } else {
                                                  let updated = formData.targetIds.filter(id => id !== p.id && id !== varId);
                                                  if (isWholeProductSelected) {
                                                    const otherVarIds = variations.filter(otherV => otherV !== v).map(otherV => `${p.id}:::${otherV}`);
                                                    updated = Array.from(new Set([...updated, ...otherVarIds]));
                                                  }
                                                  setFormData({ ...formData, targetIds: updated });
                                                }
                                              }}
                                              className="rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 w-3.5 h-3.5 cursor-pointer"
                                            />
                                            {varImg && (
                                              <img src={varImg} alt="" className="w-6 h-6 rounded object-contain bg-white border border-slate-100 shrink-0" />
                                            )}
                                            <span className="text-xs font-bold text-slate-700">{v}</span>
                                          </div>

                                          <div className="flex items-center gap-3 text-[10px] text-slate-500 font-medium">
                                            {varSku && <span className="text-slate-400 hidden sm:inline">SKU: {varSku}</span>}
                                            {varPrice !== undefined && <span className="font-bold text-slate-700">R$ {Number(varPrice).toFixed(2)}</span>}
                                            {isVarChecked && formData.campaignType === 'DEFAULT' && (
                                              <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                                <input
                                                  type="number"
                                                  step="0.01"
                                                  min="0"
                                                  max="100"
                                                  placeholder={formData.discountPercentage || '0'}
                                                  value={formData.targetDiscounts[varId] ?? ''}
                                                  onChange={e => setFormData({
                                                    ...formData,
                                                    targetDiscounts: { ...formData.targetDiscounts, [varId]: e.target.value }
                                                  })}
                                                  className="w-16 bg-white border border-indigo-200 rounded-lg px-2 py-1 text-xs font-bold text-indigo-700 text-right outline-none focus:border-indigo-500"
                                                  title="Desconto % específico para esta variação/embalagem"
                                                />
                                                <span className="text-[10px] font-bold text-slate-400">%</span>
                                              </div>
                                            )}
                                          </div>
                                        </label>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        {formData.targetType === 'CATEGORY' && categories.filter(c => c.is_enabled !== false).map(c => {
                          const isCatChecked = formData.targetIds.includes(c.id);
                          return (
                            <label key={c.id} className="flex items-center justify-between gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer">
                              <div className="flex items-center gap-3">
                                <input 
                                  type="checkbox" 
                                  checked={isCatChecked}
                                  onChange={(e) => {
                                    if (e.target.checked) setFormData({...formData, targetIds: [...formData.targetIds, c.id]});
                                    else setFormData({...formData, targetIds: formData.targetIds.filter(id => id !== c.id)});
                                  }}
                                  className="rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                                />
                                <span className="text-sm font-medium text-slate-700">{c.name}</span>
                              </div>
                              {isCatChecked && formData.campaignType === 'DEFAULT' && (
                                <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max="100"
                                    placeholder={formData.discountPercentage || '0'}
                                    value={formData.targetDiscounts[c.id] ?? ''}
                                    onChange={e => setFormData({
                                      ...formData,
                                      targetDiscounts: { ...formData.targetDiscounts, [c.id]: e.target.value }
                                    })}
                                    className="w-16 bg-white border border-indigo-200 rounded-lg px-2 py-1 text-xs font-bold text-indigo-700 text-right outline-none focus:border-indigo-500"
                                    title="Desconto % específico para esta categoria"
                                  />
                                  <span className="text-[10px] font-bold text-slate-400">%</span>
                                </div>
                              )}
                            </label>
                          );
                        })}
                        {formData.targetType === 'SUBCATEGORY' && categories.filter(c => c.is_enabled !== false).map(c => 
                          (c.subCategories || []).filter((sc: any) => sc.is_enabled !== false).map((sc) => {
                            const isSubChecked = formData.targetIds.includes(sc.id);
                            return (
                              <label key={sc.id} className="flex items-center justify-between gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer">
                                <div className="flex items-center gap-3">
                                  <input 
                                    type="checkbox" 
                                    checked={isSubChecked}
                                    onChange={(e) => {
                                      if (e.target.checked) setFormData({...formData, targetIds: [...formData.targetIds, sc.id]});
                                      else setFormData({...formData, targetIds: formData.targetIds.filter(id => id !== sc.id)});
                                    }}
                                    className="rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                                  />
                                  <span className="text-sm font-medium text-slate-700">{c.name} &rarr; {sc.name}</span>
                                </div>
                                {isSubChecked && formData.campaignType === 'DEFAULT' && (
                                  <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      max="100"
                                      placeholder={formData.discountPercentage || '0'}
                                      value={formData.targetDiscounts[sc.id] ?? ''}
                                      onChange={e => setFormData({
                                        ...formData,
                                        targetDiscounts: { ...formData.targetDiscounts, [sc.id]: e.target.value }
                                      })}
                                      className="w-16 bg-white border border-indigo-200 rounded-lg px-2 py-1 text-xs font-bold text-indigo-700 text-right outline-none focus:border-indigo-500"
                                      title="Desconto % específico para esta subcategoria"
                                    />
                                    <span className="text-[10px] font-bold text-slate-400">%</span>
                                  </div>
                                )}
                              </label>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
                </fieldset>
              </form>
            </div>
            <div className="p-6 border-t border-slate-100 flex justify-end gap-3 bg-slate-50 rounded-b-3xl">
              <button onClick={() => setIsModalOpen(false)} className="px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-200 rounded-xl transition-colors">{isOriginallyEnded ? 'Fechar' : 'Cancelar'}</button>
              {!isOriginallyEnded && (
                <button type="submit" form="campaign-form" className="px-5 py-2.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-lg shadow-indigo-600/20 transition-colors">Salvar Campanha</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* RANKING MODAL */}
      {rankingModalOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-amber-50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center text-amber-600">
                  <Trophy size={20} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-amber-900">Ranking: {selectedCampaignName}</h3>
                  <p className="text-xs text-amber-700 font-medium">Top 10 Afiliadas</p>
                </div>
              </div>
              <button onClick={() => setRankingModalOpen(false)} className="p-2 hover:bg-amber-100 rounded-full text-amber-600/70"><X size={20}/></button>
            </div>
            
            <div className="p-0 overflow-y-auto flex-1">
              {loadingRanking ? (
                <div className="flex justify-center py-12">
                  <div className="w-8 h-8 border-4 border-amber-200 border-t-amber-500 rounded-full animate-spin"></div>
                </div>
              ) : activeRanking.length === 0 ? (
                <div className="p-12 text-center">
                  <Activity size={32} className="mx-auto text-slate-300 mb-3" />
                  <p className="text-slate-500 font-medium">Ainda não há vendas para esta campanha.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {activeRanking.map((aff, idx) => {
                    const position = idx + 1;
                    const camp = campaigns.find(c => c.name === selectedCampaignName);
                    const prize = camp?.prizes?.find(p => p.position === position);
                    
                    return (
                    <div key={aff.affiliateId} className={`flex items-center justify-between p-4 ${idx < 3 ? 'bg-amber-50/30' : ''}`}>
                      <div className="flex items-center gap-4 flex-1">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center font-black text-sm shrink-0 ${
                          idx === 0 ? 'bg-amber-400 text-white shadow-md shadow-amber-400/30' :
                          idx === 1 ? 'bg-slate-300 text-white' :
                          idx === 2 ? 'bg-amber-700/40 text-white' :
                          'bg-slate-100 text-slate-500'
                        }`}>
                          {position}
                        </div>
                        <div className="flex flex-col truncate">
                          <span className="font-bold text-slate-700 truncate">{aff.affiliateName}</span>
                          {prize && (
                            <span className="text-[10px] font-bold text-amber-600 bg-amber-100/50 px-1.5 py-0.5 rounded truncate inline-block mt-0.5 max-w-[150px]">
                              🎁 {prize.description}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-black text-emerald-600">R$ {aff.revenue.toFixed(2)}</span>
                      </div>
                    </div>
                  )})}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

