import React, { useState, useEffect } from 'react';
import { getCampaigns, createCampaign, updateCampaign, deleteCampaign } from '../src/services/analytics';
import { Campaign, CampaignStatus, Product } from '../types';
import { Megaphone, Plus, Edit, Trash2, Calendar, Target, CheckCircle, Activity, Search, X } from 'lucide-react';
import { supabase } from '../src/lib/supabase';

interface AdminCampaignsProps {
  products: Product[];
}

export const AdminCampaigns: React.FC<AdminCampaignsProps> = ({ products }) => {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  // Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    objective: '',
    startDate: '',
    endDate: '',
    status: 'DRAFT' as CampaignStatus,
    productIds: [] as string[],
    salesGoal: '',
    revenueGoal: ''
  });

  const loadCampaigns = async () => {
    setLoading(true);
    try {
      const data = await getCampaigns();
      
      // Apuração automática
      const updatedCampaigns = await Promise.all(data.map(async (camp) => {
        if (camp.status === 'ACTIVE' || camp.status === 'ENDED') {
          // Calculate actuals
          const { data: orders } = await supabase
            .from('orders')
            .select('items')
            .eq('status', 'APPROVED')
            .gte('created_at', new Date(camp.startDate).toISOString())
            .lte('created_at', new Date(camp.endDate + 'T23:59:59.999Z').toISOString());
            
          let sales = 0;
          let rev = 0;
          
          (orders || []).forEach(o => {
            const items = o.items as any[];
            items.forEach(item => {
              if (camp.productIds.includes(item.productId)) {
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
      setFormData({
        name: campaign.name,
        objective: campaign.objective,
        startDate: campaign.startDate,
        endDate: campaign.endDate,
        status: campaign.status,
        productIds: campaign.productIds,
        salesGoal: campaign.salesGoal?.toString() || '',
        revenueGoal: campaign.revenueGoal?.toString() || ''
      });
    } else {
      setEditingId(null);
      setFormData({
        name: '', objective: '', startDate: '', endDate: '', status: 'DRAFT', productIds: [], salesGoal: '', revenueGoal: ''
      });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: formData.name,
      objective: formData.objective,
      startDate: formData.startDate,
      endDate: formData.endDate,
      status: formData.status,
      productIds: formData.productIds,
      salesGoal: formData.salesGoal ? Number(formData.salesGoal) : undefined,
      revenueGoal: formData.revenueGoal ? Number(formData.revenueGoal) : undefined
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

  const getStatusBadge = (status: CampaignStatus) => {
    const map = {
      DRAFT: { label: 'Rascunho', color: 'bg-slate-100 text-slate-700 border-slate-200' },
      ACTIVE: { label: 'Ativa', color: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
      PAUSED: { label: 'Pausada', color: 'bg-amber-100 text-amber-700 border-amber-200' },
      ENDED: { label: 'Encerrada', color: 'bg-indigo-100 text-indigo-700 border-indigo-200' }
    };
    const s = map[status];
    return <span className={`text-xs px-2.5 py-1 rounded-full font-bold border ${s.color}`}>{s.label}</span>;
  };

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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {campaigns.map(camp => {
            const revenueProgress = camp.revenueGoal ? (camp.revenueAchieved / camp.revenueGoal) * 100 : 0;
            const salesProgress = camp.salesGoal ? (camp.salesAchieved / camp.salesGoal) * 100 : 0;
            
            return (
              <div key={camp.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden flex flex-col gap-4">
                <div className="flex justify-between items-start gap-4">
                  <div>
                    <h3 className="font-black text-slate-800 text-lg leading-tight">{camp.name}</h3>
                    <p className="text-xs text-slate-500 font-medium mt-1">{camp.objective}</p>
                  </div>
                  {getStatusBadge(camp.status)}
                </div>

                <div className="flex items-center gap-2 text-xs font-bold text-slate-600 bg-slate-50 p-2 rounded-lg">
                  <Calendar size={14} className="text-indigo-500" />
                  {new Date(camp.startDate).toLocaleDateString('pt-BR')} até {new Date(camp.endDate).toLocaleDateString('pt-BR')}
                </div>

                <div className="space-y-4 my-2">
                  {camp.revenueGoal && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-bold text-slate-500">Faturamento</span>
                        <span className="font-black text-slate-800">R$ {camp.revenueAchieved.toFixed(2)} / R$ {camp.revenueGoal.toFixed(2)}</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2">
                        <div className="bg-emerald-500 h-2 rounded-full" style={{ width: `${Math.min(revenueProgress, 100)}%` }} />
                      </div>
                    </div>
                  )}

                  {camp.salesGoal && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-bold text-slate-500">Unidades Vendidas</span>
                        <span className="font-black text-slate-800">{camp.salesAchieved} / {camp.salesGoal}</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2">
                        <div className="bg-indigo-500 h-2 rounded-full" style={{ width: `${Math.min(salesProgress, 100)}%` }} />
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-auto pt-4 border-t border-slate-100 flex gap-2 justify-end">
                  <button onClick={() => openModal(camp)} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
                    <Edit size={18} />
                  </button>
                  <button onClick={async () => {
                    if (confirm('Excluir esta campanha?')) {
                      await deleteCampaign(camp.id);
                      loadCampaigns();
                    }
                  }} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            );
          })}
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
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Data Final *</label>
                    <input required value={formData.endDate} onChange={e=>setFormData({...formData, endDate: e.target.value})} type="date" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                  </div>
                  <div className="col-span-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Status</label>
                    <select value={formData.status} onChange={e=>setFormData({...formData, status: e.target.value as CampaignStatus})} className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500">
                      <option value="DRAFT">Rascunho</option>
                      <option value="ACTIVE">Ativa</option>
                      <option value="PAUSED">Pausada</option>
                      <option value="ENDED">Encerrada</option>
                    </select>
                  </div>

                  <div className="col-span-2 border-t border-slate-100 pt-5 mt-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 block">Metas (Opcional)</label>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <input value={formData.salesGoal} onChange={e=>setFormData({...formData, salesGoal: e.target.value})} type="number" placeholder="Ex: 500 (unidades)" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                      </div>
                      <div>
                        <input value={formData.revenueGoal} onChange={e=>setFormData({...formData, revenueGoal: e.target.value})} type="number" placeholder="Ex: 15000.00 (R$)" step="0.01" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                      </div>
                    </div>
                  </div>

                  <div className="col-span-2 border-t border-slate-100 pt-5 mt-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 block">Produtos Participantes</label>
                    <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1">
                      {products.map(p => (
                        <label key={p.id} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={formData.productIds.includes(p.id)}
                            onChange={(e) => {
                              if (e.target.checked) setFormData({...formData, productIds: [...formData.productIds, p.id]});
                              else setFormData({...formData, productIds: formData.productIds.filter(id => id !== p.id)});
                            }}
                            className="rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                          />
                          <span className="text-sm font-medium text-slate-700">{p.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </form>
            </div>
            <div className="p-6 border-t border-slate-100 flex justify-end gap-3 bg-slate-50 rounded-b-3xl">
              <button onClick={() => setIsModalOpen(false)} className="px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-200 rounded-xl transition-colors">Cancelar</button>
              <button type="submit" form="campaign-form" className="px-5 py-2.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-lg shadow-indigo-600/20 transition-colors">Salvar Campanha</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
