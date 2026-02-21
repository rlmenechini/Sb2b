
import React, { useMemo, useState, useEffect } from 'react';
import { User, Order, UserRole, OrderStatus, Commission, CommissionTier, AffiliateRequest, WithdrawalRequest } from '../types';
// Added ArrowRight to imports to fix "Cannot find name" error on line 349
import {
  TrendingUp, DollarSign, ExternalLink, ArrowUpRight, BarChart3,
  CreditCard, ShoppingBag, Clock, Ban, CheckCircle, Package,
  Trophy, User as UserIcon, MapPin, Landmark, Fingerprint,
  Calendar, Mail, Users, ChevronRight, Hash, ReceiptText,
  Search, Filter, ArrowDownRight, Tag, BarChart as BarChartIcon, Info, Save, X, Edit,
  TrendingDown, Check, UserPlus, Phone, Briefcase, Link2, Copy, AlertCircle, Banknote, Wallet,
  History, Plus, Star, Target, Flag, Sparkles, Upload, ArrowRight, Trash2
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from 'recharts';

interface DashboardViewProps {
  user: User;
  orders: Order[];
  commissions: Commission[];
  allUsers: User[];
  onUpdateProfile: (id: string, updates: Partial<User>) => void;
  onRequestAffiliate?: (request: AffiliateRequest) => void;
  onWithdrawalRequest?: (request: WithdrawalRequest) => void;
  withdrawalRequests?: WithdrawalRequest[];
  team?: User[];
  tiers?: CommissionTier[];
  rules?: any;
  onDeleteUser?: (userId: string) => void;
}

const DashboardView: React.FC<DashboardViewProps> = ({
  user, orders, commissions, allUsers, onUpdateProfile, onRequestAffiliate,
  onWithdrawalRequest, withdrawalRequests = [], team = [], tiers = [], rules, onDeleteUser
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'sales' | 'direct-sales' | 'profile' | 'team' | 'withdrawals'>('overview');
  const [searchTerm, setSearchTerm] = useState('');
  const [salesStatusFilter, setSalesStatusFilter] = useState<'ALL' | 'PENDING' | 'RELEASED' | 'AVAILABLE'>('ALL');
  const [salesDateFilter, setSalesDateFilter] = useState<string>('');

  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<User>(user);

  const [showWithdrawalModal, setShowWithdrawalModal] = useState(false);
  const [isProcessingWithdrawal, setIsProcessingWithdrawal] = useState(false);

  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [tempGoal, setTempGoal] = useState(user.teamGoal?.toString() || '0');

  // Estados para Adicionar Afiliado
  const [showAddAffiliateModal, setShowAddAffiliateModal] = useState(false);
  const [affiliateFormTab, setAffiliateFormTab] = useState<'ident' | 'address' | 'bank'>('ident');
  const [affiliateForm, setAffiliateForm] = useState<Partial<User>>({
    name: '', email: '', cpf: '', rg: '', phone: '', birthDate: '', gender: '',
    address: { street: '', number: '', zipCode: '', neighborhood: '', city: '', state: '' },
    bankAccount: { bankName: '', agency: '', account: '', pixKey: '' }
  });

  const MINIMUM_WITHDRAWAL = 100.00;

  // --- MÁSCARAS ---
  const maskCPF = (v: string) => v.replace(/\D/g, '').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})/, '$1-$2').slice(0, 14);
  const maskRG = (v: string) => v.replace(/\D/g, '').replace(/(\d{2})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})/, '$1-$2').slice(0, 12);
  const maskPhone = (v: string) => v.replace(/\D/g, '').replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2').slice(0, 15);
  const maskCEP = (v: string) => v.replace(/\D/g, '').replace(/(\d{5})(\d)/, '$1-$2').slice(0, 9);
  const maskDate = (v: string) => v.replace(/\D/g, '').replace(/(\d{2})(\d)/, '$1/$2').replace(/(\d{2})(\d)/, '$1/$2').slice(0, 10);

  const handleCEPChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = maskCEP(e.target.value);
    setAffiliateForm(prev => ({ ...prev, address: { ...prev.address!, zipCode: val } }));

    const cleanCEP = val.replace(/\D/g, '');
    if (cleanCEP.length === 8) {
      try {
        const response = await fetch(`https://viacep.com.br/ws/${cleanCEP}/json/`);
        const data = await response.json();
        if (!data.erro) {
          setAffiliateForm(prev => ({
            ...prev,
            address: {
              ...prev.address!,
              street: data.logradouro,
              neighborhood: data.bairro,
              city: data.localidade,
              state: data.uf
            }
          }));
        }
      } catch (err) {
        console.warn('Erro ao buscar CEP:', err);
      }
    }
  };

  const formatCurrency = (value: number) => {
    return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const handleSaveProfile = () => {
    onUpdateProfile(user.id, editForm);
    setIsEditing(false);
    alert('Perfil atualizado com sucesso!');
  };

  const handleSaveGoal = () => {
    const goalValue = parseFloat(tempGoal);
    onUpdateProfile(user.id, { teamGoal: isNaN(goalValue) ? 0 : goalValue });
    setIsEditingGoal(false);
    alert('Meta da equipe atualizada!');
  };

  const handleAddAffiliateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRequestAffiliate) return;

    const request: AffiliateRequest = {
      id: `req_${Date.now()}`,
      managerId: user.id,
      status: 'PENDING',
      data: affiliateForm,
      createdAt: new Date().toISOString()
    };

    onRequestAffiliate(request);
    setShowAddAffiliateModal(false);
    setAffiliateForm({
      name: '', email: '', cpf: '', phone: '',
      address: { street: '', number: '', zipCode: '', neighborhood: '', city: '', state: '' },
      bankAccount: { bankName: '', agency: '', account: '', pixKey: '' }
    });
    setAffiliateFormTab('ident');
    alert('Solicitação de nova afiliação enviada para aprovação do administrador!');
  };

  // Efeito para "Self-healing": se um gestor/afiliado não tem código, dispara uma atualização vazia
  // A função handleUpdateUser no App.tsx cuidará de gerar o código se ele estiver faltando.
  useEffect(() => {
    if ((user.role === UserRole.MANAGER || user.role === UserRole.AFFILIATE) && !user.affiliateCode) {
      console.log('[DashboardView] Detectado usuário sem código de afiliado. Solicitando geração automático...');
      onUpdateProfile(user.id, {});
    }
  }, [user.id, user.role, user.affiliateCode, onUpdateProfile]);

  const stats = useMemo(() => {
    const today = new Date();
    const myCommissions = commissions.filter(c => c.userId === user.id);

    const paidCommissions = myCommissions.filter(c => c.status === 'RELEASED');
    const totalEarned = paidCommissions.reduce((acc, c) => acc + c.amount, 0);

    const pendingCommissions = myCommissions.filter(c => c.status === 'PENDING');

    const availableCommissions = pendingCommissions.filter(c => new Date(c.releaseDate) <= today);
    const availableBalance = availableCommissions.reduce((acc, c) => acc + c.amount, 0);

    const actualPending = pendingCommissions.filter(c => new Date(c.releaseDate) > today).reduce((acc, c) => acc + c.amount, 0);

    // Volume direto (vendas próprias do gestor) - MÊS ATUAL
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();

    const directOrderIds = new Set(myCommissions.filter(c => c.type === 'DIRECT').map(c => c.orderId));
    const totalSalesVolume = orders
      .filter(o => {
        const orderDate = new Date(o.createdAt);
        return directOrderIds.has(o.id) &&
          o.status === OrderStatus.APPROVED &&
          orderDate.getMonth() === currentMonth &&
          orderDate.getFullYear() === currentYear;
      })
      .reduce((acc, o) => acc + (o.total - (o.shippingCost || 0)), 0);

    // Volume da equipe (vendas dos afiliados vinculados) - APENAS APROVADOS E MÊS ATUAL
    const teamMemberIds = new Set(team.map(m => m.id));
    const teamTotalVolume = orders
      .filter(o => {
        const orderDate = new Date(o.createdAt);
        return o.affiliateId &&
          teamMemberIds.has(o.affiliateId) &&
          o.status === OrderStatus.APPROVED &&
          orderDate.getMonth() === currentMonth &&
          orderDate.getFullYear() === currentYear;
      })
      .reduce((acc, o) => acc + (o.total - (o.shippingCost || 0)), 0);

    const myWithdrawals = withdrawalRequests.filter(w => w.userId === user.id);
    const totalWithdrawn = myWithdrawals.filter(w => w.status === 'APPROVED').reduce((acc, w) => acc + w.amount, 0);
    const totalWithdrawalPending = myWithdrawals.filter(w => w.status === 'PENDING').reduce((acc, w) => acc + w.amount, 0);

    // Lógica de Tier e Progressão
    const sortedTiers = [...tiers].sort((a, b) => a.minSales - b.minSales);
    const currentTierIndex = sortedTiers.reduce((acc, t, idx) => (teamTotalVolume >= t.minSales ? idx : acc), 0);
    const currentTier = sortedTiers[currentTierIndex] || sortedTiers[0];
    const nextTier = sortedTiers[currentTierIndex + 1] || null;

    const tierProgress = nextTier
      ? Math.min(100, (teamTotalVolume / nextTier.minSales) * 100)
      : 100;

    const goalProgress = user.teamGoal && user.teamGoal > 0
      ? Math.min(100, (teamTotalVolume / user.teamGoal) * 100)
      : 0;

    // Dados para o Gráfico Mensal
    const last6Months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date();
      d.setMonth(d.getMonth() - (5 - i));
      return {
        month: d.toLocaleString('pt-BR', { month: 'short' }).toUpperCase(),
        monthNum: d.getMonth(),
        year: d.getFullYear(),
        total: 0
      };
    });

    orders
      .filter(o => o.status === OrderStatus.APPROVED && (o.affiliateId === user.id || (teamMemberIds.has(o.affiliateId || ''))))
      .forEach(o => {
        const orderDate = new Date(o.createdAt);
        const m = orderDate.getMonth();
        const y = orderDate.getFullYear();
        const dataPoint = last6Months.find(p => p.monthNum === m && p.year === y);
        if (dataPoint) {
          dataPoint.total += (o.total - (o.shippingCost || 0));
        }
      });

    const monthlySalesData = last6Months.map(p => ({
      name: p.month,
      value: p.total
    }));

    return {
      totalEarned, pending: actualPending, availableBalance, totalSalesVolume,
      salesCount: directOrderIds.size, currentTier, nextTier, tierProgress, teamTotalVolume,
      totalWithdrawn, totalWithdrawalPending, teamSize: team.length,
      goalProgress,
      monthlySalesData
    };
  }, [commissions, orders, tiers, user.id, user.teamGoal, team, withdrawalRequests]);

  const handleWithdrawalRequestInternal = () => {
    if (!user.bankAccount?.pixKey) {
      alert('Configure sua chave PIX no perfil antes de solicitar o saque.');
      setActiveSubTab('profile');
      return;
    }
    if (stats.availableBalance < MINIMUM_WITHDRAWAL) {
      alert(`O valor mínimo para saque é de R$ ${formatCurrency(MINIMUM_WITHDRAWAL)}. Seu saldo disponível: R$ ${formatCurrency(stats.availableBalance)}`);
      return;
    }

    setIsProcessingWithdrawal(true);
    const request: WithdrawalRequest = {
      id: `wth_${Date.now()}`,
      userId: user.id,
      amount: stats.availableBalance,
      status: 'PENDING',
      pixKey: user.bankAccount.pixKey,
      bankName: user.bankAccount.bankName,
      createdAt: new Date().toISOString()
    };
    if (onWithdrawalRequest) onWithdrawalRequest(request);

    setTimeout(() => {
      setIsProcessingWithdrawal(false);
      setShowWithdrawalModal(false);
      alert('Solicitação de saque enviada com sucesso! Aguarde o processamento do administrador.');
    }, 1200);
  };

  const referralLink = user.affiliateCode
    ? `${window.location.origin}/?ref=${user.affiliateCode}`
    : `${window.location.origin}/ (Gerando seu link...)`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(referralLink);
    alert('Link de indicação copiado para a área de transferência!');
  };

  const mySalesHistory = useMemo(() => {
    return commissions
      .filter(c => c.userId === user.id)
      .map(comm => ({
        commission: comm,
        order: orders.find(o => o.id === comm.orderId),
        customer: allUsers.find(u => u.id === orders.find(o => o.id === comm.orderId)?.customerId)
      }))
      .filter(item => {
        const matchesClient = !searchTerm || item.customer?.name.toLowerCase().includes(searchTerm.toLowerCase());

        const isAvailable = new Date(item.commission.releaseDate) <= new Date() && item.commission.status === 'PENDING';
        const matchesStatus = salesStatusFilter === 'ALL' ||
          (salesStatusFilter === 'RELEASED' && item.commission.status === 'RELEASED') ||
          (salesStatusFilter === 'PENDING' && item.commission.status === 'PENDING' && !isAvailable) ||
          (salesStatusFilter === 'AVAILABLE' && isAvailable);

        const matchesDate = !salesDateFilter || item.commission.releaseDate.split('T')[0] === salesDateFilter;

        return matchesClient && matchesStatus && matchesDate;
      });
  }, [commissions, orders, allUsers, searchTerm, salesStatusFilter, salesDateFilter, user.id]);

  const directSalesHistory = useMemo(() => {
    return mySalesHistory.filter(item => item.commission.type === 'DIRECT');
  }, [mySalesHistory]);

  // Função para calcular volume individual de um membro do time (Apenas aprovados)
  const getMemberVolume = (memberId: string) => {
    return orders
      .filter(o => o.affiliateId === memberId && o.status === OrderStatus.APPROVED)
      .reduce((acc, o) => acc + (o.total - (o.shippingCost || 0)), 0);
  };

  return (
    <div className="space-y-8 pb-20 animate-in fade-in">
      {/* Modal de Saque */}
      {showWithdrawalModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden p-10 space-y-8 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-50 pb-6">
              <h3 className="text-xl font-black text-[#002b5c] italic">Solicitar Saque</h3>
              <button onClick={() => setShowWithdrawalModal(false)} className="text-slate-400 hover:text-red-500"><X size={24} /></button>
            </div>
            <div className="text-center">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Saldo Disponível para Saque</p>
              <h4 className="text-5xl font-black text-[#002b5c] tracking-tighter italic">R$ {formatCurrency(stats.availableBalance)}</h4>
              {stats.availableBalance < MINIMUM_WITHDRAWAL && (
                <p className="text-[10px] font-black text-red-500 uppercase mt-4 flex items-center justify-center gap-1"><AlertCircle size={12} /> Mínimo p/ saque: R$ {formatCurrency(MINIMUM_WITHDRAWAL)}</p>
              )}
            </div>
            <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100 space-y-4">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2"><Landmark size={14} /> Destino PIX</p>
              <p className="text-lg font-black text-[#002b5c] truncate">{user.bankAccount?.pixKey || 'Chave PIX não cadastrada'}</p>
              <p className="text-xs font-bold text-slate-400">{user.bankAccount?.bankName}</p>
            </div>
            <div className="flex gap-4">
              <button onClick={() => setShowWithdrawalModal(false)} className="flex-1 py-4 text-slate-400 font-black uppercase text-[10px]">Cancelar</button>
              <button
                disabled={stats.availableBalance < MINIMUM_WITHDRAWAL || !user.bankAccount?.pixKey || isProcessingWithdrawal}
                onClick={handleWithdrawalRequestInternal}
                className="flex-[2] bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white py-4 rounded-2xl font-black uppercase text-[10px] shadow-xl transition-all"
              >
                {isProcessingWithdrawal ? 'Enviando Pedido...' : 'Confirmar Saque'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Adicionar Afiliado (Gestor) */}
      {showAddAffiliateModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-4xl rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-8 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-blue-50 text-[#002b5c] rounded-2xl flex items-center justify-center shadow-inner"><UserPlus size={24} /></div>
                <div>
                  <h3 className="text-2xl font-black text-[#002b5c] italic tracking-tight">Novo Parceiro de Rede</h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Cadastro de solicitação para sua rede</p>
                </div>
              </div>
              <button onClick={() => setShowAddAffiliateModal(false)} className="p-3 bg-white border border-slate-200 rounded-2xl hover:rotate-90 transition-all shadow-sm"><X size={20} /></button>
            </div>

            <div className="px-8 py-4 bg-white border-b border-slate-50 flex gap-4 overflow-x-auto scrollbar-hide">
              {[
                { id: 'ident', label: 'Dados Pessoais', icon: <Fingerprint size={16} /> },
                { id: 'address', label: 'Logística', icon: <MapPin size={16} /> },
                { id: 'bank', label: 'Comissionamento', icon: <Landmark size={16} /> }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAffiliateFormTab(tab.id as any)}
                  className={`flex items-center gap-2 px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${affiliateFormTab === tab.id ? 'bg-blue-50 text-[#002b5c] border border-blue-100 shadow-sm' : 'text-slate-400 hover:bg-slate-50'}`}
                >
                  {tab.icon} {tab.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleAddAffiliateSubmit} className="flex-1 overflow-y-auto p-10 space-y-10">
              {affiliateFormTab === 'ident' && (
                <div className="space-y-8 animate-in slide-in-from-bottom-2 duration-300">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Nome Completo *</label>
                      <input required value={affiliateForm.name} onChange={e => setAffiliateForm({ ...affiliateForm, name: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none focus:border-[#002b5c] focus:bg-white transition-all" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">E-mail de Trabalho *</label>
                      <input required type="email" value={affiliateForm.email} onChange={e => setAffiliateForm({ ...affiliateForm, email: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none focus:border-[#002b5c] focus:bg-white transition-all" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">CPF *</label>
                      <input required value={affiliateForm.cpf} onChange={e => setAffiliateForm({ ...affiliateForm, cpf: maskCPF(e.target.value) })} maxLength={14} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">RG</label>
                      <input value={affiliateForm.rg} onChange={e => setAffiliateForm({ ...affiliateForm, rg: maskRG(e.target.value) })} maxLength={12} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Data Nascimento</label>
                      <input type="date" value={affiliateForm.birthDate} onChange={e => setAffiliateForm({ ...affiliateForm, birthDate: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">WhatsApp / Contato *</label>
                      <input required value={affiliateForm.phone} onChange={e => setAffiliateForm({ ...affiliateForm, phone: maskPhone(e.target.value) })} maxLength={15} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none" />
                    </div>
                  </div>
                </div>
              )}

              {affiliateFormTab === 'address' && (
                <div className="space-y-8 animate-in slide-in-from-bottom-2 duration-300">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">CEP *</label>
                      <input required value={affiliateForm.address?.zipCode} onChange={handleCEPChange} maxLength={9} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Cidade / UF *</label>
                      <div className="flex gap-2">
                        <input required placeholder="Cidade" value={affiliateForm.address?.city} onChange={e => setAffiliateForm({ ...affiliateForm, address: { ...affiliateForm.address!, city: e.target.value } })} className="flex-1 bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none" />
                        <input required maxLength={2} placeholder="UF" value={affiliateForm.address?.state} onChange={e => setAffiliateForm({ ...affiliateForm, address: { ...affiliateForm.address!, state: e.target.value.toUpperCase() } })} className="w-20 bg-slate-50 border border-slate-100 px-4 py-4 rounded-2xl font-black text-center outline-none" />
                      </div>
                    </div>
                    <div className="col-span-2 grid grid-cols-3 gap-4">
                      <div className="col-span-2 space-y-2">
                        <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Logradouro *</label>
                        <input required value={affiliateForm.address?.street} onChange={e => setAffiliateForm({ ...affiliateForm, address: { ...affiliateForm.address!, street: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none" />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Nº *</label>
                        <input required value={affiliateForm.address?.number} onChange={e => setAffiliateForm({ ...affiliateForm, address: { ...affiliateForm.address!, number: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none" />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {affiliateFormTab === 'bank' && (
                <div className="space-y-8 animate-in slide-in-from-bottom-2 duration-300">
                  <div className="bg-emerald-50/50 p-8 rounded-[2rem] border border-emerald-100 flex items-center gap-6">
                    <Banknote size={32} className="text-emerald-600" />
                    <div>
                      <h4 className="font-black text-emerald-600 italic tracking-tight uppercase leading-none mb-1">Dados Bancários</h4>
                      <p className="text-xs text-slate-500 font-medium">Informações necessárias para o repasse de comissões.</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Instituição Bancária</label>
                      <input value={affiliateForm.bankAccount?.bankName} onChange={e => setAffiliateForm({ ...affiliateForm, bankAccount: { ...affiliateForm.bankAccount!, bankName: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Chave PIX Principal *</label>
                      <input required value={affiliateForm.bankAccount?.pixKey} onChange={e => setAffiliateForm({ ...affiliateForm, bankAccount: { ...affiliateForm.bankAccount!, pixKey: e.target.value } })} className="w-full bg-white border-2 border-[#002b5c]/10 px-6 py-4 rounded-2xl font-black text-[#002b5c] outline-none" />
                    </div>
                  </div>
                </div>
              )}
            </form>

            <div className="p-8 border-t border-slate-100 bg-slate-50/50 flex gap-4 justify-between items-center">
              <button type="button" onClick={() => setShowAddAffiliateModal(false)} className="px-6 py-3 text-slate-400 font-black uppercase text-[10px] tracking-widest hover:text-slate-600 transition-colors">CANCELAR</button>
              <div className="flex gap-4">
                {affiliateFormTab !== 'ident' && (
                  <button type="button" onClick={() => setAffiliateFormTab(affiliateFormTab === 'bank' ? 'address' : 'ident')} className="px-10 py-4 bg-white border border-slate-200 rounded-2xl font-black uppercase text-[10px] hover:bg-slate-50 transition-all">VOLTAR</button>
                )}
                {affiliateFormTab !== 'bank' ? (
                  <button type="button" onClick={() => setAffiliateFormTab(affiliateFormTab === 'ident' ? 'address' : 'bank')} className="px-10 py-4 bg-slate-900 text-white rounded-2xl font-black uppercase text-[10px] flex items-center gap-3 hover:brightness-110 transition-all">PRÓXIMO <ArrowRight size={14} /></button>
                ) : (
                  <button type="button" onClick={handleAddAffiliateSubmit} className="px-12 py-4 bg-[#002b5c] text-white rounded-2xl font-black uppercase text-[10px] tracking-widest shadow-xl hover:brightness-125 transition-all flex items-center gap-3"><Save size={16} /> ENVIAR SOLICITAÇÃO</button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cabeçalho */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight italic uppercase">Painel de Performance</h1>
          <p className="text-slate-500 font-medium">Gestão de resultados Onbio.</p>
        </div>
        <div className="flex gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm overflow-x-auto scrollbar-hide">
          {['overview', (user.role === UserRole.MANAGER ? 'direct-sales' : null), 'sales', 'withdrawals', (user.role === UserRole.MANAGER ? 'team' : null), 'profile'].filter(Boolean).map(tab => (
            <button key={tab} onClick={() => setActiveSubTab(tab as any)} className={`px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all whitespace-nowrap ${activeSubTab === tab ? 'bg-[#002b5c] text-white shadow-lg' : 'text-slate-400 hover:bg-slate-50'}`}>
              {tab === 'overview' && 'Início'}
              {tab === 'direct-sales' && 'Vendas Diretas'}
              {tab === 'sales' && (user.role === UserRole.MANAGER ? 'Comissões (Geral)' : 'Vendas')}
              {tab === 'withdrawals' && 'Meus Saques'}
              {tab === 'team' && 'Sua Rede'}
              {tab === 'profile' && 'Perfil'}
            </button>
          ))}
        </div>
      </div>

      {/* Conteúdo Início */}
      {activeSubTab === 'overview' && (
        <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-500">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm">
              <TrendingUp className="text-blue-600 mb-4" size={24} />
              <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest">Seu Volume Direto (Mês Atual)</p>
              <h3 className="text-2xl font-black text-slate-900 tracking-tighter italic">R$ {formatCurrency(stats.totalSalesVolume)}</h3>
            </div>
            <div className="bg-[#002b5c] p-8 rounded-[2.5rem] text-white shadow-xl relative group overflow-hidden">
              <div className="absolute -right-4 -bottom-4 w-24 h-24 bg-white/5 rounded-full blur-2xl"></div>
              <Wallet className="text-emerald-400 mb-4 relative z-10" size={24} />
              <p className="text-white/60 text-[10px] font-black uppercase tracking-widest relative z-10">Disponível para Saque</p>
              <h3 className="text-2xl font-black tracking-tighter italic relative z-10">R$ {formatCurrency(stats.availableBalance)}</h3>
              <button onClick={() => setShowWithdrawalModal(true)} className="absolute top-8 right-8 bg-emerald-500 text-white p-2 rounded-xl hover:scale-110 transition-transform shadow-lg z-20"><Plus size={16} strokeWidth={4} /></button>
            </div>
            <div className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm">
              <Clock className="text-orange-600 mb-4" size={24} />
              <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest">Comissões Pendentes</p>
              <h3 className="text-2xl font-black text-slate-900 tracking-tighter italic">R$ {formatCurrency(stats.pending)}</h3>
            </div>

            {/* Link de Indicação - Novo Card Compacto */}
            <div className="bg-gradient-to-br from-indigo-600 to-blue-700 p-8 rounded-[2.5rem] text-white shadow-xl flex flex-col justify-between group overflow-hidden relative">
              <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-2xl -mr-16 -mt-16 group-hover:scale-150 transition-transform duration-700"></div>
              <div className="relative z-10">
                <div className="flex items-center gap-2 mb-4">
                  <Link2 size={18} className="text-blue-200" />
                  <p className="text-blue-100 text-[10px] font-black uppercase tracking-[0.2em]">Seu Link</p>
                </div>
                <div className="bg-white/10 p-2.5 rounded-xl border border-white/10 mb-4">
                  <p className="text-[10px] font-mono truncate">{referralLink}</p>
                </div>
              </div>
              <button
                onClick={handleCopyLink}
                disabled={!user.affiliateCode}
                className="w-full bg-white text-indigo-600 py-3 rounded-xl font-black uppercase text-[10px] tracking-widest shadow-lg hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 relative z-10"
              >
                <Copy size={14} /> {user.affiliateCode ? 'COPIAR LINK' : 'GERANDO LINK...'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Nível de Carreira (Apenas para Gestores) */}
            {user.role === UserRole.MANAGER && (
              <div className="lg:col-span-1 bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-sm flex flex-col items-center justify-center text-center space-y-4">
                <div className="w-16 h-16 bg-amber-50 text-amber-500 rounded-2xl flex items-center justify-center shadow-inner">
                  <Trophy size={32} />
                </div>
                <div>
                  <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest mb-1">Status de Carreira</p>
                  <h3 className="text-3xl font-black text-[#002b5c] tracking-tighter italic uppercase">{stats.currentTier?.name}</h3>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div className="bg-amber-500 h-full transition-all duration-1000" style={{ width: `${stats.tierProgress}%` }}></div>
                </div>
                {stats.nextTier && (
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tight">Faltam R$ {formatCurrency(stats.nextTier.minSales - stats.teamTotalVolume)} para o próximo nível</p>
                )}
              </div>
            )}

            {/* Gráfico de Vendas */}
            <div className={`${user.role === UserRole.MANAGER ? 'lg:col-span-3' : 'lg:col-span-4'} bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-8`}>
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-black text-slate-900 uppercase tracking-widest">Performance Mensal</h4>
                  <p className="text-[10px] font-medium text-slate-500">Volume de vendas dos últimos 6 meses</p>
                </div>
                <div className="flex items-center gap-2 text-emerald-500 bg-emerald-50 px-3 py-1.5 rounded-full">
                  <TrendingUp size={14} />
                  <span className="text-[10px] font-black">EM CRESCIMENTO</span>
                </div>
              </div>
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.monthlySalesData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="name"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 900 }}
                      dy={10}
                    />
                    <YAxis hide />
                    <Tooltip
                      cursor={{ fill: '#f8fafc' }}
                      contentStyle={{
                        borderRadius: '20px',
                        border: 'none',
                        boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)',
                        padding: '15px'
                      }}
                      formatter={(value: any) => [`R$ ${formatCurrency(value)}`, 'Volume']}
                      labelStyle={{ fontWeight: 900, marginBottom: '5px', fontSize: '12px', color: '#002b5c' }}
                    />
                    <Bar
                      dataKey="value"
                      fill="#5c56e9"
                      radius={[10, 10, 10, 10]}
                      barSize={40}
                    >
                      {stats.monthlySalesData.map((_entry: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={index === stats.monthlySalesData.length - 1 ? '#002b5c' : '#5c56e9'} fillOpacity={index === stats.monthlySalesData.length - 1 ? 1 : 0.2 + (index * 0.15)} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Vendas Diretas do Gestor */}
      {activeSubTab === 'direct-sales' && (
        <div className="bg-white rounded-[2.5rem] border border-slate-200 overflow-hidden shadow-sm animate-in slide-in-from-bottom-4">
          <div className="p-8 border-b border-slate-50 flex flex-col lg:flex-row gap-6 justify-between items-start lg:items-center bg-slate-50/30">
            <div className="space-y-1">
              <h3 className="text-xl font-black text-slate-900 italic uppercase">Minhas Vendas Diretas</h3>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Vendas realizadas através do seu link exclusivo</p>
            </div>

            <div className="flex flex-wrap items-center gap-4 w-full lg:w-auto">
              <div className="relative flex-1 lg:flex-none lg:w-64">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
                <input
                  placeholder="Filtrar cliente..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className="w-full bg-white border border-slate-200 pl-10 pr-4 py-2.5 rounded-xl text-xs font-bold outline-none focus:border-[#002b5c] transition-all"
                />
              </div>

              <div className="flex-1 lg:flex-none">
                <select
                  value={salesStatusFilter}
                  onChange={e => setSalesStatusFilter(e.target.value as any)}
                  className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest outline-none focus:border-[#002b5c]"
                >
                  <option value="ALL">TODOS OS STATUS</option>
                  <option value="PENDING">EM ANÁLISE</option>
                  <option value="AVAILABLE">LIBERADO</option>
                  <option value="RELEASED">PAGO</option>
                </select>
              </div>

              <div className="flex-1 lg:flex-none relative">
                <input
                  type="date"
                  value={salesDateFilter}
                  onChange={e => setSalesDateFilter(e.target.value)}
                  className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-black uppercase outline-none focus:border-[#002b5c]"
                />
              </div>

              {(searchTerm || salesStatusFilter !== 'ALL' || salesDateFilter) && (
                <button
                  onClick={() => { setSearchTerm(''); setSalesStatusFilter('ALL'); setSalesDateFilter(''); }}
                  className="p-2.5 text-red-500 hover:bg-red-50 rounded-xl transition-all"
                  title="Limpar Filtros"
                >
                  <X size={18} />
                </button>
              )}
            </div>
          </div>
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-slate-400 text-[9px] uppercase font-black tracking-widest border-b border-slate-100">
              <tr>
                <th className="px-8 py-5">Cliente / Pedido</th>
                <th className="px-8 py-5">Valor Pedido</th>
                <th className="px-8 py-5">Sua Comissão</th>
                <th className="px-8 py-5">Data Liberação</th>
                <th className="px-8 py-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {directSalesHistory.map(item => {
                const isAvailable = new Date(item.commission.releaseDate) <= new Date() && item.commission.status === 'PENDING';
                return (
                  <tr key={item.commission.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-8 py-5">
                      <p className="font-black text-slate-900 text-sm">{item.customer?.name || 'Venda Direta'}</p>
                      <p className="text-[9px] font-mono text-slate-400 mt-1">#ORD-{item.order?.id.slice(-6).toUpperCase()}</p>
                    </td>
                    <td className="px-8 py-5 font-black text-slate-700">R$ {formatCurrency(item.order?.total || 0)}</td>
                    <td className="px-8 py-5 font-black text-emerald-600">R$ {formatCurrency(item.commission.amount)}</td>
                    <td className="px-8 py-5">
                      <div className="flex items-center gap-2">
                        <Calendar size={14} className="text-blue-500" />
                        <p className="text-xs font-black text-slate-700">{new Date(item.commission.releaseDate).toLocaleDateString('pt-BR')}</p>
                      </div>
                    </td>
                    <td className="px-8 py-5 text-right">
                      <span className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest ${item.commission.status === 'RELEASED' ? 'bg-green-50 text-green-700' :
                        isAvailable ? 'bg-emerald-50 text-emerald-700' :
                          'bg-orange-50 text-orange-700'
                        }`}>
                        {item.commission.status === 'RELEASED' ? 'PAGO' : isAvailable ? 'LIBERADO' : 'EM ANÁLISE'}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {directSalesHistory.length === 0 && (
                <tr><td colSpan={5} className="py-20 text-center text-slate-300 font-black uppercase text-xs tracking-widest">Nenhuma venda direta registrada.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Vendas com Data de Liberação */}
      {activeSubTab === 'sales' && (
        <div className="bg-white rounded-[2.5rem] border border-slate-200 overflow-hidden shadow-sm animate-in slide-in-from-bottom-4">
          <div className="p-8 border-b border-slate-50 flex flex-col lg:flex-row gap-6 justify-between items-start lg:items-center bg-slate-50/30">
            <h3 className="text-xl font-black text-slate-900 italic">Histórico de Comissões</h3>

            <div className="flex flex-wrap items-center gap-4 w-full lg:w-auto">
              <div className="relative flex-1 lg:flex-none lg:w-64">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
                <input
                  placeholder="Filtrar cliente..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className="w-full bg-white border border-slate-200 pl-10 pr-4 py-2.5 rounded-xl text-xs font-bold outline-none focus:border-[#002b5c] transition-all"
                />
              </div>

              <div className="flex-1 lg:flex-none">
                <select
                  value={salesStatusFilter}
                  onChange={e => setSalesStatusFilter(e.target.value as any)}
                  className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest outline-none focus:border-[#002b5c]"
                >
                  <option value="ALL">TODOS OS STATUS</option>
                  <option value="PENDING">EM ANÁLISE</option>
                  <option value="AVAILABLE">LIBERADO</option>
                  <option value="RELEASED">PAGO</option>
                </select>
              </div>

              <div className="flex-1 lg:flex-none relative">
                <input
                  type="date"
                  value={salesDateFilter}
                  onChange={e => setSalesDateFilter(e.target.value)}
                  className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-black uppercase outline-none focus:border-[#002b5c]"
                />
              </div>

              {(searchTerm || salesStatusFilter !== 'ALL' || salesDateFilter) && (
                <button
                  onClick={() => { setSearchTerm(''); setSalesStatusFilter('ALL'); setSalesDateFilter(''); }}
                  className="p-2.5 text-red-500 hover:bg-red-50 rounded-xl transition-all"
                  title="Limpar Filtros"
                >
                  <X size={18} />
                </button>
              )}
            </div>
          </div>
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-slate-400 text-[9px] uppercase font-black tracking-widest border-b border-slate-100">
              <tr>
                <th className="px-8 py-5">Pedido / Cliente</th>
                <th className="px-8 py-5">Valor Pedido</th>
                <th className="px-8 py-5">Sua Comissão</th>
                <th className="px-8 py-5">Data Liberação</th>
                <th className="px-8 py-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {mySalesHistory.map(item => {
                const isAvailable = new Date(item.commission.releaseDate) <= new Date() && item.commission.status === 'PENDING';
                return (
                  <tr key={item.commission.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-8 py-5">
                      <p className="font-black text-slate-900 text-sm">{item.customer?.name || 'Venda Direta'}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <p className="text-[9px] font-mono text-slate-400">#ORD-{item.order?.id.slice(-6).toUpperCase()}</p>
                        {item.commission.type === 'INDIRECT' ? (
                          <span className="px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded-md text-[9px] font-black uppercase tracking-wider border border-indigo-100">Equipe</span>
                        ) : (
                          <span className="px-2 py-0.5 bg-slate-50 text-slate-500 rounded-md text-[9px] font-bold uppercase tracking-wider border border-slate-100">Própria</span>
                        )}
                      </div>
                    </td>
                    <td className="px-8 py-5 font-black text-slate-700">R$ {formatCurrency(item.order?.total || 0)}</td>
                    <td className="px-8 py-5 font-black text-emerald-600">R$ {formatCurrency(item.commission.amount)}</td>
                    <td className="px-8 py-5">
                      <div className="flex items-center gap-2">
                        <Calendar size={14} className="text-blue-500" />
                        <p className="text-xs font-black text-slate-700">{new Date(item.commission.releaseDate).toLocaleDateString('pt-BR')}</p>
                      </div>
                    </td>
                    <td className="px-8 py-5 text-right">
                      <span className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest ${item.commission.status === 'RELEASED' ? 'bg-green-50 text-green-700' :
                        isAvailable ? 'bg-emerald-50 text-emerald-700' :
                          'bg-orange-50 text-orange-700'
                        }`}>
                        {item.commission.status === 'RELEASED' ? 'PAGO' : isAvailable ? 'LIBERADO' : 'EM ANÁLISE'}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {mySalesHistory.length === 0 && (
                <tr><td colSpan={5} className="py-20 text-center text-slate-300 font-black uppercase text-xs tracking-widest">Nenhuma venda registrada.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Aba Rede (Gestor) */}
      {activeSubTab === 'team' && (
        <div className="space-y-8 animate-in slide-in-from-bottom-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

            {/* Card de Progressão de Carreira Dinâmico */}
            <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-4">
                  <Sparkles className="text-amber-500" size={20} />
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Nível de Carreira Atual</p>
                </div>
                <h3 className="text-3xl font-black text-[#002b5c] tracking-tighter italic uppercase">{stats.currentTier?.name}</h3>
                <p className="text-[10px] font-bold text-slate-400 uppercase mt-1">
                  {stats.nextTier ? `Próximo Nível: ${stats.nextTier.name}` : 'Nível Máximo Alcançado!'}
                </p>
              </div>

              {stats.nextTier && (
                <div className="mt-6 space-y-2">
                  <div className="flex justify-between items-end">
                    <span className="text-[10px] font-black text-slate-400 uppercase">Progresso p/ {stats.nextTier.name}</span>
                    <span className="text-sm font-black text-[#002b5c] italic">{stats.tierProgress.toFixed(0)}%</span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#002b5c] to-blue-500 transition-all duration-1000 ease-out rounded-full"
                      style={{ width: `${stats.tierProgress}%` }}
                    />
                  </div>
                  <p className="text-[9px] font-bold text-slate-400 text-right uppercase">Faltam R$ {formatCurrency(Math.max(0, stats.nextTier.minSales - stats.teamTotalVolume))} em vendas aprovadas</p>
                </div>
              )}
            </div>

            {/* Card de Meta Dinâmico */}
            <div className="lg:col-span-2 bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm flex flex-col justify-center space-y-4">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <Target className="text-[#002b5c]" size={20} />
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Meta de Vendas da Equipe (Mês Atual)</p>
                </div>
                {isEditingGoal ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={tempGoal}
                      onChange={e => setTempGoal(e.target.value)}
                      className="w-32 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl font-black text-sm outline-none focus:border-[#002b5c]"
                    />
                    <button onClick={handleSaveGoal} className="p-2 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-600 hover:text-white transition-all"><Check size={16} /></button>
                    <button onClick={() => setIsEditingGoal(false)} className="p-2 bg-red-50 text-red-600 rounded-xl hover:bg-red-600 hover:text-white transition-all"><X size={16} /></button>
                  </div>
                ) : (
                  <button onClick={() => { setTempGoal(user.teamGoal?.toString() || '0'); setIsEditingGoal(true); }} className="text-blue-600 hover:underline text-[10px] font-black uppercase tracking-widest flex items-center gap-1"><Edit size={12} /> Definir Meta</button>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-end">
                  <h3 className="text-3xl font-black text-slate-900 tracking-tighter italic">R$ {formatCurrency(stats.teamTotalVolume)} <span className="text-xs text-slate-400 font-bold not-italic">/ R$ {formatCurrency(user.teamGoal || 0)}</span></h3>
                  <span className="text-sm font-black text-[#002b5c]">{stats.goalProgress.toFixed(0)}%</span>
                </div>
                <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#002b5c] transition-all duration-1000 ease-out shadow-[0_0_15px_rgba(0,43,92,0.3)]"
                    style={{ width: `${stats.goalProgress}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-[2.5rem] border border-slate-200 overflow-hidden shadow-sm">
            <div className="p-8 border-b border-slate-50 bg-slate-50/30 flex justify-between items-center">
              <div>
                <h3 className="text-xl font-black text-slate-900 italic tracking-tight">Membros da Minha Rede</h3>
                <p className="text-xs text-slate-400 font-medium">Acompanhe a performance individual dos seus afiliados (Vendas Aprovadas).</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShowAddAffiliateModal(true)}
                  className="bg-[#002b5c] text-white px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 shadow-lg hover:brightness-110 active:scale-95 transition-all"
                >
                  <UserPlus size={16} /> Adicionar Novo Afiliado
                </button>
                <div className="bg-amber-50 text-amber-700 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 border border-amber-100">
                  <Trophy size={14} className="text-amber-500" /> Nível {stats.currentTier?.name}
                </div>
              </div>
            </div>
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-400 text-[9px] uppercase font-black tracking-widest border-b border-slate-100">
                <tr>
                  <th className="px-8 py-5">Afiliado</th>
                  <th className="px-8 py-5">Código</th>
                  <th className="px-8 py-5">Ingresso</th>
                  <th className="px-8 py-5 text-right">Volume Aprovado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {team.length === 0 ? (
                  <tr><td colSpan={4} className="py-20 text-center text-slate-300 font-black uppercase text-xs tracking-widest">Nenhum afiliado vinculado à sua rede.</td></tr>
                ) : (
                  team.map(member => (
                    <tr key={member.id} className="hover:bg-slate-50 transition-colors group">
                      <td className="px-8 py-5">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-blue-50 text-[#002b5c] rounded-xl flex items-center justify-center font-black text-xs uppercase shadow-sm group-hover:scale-110 transition-transform">{member.name.charAt(0)}</div>
                          <div>
                            <p className="font-black text-slate-900 text-sm group-hover:text-[#002b5c] transition-colors">{member.name}</p>
                            <p className="text-[10px] font-bold text-slate-400 truncate max-w-[150px]">{member.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-8 py-5">
                        <div className="bg-slate-100 px-3 py-1 rounded-lg w-fit text-[10px] font-mono font-black text-slate-600 uppercase tracking-widest">#{member.affiliateCode}</div>
                      </td>
                      <td className="px-8 py-5 text-xs font-bold text-slate-500">{new Date(member.joinedAt).toLocaleDateString('pt-BR')}</td>
                      <td className="px-8 py-5 text-right flex items-center justify-end gap-4">
                        <p className="text-base font-black text-slate-900 tracking-tighter italic">R$ {formatCurrency(getMemberVolume(member.id))}</p>
                        {onDeleteUser && (user.role === UserRole.MANAGER || user.role === UserRole.ADMIN) && (
                          <button
                            onClick={() => onDeleteUser(member.id)}
                            className="p-2 bg-red-50 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-all shadow-sm"
                            title="Excluir Usuário"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Meus Saques */}
      {activeSubTab === 'withdrawals' && (
        <div className="space-y-6 animate-in slide-in-from-bottom-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm text-center group hover:border-emerald-100 transition-all">
              <p className="text-[10px] font-black text-slate-400 uppercase mb-2 tracking-widest">Total Recebido (Pago)</p>
              <h4 className="text-3xl font-black text-emerald-600 italic tracking-tighter">R$ {formatCurrency(stats.totalWithdrawn)}</h4>
              <div className="mt-4 opacity-0 group-hover:opacity-100 transition-opacity"><CheckCircle size={20} className="mx-auto text-emerald-100" /></div>
            </div>
            <div className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-sm text-center group hover:border-orange-100 transition-all">
              <p className="text-[10px] font-black text-slate-400 uppercase mb-2 tracking-widest">Em Processamento</p>
              <h4 className="text-3xl font-black text-orange-500 italic tracking-tighter">R$ {formatCurrency(stats.totalWithdrawalPending)}</h4>
              <div className="mt-4 opacity-0 group-hover:opacity-100 transition-opacity"><Clock size={20} className="mx-auto text-orange-100" /></div>
            </div>
            <div className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-sm text-center group hover:border-blue-100 transition-all">
              <p className="text-[10px] font-black text-slate-400 uppercase mb-2 tracking-widest">Saldo para Retirada</p>
              <h4 className="text-3xl font-black text-[#002b5c] italic tracking-tighter">R$ {formatCurrency(stats.availableBalance)}</h4>
              <div className="mt-4 opacity-0 group-hover:opacity-100 transition-opacity"><Wallet size={20} className="mx-auto text-blue-100" /></div>
            </div>
          </div>

          <div className="bg-white rounded-[2.5rem] border border-slate-200 overflow-hidden shadow-sm">
            <div className="p-8 border-b border-slate-50 flex items-center justify-between">
              <h3 className="text-xl font-black text-slate-900 italic flex items-center gap-2"><History size={20} /> Histórico de Solicitações</h3>
              <button
                onClick={() => setShowWithdrawalModal(true)}
                disabled={stats.availableBalance < MINIMUM_WITHDRAWAL}
                className="bg-[#002b5c] disabled:opacity-50 text-white px-8 py-2.5 rounded-xl text-[10px] font-black uppercase shadow-lg shadow-blue-900/10 active:scale-95 transition-all"
              >
                Solicitar Saque
              </button>
            </div>
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-400 text-[9px] uppercase font-black tracking-widest border-b border-slate-100">
                <tr>
                  <th className="px-8 py-5">Código</th>
                  <th className="px-8 py-5">Data Solicitação</th>
                  <th className="px-8 py-5">Valor Bruto</th>
                  <th className="px-8 py-5">Destino PIX</th>
                  <th className="px-8 py-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {withdrawalRequests.filter(w => w.userId === user.id).length === 0 ? (
                  <tr><td colSpan={5} className="py-20 text-center text-slate-400 font-bold italic uppercase opacity-50">Nenhuma solicitação de saque realizada.</td></tr>
                ) : (
                  withdrawalRequests
                    .filter(w => w.userId === user.id)
                    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                    .map(w => (
                      <tr key={w.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-8 py-5 font-mono text-[10px] font-black text-slate-400 uppercase">#{w.id.slice(-8)}</td>
                        <td className="px-8 py-5">
                          <p className="text-xs font-black text-slate-800">{new Date(w.createdAt).toLocaleDateString('pt-BR')}</p>
                          <p className="text-[9px] font-bold text-slate-400">{new Date(w.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
                        </td>
                        <td className="px-8 py-5 font-black text-[#002b5c] italic">R$ {formatCurrency(w.amount)}</td>
                        <td className="px-8 py-5 text-xs font-bold text-slate-700 truncate max-w-[180px]">{w.pixKey}</td>
                        <td className="px-8 py-5 text-right">
                          <span className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest ${w.status === 'APPROVED' ? 'bg-green-50 text-green-700' :
                            w.status === 'PENDING' ? 'bg-orange-50 text-orange-700' :
                              'bg-red-50 text-red-700'
                            }`}>
                            {w.status === 'APPROVED' ? 'EFETUADO' : w.status === 'PENDING' ? 'PROCESSANDO' : 'NEGADO'}
                          </span>
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Perfil */}
      {activeSubTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-in slide-in-from-bottom-4 duration-500">
          <div className="bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-sm text-center h-fit">
            <div className="w-24 h-24 bg-blue-50 text-[#002b5c] rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-inner"><UserIcon size={48} /></div>
            <h3 className="text-2xl font-black text-slate-900 tracking-tight italic uppercase">{user.name}</h3>
            <p className="text-[10px] font-black uppercase tracking-widest text-[#002b5c] bg-blue-50 px-3 py-1 rounded-full w-fit mx-auto mt-4">{user.role}</p>

            <div className="mt-10 pt-10 border-t border-slate-100 text-left space-y-6">
              <div className="flex items-center gap-4">
                <Mail size={18} className="text-slate-300" />
                <div>
                  <p className="text-[9px] font-black text-slate-400 uppercase">E-mail de Acesso</p>
                  <p className="text-sm font-bold text-slate-700">{user.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <Calendar size={18} className="text-slate-300" />
                <div>
                  <p className="text-[9px] font-black text-slate-400 uppercase">Membro desde</p>
                  <p className="text-sm font-bold text-slate-700">{new Date(user.joinedAt).toLocaleDateString('pt-BR')}</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <Fingerprint size={18} className="text-slate-300" />
                <div>
                  <p className="text-[9px] font-black text-slate-400 uppercase">Seu Código de Afiliado</p>
                  <p className="text-sm font-black text-[#002b5c] tracking-widest">{user.affiliateCode}</p>
                </div>
              </div>
            </div>
            <button onClick={() => setIsEditing(!isEditing)} className="w-full mt-10 bg-[#002b5c] text-white py-4 rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] shadow-xl hover:brightness-110 transition-all flex items-center justify-center gap-2">
              {isEditing ? <X size={16} /> : <Edit size={16} />} {isEditing ? 'Cancelar Edição' : 'Editar Dados'}
            </button>
          </div>

          <div className="lg:col-span-2 space-y-8">
            <div className="bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-10">
              <div className="flex items-center gap-3 border-b border-slate-50 pb-6 text-[#002b5c]"><MapPin size={22} /><h4 className="text-sm font-black uppercase tracking-widest">Localização e Endereço</h4></div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">CEP</label>
                  <p className="text-lg font-black text-slate-900 italic tracking-tight">{user.address?.zipCode}</p>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Cidade</label>
                  <p className="text-lg font-black text-slate-900 italic tracking-tight">{user.address?.city} - {user.address?.state}</p>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Rua / Logradouro</label>
                  {isEditing ? (
                    <input value={editForm.address?.street} onChange={e => setEditForm({ ...editForm, address: { ...editForm.address!, street: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 p-3 rounded-xl font-bold" />
                  ) : (
                    <p className="text-lg font-black text-slate-900 italic tracking-tight">{user.address?.street || '---'}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Número</label>
                  {isEditing ? (
                    <input value={editForm.address?.number} onChange={e => setEditForm({ ...editForm, address: { ...editForm.address!, number: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 p-3 rounded-xl font-bold" />
                  ) : (
                    <p className="text-lg font-black text-slate-900 italic tracking-tight">{user.address?.number || '---'}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-[#050b1d] p-10 rounded-[2.5rem] text-white shadow-2xl space-y-10 border border-white/5 relative overflow-hidden">
              <Landmark className="absolute -right-10 -bottom-10 opacity-5" size={240} />
              <div className="flex items-center gap-3 border-b border-white/10 pb-6 text-blue-400"><Banknote size={22} /><h4 className="text-sm font-black uppercase tracking-widest">Dados p/ Liquidação de Comissões</h4></div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Chave PIX Ativa</label>
                  {isEditing ? (
                    <input value={editForm.bankAccount?.pixKey} onChange={e => setEditForm({ ...editForm, bankAccount: { ...editForm.bankAccount!, pixKey: e.target.value } })} className="w-full bg-white/5 border border-white/10 p-3 rounded-xl font-bold text-white" />
                  ) : (
                    <p className="text-lg font-black text-blue-400 italic tracking-tight">{user.bankAccount?.pixKey || 'CHAVE NÃO CONFIGURADA'}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Instituição Bancária</label>
                  {isEditing ? (
                    <input value={editForm.bankAccount?.bankName} onChange={e => setEditForm({ ...editForm, bankAccount: { ...editForm.bankAccount!, bankName: e.target.value } })} className="w-full bg-white/5 border border-white/10 p-3 rounded-xl font-bold text-white" />
                  ) : (
                    <p className="text-lg font-black text-slate-100 italic tracking-tight">{user.bankAccount?.bankName || '---'}</p>
                  )}
                </div>
              </div>
              {isEditing && (
                <div className="pt-6">
                  <button onClick={handleSaveProfile} className="bg-emerald-500 text-white px-10 py-4 rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] shadow-xl hover:brightness-110 transition-all flex items-center justify-center gap-2"><Save size={16} /> Salvar Alterações</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div >
  );
};

export default DashboardView;
