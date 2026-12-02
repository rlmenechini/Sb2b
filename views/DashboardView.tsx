
import React, { useMemo, useState, useEffect } from 'react';
import { supabase } from '../src/lib/supabase';
import { BankSelect } from '../components/BankSelect';
import { User, Order, UserRole, OrderStatus, Commission, CommissionTier, AffiliateRequest, WithdrawalRequest, LogisticsConfig, PaymentConfig, UserCard, PaymentMethod, Category, Product, PlatformFeeProgress } from '../types';
// Added ArrowRight to imports to fix "Cannot find name" error on line 349
import {
  TrendingUp, DollarSign, ExternalLink, ArrowUpRight, BarChart3,
  CreditCard, ShoppingBag, Clock, Ban, CheckCircle, Package,
  Trophy, User as UserIcon, MapPin, Landmark, Fingerprint,
  Calendar, Mail, Users, ChevronRight, Hash, ReceiptText,
  Search, Filter, ArrowDownRight, Tag, BarChart as BarChartIcon, Info, Save, X, Edit,
  TrendingDown, Check, UserPlus, Phone, Briefcase, Link2, Copy, AlertCircle, Banknote, Wallet,
  History, Plus, Star, Target, Flag, Sparkles, Upload, ArrowRight, Trash2, Truck, Box, Zap, QrCode, Receipt, Globe, ChevronDown, Lock, ShieldCheck, Crown, Award, Building2, RotateCcw
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, LabelList
} from 'recharts';
import { syncTrackingInfo } from '../src/services/superfrete';
import { getSavedCards, saveCard } from '../src/services/payment';
import { PixTimer } from '../src/components/PixTimer';
import { Alert } from '../components/Alert';
import { sendInactivityAlertEmail } from '../src/services/email';
import { isSingleUnitProduct } from '../src/utils/singleUnitRule';
import { isVariationSoldOut } from '../src/utils/stock';

// Statuses that represent a valid, counted sale
const VALID_SALE_STATUSES = [
  OrderStatus.APPROVED,
  OrderStatus.LABEL_GENERATED,
  OrderStatus.PRINT_LABEL,
  OrderStatus.IN_TRANSIT,
  OrderStatus.DELIVERED,
  'SHIPPED' as any,
];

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
  onDeleteUser?: (userId: string, skipConfirm?: boolean) => void | Promise<void>;
  products?: Product[]; // productsWithDiscounts
  categories?: Category[];
  onUpdateOrder: (id: string, updates: Partial<Order>) => void;
  logisticsConfig?: LogisticsConfig;
  paymentConfig?: PaymentConfig;
  onSubmitTestimonial?: (t: any) => Promise<void>;
  onGoToStore?: () => void;
  onAddToCart?: (product: Product, quantity: number, options?: any) => void;
}

const DashboardView: React.FC<DashboardViewProps> = ({
  user, orders, commissions, allUsers, onUpdateProfile, onRequestAffiliate,
  onWithdrawalRequest, withdrawalRequests = [], team = [], tiers = [], rules, onDeleteUser,
  products = [], categories = [], onUpdateOrder, logisticsConfig, paymentConfig, onSubmitTestimonial, onGoToStore, onAddToCart
}) => {
  // Segurança: bloquear acesso ao dashboard completo para contas desativadas
  if (user.deletedAt) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-red-200 shadow-lg p-8 max-w-md w-full text-center space-y-4">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto">
            <AlertCircle className="text-red-600" size={32} />
          </div>
          <h2 className="text-xl font-black text-slate-800">Conta desativada</h2>
          <p className="text-sm text-slate-500 font-medium leading-relaxed">
            Seu link de divulgação não está mais ativo para geração de comissões e descontos. Para mais informações ou regularização, entre em contato com o seu gestor.
          </p>
        </div>
      </div>
    );
  }

  const isLeader = user.role === UserRole.MANAGER;

  // Helper para verificar se um afiliado está na rede (downline) de um membro específico
  const isDownlineOf = (affiliateId: string | undefined, memberId: string): boolean => {
    if (!affiliateId) return false;
    if (affiliateId === memberId) return true;
    const affiliate = allUsers.find(u => u.id === affiliateId);
    if (!affiliate || !affiliate.managerId) return false;
    return isDownlineOf(affiliate.managerId, memberId);
  };

  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'sales' | 'direct-sales' | 'purchases' | 'profile' | 'team' | 'withdrawals' | 'invites' | 'product-links' | 'marketing-kits'>('overview');
  const [invitationLinks, setInvitationLinks] = useState<any[]>([]);
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLinkCategory, setSelectedLinkCategory] = useState('Todos');
  const [salesStatusFilter, setSalesStatusFilter] = useState<'ALL' | 'PENDING' | 'RELEASED' | 'AVAILABLE'>('ALL');
  const [salesMonthFilter, setSalesMonthFilter] = useState<number>(new Date().getMonth());
  const [salesYearFilter, setSalesYearFilter] = useState<number>(new Date().getFullYear());

  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<User>(user);

  const [showWithdrawalModal, setShowWithdrawalModal] = useState(false);
  const [isProcessingWithdrawal, setIsProcessingWithdrawal] = useState(false);

  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [tempGoal, setTempGoal] = useState(user.teamGoal?.toString() || '0');
  const [withdrawalAmount, setWithdrawalAmount] = useState<number>(0);
  const [withdrawalAmountStr, setWithdrawalAmountStr] = useState<string>('');
  const [withdrawalDeclarations, setWithdrawalDeclarations] = useState({
    commissions: false,
    taxes: false,
    noEmployment: false
  });
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);
  const [isUploadingInvoice, setIsUploadingInvoice] = useState(false);

  const [showDeactivateModal, setShowDeactivateModal] = useState(false);
  const [isProcessingDeactivation, setIsProcessingDeactivation] = useState(false);
  const [deactivatePixKey, setDeactivatePixKey] = useState(user.bankAccount?.pixKey || '');
  const [deactivateError, setDeactivateError] = useState<string | null>(null);

  const [filterMonth, setFilterMonth] = useState(new Date().getMonth());
  const [filterYear, setFilterYear] = useState(new Date().getFullYear());
  const [teamRoleFilter, setTeamRoleFilter] = useState<string>('ALL');
  const [teamManagerFilter, setTeamManagerFilter] = useState<string>('ALL');
  const [platformFeeProgress, setPlatformFeeProgress] = useState<PlatformFeeProgress | null>(null);

  useEffect(() => {
    if (user.role !== UserRole.AFFILIATE && user.role !== UserRole.MANAGER) {
      setPlatformFeeProgress(null);
      return;
    }
    let cancelled = false;
    const monthKey = `${filterYear}-${String(filterMonth + 1).padStart(2, '0')}`;
    supabase
      .rpc('get_my_platform_fee_progress', { p_month: monthKey })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          console.warn('[DashboardView] Falha ao carregar progresso de custeio:', error.message);
          return;
        }
        if (data && typeof data === 'object') {
          setPlatformFeeProgress({
            enabled: Boolean((data as any).enabled),
            billingModel: (data as any).billingModel,
            referenceMonth: (data as any).referenceMonth,
            monthlyCap: Number((data as any).monthlyCap || 0),
            retainedThisMonth: Number((data as any).retainedThisMonth || 0),
            remainingThisMonth: Number((data as any).remainingThisMonth || 0),
            isCompleted: Boolean((data as any).isCompleted),
            entries: Array.isArray((data as any).entries) ? (data as any).entries : [],
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user.id, user.role, filterMonth, filterYear, commissions.length]);

  // Retorna o percentual que o usuário logado ganha sobre a venda de um membro,
  // calculado pela GERAÇÃO (distância na cadeia), não pelo cargo.
  // Geração 1 (direto) → 5% | 2 → 2,5% | 3 → 2% | 4 → 1% | 5+ → 0%
  const getUserEarnedPercentage = (memberId: string): number => {
    const getGeneration = (nodeId: string | undefined, depth: number): number => {
      if (!nodeId || depth > 10) return -1;
      if (nodeId === user.id) return depth;
      const node = allUsers.find(u => u.id === nodeId);
      if (!node || !node.managerId) return -1;
      return getGeneration(node.managerId, depth + 1);
    };

    const memberNode = allUsers.find(u => u.id === memberId);
    if (!memberNode) return 0;

    const generation = getGeneration(memberNode.managerId, 1);

    switch (generation) {
      case 1: return Number(((rules?.MANAGER_BASE_PERCENTAGE ?? 0.05) * 100).toFixed(2));
      case 2: return Number(((rules?.SUPERVISOR_PERCENTAGE ?? 0.025) * 100).toFixed(2));
      case 3: return Number(((rules?.AMBASSADOR_PERCENTAGE ?? 0.02) * 100).toFixed(2));
      case 4: return Number(((rules?.EXECUTIVE_DIRECTOR_PERCENTAGE ?? 0.01) * 100).toFixed(2));
      default: return 0;
    }
  };


  const months = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

  // Estados para Adicionar Afiliado com persistência em sessionStorage
  const [showAddAffiliateModal, setShowAddAffiliateModal] = useState(() => {
    return sessionStorage.getItem('sb2b_show_add_affiliate') === 'true';
  });
  const [affiliateFormTab, setAffiliateFormTab] = useState<'ident' | 'address' | 'bank'>(() => {
    return (sessionStorage.getItem('sb2b_affiliate_form_tab') as any) || 'ident';
  });
  const [affiliateForm, setAffiliateForm] = useState<Partial<User>>(() => {
    const saved = sessionStorage.getItem('sb2b_affiliate_form_data');
    return saved ? JSON.parse(saved) : {
      name: '', email: '', cpf: '', phone: '', birthDate: '', gender: '',
      address: { street: '', number: '', zipCode: '', neighborhood: '', city: '', state: '' },
      bankAccount: { bankName: '', agency: '', account: '', pixKey: '' }
    };
  });

  // Efeito para persistir estados do formulário de afiliado
  useEffect(() => {
    sessionStorage.setItem('sb2b_show_add_affiliate', showAddAffiliateModal.toString());
    sessionStorage.setItem('sb2b_affiliate_form_tab', affiliateFormTab);
    sessionStorage.setItem('sb2b_affiliate_form_data', JSON.stringify(affiliateForm));
  }, [showAddAffiliateModal, affiliateFormTab, affiliateForm]);

  // --- Estados de Compras Pessoais ---
  const [isSyncing, setIsSyncing] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState<string | null>(null);
  const [showPaymentSelector, setShowPaymentSelector] = useState<string | null>(null);
  const [tempPaymentMethod, setTempPaymentMethod] = useState<PaymentMethod | null>(null);

  const [savedCards, setSavedCards] = useState<UserCard[]>([]);
  const [selectedCardId, setSelectedCardId] = useState<string>('new');
  const [cardData, setCardData] = useState({ number: '', name: user.name || '', expiry: '', cvv: '' });
  const [shouldSaveCard, setShouldSaveCard] = useState(false);
  const [pixData, setPixData] = useState<{ payload: string; qrCodeUrl: string; createdAt?: string } | null>(null);
  const [installments, setInstallments] = useState(1);
  const [installmentOptions, setInstallmentOptions] = useState<any[]>([]);
  const [isFetchingInstallments, setIsFetchingInstallments] = useState(false);

  // Estados para Avaliação de Depoimento
  const [reviewOrder, setReviewOrder] = useState<Order | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [rating, setRating] = useState(5);
  const [reviewContent, setReviewContent] = useState('');

  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  // Estados de Paginação (10 registros por página)
  const [directSalesPage, setDirectSalesPage] = useState(1);
  const [salesPage, setSalesPage] = useState(1);
  const [withdrawalsPage, setWithdrawalsPage] = useState(1);
  const [networkPage, setNetworkPage] = useState(1);

  // Estados de Ordenação das Tabelas
  type SortColumn = 'customer' | 'purchaseDate' | 'orderTotal' | 'commissionAmount' | 'releaseDate' | 'status';
  type SortColumnNetwork = 'affiliate' | 'code' | 'role' | 'createdAt' | 'volume' | 'commission';
  type SortDirection = 'asc' | 'desc';
  const [salesSort, setSalesSort] = useState<{ column: SortColumn, direction: SortDirection }>({ column: 'releaseDate', direction: 'desc' });
  const [directSalesSort, setDirectSalesSort] = useState<{ column: SortColumn, direction: SortDirection }>({ column: 'releaseDate', direction: 'desc' });
  const [networkSort, setNetworkSort] = useState<{ column: SortColumnNetwork, direction: SortDirection }>({ column: 'createdAt', direction: 'desc' });

  useEffect(() => {
    setDirectSalesPage(1);
    setSalesPage(1);
    setNetworkPage(1);
  }, [searchTerm, salesStatusFilter, salesMonthFilter, salesYearFilter, teamRoleFilter, teamManagerFilter]);

  React.useEffect(() => {
    const hasRecentOrders = orders.some(o => (Date.now() - new Date(o.createdAt).getTime()) < 20000);
    if (!hasRecentOrders) return;

    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [orders]);

  useEffect(() => {
    const fetchInstallments = async () => {
      const order = orders.find(o => o.id === showPaymentSelector);
      if (!order || tempPaymentMethod !== PaymentMethod.MERCADO_PAGO) {
        setInstallmentOptions([]);
        return;
      }

      const bin = cardData.number.replace(/\s/g, '').slice(0, 6);
      if (bin.length < 6) {
        setInstallmentOptions([]);
        return;
      }

      if (!(window as any).MercadoPago || !paymentConfig?.mercadopagoPublicKey) return;

      setIsFetchingInstallments(true);
      try {
        const mp = new (window as any).MercadoPago(paymentConfig.mercadopagoPublicKey);
        const results = await mp.getInstallments({
          amount: order.total.toString(),
          bin: bin,
          paymentTypeId: 'credit_card'
        });

        if (results && results.length > 0 && results[0].payer_costs) {
          setInstallmentOptions(results[0].payer_costs);
        } else {
          setInstallmentOptions([]);
        }
      } catch (err) {
        console.error('[MP SDK Dashboard] Error fetching installments:', err);
        setInstallmentOptions([]);
      } finally {
        setIsFetchingInstallments(false);
      }
    };

    fetchInstallments();
  }, [cardData.number, showPaymentSelector, tempPaymentMethod, paymentConfig?.mercadopagoPublicKey, orders]);
  const processingRef = React.useRef(false);

  useEffect(() => {
    let intervalId: any;

    if (isLeader && activeSubTab === 'invites') {
      fetchInvitationLinks();

      // Poll every 10 seconds to keep the status updated automatically
      intervalId = setInterval(fetchInvitationLinks, 10000);

      // Also refresh on window focus for instant feedback when returning to this tab
      const handleFocus = () => {
        fetchInvitationLinks();
      };
      window.addEventListener('focus', handleFocus);

      return () => {
        clearInterval(intervalId);
        window.removeEventListener('focus', handleFocus);
      };
    }
  }, [user.role, activeSubTab]);

  const fetchInvitationLinks = async () => {
    try {
      const { data, error } = await supabase
        .from('invitation_links')
        .select('*')
        .eq('manager_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setInvitationLinks(data || []);
    } catch (err) {
      console.error('Error fetching invitation links:', err);
    }
  };

  const handleGenerateLink = async () => {
    setIsGeneratingLink(true);
    try {
      const array = new Uint32Array(4);
      crypto.getRandomValues(array);
      const token = Array.from(array, dec => dec.toString(36)).join('');

      const { data, error } = await supabase
        .from('invitation_links')
        .insert({
          manager_id: user.id,
          code: token,
          used: false
        })
        .select()
        .single();

      if (error) throw error;
      setInvitationLinks([data, ...invitationLinks]);
    } catch (err) {
      console.error('Error generating link:', err);
      alert('Erro ao gerar novo link de convite. Tente novamente.');
    } finally {
      setIsGeneratingLink(false);
    }
  };

  useEffect(() => {
    getSavedCards(user.id).then(setSavedCards);
  }, [user.id]);

  React.useEffect(() => {
    let interval: NodeJS.Timeout;

    if (pixData && showPaymentSelector) {
      interval = setInterval(async () => {
        try {
          const { supabase } = await import('../src/lib/supabase');
          const { data, error } = await supabase
            .from('orders')
            .select('status, payment_status')
            .eq('id', showPaymentSelector)
            .single();

          if (!error && data && data.status === 'APPROVED') {
            setSuccessMessage("Pagamento confirmado! O status do seu pedido foi atualizado.");
            onUpdateOrder(showPaymentSelector, {
              status: data.status,
              paymentStatus: data.payment_status
            });
            setShowPaymentSelector(null);
            setPixData(null);
            setIsPaying(null);
          }
        } catch (err) {
          console.error('[Polling] Error checking order status:', err);
        }
      }, 5000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [pixData, showPaymentSelector, onUpdateOrder]);

  const releaseLock = () => {
    (window as any).__sb2b_checkout_lock = false;
    processingRef.current = false;
    setIsPaying(null);
  };

  const MINIMUM_WITHDRAWAL = typeof rules?.MIN_WITHDRAWAL_AMOUNT === 'number'
    ? rules.MIN_WITHDRAWAL_AMOUNT
    : (typeof rules?.min_withdrawal === 'number' ? rules.min_withdrawal : 100.00);

  // --- MÁSCARAS ---
  const maskCPF = (v: string) => {
    v = v.replace(/\D/g, "");
    if (v.length <= 11) {
      v = v.replace(/(\d{3})(\d)/, "$1.$2");
      v = v.replace(/(\d{3})(\d)/, "$1.$2");
      v = v.replace(/(\d{3})(\d{1,2})$/, "$1-$2");
      return v.slice(0, 14);
    } else {
      v = v.replace(/^(\d{2})(\d)/, "$1.$2");
      v = v.replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3");
      v = v.replace(/\.(\d{3})(\d)/, ".$1/$2");
      v = v.replace(/(\d{4})(\d)/, "$1-$2");
      return v.slice(0, 18);
    }
  };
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

  const handleSaveProfile = async () => {
    try {
      setSuccessMessage(null);
      setErrorMessage(null);
      await onUpdateProfile(user.id, editForm);
      setIsEditing(false);
      setSuccessMessage('Perfil atualizado com sucesso!');
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err) {
      setErrorMessage('Erro ao salvar perfil.');
    }
  };

  const handleSaveGoal = async () => {
    try {
      const goalValue = parseFloat(tempGoal);
      await onUpdateProfile(user.id, { teamGoal: isNaN(goalValue) ? 0 : goalValue });
      setIsEditingGoal(false);
      setSuccessMessage('Meta da equipe atualizada!');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err) {
      setErrorMessage('Erro ao atualizar meta.');
    }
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
    setSuccessMessage('Solicitação de nova afiliação enviada!');
    setTimeout(() => setSuccessMessage(null), 5000);
  };

  // Efeito para "Self-healing": se um gestor/afiliado não tem código, dispara uma atualização vazia
  // A função handleUpdateUser no App.tsx cuidará de gerar o código se ele estiver faltando.
  useEffect(() => {
    if ((isLeader || user.role === UserRole.AFFILIATE) && !user.affiliateCode) {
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

    const myWithdrawals = withdrawalRequests.filter(w => w.userId === user.id);
    const totalWithdrawn = myWithdrawals.filter(w => w.status === 'APPROVED').reduce((acc, w) => acc + w.amount, 0);
    const totalWithdrawalPending = myWithdrawals.filter(w => w.status === 'PENDING').reduce((acc, w) => acc + w.amount, 0);

    const availableCommissions = pendingCommissions.filter(c => new Date(c.releaseDate) <= today);
    const rawAvailableBalance = availableCommissions.reduce((acc, c) => acc + c.amount, 0);

    // Saques PENDENTES reduzem o saldo disponível
    // Saques APROVADOS com banco 'Débito Interno' são compras na loja com saldo — também devem reduzir
    // (caso o update de comissões para RELEASED tenha falhado por RLS)
    const totalAutoDebited = myWithdrawals
      .filter(w => w.status === 'APPROVED' && w.bankName?.includes('Débito Interno'))
      .reduce((acc, w) => acc + w.amount, 0);
    const availableBalance = Math.max(0, rawAvailableBalance - totalWithdrawalPending - totalAutoDebited);

    const actualPending = pendingCommissions.filter(c => new Date(c.releaseDate) > today).reduce((acc, c) => acc + c.amount, 0);

    // Volume direto (vendas próprias do gestor/afiliado) - PERÍODO FILTRADO
    // Inclui pedidos onde o usuário é o afiliado responsável (mesmo pedidos 100% kit sem comissão monetária contam para meta)
    const currentMonth = filterMonth;
    const currentYear = filterYear;

    const directOrders = orders.filter(o => {
      const orderDate = new Date(o.createdAt);
      const isMyDirectOrder = o.affiliateId === user.id;
      return isMyDirectOrder &&
        VALID_SALE_STATUSES.includes(o.status as any) &&
        orderDate.getMonth() === currentMonth &&
        orderDate.getFullYear() === currentYear;
    });

    const totalSalesVolume = directOrders.reduce((acc, o) => acc + (o.total - (o.shippingCost || 0)), 0);
    const directOrderIds = new Set(directOrders.map(o => o.id));

    // Volume da equipe (vendas dos afiliados vinculados) - APENAS APROVADOS E MÊS ATUAL
    const teamTotalVolume = orders
      .filter(o => {
        const orderDate = new Date(o.createdAt);
        return isDownlineOf(o.affiliateId, user.id) && o.affiliateId !== user.id &&
          VALID_SALE_STATUSES.includes(o.status as any) &&
          orderDate.getMonth() === currentMonth &&
          orderDate.getFullYear() === currentYear;
      })
      .reduce((acc, o) => acc + (o.total - (o.shippingCost || 0)), 0);

    // Lógica de Tier e Progressão
    const sortedTiers = [...tiers].sort((a, b) => a.minSales - b.minSales);
    const currentTierIndex = sortedTiers.reduce((acc, t, idx) => (teamTotalVolume >= t.minSales ? idx : acc), 0);
    const currentTier = sortedTiers[currentTierIndex] || sortedTiers[0];
    const nextTier = sortedTiers[currentTierIndex + 1] || null;

    const tierProgress = nextTier
      ? Math.min(100, (teamTotalVolume / nextTier.minSales) * 100)
      : 100;

    let effectiveTeamGoal = user.teamGoal;
    if (!effectiveTeamGoal || effectiveTeamGoal === 0) {
      if (user.role === UserRole.MANAGER) effectiveTeamGoal = rules?.GOAL_MANAGER_TEAM || 0;
      else if (user.role === UserRole.SUPERVISOR) effectiveTeamGoal = rules?.GOAL_SUPERVISOR_TEAM || 0;
      else if (user.role === UserRole.AMBASSADOR) effectiveTeamGoal = rules?.GOAL_AMBASSADOR_TEAM || 0;
      else if (user.role === UserRole.EXECUTIVE) effectiveTeamGoal = rules?.GOAL_EXECUTIVE_TEAM || 0;
    }

    const goalProgress = effectiveTeamGoal && effectiveTeamGoal > 0
      ? Math.min(100, (teamTotalVolume / effectiveTeamGoal) * 100)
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
      .filter(o => VALID_SALE_STATUSES.includes(o.status as any) && isDownlineOf(o.affiliateId, user.id))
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

    // Rank de Gestores (Top 10)
    const salesByManager: Record<string, number> = {};
    orders
      .filter(o => {
        const orderDate = new Date(o.createdAt);
        return VALID_SALE_STATUSES.includes(o.status as any) &&
          o.affiliateId &&
          isDownlineOf(o.affiliateId, user.id) &&
          orderDate.getMonth() === currentMonth &&
          orderDate.getFullYear() === currentYear;
      })
      .forEach(o => {
        let targetManagerId = o.affiliateId!;
        const seller = allUsers.find(u => u.id === o.affiliateId);
        if (seller && seller.role !== UserRole.MANAGER) {
          targetManagerId = seller.managerId || o.affiliateId!;
        }

        salesByManager[targetManagerId] = (salesByManager[targetManagerId] || 0) + (o.total - (o.shippingCost || 0));
      });

    const affiliateSalesRank = Object.entries(salesByManager)
      .filter(([id]) => id !== user.id)
      .map(([id, total]) => ({
        name: allUsers.find(u => u.id === id)?.name.split(' ')[0] || 'Gestor',
        value: total
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);

    // Total de saques no mês atual (Aprovados + Pendentes) para controle de limite CPF
    const withdrawalTotalThisMonth = myWithdrawals
      .filter(w => {
        const d = new Date(w.createdAt);
        return d.getMonth() === new Date().getMonth() &&
          d.getFullYear() === new Date().getFullYear() &&
          (w.status === 'APPROVED' || w.status === 'PENDING');
      })
      .reduce((acc, w) => acc + w.amount, 0);

    return {
      totalEarned, pending: actualPending, availableBalance, totalSalesVolume,
      totalEarnedRaw: totalEarned, // aliased
      salesCount: directOrderIds.size, currentTier, nextTier, tierProgress, teamTotalVolume,
      totalWithdrawn, totalWithdrawalPending, teamSize: team.length,
      goalProgress,
      effectiveTeamGoal,
      monthlySalesData,
      affiliateSalesRank,
      withdrawalTotalThisMonth
    };
  }, [commissions, orders, tiers, user.id, user.teamGoal, user.role, team, withdrawalRequests, filterMonth, filterYear, rules]);



  // Sincronizar valor do saque quando o modal abre
  useEffect(() => {
    if (showWithdrawalModal && stats.availableBalance >= MINIMUM_WITHDRAWAL) {
      setWithdrawalAmount(stats.availableBalance);
      setWithdrawalAmountStr(formatCurrency(stats.availableBalance));
    }
  }, [showWithdrawalModal, stats.availableBalance, MINIMUM_WITHDRAWAL]);

  const handleWithdrawalRequestInternal = () => {
    const hasPix = Boolean(user.bankAccount?.pixKey?.trim());
    const hasBankDetails = Boolean(
      user.bankAccount?.bankName?.trim() &&
      user.bankAccount?.agency?.trim() &&
      user.bankAccount?.account?.trim()
    );
    if (!hasPix && !hasBankDetails) {
      setErrorMessage('Configure sua chave PIX ou dados bancários completos (Banco, Agência e Conta) no perfil antes de solicitar o saque.');
      setActiveSubTab('profile');
      setTimeout(() => setErrorMessage(null), 5000);
      return;
    }
    if (stats.availableBalance < MINIMUM_WITHDRAWAL) {
      setErrorMessage(`O valor mínimo para saque é de R$ ${formatCurrency(MINIMUM_WITHDRAWAL)}.`);
      setTimeout(() => setErrorMessage(null), 5000);
      return;
    }

    const isCNPJ = user.cpf?.replace(/\D/g, '').length === 14;
    const limitExceeded = withdrawalAmount > (rules?.WITHDRAWAL_LIMIT || 3000);
    const needsInvoice = isCNPJ || limitExceeded;

    if (needsInvoice && !invoiceFile) {
      setErrorMessage('A nota fiscal é obrigatória para este saque.');
      setTimeout(() => setErrorMessage(null), 5000);
      return;
    }

    setIsProcessingWithdrawal(true);

    const submitRequest = async (invoiceUrl?: string) => {
      const request: WithdrawalRequest = {
        id: `wth_${Date.now()}`,
        userId: user.id,
        amount: withdrawalAmount,
        status: 'PENDING',
        pixKey: user.bankAccount?.pixKey?.trim() || `Ag: ${user.bankAccount?.agency || ''} / Cc: ${user.bankAccount?.account || ''}`,
        bankName: user.bankAccount?.bankName,
        createdAt: new Date().toISOString(),
        declarationCommissions: withdrawalDeclarations.commissions,
        declarationTaxes: withdrawalDeclarations.taxes,
        declarationNoEmployment: withdrawalDeclarations.noEmployment,
        invoiceUrl
      };
      if (onWithdrawalRequest) onWithdrawalRequest(request);

      setTimeout(() => {
        setIsProcessingWithdrawal(false);
        setShowWithdrawalModal(false);
        setInvoiceFile(null);
        setWithdrawalDeclarations({ commissions: false, taxes: false, noEmployment: false });
        setSuccessMessage('Solicitação de saque enviada com sucesso! Aguarde o processamento.');
        setTimeout(() => setSuccessMessage(null), 5000);
      }, 1200);
    };

    if (invoiceFile) {
      setIsUploadingInvoice(true);
      (async () => {
        try {
          const { supabase } = await import('../src/lib/supabase');
          const fileExt = invoiceFile.name.split('.').pop();
          const fileName = `${user.id}_${Date.now()}.${fileExt}`;
          const filePath = `invoices/${fileName}`;

          const { error: uploadError } = await supabase.storage
            .from('withdrawals')
            .upload(filePath, invoiceFile);

          if (uploadError) throw uploadError;

          const { data: { publicUrl } } = supabase.storage
            .from('withdrawals')
            .getPublicUrl(filePath);

          await submitRequest(publicUrl);
        } catch (err: any) {
          console.error('[Withdrawal] Upload error:', err);
          setErrorMessage('Erro ao enviar nota fiscal. Tente novamente.');
          setIsProcessingWithdrawal(false);
          setIsUploadingInvoice(false);
        } finally {
          setIsUploadingInvoice(false);
        }
      })();
    } else {
      submitRequest();
    }
  };

  const referralLink = user.affiliateCode
    ? `${window.location.origin}/?ref=${user.affiliateCode}`
    : `${window.location.origin}/ (Gerando seu link...)`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(referralLink);
    setSuccessMessage('✓ Link de indicação copiado!');
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  const mySalesHistoryBase = useMemo(() => {
    return commissions
      .filter(c => c.userId === user.id)
      .map(comm => {
        const order = orders.find(o => o.id === comm.orderId);
        const customer = order ? allUsers.find(u => u.id === order.customerId) : null;
        const affiliate = order ? allUsers.find(u => u.id === order.affiliateId) : null;
        return { commission: comm, order, customer, affiliate };
      })
      .filter(item => {
        const customerName = item.customer?.name || 'Venda Direta';
        const matchesClient = !searchTerm || customerName.toLowerCase().includes(searchTerm.toLowerCase());

        const isAvailable = new Date(item.commission.releaseDate) <= new Date() && item.commission.status === 'PENDING';
        const matchesStatus = salesStatusFilter === 'ALL' ||
          (salesStatusFilter === 'RELEASED' && item.commission.status === 'RELEASED') ||
          (salesStatusFilter === 'PENDING' && item.commission.status === 'PENDING' && !isAvailable) ||
          (salesStatusFilter === 'AVAILABLE' && isAvailable);

        const commDate = item.order?.createdAt ? new Date(item.order.createdAt) : new Date(item.commission.releaseDate);
        const matchesDate = (salesMonthFilter === -1 || commDate.getMonth() === salesMonthFilter) &&
          (salesYearFilter === -1 || commDate.getFullYear() === salesYearFilter);

        return matchesClient && matchesStatus && matchesDate;
      });
  }, [commissions, orders, allUsers, searchTerm, salesStatusFilter, salesMonthFilter, salesYearFilter, user.id]);

  const sortItems = (items: any[], config: { column: SortColumn, direction: SortDirection }) => {
    return [...items].sort((a, b) => {
      let aVal: any, bVal: any;
      switch (config.column) {
        case 'customer':
          aVal = a.customer?.name || 'Venda Direta';
          bVal = b.customer?.name || 'Venda Direta';
          break;
        case 'purchaseDate':
          aVal = a.order?.createdAt ? new Date(a.order.createdAt).getTime() : 0;
          bVal = b.order?.createdAt ? new Date(b.order.createdAt).getTime() : 0;
          break;
        case 'orderTotal':
          aVal = (a.order?.total || 0) - (a.order?.shippingCost || 0);
          bVal = (b.order?.total || 0) - (b.order?.shippingCost || 0);
          break;
        case 'commissionAmount':
          aVal = a.commission.amount;
          bVal = b.commission.amount;
          break;
        case 'releaseDate':
          aVal = new Date(a.commission.releaseDate).getTime();
          bVal = new Date(b.commission.releaseDate).getTime();
          break;
        case 'status':
          const getStatusWeight = (item: any) => {
            const isAvailable = new Date(item.commission.releaseDate) <= new Date() && item.commission.status === 'PENDING';
            if (item.commission.status === 'RELEASED') return 3;
            if (isAvailable) return 2;
            return 1;
          };
          aVal = getStatusWeight(a);
          bVal = getStatusWeight(b);
          break;
        default:
          return 0;
      }

      if (aVal < bVal) return config.direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return config.direction === 'asc' ? 1 : -1;
      return 0;
    });
  };

  const mySalesHistory = useMemo(() => {
    return sortItems(mySalesHistoryBase, salesSort);
  }, [mySalesHistoryBase, salesSort]);

  const directSalesHistory = useMemo(() => {
    return sortItems(mySalesHistoryBase.filter(item => item.commission.type === 'DIRECT'), directSalesSort);
  }, [mySalesHistoryBase, directSalesSort]);

  // Volume individual de compras do próprio usuário
  const myPurchases = useMemo(() => {
    return orders.filter(o => o.customerId === user.id);
  }, [orders, user.id]);

  // Produtos: Kits de Divulgação e Lançamentos
  // REGRA: 
  // 1. Somente itens marcados como Compra Única (isOneTimePurchase) no cadastro do produto desaparecem
  //    quando o usuário já comprou ou está desabilitado pelo admin (can_buy_marketing_kit === false).
  // 2. Os demais itens da aba Kits & Lançamentos continuam sempre visíveis ao usuário.
  // 3. Se can_buy_marketing_kit for true (reabilitado pelo admin), o item de compra única volta a aparecer mesmo com compra anterior aprovada.
  const marketingKitsAndLaunches = useMemo(() => {
    return products.filter(p => {
      if (p.id === 'p_kit_adesao' || p.isAdhesionKit || (p as any).is_adhesion_kit || p.is_enabled === false) {
        return false;
      }

      // Deve ser marcado como Kit/Lançamento para o painel de performance
      const isKitOrLaunch = p.isMarketingKit || (p as any).is_marketing_kit;
      if (!isKitOrLaunch) return false;

      // Somente itens marcados como Compra Única no cadastro do produto sofrem bloqueio
      const isSingle = !!(p.isOneTimePurchase || (p as any).is_one_time_purchase);
      if (isSingle) {
        // Se o usuário foi desabilitado para o Kit Lançamento / Compra Única, oculta apenas este item
        if (user.can_buy_marketing_kit === false) {
          return false;
        }

        // Se o admin reabilitou explicitamente (can_buy_marketing_kit === true), o item aparece mesmo se já tiver compra anterior!
        // Caso contrário, checa se já comprou com aprovação
        if (user.can_buy_marketing_kit !== true) {
          const alreadyBoughtAndApproved = myPurchases.some(order => {
            const isApproved = VALID_SALE_STATUSES.includes(order.status as any);
            const hasThisProduct = (order.items || []).some(item =>
              item.productId === p.id || (item as any).id === p.id
            );
            return isApproved && hasThisProduct;
          });
          if (alreadyBoughtAndApproved) return false;
        }
      }

      // Demais itens da aba continuam sempre visíveis
      return true;
    });
  }, [products, myPurchases, user.can_buy_marketing_kit]);

  // Handlers de Pagamento e Rastreio (Reutilizados do CustomerDashboardView)
  const getPaymentMethodId = async (bin: string, mp?: any): Promise<string> => {
    if (mp) {
      try {
        const paymentMethods = await mp.getPaymentMethods({ bin });
        if (paymentMethods?.results?.[0]) {
          return paymentMethods.results[0].id;
        }
      } catch (err) {
        console.warn('[MP Dashboard] Failed SDK detection:', err);
      }
    }
    if (bin.startsWith('4')) return 'visa';
    if (bin.startsWith('5')) return 'master';
    if (bin.startsWith('37') || bin.startsWith('34')) return 'amex';
    if (bin.startsWith('6')) return 'elo';
    if (bin.startsWith('38') || bin.startsWith('36')) return 'diners';
    return 'visa'; // default fallback
  };

  const handlePayOrder = async (order: Order, newMethod?: PaymentMethod) => {
    if (isPaying || processingRef.current || (window as any).__sb2b_checkout_lock) {
      return;
    }

    const finalMethod = newMethod || order.paymentMethod;
    let isPixGenerated = false;
    processingRef.current = true;
    (window as any).__sb2b_checkout_lock = true;
    setIsPaying(order.id);

    try {
      if (finalMethod === PaymentMethod.PIX) {
        const { processDirectPayment } = await import('../src/services/mercadopago');
        const nameParts = (user.name || 'Parceiro').trim().split(' ');
        const firstName = nameParts[0];
        const lastName = nameParts.slice(1).join(' ') || ' ';

        const paymentResult = await processDirectPayment(
          null, 'pix', user.email, order.total, `Pagamento Pedido #${order.id}`,
          1,
          (user.cpf?.replace(/\D/g, '').length || 0) > 11 ? 'CNPJ' : 'CPF',
          user.cpf || '', order.id, firstName, lastName,
          undefined,
          (window as any).MP_DEVICE_SESSION_ID || '',
          order.items?.map(item => ({
            id: item.productId,
            title: products?.find(p => p.id === item.productId)?.name || 'Produto',
            quantity: item.quantity,
            unit_price: item.price,
            category_id: 'others'
          })) || [],
          user.address || undefined,
          (user.phone || '').replace(/\D/g, '')
        );

        if (paymentResult?.point_of_interaction?.transaction_data) {
          const { qr_code, qr_code_base64 } = paymentResult.point_of_interaction.transaction_data;
          setPixData({ payload: qr_code, qrCodeUrl: `data:image/png;base64,${qr_code_base64}`, createdAt: new Date().toISOString() });
          isPixGenerated = true;
        } else {
          throw new Error("Não foi possível gerar o QR Code do Pix.");
        }

        // Se gerou Pix, mantemos o seletor aberto para o QR aparecer
        if (isPixGenerated) {
          (window as any).__sb2b_checkout_lock = false;
          processingRef.current = false;
          setIsPaying(null);
          return;
        }

        releaseLock();
        return;
      }

      if (finalMethod === PaymentMethod.MERCADO_PAGO) {
        if (!cardData.number || !cardData.expiry || !cardData.cvv) throw new Error("Dados do cartão incompletos.");
        const { processDirectPayment } = await import('../src/services/mercadopago');
        if (!(window as any).MercadoPago) throw new Error("SDK do Mercado Pago não carregado.");

        const mp = new (window as any).MercadoPago(paymentConfig?.mercadopagoPublicKey);
        const sessionLock = sessionStorage.getItem(`sb2b_pay_lock_${order.id}`);
        if (sessionLock && Date.now() - Number(sessionLock) < 30000) throw new Error("Aguarde 30 segundos.");
        sessionStorage.setItem(`sb2b_pay_lock_${order.id}`, Date.now().toString());

        let cardNumber = cardData.number.replace(/\s/g, '');
        if (selectedCardId !== 'new') {
          const savedCard = savedCards.find(c => c.id === selectedCardId);
          if (savedCard) cardNumber = savedCard.cardNumber;
        }

        let [expMonth, expYear] = cardData.expiry.split('/').map(s => s.trim());
        if (expYear.length === 2) expYear = `20${expYear}`;

        const tokenData = {
          cardNumber, cardholderName: cardData.name, cardExpirationMonth: expMonth,
          cardExpirationYear: expYear, securityCode: cardData.cvv, identification: { type: 'CPF', number: user.cpf || '' }
        };

        if (!user.cpf) throw new Error("CPF necessário para cartão.");

        const cardTokenResponse = await mp.createCardToken(tokenData);
        if (!cardTokenResponse?.id) throw new Error('Erro ao gerar token do cartão.');

        const paymentMethodId = await getPaymentMethodId(cardNumber.substring(0, 6), mp);
        const nameParts = cardData.name.trim().split(' ');
        const paymentResult = await processDirectPayment(
          cardTokenResponse.id, paymentMethodId, user.email, order.total,
          `Pagamento Pedido #${order.id}`, installments,
          (user.cpf?.replace(/\D/g, '').length || 0) > 11 ? 'CNPJ' : 'CPF',
          user.cpf || '', order.id,
          nameParts[0], nameParts.slice(1).join(' ') || ' ',
          `att_${Date.now()}`,
          (window as any).MP_DEVICE_SESSION_ID || '',
          order.items?.map(item => ({
            id: item.productId,
            title: products?.find(p => p.id === item.productId)?.name || 'Produto',
            quantity: item.quantity,
            unit_price: item.price,
            category_id: 'others'
          })) || [],
          user.address || undefined,
          (user.phone || '').replace(/\D/g, '')
        );

        if (paymentResult.status === 'approved' || paymentResult.status === 'in_process' || paymentResult.status === 'pending') {
          if (shouldSaveCard && selectedCardId === 'new') {
            await saveCard({ userId: user.id, lastFour: cardNumber.slice(-4), brand: paymentMethodId, holderName: cardData.name, cardNumber: cardNumber });
          }
          if (paymentResult.status === 'approved') {
            setSuccessMessage("Pagamento aprovado!");
          } else {
            setSuccessMessage("Pagamento em processamento! Aguarde a confirmação em seus pedidos.");
          }
          setTimeout(() => setSuccessMessage(null), 5000);
          releaseLock();
        } else {
          setErrorMessage(`Pagamento recusado: ${paymentResult.status_detail || paymentResult.status}`);
          releaseLock();
        }
        return;
      }
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err.message || "Erro ao processar pagamento.");
      sessionStorage.removeItem(`sb2b_pay_lock_${order.id}`);
      releaseLock();
    } finally {
      setIsPaying(null);
      // Se gerou um PIX, não fecha o seletor para que o QR apareça imediatamente
      // Usamos isPixGenerated pois pixData (estado) pode não ter atualizado ainda
      const isPixSuccess = (tempPaymentMethod === PaymentMethod.PIX && isPixGenerated) || (tempPaymentMethod === PaymentMethod.PIX && pixData);
      if (!isPixSuccess) {
        setShowPaymentSelector(null);
      }
    }
  };

  const handleSyncTrackingInternal = async (order: Order) => {
    if (!order.labelId) return;
    try {
      setIsSyncing(order.id);
      const result = await syncTrackingInfo(order.labelId, logisticsConfig?.superFreteToken || '', logisticsConfig?.isSandbox);

      let newOrderStatus = order.status;

      // Verifica se o pacote foi entregue, postado ou cancelado baseado no histórico
      if (result.history && result.history.length > 0) {
        const hasDelivered = result.history.some(h => h.status.toLowerCase().includes('entregue') || h.status.toLowerCase() === 'delivered');
        const hasInTransit = result.history.some(h => h.status.toLowerCase().includes('postado') || h.status.toLowerCase().includes('trânsito') || h.status.toLowerCase() === 'posted' || h.status.toLowerCase().includes('transferência') || h.status.toLowerCase().includes('saiu para entrega'));
        const hasCanceled = result.history.some(h => h.status.toLowerCase().includes('cancelado') || h.status.toLowerCase().includes('cancelada') || h.status.toLowerCase() === 'canceled' || h.status.toLowerCase() === 'cancelled');

        if (hasCanceled && newOrderStatus !== OrderStatus.CANCELLED) {
          newOrderStatus = OrderStatus.CANCELLED;
        } else if (hasDelivered && newOrderStatus !== OrderStatus.DELIVERED && newOrderStatus !== OrderStatus.CANCELLED) {
          newOrderStatus = OrderStatus.DELIVERED;
        } else if (hasInTransit && newOrderStatus !== OrderStatus.IN_TRANSIT && newOrderStatus !== OrderStatus.DELIVERED && newOrderStatus !== OrderStatus.CANCELLED) {
          newOrderStatus = OrderStatus.IN_TRANSIT;
        }
      }

      // Também verifica o status direto do pacote
      if (result.status) {
        const rStatus = result.status.toLowerCase();
        if ((rStatus === 'canceled' || rStatus === 'cancelled' || rStatus.includes('cancelado') || rStatus.includes('cancelada')) && newOrderStatus !== OrderStatus.CANCELLED) {
          newOrderStatus = OrderStatus.CANCELLED;
        } else if ((rStatus === 'delivered' || rStatus.includes('entregue')) && newOrderStatus !== OrderStatus.DELIVERED && newOrderStatus !== OrderStatus.CANCELLED) {
          newOrderStatus = OrderStatus.DELIVERED;
        } else if ((rStatus === 'posted' || rStatus.includes('trânsito') || rStatus === 'in_transit') && newOrderStatus !== OrderStatus.IN_TRANSIT && newOrderStatus !== OrderStatus.DELIVERED && newOrderStatus !== OrderStatus.CANCELLED) {
          newOrderStatus = OrderStatus.IN_TRANSIT;
        }
      }

      onUpdateOrder(order.id, {
        trackingHistory: result.history,
        trackingCode: result.tracking,
        status: newOrderStatus
      });
      setSuccessMessage('Rastreio atualizado com sucesso!');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err) {
      console.error('[Tracking] Erro ao atualizar rastreio:', err);
      setErrorMessage('Não foi possível sincronizar o rastreio no momento.');
      setTimeout(() => setErrorMessage(null), 5000);
    } finally {
      setIsSyncing(null);
    }
  };

  const handleReviewSubmitInternal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewOrder || !selectedProductId || !reviewContent.trim() || !onSubmitTestimonial) return;
    setIsSubmittingReview(true);
    try {
      await onSubmitTestimonial({
        id: `t_${Date.now()}`, name: user.name, role: 'Parceiro', content: reviewContent,
        rating, avatar: '', status: 'PENDING', userId: user.id, productId: selectedProductId
      });
      setSuccessMessage('Obrigado pela sua avaliação! Ela será analisada pelo administrador.');
      setReviewOrder(null);
      setReviewContent('');
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err) {
      setErrorMessage('Erro ao enviar avaliação.');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const getStatusInfoInternal = (order: Order) => {
    const { status, shippingLabelUrl, paymentStatus, createdAt } = order;

    // Profissionalismo: Forçar status de processamento por pelo menos 15 segundos para transição suave
    const secondsSinceCreation = (now - new Date(createdAt).getTime()) / 1000;
    const isUnderGracePeriod = secondsSinceCreation < 15;

    switch (status) {
      case OrderStatus.APPROVED:
        if (isUnderGracePeriod) {
          return { label: 'Pagamento em processamento', icon: <Clock className="text-orange-500" size={18} />, color: 'text-orange-600' };
        }
        return shippingLabelUrl
          ? { label: 'Preparando Envio', icon: <Package className="text-blue-500" size={18} />, color: 'text-blue-600' }
          : { label: 'Pagamento Aprovado', icon: <CheckCircle className="text-green-500" size={18} />, color: 'text-green-600' };
      case OrderStatus.PENDING:
        if (paymentStatus === 'rejected') {
          return { label: 'Pagamento Recusado', icon: <X className="text-red-500" size={18} />, color: 'text-red-600' };
        }
        if (paymentStatus === 'approved' || paymentStatus === 'in_process' || paymentStatus === 'processing' || paymentStatus === 'pending') {
          return { label: 'Pagamento em processamento', icon: <Clock className="text-orange-500" size={18} />, color: 'text-orange-600' };
        }
        return { label: 'Aguardando Pagamento', icon: <Clock className="text-orange-500" size={18} />, color: 'text-orange-600' };
      case OrderStatus.LABEL_GENERATED:
      case OrderStatus.PRINT_LABEL:
        return { label: 'Preparando Envio', icon: <Package className="text-blue-500" size={18} />, color: 'text-blue-600' };
      case OrderStatus.IN_TRANSIT:
        return { label: 'Postado', icon: <Truck className="text-cyan-500" size={18} />, color: 'text-cyan-600' };
      case OrderStatus.DELIVERED:
        return { label: 'Entregue', icon: <CheckCircle className="text-emerald-500" size={18} />, color: 'text-emerald-600' };
      case OrderStatus.CANCELLED:
        if (paymentStatus === 'rejected') {
          return { label: 'Pagamento Recusado', icon: <X className="text-red-500" size={18} />, color: 'text-red-600' };
        }
        return { label: 'Cancelado', icon: <X className="text-red-500" size={18} />, color: 'text-red-600' };
      default: return { label: 'Estornado', icon: <X className="text-red-500" size={18} />, color: 'text-red-600' };
    }
  };

  // Função para calcular volume individual de um membro do time (Apenas aprovados e do período selecionado)
  const getMemberVolume = (memberId: string) => {
    return orders
      .filter(o => {
        const orderDate = new Date(o.createdAt);
        return isDownlineOf(o.affiliateId, memberId) &&
          VALID_SALE_STATUSES.includes(o.status as any) &&
          orderDate.getMonth() === filterMonth &&
          orderDate.getFullYear() === filterYear;
      })
      .reduce((acc, o) => acc + (o.total - (o.shippingCost || 0)), 0);
  };

  const renderSortHeader = <T extends string>(label: string, column: T, currentSort: { column: T, direction: SortDirection }, setSort: React.Dispatch<React.SetStateAction<{ column: T, direction: SortDirection }>>, alignRight = false) => {
    return (
      <th
        className={`px-4 py-3 cursor-pointer hover:bg-slate-200 transition-colors select-none ${alignRight ? 'text-right' : ''}`}
        onClick={() => {
          setSort(prev => ({
            column,
            direction: prev.column === column && prev.direction === 'desc' ? 'asc' : 'desc'
          }));
        }}
      >
        <div className={`flex items-center gap-1.5 ${alignRight ? 'justify-end' : ''}`}>
          {label}
          {currentSort.column === column && (
            <span className="text-slate-600 font-black">
              {currentSort.direction === 'desc' ? '↓' : '↑'}
            </span>
          )}
        </div>
      </th>
    );
  };

  // --- Inactivity Alert Logic ---
  const isAffiliateOrManager = user.role === UserRole.AFFILIATE || isLeader;
  let inactivityDays = 0;
  let inactivityGoal = 0;
  let amountMissingRef = 0;

  if (isAffiliateOrManager) {
    if (user.role === UserRole.AFFILIATE) inactivityGoal = rules?.GOAL_AFFILIATE || 0;
    else if (user.role === UserRole.MANAGER) inactivityGoal = rules?.GOAL_MANAGER_PERSONAL || 0;
    else if (user.role === UserRole.ADMIN) inactivityGoal = rules?.GOAL_EXECUTIVE_PERSONAL || 0; // Fallback para permitir que o ADMIN consiga testar o painel visualmente

    const validOrders = orders.filter(o =>
      o.affiliateId === user.id || o.customerId === user.id
    );

    let parsedJoinedAt = new Date();
    if (user.joinedAt) {
      if (user.joinedAt.includes('/')) {
        const parts = user.joinedAt.split(' ')[0].split('/'); // Pega DD/MM/YYYY ignorando horas
        if (parts.length === 3) {
          parsedJoinedAt = new Date(`${parts[2]}-${parts[1]}-${parts[0]}T12:00:00`);
        }
      } else {
        parsedJoinedAt = new Date(user.joinedAt);
      }
    }
    const fallbackDate = isNaN(parsedJoinedAt.getTime()) ? new Date() : parsedJoinedAt;

    // Calcular soma dos últimos 30 dias a partir de hoje
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const sum30Days = validOrders
      .filter(o => new Date(o.createdAt) >= thirtyDaysAgo)
      .reduce((sum, o) => sum + o.total, 0);

    const amountMissing = inactivityGoal - sum30Days;
    amountMissingRef = amountMissing;

    if (amountMissing > 0) {
      let lastHitGoalDate = fallbackDate;
      const sortedValid = [...validOrders].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

      // Procura de trás pra frente, dia a dia, quando foi a última vez que a janela de 30 dias bateu a meta
      let foundDate = null;
      for (let i = 0; i <= 100; i++) {
        const checkDate = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
        const windowStart = new Date(checkDate.getTime() - 30 * 24 * 60 * 60 * 1000);

        const sumInWindow = sortedValid.filter(o => {
          const od = new Date(o.createdAt);
          return od >= windowStart && od <= checkDate;
        }).reduce((acc, o) => acc + o.total, 0);

        if (sumInWindow >= inactivityGoal) {
          foundDate = checkDate;
          break;
        }
      }

      if (foundDate) {
        lastHitGoalDate = foundDate;
      }

      inactivityDays = Math.floor((Date.now() - lastHitGoalDate.getTime()) / (1000 * 60 * 60 * 24));
    } else {
      inactivityDays = 0; // Meta atingida
    }
  }

  useEffect(() => {
    if (!isAffiliateOrManager || inactivityDays < 30) return;

    let milestone = 30;
    if (inactivityDays >= 85) milestone = 85;
    else if (inactivityDays >= 60) milestone = 60;

    const storageKey = `inactivity_email_${user.id}_${milestone}`;
    const alreadySent = localStorage.getItem(storageKey);

    if (!alreadySent) {
      sendInactivityAlertEmail(user, inactivityDays, inactivityGoal)
        .then(() => {
          localStorage.setItem(storageKey, 'true');
        })
        .catch(err => {
          console.error("Failed to send inactivity email:", err);
        });
    }
  }, [isAffiliateOrManager, inactivityDays, inactivityGoal, user]);

  return (
    <div className="space-y-8 pb-20 animate-in fade-in">
      {/* Banner Informativo de Pagamentos */}
      {(user.role === UserRole.AFFILIATE || isLeader) && (
        <div className="bg-[#002b5c] text-white p-3.5 rounded-2xl shadow-xl shadow-blue-900/10 flex flex-col md:flex-row items-center justify-between gap-4 overflow-hidden relative group">
          <div className="flex items-center gap-3.5 relative z-10">
            <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform duration-500">
              <Calendar className="text-blue-200" size={18} />
            </div>
            <div>
              <h3 className="text-sm font-black italic tracking-tight flex items-center gap-1.5 leading-none mb-1">
                Programação de Pagamentos <Sparkles size={13} className="text-blue-300" />
              </h3>
              <p className="text-[10px] text-blue-100/80 font-medium leading-relaxed max-w-xl">
                Os saques solicitados entre o dia <strong>{rules.CYCLE_1_START || 1} e {rules.CYCLE_1_END || 15}</strong> serão pagos no dia <strong>{rules.PAYMENT_DAY_1 || 30}</strong>. <br className="hidden md:block" />
                Solicitações feitas entre o dia <strong>{rules.CYCLE_2_START || 16} e {rules.CYCLE_2_END || 31}</strong> serão pagas no dia <strong>{rules.PAYMENT_DAY_2 === 0 ? 'Fim de Mês' : rules.PAYMENT_DAY_2 || 15}</strong>.
              </p>
            </div>
          </div>
          <div className="flex bg-white/10 p-2.5 rounded-xl backdrop-blur-md relative z-10 border border-white/5">
            <div className="text-center px-3 border-r border-white/10">
              <p className="text-[8px] font-black tracking-widest text-blue-200">Próximo Ciclo</p>
              <p className="text-sm font-black italic">
                {(() => {
                  const day = new Date().getDate();
                  const s1 = rules.CYCLE_1_START || 1;
                  const e1 = rules.CYCLE_1_END || 15;
                  const isInCycle1 = s1 > e1 ? (day >= s1 || day <= e1) : (day >= s1 && day <= e1);
                  if (isInCycle1) return `Dia ${rules.PAYMENT_DAY_1 || 30}`;
                  return rules.PAYMENT_DAY_2 === 0 ? 'Fim de Mês' : `Dia ${rules.PAYMENT_DAY_2 || 15}`;
                })()}
              </p>
            </div>
            <div className="text-center px-3">
              <p className="text-[8px] font-black tracking-widest text-blue-200">Status</p>
              <p className="text-sm font-black italic text-emerald-300">Liberado</p>
            </div>
          </div>
          {/* Decorative background element */}
          <div className="absolute -right-8 -bottom-8 w-40 h-40 bg-blue-400/10 rounded-full blur-3xl group-hover:bg-blue-400/20 transition-all duration-700"></div>
        </div>
      )}

      {(successMessage || errorMessage) && (
        <div className="fixed top-8 left-1/2 -translate-x-1/2 z-[150] w-full max-w-md px-4 pointer-events-none">
          <div className="pointer-events-auto">
            {successMessage && <Alert type="success" message={successMessage} />}
            {errorMessage && <Alert type="error" message={errorMessage} />}
          </div>
        </div>
      )}
      {/* Modal de Saque */}      {showWithdrawalModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 p-5 pb-4">
              <h3 className="text-base font-black text-[#002b5c]">Solicitar Saque</h3>
              <button
                onClick={() => {
                  setShowWithdrawalModal(false);
                  setWithdrawalDeclarations({ commissions: false, taxes: false, noEmployment: false });
                }}
                className="text-slate-400 hover:text-red-500 p-1"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body - Scrollable */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4 scrollbar-hide">
              <div className="text-center">
                <p className="text-[9px] font-black text-slate-400 tracking-widest">Saldo Disponível para Saque</p>
                <h4 className="text-3xl font-black text-[#002b5c] tracking-tighter italic">R$ {formatCurrency(stats.availableBalance)}</h4>
                {stats.availableBalance < MINIMUM_WITHDRAWAL && (
                  <p className="text-[9px] font-bold text-red-500 mt-2 flex items-center justify-center gap-1"><AlertCircle size={10} /> Mínimo p/ saque: R$ {formatCurrency(MINIMUM_WITHDRAWAL)}</p>
                )}
              </div>
              <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-4">
                <div className="space-y-2">
                  <p className="text-[9px] font-black text-slate-400 tracking-widest flex items-center gap-1.5"><DollarSign size={12} /> Valor do Saque (R$)</p>
                  <div className="relative">
                    <input
                      type="text"
                      value={withdrawalAmountStr}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, '');
                        if (!val) {
                          setWithdrawalAmountStr('');
                          setWithdrawalAmount(0);
                          return;
                        }
                        const cents = parseInt(val);
                        const amount = cents / 100;
                        setWithdrawalAmount(amount);
                        setWithdrawalAmountStr(formatCurrency(amount));
                      }}
                      className="w-full bg-white px-4 py-2.5 rounded-xl font-black text-lg text-[#002b5c] outline-none border border-slate-200 focus:border-[#002b5c] transition-all"
                      placeholder="0,00"
                    />
                    {withdrawalAmount > stats.availableBalance && (
                      <p className="text-[9px] font-black text-red-500 mt-1.5">O valor excede seu saldo disponível</p>
                    )}
                    {withdrawalAmount > 0 && withdrawalAmount < MINIMUM_WITHDRAWAL && (
                      <p className="text-[9px] font-black text-amber-500 mt-1.5">O valor mínimo é R$ {formatCurrency(MINIMUM_WITHDRAWAL)}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1 pt-1.5 border-t border-slate-200/40">
                  <p className="text-[9px] font-black text-slate-400 tracking-widest flex items-center gap-1.5"><Landmark size={12} /> Destino PIX</p>
                  <p className="text-sm font-black text-[#002b5c] truncate">{user.bankAccount?.pixKey || 'Chave PIX não cadastrada'}</p>
                </div>
              </div>
              <div className="space-y-3 pt-3 border-t border-slate-100">
                {(() => {
                  const isCNPJ = user.cpf?.replace(/\D/g, '').length === 14;
                  const limitAmount = rules?.WITHDRAWAL_LIMIT || 3000;
                  const totalWithCurrent = stats.withdrawalTotalThisMonth + withdrawalAmount;
                  const limitExceeded = totalWithCurrent > limitAmount;
                  const needsInvoice = isCNPJ || limitExceeded;

                  return (
                    <>
                      {limitExceeded && !isCNPJ && (
                        <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl flex items-start gap-2 animate-in fade-in slide-in-from-top-2">
                          <AlertCircle className="text-amber-500 shrink-0 mt-0.5" size={16} />
                          <div>
                            <p className="text-[10px] font-black text-amber-700 uppercase leading-tight">Limite Mensal Excedido (R$ {formatCurrency(limitAmount)})</p>
                            <p className="text-[9px] text-amber-600 font-medium leading-tight mt-0.5">O valor solicitado ultrapassa o limite mensal para saques sem nota fiscal. Para continuar, anexe a nota fiscal correspondente.</p>
                          </div>
                        </div>
                      )}

                      {needsInvoice && (
                        <div className="space-y-2">
                          <p className="text-[9px] font-black text-slate-400 tracking-widest block ml-0.5">Anexar Nota Fiscal * (PDF, JPG)</p>
                          <div className="relative group">
                            <input
                              type="file"
                              accept="application/pdf,image/jpeg,image/jpg"
                              onChange={e => setInvoiceFile(e.target.files?.[0] || null)}
                              className="hidden"
                              id="invoice_upload"
                            />
                            <label
                              htmlFor="invoice_upload"
                              className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 border-dashed transition-all cursor-pointer ${invoiceFile ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-400 hover:bg-slate-100 hover:border-slate-300'}`}
                            >
                              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${invoiceFile ? 'bg-emerald-100' : 'bg-slate-200'}`}>
                                <Upload size={16} />
                              </div>
                              <div className="flex-1 text-left">
                                <p className="text-xs font-black uppercase truncate">{invoiceFile ? invoiceFile.name : 'Selecionar Arquivo'}</p>
                                <p className="text-[9px] font-bold opacity-60 uppercase">{invoiceFile ? `${(invoiceFile.size / 1024 / 1024).toFixed(2)} MB` : 'Clique para buscar ou arraste aqui'}</p>
                              </div>
                              {invoiceFile && <CheckCircle size={16} />}
                            </label>
                          </div>
                        </div>
                      )}

                      {!isCNPJ && (
                        <div className="space-y-2">
                          <p className="text-[9px] font-black text-slate-400 tracking-widest block text-left">Declarações Obrigatórias</p>

                          <label className="flex items-start gap-3 p-2.5 border border-slate-100 rounded-xl cursor-pointer hover:bg-slate-50 transition-colors group text-left">
                            <input
                              type="checkbox"
                              checked={withdrawalDeclarations.commissions}
                              onChange={e => setWithdrawalDeclarations(prev => ({ ...prev, commissions: e.target.checked }))}
                              className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 text-[#002b5c] focus:ring-[#002b5c]"
                            />
                            <span className="text-[9px] font-medium text-slate-600 leading-tight">
                              Declaro que os valores solicitados referem-se às comissões geradas por minha atuação como afiliado(a) da plataforma.
                            </span>
                          </label>

                          <label className="flex items-start gap-3 p-2.5 border border-slate-100 rounded-xl cursor-pointer hover:bg-slate-50 transition-colors group text-left">
                            <input
                              type="checkbox"
                              checked={withdrawalDeclarations.taxes}
                              onChange={e => setWithdrawalDeclarations(prev => ({ ...prev, taxes: e.target.checked }))}
                              className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 text-[#002b5c] focus:ring-[#002b5c]"
                            />
                            <span className="text-[9px] font-medium text-slate-600 leading-tight">
                              Declaro que estou ciente de que sou responsável pela declaração e recolhimento de eventuais tributos sobre os valores recebidos, isentando a empresa de qualquer responsabilidade.
                            </span>
                          </label>

                          <label className="flex items-start gap-3 p-2.5 border border-slate-100 rounded-xl cursor-pointer hover:bg-slate-50 transition-colors group text-left">
                            <input
                              type="checkbox"
                              checked={withdrawalDeclarations.noEmployment}
                              onChange={e => setWithdrawalDeclarations(prev => ({ ...prev, noEmployment: e.target.checked }))}
                              className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 text-[#002b5c] focus:ring-[#002b5c]"
                            />
                            <span className="text-[9px] font-medium text-slate-600 leading-tight">
                              Declaro que não possuo vínculo empregatício, societário ou de representação com a empresa, tratando-se de relação autônoma de afiliado(a).
                            </span>
                          </label>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Modal Footer - Fixed */}
            <div className="p-5 flex gap-3 bg-white border-t border-slate-100 mt-auto">
              <button
                onClick={() => {
                  setShowWithdrawalModal(false);
                  setWithdrawalDeclarations({ commissions: false, taxes: false, noEmployment: false });
                }}
                className="flex-1 h-9 rounded-xl text-slate-400 font-black text-[10px] hover:text-slate-600 transition-colors uppercase tracking-widest border border-slate-200 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                disabled={
                  stats.availableBalance < MINIMUM_WITHDRAWAL ||
                  withdrawalAmount < MINIMUM_WITHDRAWAL ||
                  withdrawalAmount > stats.availableBalance ||
                  !user.bankAccount?.pixKey ||
                  isProcessingWithdrawal ||
                  (user.cpf?.replace(/\D/g, '').length === 11 &&
                    !(withdrawalDeclarations.commissions && withdrawalDeclarations.taxes && withdrawalDeclarations.noEmployment)) ||
                  ((user.cpf?.replace(/\D/g, '').length === 14 || (stats.withdrawalTotalThisMonth + withdrawalAmount > (rules?.WITHDRAWAL_LIMIT || 3000))) && !invoiceFile)
                }
                onClick={handleWithdrawalRequestInternal}
                className="flex-[2] h-9 bg-[#002b5c] hover:brightness-110 disabled:opacity-50 text-white rounded-xl font-black text-[10px] shadow-lg transition-all uppercase tracking-widest"
              >
                {isProcessingWithdrawal ? 'Enviando...' : 'Confirmar Saque'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Solicitação de Desativação de Acesso */}
      {showDeactivateModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 p-5 bg-gradient-to-r from-red-50 to-amber-50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shadow-sm">
                  <AlertCircle size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Solicitar Desativação de Acesso</h3>
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Encerramento de Conta de Afiliado</p>
                </div>
              </div>
              <button
                onClick={() => {
                  if (!isProcessingDeactivation) {
                    setShowDeactivateModal(false);
                    setDeactivateError(null);
                  }
                }}
                disabled={isProcessingDeactivation}
                className="text-slate-400 hover:text-red-500 p-1 rounded-lg transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {deactivateError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-bold text-red-600 flex items-center gap-2">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{deactivateError}</span>
                </div>
              )}

              {stats.availableBalance > 0 ? (
                /* Usuário POSSUI saldo disponível */
                <div className="space-y-4">
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-amber-900 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase tracking-wider text-amber-700">Saldo Disponível Identificado</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 text-[10px] font-black">Resgate Pendente</span>
                    </div>
                    <div className="text-3xl font-black text-[#002b5c] italic tracking-tight">
                      R$ {formatCurrency(stats.availableBalance)}
                    </div>
                    <p className="text-xs font-medium text-amber-800 leading-relaxed">
                      Você possui saldo disponível para resgate. <strong>Deseja solicitar o saque deste valor antes de desativar seu acesso?</strong>
                    </p>
                  </div>

                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Banknote size={14} className="text-[#002b5c]" /> Chave PIX para Depósito do Saldo
                    </label>
                    <input
                      type="text"
                      value={deactivatePixKey}
                      onChange={e => setDeactivatePixKey(e.target.value)}
                      placeholder="CPF, CNPJ, E-mail, Celular ou Chave Aleatória"
                      className="w-full bg-white px-3.5 py-2.5 rounded-xl border border-slate-200 font-bold text-xs text-slate-800 outline-none focus:border-[#002b5c] transition-all"
                      disabled={isProcessingDeactivation}
                    />
                    <p className="text-[10px] text-slate-400 font-medium">
                      O valor de R$ {formatCurrency(stats.availableBalance)} será enviado para a fila de pagamentos do setor financeiro.
                    </p>
                  </div>

                  <p className="text-xs text-slate-500 leading-relaxed">
                    ⚠️ Ao desativar, seus links de indicação serão suspensos imediatamente e novos pedidos não gerarão comissões.
                  </p>
                </div>
              ) : (
                /* Usuário NÃO possui saldo disponível */
                <div className="space-y-4">
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Saldo Disponível</span>
                    <div className="text-2xl font-black text-slate-600 italic">R$ 0,00</div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Você não possui comissões liberadas para saque no momento.
                    </p>
                  </div>

                  <div className="bg-red-50/70 border border-red-100 rounded-2xl p-4 text-xs text-red-700 leading-relaxed space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <AlertCircle size={14} /> O que acontece ao desativar:
                    </p>
                    <ul className="list-disc pl-5 space-y-1 text-[11px] text-red-600/90 font-medium pt-1">
                      <li>Seu link exclusivo de afiliado deixará de funcionar.</li>
                      <li>Você não receberá comissões por novas vendas da loja.</li>
                      <li>O acesso a este painel de performance será encerrado.</li>
                    </ul>
                  </div>

                  <p className="text-xs font-medium text-slate-600">
                    Tem certeza de que deseja prosseguir com a solicitação de desativação do seu acesso?
                  </p>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="p-5 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row gap-2 justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowDeactivateModal(false);
                  setDeactivateError(null);
                }}
                disabled={isProcessingDeactivation}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-100 transition-all disabled:opacity-50"
              >
                Cancelar
              </button>

              {stats.availableBalance > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      if (window.confirm(`Confirma a desativação do acesso SEM solicitar o saque do saldo de R$ ${formatCurrency(stats.availableBalance)}?`)) {
                        setIsProcessingDeactivation(true);
                        try {
                          if (onDeleteUser) {
                            await onDeleteUser(user.id, true);
                          }
                          setShowDeactivateModal(false);
                        } catch (err: any) {
                          setDeactivateError(err.message || 'Erro ao desativar acesso');
                        } finally {
                          setIsProcessingDeactivation(false);
                        }
                      }
                    }}
                    disabled={isProcessingDeactivation}
                    className="px-4 py-2.5 rounded-xl border border-red-200 text-red-600 bg-white hover:bg-red-50 font-bold text-xs transition-all disabled:opacity-50"
                  >
                    Desativar sem Saque
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      if (!deactivatePixKey.trim()) {
                        setDeactivateError('Por favor, informe a chave PIX para receber o saldo disponível.');
                        return;
                      }

                      setIsProcessingDeactivation(true);
                      setDeactivateError(null);
                      try {
                        // 1. Criar solicitação de saque com o saldo total
                        if (onWithdrawalRequest) {
                          await onWithdrawalRequest({
                            id: `wr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                            userId: user.id,
                            amount: stats.availableBalance,
                            status: 'PENDING',
                            pixKey: deactivatePixKey.trim(),
                            bankName: user.bankAccount?.bankName || 'PIX (Rescisão)',
                            createdAt: new Date().toISOString(),
                            declarationCommissions: true,
                            declarationTaxes: true,
                            declarationNoEmployment: true
                          });
                        }

                        // 2. Desativar o usuário
                        if (onDeleteUser) {
                          await onDeleteUser(user.id, true);
                        }

                        setShowDeactivateModal(false);
                      } catch (err: any) {
                        console.error('Erro na solicitação:', err);
                        setDeactivateError(err.message || 'Erro ao processar solicitação.');
                      } finally {
                        setIsProcessingDeactivation(false);
                      }
                    }}
                    disabled={isProcessingDeactivation}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-lg shadow-emerald-900/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isProcessingDeactivation ? (
                      <>
                        <Clock className="animate-spin" size={14} /> Processando...
                      </>
                    ) : (
                      <>
                        <CheckCircle size={14} /> Solicitar Saque e Desativar
                      </>
                    )}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    setIsProcessingDeactivation(true);
                    setDeactivateError(null);
                    try {
                      if (onDeleteUser) {
                        await onDeleteUser(user.id, true);
                      }
                      setShowDeactivateModal(false);
                    } catch (err: any) {
                      setDeactivateError(err.message || 'Erro ao desativar acesso.');
                    } finally {
                      setIsProcessingDeactivation(false);
                    }
                  }}
                  disabled={isProcessingDeactivation}
                  className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs shadow-lg shadow-red-900/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isProcessingDeactivation ? (
                    <>
                      <Clock className="animate-spin" size={14} /> Desativando...
                    </>
                  ) : (
                    <>
                      <AlertCircle size={14} /> Confirmar Desativação
                    </>
                  )}
                </button>
              )}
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
                  <p className="text-[10px] text-slate-500 font-bold tracking-widest">Cadastro de solicitação para sua rede</p>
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
                  className={`flex items-center gap-2 px-6 py-3 rounded-2xl text-[10px] font-black tracking-widest transition-all whitespace-nowrap ${affiliateFormTab === tab.id ? 'bg-blue-50 text-[#002b5c] border border-blue-100 shadow-sm' : 'text-slate-400 hover:bg-slate-50'}`}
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
                      <label className="text-[10px] font-black text-slate-400 tracking-widest block ml-1">Nome Completo *</label>
                      <input required value={affiliateForm.name} onChange={e => setAffiliateForm({ ...affiliateForm, name: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none focus:border-[#002b5c] focus:bg-white transition-all" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 tracking-widest block ml-1">E-mail de Trabalho *</label>
                      <input required type="email" value={affiliateForm.email} onChange={e => setAffiliateForm({ ...affiliateForm, email: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none focus:border-[#002b5c] focus:bg-white transition-all" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 tracking-widest block ml-1">CPF *</label>
                      <input required value={affiliateForm.cpf} onChange={e => setAffiliateForm({ ...affiliateForm, cpf: maskCPF(e.target.value) })} maxLength={18} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none" placeholder="CPF ou CNPJ" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 tracking-widest block ml-1">Data Nascimento</label>
                      <input type="date" value={affiliateForm.birthDate} onChange={e => setAffiliateForm({ ...affiliateForm, birthDate: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 tracking-widest block ml-1">WhatsApp / Contato *</label>
                      <input required value={affiliateForm.phone} onChange={e => setAffiliateForm({ ...affiliateForm, phone: maskPhone(e.target.value) })} maxLength={15} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none" />
                    </div>
                  </div>
                </div>
              )}

              {affiliateFormTab === 'address' && (
                <div className="space-y-8 animate-in slide-in-from-bottom-2 duration-300">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 tracking-widest block ml-1">CEP *</label>
                      <input required value={affiliateForm.address?.zipCode} onChange={handleCEPChange} maxLength={9} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 tracking-widest block ml-1">Cidade / UF *</label>
                      <div className="flex gap-2">
                        <input required placeholder="Cidade" value={affiliateForm.address?.city} onChange={e => setAffiliateForm({ ...affiliateForm, address: { ...affiliateForm.address!, city: e.target.value } })} className="flex-1 bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none" />
                        <input required maxLength={2} placeholder="UF" value={affiliateForm.address?.state} onChange={e => setAffiliateForm({ ...affiliateForm, address: { ...affiliateForm.address!, state: e.target.value.toUpperCase() } })} className="w-20 bg-slate-50 border border-slate-100 px-4 py-4 rounded-2xl font-black text-center outline-none" />
                      </div>
                    </div>
                    <div className="col-span-2 grid grid-cols-1 md:grid-cols-3 gap-8">
                      <div className="md:col-span-2 space-y-2">
                        <label className="text-[10px] font-black text-slate-400 tracking-widest block ml-1">Logradouro *</label>
                        <input required value={affiliateForm.address?.street} onChange={e => setAffiliateForm({ ...affiliateForm, address: { ...affiliateForm.address!, street: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none" />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-slate-400 tracking-widest block ml-1">Nº *</label>
                        <input required value={affiliateForm.address?.number} onChange={e => setAffiliateForm({ ...affiliateForm, address: { ...affiliateForm.address!, number: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none" />
                      </div>
                    </div>
                    <div className="col-span-2 space-y-2">
                      <label className="text-[10px] font-black text-slate-400 tracking-widest block ml-1">Complemento</label>
                      <input value={affiliateForm.address?.complement} onChange={e => setAffiliateForm({ ...affiliateForm, address: { ...affiliateForm.address!, complement: e.target.value } })} placeholder="Apto, Bloco, etc." className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none" />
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
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 tracking-widest block ml-1">Chave PIX Principal *</label>
                    <input required value={affiliateForm.bankAccount?.pixKey} onChange={e => setAffiliateForm({ ...affiliateForm, bankAccount: { ...affiliateForm.bankAccount!, pixKey: e.target.value } })} className="w-full bg-white border-2 border-[#002b5c]/10 px-6 py-4 rounded-2xl font-black text-[#002b5c] outline-none" />
                  </div>
                </div>
              )}
            </form>

            <div className="p-8 border-t border-slate-100 bg-slate-50/50 flex gap-4 justify-between items-center">
              <button type="button" onClick={() => setShowAddAffiliateModal(false)} className="px-6 py-3 text-slate-400 font-black text-[10px] tracking-widest hover:text-slate-600 transition-colors">CANCELAR</button>
              <div className="flex gap-4">
                {affiliateFormTab !== 'ident' && (
                  <button type="button" onClick={() => setAffiliateFormTab(affiliateFormTab === 'bank' ? 'address' : 'ident')} className="px-10 py-4 bg-white border border-slate-200 rounded-2xl font-black text-[10px] hover:bg-slate-50 transition-all">VOLTAR</button>
                )}
                {affiliateFormTab !== 'bank' ? (
                  <button type="button" onClick={() => setAffiliateFormTab(affiliateFormTab === 'ident' ? 'address' : 'bank')} className="px-10 py-4 bg-slate-900 text-white rounded-2xl font-black text-[10px] flex items-center gap-3 hover:brightness-110 transition-all">PRÓXIMO <ArrowRight size={14} /></button>
                ) : (
                  <button type="button" onClick={handleAddAffiliateSubmit} className="px-12 py-4 bg-[#002b5c] text-white rounded-2xl font-black text-[10px] tracking-widest shadow-xl hover:brightness-125 transition-all flex items-center gap-3"><Save size={16} /> ENVIAR SOLICITAÇÃO</button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Alerta de Inatividade / Meta */}
      {isAffiliateOrManager && amountMissingRef > 0 && (
        <div className={`p-4 rounded-2xl shadow-sm border ${inactivityDays >= 85 ? 'bg-red-50 border-red-200' : inactivityDays >= 30 ? 'bg-orange-50 border-orange-200' : 'bg-blue-50 border-blue-200'} mb-6 flex items-start gap-3 animate-in fade-in slide-in-from-top-4`}>
          <AlertCircle className={`mt-0.5 shrink-0 ${inactivityDays >= 85 ? 'text-red-500' : inactivityDays >= 30 ? 'text-orange-500' : 'text-blue-500'}`} size={20} />
          <div>
            <h3 className={`text-sm font-black tracking-tight ${inactivityDays >= 85 ? 'text-red-900' : inactivityDays >= 30 ? 'text-orange-900' : 'text-blue-900'}`}>
              {inactivityDays >= 30 ? 'Aviso Importante: Meta de Desempenho' : 'Acompanhamento de Meta'}
            </h3>
            <p className={`text-xs mt-1 font-medium ${inactivityDays >= 85 ? 'text-red-800' : inactivityDays >= 30 ? 'text-orange-800' : 'text-blue-800'}`}>
              {inactivityDays >= 85 ? (
                <>Faltam apenas <strong>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(amountMissingRef)}</strong> em volume (últimos 30 dias) para atingir sua meta de <strong>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(inactivityGoal)}</strong>. Sua conta atingiu <strong>quase 3 meses ({inactivityDays} dias)</strong> sem bater a meta. Realize vendas ou compras nos próximos dias para evitar a suspensão do seu acesso e links.</>
              ) : inactivityDays >= 30 ? (
                <>Faltam <strong>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(amountMissingRef)}</strong> em volume (últimos 30 dias) para atingir sua meta de <strong>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(inactivityGoal)}</strong>. Identificamos que você está há <strong>{inactivityDays} dias</strong> sem bater a meta acumulada. Lembre-se: contas inativas por 90 dias são suspensas. Ainda dá tempo de evitar o bloqueio!</>
              ) : (
                <>Faltam <strong>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(amountMissingRef)}</strong> em volume (últimos 30 dias) para atingir sua meta de <strong>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(inactivityGoal)}</strong>. Mantenha seu volume de vendas ativo!</>
              )}
            </p>
          </div>
        </div>
      )}

      {/* Cabeçalho */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight italic">Painel de Performance</h1>
          <p className="text-slate-400 text-xs font-medium">Gestão de resultados.</p>
        </div>
        <div className="flex gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-sm overflow-x-auto lg:overflow-x-visible scrollbar-hide">
          {['overview', 'product-links', (isLeader ? 'direct-sales' : null), 'sales', 'withdrawals', 'purchases', (isLeader ? 'team' : null), (isLeader ? 'invites' : null), 'marketing-kits', 'profile'].filter(Boolean).map(tab => (
            <button key={tab} onClick={() => setActiveSubTab(tab as any)} className={`px-3 py-1.5 rounded-lg text-[10px] font-black tracking-wider transition-all whitespace-nowrap ${activeSubTab === tab ? 'bg-[#002b5c] text-white shadow-md' : 'text-slate-400 hover:bg-slate-50'}`}>
              {tab === 'overview' && 'Início'}
              {tab === 'product-links' && 'Links de Produtos'}
              {tab === 'direct-sales' && 'Vendas Diretas'}
              {tab === 'sales' && (isLeader ? 'Comissões' : 'Vendas')}
              {tab === 'withdrawals' && 'Meus Saques'}
              {tab === 'purchases' && 'Minhas Compras'}
              {tab === 'team' && 'Sua Rede'}
              {tab === 'invites' && 'Meus Convites'}
              {tab === 'marketing-kits' && 'Kits & Lançamentos'}
              {tab === 'profile' && 'Perfil'}
            </button>
          ))}
        </div>
      </div>

      {/* Filtro Global de Período (Apenas para abas de performance) */}
      {(activeSubTab === 'overview' || activeSubTab === 'team') && (
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3 animate-in fade-in duration-500">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-blue-50 text-[#002b5c] rounded-lg flex items-center justify-center shadow-inner">
              <Calendar size={16} />
            </div>
            <div>
              <h4 className="text-[9px] font-black text-slate-400 tracking-widest leading-none mb-1">Período de Referência</h4>
              <p className="text-xs font-black text-[#002b5c] italic">{months[filterMonth]} {filterYear}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={filterMonth}
              onChange={e => setFilterMonth(parseInt(e.target.value))}
              className="bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase outline-none focus:border-[#002b5c] transition-all cursor-pointer hover:bg-slate-100"
            >
              {months.map((m, i) => <option key={i} value={i}>{m}</option>)}
            </select>
            <select
              value={filterYear}
              onChange={e => setFilterYear(parseInt(e.target.value))}
              className="bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase outline-none focus:border-[#002b5c] transition-all cursor-pointer hover:bg-slate-100"
            >
              {years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            {(filterMonth !== new Date().getMonth() || filterYear !== new Date().getFullYear()) && (
              <button
                onClick={() => { setFilterMonth(new Date().getMonth()); setFilterYear(new Date().getFullYear()); }}
                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-all"
                title="Resetar para mês atual"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Conteúdo Início */}
      {activeSubTab === 'overview' && (
        <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-500">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm">
              <TrendingUp className="text-blue-600 mb-0.5" size={14} />
              <p className="text-slate-400 text-[8px] font-black tracking-widest">Seu Volume Direto ({months[filterMonth].slice(0, 3)})</p>
              <h3 className="text-base font-black text-slate-900 tracking-tighter italic">R$ {formatCurrency(stats.totalSalesVolume)}</h3>
            </div>
            <div className="bg-[#002b5c] p-2.5 rounded-xl text-white shadow-md relative group overflow-hidden">
              <div className="absolute -right-4 -bottom-4 w-20 h-20 bg-white/5 rounded-full blur-2xl"></div>
              <Wallet className="text-emerald-400 mb-0.5 relative z-10" size={14} />
              <p className="text-white/60 text-[8px] font-black tracking-widest relative z-10">Disponível para Saque</p>
              <h3 className="text-base font-black tracking-tighter italic relative z-10">R$ {formatCurrency(stats.availableBalance)}</h3>
              <button onClick={() => setShowWithdrawalModal(true)} className="absolute top-2.5 right-2.5 bg-emerald-500 text-white p-1 rounded-lg hover:scale-105 transition-transform shadow z-20"><Plus size={11} strokeWidth={4} /></button>
            </div>
            <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm">
              <Clock className="text-orange-600 mb-0.5" size={14} />
              <p className="text-slate-400 text-[8px] font-black tracking-widest">Comissões Pendentes</p>
              <h3 className="text-base font-black text-slate-900 tracking-tighter italic">R$ {formatCurrency(stats.pending)}</h3>
            </div>

            {/* Link de Indicação / Vendas */}
            <div className="bg-gradient-to-br from-indigo-600 to-blue-700 p-2.5 rounded-xl text-white shadow-md flex flex-col justify-between group overflow-hidden relative">
              <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-full blur-2xl -mr-12 -mt-12 group-hover:scale-125 transition-transform duration-700"></div>
              <div className="relative z-10 space-y-1.5 flex-1 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <Link2 size={12} className="text-indigo-200" />
                    <p className="text-indigo-100 text-[8px] font-black tracking-widest">Link de Vendas</p>
                  </div>
                  <button
                    onClick={handleCopyLink}
                    disabled={!user.affiliateCode}
                    className="text-[8px] font-black text-[#002b5c] hover:brightness-110 transition-all tracking-widest flex items-center gap-0.5 bg-white px-2 py-1 rounded-lg border border-white/5 shadow"
                  >
                    <Copy size={8} /> Copiar
                  </button>
                </div>
                <div className="bg-white/10 p-1.5 rounded-lg border border-white/10">
                  <p className="text-[8px] font-mono truncate">{referralLink}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Progresso do Custeio Mensal da Plataforma (quando ativo no tenant) */}
          {platformFeeProgress?.enabled && (platformFeeProgress.monthlyCap || 0) > 0 && (() => {
            const cap = platformFeeProgress.monthlyCap || 0;
            const retained = platformFeeProgress.retainedThisMonth || 0;
            const remaining = platformFeeProgress.remainingThisMonth || 0;
            const pct = Math.min(100, Math.round((retained / cap) * 100));
            const completed = Boolean(platformFeeProgress.isCompleted);
            return (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${completed ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                      <ShieldCheck size={18} />
                    </div>
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                        Custeio Mensal da Plataforma • {months[filterMonth]} / {filterYear}
                      </p>
                      <div className="flex items-baseline gap-2">
                        <span className="text-base font-black text-black tabular-nums">
                          R$ {formatCurrency(retained)}
                        </span>
                        <span className="text-xs font-bold text-slate-400 tabular-nums">
                          de R$ {formatCurrency(cap)} ({pct}%)
                        </span>
                      </div>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider w-fit ${
                      completed
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {completed ? (
                      <>
                        <CheckCircle size={12} /> Quitado no mês
                      </>
                    ) : (
                      <>
                        <Clock size={12} /> Faltam R$ {formatCurrency(remaining)}
                      </>
                    )}
                  </span>
                </div>

                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${completed ? 'bg-emerald-600' : 'bg-[#1d1d1f]'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                  {completed
                    ? 'Custeio mensal concluído! 100% das suas próximas comissões neste mês serão creditadas integralmente para você.'
                    : `As primeiras comissões deste mês são destinadas automaticamente ao custeio da plataforma até completar R$ ${formatCurrency(cap)}. Após isso, 100% das demais comissões do mês são suas.`}
                </p>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
            {/* Gráfico de Vendas */}
            <div className="lg:col-span-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-black text-slate-900 tracking-widest">Performance Mensal</h4>
                  <p className="text-[10px] font-medium text-slate-500">Volume de vendas dos últimos 6 meses</p>
                </div>
                <div className="flex items-center gap-2 text-emerald-500 bg-emerald-50 px-3 py-1.5 rounded-full">
                  <TrendingUp size={14} />
                  <span className="text-[10px] font-black">EM CRESCIMENTO</span>
                </div>
              </div>
              <div className="h-[180px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.monthlySalesData} margin={{ top: 22, right: 4, left: 4, bottom: 0 }}>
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
                      <LabelList
                        dataKey="value"
                        position="top"
                        content={({ x, y, width, value }: any) => {
                          if (!value || value === 0) return null;
                          const formatted = Number(value) >= 1000
                            ? `R$${(Number(value) / 1000).toFixed(1)}k`
                            : `R$${formatCurrency(Number(value))}`;
                          return (
                            <text
                              x={Number(x) + Number(width) / 2}
                              y={Number(y) - 6}
                              textAnchor="middle"
                              fontSize={9}
                              fontWeight={900}
                              fill="#002b5c"
                              fontFamily="inherit"
                            >
                              {formatted}
                            </text>
                          );
                        }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Gráfico de Rank de Gestores - Apenas para Gestores */}
          {isLeader && stats.affiliateSalesRank.length > 0 && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4 animate-in slide-in-from-bottom-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-black text-slate-900 tracking-widest">Top 10 Gestores (Vendas)</h4>
                  <p className="text-[10px] font-medium text-slate-500">Ranking por volume de vendas em {months[filterMonth]} {filterYear}</p>
                </div>
                <div className="flex items-center gap-2 text-amber-500 bg-amber-50 px-3 py-1.5 rounded-full">
                  <Trophy size={14} />
                  <span className="text-[10px] font-black tracking-widest">Ranking Oficial</span>
                </div>
              </div>
              <div className="h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stats.affiliateSalesRank}
                    margin={{ top: 20, right: 30, left: 30, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="name"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#002b5c', fontSize: 10, fontWeight: 900 }}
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
                      formatter={(value: any) => [`R$ ${formatCurrency(value)}`, 'Volume Vendido']}
                      labelStyle={{ fontWeight: 900, marginBottom: '5px', fontSize: '12px', color: '#002b5c' }}
                    />
                    <Bar
                      dataKey="value"
                      fill="#002b5c"
                      radius={[12, 12, 0, 0]}
                      barSize={40}
                    >
                      {stats.affiliateSalesRank.map((_entry, index) => (
                        <Cell key={`cell-${index}`} fill={index === 0 ? '#002b5c' : '#5c56e9'} fillOpacity={index === 0 ? 1 : 0.8 - (index * 0.05)} />
                      ))}
                      <LabelList
                        dataKey="value"
                        position="top"
                        content={({ x, y, width, value }: any) => {
                          const formatted = Number(value) >= 1000
                            ? `R$${(Number(value) / 1000).toFixed(1)}k`
                            : `R$${formatCurrency(Number(value))}`;
                          return (
                            <text
                              x={Number(x) + Number(width) / 2}
                              y={Number(y) - 10}
                              fill="#64748b"
                              fontSize={9}
                              fontWeight={900}
                              textAnchor="middle"
                            >
                              {formatted}
                            </text>
                          );
                        }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Vendas Diretas do Gestor */}
      {activeSubTab === 'direct-sales' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm animate-in slide-in-from-bottom-4">
          <div className="p-4 border-b border-slate-50 flex flex-col lg:flex-row gap-3 justify-between items-start lg:items-center bg-slate-50/30">
            <div className="space-y-1">
              <h3 className="text-xl font-black text-slate-900 italic">Minhas Vendas Diretas</h3>
              <p className="text-[10px] text-slate-400 font-bold tracking-widest">Vendas realizadas através do seu link exclusivo</p>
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
                  className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-black tracking-widest outline-none focus:border-[#002b5c]"
                >
                  <option value="ALL">TODOS OS STATUS</option>
                  <option value="PENDING">EM ANÁLISE</option>
                  <option value="AVAILABLE">LIBERADO</option>
                  <option value="RELEASED">PAGO</option>
                </select>
              </div>

              <div className="flex-1 lg:flex-none flex gap-2">
                <select
                  value={salesMonthFilter}
                  onChange={e => setSalesMonthFilter(parseInt(e.target.value))}
                  className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-black uppercase outline-none focus:border-[#002b5c] transition-all cursor-pointer"
                >
                  <option value={-1}>TODOS OS MESES</option>
                  {months.map((m, i) => <option key={i} value={i}>{m}</option>)}
                </select>
                <select
                  value={salesYearFilter}
                  onChange={e => setSalesYearFilter(parseInt(e.target.value))}
                  className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-black uppercase outline-none focus:border-[#002b5c] transition-all cursor-pointer"
                >
                  <option value={-1}>TODOS OS ANOS</option>
                  {years.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>

              {(searchTerm || salesStatusFilter !== 'ALL' || salesMonthFilter !== -1 || salesYearFilter !== -1) && (
                <button
                  onClick={() => { setSearchTerm(''); setSalesStatusFilter('ALL'); setSalesMonthFilter(-1); setSalesYearFilter(-1); }}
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
                {renderSortHeader('Cliente / Pedido', 'customer', directSalesSort, setDirectSalesSort)}
                {renderSortHeader('Data Compra', 'purchaseDate', directSalesSort, setDirectSalesSort)}
                {renderSortHeader('Valor Pedido', 'orderTotal', directSalesSort, setDirectSalesSort)}
                {renderSortHeader('Sua Comissão', 'commissionAmount', directSalesSort, setDirectSalesSort)}
                {renderSortHeader('Data Liberação', 'releaseDate', directSalesSort, setDirectSalesSort)}
                {renderSortHeader('Status', 'status', directSalesSort, setDirectSalesSort, true)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(() => {
                const startIndex = (directSalesPage - 1) * 10;
                const paginatedSales = directSalesHistory.slice(startIndex, startIndex + 10);
                return paginatedSales.map(item => {
                  const isAvailable = new Date(item.commission.releaseDate) <= new Date() && item.commission.status === 'PENDING';
                  return (
                    <tr key={item.commission.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-black text-slate-900 text-sm">{item.customer?.name || 'Venda Direta'}</p>
                        <p className="text-[9px] font-mono text-slate-400 mt-1">#ORD-{item.order?.id.slice(-6).toUpperCase()}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <ShoppingBag size={12} className="text-slate-400 shrink-0" />
                          <p className="text-xs font-bold text-slate-600">
                            {item.order?.createdAt ? (
                              <>{new Date(item.order.createdAt).toLocaleDateString('pt-BR')} <span className="text-[10px] text-slate-400 font-normal tracking-wide">às {new Date(item.order.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span></>
                            ) : '—'}
                          </p>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-black text-slate-700">R$ {formatCurrency((item.order?.total || 0) - (item.order?.shippingCost || 0))}</td>
                      <td className="px-4 py-3">
                        <div className={`font-black ${(item.commission.platformFeeRetained || 0) > 0 && item.commission.amount <= 0 ? 'text-slate-500' : 'text-emerald-600'}`}>
                          R$ {formatCurrency(item.commission.amount)}
                        </div>
                        {(item.commission.platformFeeRetained || 0) > 0 && (
                          <div className="text-[10px] font-bold text-amber-700 mt-0.5 tabular-nums">
                            Bruto R$ {formatCurrency(item.commission.grossAmount ?? (item.commission.amount + (item.commission.platformFeeRetained || 0)))} • Custeio -R$ {formatCurrency(item.commission.platformFeeRetained || 0)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Calendar size={14} className="text-blue-500" />
                          <p className="text-xs font-black text-slate-700">{new Date(item.commission.releaseDate).toLocaleDateString('pt-BR')}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {(item.commission.platformFeeRetained || 0) > 0 && item.commission.amount <= 0 ? (
                          <span className="px-3 py-1.5 rounded-full text-[9px] font-black tracking-widest bg-amber-50 text-amber-800 border border-amber-200">
                            CUSTEIO PLATAFORMA
                          </span>
                        ) : (
                          <span className={`px-4 py-1.5 rounded-full text-[9px] font-black tracking-widest ${item.commission.status === 'RELEASED' ? 'bg-green-50 text-green-700' :
                            isAvailable ? 'bg-emerald-50 text-emerald-700' :
                              'bg-orange-50 text-orange-700'
                            }`}>
                            {item.commission.status === 'RELEASED' ? 'PAGO' : isAvailable ? 'LIBERADO' : 'EM ANÁLISE'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                });
              })()}
              {directSalesHistory.length === 0 && (
                <tr><td colSpan={6} className="py-20 text-center text-slate-300 font-black uppercase text-xs tracking-widest">Nenhuma venda direta registrada.</td></tr>
              )}
            </tbody>
          </table>

          {/* Controle de Paginação */}
          {directSalesHistory.length > 10 && (
            <div className="px-4 py-3 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between gap-4">
              <span className="text-[9px] font-black text-slate-400 tracking-widest">
                Página {directSalesPage} de {Math.ceil(directSalesHistory.length / 10)} ({directSalesHistory.length} registros)
              </span>
              <div className="flex gap-2">
                <button
                  disabled={directSalesPage === 1}
                  onClick={() => setDirectSalesPage(prev => Math.max(1, prev - 1))}
                  className="px-3 py-1.5 bg-white border border-slate-200 text-[#002b5c] text-[9px] font-black tracking-widest rounded-xl disabled:opacity-50 active:scale-95 transition-all shadow-sm"
                >
                  Anterior
                </button>
                <button
                  disabled={directSalesPage >= Math.ceil(directSalesHistory.length / 10)}
                  onClick={() => setDirectSalesPage(prev => Math.min(Math.ceil(directSalesHistory.length / 10), prev + 1))}
                  className="px-3 py-1.5 bg-white border border-slate-200 text-[#002b5c] text-[9px] font-black tracking-widest rounded-xl disabled:opacity-50 active:scale-95 transition-all shadow-sm"
                >
                  Próximo
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Vendas com Data de Liberação */}
      {activeSubTab === 'sales' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm animate-in slide-in-from-bottom-4">
          <div className="p-4 border-b border-slate-50 flex flex-col lg:flex-row gap-3 justify-between items-start lg:items-center bg-slate-50/30">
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
                  className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-black tracking-widest outline-none focus:border-[#002b5c]"
                >
                  <option value="ALL">TODOS OS STATUS</option>
                  <option value="PENDING">EM ANÁLISE</option>
                  <option value="AVAILABLE">LIBERADO</option>
                  <option value="RELEASED">PAGO</option>
                </select>
              </div>

              <div className="flex-1 lg:flex-none flex gap-2">
                <select
                  value={salesMonthFilter}
                  onChange={e => setSalesMonthFilter(parseInt(e.target.value))}
                  className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-black uppercase outline-none focus:border-[#002b5c] transition-all cursor-pointer"
                >
                  <option value={-1}>TODOS OS MESES</option>
                  {months.map((m, i) => <option key={i} value={i}>{m}</option>)}
                </select>
                <select
                  value={salesYearFilter}
                  onChange={e => setSalesYearFilter(parseInt(e.target.value))}
                  className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-black uppercase outline-none focus:border-[#002b5c] transition-all cursor-pointer"
                >
                  <option value={-1}>TODOS OS ANOS</option>
                  {years.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>

              {(searchTerm || salesStatusFilter !== 'ALL' || salesMonthFilter !== -1 || salesYearFilter !== -1) && (
                <button
                  onClick={() => { setSearchTerm(''); setSalesStatusFilter('ALL'); setSalesMonthFilter(-1); setSalesYearFilter(-1); }}
                  className="p-2.5 text-red-500 hover:bg-red-50 rounded-xl transition-all"
                  title="Limpar Filtros"
                >
                  <X size={18} />
                </button>
              )}
            </div>
          </div>
          <div
            className="w-full max-h-[60vh] overflow-auto overscroll-contain"
            aria-label="Tabela de histórico de comissões. Deslize para visualizar todos os dados."
          >
            <table className="min-w-[760px] w-full text-left whitespace-nowrap">
              <thead className="sticky top-0 z-10 bg-slate-50 text-slate-400 text-[9px] uppercase font-black tracking-widest border-b border-slate-100">
                <tr>
                  {renderSortHeader('Pedido / Cliente', 'customer', salesSort, setSalesSort)}
                  {renderSortHeader('Data Compra', 'purchaseDate', salesSort, setSalesSort)}
                  {renderSortHeader('Valor Pedido', 'orderTotal', salesSort, setSalesSort)}
                  {renderSortHeader('Sua Comissão', 'commissionAmount', salesSort, setSalesSort)}
                  {renderSortHeader('Data Liberação', 'releaseDate', salesSort, setSalesSort)}
                  {renderSortHeader('Status', 'status', salesSort, setSalesSort, true)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(() => {
                  const startIndex = (salesPage - 1) * 10;
                  const paginatedSales = mySalesHistory.slice(startIndex, startIndex + 10);
                  return paginatedSales.map(item => {
                    const isAvailable = new Date(item.commission.releaseDate) <= new Date() && item.commission.status === 'PENDING';
                    return (
                      <tr key={item.commission.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3">
                          <p className="font-black text-slate-900 text-sm">{item.customer?.name || 'Venda Direta'}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <p className="text-[9px] font-mono text-slate-400">#ORD-{item.order?.id.slice(-6).toUpperCase()}</p>
                            {item.commission.type === 'INDIRECT' ? (
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded-md text-[9px] font-black tracking-wider border border-indigo-100 shrink-0">Equipe</span>
                                <span className="text-[10px] font-bold text-slate-500 italic max-w-[100px] truncate" title={item.affiliate?.name}>{item.affiliate?.name}</span>
                              </div>
                            ) : (
                              <span className="px-2 py-0.5 bg-slate-50 text-slate-500 rounded-md text-[9px] font-bold tracking-wider border border-slate-100">Própria</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <ShoppingBag size={12} className="text-slate-400 shrink-0" />
                            <p className="text-xs font-bold text-slate-600">
                              {item.order?.createdAt ? (
                                <>{new Date(item.order.createdAt).toLocaleDateString('pt-BR')} <span className="text-[10px] text-slate-400 font-normal tracking-wide">às {new Date(item.order.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span></>
                              ) : '—'}
                            </p>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-black text-slate-700">R$ {formatCurrency((item.order?.total || 0) - (item.order?.shippingCost || 0))}</td>
                        <td className="px-4 py-3">
                          <div className={`font-black ${(item.commission.platformFeeRetained || 0) > 0 && item.commission.amount <= 0 ? 'text-slate-500' : 'text-emerald-600'}`}>
                            R$ {formatCurrency(item.commission.amount)}
                          </div>
                          {(item.commission.platformFeeRetained || 0) > 0 && (
                            <div className="text-[10px] font-bold text-amber-700 mt-0.5 tabular-nums">
                              Bruto R$ {formatCurrency(item.commission.grossAmount ?? (item.commission.amount + (item.commission.platformFeeRetained || 0)))} • Custeio -R$ {formatCurrency(item.commission.platformFeeRetained || 0)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Calendar size={14} className="text-blue-500" />
                            <p className="text-xs font-black text-slate-700">{new Date(item.commission.releaseDate).toLocaleDateString('pt-BR')}</p>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {(item.commission.platformFeeRetained || 0) > 0 && item.commission.amount <= 0 ? (
                            <span className="px-3 py-1.5 rounded-full text-[9px] font-black tracking-widest bg-amber-50 text-amber-800 border border-amber-200">
                              CUSTEIO PLATAFORMA
                            </span>
                          ) : (
                            <span className={`px-4 py-1.5 rounded-full text-[9px] font-black tracking-widest ${item.commission.status === 'RELEASED' ? 'bg-green-50 text-green-700' :
                              isAvailable ? 'bg-emerald-50 text-emerald-700' :
                                'bg-orange-50 text-orange-700'
                              }`}>
                              {item.commission.status === 'RELEASED' ? 'PAGO' : isAvailable ? 'LIBERADO' : 'EM ANÁLISE'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  });
                })()}
                {mySalesHistory.length === 0 && (
                  <tr><td colSpan={6} className="py-20 text-center text-slate-300 font-black uppercase text-xs tracking-widest">Nenhuma venda registrada.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Controle de Paginação */}
          {mySalesHistory.length > 10 && (
            <div className="px-4 py-3 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between gap-4">
              <span className="text-[9px] font-black text-slate-400 tracking-widest">
                Página {salesPage} de {Math.ceil(mySalesHistory.length / 10)} ({mySalesHistory.length} registros)
              </span>
              <div className="flex gap-2">
                <button
                  disabled={salesPage === 1}
                  onClick={() => setSalesPage(prev => Math.max(1, prev - 1))}
                  className="px-3 py-1.5 bg-white border border-slate-200 text-[#002b5c] text-[9px] font-black tracking-widest rounded-xl disabled:opacity-50 active:scale-95 transition-all shadow-sm"
                >
                  Anterior
                </button>
                <button
                  disabled={salesPage >= Math.ceil(mySalesHistory.length / 10)}
                  onClick={() => setSalesPage(prev => Math.min(Math.ceil(mySalesHistory.length / 10), prev + 1))}
                  className="px-3 py-1.5 bg-white border border-slate-200 text-[#002b5c] text-[9px] font-black tracking-widest rounded-xl disabled:opacity-50 active:scale-95 transition-all shadow-sm"
                >
                  Próximo
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Aba Rede (Gestor) */}
      {activeSubTab === 'team' && (
        <div className="space-y-8 animate-in slide-in-from-bottom-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

            {/* Card de Meta Dinâmico */}
            <div className="lg:col-span-3 bg-white p-3.5 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-center space-y-2">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <Target className="text-[#002b5c]" size={15} />
                  <p className="text-[9px] font-black text-slate-400 tracking-widest">Meta Equipe ({months[filterMonth].slice(0, 3)})</p>
                </div>
                {isEditingGoal ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={tempGoal}
                      onChange={e => setTempGoal(e.target.value)}
                      className="w-24 bg-slate-50 border border-slate-200 px-2 py-1 rounded-lg font-black text-xs outline-none focus:border-[#002b5c]"
                    />
                    <button onClick={handleSaveGoal} className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-600 hover:text-white transition-all"><Check size={14} /></button>
                    <button onClick={() => setIsEditingGoal(false)} className="p-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-600 hover:text-white transition-all"><X size={14} /></button>
                  </div>
                ) : (
                  <button onClick={() => { setTempGoal(user.teamGoal?.toString() || '0'); setIsEditingGoal(true); }} className="text-blue-600 hover:underline text-[9px] font-black tracking-widest flex items-center gap-1"><Edit size={10} /> Definir Meta</button>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex justify-between items-end">
                  <h3 className="text-lg font-black text-slate-900 tracking-tight italic leading-none">R$ {formatCurrency(stats.teamTotalVolume)} <span className="text-[9px] text-slate-400 font-bold not-italic">/ R$ {formatCurrency(stats.effectiveTeamGoal || 0)}</span></h3>
                  <span className="text-[10px] font-black text-[#002b5c]">{stats.goalProgress.toFixed(0)}%</span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#002b5c] transition-all duration-1000 ease-out shadow-[0_0_15px_rgba(0,43,92,0.3)]"
                    style={{ width: `${stats.goalProgress}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {[
              { label: 'Total', count: team.length, icon: <Users size={16} />, color: 'bg-blue-50 text-blue-600', role: 'ALL' },
              { label: 'Gestores', count: team.filter(u => u.role === UserRole.MANAGER).length, icon: <Building2 size={16} />, color: 'bg-emerald-50 text-emerald-600', role: UserRole.MANAGER },
              { label: 'Afiliados', count: team.filter(u => u.role === UserRole.AFFILIATE).length, icon: <UserPlus size={16} />, color: 'bg-orange-50 text-orange-600', role: UserRole.AFFILIATE },
            ].map((stat, i) => (
              <button
                key={i}
                onClick={() => setTeamRoleFilter(stat.role as any)}
                className={`p-3 rounded-[1.25rem] border transition-all text-left flex flex-row items-center gap-3 group relative overflow-hidden ${teamRoleFilter === stat.role ? 'bg-white border-[#002b5c] shadow-md ring-1 ring-blue-50' : 'bg-white border-slate-100 hover:border-slate-300 shadow-sm'}`}
              >
                <div className={`${stat.color} w-8 h-8 rounded-xl flex-shrink-0 flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform`}>
                  {stat.icon}
                </div>
                <div className="flex flex-col text-left overflow-hidden">
                  <p className="text-[9px] font-black text-slate-400 tracking-widest leading-none truncate">{stat.label}</p>
                  <p className="text-xl font-black text-slate-900 tracking-tighter italic leading-none mt-1">{stat.count}</p>
                </div>
                {teamRoleFilter === stat.role && (
                  <div className="absolute top-2 right-2 text-[#002b5c]">
                    <CheckCircle size={12} />
                  </div>
                )}
              </button>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="p-4 border-b border-slate-50 bg-slate-50/30 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h3 className="text-lg font-black text-slate-900 italic tracking-tight">Membros da Minha Rede</h3>
                <p className="text-[10px] text-slate-400 font-medium">Acompanhe a performance de todos os níveis da sua rede.</p>
              </div>
              <div className="flex items-center gap-3 w-full md:w-auto">
                <select
                  value={teamManagerFilter}
                  onChange={(e) => setTeamManagerFilter(e.target.value)}
                  className="bg-white border border-slate-200 text-slate-700 text-[10px] font-black uppercase rounded-xl px-3 py-2 outline-none focus:border-[#002b5c] transition-all shadow-sm flex-1 md:flex-none appearance-none pr-8 cursor-pointer"
                  style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='currentColor'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E")`, backgroundSize: '0.8rem', backgroundPosition: 'right 0.8rem center', backgroundRepeat: 'no-repeat' }}
                >
                  <option value="ALL">Todos os Gestores</option>
                  {team.filter(m => m.role === UserRole.MANAGER).sort((a, b) => a.name.localeCompare(b.name)).map(m => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
                <select
                  value={teamRoleFilter}
                  onChange={(e) => setTeamRoleFilter(e.target.value)}
                  className="bg-white border border-slate-200 text-slate-700 text-[10px] font-black uppercase rounded-xl px-3 py-2 outline-none focus:border-[#002b5c] transition-all shadow-sm flex-1 md:flex-none appearance-none pr-8 cursor-pointer"
                  style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='currentColor'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E")`, backgroundSize: '0.8rem', backgroundPosition: 'right 0.8rem center', backgroundRepeat: 'no-repeat' }}
                >
                  <option value="ALL">Todas as Funções</option>
                  <option value={UserRole.MANAGER}>Gestores</option>
                  <option value={UserRole.AFFILIATE}>Afiliados</option>
                </select>
                <button
                  onClick={() => setShowAddAffiliateModal(true)}
                  className="bg-[#002b5c] text-white px-4 py-2 rounded-xl text-[9px] font-black tracking-widest flex items-center gap-2 shadow-lg hover:brightness-110 active:scale-95 transition-all"
                >
                  <UserPlus size={14} /> <span className="hidden md:inline">Adicionar Novo Afiliado</span>
                </button>
              </div>
            </div>
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-400 text-[9px] uppercase font-black tracking-widest border-b border-slate-100">
                <tr>
                  {renderSortHeader('Afiliado', 'affiliate', networkSort, setNetworkSort as any)}
                  {renderSortHeader('Código', 'code', networkSort, setNetworkSort as any)}
                  {renderSortHeader('Cargo', 'role', networkSort, setNetworkSort as any)}
                  {renderSortHeader('Gestor Direto', 'manager', networkSort, setNetworkSort as any)}
                  {renderSortHeader('Nível / Comissão', 'role', networkSort, setNetworkSort as any)}
                  {renderSortHeader('Cadastro', 'createdAt', networkSort, setNetworkSort as any)}
                  {renderSortHeader(`Volume Vendas (${months[filterMonth].slice(0, 3)})`, 'volume', networkSort, setNetworkSort as any, true)}
                  {renderSortHeader('Sua Comissão (Gerada)', 'commission', networkSort, setNetworkSort as any, true)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(() => {
                  const filteredTeam = team.filter(m =>
                    (teamRoleFilter === 'ALL' || m.role === teamRoleFilter) &&
                    (teamManagerFilter === 'ALL' || m.managerId === teamManagerFilter)
                  );
                  if (filteredTeam.length === 0) {
                    return <tr><td colSpan={7} className="py-10 text-center text-slate-300 font-black text-[10px] tracking-widest">Nenhum membro encontrado.</td></tr>;
                  }

                  const teamWithStats = filteredTeam.map(member => {
                    const memberVolume = getMemberVolume(member.id);
                    const managerCommission = commissions
                      .filter(c => c.type === 'INDIRECT' && c.userId === user.id)
                      .filter(c => {
                        const order = orders.find(o => o.id === c.orderId);
                        const orderDate = order ? new Date(order.createdAt) : null;
                        return isDownlineOf(order?.affiliateId, member.id) &&
                          orderDate?.getMonth() === filterMonth &&
                          orderDate?.getFullYear() === filterYear;
                      })
                      .reduce((acc, c) => acc + c.amount, 0);
                    return { ...member, memberVolume, managerCommission };
                  });

                  const sortedTeam = teamWithStats.sort((a, b) => {
                    let aVal: any, bVal: any;
                    switch (networkSort.column) {
                      case 'affiliate':
                        aVal = a.name.toLowerCase();
                        bVal = b.name.toLowerCase();
                        break;
                      case 'code':
                        aVal = a.affiliateCode || '';
                        bVal = b.affiliateCode || '';
                        break;
                      case 'role':
                        aVal = Object.values(UserRole).indexOf(a.role as any);
                        bVal = Object.values(UserRole).indexOf(b.role as any);
                        break;
                      case 'createdAt':
                        aVal = new Date(a.joinedAt || a.createdAt).getTime();
                        bVal = new Date(b.joinedAt || b.createdAt).getTime();
                        break;
                      case 'volume':
                        aVal = a.memberVolume;
                        bVal = b.memberVolume;
                        break;
                      case 'commission':
                        aVal = a.managerCommission;
                        bVal = b.managerCommission;
                        break;
                      default:
                        return 0;
                    }
                    if (aVal < bVal) return networkSort.direction === 'asc' ? -1 : 1;
                    if (aVal > bVal) return networkSort.direction === 'asc' ? 1 : -1;
                    return 0;
                  });

                  const startIndex = (networkPage - 1) * 10;
                  const paginatedTeam = sortedTeam.slice(startIndex, startIndex + 10);

                  return paginatedTeam.map(member => {
                    const { memberVolume, managerCommission } = member;

                    // Calcula a geração (distância) deste membro em relação ao usuário logado
                    const calcGeneration = (nodeId: string | undefined, depth: number): number => {
                      if (!nodeId || depth > 10) return -1;
                      if (nodeId === user.id) return depth;
                      const node = allUsers.find(u => u.id === nodeId);
                      if (!node || !node.managerId) return -1;
                      return calcGeneration(node.managerId, depth + 1);
                    };
                    const memberGeneration = calcGeneration(member.managerId, 1);
                    const directManagerName = allUsers.find(u => u.id === member.managerId)?.name || '—';

                    return (
                      <tr key={member.id} className="hover:bg-slate-50 transition-colors group">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-3.5">
                            <div className="w-8 h-8 bg-blue-50 text-[#002b5c] rounded-xl flex items-center justify-center font-black text-xs uppercase shadow-sm group-hover:scale-105 transition-transform">{member.name.charAt(0)}</div>
                            <div>
                              <p className="font-black text-slate-900 text-xs group-hover:text-[#002b5c] transition-colors">{member.name}</p>
                              <p className="text-[9px] font-bold text-slate-400 truncate max-w-[150px]">{member.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="bg-slate-100 px-2 py-0.5 rounded-lg w-fit text-[9px] font-mono font-black text-slate-600 tracking-widest">#{member.affiliateCode}</div>
                        </td>
                        {/* Cargo do membro */}
                        <td className="px-4 py-2.5">
                          <span className={`px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-widest ${member.role === UserRole.MANAGER
                            ? 'bg-purple-50 text-purple-600 border border-purple-100'
                            : 'bg-blue-50 text-blue-600 border border-blue-100'
                            }`}>
                            {member.role === UserRole.MANAGER ? 'Gestor' : 'Afiliado'}
                          </span>
                        </td>
                        {/* Gestor Direto: mostra quem é o gestor imediato deste membro */}
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <div className="w-5 h-5 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center font-black text-[9px] uppercase flex-shrink-0">{directManagerName.charAt(0)}</div>
                            <span className="text-[10px] font-bold text-slate-600 truncate max-w-[100px]">{directManagerName}</span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex flex-col">
                            <span className="text-[10px] font-black text-slate-700 uppercase">
                              {memberGeneration > 0 ? `${memberGeneration}ª Geração` : (member.role === UserRole.AFFILIATE ? 'Afiliado' : 'Nível ?')}
                            </span>
                            <span className="text-[9px] font-bold text-slate-400">
                              {getUserEarnedPercentage(member.id)}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-[10px] font-bold text-slate-500">{new Date(member.joinedAt).toLocaleDateString('pt-BR')}</td>
                        <td className="px-4 py-2.5 text-right">
                          <p className="text-xs font-black text-slate-900 tracking-tight italic">R$ {formatCurrency(memberVolume)}</p>
                        </td>
                        <td className="px-4 py-2.5 text-right flex items-center justify-end gap-3">
                          <p className="text-xs font-black text-indigo-600 tracking-tight italic">R$ {formatCurrency(managerCommission)}</p>
                          {onDeleteUser && (isLeader || user.role === UserRole.ADMIN) && (
                            <button
                              onClick={() => onDeleteUser(member.id)}
                              className="p-1.5 bg-red-50 text-red-500 rounded-lg hover:bg-red-500 hover:text-white transition-all shadow-sm"
                              title="Excluir Usuário"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  });
                })()}
              </tbody>
              <tfoot className="bg-slate-50/50 border-t border-slate-200">
                <tr>
                  <td colSpan={6} className="px-4 py-2.5 text-right text-[10px] font-black text-slate-500 tracking-widest">Totais (Filtrados):</td>
                  <td className="px-4 py-2.5 text-right">
                    <p className="text-xs font-black text-slate-900 tracking-tight italic">
                      R$ {formatCurrency(team.filter(m =>
                        (teamRoleFilter === 'ALL' || m.role === teamRoleFilter) &&
                        (teamManagerFilter === 'ALL' || m.managerId === teamManagerFilter)
                      ).reduce((acc, m) => acc + getMemberVolume(m.id), 0))}
                    </p>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <p className="text-xs font-black text-indigo-600 tracking-tight italic">
                      R$ {formatCurrency(team.filter(m =>
                        (teamRoleFilter === 'ALL' || m.role === teamRoleFilter) &&
                        (teamManagerFilter === 'ALL' || m.managerId === teamManagerFilter)
                      ).reduce((acc, m) => acc + commissions.filter(c => c.type === 'INDIRECT' && c.userId === user.id).filter(c => { const order = orders.find(o => o.id === c.orderId); const orderDate = order ? new Date(order.createdAt) : null; return order?.affiliateId === m.id && orderDate?.getMonth() === filterMonth && orderDate?.getFullYear() === filterYear; }).reduce((sum, c) => sum + c.amount, 0), 0))}
                    </p>
                  </td>
                </tr>
              </tfoot>
            </table>

            {/* Controle de Paginação de Rede */}
            {(() => {
              const filteredTeam = team.filter(m => teamRoleFilter === 'ALL' || m.role === teamRoleFilter);
              if (filteredTeam.length <= 10) return null;
              const totalPages = Math.ceil(filteredTeam.length / 10);
              return (
                <div className="px-4 py-3 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between gap-4">
                  <span className="text-[9px] font-black text-slate-400 tracking-widest">
                    Página {networkPage} de {totalPages} ({filteredTeam.length} membros)
                  </span>
                  <div className="flex gap-2">
                    <button
                      disabled={networkPage === 1}
                      onClick={() => setNetworkPage(prev => Math.max(1, prev - 1))}
                      className="px-3 py-1.5 bg-white border border-slate-200 text-[#002b5c] text-[9px] font-black tracking-widest rounded-xl disabled:opacity-50 active:scale-95 transition-all shadow-sm"
                    >
                      Anterior
                    </button>
                    <button
                      disabled={networkPage >= totalPages}
                      onClick={() => setNetworkPage(prev => Math.min(totalPages, prev + 1))}
                      className="px-3 py-1.5 bg-white border border-slate-200 text-[#002b5c] text-[9px] font-black tracking-widest rounded-xl disabled:opacity-50 active:scale-95 transition-all shadow-sm"
                    >
                      Próximo
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {activeSubTab === 'withdrawals' && (
        <div className="space-y-4 animate-in slide-in-from-bottom-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-white p-2.5 rounded-xl border border-slate-100 shadow-sm text-center group hover:border-emerald-100 transition-all">
              <p className="text-[8px] font-black text-slate-400 mb-0.5 tracking-widest">Total Recebido (Pago)</p>
              <h4 className="text-base font-black text-emerald-600 italic tracking-tighter">R$ {formatCurrency(stats.totalWithdrawn)}</h4>
            </div>
            <div className="bg-white p-2.5 rounded-xl border border-slate-100 shadow-sm text-center group hover:border-orange-100 transition-all">
              <p className="text-[8px] font-black text-slate-400 mb-0.5 tracking-widest">Em Processamento</p>
              <h4 className="text-base font-black text-orange-500 italic tracking-tighter">R$ {formatCurrency(stats.totalWithdrawalPending)}</h4>
            </div>
            <div className="bg-white p-2.5 rounded-xl border border-slate-100 shadow-sm text-center group hover:border-blue-100 transition-all">
              <p className="text-[8px] font-black text-slate-400 mb-0.5 tracking-widest">Saldo para Retirada</p>
              <h4 className="text-base font-black text-[#002b5c] italic tracking-tighter">R$ {formatCurrency(stats.availableBalance)}</h4>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="p-4 border-b border-slate-50 flex items-center justify-between">
              <h3 className="text-xl font-black text-slate-900 italic flex items-center gap-2"><History size={18} /> Histórico de Solicitações</h3>
              <button
                onClick={() => setShowWithdrawalModal(true)}
                disabled={stats.availableBalance < MINIMUM_WITHDRAWAL}
                className="bg-[#002b5c] disabled:opacity-50 text-white px-6 py-2 rounded-xl text-[10px] font-black uppercase shadow-lg shadow-blue-900/10 active:scale-95 transition-all"
              >
                Solicitar Saque
              </button>
            </div>
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-400 text-[9px] uppercase font-black tracking-widest border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3">Código</th>
                  <th className="px-4 py-3">Data Solicitação</th>
                  <th className="px-4 py-3">Valor Bruto</th>
                  <th className="px-4 py-3">Destino PIX</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(() => {
                  const userWithdrawals = withdrawalRequests
                    .filter(w => w.userId === user.id)
                    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

                  if (userWithdrawals.length === 0) {
                    return <tr><td colSpan={5} className="py-20 text-center text-slate-400 font-bold italic opacity-50">Nenhuma solicitação de saque realizada.</td></tr>;
                  }

                  const startIndex = (withdrawalsPage - 1) * 10;
                  const paginatedWithdrawals = userWithdrawals.slice(startIndex, startIndex + 10);

                  return paginatedWithdrawals.map(w => (
                    <tr key={w.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 font-mono text-[10px] font-black text-slate-400 flex items-center gap-2">
                        #{w.id.slice(-8)}
                        {w.declarationCommissions && w.declarationTaxes && w.declarationNoEmployment && (
                          <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-700 text-[8px] font-black rounded uppercase flex items-center gap-0.5" title="Declarações Legais Aceitas">
                            <ShieldCheck size={10} /> Legal
                          </span>
                        )}
                        {w.invoiceUrl && (
                          <a
                            href={w.invoiceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-1.5 py-0.5 bg-blue-100 text-blue-700 text-[8px] font-black rounded uppercase flex items-center gap-0.5 hover:bg-blue-200 transition-colors"
                            title="Ver Nota Fiscal"
                          >
                            <ReceiptText size={10} /> NF
                          </a>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs font-black text-slate-800">{new Date(w.createdAt).toLocaleDateString('pt-BR')}</p>
                        <p className="text-[9px] font-bold text-slate-400">{new Date(w.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
                      </td>
                      <td className="px-4 py-3 font-black text-[#002b5c] italic">R$ {formatCurrency(w.amount)}</td>
                      <td className="px-4 py-3 text-xs font-bold text-slate-700 truncate max-w-[180px]">
                        {w.pixKey?.startsWith('PAGAMENTO_PEDIDO_') ? (
                          w.status === 'REJECTED' ? (
                            <span className="text-rose-600 flex items-center gap-1.5 font-black tracking-tight text-[10px]" title={w.rejectReason || 'Saldo Devolvido à Carteira'}>
                              <RotateCcw size={12} /> Saldo Devolvido
                            </span>
                          ) : (
                            <span className="text-emerald-600 flex items-center gap-1.5 font-black tracking-tight text-[10px]">
                              <Wallet size={12} /> Saldo Usado na Loja
                            </span>
                          )
                        ) : (
                          w.pixKey
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className={`px-4 py-1.5 rounded-full text-[9px] font-black tracking-widest ${w.pixKey?.startsWith('PAGAMENTO_PEDIDO_')
                          ? (w.status === 'REJECTED' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700')
                          : w.status === 'APPROVED' ? 'bg-green-50 text-green-700' :
                            w.status === 'PENDING' ? 'bg-orange-50 text-orange-700' :
                              'bg-red-50 text-red-700'
                          }`}>
                          {w.pixKey?.startsWith('PAGAMENTO_PEDIDO_')
                            ? (w.status === 'REJECTED' ? 'ESTORNADO / DEVOLVIDO' : 'ABATIDO NO PEDIDO')
                            : w.status === 'APPROVED' ? 'EFETUADO' :
                              w.status === 'PENDING' ? 'PROCESSANDO' : 'NEGADO'}
                        </span>
                      </td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>

            {/* Controle de Paginação */}
            {(() => {
              const totalWithdrawals = withdrawalRequests.filter(w => w.userId === user.id).length;
              if (totalWithdrawals <= 10) return null;
              const totalPages = Math.ceil(totalWithdrawals / 10);
              return (
                <div className="px-4 py-3 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between gap-4">
                  <span className="text-[9px] font-black text-slate-400 tracking-widest">
                    Página {withdrawalsPage} de {totalPages} ({totalWithdrawals} saques)
                  </span>
                  <div className="flex gap-2">
                    <button
                      disabled={withdrawalsPage === 1}
                      onClick={() => setWithdrawalsPage(prev => Math.max(1, prev - 1))}
                      className="px-3 py-1.5 bg-white border border-slate-200 text-[#002b5c] text-[9px] font-black tracking-widest rounded-xl disabled:opacity-50 active:scale-95 transition-all shadow-sm"
                    >
                      Anterior
                    </button>
                    <button
                      disabled={withdrawalsPage >= totalPages}
                      onClick={() => setWithdrawalsPage(prev => Math.min(totalPages, prev + 1))}
                      className="px-3 py-1.5 bg-white border border-slate-200 text-[#002b5c] text-[9px] font-black tracking-widest rounded-xl disabled:opacity-50 active:scale-95 transition-all shadow-sm"
                    >
                      Próximo
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Minhas Compras (Pessoal) */}
      {activeSubTab === 'purchases' && (
        <div className="grid grid-cols-1 gap-6 animate-in slide-in-from-bottom-4">
          {myPurchases.length === 0 ? (
            <div className="bg-white py-20 rounded-[2.5rem] border border-slate-200 text-center space-y-4 shadow-sm">
              <ShoppingBag size={48} className="mx-auto text-slate-200" strokeWidth={1.5} />
              <p className="text-sm font-black text-slate-400 tracking-[0.2em]">Nenhum pedido pessoal encontrado</p>
              <button onClick={onGoToStore} className="bg-[#002b5c] text-white px-10 py-4 rounded-2xl font-black text-[10px] tracking-widest shadow-xl hover:brightness-110 transition-all">Começar a Comprar</button>
            </div>
          ) : (
            myPurchases.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map((order) => {
              const statusInfo = getStatusInfoInternal(order);
              return (
                <div key={order.id} className="bg-white rounded-[2.5rem] border border-slate-200 overflow-hidden shadow-sm hover:shadow-md transition-all group">
                  <div className="p-8 md:p-10">
                    <div className="flex flex-wrap items-center justify-between gap-6 mb-8 pb-8 border-b border-slate-50">
                      <div className="flex items-center gap-5">
                        <div className="w-14 h-14 bg-blue-50 text-[#002b5c] rounded-2xl flex items-center justify-center shadow-inner border border-blue-100">
                          <Package size={24} />
                        </div>
                        <div className="space-y-1">
                          <h3 className="text-xl font-black text-slate-900 tracking-tighter italic leading-none">PEDIDO #{order.id.slice(-6).toUpperCase()}</h3>
                          <p className="text-[10px] font-bold text-slate-400 tracking-widest">{new Date(order.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className={`flex items-center gap-2 px-5 py-2 rounded-full border border-slate-100 ${statusInfo.color.replace('text-', 'bg-').replace('600', '50/30')}`}>
                          {statusInfo.icon}
                          <span className={`text-[10px] font-black tracking-widest ${statusInfo.color}`}>{statusInfo.label}</span>
                        </div>
                        <div className="text-right">
                          <p className="text-[9px] font-black text-slate-300 uppercase leading-none mb-1">Total</p>
                          <p className="text-2xl font-black text-[#002b5c] italic tracking-tighter leading-none">
                            R$ {formatCurrency(Math.max(order.total, (order.total || 0) + Number(order.payment_data?.commissionBalanceUsed || 0)))}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                      <div className="lg:col-span-8 space-y-8">
                        <div className="flex flex-wrap gap-3">
                          {order.items.map((item, idx) => {
                            const p = products.find(prod => prod.id === item.productId);
                            return (
                              <div key={idx} className="flex items-center gap-4 bg-slate-50/50 pr-6 rounded-2xl border border-slate-100/50 hover:bg-white hover:shadow-sm transition-all group/item">
                                <img src={p?.images[0]} className="w-12 h-12 bg-white rounded-xl object-contain p-2 border border-slate-100 group-hover/item:scale-105 transition-transform" />
                                <div className="min-w-0">
                                  <p className="text-[11px] font-black text-slate-800 mb-0.5">{p?.name}</p>
                                  <p className="text-[9px] font-bold text-slate-400 tracking-tight">{item.quantity}x {item.selectedSize || 'PADRÃO'}</p>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {(order.trackingCode || order.labelId) && (
                          <div className="bg-slate-50 p-8 rounded-3xl border border-slate-100 space-y-6">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 text-[#002b5c]">
                                <Truck size={16} />
                                <span className="text-[11px] font-black uppercase tracking-[0.2em]">Logística de Entrega</span>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="text-[11px] font-black text-slate-600 bg-white px-4 py-2 rounded-xl border border-slate-100 shadow-sm">
                                  {order.trackingCode || 'AGUARDANDO POSTAGEM'}
                                </span>
                                {order.labelId && (
                                  <button onClick={() => handleSyncTrackingInternal(order)} disabled={isSyncing === order.id} className="p-2.5 bg-white border border-slate-200 text-slate-400 rounded-xl hover:text-blue-600 hover:border-blue-200 hover:shadow-sm transition-all">
                                    {isSyncing === order.id ? <Clock className="animate-spin" size={14} /> : <Globe size={14} />}
                                  </button>
                                )}
                              </div>
                            </div>
                            {order.trackingHistory ? (
                              <div className="space-y-4 pl-2 mt-4">
                                {order.trackingHistory.map((event, idx) => (
                                  <div key={idx} className="flex gap-4 relative group">
                                    {(idx < order.trackingHistory!.length - 1) && <div className="absolute left-1.5 top-5 w-px h-[calc(100%+8px)] bg-slate-200 group-hover:bg-blue-200 transition-colors" />}
                                    <div className={`w-3.5 h-3.5 rounded-full mt-1 shrink-0 border-2 border-white relative z-10 ${idx === 0 ? 'bg-blue-500 shadow-md shadow-blue-100 ring-4 ring-blue-50' : 'bg-slate-300'}`} />
                                    <div className="min-w-0 bg-white p-4 rounded-2xl border border-slate-100 w-full hover:border-blue-100 hover:shadow-sm transition-all">
                                      <div className="flex items-center justify-between mb-1.5 gap-2">
                                        <p className={`text-[11px] font-black tracking-widest leading-none ${idx === 0 ? 'text-blue-600' : 'text-slate-500'}`}>{event.status}</p>
                                        <span className="text-[9px] font-bold text-slate-400 bg-slate-50 px-2 py-1 rounded-md shrink-0">{event.date}</span>
                                      </div>
                                      <p className="text-[11px] text-slate-500 font-medium leading-relaxed">{event.description}</p>
                                      {event.location && <p className="text-[9px] font-bold text-slate-400 uppercase mt-2 flex items-center gap-1"><MapPin size={10} /> {event.location}</p>}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="flex items-center gap-4 py-2 opacity-50">
                                <div className="w-3 h-3 rounded-full bg-slate-300" />
                                <p className="text-[10px] font-black text-slate-400 tracking-widest italic">Aguardando registro no transportador...</p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-50 pt-8 lg:pt-0 lg:pl-10 space-y-8">
                        <div className="space-y-2">
                          <p className="text-[10px] font-black text-slate-300 tracking-widest flex items-center gap-2 mb-2"><MapPin size={12} /> ENDEREÇO DE ENTREGA</p>
                          {order.shippingAddress ? (
                            <div className="text-[12px] font-bold text-slate-600 leading-normal bg-slate-50/50 p-4 rounded-2xl border border-slate-100">
                              <p className="truncate italic">{order.shippingAddress.street}, {order.shippingAddress.number}</p>
                              <p className="text-slate-400">{order.shippingAddress.zipCode} • {order.shippingAddress.city}/{order.shippingAddress.state}</p>
                            </div>
                          ) : (
                            <p className="text-[10px] italic text-slate-300 uppercase">Não informado pelo sistema</p>
                          )}
                        </div>

                        <div className="bg-slate-50 p-6 rounded-3xl space-y-4">
                          <div className="flex justify-between items-center text-[10px] font-black tracking-widest">
                            <span className="text-slate-400">PAGAMENTO</span>
                            <span className="text-[#002b5c]">
                              {(() => {
                                const rawMethod = String(order.paymentMethod || (order as any).payment_method || '').toUpperCase();
                                const balanceUsed = order.payment_data?.commissionBalanceUsed;
                                const isBalance = rawMethod === 'COMMISSION_BALANCE' || rawMethod === 'SALDO' || (balanceUsed && balanceUsed > 0 && (!order.paymentMethod || (order.paymentMethod === 'MERCADO_PAGO' && (!order.paymentId || order.total === 0))));
                                const hasPartBalance = balanceUsed && balanceUsed > 0;

                                let label = rawMethod === 'PIX' ? 'PIX' :
                                  rawMethod === 'CARD_PIX' ? 'Cartão + Pix' :
                                    rawMethod === 'CARD_CARD' ? '2 Cartões' :
                                      (rawMethod === 'MERCADO_PAGO' || rawMethod === 'CARD') ? 'Cartão' :
                                        rawMethod === 'BOLETO' ? 'Boleto' :
                                          isBalance ? 'Saldo de Comissões' : order.paymentMethod || '---';

                                if (isBalance) {
                                  return (
                                    <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg shadow-sm">
                                      <Wallet size={10} /> Saldo de Comissões
                                    </span>
                                  );
                                }

                                if (hasPartBalance) {
                                  return (
                                    <span className="inline-flex items-center gap-1">
                                      <span>{label}</span>
                                      <span className="px-1.5 py-0.2 text-[8px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                                        + Saldo
                                      </span>
                                    </span>
                                  );
                                }
                                return label;
                              })()}
                            </span>
                          </div>
                          {order.payment_data?.commissionBalanceUsed && order.payment_data.commissionBalanceUsed > 0 && (
                            <div className="flex justify-between items-center text-emerald-700 font-bold bg-emerald-50 border border-emerald-100 px-3 py-2 rounded-xl">
                              <span className="text-[9px] uppercase flex items-center gap-1.5">
                                <Wallet size={11} /> Saldo de Comissões
                              </span>
                              <span className="text-[10px] tracking-tighter">R$ {formatCurrency(order.payment_data.commissionBalanceUsed)}</span>
                            </div>
                          )}
                          {order.total > 0 && order.payment_data?.commissionBalanceUsed && order.payment_data.commissionBalanceUsed > 0 && (
                            <div className="flex justify-between items-center text-[#002b5c] font-bold bg-blue-50 border border-blue-100 px-3 py-2 rounded-xl">
                              <span className="text-[9px] uppercase flex items-center gap-1.5">
                                <CreditCard size={11} /> Pago via {order.paymentMethod === 'PIX' ? 'PIX' : order.paymentMethod === 'CARD_PIX' ? 'Cartão + Pix' : order.paymentMethod === 'CARD_CARD' ? '2 Cartões' : 'Cartão'}
                              </span>
                              <span className="text-[10px] tracking-tighter">R$ {formatCurrency(order.total)}</span>
                            </div>
                          )}
                          {Array.isArray(order.payment_data?.splitPayments) && order.payment_data.splitPayments.length > 0 && (
                            <div className="space-y-1.5">
                              {order.payment_data.splitPayments.map((sp: any, idx: number) => {
                                const st = String(sp.status || 'pending').toLowerCase();
                                const stLabel = st === 'approved' ? 'Aprovado' : st === 'refunded' ? 'Estornado' : (st === 'rejected' || st === 'cancelled') ? 'Cancelado' : 'Pendente';
                                return (
                                  <div key={idx} className="flex justify-between items-center text-[#002b5c] font-bold bg-white border border-slate-200 px-3 py-1.5 rounded-xl text-[9px]">
                                    <span className="uppercase">
                                      Parte {sp.index || idx + 1}: {sp.method === 'PIX' ? 'PIX' : `Cartão${sp.installments > 1 ? ` (${sp.installments}x)` : ''}`} • {stLabel}
                                    </span>
                                    <span className="font-black">R$ {formatCurrency(Number(sp.amount || 0))}</span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                          <div className="flex justify-between items-center text-[10px] font-black tracking-widest border-t border-slate-200 pt-4">
                            <span className="text-slate-400">FRETE</span>
                            <span className="text-[#002b5c]">R$ {formatCurrency(order.shippingCost || 0)}</span>
                          </div>
                        </div>

                        {order.status === OrderStatus.PENDING && (
                          <div className="space-y-4 animate-in fade-in duration-500">
                            {pixData && showPaymentSelector === order.id && tempPaymentMethod === PaymentMethod.PIX && (
                              <div className="bg-blue-50 border border-blue-100 p-8 rounded-3xl flex flex-col items-center gap-5 shadow-inner">
                                <img src={pixData.qrCodeUrl} alt="QR Pix" className="w-44 h-44 rounded-2xl shadow-xl border-4 border-white p-2 bg-white" />
                                <PixTimer createdAt={pixData.createdAt || order.createdAt} />
                                <button
                                  onClick={() => {
                                    navigator.clipboard.writeText(pixData.payload);
                                    setSuccessMessage("Código copiado!");
                                    setTimeout(() => setSuccessMessage(null), 3000);
                                  }}
                                  className="flex items-center gap-2 text-[10px] font-black text-blue-600 tracking-widest hover:brightness-90 active:scale-95 transition-all"
                                >
                                  <Copy size={16} /> COPIAR CÓDIGO PIX
                                </button>
                                <p className="text-[10px] font-black text-blue-400 tracking-widest animate-pulse mt-2">
                                  Este código expira em 60 minutos
                                </p>
                              </div>
                            )}



                            {!showPaymentSelector || showPaymentSelector !== order.id ? (
                              <button
                                onClick={() => {
                                  setShowPaymentSelector(order.id);
                                  setTempPaymentMethod(order.paymentMethod);
                                  if (order.paymentMethod === PaymentMethod.PIX) {
                                    handlePayOrder(order, PaymentMethod.PIX);
                                  }
                                }}
                                className="w-full bg-[#009ee3] text-white py-5 rounded-2xl font-black text-[10px] tracking-[0.2em] shadow-xl hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-3"
                              >
                                <CreditCard size={18} /> PAGAR AGORA
                              </button>
                            ) : (
                              <div className="space-y-3">
                                <div className="flex gap-2">
                                  {[
                                    { type: PaymentMethod.MERCADO_PAGO, icon: <CreditCard size={14} />, label: 'CARTÃO' },
                                    { type: PaymentMethod.PIX, icon: <Zap size={14} />, label: 'PIX' },
                                  ].map((m) => (
                                    <button key={m.type} onClick={() => { setTempPaymentMethod(m.type); setPixData(null); }} className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border-2 transition-all transition-all ${tempPaymentMethod === m.type ? 'border-[#002b5c] bg-blue-50 text-[#002b5c]' : 'border-slate-100 text-slate-400 hover:bg-slate-50'}`}>
                                      {m.icon} <span className="text-[10px] font-black uppercase">{m.label}</span>
                                    </button>
                                  ))}
                                </div>

                                {tempPaymentMethod === PaymentMethod.MERCADO_PAGO && (
                                  <div className="space-y-4 pt-4 border-t border-slate-100 animate-in fade-in slide-in-from-top-2">
                                    <div className="space-y-1 mb-4">
                                      <label className="text-[8px] font-black text-slate-400 ml-1">Selecionar Cartão</label>
                                      <select value={selectedCardId} onChange={e => setSelectedCardId(e.target.value)} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none">
                                        <option value="new">NOVO CARTÃO DE CRÉDITO</option>
                                        {savedCards.map(c => <option key={c.id} value={c.id}>{c.brand.toUpperCase()} •••• {c.lastFour}</option>)}
                                      </select>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                      {selectedCardId === 'new' && (
                                        <>
                                          <div className="space-y-1">
                                            <label className="text-[8px] font-black text-slate-400 ml-1">Número do Cartão</label>
                                            <input
                                              value={cardData.number}
                                              onChange={e => setCardData({ ...cardData, number: e.target.value })}
                                              placeholder="0000 0000 0000 0000"
                                              className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs"
                                            />
                                          </div>
                                          <div className="space-y-1">
                                            <label className="text-[8px] font-black text-slate-400 ml-1">Nome no Cartão</label>
                                            <input
                                              value={cardData.name}
                                              onChange={e => setCardData({ ...cardData, name: e.target.value })}
                                              className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs uppercase"
                                            />
                                          </div>
                                          <div className="space-y-1">
                                            <label className="text-[8px] font-black text-slate-400 ml-1">Validade (MM/AA)</label>
                                            <input
                                              value={cardData.expiry}
                                              onChange={e => setCardData({ ...cardData, expiry: e.target.value })}
                                              placeholder="MM/AA"
                                              className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs"
                                            />
                                          </div>
                                        </>
                                      )}
                                      <div className="space-y-1">
                                        <label className="text-[8px] font-black text-slate-400 ml-1">CVV</label>
                                        <input
                                          value={cardData.cvv}
                                          onChange={e => setCardData({ ...cardData, cvv: e.target.value })}
                                          maxLength={4}
                                          className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs"
                                        />
                                      </div>
                                    </div>

                                    {installmentOptions.length > 0 && (
                                      <div className="space-y-1">
                                        <label className="text-[8px] font-black text-slate-400 ml-1">Parcelas</label>
                                        <select
                                          value={installments}
                                          onChange={(e) => setInstallments(Number(e.target.value))}
                                          className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs"
                                        >
                                          {installmentOptions.map((opt) => (
                                            <option key={opt.installments} value={opt.installments}>
                                              {opt.recommended_message}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    )}

                                    {isFetchingInstallments && (
                                      <div className="flex items-center gap-2 py-1">
                                        <div className="w-3 h-3 border-2 border-[#002b5c] border-t-transparent rounded-full animate-spin"></div>
                                        <span className="text-[8px] font-black text-slate-400">Buscando parcelas...</span>
                                      </div>
                                    )}

                                    {selectedCardId === 'new' && (
                                      <div className="flex items-center gap-2 px-1">
                                        <input
                                          type="checkbox"
                                          id={`saveCardAdmin-${order.id}`}
                                          checked={shouldSaveCard}
                                          onChange={e => setShouldSaveCard(e.target.checked)}
                                        />
                                        <label htmlFor={`saveCardAdmin-${order.id}`} className="text-[9px] font-black text-slate-400 tracking-widest">Salvar para próximas compras</label>
                                      </div>
                                    )}
                                  </div>
                                )}
                                <button onClick={() => handlePayOrder(order, tempPaymentMethod || undefined)} disabled={isPaying === order.id} className="w-full bg-[#002b5c] text-white py-5 rounded-2xl font-black text-[10px] tracking-[0.2em] shadow-xl hover:brightness-125 transition-all flex items-center justify-center gap-3">
                                  {isPaying === order.id ? <Clock className="animate-spin" size={18} /> : (tempPaymentMethod === PaymentMethod.PIX ? 'GERAR CÓDIGO PIX' : 'FINALIZAR PAGAMENTO')}
                                </button>
                                <button onClick={() => setShowPaymentSelector(null)} className="w-full py-2 text-[9px] font-black text-slate-300 uppercase tracking-[0.3em] hover:text-slate-500">CANCELAR</button>
                              </div>
                            )}
                          </div>
                        )}

                        {order.status === OrderStatus.APPROVED && (
                          <button onClick={() => { setReviewOrder(order); setSelectedProductId(order.items[0]?.productId || ''); }} className="w-full py-5 bg-amber-50 text-amber-600 rounded-2xl font-black text-[10px] tracking-[0.2em] border border-amber-100 hover:bg-amber-600 hover:text-white transition-all flex items-center justify-center gap-3 shadow-lg shadow-amber-900/5">
                            <Star size={18} /> AVALIAR COMPRA
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Perfil */}
      {activeSubTab === 'marketing-kits' && (
        <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-500">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-purple-50 text-purple-600 rounded-xl flex items-center justify-center shadow-inner">
              <Package size={20} />
            </div>
            <div>
              <h2 className="text-xl font-black text-slate-900 tracking-tighter uppercase italic">Kits & Lançamentos</h2>
              <p className="text-xs font-medium text-slate-500">Produtos exclusivos e ofertas de lançamento para apoiar suas vendas</p>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {marketingKitsAndLaunches.map(product => {
              const isSoldOut = product.sizes?.[0] ? isVariationSoldOut(product, product.sizes[0]) : false;
              return (
                <div key={product.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col items-center text-center">
                  {product.images?.[0] ? (
                    <img src={product.images[0]} alt={product.name} className={`w-32 h-32 object-contain mb-3 ${isSoldOut ? 'opacity-60 grayscale-[30%]' : ''}`} />
                  ) : (
                    <div className="w-32 h-32 bg-slate-50 rounded-xl mb-3 flex items-center justify-center text-slate-300">
                      <Package size={32} />
                    </div>
                  )}
                  {product.isOneTimePurchase && (
                    <div className="bg-purple-100 text-purple-700 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full mb-2">
                      Oferta Única
                    </div>
                  )}
                  <h3 className="text-sm font-black text-[#002b5c] line-clamp-2 leading-tight mb-2">{product.name}</h3>
                  <p className="text-xs text-slate-500 mb-4 line-clamp-2">{product.description}</p>
                  <div className="mt-auto w-full">
                    <div className="text-lg font-black text-slate-900 mb-3">
                      R$ {(product.price || 0).toFixed(2).replace('.', ',')}
                    </div>
                    <button
                      disabled={isSoldOut}
                      onClick={() => !isSoldOut && onAddToCart && onAddToCart(product, 1)}
                      className={`w-full py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-colors ${isSoldOut
                          ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                          : 'bg-[#002b5c] text-white hover:bg-blue-900 shadow-md active:scale-95'
                        }`}
                    >
                      {isSoldOut ? 'Esgotado' : 'Comprar Agora'}
                    </button>
                  </div>
                </div>
              );
            })}
            {marketingKitsAndLaunches.length === 0 && (
              <div className="col-span-full py-12 text-center text-slate-400">
                <Package size={48} className="mx-auto mb-3 opacity-20" />
                <p className="font-medium text-sm">Nenhum kit ou lançamento disponível no momento.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {activeSubTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-in slide-in-from-bottom-4 duration-500">
          <div className="bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-sm text-center h-fit">
            <div className="w-24 h-24 bg-blue-50 text-[#002b5c] rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-inner"><UserIcon size={48} /></div>
            <h3 className="text-2xl font-black text-slate-900 tracking-tight italic">{user.name}</h3>
            <p className="text-[10px] font-black tracking-widest text-[#002b5c] bg-blue-50 px-3 py-1 rounded-full w-fit mx-auto mt-4">
              {user.role === UserRole.ADMIN ? 'Administrador' :
                user.role === UserRole.MANAGER ? 'Gestor' :
                  user.role === UserRole.AFFILIATE ? 'Afiliado' :
                    'Cliente'}
            </p>

            <div className="mt-10 pt-10 border-t border-slate-100 text-left space-y-6">
              <div className="flex items-center gap-4">
                <Mail size={18} className="text-slate-300" />
                <div>
                  <p className="text-[9px] font-black text-slate-400">E-mail de Acesso</p>
                  <p className="text-sm font-bold text-slate-700">{user.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <Calendar size={18} className="text-slate-300" />
                <div>
                  <p className="text-[9px] font-black text-slate-400">Membro desde</p>
                  <p className="text-sm font-bold text-slate-700">{new Date(user.joinedAt).toLocaleDateString('pt-BR')}</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <Fingerprint size={18} className="text-slate-300" />
                <div>
                  <p className="text-[9px] font-black text-slate-400">Seu Código de Afiliado</p>
                  <p className="text-sm font-black text-[#002b5c] tracking-widest">{user.affiliateCode}</p>
                </div>
              </div>
            </div>
            <button onClick={() => setIsEditing(!isEditing)} className="w-full mt-10 bg-[#002b5c] text-white py-4 rounded-2xl font-black text-[10px] tracking-[0.2em] shadow-xl hover:brightness-110 transition-all flex items-center justify-center gap-2">
              {isEditing ? <X size={16} /> : <Edit size={16} />} {isEditing ? 'Cancelar Edição' : 'Editar Dados'}
            </button>

            {onDeleteUser && (
              <button
                type="button"
                onClick={() => {
                  setDeactivateError(null);
                  setDeactivatePixKey(user.bankAccount?.pixKey || '');
                  setShowDeactivateModal(true);
                }}
                className="w-full mt-3 bg-red-50 text-red-600 border border-red-200 py-3.5 rounded-2xl font-black text-[10px] tracking-[0.15em] hover:bg-red-100 transition-all flex items-center justify-center gap-2 shadow-sm"
              >
                <AlertCircle size={14} /> Solicitar Desativação de Acesso
              </button>
            )}
          </div>

          <div className="lg:col-span-2 space-y-8">
            <div className="bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-10">
              <div className="flex items-center gap-3 border-b border-slate-50 pb-6 text-[#002b5c]"><MapPin size={22} /><h4 className="text-sm font-black tracking-widest">Localização e Endereço</h4></div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 tracking-widest">CEP</label>
                  <p className="text-lg font-black text-slate-900 italic tracking-tight">{user.address?.zipCode}</p>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 tracking-widest">Cidade</label>
                  <p className="text-lg font-black text-slate-900 italic tracking-tight">{user.address?.city} - {user.address?.state}</p>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 tracking-widest">Rua / Logradouro</label>
                  {isEditing ? (
                    <input value={editForm.address?.street} onChange={e => setEditForm({ ...editForm, address: { ...editForm.address!, street: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 p-3 rounded-xl font-bold" />
                  ) : (
                    <p className="text-lg font-black text-slate-900 italic tracking-tight">{user.address?.street || '---'}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 tracking-widest">Número</label>
                  {isEditing ? (
                    <input value={editForm.address?.number} onChange={e => setEditForm({ ...editForm, address: { ...editForm.address!, number: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 p-3 rounded-xl font-bold" />
                  ) : (
                    <p className="text-lg font-black text-slate-900 italic tracking-tight">{user.address?.number || '---'}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-[#050b1d] p-10 rounded-[2.5rem] text-white shadow-2xl space-y-8 border border-white/5 relative overflow-hidden">
              <Landmark className="absolute -right-10 -bottom-10 opacity-5" size={240} />
              <div className="flex items-center gap-3 border-b border-white/10 pb-6 text-blue-400"><Banknote size={22} /><h4 className="text-sm font-black tracking-widest">Dados p/ Liquidação de Comissões (Bancários ou PIX)</h4></div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 relative z-10">
                <div className="space-y-1 md:col-span-2">
                  <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Chave PIX</label>
                  {isEditing ? (
                    <input placeholder="CPF, E-mail, Celular ou Chave Aleatória" value={editForm.bankAccount?.pixKey || ''} onChange={e => setEditForm({ ...editForm, bankAccount: { bankName: editForm.bankAccount?.bankName || '', agency: editForm.bankAccount?.agency || '', account: editForm.bankAccount?.account || '', pixKey: e.target.value } })} className="w-full bg-white/5 border border-white/10 p-3 rounded-xl font-bold text-white" />
                  ) : (
                    <p className="text-lg font-black text-blue-400 italic tracking-tight">{user.bankAccount?.pixKey || 'CHAVE NÃO CONFIGURADA'}</p>
                  )}
                </div>
                <div className="space-y-1 md:col-span-2">
                  <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Banco</label>
                  {isEditing ? (
                    <BankSelect
                      value={editForm.bankAccount?.bankName || ''}
                      onChange={bankName => setEditForm({ ...editForm, bankAccount: { bankName, agency: editForm.bankAccount?.agency || '', account: editForm.bankAccount?.account || '', pixKey: editForm.bankAccount?.pixKey || '' } })}
                      selectClassName="w-full bg-[#0b1530] border border-white/10 p-3 rounded-xl font-bold text-white outline-none focus:border-blue-400"
                      inputClassName="w-full bg-white/5 border border-white/10 p-3 rounded-xl font-bold text-white outline-none focus:border-blue-400"
                    />
                  ) : (
                    <p className="text-base font-black text-white/90 tracking-tight">{user.bankAccount?.bankName || '---'}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Agência</label>
                  {isEditing ? (
                    <input placeholder="0001" value={editForm.bankAccount?.agency || ''} onChange={e => setEditForm({ ...editForm, bankAccount: { bankName: editForm.bankAccount?.bankName || '', agency: e.target.value, account: editForm.bankAccount?.account || '', pixKey: editForm.bankAccount?.pixKey || '' } })} className="w-full bg-white/5 border border-white/10 p-3 rounded-xl font-bold text-white" />
                  ) : (
                    <p className="text-base font-black text-white/90 tracking-tight">{user.bankAccount?.agency || '---'}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Conta</label>
                  {isEditing ? (
                    <input placeholder="12345-6" value={editForm.bankAccount?.account || ''} onChange={e => setEditForm({ ...editForm, bankAccount: { bankName: editForm.bankAccount?.bankName || '', agency: editForm.bankAccount?.agency || '', account: e.target.value, pixKey: editForm.bankAccount?.pixKey || '' } })} className="w-full bg-white/5 border border-white/10 p-3 rounded-xl font-bold text-white" />
                  ) : (
                    <p className="text-base font-black text-white/90 tracking-tight">{user.bankAccount?.account || '---'}</p>
                  )}
                </div>
              </div>
              {isEditing && (
                <div className="pt-4 relative z-10">
                  <button onClick={handleSaveProfile} className="bg-emerald-500 text-white px-10 py-4 rounded-2xl font-black text-[10px] tracking-[0.2em] shadow-xl hover:brightness-110 transition-all flex items-center justify-center gap-2"><Save size={16} /> Salvar Alterações</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Conteúdo de Convites */}
      {activeSubTab === 'invites' && (
        <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-500">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-5">
              <div>
                <h3 className="text-lg font-black text-slate-900 tracking-tight italic flex items-center gap-2">
                  <Link2 className="text-[#002b5c]" size={18} /> Links de Convite Único
                </h3>
                <p className="text-[10px] font-bold text-slate-400 tracking-widest mt-1">
                  Gere links seguros de uso único para pré-cadastro de parceiros.
                </p>
              </div>
              <button
                onClick={handleGenerateLink}
                disabled={isGeneratingLink}
                className="bg-[#002b5c] text-white px-4 py-2 rounded-xl text-[10px] font-black tracking-widest flex items-center justify-center gap-2 shadow-xl shadow-blue-900/10 hover:brightness-110 transition-all disabled:opacity-50 whitespace-nowrap w-full md:w-auto"
              >
                {isGeneratingLink ? <Clock className="animate-spin" size={14} /> : <Plus size={14} />}
                Gerar Novo Link Único
              </button>
            </div>

            <div className="space-y-3">
              {invitationLinks.length === 0 ? (
                <div className="py-10 text-center border-2 border-dashed border-slate-100 rounded-2xl">
                  <Link2 size={32} className="mx-auto text-slate-200 mb-2" />
                  <p className="text-xs font-bold text-slate-400 tracking-widest">Nenhum convite gerado</p>
                  <p className="text-[9px] text-slate-400 mt-1">Clique no botão acima para criar o seu primeiro link de convite.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 text-[9px] font-black tracking-widest text-slate-400">
                        <th className="pb-2.5 pl-3">Status</th>
                        <th className="pb-2.5">Link Exclusivo</th>
                        <th className="pb-2.5">Data de Criação</th>
                        <th className="pb-2.5 pr-3">Utilizado por</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {invitationLinks.map((link) => {
                        const url = `${window.location.origin}?token=${link.code}`;
                        return (
                          <tr key={link.id} className={`hover:bg-slate-50/50 transition-colors ${link.used ? 'opacity-70' : ''}`}>
                            <td className="py-2.5 pl-3">
                              <div className={`inline-flex px-2 py-0.5 rounded-full text-[8px] font-black tracking-widest items-center gap-1 ${link.used ? 'bg-slate-200 text-slate-500' : 'bg-emerald-100 text-emerald-700'}`}>
                                {link.used ? <CheckCircle size={10} /> : <Zap size={10} />}
                                {link.used ? 'Utilizado' : 'Disponível'}
                              </div>
                            </td>
                            <td className="py-2.5">
                              <div className="flex items-center gap-2 max-w-md bg-slate-50 p-1.5 pr-2 rounded-lg border border-slate-100/80">
                                <code className="text-[10px] font-mono font-bold text-[#002b5c] truncate flex-1 pl-1">{url}</code>
                                {!link.used && (
                                  <button
                                    onClick={() => {
                                      navigator.clipboard.writeText(url);
                                      setCopyFeedback(link.id);
                                      setTimeout(() => setCopyFeedback(null), 2000);
                                    }}
                                    className="p-1 bg-white rounded border border-slate-200 text-slate-400 hover:text-[#5c56e9] transition-colors"
                                    title="Copiar Link"
                                  >
                                    {copyFeedback === link.id ? <Check size={10} className="text-emerald-500" /> : <Copy size={10} />}
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5">
                              <span className="text-[10px] font-bold text-slate-500">
                                {new Date(link.created_at).toLocaleDateString('pt-BR')}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3">
                              {link.used && link.used_by_email ? (
                                <div className="flex items-center gap-1">
                                  <Users size={10} className="text-slate-400" />
                                  <span className="text-[10px] font-bold text-slate-600">{link.used_by_email}</span>
                                </div>
                              ) : (
                                <span className="text-[10px] font-medium text-slate-300">-</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Conteúdo de Links de Produtos */}
      {activeSubTab === 'product-links' && (() => {
        // Obter categorias únicas
        const availableProducts = products.filter(product => product.is_enabled !== false && product.id !== 'p_kit_adesao' && !product.isAdhesionKit && !product.isMarketingKit);
        const linkCategories = categories.filter(category =>
          category.is_enabled !== false && availableProducts.some(product => product.categoryId === category.id)
        );

        // Filtrar produtos
        const filteredProducts = selectedLinkCategory === 'Todos'
          ? availableProducts
          : availableProducts.filter(product => product.categoryId === selectedLinkCategory);

        return (
          <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-500">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
              <div>
                <h3 className="text-lg font-black text-slate-900 tracking-tight italic flex items-center gap-2 mb-2">
                  <Link2 className="text-[#002b5c]" size={18} /> Links de Divulgação de Produtos
                </h3>
                <p className="text-xs text-slate-400 font-bold tracking-widest">
                  Copie links de produtos específicos com seu código de afiliado para divulgar e receber comissão.
                </p>
              </div>

              {/* Abas de Categorias */}
              <div className="flex gap-1.5 border-b border-slate-100 pb-3 overflow-x-auto scrollbar-hide">
                {['Todos', ...linkCategories.map(category => category.id)].map(categoryId => {
                  const categoryName = categoryId === 'Todos'
                    ? 'Todos'
                    : linkCategories.find(category => category.id === categoryId)?.name || 'Geral';

                  return (
                    <button
                      key={categoryId}
                      onClick={() => setSelectedLinkCategory(categoryId)}
                      className={`px-4 py-2 rounded-xl text-[10px] font-black tracking-wider transition-all whitespace-nowrap ${selectedLinkCategory === categoryId
                        ? 'bg-[#002b5c] text-white shadow-md'
                        : 'text-slate-400 bg-slate-50 hover:bg-slate-100'
                        }`}
                    >
                      {categoryName}
                    </button>
                  );
                })}
              </div>

              {/* Lista de Produtos */}
              <div className="divide-y divide-slate-100">
                {filteredProducts.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-xs font-bold tracking-widest">
                    Nenhum produto encontrado nesta categoria
                  </div>
                ) : (
                  filteredProducts.map((product) => {
                    const hasSizes = product.sizes && product.sizes.length > 0;

                    return (
                      <div key={product.id} className="py-4 first:pt-0 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-4 text-left">
                        {/* Info Produto */}
                        <div className="flex items-center gap-4 flex-1 min-w-0">
                          {product.images && product.images[0] ? (
                            <img src={product.images[0]} alt={product.name} className="w-14 h-14 object-contain bg-slate-50 rounded-xl border border-slate-100 p-1 flex-shrink-0" />
                          ) : (
                            <div className="w-14 h-14 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-center text-slate-300 flex-shrink-0">
                              <ShoppingBag size={20} />
                            </div>
                          )}
                          <div className="min-w-0">
                            <h4 className="text-sm font-black text-slate-800 tracking-tight">{product.name}</h4>
                            <p className="text-[9px] text-slate-400 font-black tracking-widest mt-0.5">
                              {categories.find(category => category.id === product.categoryId)?.name || 'Geral'}
                            </p>
                            {!hasSizes && (
                              <p className="text-xs font-black text-[#0fa87f] mt-1">
                                R$ {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Ações / Tamanhos */}
                        <div className="flex-shrink-0 md:max-w-md w-full md:w-auto">
                          {hasSizes ? (
                            <div className="flex flex-wrap gap-2">
                              {product.sizes!.map((size, idx) => {
                                const sizePrice = product.sizePrices?.[idx] || product.price;
                                const sizeUrl = `${window.location.origin}/?p=${product.id}&size=${encodeURIComponent(size)}&ref=${user.affiliateCode}`;
                                const isCopied = copyFeedback === `${product.id}-${size}`;

                                return (
                                  <div key={size} className="flex items-center justify-between gap-3 bg-slate-50 p-2 rounded-xl border border-slate-100/80 min-w-[140px]">
                                    <div className="text-left leading-none">
                                      <span className="text-[9px] font-black text-slate-700 uppercase">{size}</span>
                                      <span className="text-[8px] font-bold text-slate-400 block mt-0.5">R$ {sizePrice.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                                    </div>
                                    <button
                                      onClick={() => {
                                        navigator.clipboard.writeText(sizeUrl);
                                        setCopyFeedback(`${product.id}-${size}`);
                                        setTimeout(() => setCopyFeedback(null), 2000);
                                      }}
                                      className={`px-2.5 py-1.5 rounded-lg text-[8px] font-black tracking-wider flex items-center gap-1 transition-all ${isCopied
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                                        }`}
                                    >
                                      {isCopied ? <Check size={8} /> : <Copy size={8} />}
                                      {isCopied ? 'Copiado' : 'Copiar'}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div>
                              {(() => {
                                const productUrl = `${window.location.origin}/?p=${product.id}&ref=${user.affiliateCode}`;
                                const isCopied = copyFeedback === product.id;

                                return (
                                  <button
                                    onClick={() => {
                                      navigator.clipboard.writeText(productUrl);
                                      setCopyFeedback(product.id);
                                      setTimeout(() => setCopyFeedback(null), 2000);
                                    }}
                                    className={`w-full md:w-auto px-5 py-2.5 rounded-xl text-[9px] font-black tracking-widest flex items-center justify-center gap-2 transition-all ${isCopied
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-[#002b5c] text-white hover:brightness-110 shadow-md'
                                      }`}
                                  >
                                    {isCopied ? <Check size={10} /> : <Copy size={10} />}
                                    {isCopied ? 'Link Copiado!' : 'Copiar Link de Divulgação'}
                                  </button>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal de Avaliação para Parceiros */}
      {reviewOrder && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[110] flex items-center justify-center p-4 animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-lg rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
            <div className="p-8 space-y-8">
              <div className="flex justify-between items-start">
                <div className="space-y-1">
                  <h3 className="text-2xl font-black text-slate-900 tracking-tighter italic leading-none">Avaliar Produto</h3>
                  <p className="text-[10px] font-black text-slate-400 tracking-widest">Parceiro, sua opinião é muito importante!</p>
                </div>
                <button onClick={() => setReviewOrder(null)} className="p-2 hover:bg-slate-50 rounded-xl transition-colors"><X size={20} className="text-slate-400" /></button>
              </div>

              <form onSubmit={handleReviewSubmitInternal} className="space-y-8 text-left">
                <div className="space-y-3">
                  <label className="text-[10px] font-black text-slate-400 tracking-widest block ml-1">Produto da Compra</label>
                  <select
                    value={selectedProductId}
                    onChange={e => setSelectedProductId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-100 p-4 rounded-2xl font-bold outline-none appearance-none cursor-pointer"
                  >
                    {reviewOrder.items.map(item => {
                      const p = products.find(prod => prod.id === item.productId);
                      return <option key={item.productId} value={item.productId}>{p?.name}</option>;
                    })}
                  </select>
                </div>

                <div className="space-y-3">
                  <label className="text-[10px] font-black text-slate-400 tracking-widest block ml-1">Sua Nota</label>
                  <div className="flex gap-4 items-center bg-slate-50 p-6 rounded-2xl border border-slate-100">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        type="button"
                        key={s}
                        onClick={() => setRating(s)}
                        className="transition-transform active:scale-90"
                      >
                        <Star size={32} className={s <= rating ? 'text-amber-400' : 'text-slate-200'} fill={s <= rating ? 'currentColor' : 'none'} strokeWidth={1.5} />
                      </button>
                    ))}
                    <span className="ml-auto text-sm font-black text-[#002b5c]">{rating}/5</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="text-[10px] font-black text-slate-400 tracking-widest block ml-1">Comentário Técnico/Pessoal</label>
                  <textarea
                    required
                    value={reviewContent}
                    onChange={e => setReviewContent(e.target.value)}
                    placeholder="Sua experiência real com este produto."
                    className="w-full bg-slate-50 border border-slate-100 p-6 rounded-2xl font-bold outline-none min-h-[120px] resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingReview}
                  className="w-full bg-[#002b5c] text-white py-6 rounded-2xl font-black uppercase text-xs tracking-widest flex items-center justify-center gap-3 shadow-xl hover:brightness-110 transition-all disabled:opacity-50"
                >
                  {isSubmittingReview ? <Clock className="animate-spin" size={18} /> : (
                    <>
                      <CheckCircle size={18} />
                      Enviar Depoimento de Parceiro
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div >
  );
};

export default DashboardView;

