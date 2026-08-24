
import React, { useState, useMemo } from 'react';
import { User, Order, OrderStatus, Category, Commission, Product, UserRole, CommissionTier, SiteCustomization, Coupon, UserAddress, Testimonial, AffiliateRequest, WithdrawalRequest, LogisticsConfig, TrackingEvent, PaymentConfig, BlingConfig, BlingOrderQueue, Campaign } from '../types';
import {
  Users, TrendingUp, XCircle, DollarSign, Settings, LayoutGrid, Trash2, PlusCircle,
  LayoutList, Package, Edit, X, Trophy, Wallet, CheckCircle, Ticket,
  ShoppingBag, Droplets, Palette, Calculator, Search, ExternalLink,
  Calendar, Fingerprint, Mail, User as UserIcon, Image as ImageIcon,
  Tag, Info, List as ListIcon, ChevronLeft, MapPin, Landmark, Building2,
  Save, Briefcase, Sparkles, Percent, Hash, Plus, Layers, Check, AlertTriangle, AlertCircle,
  Upload, MessageSquare, Star, Phone, UserCheck, Ruler, Scale, Box as BoxIcon,
  ChevronRight, Filter, Ban, Banknote, ClipboardList, ArrowRight, UserPlus, FileText, Truck, Receipt,
  Link2, Eye, EyeOff, Globe, Printer, Clock, CreditCard, Copy, Database, RefreshCw, ArrowLeft, ShieldCheck, ChevronDown, Zap, Send, History, Activity, Megaphone, Menu, Crown, Award,
  Bell, MessageCircle, Target, PlayCircle, ToggleLeft, ToggleRight, ChevronUp, Pencil
} from 'lucide-react';
import { calculateFreight, emitShippingLabel, syncTrackingInfo } from '../src/services/superfrete';
import { supabase } from '../src/lib/supabase';
import { compressImage } from '../src/utils/imageUtils';
import { Alert } from '../components/Alert';
import { contractService } from '../src/services/contractService';
import { DEFAULT_HOME_COMERCIAL_CONFIG, HomeComercialConfig } from './HomeComercialView';
import { AdminAnalytics } from './AdminAnalytics';
import { AdminCampaigns } from './AdminCampaigns';
import { OrderCampaignBadge } from '../components/OrderCampaignBadge';
import {
  WhatsAppConfig, NotificationRule, NotificationLog,
  getWhatsAppConfig, saveWhatsAppConfig,
  getNotificationRules, createNotificationRule, updateNotificationRule,
  deleteNotificationRule, toggleNotificationRule,
  runNotificationRule, getNotificationLogs,
} from '../src/services/whatsapp';
import { PerformanceTab } from './PerformanceTab';


interface AdminViewProps {
  users: User[];
  onAddUser: (user: User) => void;
  onUpdateUser: (id: string, updates: Partial<User>) => void;
  orders: Order[];
  commissions: Commission[];
  onUpdateCommission: (id: string, updates: Partial<Commission>) => void;
  categories: Category[];
  products: Product[];
  coupons: Coupon[];
  onUpdateCoupons: (coupons: Coupon[]) => void;
  testimonials: Testimonial[];
  onUpdateTestimonials: (testimonials: Testimonial[]) => void;
  onAddProduct: (product: Product) => void;
  onDeleteProduct: (id: string) => void;
  onUpdateProduct: (product: Product) => void;
  onUpdateCategories: (categories: Category[]) => void;
  onUpdateTestimonialStatus?: (id: string, status: 'PENDING' | 'APPROVED' | 'REJECTED') => void;
  rules: any;
  onUpdateRules: (rules: any) => void;
  onUpdateOrderStatus: (id: string, status: OrderStatus) => void;
  tiers: CommissionTier[];
  onUpdateTiers: (tiers: CommissionTier[]) => void;
  globalPaymentDays: number;
  onUpdateGlobalPaymentDays: (days: number) => void;
  customization: SiteCustomization;
  campaigns?: Campaign[];
  onUpdateCustomization: (config: SiteCustomization) => void;
  affiliateRequests: AffiliateRequest[];
  onApproveAffiliate: (id: string) => void;
  onRejectAffiliate: (id: string) => void;
  withdrawalRequests: WithdrawalRequest[];
  onApproveWithdrawal: (id: string) => void;
  onRejectWithdrawal: (id: string) => void;
  logisticsConfig: LogisticsConfig;
  onUpdateLogistics: (config: LogisticsConfig) => void;
  onUpdateOrder: (id: string, updates: Partial<Order>) => void;
  paymentConfig: PaymentConfig;
  onUpdatePaymentConfig: (config: PaymentConfig) => void;
  onDeleteUser?: (id: string) => void;
  onLoadUsers?: () => void;
  blingConfig: BlingConfig;
  onUpdateBlingConfig: (config: BlingConfig) => void;
  blingQueue: BlingOrderQueue[];
  onRefreshBlingQueue: () => void;
  onReprocessBlingOrder: (id: string) => void;
  onForceSyncBling: () => void;
  currentUser: User | null;
  onWithdrawalRequest: (req: WithdrawalRequest) => Promise<void>;
}

const getTrackingUrl = (code: string, carrier?: string, serviceId?: number) => {
  if (!code) return null;
  const cleanCode = code.trim();
  let c = carrier?.toLowerCase() || '';

  // Use service ID to determine carrier if carrier name is empty/generic
  if (!c && serviceId) {
    if (serviceId === 1 || serviceId === 2 || serviceId === 17) {
      c = 'correios';
    } else if (serviceId === 3 || serviceId === 4) {
      c = 'jadlog';
    } else if (serviceId === 31) {
      c = 'loggi';
    }
  }

  // Auto-detect carrier if empty
  if (!c) {
    if (/^[a-zA-Z]{2}\d{9}[a-zA-Z]{2}$/.test(cleanCode) || cleanCode.toUpperCase().endsWith('BR')) {
      c = 'correios';
    } else if (/^\d{9,14}$/.test(cleanCode)) {
      c = 'jadlog';
    } else if (cleanCode.toLowerCase().startsWith('lgi')) {
      c = 'loggi';
    }
  }

  if (c.includes('correios')) return `https://www.linkcorreios.com.br/${cleanCode}`;
  if (c.includes('loggi')) return `https://app.loggi.com/rastreador/${cleanCode}`;
  if (c.includes('jadlog')) return `https://www.jadlog.com.br/siteInstitucional/tracking.jad?cte=${cleanCode}`;
  return `https://www.google.com/search?q=rastreio+${cleanCode}`;
};

const getDisplayTrackingHistory = (order: Order): TrackingEvent[] => {
  if (!order) return [];

  const history = order.trackingHistory ? [...order.trackingHistory] : [];

  // Se o status principal for DELIVERED, mas não há evento de entrega no histórico:
  const hasDeliveredEvent = history.some(h =>
    h.status.toLowerCase().includes('entregue') ||
    h.status.toLowerCase().includes('delivered')
  );

  if (order.status === OrderStatus.DELIVERED && !hasDeliveredEvent) {
    history.unshift({
      status: 'DELIVERED',
      description: 'Objeto entregue ao destinatário.',
      date: new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
      location: order.shippingAddress ? `${order.shippingAddress.city}/${order.shippingAddress.state}` : 'Destino'
    });
  }

  // Se o status principal for CANCELLED, mas não há evento de cancelamento no histórico:
  const hasCancelledEvent = history.some(h =>
    h.status.toLowerCase().includes('cancelado') ||
    h.status.toLowerCase().includes('cancelled') ||
    h.status.toLowerCase().includes('canceled')
  );

  if (order.status === OrderStatus.CANCELLED && !hasCancelledEvent) {
    history.unshift({
      status: 'CANCELLED',
      description: 'Envio cancelado ou devolvido.',
      date: new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
      location: 'Logística'
    });
  }

  // Se o histórico estiver vazio mas temos um código de rastreio, criamos um evento de postagem como base
  if (history.length === 0 && order.trackingCode) {
    history.push({
      status: 'POSTED',
      description: 'Etiqueta de envio gerada e objeto postado.',
      date: new Date(order.createdAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
      location: order.shippingAddress ? `${order.shippingAddress.city}/${order.shippingAddress.state}` : 'Origem'
    });
  }

  return history;
};

const AdminView: React.FC<AdminViewProps> = ({
  users, onAddUser, onUpdateUser, orders, commissions, onUpdateCommission, categories, products,
  coupons, onUpdateCoupons, testimonials, onUpdateTestimonials, onUpdateTestimonialStatus, onAddProduct, onDeleteProduct, onUpdateProduct,
  onUpdateCategories, rules, onUpdateRules, onUpdateOrderStatus, tiers,
  onUpdateTiers, globalPaymentDays, onUpdateGlobalPaymentDays, customization,
  onUpdateCustomization, affiliateRequests, onApproveAffiliate, onRejectAffiliate,
  withdrawalRequests, onApproveWithdrawal, onRejectWithdrawal, logisticsConfig, onUpdateLogistics, onUpdateOrder,
  paymentConfig, onUpdatePaymentConfig, onDeleteUser, onLoadUsers,
  blingConfig, onUpdateBlingConfig, blingQueue, onRefreshBlingQueue,
  onReprocessBlingOrder, onForceSyncBling,
  currentUser, onWithdrawalRequest, campaigns
}) => {
  const [activeTab, setActiveTab] = useState<'orders' | 'products' | 'categories' | 'users' | 'config' | 'payments' | 'coupons' | 'testimonials' | 'affiliations' | 'withdrawals' | 'bling' | 'finance' | 'contracts' | 'home-comercial' | 'analytics' | 'campaigns' | 'performance'>('orders');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Filtros de Pedidos
  const [orderSearchTerm, setOrderSearchTerm] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'ALL'>('ALL');
  const [orderCampaignFilter, setOrderCampaignFilter] = useState<string>('ALL');

  // Filtro de Afiliações
  const [affiliateFilter, setAffiliateFilter] = useState<'ALL' | 'PENDING_PAYMENT' | 'PENDING'>('ALL');
  const [orderDateStart, setOrderDateStart] = useState('');
  const [orderDateEnd, setOrderDateEnd] = useState('');
  const [orderMonthFilter, setOrderMonthFilter] = useState('');
  const [selectedOrderForView, setSelectedOrderForView] = useState<Order | null>(null);
  const [orderViewTab, setOrderViewTab] = useState<'logistics' | 'items' | 'buyer' | 'payment'>('logistics');
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
  const [isBulkGeneratingLabels, setIsBulkGeneratingLabels] = useState(false);
  // Stores the orderId currently being generated to disable only that row's button
  const [generatingLabelOrderId, setGeneratingLabelOrderId] = useState<string | null>(null);
  // Keep legacy alias for backward compat with detail modal
  const isGeneratingLabel = generatingLabelOrderId !== null;

  // Background sync tracking states
  const syncedOrdersRef = React.useRef<Set<string>>(new Set());
  const [backgroundSyncCount, setBackgroundSyncCount] = useState(0);
  const [isBackgroundSyncing, setIsBackgroundSyncing] = useState(false);

  // Estados para Usuários
  const [showUserForm, setShowUserForm] = useState(false);
  const [showOrderFilters, setShowOrderFilters] = useState(false);
  const [showUserFilters, setShowUserFilters] = useState(false);
  const [showProductFilters, setShowProductFilters] = useState(false);
  const [showCommissionFilters, setShowCommissionFilters] = useState(false);
  const [showCouponFilters, setShowCouponFilters] = useState(false);
  const [showWithdrawalFilters, setShowWithdrawalFilters] = useState(false);
  const [withdrawalRequesterFilter, setWithdrawalRequesterFilter] = useState('');
  const [withdrawalStatusFilter, setWithdrawalStatusFilter] = useState('ALL');
  const [orderAffiliateFilter, setOrderAffiliateFilter] = useState('ALL');
  const [orderManagerFilter, setOrderManagerFilter] = useState('ALL');

  // Transferência de equipe na edição ou exclusão de usuário
  const [editTeamTransferManagerId, setEditTeamTransferManagerId] = useState('');
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [deletingUserTeamTransferManagerId, setDeletingUserTeamTransferManagerId] = useState('');


  const deletingUserTeam = useMemo(() => {
    if (!deletingUser) return [];
    return users.filter(u => u.managerId === deletingUser.id && !u.deletedAt);
  }, [deletingUser, users]);

  const handleDeleteUserClick = (user: User) => {
    const hasTeam = users.some(u => u.managerId === user.id && !u.deletedAt);
    if (hasTeam) {
      setDeletingUser(user);
      setDeletingUserTeamTransferManagerId('');
    } else {
      if (confirm('Deseja realmente desativar este usuário?')) {
        onDeleteUser(user.id);
      }
    }
  };

  const confirmDeleteUser = async () => {
    if (!deletingUser) return;
    if (deletingUserTeam.length > 0 && !deletingUserTeamTransferManagerId) {
      alert('Selecione o gestor que assumirá a equipe.');
      return;
    }
    
    if (deletingUserTeamTransferManagerId) {
      for (const member of deletingUserTeam) {
        await onUpdateUser(member.id, { managerId: deletingUserTeamTransferManagerId });
      }
    }
    
    await onDeleteUser(deletingUser.id);
    setDeletingUser(null);
  };

  // Estados para Home Comercial CMS
  const [homeVersions, setHomeVersions] = useState<any[]>([]);
  const [homeConfig, setHomeConfig] = useState<HomeComercialConfig>(JSON.parse(JSON.stringify(DEFAULT_HOME_COMERCIAL_CONFIG)));
  const [newVersionName, setNewVersionName] = useState('');
  const [isLoadingHome, setIsLoadingHome] = useState(false);
  const [activeHomeSubTab, setActiveHomeSubTab] = useState<string>('banners');

  const loadHomeVersions = async () => {
    setIsLoadingHome(true);
    try {
      const { data, error } = await supabase
        .from('home_comercial_versions')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setHomeVersions(data || []);

      const cleanConfig = (cfg: any) => {
        if (cfg?.benefits?.items) {
          cfg.benefits.items = cfg.benefits.items.filter((item: any) => item.id !== "5" && item.title !== "Rende até 200 litros");
        }
        return cfg;
      };

      const active = data?.find((v: any) => v.is_active);
      if (active) {
        setHomeConfig(cleanConfig(active.config));
      } else if (data && data.length > 0) {
        setHomeConfig(cleanConfig(data[0].config));
      } else {
        setHomeConfig(JSON.parse(JSON.stringify(DEFAULT_HOME_COMERCIAL_CONFIG)));
      }
    } catch (err) {
      console.error('Erro ao carregar versões da Home Comercial:', err);
    } finally {
      setIsLoadingHome(false);
    }
  };

  const handleSaveHomeVersion = async () => {
    if (!newVersionName.trim()) {
      alert('Por favor, informe um nome para a nova versão.');
      return;
    }
    setIsLoadingHome(true);
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      const rawAuthId = authUser?.id || currentUser?.auth_id || null;
      const isValidUuid = (uuid: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid);
      const finalAuthId = rawAuthId && isValidUuid(rawAuthId) ? rawAuthId : null;

      const payload = {
        name: newVersionName,
        config: homeConfig,
        is_active: false,
        created_by: finalAuthId
      };
      const { error } = await supabase
        .from('home_comercial_versions')
        .insert(payload);
      if (error) throw error;
      setNewVersionName('');
      alert('Nova versão/rascunho salva com sucesso!');
      await loadHomeVersions();
    } catch (err) {
      console.error('Erro ao salvar versão da Home:', err);
      alert('Erro ao salvar versão da Home.');
    } finally {
      setIsLoadingHome(false);
    }
  };

  const handleActivateHomeVersion = async (versionId: string) => {
    setIsLoadingHome(true);
    try {
      // 1. Inativar todas
      await supabase
        .from('home_comercial_versions')
        .update({ is_active: false })
        .neq('id', versionId);

      // 2. Ativar a selecionada
      const { error } = await supabase
        .from('home_comercial_versions')
        .update({ is_active: true })
        .eq('id', versionId);
      if (error) throw error;

      alert('Versão da Home Comercial ativada com sucesso!');
      await loadHomeVersions();
    } catch (err) {
      console.error('Erro ao ativar versão da Home:', err);
      alert('Erro ao ativar versão da Home.');
    } finally {
      setIsLoadingHome(false);
    }
  };

  const handleDeleteHomeVersion = async (versionId: string) => {
    if (!confirm('Deseja realmente excluir esta versão da Home Comercial?')) return;
    setIsLoadingHome(true);
    try {
      const { error } = await supabase
        .from('home_comercial_versions')
        .delete()
        .eq('id', versionId);
      if (error) throw error;
      alert('Versão excluída com sucesso!');
      await loadHomeVersions();
    } catch (err) {
      console.error('Erro ao excluir versão da Home:', err);
      alert('Erro ao excluir versão da Home.');
    } finally {
      setIsLoadingHome(false);
    }
  };

  const handleSaveHomeSection = async (sectionName: string) => {
    setIsLoadingHome(true);
    try {
      const activeVersion = homeVersions.find((v: any) => v.is_active) || homeVersions[0];

      if (activeVersion) {
        const { error } = await supabase
          .from('home_comercial_versions')
          .update({ config: homeConfig })
          .eq('id', activeVersion.id);
        if (error) throw error;
        alert(`Alterações da seção "${sectionName}" salvas com sucesso na versão "${activeVersion.name}"!`);
      } else {
        const { data: { user: authUser } } = await supabase.auth.getUser();
        const rawAuthId = authUser?.id || currentUser?.auth_id || null;
        const isValidUuid = (uuid: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid);
        const finalAuthId = rawAuthId && isValidUuid(rawAuthId) ? rawAuthId : null;

        const payload = {
          name: 'Versão Inicial Autosalva',
          config: homeConfig,
          is_active: true,
          created_by: finalAuthId
        };
        const { error } = await supabase
          .from('home_comercial_versions')
          .insert(payload);
        if (error) throw error;
        alert(`Seção "${sectionName}" salva como nova versão inicial!`);
      }
      await loadHomeVersions();
    } catch (err: any) {
      console.error('Erro ao salvar seção da Home:', err);
      alert('Erro ao salvar seção da Home: ' + (err?.message || err?.details || JSON.stringify(err)));
    } finally {
      setIsLoadingHome(false);
    }
  };

  const handleHomeMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>, pathPrefix: string, onUploadSuccess: (url: string) => void) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const sanitized = file.name
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-zA-Z0-9._-]/g, '_');
        const fileName = `${pathPrefix}_${Date.now()}_${sanitized}`;
        const { data, error } = await supabase.storage
          .from('onbio-images')
          .upload(`home-comercial/${pathPrefix}/${fileName}`, file, { contentType: file.type });
        if (error) throw error;
        const { data: { publicUrl } } = supabase.storage
          .from('onbio-images')
          .getPublicUrl(data.path);
        onUploadSuccess(publicUrl);
        setSuccessMessage('Mídia carregada com sucesso!');
        setTimeout(() => setSuccessMessage(null), 3000);
      } catch (err) {
        console.error('Error uploading home media:', err);
        setErrorMessage('Erro ao carregar mídia.');
        setTimeout(() => setErrorMessage(null), 3000);
      }
    }
  };

  React.useEffect(() => {
    if (activeTab === 'home-comercial') {
      loadHomeVersions();
    }
  }, [activeTab]);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  const editUserTeam = useMemo(() => {
    if (!editingUser) return [];
    return users.filter(u => u.managerId === editingUser.id && !u.deletedAt);
  }, [editingUser, users]);
  const [transferTeamModal, setTransferTeamModal] = useState<{managerId: string, managerName: string} | null>(null);
  const [transferTeamNewManager, setTransferTeamNewManager] = useState<string>('');
  const [isTransferringTeam, setIsTransferringTeam] = useState(false);
  const [userFormTab, setUserFormTab] = useState<'ident' | 'address' | 'bank'>('ident');
  const [userForm, setUserForm] = useState<Partial<User>>({
    name: '', email: '', role: UserRole.CUSTOMER, cpf: '', gender: '', birthDate: '', phone: '',
    affiliateCode: '', managerId: '',
    address: { street: '', number: '', zipCode: '', neighborhood: '', city: '', state: '' },
    bankAccount: { bankName: '', agency: '', account: '', pixKey: '' }
  });

  // Estados para Categorias
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDesc, setNewCategoryDesc] = useState('');
  const [newCategoryDiscount, setNewCategoryDiscount] = useState('0');
  const [newCategoryOrder, setNewCategoryOrder] = useState('0');
  const [newCategoryIsFeatured, setNewCategoryIsFeatured] = useState(false);
  const [newCategoryIsEnabled, setNewCategoryIsEnabled] = useState(true);
  const [newCategoryBannerUrl, setNewCategoryBannerUrl] = useState('');
  const [newCategoryBannerUrlMobile, setNewCategoryBannerUrlMobile] = useState('');
  const [newCategoryInfoImageUrl, setNewCategoryInfoImageUrl] = useState('');
  const [newCategoryInfoImageUrlMobile, setNewCategoryInfoImageUrlMobile] = useState('');
  const [newCategorySubCategories, setNewCategorySubCategories] = useState<SubCategory[]>([]);
  const [newCategoryVideos, setNewCategoryVideos] = useState<any[]>([]);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [showCategoryForm, setShowCategoryForm] = useState(false);

  // Estados para Produtos
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productFormTab, setProductFormTab] = useState<'info' | 'tech' | 'sizes'>('info');
  const [productForm, setProductForm] = useState({
    name: '', sku: '', ncm: '', cfop: '', cstCsosn: '', description: '', usageInstructions: '', importantInfo: '', includedItems: '', price: '', categoryId: '', subCategoryId: '', images: [] as string[], stock: '',
    sizes: [] as string[], sizePrices: [] as string[],
    weight: '', width: '', height: '', length: '',
    variationDimensions: {} as { [key: string]: { weight: number, height: number, width: number, length: number } },
    variationSkus: {} as { [key: string]: string },
    variationImages: {} as { [key: string]: string },
    fragranceIcon: '',
    is_enabled: true,
    showFragrance: true
  });

  // Estados para Cupons
  const [showCouponForm, setShowCouponForm] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [couponSearchTerm, setCouponSearchTerm] = useState('');
  const [couponsPage, setCouponsPage] = useState(1);
  const [couponForm, setCouponForm] = useState({
    code: '',
    type: 'PERCENT' as 'PERCENT' | 'FIXED',
    value: '',
    minOrderValue: '',
    expiryDate: '',
    isFreeShipping: false,
    startDate: '',
    endDate: '',
    startTime: '',
    endTime: '',
    isSingleUse: false,
    isActive: true
  });

  // Estados para Depoimentos
  const [showTestimonialForm, setShowTestimonialForm] = useState(false);
  const [editingTestimonial, setEditingTestimonial] = useState<Testimonial | null>(null);
  const [testimonialForm, setTestimonialForm] = useState({
    name: '', role: '', content: '', rating: 5, avatar: ''
  });

  // Estados para Tiers
  const [showTierForm, setShowTierForm] = useState(false);
  const [editingTier, setEditingTier] = useState<CommissionTier | null>(null);
  const [tierForm, setTierForm] = useState({
    name: '', minSales: '', managerBonusPercentage: ''
  });

  const [generatingContractUserId, setGeneratingContractUserId] = useState<string | null>(null);

  const handleGenerateContractToken = async (userId: string) => {
    try {
      setGeneratingContractUserId(userId);
      const result = await contractService.generateToken(userId);

      // Build the URL
      const baseUrl = window.location.origin;
      const contractUrl = `${baseUrl}?contract_token=${result.token}`;

      await navigator.clipboard.writeText(contractUrl);
      setSuccessMessage('Link do contrato copiado para o clipboard!');
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err: any) {
      console.error('Erro ao gerar token de contrato:', err);
      setErrorMessage('Erro ao gerar token: ' + err.message);
      setTimeout(() => setErrorMessage(null), 5000);
    } finally {
      setGeneratingContractUserId(null);
    }
  };

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  React.useEffect(() => {
    const hasRecentOrders = orders.some(o => (Date.now() - new Date(o.createdAt).getTime()) < 20000);
    if (!hasRecentOrders) return;

    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [orders]);

  const [selectedCommissionIds, setSelectedCommissionIds] = useState<Set<string>>(new Set());

  const [searchTerm, setSearchTerm] = useState('');
  const [productStatusFilter, setProductStatusFilter] = useState('ALL');
  const [productCategoryFilter, setProductCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'RELEASED' | 'BLOCKED'>('PENDING');
  const [dateFilterStart, setDateFilterStart] = useState<string>('');
  const [dateFilterEnd, setDateFilterEnd] = useState<string>('');
  // Estados para Usuários
  const [userRoleFilter, setUserRoleFilter] = useState<UserRole | 'ALL'>('ALL');
  const [showDeletionRequests, setShowDeletionRequests] = useState(false);
  const [userManagerFilter, setUserManagerFilter] = useState('ALL');
  const [userCityFilter, setUserCityFilter] = useState('');
  const [userStateFilter, setUserStateFilter] = useState('');

  // Estados para Usuários
  const [withdrawalCycleFilter, setWithdrawalCycleFilter] = useState<'ALL' | '15' | '30'>('ALL');

  // Novos filtros para Comissões
  const [commissionAffiliateSearch, setCommissionAffiliateSearch] = useState('');
  const [commissionManagerFilter, setCommissionManagerFilter] = useState('ALL');
  const [commissionMonthFilter, setCommissionMonthFilter] = useState('');

  // Estados para Paginação
  const ITEMS_PER_PAGE = 10;
  const [usersPage, setUsersPage] = useState(1);
  const [commissionsPage, setCommissionsPage] = useState(1);

  // Estados para Gestão de Contratos
  const [contracts, setContracts] = useState<any[]>([]);
  const [showContractForm, setShowContractForm] = useState(false);
  const [newContract, setNewContract] = useState({ version: '', content: '', target_role: 'ALL' });
  const [previewContract, setPreviewContract] = useState<any | null>(null);

  const loadContracts = async () => {
    try {
      const { data, error } = await supabase
        .from('contracts')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setContracts(data || []);
    } catch (err: any) {
      console.error('Erro ao carregar contratos:', err);
    }
  };

  const handleCreateContract = async (publishNow: boolean) => {
    if (!newContract.version || !newContract.content) {
      alert('Preencha os campos obrigatórios.');
      return;
    }

    try {
      const targetRoleVal = newContract.target_role === 'ALL' ? null : newContract.target_role;

      // If publishing, deactivate all other active contracts of the same target_role
      if (publishNow) {
        const query = supabase.from('contracts').update({ is_active: false }).eq('is_active', true);
        if (targetRoleVal === null) {
          await query.is('target_role', null);
        } else {
          await query.eq('target_role', targetRoleVal);
        }
      }

      let hashHex = '';

      // Robust check for WebCrypto API (available in HTTPS or localhost)
      const cryptoObj = typeof window !== 'undefined' ? (window.crypto || (window as any).msCrypto) : null;
      const subtle = cryptoObj?.subtle || (cryptoObj as any)?.webkitSubtle;

      if (subtle && typeof subtle.digest === 'function') {
        try {
          // Generate a simple hash (for UI verification)
          const encoder = new TextEncoder();
          const data = encoder.encode(newContract.content);
          const hashBuffer = await subtle.digest('SHA-256', data);
          const hashArray = Array.from(new Uint8Array(hashBuffer));
          hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        } catch (e) {
          console.warn('[Contract] WebCrypto digest failed, using fallback:', e);
          const h = newContract.content.split('').reduce((a, b) => {
            const h = ((a << 5) - a) + b.charCodeAt(0);
            return h & h;
          }, 0);
          hashHex = 'fb_' + Math.abs(h).toString(16) + '_' + Date.now().toString(16);
        }
      } else {
        // Fallback para ambientes HTTP/Inseguros ou navegadores sem suporte
        let h = 0;
        const str = newContract.content || '';
        for (let i = 0; i < str.length; i++) {
          h = Math.imul(31, h) + str.charCodeAt(i) | 0;
        }
        hashHex = 'fb_' + Math.abs(h).toString(16) + '_' + Date.now().toString(16);
      }

      const { error } = await supabase.from('contracts').insert({
        version: newContract.version,
        content: newContract.content,
        content_hash: hashHex,
        is_active: publishNow,
        target_role: targetRoleVal
      });

      if (error) throw error;

      setSuccessMessage(publishNow ? 'Contrato publicado com sucesso!' : 'Rascunho salvo com sucesso!');
      setTimeout(() => setSuccessMessage(null), 5000);
      setShowContractForm(false);
      setNewContract({ version: '', content: '', target_role: 'ALL' });
      loadContracts();
    } catch (err: any) {
      alert('Erro ao salvar contrato: ' + err.message);
    }
  };

  const handlePublishContract = async (contractId: string, targetRole: string | null) => {
    if (!window.confirm('Publicar este contrato? Todos os usuários com este cargo deverão re-aceitar os termos.')) return;
    try {
      const query = supabase.from('contracts').update({ is_active: false }).eq('is_active', true);
      if (targetRole === null) {
        await query.is('target_role', null);
      } else {
        await query.eq('target_role', targetRole);
      }
      
      const { error } = await supabase.from('contracts').update({ is_active: true }).eq('id', contractId);
      if (error) throw error;
      setSuccessMessage('Contrato publicado com sucesso!');
      setTimeout(() => setSuccessMessage(null), 5000);
      loadContracts();
    } catch (err: any) {
      alert('Erro ao publicar contrato: ' + err.message);
    }
  };

  const handleDeleteContract = async (contractId: string) => {
    if (!window.confirm('Excluir este rascunho permanentemente?')) return;
    try {
      const { error } = await supabase.from('contracts').delete().eq('id', contractId);
      if (error) throw error;
      loadContracts();
    } catch (err: any) {
      alert('Erro ao excluir: ' + err.message);
    }
  };
  const [withdrawalsPage, setWithdrawalsPage] = useState(1);
  const [ordersPage, setOrdersPage] = useState(1);
  const [productsPage, setProductsPage] = useState(1);

  const maskValue = (val?: string) => {
    if (!val) return '---';
    const clean = val.replace(/\D/g, '');
    if (clean.length < 4) return val;
    return clean.slice(0, 3) + '.***.***-' + clean.slice(-2);
  };

  // Estados para Config Logística
  const [showToken, setShowToken] = useState(false);
  const [showCPF, setShowCPF] = useState(false);
  const [tempLogistics, setTempLogistics] = useState<LogisticsConfig>(logisticsConfig);
  // Reset de páginas ao filtrar
  React.useEffect(() => { setUsersPage(1); }, [searchTerm, userRoleFilter, userManagerFilter, userCityFilter, userStateFilter]);
  React.useEffect(() => { setCommissionsPage(1); }, [statusFilter, dateFilterStart, dateFilterEnd, commissionAffiliateSearch, commissionManagerFilter, commissionMonthFilter]);
  React.useEffect(() => { setOrdersPage(1); }, [orderSearchTerm, orderStatusFilter, orderDateStart, orderDateEnd, orderMonthFilter]);
  React.useEffect(() => { setProductsPage(1); }, [searchTerm]);
  React.useEffect(() => { setCouponsPage(1); }, [couponSearchTerm]);

  React.useEffect(() => {
    if (activeTab === 'contracts') {
      loadContracts();
    }
  }, [activeTab]);

  React.useEffect(() => {
    setTempLogistics(logisticsConfig);
  }, [logisticsConfig]);

  // Estados para Regras Globais
  const [tempRules, setTempRules] = useState(rules);
  const [affiliateRateStr, setAffiliateRateStr] = useState((rules.AFFILIATE_FIXED_PERCENTAGE * 100).toString().replace('.', ','));
  const [managerRateStr, setManagerRateStr] = useState(((rules.MANAGER_BASE_PERCENTAGE || 0.05) * 100).toString().replace('.', ','));
  const [supervisorRateStr, setSupervisorRateStr] = useState(((rules.SUPERVISOR_PERCENTAGE || 0.075) * 100).toString().replace('.', ','));
  const [ambassadorRateStr, setAmbassadorRateStr] = useState(((rules.AMBASSADOR_PERCENTAGE || 0.095) * 100).toString().replace('.', ','));
  const [executiveDirectorRateStr, setExecutiveDirectorRateStr] = useState(((rules.EXECUTIVE_DIRECTOR_PERCENTAGE || 0.11) * 100).toString().replace('.', ','));
  const [platformRateStr, setPlatformRateStr] = useState(((rules.PLATFORM_COMMISSION_PERCENTAGE || 0.03) * 100).toString().replace('.', ','));
  const [minWithdrawalStr, setMinWithdrawalStr] = useState(
    (rules.MIN_WITHDRAWAL_AMOUNT ?? rules.min_withdrawal)?.toString().replace('.', ',') || '100,00'
  );
  const [withdrawalLimitStr, setWithdrawalLimitStr] = useState(
    (rules.WITHDRAWAL_LIMIT)?.toString().replace('.', ',') || '3000,00'
  );
  const [releaseDaysStr, setReleaseDaysStr] = useState((rules.RELEASE_DAYS || 7).toString());

  // Sincronizar tempRules se as props mudarem
  React.useEffect(() => {
    setTempRules(rules);
    setAffiliateRateStr((rules.AFFILIATE_FIXED_PERCENTAGE * 100).toString().replace('.', ','));
    setManagerRateStr(((rules.MANAGER_BASE_PERCENTAGE || 0.05) * 100).toString().replace('.', ','));
    setSupervisorRateStr(((rules.SUPERVISOR_PERCENTAGE || 0.075) * 100).toString().replace('.', ','));
    setAmbassadorRateStr(((rules.AMBASSADOR_PERCENTAGE || 0.095) * 100).toString().replace('.', ','));
    setExecutiveDirectorRateStr(((rules.EXECUTIVE_DIRECTOR_PERCENTAGE || 0.11) * 100).toString().replace('.', ','));
    setPlatformRateStr(((rules.PLATFORM_COMMISSION_PERCENTAGE || 0.03) * 100).toString().replace('.', ','));
    setMinWithdrawalStr(
      (rules.MIN_WITHDRAWAL_AMOUNT ?? rules.min_withdrawal)?.toString().replace('.', ',') || '100,00'
    );
    setWithdrawalLimitStr(
      (rules.WITHDRAWAL_LIMIT)?.toString().replace('.', ',') || '3000,00'
    );
    setReleaseDaysStr((rules.RELEASE_DAYS || 7).toString());
  }, [rules]);

  // Estado Sanfona (Accordion) das Configurações Gerais
  const [openConfigSections, setOpenConfigSections] = React.useState<Record<string, boolean>>({
    rules: true,
    goals: false,
    whatsappConfig: false,
    whatsappRules: false,
    whatsappHistory: false,
    superfrete: false,
    mercadopago: false,
  });

  const toggleConfigSection = (section: string) => {
    setOpenConfigSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  // Estados para WhatsApp
  const [waConfig, setWaConfig] = React.useState<WhatsAppConfig>({ id: 'default', enabled: false, phone_number_id: '', access_token: '', sender_number: '' });
  const [showWaToken, setShowWaToken] = React.useState(false);
  const [waConfigLoading, setWaConfigLoading] = React.useState(false);
  const [notifRules, setNotifRules] = React.useState<NotificationRule[]>([]);
  const [notifLogs, setNotifLogs] = React.useState<NotificationLog[]>([]);
  const [notifLogsLoading, setNotifLogsLoading] = React.useState(false);
  const [showRuleModal, setShowRuleModal] = React.useState(false);
  const [editingRule, setEditingRule] = React.useState<NotificationRule | null>(null);
  const [ruleRunning, setRuleRunning] = React.useState<string | null>(null);
  const [logMonth, setLogMonth] = React.useState(new Date().getMonth() + 1);
  const [logYear, setLogYear] = React.useState(new Date().getFullYear());
  const [ruleForm, setRuleForm] = React.useState<Partial<NotificationRule>>({
    name: '', description: '', enabled: true, trigger_type: 'goal_miss',
    trigger_config: { month_offset: 1, check_personal: true, check_team: false, day: 1 },
    target_roles: ['AFFILIATE'], message_template: '',
  });

  // Carrega config WA + regras quando aba config é aberta
  React.useEffect(() => {
    if (activeTab !== 'config') return;
    getWhatsAppConfig().then(cfg => { if (cfg) setWaConfig(cfg); });
    getNotificationRules().then(setNotifRules);
  }, [activeTab]);

  const loadWaLogs = React.useCallback(async () => {
    setNotifLogsLoading(true);
    const logs = await getNotificationLogs({ month: logMonth, year: logYear });
    setNotifLogs(logs);
    setNotifLogsLoading(false);
  }, [logMonth, logYear]);

  React.useEffect(() => { if (activeTab === 'config') loadWaLogs(); }, [activeTab, logMonth, logYear]);

  const handleSaveWaConfig = async () => {
    setWaConfigLoading(true);
    try { await saveWhatsAppConfig(waConfig); alert('Configuração WhatsApp salva!'); }
    catch (e: any) { alert('Erro: ' + e.message); }
    finally { setWaConfigLoading(false); }
  };

  const handleOpenRuleModal = (rule?: NotificationRule) => {
    if (rule) {
      setEditingRule(rule);
      setRuleForm({ ...rule });
    } else {
      setEditingRule(null);
      setRuleForm({ name: '', description: '', enabled: true, trigger_type: 'goal_miss', trigger_config: { month_offset: 1, check_personal: true, check_team: false, day: 1 }, target_roles: ['AFFILIATE'], message_template: '' });
    }
    setShowRuleModal(true);
  };

  const handleSaveRule = async () => {
    if (!ruleForm.name?.trim() || !ruleForm.message_template?.trim()) { alert('Nome e mensagem são obrigatórios.'); return; }
    try {
      if (editingRule) {
        await updateNotificationRule(editingRule.id, ruleForm as Partial<NotificationRule>);
      } else {
        await createNotificationRule(ruleForm as Omit<NotificationRule, 'id' | 'created_at' | 'updated_at'>);
      }
      const updated = await getNotificationRules();
      setNotifRules(updated);
      setShowRuleModal(false);
    } catch (e: any) { alert('Erro: ' + e.message); }
  };

  const handleDeleteRule = async (id: string) => {
    if (!confirm('Excluir esta regra permanentemente?')) return;
    try { await deleteNotificationRule(id); setNotifRules(r => r.filter(x => x.id !== id)); }
    catch (e: any) { alert('Erro: ' + e.message); }
  };

  const handleToggleRule = async (id: string, enabled: boolean) => {
    try { await toggleNotificationRule(id, enabled); setNotifRules(r => r.map(x => x.id === id ? { ...x, enabled } : x)); }
    catch (e: any) { alert('Erro: ' + e.message); }
  };

  const handleRunRule = async (ruleId: string) => {
    setRuleRunning(ruleId);
    try {
      const result = await runNotificationRule(ruleId);
      alert(`✅ Concluído!\nEnviados: ${result.total_sent}\nIgnorados: ${result.total_skipped}${result.errors.length > 0 ? '\nErros: ' + result.errors.join(', ') : ''}`);
      await loadWaLogs();
    } catch (e: any) { alert('Erro ao executar regra: ' + e.message); }
    finally { setRuleRunning(null); }
  };

  const TRIGGER_LABELS: Record<string, string> = { goal_miss: 'Meta não atingida', no_sales: 'Sem vendas há N dias', monthly: 'Mensal (dia fixo)', weekly: 'Semanal (dia da semana)' };
  const ROLE_OPTIONS = [
    { value: 'AFFILIATE', label: 'Afiliado' },
    { value: 'MANAGER', label: 'Gestor' },
    { value: 'SUPERVISORA', label: 'Supervisor' },
    { value: 'EMBAIXADORA', label: 'Embaixador' },
    { value: 'DIRETORA_EXECUTIVA', label: 'Diretor Executivo' },
  ];

  // Estados para Config Mercado Pago
  const [showMpToken, setShowMpToken] = useState(false);
  const [showWebhookSecret, setShowWebhookSecret] = useState(false);
  const [tempPayment, setTempPayment] = useState<PaymentConfig>(paymentConfig);
  const paymentConfigRef = React.useRef(paymentConfig);

  React.useEffect(() => {
    // Apenas sobrescreve o tempPayment se as chaves em App.tsx de fato mudarem de conteúdo
    // Ou se estivermos carregando as chaves iniciais agora
    if (
      paymentConfig.mercadopagoPublicKey !== paymentConfigRef.current.mercadopagoPublicKey ||
      paymentConfig.mercadopagoAccessToken !== paymentConfigRef.current.mercadopagoAccessToken ||
      (!tempPayment.mercadopagoPublicKey && paymentConfig.mercadopagoPublicKey)
    ) {
      setTempPayment(paymentConfig);
      paymentConfigRef.current = paymentConfig;
    }
  }, [paymentConfig, tempPayment.mercadopagoPublicKey]);

  // Estados para Config Bling (Uso de temp state para evitar salvar a cada tecla)
  const [showBlingSecret, setShowBlingSecret] = useState(false);
  const [tempBling, setTempBling] = useState<BlingConfig>(blingConfig);
  React.useEffect(() => {
    setTempBling(blingConfig);
  }, [blingConfig]);

  // Carregar usuários quando a aba Usuários for aberta
  React.useEffect(() => {
    if (activeTab === 'users' && onLoadUsers) {
      onLoadUsers();
    }
  }, [activeTab, onLoadUsers]);

  const formatCurrency = (value: number | string | undefined | null) => {
    const num = typeof value === 'string' ? parseFloat(value) : value;
    if (num === undefined || num === null || isNaN(num as number)) return '0,00';
    return (num as number).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const platformStats = useMemo(() => {
    const safeOrders = orders || [];
    const safeWithdrawals = withdrawalRequests || [];

    const today = new Date();
    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    // Consider only paid orders
    const paidOrders = safeOrders.filter(o =>
      o.status === OrderStatus.APPROVED ||
      o.status === OrderStatus.LABEL_GENERATED ||
      o.status === OrderStatus.PRINT_LABEL ||
      o.status === OrderStatus.IN_TRANSIT ||
      o.status === OrderStatus.DELIVERED
    );

    const totalComission = paidOrders.reduce((acc, o) => acc + (o.platform_commission || 0), 0);

    // Withdrawals by Admin
    const adminWithdrawals = safeWithdrawals.filter(w => w && w.userId === currentUser?.id);
    const totalWithdrawn = adminWithdrawals.filter(w => w.status === 'APPROVED').reduce((acc, w) => acc + (Number(w.amount) || 0), 0);
    const withdrawRequestsProcessing = adminWithdrawals.filter(w => w.status === 'PENDING').reduce((acc, w) => acc + (Number(w.amount) || 0), 0);

    // Quarantined commissions (last 7 days)
    const quarantined = paidOrders
      .filter(o => new Date(o.createdAt) > sevenDaysAgo)
      .reduce((acc, o) => acc + (o.platform_commission || 0), 0);

    const available = Math.max(0, totalComission - totalWithdrawn - withdrawRequestsProcessing - quarantined);

    return {
      total: totalComission,
      withdrawn: totalWithdrawn,
      pending: quarantined,
      processing: withdrawRequestsProcessing,
      available: available
    };
  }, [orders, withdrawalRequests, currentUser]);

  const [showPlatformWithdrawModal, setShowPlatformWithdrawModal] = useState(false);
  const [isSubmittingWithdrawal, setIsSubmittingWithdrawal] = useState(false);
  const [withdrawalAmount, setWithdrawalAmount] = useState(0);
  const [withdrawalAmountStr, setWithdrawalAmountStr] = useState('');

  const handleTransferTeam = async () => {
    if (!transferTeamModal || !transferTeamNewManager) {
      alert('Selecione um novo gestor.');
      return;
    }
    setIsTransferringTeam(true);
    try {
      const teamMembers = users.filter(u => u.managerId === transferTeamModal.managerId);
      if (teamMembers.length === 0) {
        alert('Este usuário não possui afiliados sob sua gestão.');
        setIsTransferringTeam(false);
        return;
      }
      for (const member of teamMembers) {
        await onUpdateUser(member.id, { managerId: transferTeamNewManager });
      }
      alert(`${teamMembers.length} afiliados transferidos com sucesso!`);
      setTransferTeamModal(null);
      setTransferTeamNewManager('');
    } catch (err: any) {
      alert('Erro ao transferir equipe: ' + err.message);
    } finally {
      setIsTransferringTeam(false);
    }
  };

  const handlePlatformWithdrawal = async () => {
    if (!currentUser || withdrawalAmount <= 0) return;
    setIsSubmittingWithdrawal(true);
    try {
      const req: WithdrawalRequest = {
        id: `w_${Date.now()}`,
        userId: currentUser.id,
        amount: withdrawalAmount,
        status: 'PENDING',
        pixKey: currentUser.bankAccount?.pixKey || '',
        bankName: currentUser.bankAccount?.bankName || '',
        createdAt: new Date().toISOString(),
        declarationCommissions: true,
        declarationTaxes: true,
        declarationNoEmployment: true
      };
      await onWithdrawalRequest(req);
      setShowPlatformWithdrawModal(false);
      setWithdrawalAmount(0);
      setWithdrawalAmountStr('');
    } finally {
      setIsSubmittingWithdrawal(false);
    }
  };

  // --- MÁSCARAS E UTILITÁRIOS ---
  const maskCPF = (v: string) => {
    v = v.replace(/\D/g, "");
    if (v.length <= 11) {
      // CPF
      if (v.length > 11) v = v.substring(0, 11);
      v = v.replace(/(\d{3})(\d)/, "$1.$2");
      v = v.replace(/(\d{3})(\d)/, "$1.$2");
      v = v.replace(/(\d{3})(\d{1,2})$/, "$1-$2");
    } else {
      // CNPJ
      if (v.length > 14) v = v.substring(0, 14);
      v = v.replace(/^(\d{2})(\d)/, "$1.$2");
      v = v.replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3");
      v = v.replace(/\.(\d{3})(\d)/, ".$1/$2");
      v = v.replace(/(\d{4})(\d)/, "$1-$2");
    }
    return v;
  };


  const maskPhone = (v: string) => {
    v = v.replace(/\D/g, "");
    if (v.length > 11) v = v.substring(0, 11);
    v = v.replace(/^(\d{2})(\d)/g, "($1) $2");
    v = v.replace(/(\d{5})(\d)/, "$1-$2");
    return v;
  };

  const maskCEP = (v: string) => {
    v = v.replace(/\D/g, "");
    if (v.length > 8) v = v.substring(0, 8);
    v = v.replace(/(\d{5})(\d)/, "$1-$2");
    return v;
  };

  const handleCEPChange = async (cep: string) => {
    const masked = maskCEP(cep);
    const raw = cep.replace(/\D/g, "");

    // Atualiza o estado do formulário com o CEP mascarado
    setUserForm(prev => ({
      ...prev,
      address: { ...prev.address!, zipCode: masked }
    }));

    // Se tiver 8 dígitos, busca o endereço
    if (raw.length === 8) {
      try {
        const response = await fetch(`https://viacep.com.br/ws/${raw}/json/`);
        const data = await response.json();

        if (!data.erro) {
          setUserForm(prev => ({
            ...prev,
            address: {
              ...prev.address!,
              street: data.logradouro || prev.address?.street || '',
              neighborhood: data.bairro || prev.address?.neighborhood || '',
              city: data.localidade || prev.address?.city || '',
              state: data.uf || prev.address?.state || ''
            }
          }));
        }
      } catch (error) {
        console.error("Erro ao buscar CEP:", error);
      }
    }
  };

  const handleGenerateLabel = async (orderId: string) => {
    // 1. Check local state first
    const order = orders.find(o => o.id === orderId);
    if (!order) return;

    if (order.shippingLabelUrl || order.labelId) {
      alert("Este pedido já possui uma etiqueta gerada.");
      return;
    }

    if (!logisticsConfig.enabled || !logisticsConfig.superFreteToken) {
      alert("A integração com o Super Frete não está ativa. Configure o Token primeiro nas Configurações.");
      return;
    }

    let admin = users.find(u => u.email === 'contato@onbio.eco.br');
    if (!admin || !admin.address) {
      admin = users.find(u => u.role === UserRole.ADMIN && u.address);
    }

    if (!admin || !admin.address) {
      alert("Configure o endereço do usuário contato@onbio.eco.br ou de um Administrador para ser usado como Remetente.");
      return;
    }

    setGeneratingLabelOrderId(orderId);

    try {
      // 2. REDUNDANT DATABASE CHECK: Verify if another admin generated it in the last seconds
      const { data: latestOrder, error: checkError } = await supabase
        .from('orders')
        .select('shipping_label_url, superfrete_label_id')
        .eq('id', orderId)
        .single();

      if (checkError) {
        console.error('[AdminView] Erro ao verificar duplicidade no banco:', checkError);
      } else if (latestOrder?.shipping_label_url || latestOrder?.superfrete_label_id) {
        alert("Atenção: Uma etiqueta já foi gerada para este pedido em outro acesso. A página será atualizada.");
        if (onLoadUsers) onLoadUsers(); // Refresca os dados
        setGeneratingLabelOrderId(null);
        return;
      }

      // Mapear serviço (Priorizar o ID exato salvo no checkout)
      let serviceId = Number(order.shippingServiceId);

      // Fallback para pedidos antigos sem o ID salvo
      if (!serviceId || isNaN(serviceId)) {
        serviceId = 1; // PAC default
        if (order.carrier?.toUpperCase().includes('SEDEX') || order.carrier?.toUpperCase().includes('EXPRESSO')) {
          serviceId = 2;
        } else if (order.carrier?.toUpperCase().includes('MINI')) {
          serviceId = 17;
        }
      }

      // Preparar produtos e volume
      const mappedProducts = order.items.map(item => {
        const product = products.find(p => p.id === item.productId);
        if (product) {
          // BUGFIX: Case-insensitive and space-robust size matching
          const searchSize = (item.selectedSize || '').toLowerCase().trim();
          let vDim = null;

          if (product.variationDimensions) {
            const foundKey = Object.keys(product.variationDimensions).find(k => k.toLowerCase().trim() === searchSize);
            if (foundKey) {
              vDim = product.variationDimensions[foundKey];
            }
          }

          // BUGFIX: Use the PRICE PAID in the order (item.price) for insurance calculation
          // This ensures the insurance value during label emission matches the value during checkout
          const insuranceUnitPrice = Number(item.price) || Number(product.price) || 1;

          // SKU LOGIC: Pick variation SKU or main product SKU
          let itemSKU = product.sku || '';
          if (item.selectedSize && product.variationSkus) {
            const foundSkuKey = Object.keys(product.variationSkus).find(k => k.toLowerCase().trim() === searchSize);
            if (foundSkuKey && product.variationSkus[foundSkuKey]) {
              itemSKU = product.variationSkus[foundSkuKey];
            }
          }

          const displayName = itemSKU ? `${product.name} [SKU: ${itemSKU}]` : product.name;

          return {
            name: displayName,
            quantity: Number(item.quantity) || 1,
            unitary_value: Number(insuranceUnitPrice.toFixed(2)),
            weight: Math.max(0.1, Number(vDim?.weight || product.weight || 0.1)),
            height: Math.ceil(Math.max(2, Number(vDim?.height || product.height || 2))),
            width: Math.ceil(Math.max(11, Number(vDim?.width || product.width || 11))),
            length: Math.ceil(Math.max(16, Number(vDim?.length || product.length || 16)))
          };
        }
        return null;
      }).filter((p): p is any => p !== null);

      // Tentar achar o cliente por ID e por e-mail caso o ID não exista ou retorne nulo
      let customer = users.find(u => u.id === order.customerId);
      if (!customer && order.customerEmail) {
        customer = users.find(u => u.email?.toLowerCase() === order.customerEmail.toLowerCase());
      }

      let customerCpf = customer?.cpf || '';
      let customerPhone = customer?.phone || '';
      let customerName = customer?.name || order.customerName || 'Cliente Final';
      let customerEmail = customer?.email || order.customerEmail || 'cliente@email.com';

      // Se o CPF ainda estiver vazio, tentar buscar nas solicitações de afiliação pendentes
      if (!customerCpf) {
        const reqId = order.paymentData?.affiliate_request_id;
        const req = affiliateRequests?.find(r =>
          (reqId && r.id === reqId) ||
          (order.customerEmail && (r.data as any)?.email?.toLowerCase() === order.customerEmail.toLowerCase())
        );
        if (req && (req.data as any)?.cpf) {
          customerCpf = (req.data as any).cpf;
          if (!customerPhone || customerPhone === '11999999999') {
            customerPhone = (req.data as any).phone || customerPhone;
          }
          if (!customerName || customerName === 'Cliente Final') {
            customerName = (req.data as any).name || customerName;
          }
        }
      }

      // Sanitizar CPF e telefone
      customerCpf = customerCpf.replace(/\D/g, '');
      customerPhone = customerPhone.replace(/\D/g, '') || '11999999999';

      if (!customerCpf) {
        customerCpf = '00000000000';
      }

      // USE EXACT SUM OF MAPPED PRODUCTS TO PREVENT API VALIDATION ERROR
      let exactProductsSubtotal = Number(mappedProducts.reduce((sum, p) => sum + (p.unitary_value * p.quantity), 0).toFixed(2));

      // SuperFrete requirement: Minimum insurance/declared value is R$ 25.63
      if (exactProductsSubtotal > 0 && exactProductsSubtotal < 25.63 && mappedProducts.length > 0) {
        console.log(`[SuperFrete] Ajustando subtotal de R$ ${exactProductsSubtotal} para o mínimo de R$ 25.63`);
        const diff = Number((25.63 - exactProductsSubtotal).toFixed(2));
        // Adiciona a diferença ao valor unitário do primeiro item (dividido pela quantidade)
        mappedProducts[0].unitary_value = Number((mappedProducts[0].unitary_value + (diff / mappedProducts[0].quantity)).toFixed(2));
        // Recalcula para garantir precisão centesimal
        exactProductsSubtotal = Number(mappedProducts.reduce((sum, p) => sum + (p.unitary_value * p.quantity), 0).toFixed(2));
      }

      let totalWeight = 0;
      let totalVolume = 0;
      let maxHeight = 2;
      let maxWidth = 11;
      let maxLength = 16;

      mappedProducts.forEach(p => {
        const qty = Number(p.quantity) || 1;
        totalWeight += p.weight * qty;
        totalVolume += (p.height * p.width * p.length) * qty;
        maxHeight = Math.max(maxHeight, p.height);
        maxWidth = Math.max(maxWidth, p.width);
        maxLength = Math.max(maxLength, p.length);
      });

      // Cálculo de dimensões otimizado para evitar pacotes "infinitos" verticalmente
      // Prioriza manter a altura dos produtos (ex: garrafas 30cm) e expandir largura/comprimento
      let finalHeight = maxHeight;
      let requiredArea = totalVolume / finalHeight;
      let side = Math.sqrt(requiredArea);

      let finalWidth = Math.max(maxWidth, Math.ceil(side));
      let finalLength = Math.max(maxLength, Math.ceil(side));

      // Ajuste de segurança: Se a soma H+W+L ou alguma dimensão exceder limites típicos (100cm / 200cm total)
      if (finalHeight > 94 || finalWidth > 94 || finalLength > 94 || (finalHeight + finalWidth + finalLength) > 195) {
        const cubicSide = Math.ceil(Math.pow(totalVolume, 1 / 3));
        finalHeight = Math.max(maxHeight, cubicSide);
        finalWidth = Math.max(maxWidth, cubicSide);
        finalLength = Math.max(maxLength, cubicSide);
      }

      const orderData: any = {
        from: {
          name: customization.logo ? "Onbio Oficial" : (admin.name.trim().includes(' ') ? admin.name : `Loja ${admin.name}`),
          document: admin.cpf || '00000000000',
          email: admin.email || 'contato@onbio.eco.br',
          phone: (admin.phone || '11999999999').replace(/\D/g, ''),
          address: admin.address.street,
          number: (admin.address.number || '0').toString().substring(0, 10),
          district: admin.address.neighborhood || 'Centro',
          city: admin.address.city,
          state_abbr: (admin.address.state || 'SP').substring(0, 2).toUpperCase(),
          postal_code: (admin.address.zipCode || logisticsConfig.originZipCode || '').replace(/\D/g, '')
        },
        to: {
          name: customerName,
          document: customerCpf,
          email: customerEmail,
          phone: customerPhone,
          // SuperFrete limita a 50 caracteres
          address: (order.shippingAddress?.street || '').substring(0, 50),
          // Limitando a 10 caracteres e apenas números para evitar erro na Super Frete. Se vazio, envia '0'.
          number: ((order.shippingAddress?.number || '0').toString().replace(/\D/g, '') || '0').substring(0, 10),
          district: (order.shippingAddress?.neighborhood || 'Bairro').substring(0, 50),
          city: order.shippingAddress?.city || '',
          state_abbr: (order.shippingAddress?.state || 'SP').substring(0, 2).toUpperCase(),
          postal_code: (order.shippingAddress?.zipCode || '').replace(/\D/g, '') || ''
        },
        service: serviceId,
        // Pacote calculado para respeitar limites de transportadora
        volumes: [
          {
            height: Math.ceil(Math.max(2, finalHeight)),
            width: Math.ceil(Math.max(11, finalWidth)),
            length: Math.ceil(Math.max(16, finalLength)),
            weight: Math.max(0.1, Number(totalWeight.toFixed(3)))
          }
        ],
        // BUGFIX: SuperFrete v0 API requires products at the root to properly display the content declaration names and values
        products: mappedProducts,
        options: {
          use_insurance_value: true,
          insurance_value: Math.max(25.63, exactProductsSubtotal), // SuperFrete minimum is 25.63
          receipt: false,
          own_hand: false,
          non_commercial: true
        }
      };

      if (admin.address.complement) orderData.from.complemento = admin.address.complement;
      if (order.shippingAddress?.complement) orderData.to.complemento = order.shippingAddress.complement;

      console.log("=== [ADMIN] Gerando Etiqueta ===");
      console.log("OrderData completo:", JSON.stringify(orderData, null, 2));

      // Fallback chain: tenta o serviço original e, em caso de "no_result", testa alternativas
      const FALLBACK_SERVICES: Array<{ id: number; name: string }> = [
        { id: 31, name: 'loggi (LOGGI)' },
        { id: 3, name: 'Jadlog (PACKAGE)' },
        { id: 4, name: 'Jadlog (COM)' },
        { id: 1, name: 'Correios (PAC)' },
        { id: 2, name: 'Correios (SEDEX)' },
        { id: 17, name: 'Correios (MINI ENVIOS)' },
      ];

      const getCarrierNameById = (id: number) => {
        if (id === 1 || id === 2 || id === 17) return 'Correios';
        if (id === 3 || id === 4) return 'Jadlog';
        if (id === 31) return 'Loggi';
        return 'SuperFrete';
      };

      let result: Awaited<ReturnType<typeof emitShippingLabel>>;
      let usedServiceId = serviceId;
      let usedCarrierName = getCarrierNameById(serviceId);

      const isNoResultError = (err: any) => {
        const msg: string = (err?.message || '').toLowerCase();
        return msg.includes('no_result') ||
          msg.includes('nenhum frete válido') ||
          msg.includes('não encontrado') ||
          msg.includes('erro no carrinho') ||
          msg.includes('service) é inválido') ||
          msg.includes('(service) is invalid') ||
          msg.includes('"service"') ||
          msg.includes('invalid') && msg.includes('service');
      };

      try {
        result = await emitShippingLabel({ ...orderData, service: serviceId }, logisticsConfig.superFreteToken, logisticsConfig.isSandbox);
      } catch (primaryErr: any) {
        if (!isNoResultError(primaryErr)) throw primaryErr;

        console.warn(`[AdminView] Serviço ${serviceId} falhou. Buscando alternativa mais barata...`);

        // Recotiza para o CEP do pedido e ordena pelo mais barato
        let cheapestServices: Array<{ id: number; name: string; price: number }> = [];
        try {
          const quotes = await calculateFreight(
            mappedProducts,
            (admin.address.zipCode || logisticsConfig.originZipCode || '').replace(/\D/g, ''),
            (order.shippingAddress?.zipCode || '').replace(/\D/g, ''),
            logisticsConfig.superFreteToken,
            logisticsConfig.isSandbox,
            exactProductsSubtotal
          );

          cheapestServices = quotes
            .filter(q => !q.error && !q.has_error && q.id !== serviceId)
            .map(q => ({
              id: q.id,
              name: `${q.company?.name || ''} (${q.name})`,
              price: Number(q.custom_price || q.price || 9999)
            }))
            .sort((a, b) => a.price - b.price);

          console.log(`[AdminView] Serviços disponíveis ordenados por preço:`, cheapestServices.map(s => `${s.name}: R$${s.price}`));
        } catch (quoteErr) {
          console.warn('[AdminView] Falha ao recotizar. Usando ordem padrão de fallback.');
          // Ordem padrão se a cotação falhar
          cheapestServices = [
            { id: 31, name: 'Loggi', price: 0 },
            { id: 3, name: 'Jadlog (PACKAGE)', price: 1 },
            { id: 4, name: 'Jadlog (COM)', price: 2 },
            { id: 1, name: 'Correios (PAC)', price: 3 },
            { id: 2, name: 'Correios (SEDEX)', price: 4 },
            { id: 17, name: 'Correios (MINI ENVIOS)', price: 5 },
          ].filter(s => s.id !== serviceId);
        }

        let fallbackResult: typeof result | null = null;
        for (const fallback of cheapestServices) {
          try {
            console.log(`[AdminView] Tentando ${fallback.name} (ID ${fallback.id}) — R$${fallback.price}`);
            fallbackResult = await emitShippingLabel({ ...orderData, service: fallback.id }, logisticsConfig.superFreteToken, logisticsConfig.isSandbox);
            usedServiceId = fallback.id;
            usedCarrierName = fallback.name;
            console.log(`[AdminView] ✅ Sucesso com ${fallback.name} (R$${fallback.price})`);
            break;
          } catch (fallbackErr: any) {
            if (!isNoResultError(fallbackErr)) throw fallbackErr;
            console.warn(`[AdminView] ${fallback.name} também falhou.`);
          }
        }

        if (!fallbackResult) {
          throw new Error(`Nenhuma transportadora disponível para o CEP ${order.shippingAddress?.zipCode}. Verifique a configuração da Super Frete.`);
        }
        result = fallbackResult;
      }

      const updates: Partial<Order> = {
        status: OrderStatus.LABEL_GENERATED,
        shippingLabelUrl: result.labelUrl,
        trackingCode: result.tracking,
        labelId: result.labelId,
        carrier: usedCarrierName,
        trackingHistory: [
          {
            status: "ETIQUETA GERADA",
            location: "Onbio - Guarulhos/SP",
            date: new Date().toLocaleString('pt-BR'),
            description: `Etiqueta emitida via Super Frete (${usedCarrierName}).`
          }
        ]
      };

      // Persiste diretamente no banco (salva labelId, URL e código de rastreio)
      const { error: dbError } = await supabase
        .from('orders')
        .update({
          shipping_label_url: result.labelUrl || null,
          superfrete_label_id: result.labelId || null,
          tracking_code: result.tracking || null,
          carrier: usedCarrierName,
          shipping_service_id: usedServiceId,
          status: OrderStatus.LABEL_GENERATED
        })
        .eq('id', orderId);

      if (dbError) {
        console.error('[AdminView] Erro ao persistir etiqueta no banco:', dbError);
        // Tenta salvar apenas a URL e o ID como fallback se o status falhar
        const { error: fallbackError } = await supabase
          .from('orders')
          .update({
            shipping_label_url: result.labelUrl || null,
            superfrete_label_id: result.labelId || null,
            tracking_code: result.tracking || null
          })
          .eq('id', orderId);

        if (fallbackError) {
          alert(`ERRO CRÍTICO: Etiqueta gerada mas não salva: ${fallbackError.message}\nURL: ${result.labelUrl}`);
        } else {
          alert(`Etiqueta salva, mas o status não pôde ser alterado. Recarregando...`);
        }
      }

      // Atualiza o estado local via App.tsx
      onUpdateOrder(orderId, updates);
      if (selectedOrderForView?.id === orderId) {
        setSelectedOrderForView({ ...selectedOrderForView, ...updates });
      }

      setSuccessMessage(`Etiqueta gerada com sucesso! (${usedCarrierName})`);

      // Delay to ensure Supabase consistency before refresh
      setTimeout(() => {
        setSuccessMessage(null);
        if (onLoadUsers) onLoadUsers();
      }, 2000);

      if (result.labelUrl) {
        window.open(result.labelUrl, '_blank');
      }

      // A SuperFrete demora alguns segundos para atribuir o código de rastreio real.
      // Disparamos um sync silencioso após 6s para buscar o código correto automaticamente.
      const orderAfterLabel: Order = {
        ...orders.find(o => o.id === orderId)!,
        ...updates,
        labelId: result.labelId
      };
      if (orderAfterLabel.labelId) {
        setTimeout(() => {
          handleSyncTracking(orderAfterLabel, true).catch(console.error);
        }, 6000);
      }

      if (result.tracking) {
        console.log(`[AdminView] Etiqueta gerada: ${result.tracking}`);
      }
    } catch (err: any) {
      console.error("Erro ao gerar etiqueta:", err);
      alert(`Erro na Super Frete: ${err.message}`);
    } finally {
      setGeneratingLabelOrderId(null);
    }
  };


  const [isSyncingTracking, setIsSyncingTracking] = useState(false);
  const handleSyncTracking = async (order: Order, silent = false) => {
    if (!order.labelId) {
      if (!silent) alert("Este pedido não possui uma etiqueta emitida pelo sistema.");
      return;
    }

    try {
      setIsSyncingTracking(true);
      const result = await syncTrackingInfo(order.labelId, logisticsConfig.superFreteToken, logisticsConfig.isSandbox, order.createdAt);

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

      // Também verifica o status direto do pacote (útil com a nova API da SuperFrete)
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

      const updates: Partial<Order> = {
        trackingHistory: result.history.length > 0 ? result.history : order.trackingHistory,
        trackingCode: result.tracking || order.trackingCode,
        status: newOrderStatus,
        ...(result.labelUrl ? { shippingLabelUrl: result.labelUrl } : {})
      };

      const dbPayload: any = {
        tracking_history: updates.trackingHistory,
        tracking_code: updates.trackingCode,
        status: updates.status === OrderStatus.IN_TRANSIT ? 'SHIPPED' : updates.status
      };
      if (result.labelUrl) dbPayload.shipping_label_url = result.labelUrl;

      const { error: dbError } = await supabase
        .from('orders')
        .update(dbPayload)
        .eq('id', order.id);

      if (dbError) {
        console.error('[AdminView] Erro ao persistir rastreio no banco:', dbError);
      }

      onUpdateOrder(order.id, updates);
      if (selectedOrderForView?.id === order.id) {
        setSelectedOrderForView({ ...selectedOrderForView, ...updates });
      }
      if (!silent) alert('Rastreio sincronizado com sucesso!');
    } catch (err: any) {
      console.error(err);
      if (!silent) alert(`Erro ao sincronizar rastreio: ${err.message}`);
    } finally {
      setIsSyncingTracking(false);
    }
  };

  // Auto-sync silencioso quando o admin abre o modal de um pedido ativo
  React.useEffect(() => {
    if (selectedOrderForView?.labelId) {
      const order = selectedOrderForView;
      if (!order.trackingHistory || order.trackingHistory.length === 0 || !order.trackingHistory.some(h => h.status.toLowerCase().includes('entregue'))) {
        if (!(window as any)[`__admin_synced_${order.id}`]) {
          (window as any)[`__admin_synced_${order.id}`] = true;
          handleSyncTracking(order, true).catch(console.error);
        }
      }
    }
  }, [selectedOrderForView?.id]);

  // Sincronização automática em segundo plano para todos os pedidos ativos com rastreio
  React.useEffect(() => {
    if (!orders || orders.length === 0 || !logisticsConfig?.superFreteToken) return;

    // Statuses finais: sem necessidade de consultar a API (pedido encerrado)
    const SKIP_SYNC_STATUSES: string[] = [
      OrderStatus.DELIVERED,
      OrderStatus.CANCELLED,
      OrderStatus.REFUNDED,
    ];

    // Filtra os pedidos elegíveis que ainda não foram sincronizados nesta sessão
    const activeOrdersToSync = orders.filter(o =>
      o.labelId &&
      !SKIP_SYNC_STATUSES.includes(o.status as string) &&
      !syncedOrdersRef.current.has(o.id)
    );

    if (activeOrdersToSync.length === 0 || isBackgroundSyncing) return;

    let isSubscribed = true;

    const runBackgroundSync = async () => {
      setIsBackgroundSyncing(true);
      setBackgroundSyncCount(activeOrdersToSync.length);
      console.log(`[Background Sync] Iniciando sincronização para ${activeOrdersToSync.length} pedidos...`);

      for (let i = 0; i < activeOrdersToSync.length; i++) {
        if (!isSubscribed) break;
        const order = activeOrdersToSync[i];

        // Marca como sincronizado para evitar execuções redundantes
        syncedOrdersRef.current.add(order.id);
        setBackgroundSyncCount(activeOrdersToSync.length - i);

        try {
          console.log(`[Background Sync] Sincronizando pedido ${order.id} (Label ID: ${order.labelId})...`);
          await handleSyncTracking(order, true);
        } catch (err) {
          console.error(`[Background Sync] Falha ao sincronizar pedido ${order.id}:`, err);
        }

        // Delay de 1200ms entre as requisições para evitar rate limit na API
        if (i < activeOrdersToSync.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 1200));
        }
      }

      if (isSubscribed) {
        setIsBackgroundSyncing(false);
        setBackgroundSyncCount(0);
        console.log(`[Background Sync] Sincronização automática concluída.`);
      }
    };

    runBackgroundSync();

    return () => {
      isSubscribed = false;
    };
  }, [orders, logisticsConfig?.superFreteToken]);



  // Funções de Tier
  const handleTierSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newTier: CommissionTier = {
      id: editingTier ? editingTier.id : `tier_${Date.now()}`,
      name: tierForm.name,
      minSales: parseFloat(tierForm.minSales) || 0,
      managerBonusPercentage: parseFloat(tierForm.managerBonusPercentage) / 100
    };

    if (editingTier) {
      onUpdateTiers(tiers.map(t => t.id === editingTier.id ? newTier : t));
    } else {
      onUpdateTiers([...tiers, newTier].sort((a, b) => a.minSales - b.minSales));
    }
    setShowTierForm(false);
    setEditingTier(null);
    setTierForm({ name: '', minSales: '', managerBonusPercentage: '' });
  };

  const handleDeleteTier = (id: string) => {
    if (confirm('Deseja realmente excluir este Tier?')) {
      onUpdateTiers(tiers.filter(t => t.id !== id));
    }
  };

  // Funções de Categoria
  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName) return;

    const discount = parseFloat(newCategoryDiscount.replace(',', '.')) / 100 || 0;

    const newCat: Category = {
      id: editingCategory ? editingCategory.id : `cat_${Date.now()}`,
      name: newCategoryName,
      description: newCategoryDesc,
      iconName: 'Droplets',
      affiliateDiscountPercentage: discount,
      isFeatured: newCategoryIsFeatured,
      featuredOrder: parseInt(newCategoryOrder) || 0,
      is_enabled: newCategoryIsEnabled,
      bannerUrl: newCategoryBannerUrl || undefined,
      bannerUrlMobile: newCategoryBannerUrlMobile || undefined,
      infoImageUrl: newCategoryInfoImageUrl || undefined,
      infoImageUrlMobile: newCategoryInfoImageUrlMobile || undefined,
      subCategories: newCategorySubCategories.length > 0 ? newCategorySubCategories : undefined,
      videos: newCategoryVideos.length > 0 ? newCategoryVideos : undefined
    };

    if (editingCategory) {
      onUpdateCategories(categories.map(c => c.id === editingCategory.id ? newCat : c));
    } else {
      onUpdateCategories([...categories, newCat]);
    }

    setNewCategoryName('');
    setNewCategoryDesc('');
    setNewCategoryDiscount('0');
    setNewCategoryOrder('0');
    setNewCategoryIsFeatured(false);
    setNewCategoryIsEnabled(true);
    setNewCategoryBannerUrl('');
    setNewCategoryBannerUrlMobile('');
    setNewCategoryInfoImageUrl('');
    setNewCategoryInfoImageUrlMobile('');
    setNewCategorySubCategories([]);
    setNewCategoryVideos([]);
    setEditingCategory(null);
    setShowCategoryForm(false);
    alert(editingCategory ? 'Categoria atualizada!' : 'Categoria adicionada com sucesso!');
  };

  const handleDeleteCategory = (id: string) => {
    if (confirm('Deseja excluir esta categoria? Isso pode afetar os produtos vinculados.')) {
      onUpdateCategories(categories.filter(c => c.id !== id));
    }
  };

  // Funções de Usuário
  const handleUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Verificação de CPF Duplicado e Sanitização
    const sanitize = (s: string) => s.replace(/\D/g, '');
    const sanitizedCpf = sanitize(userForm.cpf || '');
    const sanitizedPhone = sanitize(userForm.phone || '');
    const sanitizedZip = sanitize(userForm.address?.zipCode || '');
    const sanitizedPix = userForm.bankAccount?.pixKey?.includes('@')
      ? userForm.bankAccount.pixKey // Se for email, não sanitiza removendo \D
      : sanitize(userForm.bankAccount?.pixKey || '');

    const duplicate = users.find(u => u.id !== editingUser?.id && sanitize(u.cpf || '') === sanitizedCpf);

    if (sanitizedCpf && duplicate) {
      setErrorMessage(`Este CPF já está cadastrado para o usuário: ${duplicate.name} (${duplicate.email})`);
      setTimeout(() => setErrorMessage(null), 5000);
      return;
    }

    // Criar uma cópia sanitizada para salvar
    const { password: currentPasswordInForm, ...userFormData } = userForm;
    const userData: Partial<User> = {
      ...userFormData,
      cpf: sanitizedCpf,
      phone: sanitizedPhone,
      address: userForm.address ? {
        ...userForm.address,
        zipCode: sanitizedZip
      } : undefined,
      bankAccount: userForm.bankAccount ? {
        ...userForm.bankAccount,
        pixKey: sanitizedPix
      } : undefined
    };

    if (userData.role === UserRole.DIRETORA_EXECUTIVA || userData.role === UserRole.ADMIN) {
      userData.managerId = '';
    }

    if (editingUser) {
      const isLosingTeamCapability = userData.role === UserRole.CUSTOMER || userData.role === UserRole.AFFILIATE || !!userData.deletedAt;
      
      if (editUserTeam.length > 0 && isLosingTeamCapability && !editTeamTransferManagerId) {
        alert('Este usuário perderá o cargo de gestão, mas possui uma equipe. Selecione quem assumirá a equipe (abaixo dos dados de rede).');
        return;
      }

      try {
        await onUpdateUser(editingUser.id, userData);

        if (editUserTeam.length > 0 && isLosingTeamCapability && editTeamTransferManagerId) {
          for (const member of editUserTeam) {
            await onUpdateUser(member.id, { managerId: editTeamTransferManagerId });
          }
        }

        setShowUserForm(false);
        setEditingUser(null);
        setEditTeamTransferManagerId('');
        setUserFormTab('ident');
      } catch (err) {
        // O erro já é alertado no App.tsx
        console.error('Falha ao atualizar:', err);
      }
    } else {
      const finalUser: User = {
        ...userData as User,
        id: `u_${Date.now()}`,
        joinedAt: new Date().toISOString(),
        password: userData.password || 'Onbio123',
        mustResetPassword: true
      };

      try {
        await onAddUser(finalUser);
        setShowUserForm(false);
        setEditingUser(null);
        setUserFormTab('ident');
      } catch (err) {
        console.error('Falha ao adicionar:', err);
      }
    }
  };

  // Funções de Produto
  const handleAddSize = () => {
    setProductForm(prev => ({
      ...prev,
      sizes: [...prev.sizes, ''],
      sizePrices: [...prev.sizePrices, ''],
      variationDimensions: { ...prev.variationDimensions },
      variationSkus: { ...prev.variationSkus },
      variationImages: { ...prev.variationImages }
    }));
  };

  const handleRemoveSize = (index: number) => {
    const newSizes = [...productForm.sizes];
    const newPrices = [...productForm.sizePrices];
    const removedSize = newSizes[index];
    newSizes.splice(index, 1);
    newPrices.splice(index, 1);
    const newVariationDimensions = { ...productForm.variationDimensions };
    const newVariationSkus = { ...productForm.variationSkus };
    const newVariationImages = { ...productForm.variationImages };
    if (removedSize) {
      delete newVariationDimensions[removedSize];
      delete newVariationSkus[removedSize];
      delete newVariationImages[removedSize];
    }
    setProductForm(prev => ({
      ...prev,
      sizes: newSizes,
      sizePrices: newPrices,
      variationDimensions: newVariationDimensions,
      variationSkus: newVariationSkus,
      variationImages: newVariationImages
    }));
  };

  const handleProductImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (productForm.images.length >= 3) {
        alert('Limite máximo de 3 imagens atingido.');
        return;
      }

      try {
        // 1. Compress image
        const compressedBlob = await compressImage(file, 1000, 0.6) as Blob;

        // 2. Upload to Storage
        const fileName = `${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
        const { data, error } = await supabase.storage
          .from('onbio-images')
          .upload(`products/${fileName}`, compressedBlob, {
            contentType: 'image/webp'
          });

        if (error) throw error;

        // 3. Get Public URL
        const { data: { publicUrl } } = supabase.storage
          .from('onbio-images')
          .getPublicUrl(data.path);

        setProductForm(prev => ({
          ...prev,
          images: [...prev.images, publicUrl]
        }));
      } catch (err) {
        console.error('Error uploading image:', err);
        setErrorMessage('Erro ao carregar imagem. Tente novamente.');
        setTimeout(() => setErrorMessage(null), 5000);
      }
    }
  };

  const handleRemoveProductImage = (index: number) => {
    setProductForm(prev => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index)
    }));
  };

  const handleProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data: Product = {
      id: editingProduct ? editingProduct.id : `p_${Date.now()}`,
      sku: productForm.sku,
      ncm: productForm.ncm,
      cfop: productForm.cfop,
      cstCsosn: productForm.cstCsosn,
      name: productForm.name,
      description: productForm.description,
      usageInstructions: productForm.usageInstructions,
      importantInfo: productForm.importantInfo,
      includedItems: productForm.includedItems,
      price: parseFloat(productForm.price) || 0,
      categoryId: productForm.categoryId,
      subCategoryId: productForm.subCategoryId || undefined,
      images: productForm.images.length > 0 ? productForm.images : ['https://via.placeholder.com/400'],
      stock: parseInt(productForm.stock) || 0,
      sizes: productForm.sizes.length > 0 ? productForm.sizes : undefined,
      sizePrices: productForm.sizePrices.length > 0 ? productForm.sizePrices.map(p => parseFloat(p) || 0) : undefined,
      weight: parseFloat(productForm.weight) || undefined,
      width: parseFloat(productForm.width) || undefined,
      height: parseFloat(productForm.height) || undefined,
      length: parseFloat(productForm.length) || undefined,
      variationDimensions: productForm.variationDimensions,
      variationSkus: Object.keys(productForm.variationSkus).length > 0 ? productForm.variationSkus : undefined,
      variationImages: Object.keys(productForm.variationImages).length > 0 ? productForm.variationImages : undefined,
      fragranceIcon: productForm.fragranceIcon,
      is_enabled: productForm.is_enabled,
      showFragrance: productForm.showFragrance
    };
    if (editingProduct) onUpdateProduct(data);
    else onAddProduct(data);
    setShowAddProduct(false);
    setEditingProduct(null);
    setProductFormTab('info');
  };

  // Funções de Cupom
  const handleCouponSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data: Coupon = {
      id: editingCoupon ? editingCoupon.id : `cpn_${Date.now()}`,
      code: couponForm.code.toUpperCase(),
      type: couponForm.type,
      value: couponForm.type === 'PERCENT' ? parseFloat(couponForm.value) / 100 : parseFloat(couponForm.value),
      minOrderValue: parseFloat(couponForm.minOrderValue) || 0,
      usageCount: editingCoupon ? editingCoupon.usageCount : 0,
      expiryDate: couponForm.expiryDate || undefined,
      isFreeShipping: couponForm.isFreeShipping,
      startDate: couponForm.startDate || undefined,
      endDate: couponForm.endDate || undefined,
      startTime: couponForm.startTime || undefined,
      endTime: couponForm.endTime || undefined,
      isSingleUse: couponForm.isSingleUse,
      isActive: couponForm.isActive
    };

    if (editingCoupon) {
      onUpdateCoupons(coupons.map(c => c.id === editingCoupon.id ? data : c));
    } else {
      onUpdateCoupons([...coupons, data]);
    }

    setCouponForm({
      code: '',
      type: 'PERCENT',
      value: '',
      minOrderValue: '',
      expiryDate: '',
      isFreeShipping: false,
      startDate: '',
      endDate: '',
      startTime: '',
      endTime: '',
      isSingleUse: false,
      isActive: true
    });
    setShowCouponForm(false);
    setEditingCoupon(null);
  };

  // Funções de Depoimento
  const handleTestimonialSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data: Testimonial = {
      id: editingTestimonial ? editingTestimonial.id : `tst_${Date.now()}`,
      name: testimonialForm.name,
      role: testimonialForm.role,
      content: testimonialForm.content,
      rating: testimonialForm.rating,
      avatar: testimonialForm.avatar || undefined
    };

    if (editingTestimonial) {
      onUpdateTestimonials(testimonials.map(t => t.id === editingTestimonial.id ? data : t));
    } else {
      onUpdateTestimonials([...testimonials, data]);
    }
    setShowTestimonialForm(false);
    setEditingTestimonial(null);
    setTestimonialForm({ name: '', role: '', content: '', rating: 5, avatar: '' });
  };

  const handleTestimonialAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressedBlob = await compressImage(file, 400, 0.6) as Blob;
        const fileName = `avatar_${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
        const { data, error } = await supabase.storage
          .from('onbio-images')
          .upload(`testimonials/${fileName}`, compressedBlob, { contentType: 'image/webp' });

        if (error) throw error;

        const { data: { publicUrl } } = supabase.storage
          .from('onbio-images')
          .getPublicUrl(data.path);

        setTestimonialForm(prev => ({ ...prev, avatar: publicUrl }));
      } catch (err) {
        console.error('Error uploading avatar:', err);
        setErrorMessage('Erro ao carregar avatar.');
        setTimeout(() => setErrorMessage(null), 5000);
      }
    }
  };

  // Filtragem de Comissões
  const filteredCommissions = useMemo(() => {
    const userMap = new Map<string, User>(users.map(u => [u.id, u] as [string, User]));
    const orderAffiliateMap = new Map<string, string>(orders.map(o => [o.id, o.affiliateId || ''] as [string, string]));
    const affiliateSearch = commissionAffiliateSearch.toLowerCase();

    return commissions.filter(c => {
      const recipient = userMap.get(c.userId);
      const originatingAffiliateId = orderAffiliateMap.get(c.orderId);
      const originatingAffiliate = originatingAffiliateId ? userMap.get(originatingAffiliateId) : null;

      const matchesStatus = statusFilter === 'ALL' || c.status === statusFilter;
      const releaseDate = new Date(c.releaseDate);

      const start = dateFilterStart ? new Date(dateFilterStart + 'T00:00:00') : null;
      const end = dateFilterEnd ? new Date(dateFilterEnd + 'T23:59:59') : null;

      const matchesStart = !start || releaseDate >= start;
      const matchesEnd = !end || releaseDate <= end;

      // Filtro por Afiliado/Gestor (Busca pelo nome do destinatário da comissão)
      const matchesAffiliate = !commissionAffiliateSearch ||
        (recipient?.name || '').toLowerCase().includes(affiliateSearch);

      // Filtro por Gestor (Comissões do próprio gestor + de todos os afiliados dele)
      const matchesManager = commissionManagerFilter === 'ALL' ||
        recipient?.id === commissionManagerFilter ||
        recipient?.managerId === commissionManagerFilter;

      // Filtro por Mês (Release Date)
      let matchesMonth = true;
      if (commissionMonthFilter) {
        const releaseMonthStr = c.releaseDate.substring(0, 7); // YYYY-MM
        matchesMonth = releaseMonthStr === commissionMonthFilter;
      }

      return matchesStatus && matchesStart && matchesEnd && matchesAffiliate && matchesManager && matchesMonth;
    });
  }, [commissions, users, orders, statusFilter, dateFilterStart, dateFilterEnd, commissionAffiliateSearch, commissionManagerFilter, commissionMonthFilter]);

  // Totais das Comissões Filtradas
  const commissionTotals = useMemo(() => {
    const userMap = new Map<string, User>(users.map(u => [u.id, u] as [string, User]));
    return filteredCommissions.reduce((acc, c) => {
      const recipient = userMap.get(c.userId);
      if (recipient?.role === UserRole.MANAGER) {
        acc.managerTotal += c.amount;
      } else if (recipient?.role === UserRole.AFFILIATE) {
        acc.affiliateTotal += c.amount;
      }
      acc.grandTotal += c.amount;
      return acc;
    }, { affiliateTotal: 0, managerTotal: 0, grandTotal: 0 });
  }, [filteredCommissions, users]);

  // Filtragem de Pedidos
  const filteredOrders = useMemo(() => {
    const userMap = new Map<string, string>(users.map(u => [u.id, u.name]));
    const searchStr = orderSearchTerm.toLowerCase();

    return orders.filter(o => {
      const customerName = userMap.get(o.customerId) || '';
      const matchesSearch = (o.id || '').toLowerCase().includes(searchStr) || (customerName || '').toLowerCase().includes(searchStr);

      const matchesStatus = orderStatusFilter === 'ALL' ||
        (orderStatusFilter === OrderStatus.PENDING && o.status === OrderStatus.PENDING) ||
        (orderStatusFilter === OrderStatus.APPROVED && o.status === OrderStatus.APPROVED && (!o.shippingLabelUrl || o.shippingLabelUrl === '')) ||
        (orderStatusFilter === OrderStatus.LABEL_GENERATED && (o.status === OrderStatus.LABEL_GENERATED || o.status === OrderStatus.PRINT_LABEL || (o.status === OrderStatus.APPROVED && o.shippingLabelUrl && o.shippingLabelUrl !== ''))) ||
        (orderStatusFilter === OrderStatus.PRINT_LABEL && o.status === OrderStatus.PRINT_LABEL) ||
        (orderStatusFilter === OrderStatus.IN_TRANSIT && (o.status === OrderStatus.IN_TRANSIT || (o.status as string) === 'SHIPPED')) ||
        (orderStatusFilter === OrderStatus.DELIVERED && o.status === OrderStatus.DELIVERED) ||
        (orderStatusFilter === OrderStatus.CANCELLED && o.status === OrderStatus.CANCELLED) ||
        (orderStatusFilter === OrderStatus.REFUNDED && o.status === OrderStatus.REFUNDED);

      const orderDate = new Date(o.createdAt);
      const start = orderDateStart ? new Date(orderDateStart + 'T00:00:00') : null;
      const end = orderDateEnd ? new Date(orderDateEnd + 'T23:59:59') : null;

      const matchesStart = !start || orderDate >= start;
      const matchesEnd = !end || orderDate <= end;

      // Filtro por Mês (YYYY-MM)
      let matchesMonth = true;
      if (orderMonthFilter) {
        const orderMonthStr = o.createdAt.substring(0, 7); // YYYY-MM
        matchesMonth = orderMonthStr === orderMonthFilter;
      }

      const matchesAffiliate = orderAffiliateFilter === 'ALL' || o.affiliateId === orderAffiliateFilter;
      const matchesManager = orderManagerFilter === 'ALL' || o.managerId === orderManagerFilter;
      const matchesCampaign = orderCampaignFilter === 'ALL' || o.campaignId === orderCampaignFilter;

      return matchesSearch && matchesStatus && matchesStart && matchesEnd && matchesMonth && matchesAffiliate && matchesManager && matchesCampaign;
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders, users, orderSearchTerm, orderStatusFilter, orderDateStart, orderDateEnd, orderMonthFilter, orderAffiliateFilter, orderManagerFilter, orderCampaignFilter]);

  const handleBulkPayment = () => {
    const ids = Array.from(selectedCommissionIds);
    if (ids.length === 0) return;

    const todayStr = new Date().toISOString().split('T')[0];
    const invalidCommissions = ids.filter(id => {
      const c = commissions.find(comm => comm.id === id);
      return c && c.releaseDate.split('T')[0] !== todayStr;
    });

    if (invalidCommissions.length > 0) {
      setErrorMessage(`Erro: Você selecionou ${invalidCommissions.length} comissões fora da data de liberação (${new Date().toLocaleDateString()}).`);
      setTimeout(() => setErrorMessage(null), 5000);
      return;
    }

    if (window.confirm(`Deseja liquidar ${ids.length} comissões selecionadas agora? O status será alterado para PAGO.`)) {
      ids.forEach(id => {
        const commission = commissions.find(c => c.id === id);
        if (commission) {
          onUpdateCommission(id, { status: 'RELEASED' });
        }
      });
      setSelectedCommissionIds(new Set());
      setSuccessMessage('Liquidação em lote processada com sucesso!');
      setTimeout(() => setSuccessMessage(null), 5000);
    }
  };

  const handleSinglePayment = (id: string) => {
    const commission = commissions.find(c => c.id === id);
    if (commission) {
      const todayStr = new Date().toISOString().split('T')[0];
      const releaseDateStr = commission.releaseDate.split('T')[0];

      if (releaseDateStr !== todayStr) {
        setErrorMessage(`Atenção: Esta comissão possui data de liberação (${new Date(commission.releaseDate).toLocaleDateString()}) diferente de hoje.`);
        setTimeout(() => setErrorMessage(null), 5000);
        return;
      }

      onUpdateCommission(id, { status: 'RELEASED' });
      setSuccessMessage('Liquidação processada: Status alterado para PAGO.');
      setTimeout(() => setSuccessMessage(null), 5000);
    }
  };

  const handleMigration = async () => {
    if (!window.confirm('Iniciar migração de imagens Base64 para Storage? Isso corrigirá a lentidão.')) return;

    console.log('[Migration] Iniciando...');
    let migratedCount = 0;

    try {
      // 1. Migrate Products
      for (const p of products) {
        let hasBase64 = false;
        const newImages = await Promise.all(p.images.map(async (img, idx) => {
          if (img.startsWith('data:image')) {
            hasBase64 = true;
            console.log(`[Migration] Migrando imagem ${idx + 1} do produto: ${p.name}`);

            // Convert base64 to Blob
            const res = await fetch(img);
            const blob = await res.blob();

            const fileName = `migrated_${p.id}_${idx}_${Date.now()}.jpg`;
            const { data, error } = await supabase.storage
              .from('onbio-images')
              .upload(`products/${fileName}`, blob, { contentType: 'image/jpeg' });

            if (error) throw error;

            const { data: { publicUrl } } = supabase.storage
              .from('onbio-images')
              .getPublicUrl(data.path);

            return publicUrl;
          }
          return img;
        }));

        if (hasBase64) {
          console.log(`[Migration] Atualizando produto ${p.name} no banco...`);
          const { error } = await supabase
            .from('products')
            .update({ images: newImages })
            .eq('id', p.id);

          if (error) throw error;
          migratedCount++;
        }
      }

      // 2. Migrate Site Customization (Banners and Logo)
      const { data: config } = await supabase.from('site_customization').select('*').single();
      if (config) {
        let needsUpdate = false;
        const updates: any = {};

        // Migrate Logo
        if (config.logo?.startsWith('data:image')) {
          console.log('[Migration] Migrando Logo...');
          const res = await fetch(config.logo);
          const blob = await res.blob();
          const { data, error } = await supabase.storage
            .from('onbio-images')
            .upload(`branding/migrated_logo_${Date.now()}.jpg`, blob, { contentType: 'image/jpeg' });
          if (!error) {
            const { data: { publicUrl } } = supabase.storage.from('onbio-images').getPublicUrl(data.path);
            updates.logo = publicUrl;
            needsUpdate = true;
          }
        }

        // Migrate Banners
        if (config.banners?.some((b: string) => b.startsWith('data:image'))) {
          console.log('[Migration] Migrando Banners...');
          const newBanners = await Promise.all(config.banners.map(async (b: string, idx: number) => {
            if (b.startsWith('data:image')) {
              const res = await fetch(b);
              const blob = await res.blob();
              const { data, error } = await supabase.storage
                .from('onbio-images')
                .upload(`banners/migrated_banner_${idx}_${Date.now()}.jpg`, blob, { contentType: 'image/jpeg' });
              if (!error) {
                const { data: { publicUrl } } = supabase.storage.from('onbio-images').getPublicUrl(data.path);
                return publicUrl;
              }
            }
            return b;
          }));
          updates.banners = newBanners;
          needsUpdate = true;
        }

        if (needsUpdate) {
          await supabase.from('site_customization').update(updates).eq('id', config.id);
          console.log('[Migration] Configurações do site atualizadas.');
        }
      }

      setSuccessMessage(`Sucesso! ${migratedCount} produtos migrados.`);
      setTimeout(() => setSuccessMessage(null), 5000);
      if (onLoadUsers) onLoadUsers(); // Trigger refresh if available
    } catch (err) {
      console.error('[Migration] Erro:', err);
      setErrorMessage('Erro durante a migração. Verifique o console.');
      setTimeout(() => setErrorMessage(null), 5000);
    }
  };

  const toggleSelection = (id: string) => {
    setSelectedCommissionIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>, field: 'logo' | 'banner' | 'footer_image') => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        // Logo: mantém compressão leve para arquivos menores. Banner e rodapé: sem compressão para qualidade máxima.
        const uploadData = field === 'logo'
          ? await compressImage(file, 600, 0.85) as Blob
          : file;

        const pathPrefix = field === 'logo' ? 'branding' : (field === 'footer_image' ? 'branding' : 'banners');
        // Sanitiza o nome do arquivo para remover acentos, caracteres especiais e espaços
        const cleanName = file.name
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '') // remove acentos
          .replace(/[^a-zA-Z0-9.-]/g, '_'); // substitui caracteres inválidos por underline

        const fileName = `${field}_${Date.now()}_${cleanName}`;

        const { data, error } = await supabase.storage
          .from('onbio-images')
          .upload(`${pathPrefix}/${fileName}`, uploadData, { contentType: file.type || 'image/webp' });

        if (error) throw error;

        const { data: { publicUrl } } = supabase.storage
          .from('onbio-images')
          .getPublicUrl(data.path);

        if (field === 'logo') {
          onUpdateCustomization({ ...customization, logo: publicUrl });
        } else if (field === 'footer_image') {
          onUpdateCustomization({ ...customization, footerImageUrl: publicUrl });
        } else {
          if (customization.banners.length < 3) {
            onUpdateCustomization({
              ...customization,
              banners: [...customization.banners, publicUrl]
            });
          } else {
            setErrorMessage('Limite máximo de 3 banners atingido.');
            setTimeout(() => setErrorMessage(null), 5000);
          }
        }
      } catch (err) {
        console.error('Error uploading file:', err);
        setErrorMessage('Erro ao carregar arquivo.');
        setTimeout(() => setErrorMessage(null), 5000);
      }
    }
  };

  const handleRemoveBanner = (idx: number) => {
    onUpdateCustomization({
      ...customization,
      banners: customization.banners.filter((_, i) => i !== idx)
    });
  };

  const handleRemoveFooterImage = () => {
    onUpdateCustomization({
      ...customization,
      footerImageUrl: undefined
    });
  };

  const toggleOrderSelection = (id: string) => {
    setSelectedOrderIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkGenerateLabels = async () => {
    const ids = Array.from(selectedOrderIds);
    if (ids.length === 0) return;

    if (!window.confirm(`Deseja gerar etiquetas para ${ids.length} pedidos selecionados?`)) return;

    setIsBulkGeneratingLabels(true);
    let successCount = 0;
    let errorCount = 0;

    for (const id of ids) {
      try {
        const order = orders.find(o => o.id === id);
        // Robust check: ensure it's approved AND doesn't have a label yet
        if (order && !order.shippingLabelUrl && !order.labelId && order.status === OrderStatus.APPROVED) {
          await handleGenerateLabel(id as string);
          successCount++;
        } else {
          console.log(`[AdminView] Ignorando pedido ${id} na geração em massa: já possui etiqueta ou não está aprovado.`);
        }
      } catch (err) {
        console.error(`Erro ao gerar etiqueta para pedido ${id}:`, err);
        errorCount++;
      }
    }

    setIsBulkGeneratingLabels(false);
    setSelectedOrderIds(new Set());

    if (successCount > 0) {
      setSuccessMessage(`${successCount} etiquetas geradas com sucesso!`);
      setTimeout(() => setSuccessMessage(null), 5000);
    }
    if (errorCount > 0) {
      setErrorMessage(`Erro ao gerar ${errorCount} etiquetas. Verifique o console.`);
      setTimeout(() => setErrorMessage(null), 5000);
    }
  };

  const filteredTotalSales = useMemo(() => filteredOrders.filter(o => o.status !== OrderStatus.CANCELLED && o.status !== OrderStatus.REFUNDED).reduce((acc, o) => acc + o.total, 0), [filteredOrders]);
  const filteredTotalShipping = useMemo(() => filteredOrders.filter(o => o.status !== OrderStatus.CANCELLED && o.status !== OrderStatus.REFUNDED).reduce((acc, o) => acc + (o.shippingCost || 0), 0), [filteredOrders]);
  const filteredTotalNet = useMemo(() => filteredOrders.filter(o => o.status !== OrderStatus.CANCELLED && o.status !== OrderStatus.REFUNDED).reduce((acc, o) => acc + (o.total - (o.shippingCost || 0)), 0), [filteredOrders]);
  const filteredTotalPlatform = useMemo(() => filteredOrders.filter(o => o.status !== OrderStatus.CANCELLED && o.status !== OrderStatus.REFUNDED).reduce((acc, o) => acc + (o.platform_commission || 0), 0), [filteredOrders]);

  const filteredTotalCommissions = useMemo(() => {
    const orderIds = new Set(filteredOrders.filter(o => o.status !== OrderStatus.CANCELLED && o.status !== OrderStatus.REFUNDED).map(o => o.id));
    return commissions
      .filter(c => orderIds.has(c.orderId) && c.status !== 'BLOCKED')
      .reduce((acc, c) => acc + c.amount, 0);
  }, [filteredOrders, commissions]);

  const { countPendingPayment, countPendingApproval } = useMemo(() => {
    let pendingPayment = 0;
    let pendingApproval = 0;
    affiliateRequests.forEach(req => {
      if (req.status === 'PENDING_PAYMENT') pendingPayment++;
      else if (req.status === 'PENDING') pendingApproval++;
    });
    return { countPendingPayment: pendingPayment, countPendingApproval: pendingApproval };
  }, [affiliateRequests]);

  const filteredAffiliateRequests = useMemo(() => {
    return affiliateRequests.filter(req => affiliateFilter === 'ALL' || req.status === affiliateFilter);
  }, [affiliateRequests, affiliateFilter]);

  const filteredUsers = useMemo(() => {
    const userMap = new Map(users.map(u => [u.id, u]));

    const isUserInDownline = (userId: string, targetManagerId: string): boolean => {
      let currentId: string | undefined = userId;
      let depth = 0;
      while (currentId && depth < 20) {
        const u = userMap.get(currentId);
        if (!u || !u.managerId) return false;
        if (u.managerId === targetManagerId) return true;
        currentId = u.managerId;
        depth++;
      }
      return false;
    };

    return users.filter(u => {
      const matchesSearch = (u.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (u.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (u.cpf || '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesRole = userRoleFilter === 'ALL' || u.role === userRoleFilter;
      const matchesManager = userManagerFilter === 'ALL' || u.id === userManagerFilter || isUserInDownline(u.id, userManagerFilter);
      const matchesCity = !userCityFilter || (u.address?.city || '').toLowerCase().includes(userCityFilter.toLowerCase());
      const matchesState = !userStateFilter || (u.address?.state || '').toUpperCase() === userStateFilter.toUpperCase();
      const matchesDeletion = !showDeletionRequests || !!u.deletedAt;

      return matchesSearch && matchesRole && matchesManager && matchesCity && matchesState && matchesDeletion;
    }).sort((a, b) => {
      if (showDeletionRequests) return new Date(b.deletedAt!).getTime() - new Date(a.deletedAt!).getTime();
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [users, searchTerm, userRoleFilter, userManagerFilter, userCityFilter, userStateFilter, showDeletionRequests]);

  const SidebarItem = ({ id, label, badge, icon }: { id: typeof activeTab, label: string, badge?: number, icon?: React.ReactNode }) => (
    <button
      onClick={() => { setActiveTab(id); setIsSidebarOpen(false); }}
      className={`w-full text-left px-4 py-1.5 text-sm transition-all flex items-center justify-between rounded-xl ${activeTab === id
        ? 'bg-[#5c56e9] text-white font-black shadow-lg shadow-indigo-100/50'
        : 'text-slate-500 hover:text-[#002b5c] font-bold hover:bg-white hover:shadow-md border border-transparent hover:border-slate-100'
        }`}
    >
      <span className="flex items-center gap-3">
        {icon}
        {label}
      </span>
      {badge && badge > 0 && (
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${activeTab === id ? 'bg-white text-indigo-600' : 'bg-red-600 text-white animate-pulse'}`}>
          {badge}
        </span>
      )}
    </button>
  );

  return (
    <div className="flex bg-slate-50 min-h-[calc(100vh-5rem)] animate-in fade-in relative">
      {/* Overlay */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[250]"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      <aside className={`fixed top-0 left-0 h-full w-64 bg-white border-r border-slate-100 flex flex-col p-4 space-y-6 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] z-[300] transition-transform duration-300 ease-in-out ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center justify-between mb-2">
          <span className="font-black text-indigo-900 text-xl italic tracking-tighter uppercase">Menu</span>
          <button onClick={() => setIsSidebarOpen(false)} className="p-2 bg-slate-100 text-slate-500 rounded-xl hover:bg-slate-200 transition-colors">
            <X size={20} />
          </button>
        </div>

        <div>
          <p className="text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1 ml-2">GESTÃO E OPERAÇÕES</p>
          <nav className="space-y-1">
            <SidebarItem id="orders" label="Pedidos" badge={orders.filter(o => o.status === OrderStatus.PENDING || (o.status === OrderStatus.APPROVED && !o.shippingLabelUrl)).length} icon={<ShoppingBag size={18} />} />
            <SidebarItem id="affiliations" label="Afiliações" badge={affiliateRequests.length} icon={<UserPlus size={18} />} />
            <SidebarItem id="users" label="Usuários" icon={<Users size={18} />} />
            <SidebarItem id="performance" label="Gestão de Performance" icon={<Target size={18} />} />
            <SidebarItem id="products" label="Produtos" icon={<Package size={18} />} />
            <SidebarItem id="categories" label="Categorias" icon={<LayoutList size={18} />} />
          </nav>
        </div>

        <div>
          <p className="text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1 ml-2">FINANCEIRO</p>
          <nav className="space-y-1">
            <SidebarItem id="withdrawals" label="Saques Parceiros" badge={withdrawalRequests.filter(r => r.status === 'PENDING').length} icon={<Wallet size={18} />} />
            <SidebarItem id="finance" label="Saque Plataforma" icon={<Banknote size={18} />} />
            <SidebarItem id="payments" label="Comissões" icon={<DollarSign size={18} />} />
          </nav>
        </div>

        <div>
          <p className="text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1 ml-2">MARKETING E VENDAS</p>
          <nav className="space-y-1">
            <SidebarItem id="analytics" label="Desempenho" icon={<Activity size={18} />} />
            <SidebarItem id="campaigns" label="Campanhas" icon={<Megaphone size={18} />} />
            <SidebarItem id="coupons" label="Cupons" icon={<Ticket size={18} />} />
            <SidebarItem id="testimonials" label="Depoimentos" icon={<Star size={18} />} />
          </nav>
        </div>

        <div>
          <p className="text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1 ml-2">CONFIGURAÇÕES</p>
          <nav className="space-y-1">
            <SidebarItem id="config" label="Configurações Gerais" icon={<Settings size={18} />} />
            <SidebarItem id="home-comercial" label="Home Comercial V2" icon={<Layers size={18} />} />
            <SidebarItem id="bling" label="Integração Bling" badge={blingQueue.filter(q => q.status === 'error').length} icon={<Database size={18} />} />
            <SidebarItem id="contracts" label="Contratos" icon={<ShieldCheck size={18} />} />
          </nav>
        </div>
      </aside>

      <main className="flex-1 w-full px-4 sm:px-8 pt-1 pb-6 sm:pt-1.5 sm:pb-10 space-y-2 sm:space-y-3 relative">
        {(successMessage || errorMessage) && (
          <div className="fixed top-8 right-8 z-[200] w-full max-w-sm pointer-events-none">
            <div className="pointer-events-auto">
              {successMessage && <Alert type="success" message={successMessage} />}
              {errorMessage && <Alert type="error" message={errorMessage} />}
            </div>
          </div>
        )}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsSidebarOpen(true)}
              className="p-3 bg-white border border-slate-200 rounded-xl text-slate-600 shadow-sm hover:bg-slate-50 transition-colors"
            >
              <Menu size={24} />
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-[#002b5c] italic tracking-tight uppercase">GCV - Gestão Central de Vendas</h1>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {/* Cards removidos do header global */}
          </div>
        </header>

        <div className="animate-in slide-in-from-bottom-4 duration-500">



          {activeTab === 'affiliations' && (
            <div className="space-y-6">
              <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Afiliações</h3>
                <p className="text-xs text-slate-500 font-bold uppercase tracking-widest mt-0.5">Analise os perfis enviados pelos gestores de rede antes de liberar o acesso</p>
              </div>

              {/* Cards de KPI Filtráveis */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {/* Card 1: Aguardando Pagamento */}
                <div
                  onClick={() => setAffiliateFilter(prev => prev === 'PENDING_PAYMENT' ? 'ALL' : 'PENDING_PAYMENT')}
                  className={`cursor-pointer p-6 rounded-[2rem] border shadow-sm flex items-center gap-4 group transition-all duration-300 ${affiliateFilter === 'PENDING_PAYMENT'
                    ? 'bg-amber-50 border-amber-300 text-amber-900 shadow-md ring-2 ring-amber-300/30'
                    : 'bg-white border-slate-100 hover:border-amber-200 hover:bg-amber-50/5'
                    }`}
                >
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110 ${affiliateFilter === 'PENDING_PAYMENT' ? 'bg-amber-100 text-amber-700' : 'bg-amber-50 text-amber-600'
                    }`}>
                    <Clock size={24} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1.5 truncate">Aguardando Pagamento</p>
                    <p className="text-2xl font-black tracking-tighter leading-none">{countPendingPayment}</p>
                  </div>
                </div>

                {/* Card 2: Aguardando Aprovação */}
                <div
                  onClick={() => setAffiliateFilter(prev => prev === 'PENDING' ? 'ALL' : 'PENDING')}
                  className={`cursor-pointer p-6 rounded-[2rem] border shadow-sm flex items-center gap-4 group transition-all duration-300 ${affiliateFilter === 'PENDING'
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-900 shadow-md ring-2 ring-indigo-300/30'
                    : 'bg-white border-slate-100 hover:border-indigo-100 hover:bg-indigo-50/5'
                    }`}
                >
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110 ${affiliateFilter === 'PENDING' ? 'bg-indigo-100 text-indigo-700' : 'bg-indigo-50 text-indigo-600'
                    }`}>
                    <CheckCircle size={24} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1.5 truncate">Aguardando Aprovação</p>
                    <p className="text-2xl font-black tracking-tighter leading-none">{countPendingApproval}</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6">
                {filteredAffiliateRequests.length === 0 ? (
                  <div className="bg-white py-24 rounded-[2.5rem] border border-slate-200 border-dashed text-center">
                    <UserPlus className="mx-auto text-slate-200 mb-4" size={48} />
                    <p className="text-sm font-black text-slate-400 uppercase tracking-widest">
                      {affiliateFilter === 'ALL'
                        ? 'Nenhuma solicitação pendente no momento.'
                        : affiliateFilter === 'PENDING_PAYMENT'
                          ? 'Nenhuma solicitação aguardando pagamento.'
                          : 'Nenhuma solicitação aguardando aprovação.'
                      }
                    </p>
                  </div>
                ) : (
                  filteredAffiliateRequests.map(req => {
                    const manager = users.find(u => u.id === req.managerId);
                    const isPendingPayment = req.status === 'PENDING_PAYMENT';
                    return (
                      <div key={req.id} className={`bg-white rounded-[2rem] border-2 p-8 shadow-sm transition-all group relative overflow-hidden ${isPendingPayment
                        ? 'border-amber-200 hover:border-amber-300 bg-amber-50/5'
                        : 'border-slate-200 hover:border-indigo-100'
                        }`}>
                        {/* Status Badge */}
                        <div className="absolute top-0 right-0">
                          <span className={`px-4 py-1.5 rounded-bl-2xl text-[8px] font-black uppercase tracking-widest ${isPendingPayment
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-emerald-100 text-emerald-700'
                            }`}>
                            {isPendingPayment ? 'Aguardando Pagamento' : 'Aguardando Aprovação'}
                          </span>
                        </div>

                        <div className="flex flex-col lg:flex-row justify-between gap-10">
                          <div className="flex-1 space-y-8">
                            <div className="flex items-center gap-4 border-b border-slate-50 pb-6">
                              <div className="w-14 h-14 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center font-black text-xl shadow-inner">
                                {req.data.name?.charAt(0)}
                              </div>
                              <div>
                                <h4 className="text-2xl font-black text-slate-900 tracking-tighter leading-none mb-1">{req.data.name}</h4>
                                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                  Enviado por: <span className="text-indigo-600">{manager?.name}</span> • {new Date(req.createdAt).toLocaleDateString()}
                                </p>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                              <div className="space-y-4">
                                <p className="text-[10px] font-black uppercase text-slate-400 tracking-[0.2em] flex items-center gap-2"><Fingerprint size={12} /> Dados Pessoais</p>
                                <div className="space-y-1">
                                  <p className="text-sm font-bold text-slate-700">{req.data.email}</p>
                                  <p className="text-xs text-slate-400 font-medium">CPF: {maskValue(req.data.cpf)}</p>
                                  <p className="text-xs text-slate-400 font-medium">Fone: {req.data.phone}</p>
                                </div>
                              </div>
                              <div className="space-y-4">
                                <p className="text-[10px] font-black uppercase text-slate-400 tracking-[0.2em] flex items-center gap-2"><MapPin size={12} /> Localização</p>
                                <div className="space-y-1">
                                  <p className="text-sm font-bold text-slate-700">{req.data.address?.city} - {req.data.address?.state}</p>
                                  <p className="text-xs text-slate-400 font-medium">{req.data.address?.neighborhood}</p>
                                  <p className="text-xs text-slate-400 font-medium">CEP: {req.data.address?.zipCode}</p>
                                </div>
                              </div>
                              <div className="space-y-4">
                                <p className="text-[10px] font-black uppercase text-slate-400 tracking-[0.2em] flex items-center gap-2"><Banknote size={12} /> Financeiro (PIX)</p>
                                <div className="space-y-1">
                                  <p className="text-sm font-black text-emerald-600 truncate">{req.data.bankAccount?.pixKey}</p>
                                  <p className="text-xs text-slate-400 font-medium">{req.data.bankAccount?.bankName}</p>
                                </div>
                              </div>
                            </div>
                          </div>
                          <div className="lg:w-64 flex flex-col justify-center gap-3">
                            <button
                              onClick={() => !isPendingPayment && onApproveAffiliate(req.id)}
                              disabled={isPendingPayment}
                              className={`w-full py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-xl flex items-center justify-center gap-2 transition-all ${isPendingPayment
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed shadow-none'
                                : 'bg-[#002b5c] text-white hover:brightness-125'
                                }`}
                              title={isPendingPayment ? 'Aprovação bloqueada: candidato ainda não realizou o pagamento do Kit' : 'Aprovar novo parceiro de rede'}
                            >
                              <CheckCircle size={16} /> {isPendingPayment ? 'Aprovação Bloqueada' : 'Aprovar Acesso'}
                            </button>
                            <button onClick={() => onRejectAffiliate(req.id)} className="w-full bg-red-50 text-red-600 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-red-100 transition-all"><XCircle size={16} /> Recusar</button>
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-500">
              {/* Cabeçalho do Módulo */}
              <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
                <div>
                  <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Controle de Pedidos</h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Acompanhamento e logística de vendas</p>
                </div>
                <button
                  onClick={() => setShowOrderFilters(!showOrderFilters)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${showOrderFilters ? 'bg-[#002b5c] text-white shadow-md' : 'bg-slate-50 text-slate-500 border border-slate-100 hover:bg-slate-100'}`}
                >
                  <Filter size={14} />
                  Filtrar
                </button>
              </div>

              {/* Filtros */}
              {showOrderFilters && (
                <div className="bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm space-y-3 animate-in slide-in-from-top-2 duration-200">
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center ml-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Pesquisar Pedido</label>
                      {isBackgroundSyncing && (
                        <span className="text-[8px] text-indigo-600 font-black uppercase tracking-widest flex items-center gap-1 animate-pulse">
                          <RefreshCw size={10} className="animate-spin" />
                          Atualizando Rastreios ({backgroundSyncCount} restando)
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
                      <input
                        type="text"
                        placeholder="Busque por ID ou nome do cliente..."
                        value={orderSearchTerm}
                        onChange={e => setOrderSearchTerm(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-100 pl-10 pr-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Status do Pedido</label>
                    <div className="relative">
                      <select
                        value={orderStatusFilter}
                        onChange={e => setOrderStatusFilter(e.target.value as any)}
                        className="w-full bg-slate-50 border border-slate-100 px-4 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
                      >
                        <option value="ALL">Todos os Status</option>
                        <option value={OrderStatus.PENDING}>⏳ Aguardando Pagamento</option>
                        <option value={OrderStatus.APPROVED}>✅ Pagamento Aprovado (s/ etiqueta)</option>
                        <option value={OrderStatus.LABEL_GENERATED}>📦 Preparando Envio (etiqueta gerada)</option>
                        <option value={OrderStatus.PRINT_LABEL}>🖨️ Imprimir Etiqueta</option>
                        <option value={OrderStatus.IN_TRANSIT}>🚚 Em Trânsito / Postado</option>
                        <option value={OrderStatus.DELIVERED}>✔️ Entregue</option>
                        <option value={OrderStatus.CANCELLED}>❌ Cancelado</option>
                        <option value={OrderStatus.REFUNDED}>↩️ Estornado</option>
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Filtrar por Mês</label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
                      <input type="month" value={orderMonthFilter} onChange={e => setOrderMonthFilter(e.target.value)} className="w-full bg-slate-50 border border-slate-100 pl-10 pr-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Campanha</label>
                    <div className="relative">
                      <select
                        value={orderCampaignFilter}
                        onChange={e => setOrderCampaignFilter(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-100 px-4 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
                      >
                        <option value="ALL">Todas as Campanhas</option>
                        {campaigns?.map(c => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col md:flex-row gap-3 items-end pt-3 border-t border-slate-50">
                  <div className="flex-1 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Data Início</label>
                      <input type="date" value={orderDateStart} onChange={e => setOrderDateStart(e.target.value)} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Data Fim</label>
                      <input type="date" value={orderDateEnd} onChange={e => setOrderDateEnd(e.target.value)} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Filtrar por Afiliado</label>
                      <div className="relative">
                        <select
                          value={orderAffiliateFilter}
                          onChange={e => setOrderAffiliateFilter(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-100 px-4 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
                        >
                          <option value="ALL">Todos os Afiliados / Parceiros</option>
                          {users.filter(u => 
                            [UserRole.AFFILIATE, UserRole.SUPERVISORA, UserRole.EMBAIXADORA, UserRole.DIRETORA_EXECUTIVA].includes(u.role) ||
                            orders.some(o => o.affiliateId === u.id)
                          ).sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(a => (
                            <option key={a.id} value={a.id}>{a.name}</option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Filtrar por Gestor</label>
                      <div className="relative">
                        <select
                          value={orderManagerFilter}
                          onChange={e => setOrderManagerFilter(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-100 px-4 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
                        >
                          <option value="ALL">Todos os Gestores</option>
                          {users.filter(u => 
                            [UserRole.MANAGER, UserRole.SUPERVISORA, UserRole.EMBAIXADORA, UserRole.DIRETORA_EXECUTIVA].includes(u.role) ||
                            orders.some(o => o.managerId === u.id)
                          ).sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(m => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                      </div>
                    </div>
                  </div>

                  {(orderSearchTerm || orderStatusFilter !== 'ALL' || orderDateStart || orderDateEnd || orderMonthFilter || orderAffiliateFilter !== 'ALL' || orderManagerFilter !== 'ALL') && (
                    <button
                      onClick={() => {
                        setOrderSearchTerm('');
                        setOrderStatusFilter('ALL');
                        setOrderDateStart('');
                        setOrderDateEnd('');
                        setOrderMonthFilter('');
                        setOrderAffiliateFilter('ALL');
                        setOrderManagerFilter('ALL');
                      }}
                      className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all border border-transparent hover:border-red-100 group mb-0.5"
                      title="Limpar Filtros"
                    >
                      <X size={18} className="group-hover:rotate-90 transition-transform" />
                    </button>
                  )}
                </div>
              </div>
              )}

              {/* Cards de KPI Filtrados */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                <div className="bg-gradient-to-br from-white to-slate-50/50 p-3.5 rounded-2xl border border-slate-100 hover:border-teal-100/50 shadow-sm hover:shadow-md flex items-center gap-3.5 group transition-all">
                  <div className="w-9 h-9 bg-teal-50 text-teal-600 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                    <Hash size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] xl:text-[8px] 2xl:text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1 truncate">Qtde de Pedidos</p>
                    <p className="text-lg xl:text-base 2xl:text-xl font-black text-teal-600 tracking-tighter leading-none truncate">{filteredOrders.length}</p>
                  </div>
                </div>

                <div className="bg-gradient-to-br from-white to-slate-50/50 p-3.5 rounded-2xl border border-slate-100 hover:border-slate-200/80 shadow-sm hover:shadow-md flex items-center gap-3.5 group transition-all">
                  <div className="w-9 h-9 bg-blue-50 text-[#002b5c] rounded-xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                    <TrendingUp size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] xl:text-[8px] 2xl:text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1 truncate">Total Bruto</p>
                    <p className="text-lg xl:text-base 2xl:text-xl font-black text-slate-900 tracking-tighter leading-none truncate">R$ {formatCurrency(filteredTotalSales)}</p>
                  </div>
                </div>

                <div className="bg-gradient-to-br from-white to-slate-50/50 p-3.5 rounded-2xl border border-slate-100 hover:border-indigo-100/50 shadow-sm hover:shadow-md flex items-center gap-3.5 group transition-all">
                  <div className="w-9 h-9 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                    <Zap size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] xl:text-[8px] 2xl:text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1 truncate">Liquido s/Frete</p>
                    <p className="text-lg xl:text-base 2xl:text-xl font-black text-indigo-600 tracking-tighter leading-none truncate">R$ {formatCurrency(filteredTotalNet)}</p>
                  </div>
                </div>

                <div className="bg-gradient-to-br from-white to-slate-50/50 p-3.5 rounded-2xl border border-slate-100 hover:border-slate-200/80 shadow-sm hover:shadow-md flex items-center gap-3.5 group transition-all">
                  <div className="w-9 h-9 bg-slate-50 text-slate-500 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                    <Truck size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] xl:text-[8px] 2xl:text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1 truncate">Total do frete</p>
                    <p className="text-lg xl:text-base 2xl:text-xl font-black text-slate-500 tracking-tighter leading-none truncate">R$ {formatCurrency(filteredTotalShipping)}</p>
                  </div>
                </div>

                <div className="bg-gradient-to-br from-white to-slate-50/50 p-3.5 rounded-2xl border border-slate-100 hover:border-green-100/50 shadow-sm hover:shadow-md flex items-center gap-3.5 group transition-all">
                  <div className="w-9 h-9 bg-green-50 text-green-600 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                    <DollarSign size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] xl:text-[8px] 2xl:text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1 truncate">Comissões</p>
                    <p className="text-lg xl:text-base 2xl:text-xl font-black text-green-600 tracking-tighter leading-none truncate">R$ {formatCurrency(filteredTotalCommissions)}</p>
                  </div>
                </div>

                <div className="bg-gradient-to-br from-white to-slate-50/50 p-3.5 rounded-2xl border border-slate-100 hover:border-amber-100/50 shadow-sm hover:shadow-md flex items-center gap-3.5 group transition-all">
                  <div className="w-9 h-9 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                    <Zap size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] xl:text-[8px] 2xl:text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1 truncate">Plataforma</p>
                    <p className="text-lg xl:text-base 2xl:text-xl font-black text-amber-600 tracking-tighter leading-none truncate">R$ {formatCurrency(filteredTotalPlatform)}</p>
                  </div>
                </div>
              </div>

              {/* Barra de Ações em Massa */}
              {selectedOrderIds.size > 0 && (
                <div className="bg-[#002b5c] text-white p-4 rounded-xl shadow-xl flex items-center justify-between sticky top-6 z-50 animate-in slide-in-from-top-4 duration-300">
                  <div className="flex items-center gap-4">
                    <div className="w-9 h-9 bg-white/10 rounded-xl flex items-center justify-center">
                      <Layers size={18} className="text-white" />
                    </div>
                    <div>
                      <p className="text-xs font-black tracking-tight">{selectedOrderIds.size} {selectedOrderIds.size === 1 ? 'pedido selecionado' : 'pedidos selecionados'}</p>
                      <button onClick={() => setSelectedOrderIds(new Set())} className="text-[9px] font-bold text-slate-300 hover:text-white uppercase tracking-widest transition-colors">Desmarcar todos</button>
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <button
                      onClick={() => {
                        orders
                          .filter(o => selectedOrderIds.has(o.id) && o.shippingLabelUrl)
                          .forEach(o => window.open(o.shippingLabelUrl, '_blank'));
                      }}
                      disabled={!Array.from(selectedOrderIds).some(id => orders.find(o => o.id === id)?.shippingLabelUrl)}
                      className="px-6 py-3 bg-indigo-500 text-white rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-indigo-600 transition-all flex items-center gap-2 disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <Printer size={14} />
                      Imprimir Selecionados
                    </button>
                    <button
                      onClick={handleBulkGenerateLabels}
                      disabled={isBulkGeneratingLabels}
                      className="px-6 py-3 bg-white text-[#002b5c] rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-100 transition-all flex items-center gap-2 disabled:opacity-50"
                    >
                      {isBulkGeneratingLabels ? (
                        <RefreshCw size={14} className="animate-spin" />
                      ) : (
                        <Receipt size={14} />
                      )}
                      Gerar Etiquetas em Massa
                    </button>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
                {(() => {
                  const paginated = filteredOrders.slice((ordersPage - 1) * ITEMS_PER_PAGE, ordersPage * ITEMS_PER_PAGE);
                  const totalPages = Math.ceil(filteredOrders.length / ITEMS_PER_PAGE);

                  return (
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase font-black tracking-widest border-b border-slate-100">
                        <tr>
                          <th className="px-4 py-2.5 w-10">
                            <div className="flex items-center justify-center">
                              <input
                                type="checkbox"
                                className="w-4 h-4 rounded border-slate-200 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                checked={paginated.length > 0 && paginated.every(o => selectedOrderIds.has(o.id))}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  const next = new Set(selectedOrderIds);
                                  paginated.forEach(o => {
                                    if (checked) next.add(o.id);
                                    else next.delete(o.id);
                                  });
                                  setSelectedOrderIds(next);
                                }}
                              />
                            </div>
                          </th>
                          <th className="px-4 py-2.5">Código / Data</th>
                          <th className="px-4 py-2.5">Cliente</th>
                          <th className="px-4 py-2.5">Gestor/Afiliado</th>
                          <th className="px-4 py-2.5">Pagamento</th>
                          <th className="px-4 py-2.5 text-right">Preço</th>
                          <th className="px-4 py-2.5 text-center">Status</th>
                          <th className="px-4 py-2.5 text-right">Logística</th>
                          <th className="px-4 py-2.5 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {paginated.map(o => {
                          // NORMALIZAÇÃO DE SEGURANÇA: Se o banco mandar SHIPPED, força para IN_TRANSIT
                          if ((o.status as string) === 'SHIPPED' || (o.status && String(o.status).trim().toUpperCase() === 'SHIPPED')) {
                            o.status = OrderStatus.IN_TRANSIT;
                          }
                          const customer = users.find(u => u.id === o.customerId);
                          const needsLabel = o.status === OrderStatus.APPROVED && !o.shippingLabelUrl && !o.labelId;
                          return (
                            <tr key={o.id} onClick={() => setSelectedOrderForView(o)} className={`transition-colors cursor-pointer group border-l-4 ${selectedOrderIds.has(o.id) ? 'bg-indigo-50/30 border-l-indigo-300' : needsLabel ? 'bg-amber-50/50 hover:bg-amber-50 border-l-amber-400' : 'hover:bg-slate-50 border-l-transparent'}`}>
                              <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-center">
                                  <input
                                    type="checkbox"
                                    className="w-4 h-4 rounded border-slate-200 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                    checked={selectedOrderIds.has(o.id)}
                                    onChange={() => toggleOrderSelection(o.id)}
                                  />
                                </div>
                              </td>
                              <td className="px-4 py-2.5">
                                <p className={`font-mono text-xs italic ${(o.status === OrderStatus.PENDING || (o.status === OrderStatus.APPROVED && !o.shippingLabelUrl)) ? 'font-black text-[#002b5c]' : 'font-medium text-slate-900'} group-hover:text-[#002b5c]`}>#{o.id.slice(-8).toUpperCase()}</p>
                                <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">{new Date(o.createdAt).toLocaleDateString('pt-BR')} às {new Date(o.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
                              </td>
                              <td className="px-4 py-2.5">
                                <p className={`${(o.status === OrderStatus.PENDING || (o.status === OrderStatus.APPROVED && !o.shippingLabelUrl)) ? 'font-black text-[#002b5c]' : 'font-bold text-slate-900'} group-hover:text-[#002b5c] transition-colors`}>{customer?.name || o.customerName || 'Visitante'}</p>
                                <p className="text-[9px] text-slate-400 font-bold uppercase truncate max-w-[150px]">{customer?.email || o.customerEmail || '---'}</p>
                              </td>
                              <td className="px-4 py-2.5">
                                {(() => {
                                  const manager = users.find(u => u.id === o.managerId);
                                  const affiliate = users.find(u => u.id === o.affiliateId);
                                  if (!manager && !affiliate) return <span className="text-[9px] font-bold text-slate-300 uppercase italic">Venda Direta</span>;
                                  return (
                                    <div className="space-y-1">
                                      {manager && (
                                        <div className="flex items-center gap-1">
                                          <span className="text-[8px] font-black bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded uppercase tracking-tighter">Líder Direto</span>
                                          <span className="text-[10px] font-bold text-slate-700 truncate max-w-[100px]" title={manager.name}>{manager.name}</span>
                                        </div>
                                      )}
                                      {affiliate && (
                                        <div className="flex items-center gap-1">
                                          <span className="text-[8px] font-black bg-emerald-50 text-emerald-600 px-1.5 py-0.5 rounded uppercase tracking-tighter">Afiliado</span>
                                          <span className="text-[10px] font-bold text-slate-700 truncate max-w-[100px]" title={affiliate.name}>{affiliate.name}</span>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })()}
                              </td>
                              <td className="px-4 py-2.5">
                                {(() => {
                                  const isBalance = o.paymentMethod === 'COMMISSION_BALANCE';
                                  const balanceUsed = o.payment_data?.commissionBalanceUsed;
                                  const hasPartBalance = balanceUsed && balanceUsed > 0;
                                  
                                  let label = o.paymentMethod === 'PIX' ? 'PIX' :
                                              (o.paymentMethod === 'MERCADO_PAGO' || o.paymentMethod === 'CARD') ? 'Cartão' :
                                              o.paymentMethod === 'BOLETO' ? 'Boleto' :
                                              isBalance ? 'Saldo' : o.paymentMethod || '---';

                                  return (
                                    <div className="space-y-0.5">
                                      <span className={`inline-block text-[9px] font-black uppercase px-2 py-0.5 rounded ${
                                        isBalance ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-slate-50 text-slate-700 border border-slate-200/60'
                                      }`}>
                                        {label}
                                      </span>
                                      {hasPartBalance && !isBalance && (
                                        <div className="text-[8px] font-black text-emerald-600 uppercase tracking-tighter">
                                          + R$ {formatCurrency(balanceUsed)} Saldo
                                        </div>
                                      )}
                                    </div>
                                  );
                                })()}
                              </td>
                              <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                <div className="space-y-0.5">
                                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">Sub: R$ {formatCurrency(o.total - (o.shippingCost || 0))}</p>
                                  <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-tighter">Frete: R$ {formatCurrency(o.shippingCost || 0)}</p>
                                  <p className="font-black text-[#002b5c] text-base">R$ {formatCurrency(o.total)}</p>
                                </div>
                                {o.invoiceUrl && (
                                  <div className="mt-1">
                                    <a
                                      href={o.invoiceUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-[9px] font-black text-emerald-600 hover:text-emerald-700 uppercase tracking-widest flex items-center gap-1 justify-end"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <Receipt size={10} />
                                      NF-e Disponível
                                    </a>
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-center font-black uppercase text-[9px] tracking-widest" onClick={(e) => e.stopPropagation()}>
                                {(o.status === OrderStatus.LABEL_GENERATED || o.status === OrderStatus.PRINT_LABEL) ? (
                                  // Badge estático para pedidos com etiqueta gerada (não editável diretamente)
                                  <span className="px-3 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest bg-blue-50 text-blue-700">
                                    Preparando Envio
                                  </span>
                                ) : (
                                  // Dropdown interativo para demais status
                                  <select
                                    value={o.status}
                                    onChange={async (e) => {
                                      const newStatus = e.target.value as OrderStatus;
                                      const statusText =
                                        newStatus === OrderStatus.PENDING ? 'Aguardando Pagamento' :
                                          newStatus === OrderStatus.APPROVED ? 'Pagamento Aprovado' :
                                            newStatus === OrderStatus.IN_TRANSIT ? 'Postado / Em Trânsito' :
                                              newStatus === OrderStatus.DELIVERED ? 'Entregue' :
                                                newStatus === OrderStatus.CANCELLED ? 'Cancelado' : 'Estornado';
                                      if (confirm(`Deseja alterar o status do pedido #${o.id.slice(-6).toUpperCase()} para "${statusText}"?`)) {
                                        onUpdateOrderStatus(o.id, newStatus);
                                      }
                                    }}
                                    className={`px-3 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest border-0 cursor-pointer focus:ring-2 focus:ring-indigo-500/20 outline-none appearance-none text-center ${(o.status === OrderStatus.APPROVED && !o.shippingLabelUrl) ? 'bg-[#5c56e9]/10 text-[#5c56e9]' :
                                      o.status === OrderStatus.APPROVED ? 'bg-blue-50 text-blue-700' :
                                        o.status === OrderStatus.PENDING ? 'bg-orange-50 text-orange-700' :
                                          o.status === OrderStatus.IN_TRANSIT ? 'bg-cyan-50 text-cyan-700' :
                                            o.status === OrderStatus.DELIVERED ? 'bg-emerald-50 text-emerald-700' :
                                              'bg-red-50 text-red-700'
                                      }`}
                                    style={{ textAlignLast: 'center' }}
                                  >
                                    <option value={OrderStatus.PENDING} className="bg-white text-orange-700 font-bold">Aguardando Pagamento</option>
                                    <option value={OrderStatus.APPROVED} className="bg-white text-blue-700 font-bold">Pagamento Aprovado</option>
                                    <option value={OrderStatus.IN_TRANSIT} className="bg-white text-cyan-700 font-bold">Postado / Em Trânsito</option>
                                    <option value={OrderStatus.DELIVERED} className="bg-white text-emerald-700 font-bold">Entregue</option>
                                    <option value={OrderStatus.CANCELLED} className="bg-white text-red-700 font-bold">Cancelado</option>
                                    <option value={OrderStatus.REFUNDED} className="bg-white text-slate-700 font-bold">Estornado</option>
                                  </select>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                {o.trackingCode ? (
                                  <div className="inline-flex flex-col items-end gap-1">
                                    <div className="inline-flex items-center gap-1.5 bg-indigo-50 text-indigo-600 px-3 py-1 rounded-lg">
                                      <Truck size={10} />
                                      <span className="text-[9px] font-black uppercase tracking-tighter">{o.trackingCode}</span>
                                    </div>
                                    {logisticsConfig.isSandbox && (
                                      <span className="text-[7px] font-black uppercase tracking-widest text-amber-600 bg-amber-50 px-1 py-0.5 rounded border border-amber-200">
                                        Test
                                      </span>
                                    )}
                                    {o.shippingLabelUrl && (
                                      <a href={o.shippingLabelUrl} target="_blank" rel="noopener noreferrer" className="text-[8px] font-black text-indigo-400 hover:text-indigo-600 uppercase tracking-widest flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                        <Printer size={10} /> Imprimir
                                      </a>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-[9px] font-bold text-slate-300 uppercase tracking-widest italic">Aguardando</span>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                                <div className="flex justify-end gap-2">
                                  {/* Print button — expanded and green when label url exists */}
                                  {(o.shippingLabelUrl || o.labelId) && (
                                    <a
                                      href={o.shippingLabelUrl || '#'}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-600 hover:text-white transition-all shadow-sm flex items-center justify-center gap-2 px-4"
                                      title="Imprimir Etiqueta (Já Gerada)"
                                      onClick={(e) => {
                                        if (!o.shippingLabelUrl) {
                                          e.preventDefault();
                                          handleSyncTracking(o);
                                        }
                                      }}
                                    >
                                      <Printer size={18} />
                                      <span className="text-[10px] font-black uppercase tracking-tighter">Gerada</span>
                                    </a>
                                  )}
                                  {/* Generate button — per-order loading state prevents duplicate clicks */}
                                  {!o.shippingLabelUrl && !o.labelId && o.status === OrderStatus.APPROVED && (
                                    <button
                                      onClick={() => handleGenerateLabel(o.id)}
                                      disabled={generatingLabelOrderId !== null}
                                      className={`p-2.5 rounded-xl transition-all shadow-sm flex items-center justify-center ${generatingLabelOrderId === o.id
                                        ? 'bg-indigo-600 text-white cursor-not-allowed opacity-80'
                                        : generatingLabelOrderId !== null
                                          ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                          : 'bg-amber-100 text-amber-700 hover:bg-amber-500 hover:text-white'
                                        }`}
                                      title={generatingLabelOrderId === o.id ? 'Gerando etiqueta...' : 'Gerar Etiqueta'}
                                    >
                                      {generatingLabelOrderId === o.id
                                        ? <RefreshCw size={18} className="animate-spin" />
                                        : <Receipt size={18} />}
                                    </button>
                                  )}
                                  <button
                                    onClick={() => setSelectedOrderForView(o)}
                                    className="p-2.5 text-slate-400 hover:text-[#002b5c] hover:bg-slate-100 rounded-xl transition-all"
                                    title="Ver Detalhes"
                                  >
                                    <ArrowRight size={20} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        {totalPages > 1 && (
                          <tr>
                            <td colSpan={7} className="px-4 py-2.5 bg-slate-50 border-t border-slate-100">
                              <div className="flex items-center justify-between">
                                <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Página {ordersPage} de {totalPages}</p>
                                <div className="flex gap-2">
                                  <button disabled={ordersPage === 1} onClick={(e) => { e.stopPropagation(); setOrdersPage(p => p - 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowLeft size={16} /></button>
                                  <button disabled={ordersPage === totalPages} onClick={(e) => { e.stopPropagation(); setOrdersPage(p => p + 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowRight size={16} /></button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  );
                })()}
              </div>

              {selectedOrderForView && (
                <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-md animate-in fade-in duration-300">
                  <div className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col max-h-[90vh]">
                    {/* Cabeçalho do Modal */}
                    <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-[#002b5c] text-white rounded-xl flex items-center justify-center shadow-lg"><Receipt size={18} /></div>
                        <div>
                          <h3 className="text-base font-black text-[#002b5c] italic tracking-tight">Pedido #{selectedOrderForView.id.slice(-8).toUpperCase()}</h3>
                          <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">Registrado em {new Date(selectedOrderForView.createdAt).toLocaleString('pt-BR')}</p>
                          <OrderCampaignBadge order={selectedOrderForView} products={products} />
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${(selectedOrderForView.status === OrderStatus.APPROVED && !selectedOrderForView.shippingLabelUrl) ? 'bg-[#5c56e9]/10 text-[#5c56e9]' :
                          (selectedOrderForView.status === OrderStatus.APPROVED || selectedOrderForView.status === OrderStatus.LABEL_GENERATED || selectedOrderForView.status === OrderStatus.PRINT_LABEL) ? 'bg-blue-50 text-blue-700' :
                            selectedOrderForView.status === OrderStatus.PENDING ? 'bg-orange-50 text-orange-700' :
                              selectedOrderForView.status === OrderStatus.IN_TRANSIT ? 'bg-cyan-50 text-cyan-700' :
                                selectedOrderForView.status === OrderStatus.DELIVERED ? 'bg-emerald-50 text-emerald-700' :
                                  'bg-red-50 text-red-700'
                          }`}>
                          {selectedOrderForView.status === OrderStatus.APPROVED ? (
                            (Date.now() - new Date(selectedOrderForView.createdAt).getTime()) / 1000 < 15 ? 'Pagamento em processamento' :
                              (selectedOrderForView.shippingLabelUrl ? 'Preparando Envio' : 'Pagamento Aprovado')
                          ) :
                            selectedOrderForView.status === OrderStatus.PENDING ? (selectedOrderForView.paymentStatus === 'approved' || selectedOrderForView.paymentStatus === 'in_process' || selectedOrderForView.paymentStatus === 'processing' || selectedOrderForView.paymentStatus === 'pending' ? 'Pagamento em processamento' : 'Aguardando Pagamento') :
                              (selectedOrderForView.status === OrderStatus.LABEL_GENERATED || selectedOrderForView.status === OrderStatus.PRINT_LABEL) ? 'Preparando Envio' :
                                selectedOrderForView.status === OrderStatus.IN_TRANSIT ? 'Postado' :
                                  selectedOrderForView.status === OrderStatus.DELIVERED ? 'Entregue' :
                                    selectedOrderForView.status === OrderStatus.CANCELLED ? 'Cancelado' : 'Estornado'}
                        </span>
                        <button onClick={() => { setSelectedOrderForView(null); setOrderViewTab('logistics'); }} className="p-1.5 bg-white border border-slate-200 text-slate-400 hover:text-red-500 rounded-lg transition-all hover:rotate-90"><X size={14} /></button>
                      </div>
                    </div>

                    {/* Navegação por Abas */}
                    <div className="px-4 py-2 bg-white border-b border-slate-100 flex gap-2 overflow-x-auto scrollbar-hide">
                      {[
                        { id: 'logistics', label: 'Logística & Envio', icon: <Truck size={12} /> },
                        { id: 'items', label: 'Produtos', icon: <BoxIcon size={12} /> },
                        { id: 'buyer', label: 'Cliente & Rede', icon: <UserIcon size={12} /> },
                        ...(selectedOrderForView.paymentId ? [{ id: 'payment', label: 'Pagamento', icon: <CreditCard size={12} /> }] : []),
                        { id: 'actions', label: 'Ações Administrativas', icon: <Settings size={12} /> }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setOrderViewTab(tab.id as any)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${orderViewTab === tab.id ? 'bg-blue-50 text-[#002b5c] border border-blue-100/50 shadow-sm' : 'text-slate-400 hover:bg-slate-50'}`}
                        >
                          {tab.icon} {tab.label}
                        </button>
                      ))}
                    </div>

                    {/* Conteúdo da Aba Ativa */}
                    <div className="flex-1 overflow-y-auto p-4 bg-slate-50/30">
                      {orderViewTab === 'logistics' && (
                        <div className="space-y-4">
                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                  <Truck size={12} className="text-[#002b5c]" />
                                </div>
                                <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Logística & Envio — Super Frete</p>
                              </div>
                              {(selectedOrderForView.shippingLabelUrl || selectedOrderForView.labelId) && (
                                <div className="flex items-center gap-2">
                                  <span className="text-[8px] font-black text-white bg-emerald-500/80 px-2 py-0.5 rounded-lg uppercase tracking-widest flex items-center gap-1">
                                    <Check size={8} /> {selectedOrderForView.shippingLabelUrl ? 'Etiqueta Pronta' : 'Emitida'}
                                  </span>
                                  {selectedOrderForView.shippingLabelUrl ? (
                                    <a
                                      href={selectedOrderForView.shippingLabelUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 text-slate-500 border border-slate-200 text-[8px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg transition-all"
                                    >
                                      <Printer size={9} /> Imprimir
                                    </a>
                                  ) : selectedOrderForView.labelId ? (
                                    <button
                                      onClick={() => handleSyncTracking(selectedOrderForView)}
                                      disabled={isSyncingTracking}
                                      className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 text-slate-500 border border-slate-200 text-[8px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg transition-all"
                                    >
                                      {isSyncingTracking ? <RefreshCw size={9} className="animate-spin" /> : <RefreshCw size={9} />}
                                      Recuperar
                                    </button>
                                  ) : null}
                                </div>
                              )}
                            </div>
                            <div className="p-4">

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Emissão de Etiqueta</p>
                                  <div className="space-y-2">
                                  <button
                                    disabled={isGeneratingLabel || !!(selectedOrderForView.shippingLabelUrl || selectedOrderForView.labelId) || selectedOrderForView.status !== OrderStatus.APPROVED}
                                    onClick={() => handleGenerateLabel(selectedOrderForView.id)}
                                    className={`w-full py-2.5 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all flex items-center justify-center gap-2 shadow-sm ${(selectedOrderForView.shippingLabelUrl || selectedOrderForView.labelId)
                                      ? "bg-emerald-50 text-emerald-600 border border-emerald-100 cursor-not-allowed"
                                      : "bg-teal-50 border border-teal-200 text-teal-700 hover:bg-teal-100"
                                      }`}
                                  >
                                    {isGeneratingLabel ? <Clock className="animate-spin" size={14} /> : (selectedOrderForView.shippingLabelUrl || selectedOrderForView.labelId) ? <Check size={14} strokeWidth={3} /> : <Receipt size={14} />}
                                    {isGeneratingLabel ? "Processando API..." : (selectedOrderForView.shippingLabelUrl || selectedOrderForView.labelId) ? "Etiqueta já Emitida" : "Gerar Etiqueta Super Frete"}
                                  </button>

                                  {(selectedOrderForView.shippingLabelUrl || selectedOrderForView.labelId) && (
                                    <div className="bg-teal-50 p-3 rounded-xl border border-teal-100 flex items-center gap-3">
                                      <div className="w-8 h-8 bg-teal-600 text-white rounded-xl flex items-center justify-center flex-shrink-0"><Check size={14} strokeWidth={3} /></div>
                                      <div className="flex-1 min-w-0">
                                        <p className="text-[8px] font-black text-teal-500 uppercase tracking-widest mb-0.5">Código de Rastreio — {selectedOrderForView.carrier || 'SuperFrete'}</p>
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          {selectedOrderForView.trackingCode ? (
                                            <span className="text-sm font-black text-slate-900 tracking-widest font-mono">{selectedOrderForView.trackingCode}</span>
                                          ) : (
                                            <span className="text-[10px] text-teal-400 font-bold uppercase tracking-widest">Aguardando emissão</span>
                                          )}
                                          {selectedOrderForView.trackingCode && getTrackingUrl(selectedOrderForView.trackingCode, selectedOrderForView.carrier, selectedOrderForView.shippingServiceId) && (
                                            <a
                                              href={getTrackingUrl(selectedOrderForView.trackingCode, selectedOrderForView.carrier, selectedOrderForView.shippingServiceId)!}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-teal-700 hover:text-teal-800 bg-white border border-teal-200 px-2 py-0.5 rounded-lg transition-all"
                                            >
                                              Rastrear <ExternalLink size={8} strokeWidth={3} />
                                            </a>
                                          )}
                                          {logisticsConfig.isSandbox && (
                                            <span className="text-[9px] text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 uppercase tracking-widest font-black">Homologação</span>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                  </div>
                                </div>

                                <div className="space-y-2">
                                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Histórico de Movimentação</p>
                                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 min-h-[110px] max-h-40 overflow-y-auto space-y-3">
                                    {getDisplayTrackingHistory(selectedOrderForView).length > 0 ? (
                                      getDisplayTrackingHistory(selectedOrderForView).map((event, idx) => {
                                        const isDelivered = event.status.toLowerCase().includes('entregue') || event.status.toLowerCase() === 'delivered';
                                        const isCancelled = event.status.toLowerCase().includes('cancelado') || event.status.toLowerCase().includes('cancelada') || event.status.toLowerCase() === 'cancelled' || event.status.toLowerCase() === 'canceled';
                                        return (
                                          <div key={idx} className="flex gap-2.5 relative">
                                            {idx < getDisplayTrackingHistory(selectedOrderForView).length - 1 && <div className="absolute left-1.5 top-5 w-px h-full bg-teal-100" />}
                                            <div className={`w-3 h-3 rounded-full mt-0.5 shrink-0 ${idx === 0
                                              ? isDelivered ? 'bg-emerald-500' : isCancelled ? 'bg-rose-500' : 'bg-teal-600'
                                              : 'bg-teal-200'
                                              }`} />
                                            <div className="space-y-0.5">
                                              <p className={`text-[9px] font-black uppercase leading-none ${idx === 0
                                                ? isDelivered ? 'text-emerald-600' : isCancelled ? 'text-rose-600' : 'text-teal-600'
                                                : 'text-slate-400'
                                                }`}>{event.status}</p>
                                              <p className="text-xs font-bold text-slate-700 leading-tight">{event.description}</p>
                                              <p className="text-[9px] text-slate-400 font-medium">{event.date} • {event.location}</p>
                                            </div>
                                          </div>
                                        );
                                      })
                                    ) : (
                                      <div className="flex flex-col items-center justify-center h-full text-slate-300 italic py-6 gap-1">
                                        <Truck size={22} />
                                        <p className="text-[9px] uppercase font-black">Aguardando Postagem</p>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </section>
                        </div>
                      )}

                      {orderViewTab === 'items' && (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                          {/* Itens */}
                          <div className="lg:col-span-8">
                            <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                              <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                  <BoxIcon size={12} className="text-[#002b5c]" />
                                </div>
                                <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Itens Comprados</p>
                              </div>
                              <div className="p-4 space-y-2.5">
                                {selectedOrderForView.items.map((item, idx) => {
                                  const prod = products.find(p => p.id === item.productId);
                                  return (
                                    <div key={idx} className="flex items-center gap-3 bg-slate-50 p-3 rounded-xl border border-slate-100 hover:bg-white hover:shadow-md transition-all">
                                      <img src={prod?.images[0]} className="w-11 h-11 bg-white rounded-xl object-contain border border-slate-100 p-1 flex-shrink-0" />
                                      <div className="flex-1 min-w-0">
                                        <h4 className="font-black text-xs text-slate-900 tracking-tight italic truncate">{prod?.name}</h4>
                                        <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">REF: {item.productId.slice(0, 12).toUpperCase()} {item.selectedSize && `• TAM: ${item.selectedSize}`}</p>
                                      </div>
                                      <div className="text-right flex-shrink-0">
                                        <p className="text-[8px] font-bold text-slate-400 uppercase">{item.quantity}× R$ {formatCurrency(item.price)}</p>
                                        <p className="text-sm font-black text-[#002b5c]">R$ {formatCurrency(item.price * item.quantity)}</p>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </section>
                          </div>

                          {/* Resumo */}
                          <div className="lg:col-span-4">
                            <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                              <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                  <Wallet size={12} className="text-[#002b5c]" />
                                </div>
                                <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Resumo de Valores</p>
                              </div>
                              <div className="p-4 space-y-2">
                                <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100 flex justify-between items-center">
                                  <span className="text-[9px] font-black text-slate-400 uppercase">Subtotal Produtos</span>
                                  <span className="text-xs font-black text-slate-700">R$ {formatCurrency(selectedOrderForView.total - (selectedOrderForView.shippingCost || 0))}</span>
                                </div>
                                <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100 flex justify-between items-center">
                                  <span className="text-[9px] font-black text-slate-400 uppercase">Frete Real</span>
                                  <span className="text-xs font-black text-slate-700">R$ {formatCurrency(selectedOrderForView.shippingCost || 0)}</span>
                                </div>
                                {selectedOrderForView.payment_data?.commissionBalanceUsed && selectedOrderForView.payment_data.commissionBalanceUsed > 0 && (
                                  <div className="bg-emerald-50 rounded-xl px-3 py-2 border border-emerald-100 flex justify-between items-center">
                                    <span className="text-[9px] font-black text-emerald-600 uppercase flex items-center gap-1"><Wallet size={10}/> Saldo Usado</span>
                                    <span className="text-xs font-black text-emerald-700">- R$ {formatCurrency(selectedOrderForView.payment_data.commissionBalanceUsed)}</span>
                                  </div>
                                )}
                                <div className="bg-[#002b5c] rounded-xl px-3 py-3 flex justify-between items-center mt-1">
                                  <span className="text-[9px] font-black text-blue-200 uppercase">Total do Pedido</span>
                                  <span className="text-xl font-black text-white tracking-tighter leading-none">R$ {formatCurrency(selectedOrderForView.total)}</span>
                                </div>
                                <div className="flex items-center gap-1.5 px-1 pt-1">
                                  <Wallet size={10} className="text-slate-400" />
                                  <span className="text-[8px] uppercase tracking-widest font-black text-slate-400">
                                    {(() => {
                                      const isBalance = selectedOrderForView.paymentMethod === 'COMMISSION_BALANCE';
                                      const balanceUsed = selectedOrderForView.payment_data?.commissionBalanceUsed;
                                      const hasPartBalance = balanceUsed && balanceUsed > 0;
                                      let label = selectedOrderForView.paymentMethod === 'PIX' ? 'PIX' :
                                                  (selectedOrderForView.paymentMethod === 'MERCADO_PAGO' || selectedOrderForView.paymentMethod === 'CARD') ? 'Cartão de Crédito' :
                                                  selectedOrderForView.paymentMethod === 'BOLETO' ? 'Boleto Bancário' :
                                                  isBalance ? 'Saldo de Comissões' : selectedOrderForView.paymentMethod || '---';
                                      if (hasPartBalance && !isBalance) return `${label} + Saldo`;
                                      return label;
                                    })()}
                                  </span>
                                </div>
                              </div>
                            </section>
                          </div>
                        </div>
                      )}

                      {orderViewTab === 'buyer' && (
                        <div className="space-y-4">
                          {/* Row 1: Origin + Buyer side-by-side */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                            {/* INFORMAÇÕES DE ORIGEM */}
                            {(() => {
                              const manager = users.find(u => u.id === selectedOrderForView.managerId);
                              const affiliate = users.find(u => u.id === selectedOrderForView.affiliateId);
                              return (
                                <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                                  <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                                    <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                      <Layers size={14} className="text-[#002b5c]" />
                                    </div>
                                    <p className="text-xs font-black uppercase text-slate-800 tracking-wider">Rede de Indicação</p>
                                  </div>
                                  <div className="p-3.5 space-y-2">
                                    {!manager && !affiliate ? (
                                      <div className="flex flex-col items-center justify-center py-4 gap-2">
                                        <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center">
                                          <Layers size={16} className="text-slate-300" />
                                        </div>
                                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest text-center">Venda Direta<br/>Sem Indicação</p>
                                      </div>
                                    ) : (
                                      <div className="space-y-2">
                                        {manager && (
                                          <div className="flex items-center gap-3 p-3 bg-slate-50/60 rounded-2xl border border-slate-100/80">
                                            <div className="w-10 h-10 rounded-full bg-[#001f3f] flex items-center justify-center flex-shrink-0 shadow-sm">
                                              <span className="text-xs font-black text-white">{manager.name?.charAt(0).toUpperCase()}</span>
                                            </div>
                                            <div className="min-w-0 flex-1 leading-tight">
                                              <p className="text-[8px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Líder Direto</p>
                                              <p className="font-extrabold text-[11px] text-slate-800 uppercase truncate leading-none mb-0.5">{manager.name}</p>
                                              <p className="text-[8px] text-slate-400 font-medium truncate">{manager.email}</p>
                                            </div>
                                          </div>
                                        )}
                                        {affiliate && (
                                          <div className="flex items-center gap-3 p-3 bg-[#f0f6ff]/70 rounded-2xl border border-blue-100/60">
                                            <div className="w-10 h-10 rounded-full bg-[#2563eb] flex items-center justify-center flex-shrink-0 shadow-sm">
                                              <span className="text-xs font-black text-white">{affiliate.name?.charAt(0).toUpperCase()}</span>
                                            </div>
                                            <div className="min-w-0 flex-1 leading-tight">
                                              <p className="text-[8px] font-bold text-[#3b82f6] uppercase tracking-wider mb-0.5">Afiliado Responsável</p>
                                              <p className="font-extrabold text-[11px] text-slate-800 uppercase truncate leading-none mb-0.5">{affiliate.name}</p>
                                              <p className="text-[8px] text-slate-400 font-medium truncate">{affiliate.email}</p>
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </section>
                              );
                            })()}

                            {/* DADOS DO COMPRADOR */}
                            {(() => {
                              let c = users.find(u => u.id === selectedOrderForView.customerId);
                              if (!c && selectedOrderForView.customerEmail) {
                                c = users.find(u => u.email?.toLowerCase() === selectedOrderForView.customerEmail.toLowerCase());
                              }
                              let customerCpf = c?.cpf || '';
                              let customerPhone = c?.phone || '';
                              let customerName = c?.name || selectedOrderForView.customerName || 'Visitante';
                              let customerEmail = c?.email || selectedOrderForView.customerEmail || '---';
                              if (!customerCpf) {
                                const reqId = selectedOrderForView.paymentData?.affiliate_request_id;
                                const req = affiliateRequests?.find(r =>
                                  (reqId && r.id === reqId) ||
                                  (selectedOrderForView.customerEmail && (r.data as any)?.email?.toLowerCase() === selectedOrderForView.customerEmail.toLowerCase())
                                );
                                if (req && (req.data as any)?.cpf) {
                                  customerCpf = (req.data as any).cpf;
                                  if (!customerPhone) customerPhone = (req.data as any).phone || '';
                                  if (customerName === 'Visitante') customerName = (req.data as any).name || customerName;
                                }
                              }
                              const initials = customerName.split(' ').map((n: string) => n[0]).slice(0, 2).join('').toUpperCase();
                              return (
                                <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                                  <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                                    <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                      <UserIcon size={12} className="text-[#002b5c]" />
                                    </div>
                                    <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Dados do Comprador</p>
                                  </div>
                                  <div className="p-4">
                                    {/* Avatar + name */}
                                    <div className="flex items-center gap-3 mb-4">
                                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#002b5c] to-blue-500 flex items-center justify-center flex-shrink-0 shadow">
                                        <span className="text-sm font-black text-white">{initials}</span>
                                      </div>
                                      <div>
                                        <p className="font-black text-sm text-slate-900 uppercase leading-tight">{customerName}</p>
                                        <p className="text-[9px] text-slate-400 font-medium">Comprador</p>
                                      </div>
                                    </div>
                                    {/* Info grid */}
                                    <div className="grid grid-cols-2 gap-2">
                                      <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">E-mail</p>
                                        <p className="font-bold text-[10px] text-slate-700 break-all">{customerEmail}</p>
                                      </div>
                                      <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Telefone</p>
                                        <p className="font-bold text-[10px] text-slate-700">{customerPhone || '---'}</p>
                                      </div>
                                      <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100 col-span-2">
                                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">CPF / CNPJ</p>
                                        <p className="font-bold text-[10px] text-slate-700 font-mono">{customerCpf || '---'}</p>
                                      </div>
                                    </div>
                                  </div>
                                </section>
                              );
                            })()}
                          </div>

                          {/* Row 2: Shipping Address (full width) */}
                          {selectedOrderForView.shippingAddress && (() => {
                            const addr = selectedOrderForView.shippingAddress;
                            return (
                              <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                                <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                      <MapPin size={12} className="text-[#002b5c]" />
                                    </div>
                                    <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Endereço de Entrega</p>
                                  </div>
                                  <button
                                    onClick={() => {
                                      const text = `${addr.street}, ${addr.number}${addr.complement ? ' - ' + addr.complement : ''}\n${addr.neighborhood}\n${addr.city} - ${addr.state}\nCEP: ${addr.zipCode}`;
                                      navigator.clipboard.writeText(text);
                                      setSuccessMessage('Endereço copiado!');
                                      setTimeout(() => setSuccessMessage(null), 3000);
                                    }}
                                    className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 text-slate-500 border border-slate-200 text-[8px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg transition-all"
                                  >
                                    <Copy size={9} /> Copiar
                                  </button>
                                </div>
                                <div className="p-4">
                                  <div className="flex flex-wrap items-start gap-3">
                                    <div className="flex-1 min-w-[160px]">
                                      <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">Logradouro</p>
                                      <p className="font-black text-sm text-slate-900 uppercase leading-tight">{addr.street}, {addr.number}{addr.complement && ` - ${addr.complement}`}</p>
                                    </div>
                                    <div>
                                      <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">Bairro</p>
                                      <p className="font-bold text-[11px] text-slate-700 uppercase">{addr.neighborhood}</p>
                                    </div>
                                    <div>
                                      <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">Cidade / Estado</p>
                                      <p className="font-bold text-[11px] text-slate-700 uppercase">{addr.city} / {addr.state}</p>
                                    </div>
                                    <div>
                                      <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">CEP</p>
                                      <p className="font-mono font-black text-[11px] text-slate-900 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-lg">{addr.zipCode}</p>
                                    </div>
                                  </div>
                                </div>
                              </section>
                            );
                          })()}
                        </div>
                      )}

                      {orderViewTab === 'payment' && selectedOrderForView.paymentId && (
                        <div className="max-w-lg mx-auto">
                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                <CreditCard size={12} className="text-[#002b5c]" />
                              </div>
                              <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Dados do Pagamento</p>
                            </div>
                            <div className="p-4 space-y-2">
                              <div className="bg-[#002b5c] rounded-xl px-3 py-3">
                                <p className="text-[8px] font-black text-blue-300 uppercase tracking-widest mb-1">Gateway / ID Transação</p>
                                <p className="font-mono text-sm font-black text-white break-all">Mercado Pago • {selectedOrderForView.paymentId}</p>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                                  <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Status Pagto</p>
                                  <p className="font-black text-xs uppercase tracking-widest text-slate-900">{selectedOrderForView.paymentStatus}</p>
                                </div>
                                <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                                  <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Detalhe</p>
                                  <p className="font-bold text-[9px] uppercase text-slate-700 truncate">{selectedOrderForView.paymentStatusDetail?.replace(/_/g, ' ')}</p>
                                </div>
                              </div>
                            </div>
                          </section>
                        </div>
                      )}

                      {orderViewTab === 'actions' && (
                        <div className="max-w-lg mx-auto">
                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                <Settings size={12} className="text-[#002b5c]" />
                              </div>
                              <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Ações Administrativas</p>
                            </div>
                            <div className="p-4">
                            <div className="grid grid-cols-1 gap-2">
                                {selectedOrderForView.status !== OrderStatus.APPROVED && (
                                  <button
                                    onClick={() => {
                                      onUpdateOrderStatus(selectedOrderForView.id, OrderStatus.APPROVED);
                                      setSelectedOrderForView(prev => {
                                        if (!prev) return prev;
                                        const updated = { ...prev, status: OrderStatus.APPROVED };
                                        if (prev.status === OrderStatus.CANCELLED) {
                                          updated.labelId = undefined;
                                          updated.trackingCode = undefined;
                                          updated.trackingHistory = [];
                                          updated.shippingLabelUrl = undefined;
                                        }
                                        return updated;
                                      });
                                    }}
                                    className="w-full bg-green-600 text-white py-2 rounded-lg font-black text-[9px] uppercase tracking-widest flex items-center justify-center gap-1.5 hover:bg-green-700 transition-all shadow-md"
                                  >
                                    <CheckCircle size={14} /> Aprovar Pedido
                                  </button>
                                )}
                                {selectedOrderForView.status !== OrderStatus.CANCELLED && (
                                  <button
                                    onClick={() => {
                                      if (confirm("Deseja realmente cancelar este pedido?")) {
                                        onUpdateOrderStatus(selectedOrderForView.id, OrderStatus.CANCELLED);
                                        setSelectedOrderForView({ ...selectedOrderForView, status: OrderStatus.CANCELLED });
                                      }
                                    }}
                                    className="w-full bg-white border border-red-200 text-red-600 py-2 rounded-lg font-black text-[9px] uppercase tracking-widest flex items-center justify-center gap-1.5 hover:bg-red-50 transition-all"
                                  >
                                    <Ban size={14} /> Cancelar Pedido
                                  </button>
                                )}
                                {selectedOrderForView.status === OrderStatus.APPROVED && (
                                  <button
                                    onClick={() => {
                                      if (confirm("Deseja realizar o estorno deste pedido?")) {
                                        onUpdateOrderStatus(selectedOrderForView.id, OrderStatus.REFUNDED);
                                        setSelectedOrderForView({ ...selectedOrderForView, status: OrderStatus.REFUNDED });
                                      }
                                    }}
                                    className="w-full bg-white border border-slate-200 text-slate-600 py-2 rounded-lg font-black text-[9px] uppercase tracking-widest flex items-center justify-center gap-1.5 hover:bg-slate-50 transition-all"
                                  >
                                    <ArrowRight size={14} className="rotate-180" /> Estornar Pedido
                                  </button>
                                )}
                                {selectedOrderForView.status === OrderStatus.APPROVED && !selectedOrderForView.commissionCalculated && selectedOrderForView.affiliateId && (
                                  <button
                                    onClick={() => {
                                      if (confirm("Deseja processar as comissões deste pedido agora?")) {
                                        onUpdateOrderStatus(selectedOrderForView.id, OrderStatus.APPROVED);
                                        setSuccessMessage("Processamento de comissões disparado!");
                                        setTimeout(() => setSuccessMessage(null), 5000);
                                      }
                                    }}
                                    className="w-full bg-blue-600 text-white py-2 rounded-lg font-black text-[9px] uppercase tracking-widest flex items-center justify-center gap-1.5 hover:bg-blue-700 transition-all shadow-md"
                                  >
                                    <Wallet size={14} /> Processar Comissões
                                  </button>
                                )}
                              </div>
                            </div>
                          </section>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'users' && (
            <div className="space-y-4">
              {/* Cabeçalho do Módulo */}
              <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
                <div>
                  <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Controle de Usuários</h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Gestão de acessos, funções e informações da rede</p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => { setEditingUser(null); setUserForm({ name: '', email: '', role: UserRole.CUSTOMER, cpf: '', gender: '', birthDate: '', phone: '', affiliateCode: '', managerId: '', address: { street: '', number: '', complement: '', zipCode: '', neighborhood: '', city: '', state: '' }, bankAccount: { bankName: '', agency: '', account: '', pixKey: '' } }); setEditTeamTransferManagerId(''); setUserFormTab('ident'); setShowCPF(false); setShowUserForm(true); }}
                    className="bg-[#002b5c] text-white px-4 py-2 rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 shadow-md hover:brightness-110 transition-all active:scale-95"
                  >
                    <PlusCircle size={16} /> Novo Usuário
                  </button>
                  <button
                    onClick={() => setShowUserFilters(!showUserFilters)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${showUserFilters ? 'bg-[#002b5c] text-white shadow-md' : 'bg-slate-50 text-slate-500 border border-slate-100 hover:bg-slate-100'}`}
                  >
                    <Filter size={14} /> Filtrar
                  </button>
                </div>
              </div>

              {/* Filtros */}
              {showUserFilters && (
                <div className="bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm space-y-3 animate-in slide-in-from-top-2 duration-200">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                  <div className="space-y-2 lg:col-span-2">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Buscar por nome, email ou CPF/CNPJ</label>
                    <div className="relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                      <input
                        type="text"
                        placeholder="Nome, e-mail, documento..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-100 pl-10 pr-4 py-2.5 rounded-xl font-bold text-sm outline-none focus:bg-white focus:border-[#002b5c] transition-all"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Função</label>
                    <select
                      value={showDeletionRequests ? 'DEACTIVATED' : userRoleFilter}
                      onChange={e => {
                        if (e.target.value === 'DEACTIVATED') {
                          setShowDeletionRequests(true);
                          setUserRoleFilter('ALL');
                        } else {
                          setShowDeletionRequests(false);
                          setUserRoleFilter(e.target.value as any);
                        }
                      }}
                      className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl outline-none focus:border-[#002b5c] transition-all font-black uppercase text-[10px] tracking-widest appearance-none cursor-pointer"
                      style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='currentColor'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E")`, backgroundSize: '1rem', backgroundPosition: 'right 1rem center', backgroundRepeat: 'no-repeat' }}
                    >
                      <option value="ALL">TODAS AS FUNÇÕES</option>
                      <option value={UserRole.ADMIN}>ADMINISTRADOR</option>
                      <option value={UserRole.DIRETORA_EXECUTIVA}>DIRETOR EXECUTIVO</option>
                      <option value={UserRole.EMBAIXADORA}>EMBAIXADOR</option>
                      <option value={UserRole.SUPERVISORA}>SUPERVISOR</option>
                      <option value={UserRole.MANAGER}>GESTOR</option>
                      <option value={UserRole.AFFILIATE}>AFILIADO</option>
                      <option value={UserRole.CUSTOMER}>CLIENTE</option>
                      <option value="DEACTIVATED">DESATIVADOS</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Filtrar por Gestor</label>
                    <select
                      value={userManagerFilter}
                      onChange={e => setUserManagerFilter(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl outline-none focus:border-[#002b5c] font-black uppercase text-[10px] tracking-widest appearance-none cursor-pointer"
                      style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='currentColor'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E")`, backgroundSize: '1rem', backgroundPosition: 'right 1rem center', backgroundRepeat: 'no-repeat' }}
                    >
                      <option value="ALL">TODOS OS GESTORES</option>
                      {users.filter(u => userRoleFilter === 'ALL' 
                        ? [UserRole.MANAGER, UserRole.SUPERVISORA, UserRole.EMBAIXADORA, UserRole.DIRETORA_EXECUTIVA].includes(u.role)
                        : u.role === userRoleFilter
                      ).map(m => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Cidade</label>
                      <input
                        placeholder="Ex: São Paulo"
                        value={userCityFilter}
                        onChange={e => setUserCityFilter(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c]"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Estado</label>
                      <input
                        placeholder="UF"
                        maxLength={2}
                        value={userStateFilter}
                        onChange={e => setUserStateFilter(e.target.value.toUpperCase())}
                        className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-xs text-center uppercase outline-none focus:bg-white focus:border-[#002b5c]"
                      />
                    </div>
                  </div>
                </div>

                {(searchTerm || userRoleFilter !== 'ALL' || userManagerFilter !== 'ALL' || userCityFilter || userStateFilter || showDeletionRequests) && (
                  <div className="flex justify-start items-center pt-3 border-t border-slate-50">
                    <button
                      onClick={() => {
                        setSearchTerm('');
                        setUserRoleFilter('ALL');
                        setUserManagerFilter('ALL');
                        setUserCityFilter('');
                        setUserStateFilter('');
                        setShowDeletionRequests(false);
                      }}
                      className="flex items-center gap-2 px-4 py-2.5 bg-red-50 text-red-600 rounded-xl font-black text-[10px] uppercase hover:bg-red-600 hover:text-white transition-all shadow-sm"
                    >
                      <X size={14} /> Limpar Filtros
                    </button>
                  </div>
                )}
              </div>
              )}

              {!showUserForm && (
                <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-2">
                  {[
                    { label: 'Total', count: filteredUsers.length, icon: <Users size={14} />, color: 'bg-blue-50 text-blue-600', role: 'ALL' },
                    { label: 'Admins', count: filteredUsers.filter(u => u.role === UserRole.ADMIN).length, icon: <ShieldCheck size={14} />, color: 'bg-red-50 text-red-600', role: UserRole.ADMIN },
                    { label: 'Dir. Executivos', count: filteredUsers.filter(u => u.role === UserRole.DIRETORA_EXECUTIVA).length, icon: <Star size={14} />, color: 'bg-purple-50 text-purple-600', role: UserRole.DIRETORA_EXECUTIVA },
                    { label: 'Embaixadores', count: filteredUsers.filter(u => u.role === UserRole.EMBAIXADORA).length, icon: <Crown size={14} />, color: 'bg-yellow-50 text-yellow-600', role: UserRole.EMBAIXADORA },
                    { label: 'Supervisores', count: filteredUsers.filter(u => u.role === UserRole.SUPERVISORA).length, icon: <Award size={14} />, color: 'bg-teal-50 text-teal-600', role: UserRole.SUPERVISORA },
                    { label: 'Gestores', count: filteredUsers.filter(u => u.role === UserRole.MANAGER).length, icon: <Building2 size={14} />, color: 'bg-emerald-50 text-emerald-600', role: UserRole.MANAGER },
                    { label: 'Afiliados', count: filteredUsers.filter(u => u.role === UserRole.AFFILIATE).length, icon: <UserPlus size={14} />, color: 'bg-orange-50 text-orange-600', role: UserRole.AFFILIATE },
                    { label: 'Clientes', count: filteredUsers.filter(u => u.role === UserRole.CUSTOMER).length, icon: <UserIcon size={14} />, color: 'bg-slate-50 text-slate-600', role: UserRole.CUSTOMER },
                  ].map((stat, i) => (
                    <button
                      key={i}
                      onClick={() => { setUserRoleFilter(stat.role as any); setShowDeletionRequests(false); }}
                      className={`p-2.5 rounded-xl border transition-all text-left flex flex-row items-center gap-2 group relative overflow-hidden ${userRoleFilter === stat.role && !showDeletionRequests ? 'bg-white border-[#002b5c] shadow-md ring-1 ring-blue-50' : 'bg-white border-slate-100 hover:border-slate-300 shadow-sm'}`}
                    >
                      <div className={`${stat.color} w-7 h-7 rounded-lg flex-shrink-0 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform`}>
                        {stat.icon}
                      </div>
                      <div className="flex flex-col text-left overflow-hidden">
                        <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest leading-none truncate">{stat.label}</p>
                        <p className="text-base font-black text-slate-900 tracking-tighter italic leading-none mt-1">{stat.count}</p>
                      </div>
                      {userRoleFilter === stat.role && !showDeletionRequests && (
                        <div className="absolute top-2 right-2 text-[#002b5c]">
                          <CheckCircle size={10} />
                        </div>
                      )}
                    </button>
                  ))}

                  {/* Deactivated Users Card */}
                  <button
                    onClick={() => { setShowDeletionRequests(true); setUserRoleFilter('ALL'); }}
                    className={`p-2.5 rounded-xl border transition-all text-left flex flex-row items-center gap-2 group relative overflow-hidden ${showDeletionRequests ? 'bg-white border-red-500 shadow-md ring-1 ring-red-50' : 'bg-white border-slate-100 hover:border-slate-300 shadow-sm'}`}
                  >
                    <div className={`bg-red-50 text-red-600 w-7 h-7 rounded-lg flex-shrink-0 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform`}>
                      <Trash2 size={14} />
                    </div>
                    <div className="flex flex-col text-left overflow-hidden">
                      <p className="text-[9px] font-black uppercase text-red-400 tracking-widest leading-none truncate">Desativados</p>
                      <p className="text-base font-black text-slate-900 tracking-tighter italic leading-none mt-1">{filteredUsers.filter(u => u.deletedAt).length}</p>
                    </div>
                    {showDeletionRequests && (
                      <div className="absolute top-2 right-2 text-red-500">
                        <AlertCircle size={10} />
                      </div>
                    )}
                  </button>
                </div>
              )}

              {transferTeamModal && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
                  <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6">
                    <h3 className="text-xl font-bold text-slate-800 mb-4">Transferir Equipe</h3>
                    <p className="text-sm text-slate-600 mb-6">
                      Transferir todos os afiliados sob gestão de <span className="font-bold">{transferTeamModal.managerName}</span> para um novo gestor:
                    </p>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Novo Gestor</label>
                        <select
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                          value={transferTeamNewManager}
                          onChange={(e) => setTransferTeamNewManager(e.target.value)}
                        >
                          <option value="">Selecione um gestor...</option>
                          {users
                            .filter(u => 
                              u.id !== transferTeamModal.managerId &&
                              [UserRole.MANAGER, UserRole.SUPERVISORA, UserRole.EMBAIXADORA, UserRole.DIRETORA_EXECUTIVA].includes(u.role as any)
                            )
                            .sort((a, b) => a.name.localeCompare(b.name))
                            .map(m => (
                              <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
                            ))
                          }
                        </select>
                      </div>
                      <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                        <button
                          onClick={() => setTransferTeamModal(null)}
                          className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800"
                        >
                          Cancelar
                        </button>
                        <button
                          onClick={handleTransferTeam}
                          disabled={isTransferringTeam || !transferTeamNewManager}
                          className="px-6 py-2 text-sm font-bold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                        >
                          {isTransferringTeam ? 'Transferindo...' : 'Confirmar'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {showUserForm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
                  <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">

                    {/* Header */}
                    <div className="bg-white border-b border-slate-100 px-5 py-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center">
                          <UserIcon size={13} className="text-[#002b5c]" />
                        </div>
                        <div>
                          <h3 className="text-sm font-black text-slate-800 italic tracking-tight">{editingUser ? 'Editar Perfil' : 'Cadastrar Usuário'}</h3>
                          <p className="text-[8px] text-slate-400 font-bold uppercase tracking-widest">Gerenciamento de acesso e dados do sistema</p>
                        </div>
                      </div>
                      <button onClick={() => { setShowUserForm(false); setShowCPF(false); }} className="p-2 bg-white border border-slate-200 text-slate-400 hover:text-red-500 rounded-xl hover:bg-slate-50 hover:shadow-sm hover:rotate-90 transition-all">
                        <X size={15} />
                      </button>
                    </div>

                    {/* Tabs */}
                    <div className="px-4 py-2 bg-white border-b border-slate-100 flex gap-1.5 overflow-x-auto scrollbar-hide">
                      {[
                        { id: 'ident', label: 'Identificação', icon: <UserIcon size={11} /> },
                        { id: 'address', label: 'Endereço', icon: <MapPin size={11} /> },
                        { id: 'bank', label: 'Financeiro', icon: <Landmark size={11} /> }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setUserFormTab(tab.id as any)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${userFormTab === tab.id ? 'bg-blue-50 text-[#002b5c] border border-blue-100 shadow-sm' : 'text-slate-400 hover:bg-slate-50'}`}
                        >
                          {tab.icon} {tab.label}
                        </button>
                      ))}
                    </div>

                    <form onSubmit={handleUserSubmit} className="flex-1 overflow-y-auto p-4 space-y-3">
                      {userFormTab === 'ident' && (
                        <div className="space-y-3 animate-in slide-in-from-bottom-2 duration-300">

                          {/* Dados Pessoais */}
                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center"><UserIcon size={11} className="text-[#002b5c]" /></div>
                              <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Dados Pessoais</p>
                            </div>
                            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">NOME COMPLETO *</label>
                                <input required value={userForm.name} onChange={e => setUserForm({ ...userForm, name: e.target.value })} autoComplete="off" className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm outline-none focus:border-[#002b5c] focus:bg-white transition-all" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">E-MAIL *</label>
                                <input required type="email" value={userForm.email} onChange={e => setUserForm({ ...userForm, email: e.target.value })} autoComplete="off" className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm outline-none focus:border-[#002b5c] focus:bg-white transition-all" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">CPF/CNPJ *</label>
                                <div className="relative">
                                  <input required type={showCPF ? "text" : "password"} value={userForm.cpf} onChange={e => setUserForm({ ...userForm, cpf: maskCPF(e.target.value) })} autoComplete="new-password" placeholder="000.000.000-00" className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 pr-10 rounded-xl font-bold text-sm outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                                  <button type="button" onClick={() => setShowCPF(!showCPF)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#002b5c] transition-colors">{showCPF ? <EyeOff size={14} /> : <Eye size={14} />}</button>
                                </div>
                              </div>
                              <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">FUNÇÃO *</label>
                                  <select 
                                    value={userForm.deletedAt ? 'DEACTIVATED' : userForm.role} 
                                    onChange={e => {
                                      if (e.target.value === 'DEACTIVATED') {
                                        setUserForm({ ...userForm, deletedAt: new Date().toISOString() });
                                      } else {
                                        setUserForm({ ...userForm, role: e.target.value as UserRole, deletedAt: null });
                                      }
                                    }} 
                                    className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm appearance-none cursor-pointer"
                                  >
                                    <option value={UserRole.ADMIN}>Administrador</option>
                                    <option value={UserRole.DIRETORA_EXECUTIVA}>Diretor Executivo</option>
                                    <option value={UserRole.EMBAIXADORA}>Embaixador</option>
                                    <option value={UserRole.SUPERVISORA}>Supervisor</option>
                                    <option value={UserRole.MANAGER}>Gestor</option>
                                    <option value={UserRole.AFFILIATE}>Afiliado</option>
                                    <option value={UserRole.CUSTOMER}>Cliente</option>
                                    <option value="DEACTIVATED">Desativado</option>
                                  </select>
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">TEL / WHATSAPP</label>
                                  <input value={userForm.phone} onChange={e => setUserForm({ ...userForm, phone: maskPhone(e.target.value) })} placeholder="(00) 00000-0000" className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm outline-none" />
                                </div>
                              </div>
                            </div>
                          </section>



                          {/* Rede */}
                          {(userForm.role !== UserRole.CUSTOMER && userForm.role !== UserRole.ADMIN) && (
                            <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                              <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center"><Layers size={11} className="text-[#002b5c]" /></div>
                                <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Configuração de Rede</p>
                              </div>
                              <div className="p-4 space-y-3">
                                <div className="space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">CÓDIGO DE AFILIADO</label>
                                  <input placeholder="Ex: BOB2024" value={userForm.affiliateCode} onChange={e => setUserForm({ ...userForm, affiliateCode: e.target.value.toUpperCase() })} readOnly={!!editingUser?.affiliateCode} disabled={!!editingUser?.affiliateCode} className={`w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-black text-sm uppercase ${editingUser?.affiliateCode ? 'opacity-50 cursor-not-allowed' : ''}`} />
                                </div>
                                {userForm.role !== UserRole.DIRETORA_EXECUTIVA && (
                                  <div className="space-y-1">
                                    <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">LÍDER DIRETO</label>
                                    <div className="relative">
                                      <select value={userForm.managerId || ''} onChange={e => setUserForm({ ...userForm, managerId: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm appearance-none cursor-pointer focus:outline-none focus:border-[#002b5c] transition-all">
                                        <option value="">Sem líder vinculado</option>
                                        {users.filter(u => {
                                          const allowedLeaderRoles = {
                                            [UserRole.EMBAIXADORA]: [UserRole.DIRETORA_EXECUTIVA, UserRole.ADMIN],
                                            [UserRole.SUPERVISORA]: [UserRole.DIRETORA_EXECUTIVA, UserRole.EMBAIXADORA, UserRole.ADMIN],
                                            [UserRole.MANAGER]: [UserRole.DIRETORA_EXECUTIVA, UserRole.EMBAIXADORA, UserRole.SUPERVISORA, UserRole.ADMIN],
                                            [UserRole.AFFILIATE]: [UserRole.DIRETORA_EXECUTIVA, UserRole.EMBAIXADORA, UserRole.SUPERVISORA, UserRole.MANAGER, UserRole.ADMIN],
                                          }[userForm.role as UserRole] || [UserRole.ADMIN];
                                          return allowedLeaderRoles.includes(u.role) && u.id !== editingUser?.id;
                                        }).sort((a, b) => a.name.localeCompare(b.name)).map(m => (<option key={m.id} value={m.id}>{m.name} ({m.role})</option>))}
                                      </select>
                                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={13} />
                                    </div>
                                  </div>
                                )}
                              </div>
                            </section>
                          )}

                          {/* Seleção do Novo Gestor caso perca o cargo */}
                          {editingUser && editUserTeam.length > 0 && (userForm.role === UserRole.CUSTOMER || userForm.role === UserRole.AFFILIATE || !!userForm.deletedAt) && (
                            <section className="bg-amber-50 border border-amber-200 rounded-2xl shadow-sm overflow-hidden animate-in slide-in-from-top-2">
                              <div className="bg-amber-100 border-b border-amber-200 px-4 py-3 flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center"><Users size={11} className="text-amber-700" /></div>
                                <p className="text-[9px] font-black uppercase text-amber-800 tracking-widest">Transferir Equipe ({editUserTeam.length} membros)</p>
                              </div>
                              <div className="p-4 space-y-3">
                                <p className="text-[10px] text-amber-700 font-bold">Este usuário perderá o cargo de gestão e não pode mais manter sua equipe. Selecione quem assumirá seus afiliados:</p>
                                <select
                                  value={editTeamTransferManagerId}
                                  onChange={e => setEditTeamTransferManagerId(e.target.value)}
                                  className="w-full bg-white border border-amber-200 px-3 py-2.5 rounded-xl font-bold text-sm text-slate-700 outline-none focus:border-amber-400"
                                >
                                  <option value="">Selecione o novo gestor da equipe...</option>
                                  {users
                                    .filter(u => [UserRole.MANAGER, UserRole.SUPERVISORA, UserRole.EMBAIXADORA, UserRole.DIRETORA_EXECUTIVA, UserRole.ADMIN].includes(u.role as UserRole) && u.id !== editingUser.id && !u.deletedAt)
                                    .sort((a, b) => a.name.localeCompare(b.name))
                                    .map(m => (
                                      <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
                                    ))
                                  }
                                </select>
                              </div>
                            </section>
                          )}
                        </div>
                      )}

                      {userFormTab === 'address' && (
                        <div className="space-y-3 animate-in slide-in-from-bottom-2 duration-300">
                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center"><MapPin size={11} className="text-[#002b5c]" /></div>
                              <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Endereço de Entrega</p>
                            </div>
                            <div className="p-4 space-y-3">
                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">CEP *</label>
                                <input value={userForm.address?.zipCode} onChange={e => handleCEPChange(e.target.value)} placeholder="00000-000" className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-black text-sm text-[#002b5c] outline-none transition-all focus:bg-white focus:border-[#002b5c]" />
                              </div>
                              <div className="grid grid-cols-12 gap-3">
                                <div className="col-span-9 space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">RUA/AV *</label>
                                  <input value={userForm.address?.street} onChange={e => setUserForm({ ...userForm, address: { ...userForm.address!, street: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm outline-none" />
                                </div>
                                <div className="col-span-3 space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">Nº *</label>
                                  <input value={userForm.address?.number} onChange={e => setUserForm({ ...userForm, address: { ...userForm.address!, number: e.target.value.replace(/\D/g, '') } })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm outline-none" />
                                </div>
                              </div>
                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">COMPLEMENTO</label>
                                <input value={userForm.address?.complement} onChange={e => setUserForm({ ...userForm, address: { ...userForm.address!, complement: e.target.value } })} placeholder="Apto, Bloco, etc." className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm outline-none" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">BAIRRO</label>
                                <input value={userForm.address?.neighborhood} onChange={e => setUserForm({ ...userForm, address: { ...userForm.address!, neighborhood: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm outline-none" />
                              </div>
                              <div className="grid grid-cols-12 gap-3">
                                <div className="col-span-9 space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">CIDADE *</label>
                                  <input value={userForm.address?.city} onChange={e => setUserForm({ ...userForm, address: { ...userForm.address!, city: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm outline-none" />
                                </div>
                                <div className="col-span-3 space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">UF *</label>
                                  <input maxLength={2} value={userForm.address?.state} onChange={e => setUserForm({ ...userForm, address: { ...userForm.address!, state: e.target.value.toUpperCase() } })} placeholder="UF" className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-black text-sm text-center outline-none" />
                                </div>
                              </div>
                            </div>
                          </section>
                        </div>
                      )}

                      {userFormTab === 'bank' && (
                        <div className="space-y-3 animate-in slide-in-from-bottom-2 duration-300">
                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center"><Landmark size={11} className="text-[#002b5c]" /></div>
                              <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Dados de Repasse</p>
                            </div>
                            <div className="p-4 space-y-3">
                              <div className="flex items-center gap-3 bg-emerald-50 rounded-xl border border-emerald-100 px-3 py-2.5">
                                <Landmark size={16} className="text-emerald-600 flex-shrink-0" />
                                <p className="text-[9px] text-emerald-700 font-bold">Informações obrigatórias para liquidação de comissões via PIX.</p>
                              </div>
                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">CHAVE PIX PRINCIPAL *</label>
                                <input value={userForm.bankAccount?.pixKey} onChange={e => setUserForm({ ...userForm, bankAccount: { ...userForm.bankAccount!, pixKey: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-black text-sm text-[#002b5c] outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                              </div>
                            </div>
                          </section>
                        </div>
                      )}
                    </form>

                    <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex justify-between items-center">
                      <button type="button" onClick={() => { setShowUserForm(false); setShowCPF(false); }} className="px-3 py-1.5 text-slate-400 font-black uppercase text-[9px] tracking-widest hover:text-slate-600 transition-colors">DESCARTAR</button>
                      <div className="flex gap-2">
                        {userFormTab !== 'ident' && (
                          <button type="button" onClick={() => setUserFormTab(userFormTab === 'bank' ? 'address' : 'ident')} className="px-4 py-2 bg-white border border-slate-200 rounded-lg font-black uppercase text-[9px] hover:bg-slate-50 transition-all">VOLTAR</button>
                        )}
                        {userFormTab !== 'bank' ? (
                          <button type="button" onClick={() => setUserFormTab(userFormTab === 'ident' ? 'address' : 'bank')} className="px-5 py-2 bg-[#002b5c] text-white rounded-lg font-black uppercase text-[9px] flex items-center gap-1.5 hover:brightness-110 transition-all">PRÓXIMO <ArrowRight size={11} /></button>
                        ) : (
                          <button type="button" onClick={handleUserSubmit} className="px-5 py-2 bg-[#002b5c] text-white rounded-lg font-black uppercase text-[9px] tracking-widest shadow-lg hover:brightness-125 transition-all flex items-center gap-1.5"><Save size={12} /> CONCLUIR</button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase font-black tracking-widest border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-2.5">Usuário / Documento</th>
                      <th className="px-4 py-2.5">E-mail de Acesso</th>
                      <th className="px-4 py-2.5 text-center">Função</th>
                      <th className="px-4 py-2.5 text-center">Registro</th>
                      <th className="px-4 py-2.5">Gestor</th>
                      <th className="px-4 py-2.5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(() => {
                      const totalPages = Math.ceil(filteredUsers.length / ITEMS_PER_PAGE);
                      const paginated = filteredUsers.slice((usersPage - 1) * ITEMS_PER_PAGE, usersPage * ITEMS_PER_PAGE);

                      return (
                        <>
                          {paginated.map(u => {
                            const manager = users.find(m => m.id === u.managerId);
                            return (
                              <tr key={u.id} className="hover:bg-slate-50 transition-colors group">
                                <td className="px-4 py-2.5">
                                  <div className="flex items-center gap-2 mb-1">
                                    <p className="font-black text-slate-900 leading-none group-hover:text-[#002b5c] transition-colors">{u.name}</p>
                                    {u.deletedAt && (
                                      <span className="bg-red-50 text-red-600 px-2 py-0.5 rounded-lg text-[8px] font-black uppercase tracking-widest border border-red-100 flex items-center gap-1 animate-pulse">
                                        <Trash2 size={10} /> Exclusão Solicitada
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Documento: {maskValue(u.cpf)}</p>
                                </td>
                                <td className="px-4 py-2.5 font-medium text-slate-600">{u.email}</td>
                                <td className="px-4 py-2.5 text-center">
                                  <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${u.deletedAt ? 'bg-slate-100 text-slate-400 border border-slate-200' :
                                    u.role === UserRole.ADMIN ? 'bg-red-50 text-red-600 border border-red-100' :
                                    u.role === UserRole.DIRETORA_EXECUTIVA ? 'bg-rose-50 text-rose-600 border border-rose-100' :
                                      u.role === UserRole.EMBAIXADORA ? 'bg-amber-50 text-amber-600 border border-amber-100' :
                                        u.role === UserRole.SUPERVISORA ? 'bg-teal-50 text-teal-600 border border-teal-100' :
                                          u.role === UserRole.MANAGER ? 'bg-purple-50 text-purple-600 border border-purple-100' :
                                            u.role === UserRole.AFFILIATE ? 'bg-blue-50 text-blue-600 border border-blue-100' :
                                              'bg-slate-50 text-slate-500 border border-slate-200'
                                    }`}>
                                    {u.deletedAt ? 'Desativado' :
                                      u.role === UserRole.ADMIN ? 'Administrador' :
                                      u.role === UserRole.DIRETORA_EXECUTIVA ? 'Diretor Executivo' :
                                        u.role === UserRole.EMBAIXADORA ? 'Embaixador' :
                                          u.role === UserRole.SUPERVISORA ? 'Supervisor' :
                                            u.role === UserRole.MANAGER ? 'Gestor' :
                                              u.role === UserRole.AFFILIATE ? 'Afiliado' :
                                                'Cliente'}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 text-center">
                                  <p className="text-[10px] font-bold text-slate-700">{u.joinedAt ? new Date(u.joinedAt).toLocaleDateString('pt-BR') : '---'}</p>
                                </td>
                                <td className="px-4 py-2.5">
                                  {manager ? (
                                    <p className="text-[10px] font-black text-indigo-600 uppercase tracking-tighter truncate max-w-[120px]">{manager.name}</p>
                                  ) : (
                                    <p className="text-[10px] text-slate-300 italic uppercase">Sem gestor</p>
                                  )}
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                  <div className="flex justify-end gap-1.5">
                                    {[UserRole.MANAGER, UserRole.SUPERVISORA, UserRole.EMBAIXADORA, UserRole.DIRETORA_EXECUTIVA].includes(u.role as any) && (
                                      <button
                                        onClick={() => setTransferTeamModal({ managerId: u.id, managerName: u.name })}
                                        className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                                        title="Transferir Equipe"
                                      >
                                        <Users size={16} />
                                      </button>
                                    )}
                                    <button
                                      onClick={() => { setEditingUser(u); setUserForm(u); setEditTeamTransferManagerId(''); setUserFormTab('ident'); setShowCPF(false); setShowUserForm(true); }}
                                      className="p-2 text-slate-400 hover:text-[#002b5c] hover:bg-white rounded-lg transition-all"
                                      title="Editar Usuário"
                                    >
                                      <Edit size={16} />
                                    </button>
                                    {onDeleteUser && (
                                      <button
                                        onClick={() => handleDeleteUserClick(u)}
                                        className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                                        title="Desativar Usuário"
                                      >
                                        <Trash2 size={16} />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                          {totalPages > 1 && (
                            <tr>
                              <td colSpan={6} className="px-4 py-3 bg-slate-50 border-t border-slate-100">
                                <div className="flex items-center justify-between">
                                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Página {usersPage} de {totalPages}</p>
                                  <div className="flex gap-2">
                                    <button disabled={usersPage === 1} onClick={() => { setUsersPage(p => p - 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowLeft size={16} /></button>
                                    <button disabled={usersPage === totalPages} onClick={() => { setUsersPage(p => p + 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowRight size={16} /></button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      );
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Modal de Desativação com Transferência */}
          {deletingUser && (
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[200] flex items-center justify-center p-4" onClick={() => setDeletingUser(null)}>
              <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6 space-y-4" onClick={e => e.stopPropagation()}>
                <h3 className="font-black text-slate-800 text-lg">Desativar Usuário</h3>
                <p className="text-sm font-bold text-slate-600">Usuário: <span className="text-red-600">{deletingUser.name}</span></p>

                <div className="space-y-1 bg-amber-50 p-3 rounded-xl border border-amber-200">
                  <label className="text-[9px] font-black uppercase text-amber-700 block">Transferir Equipe ({deletingUserTeam.length} membros) *</label>
                  <p className="text-[10px] text-amber-600 font-bold mb-2">Este usuário será desativado. Selecione quem assumirá sua equipe:</p>
                  <select
                    value={deletingUserTeamTransferManagerId}
                    onChange={e => setDeletingUserTeamTransferManagerId(e.target.value)}
                    className="w-full bg-white border border-amber-200 px-3 py-2.5 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-amber-400"
                  >
                    <option value="">Selecione o novo gestor da equipe...</option>
                    {users
                      .filter(u => [UserRole.MANAGER, UserRole.SUPERVISORA, UserRole.EMBAIXADORA, UserRole.DIRETORA_EXECUTIVA, UserRole.ADMIN].includes(u.role as UserRole) && u.id !== deletingUser.id && !u.deletedAt)
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map(m => (
                        <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
                      ))
                    }
                  </select>
                </div>

                <div className="flex gap-3 pt-2">
                  <button onClick={() => setDeletingUser(null)} className="flex-1 px-4 py-2.5 bg-slate-100 text-slate-600 text-sm font-black uppercase rounded-xl hover:bg-slate-200 transition">
                    Cancelar
                  </button>
                  <button
                    onClick={confirmDeleteUser}
                    disabled={!deletingUserTeamTransferManagerId}
                    className="flex-1 px-4 py-2.5 bg-red-600 text-white text-sm font-black uppercase rounded-xl hover:bg-red-700 transition flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    Desativar
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'payments' && (
            <div className="space-y-4">
              {/* Cabeçalho do Módulo */}
              <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
                <div>
                  <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Controle de Comissões</h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Acompanhamento de saldo, repasses e faturamento de afiliados</p>
                </div>
                <button
                  onClick={() => setShowCommissionFilters(!showCommissionFilters)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${showCommissionFilters ? 'bg-[#002b5c] text-white shadow-md' : 'bg-slate-50 text-slate-500 border border-slate-100 hover:bg-slate-100'}`}
                >
                  <Filter size={14} /> Filtrar
                </button>
              </div>

              {/* Filtros */}
              {showCommissionFilters && (
                <div className="bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm space-y-3 animate-in slide-in-from-top-2 duration-200">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-3">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">Buscar Afiliado</label>
                      <div className="relative">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                        <input
                          type="text"
                          placeholder="Nome do afiliado..."
                          value={commissionAffiliateSearch}
                          onChange={e => setCommissionAffiliateSearch(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-100 pl-10 pr-4 py-2.5 rounded-xl font-bold text-sm outline-none focus:bg-white focus:border-[#002b5c] transition-all"
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">Filtrar por Gestor</label>
                      <div className="relative">
                        <select
                          value={commissionManagerFilter}
                          onChange={e => setCommissionManagerFilter(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-100 px-4 py-2.5 rounded-xl font-bold text-sm outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
                        >
                          <option value="ALL">Todos os Gestores</option>
                          {users.filter(u => u.role === UserRole.MANAGER).map(m => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
                      </div>
                    </div>

                    <div className="space-y-3">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">Mês de Liberação</label>
                      <div className="relative">
                        <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                        <input
                          type="month"
                          value={commissionMonthFilter}
                          onChange={e => setCommissionMonthFilter(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-100 pl-10 pr-4 py-2.5 rounded-xl font-bold text-sm outline-none focus:bg-white focus:border-[#002b5c] transition-all"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col md:flex-row gap-6 items-end pt-4 border-t border-slate-50">
                    <div className="flex-1 space-y-3">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">Liberação De / Até</label>
                      <div className="flex items-center gap-3">
                        <input type="date" value={dateFilterStart} onChange={e => setDateFilterStart(e.target.value)} className="w-full md:w-auto bg-slate-50 border border-slate-100 px-4 py-2.5 rounded-xl font-bold text-sm outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                        <span className="text-slate-300 font-black h-px w-4 bg-slate-200"></span>
                        <input type="date" value={dateFilterEnd} onChange={e => setDateFilterEnd(e.target.value)} className="w-full md:w-auto bg-slate-50 border border-slate-100 px-4 py-2.5 rounded-xl font-bold text-sm outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                      </div>
                    </div>

                    <div className="flex items-center gap-3 mb-0.5">
                      {(dateFilterStart || dateFilterEnd || commissionAffiliateSearch || commissionManagerFilter !== 'ALL' || commissionMonthFilter) && (
                        <button
                          onClick={() => {
                            setDateFilterStart('');
                            setDateFilterEnd('');
                            setCommissionAffiliateSearch('');
                            setCommissionManagerFilter('ALL');
                            setCommissionMonthFilter('');
                          }}
                          className="p-3 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all border border-transparent hover:border-red-100 group"
                          title="Limpar Filtros"
                        >
                          <X size={20} className="group-hover:rotate-90 transition-transform" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Cards de Resumo de Comissões */}
              <div className="flex flex-wrap items-center gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4 group hover:border-blue-100 transition-all flex-1 min-w-[240px]">
                  <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                    <UserPlus size={20} />
                  </div>
                  <div>
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">Total Afiliados</p>
                    <p className="text-xl font-black text-slate-900 tracking-tighter leading-none">R$ {formatCurrency(commissionTotals.affiliateTotal)}</p>
                  </div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4 group hover:border-purple-100 transition-all flex-1 min-w-[240px]">
                  <div className="w-10 h-10 bg-purple-50 text-purple-600 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                    <Building2 size={20} />
                  </div>
                  <div>
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">Total Gestores</p>
                    <p className="text-xl font-black text-slate-900 tracking-tighter leading-none">R$ {formatCurrency(commissionTotals.managerTotal)}</p>
                  </div>
                </div>
                <div className="bg-[#002b5c] p-4 rounded-xl shadow-xl shadow-blue-900/10 flex items-center gap-4 group transition-all flex-1 min-w-[240px]">
                  <div className="w-10 h-10 bg-white/10 text-white rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                    <TrendingUp size={20} />
                  </div>
                  <div>
                    <p className="text-[9px] font-black text-blue-200 uppercase tracking-widest leading-none mb-1">Total Geral (Filtrado)</p>
                    <p className="text-xl font-black text-white tracking-tighter leading-none">R$ {formatCurrency(commissionTotals.grandTotal)}</p>
                  </div>
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-400 text-[9px] uppercase font-black tracking-widest border-b border-slate-100">
                    <tr><th className="px-4 py-1.5">Afiliado / Gestor</th><th className="px-4 py-1.5">Total de Vendas</th><th className="px-4 py-1.5">Comissões Pendentes</th><th className="px-4 py-1.5">Disponível p/ Saque</th><th className="px-4 py-1.5">Próxima Liberação</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(() => {
                      const today = new Date();

                      const userMap = new Map<string, any>();
                      filteredCommissions.forEach(comm => {
                        if (!userMap.has(comm.userId)) {
                          userMap.set(comm.userId, { userId: comm.userId, myCommissions: [] });
                        }
                        userMap.get(comm.userId).myCommissions.push(comm);
                      });

                      const aggregatedData = Array.from(userMap.values()).map(userStats => {
                        const usr = users.find(u => u.id === userStats.userId);
                        const uniqueOrderIds = Array.from(new Set<string>(userStats.myCommissions.map((c: any) => c.orderId)));
                        const totalSales = uniqueOrderIds.reduce((acc, id) => {
                          const order = orders.find(o => o.id === id);
                          if (order && [
                            OrderStatus.APPROVED,
                            OrderStatus.LABEL_GENERATED,
                            OrderStatus.PRINT_LABEL,
                            OrderStatus.IN_TRANSIT,
                            OrderStatus.DELIVERED,
                            'SHIPPED'
                          ].includes(order.status as any)) {
                            return acc + (order.total - (order.shippingCost || 0));
                          }
                          return acc;
                        }, 0);

                        const pendingComms = userStats.myCommissions.filter((c: any) => c.status === 'PENDING');

                        const actualPending = pendingComms.filter((c: any) => new Date(c.releaseDate) > today).reduce((acc: number, c: any) => acc + c.amount, 0);

                        const rawAvailable = pendingComms.filter((c: any) => new Date(c.releaseDate) <= today).reduce((acc: number, c: any) => acc + c.amount, 0);

                        const myWithdrawals = withdrawalRequests.filter(w => w.userId === userStats.userId);
                        const totalWithdrawn = myWithdrawals.filter(w => w.status === 'APPROVED').reduce((acc, w) => acc + w.amount, 0);
                        const totalWithdrawalPending = myWithdrawals.filter(w => w.status === 'PENDING').reduce((acc, w) => acc + w.amount, 0);

                        const availableBalance = Math.max(0, rawAvailable - totalWithdrawalPending);

                        const futureDates = pendingComms.filter((c: any) => new Date(c.releaseDate) > today).map((c: any) => new Date(c.releaseDate).getTime());
                        const nextReleaseDate = futureDates.length > 0 ? new Date(Math.min(...futureDates)) : null;

                        return {
                          id: userStats.userId,
                          usr,
                          totalSales,
                          actualPending,
                          availableBalance,
                          nextReleaseDate
                        };
                      }).sort((a, b) => b.availableBalance - a.availableBalance);

                      const totalPages = Math.ceil(aggregatedData.length / ITEMS_PER_PAGE);
                      const paginated = aggregatedData.slice((commissionsPage - 1) * ITEMS_PER_PAGE, commissionsPage * ITEMS_PER_PAGE);

                      return (
                        <>
                          {paginated.length === 0 && (
                            <tr>
                              <td colSpan={5} className="px-4 py-10 text-center text-slate-400 italic">Nenhuma comissão encontrada para os filtros aplicados.</td>
                            </tr>
                          )}
                          {paginated.map(data => (
                            <tr key={data.id} className="hover:bg-slate-50 transition-colors group">
                              <td className="px-4 py-1.5">
                                <div className="flex items-center gap-2">
                                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-black text-[10px] border ${
                                    data.usr?.role === UserRole.DIRETORA_EXECUTIVA ? 'bg-rose-50 text-rose-600 border-rose-100' :
                                    data.usr?.role === UserRole.EMBAIXADORA ? 'bg-amber-50 text-amber-600 border-amber-100' :
                                    data.usr?.role === UserRole.SUPERVISORA ? 'bg-teal-50 text-teal-600 border-teal-100' :
                                    data.usr?.role === UserRole.MANAGER ? 'bg-purple-50 text-purple-600 border-purple-100' : 'bg-blue-50 text-blue-600 border-blue-100'
                                  }`}>
                                    {data.usr?.role === UserRole.DIRETORA_EXECUTIVA ? 'DE' :
                                     data.usr?.role === UserRole.EMBAIXADORA ? 'E' :
                                     data.usr?.role === UserRole.SUPERVISORA ? 'S' :
                                     data.usr?.role === UserRole.MANAGER ? 'G' : 'A'}
                                  </div>
                                  <div>
                                    <p className="font-black text-slate-900 leading-none mb-0.5 group-hover:text-[#002b5c] transition-colors text-xs">{data.usr?.name || 'Parceiro'}</p>
                                    <p className="text-[8px] font-bold text-slate-400 tracking-widest uppercase">
                                      {data.usr?.role === UserRole.DIRETORA_EXECUTIVA ? 'Diretor Executivo' :
                                       data.usr?.role === UserRole.EMBAIXADORA ? 'Embaixador' :
                                       data.usr?.role === UserRole.SUPERVISORA ? 'Supervisor' :
                                       data.usr?.role === UserRole.MANAGER ? 'Gestor' : 'Afiliado'}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-1.5"><p className="text-xs font-black text-slate-900 tracking-tighter italic">R$ {formatCurrency(data.totalSales)}</p></td>
                              <td className="px-4 py-1.5">
                                <p className="text-xs font-black text-orange-500 tracking-tighter italic">R$ {formatCurrency(data.actualPending)}</p>
                              </td>
                              <td className="px-4 py-1.5">
                                <p className="text-xs font-black text-emerald-600 tracking-tighter italic">R$ {formatCurrency(data.availableBalance)}</p>
                              </td>
                              <td className="px-4 py-1.5">
                                {data.nextReleaseDate ? (
                                  <div className="flex items-center gap-1.5">
                                    <Calendar size={12} className="text-slate-300" />
                                    <p className="text-[10px] font-black tracking-tight text-slate-500">{data.nextReleaseDate.toLocaleDateString('pt-BR')}</p>
                                  </div>
                                ) : (
                                  <p className="text-[8px] font-bold uppercase text-slate-400 tracking-widest">Sem lançamentos</p>
                                )}
                              </td>
                            </tr>
                          ))}
                          {totalPages > 1 && (
                            <tr>
                              <td colSpan={5} className="px-4 py-3 bg-slate-50 border-t border-slate-100">
                                <div className="flex items-center justify-between">
                                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Página {commissionsPage} de {totalPages}</p>
                                  <div className="flex gap-2">
                                    <button disabled={commissionsPage === 1} onClick={() => { setCommissionsPage(p => p - 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowLeft size={16} /></button>
                                    <button disabled={commissionsPage === totalPages} onClick={() => { setCommissionsPage(p => p + 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowRight size={16} /></button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      );
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'products' && (
            <div className="space-y-4">
              {/* Cabeçalho do Módulo */}
              <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
                <div>
                  <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Controle de Produtos</h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Gestão de catálogo, estoque, preços e variações</p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => { setEditingProduct(null); setProductForm({ name: '', sku: '', ncm: '', cfop: '', cstCsosn: '', description: '', usageInstructions: '', importantInfo: '', includedItems: '', price: '', categoryId: '', subCategoryId: '', images: [], stock: '', sizes: [], sizePrices: [], weight: '', width: '', height: '', length: '', variationDimensions: {}, variationSkus: {}, variationImages: {}, fragranceIcon: '', is_enabled: true, showFragrance: true }); setProductFormTab('info'); setShowAddProduct(true); }}
                    className="bg-[#002b5c] text-white px-4 py-2 rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 hover:brightness-110 transition-all shadow-md active:scale-95"
                  >
                    <PlusCircle size={16} /> Novo Produto
                  </button>
                  <button
                    onClick={() => setShowProductFilters(!showProductFilters)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${showProductFilters ? 'bg-[#002b5c] text-white shadow-md' : 'bg-slate-50 text-slate-500 border border-slate-100 hover:bg-slate-100'}`}
                  >
                    <Filter size={14} /> Filtrar
                  </button>
                </div>
              </div>

              {/* Filtros */}
              {showProductFilters && (
                <div className="bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm animate-in slide-in-from-top-2 duration-200">
                  <div className="flex flex-col md:flex-row gap-3">
                    <div className="relative flex-1">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                      <input
                        type="text"
                        placeholder="Pesquisar produtos..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-100 pl-10 pr-4 py-2.5 rounded-xl font-medium outline-none focus:border-[#002b5c] transition-all"
                      />
                    </div>
                    <select
                      value={productStatusFilter}
                      onChange={e => setProductStatusFilter(e.target.value)}
                      className="bg-slate-50 border border-slate-100 px-4 py-2.5 rounded-xl font-medium text-slate-700 outline-none focus:border-[#002b5c] transition-all min-w-[150px]"
                    >
                      <option value="ALL">Todos os Status</option>
                      <option value="ACTIVE">Ativos</option>
                      <option value="INACTIVE">Inativos</option>
                    </select>
                    <select
                      value={productCategoryFilter}
                      onChange={e => setProductCategoryFilter(e.target.value)}
                      className="bg-slate-50 border border-slate-100 px-4 py-2.5 rounded-xl font-medium text-slate-700 outline-none focus:border-[#002b5c] transition-all min-w-[150px]"
                    >
                      <option value="ALL">Todas as Categorias</option>
                      {categories.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
              {showAddProduct && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
                  <div className="bg-white w-full max-w-6xl rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[92vh]">
                    <form onSubmit={handleProductSubmit} className="flex flex-col flex-1 min-h-0">
                      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#002b5c] text-white flex items-center justify-center shadow-md shadow-[#002b5c]/10">
                          <Package size={18} />
                        </div>
                        <div>
                          <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">{editingProduct ? 'Editar Produto' : 'Cadastrar Novo Produto'}</h3>
                          <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">Informações e configurações do produto</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${productForm.is_enabled ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-400'}`}>
                          {productForm.is_enabled ? 'Produto Ativo' : 'Produto Inativo'}
                        </span>
                        <button
                          onClick={() => { setShowAddProduct(false); setProductFormTab('info'); }}
                          className="p-2 bg-white border border-slate-200 text-slate-400 hover:text-red-500 rounded-xl hover:bg-slate-50 hover:shadow-sm transition-all"
                        >
                          <X size={18} />
                        </button>
                      </div>
                    </div>
                    <div className="px-6 py-3 bg-white border-b border-slate-100 flex gap-4 overflow-x-auto scrollbar-hide">
                      {[
                        { id: 'info', label: 'Informações', icon: <ClipboardList size={14} /> },
                        { id: 'tech', label: 'Técnicas & Fiscais', icon: <Ruler size={14} /> },
                        { id: 'sizes', label: 'Variações', icon: <Layers size={14} /> }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setProductFormTab(tab.id as any)}
                          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${
                            productFormTab === tab.id
                              ? 'bg-[#ebf3fe] text-[#002b5c] shadow-sm shadow-blue-500/5'
                              : 'text-slate-400 hover:text-[#002b5c] hover:bg-slate-50'
                          }`}
                        >
                          {tab.icon}
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex-1 overflow-y-auto bg-slate-50/70 p-4 md:p-5 space-y-3">
                      {productFormTab === 'info' && <div className="space-y-4 animate-in slide-in-from-bottom-2 duration-300"><div className="grid grid-cols-1 md:grid-cols-2 gap-4"><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Nome Comercial *</label><input required placeholder="Ex: Onbio Bio Tech" value={productForm.name} onChange={e => setProductForm({ ...productForm, name: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:border-[#002b5c] focus:bg-white transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">SKU</label><input placeholder="SKU" value={productForm.sku} onChange={e => setProductForm({ ...productForm, sku: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none uppercase focus:bg-white focus:border-[#002b5c] transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Preço Base *</label><input required type="number" step="0.01" value={productForm.price} onChange={e => setProductForm({ ...productForm, price: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Categoria *</label><div className="relative"><select required value={productForm.categoryId} onChange={e => setProductForm({ ...productForm, categoryId: e.target.value, subCategoryId: '' })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs appearance-none cursor-pointer outline-none focus:bg-white focus:border-[#002b5c] transition-all"><option value="">Selecione...</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select><ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} /></div></div>{(() => { const selectedCat = categories.find(c => c.id === productForm.categoryId); const subCats = selectedCat?.subCategories ? [...selectedCat.subCategories].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) : []; if (!subCats || subCats.length === 0) return null; return (<div className="space-y-1.5 md:col-span-2"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Subcategoria / Linha *</label><div className="flex gap-2 flex-wrap">{subCats.map(sc => (<button key={sc.id} type="button" onClick={() => setProductForm({ ...productForm, subCategoryId: sc.id })} className={`px-4 py-2 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all border ${productForm.subCategoryId === sc.id ? 'bg-[#002b5c] text-white border-[#002b5c] shadow-md' : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'}`}>{sc.name}</button>))}</div></div>); })()}<div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Estoque Inicial *</label><input required type="number" value={productForm.stock} onChange={e => setProductForm({ ...productForm, stock: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div><div className="space-y-1.5 flex items-center pt-5"><label className="flex items-center gap-2 cursor-pointer group"><div className="relative"><input type="checkbox" className="sr-only peer" checked={productForm.is_enabled} onChange={e => setProductForm({ ...productForm, is_enabled: e.target.checked })} /><div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#002b5c]"></div></div><div className="flex flex-col"><span className="text-[9px] font-black uppercase text-slate-400 group-hover:text-[#002b5c] transition-colors leading-tight">Produto Ativo</span><span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Disponível para venda na loja</span></div></label></div></div><div className="grid grid-cols-1 md:grid-cols-2 gap-4"><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Descrição Comercial *</label><textarea required value={productForm.description} onChange={e => setProductForm({ ...productForm, description: e.target.value })} rows={3} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] resize-none h-16 transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Modo de Uso</label><textarea value={productForm.usageInstructions} onChange={e => setProductForm({ ...productForm, usageInstructions: e.target.value })} rows={3} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] resize-none h-16 transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Informações Importantes</label><textarea value={productForm.importantInfo} onChange={e => setProductForm({ ...productForm, importantInfo: e.target.value })} rows={3} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] resize-none h-16 transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Itens Inclusos</label><textarea value={productForm.includedItems} onChange={e => setProductForm({ ...productForm, includedItems: e.target.value })} rows={3} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] resize-none h-16 transition-all" /></div></div>                  <div className="space-y-4"><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Galeria (Até 3)</label><div className="grid grid-cols-4 md:grid-cols-6 gap-4">{productForm.images.map((img, idx) => (<div key={idx} className="relative aspect-square bg-slate-50 border border-slate-100 rounded-2xl overflow-hidden shadow-sm"><img src={img} className="w-full h-full object-contain" /><button type="button" onClick={() => handleRemoveProductImage(idx)} className="absolute top-2 right-2 p-1.5 bg-red-500 text-white rounded-lg opacity-0 hover:opacity-100 transition-all"><X size={12} /></button></div>))}{productForm.images.length < 3 && (<label className="aspect-square bg-slate-50 border-2 border-dashed border-slate-200 p-4 rounded-2xl flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-[#002b5c] hover:bg-white transition-all"><input type="file" accept="image/*" className="hidden" onChange={handleProductImageUpload} /><Upload size={18} /></label>)}</div></div>

                        {/* UPLOAD DO ÍCONE DA FRAGRÂNCIA */}
                        <div className="space-y-3 bg-slate-50 p-6 rounded-[2rem] border border-slate-100">
                          <div className="flex justify-between items-center flex-wrap gap-4">
                            <div>
                              <label className="text-[10px] font-black uppercase text-slate-450 block ml-1">🎨 Ícone/Ilustração da Fragrância (No topo do card)</label>
                              <p className="text-[9px] text-slate-400 font-medium ml-1">Imagem que aparecerá logo acima do frasco do produto (ex: ramo de lavanda, folhas, etc.)</p>
                            </div>
                            <div className="flex items-center">
                              <label className="flex items-center gap-2 cursor-pointer group">
                                <div className="relative">
                                  <input type="checkbox" className="sr-only peer" checked={productForm.showFragrance} onChange={e => setProductForm({ ...productForm, showFragrance: e.target.checked })} />
                                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#002b5c]"></div>
                                </div>
                                <div className="flex flex-col">
                                  <span className="text-[9px] font-black uppercase text-slate-400 group-hover:text-[#002b5c] transition-colors leading-tight">Exibir Nome e Ícone</span>
                                  <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Mostrar fragrância no topo do card</span>
                                </div>
                              </label>
                            </div>
                          </div>

                          {productForm.fragranceIcon && (
                            <div className="relative w-28 h-12 rounded-xl overflow-hidden border border-slate-200 bg-white flex items-center justify-center">
                              <img src={productForm.fragranceIcon} alt="Preview fragrância" className="h-full object-contain" />
                              <button type="button" onClick={() => setProductForm({ ...productForm, fragranceIcon: '' })} className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 hover:bg-red-650"><X size={10} /></button>
                            </div>
                          )}

                          <div className="flex gap-2">
                            <input
                              type="text"
                              placeholder="URL da imagem da fragrância..."
                              value={productForm.fragranceIcon}
                              onChange={e => setProductForm({ ...productForm, fragranceIcon: e.target.value })}
                              className="flex-1 bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold outline-none focus:border-[#002b5c]"
                            />
                            <div className="relative">
                              <input
                                type="file"
                                accept="image/*"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    const compressed = await compressImage(file, 400, 0.8) as Blob;
                                    const ext = file.name.split('.').pop();
                                    const path = `products/frag_${Date.now()}.${ext}`;
                                    const { data, error } = await supabase.storage
                                      .from('onbio-images')
                                      .upload(path, compressed, { contentType: file.type, upsert: true });
                                    if (error) throw error;
                                    const { data: urlData } = supabase.storage.from('onbio-images').getPublicUrl(path);
                                    setProductForm({ ...productForm, fragranceIcon: urlData.publicUrl });
                                  } catch (err) {
                                    alert('Erro ao fazer upload da ilustração da fragrância.');
                                  }
                                }}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              />
                              <button type="button" className="px-4 py-2.5 bg-[#002b5c] text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 whitespace-nowrap">
                                <Upload size={14} /> Upload
                              </button>
                            </div>
                          </div>
                        </div>

                      </div>}
                      {productFormTab === 'tech' && <div className="space-y-4 animate-in slide-in-from-bottom-2 duration-300"><div className="grid grid-cols-1 sm:grid-cols-2 gap-4"><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Peso (kg)</label><input type="number" step="0.001" value={productForm.weight} onChange={e => setProductForm({ ...productForm, weight: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Largura (cm)</label><input type="number" value={productForm.width} onChange={e => setProductForm({ ...productForm, width: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Altura (cm)</label><input type="number" value={productForm.height} onChange={e => setProductForm({ ...productForm, height: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Comprimento (cm)</label><input type="number" value={productForm.length} onChange={e => setProductForm({ ...productForm, length: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div></div><div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100"><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">NCM</label><input value={productForm.ncm} onChange={e => setProductForm({ ...productForm, ncm: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">CFOP</label><input value={productForm.cfop} onChange={e => setProductForm({ ...productForm, cfop: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">CST/CSOSN</label><input value={productForm.cstCsosn} onChange={e => setProductForm({ ...productForm, cstCsosn: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div></div></div>}
                      {productFormTab === 'sizes' && <div className="space-y-10 animate-in slide-in-from-bottom-2 duration-300">
                        <div className="space-y-6">
                          {productForm.sizes.map((s, idx) => (
                            <div key={idx} className="bg-slate-50 p-6 rounded-[2rem] border border-slate-100 space-y-6">
                              <div className="flex gap-4">
                                <div className="flex-1 space-y-1">
                                  <label className="text-[9px] font-black uppercase text-slate-400 ml-1">Descrição do Tamanho / Variação</label>
                                  <input
                                    value={s}
                                    placeholder="Ex: P, M, G ou 1 Litro"
                                    onChange={e => {
                                      const oldName = productForm.sizes[idx];
                                      const newName = e.target.value;
                                      const ns = [...productForm.sizes];
                                      ns[idx] = newName;

                                      const nvd = { ...productForm.variationDimensions };
                                      if (oldName && nvd[oldName]) {
                                        nvd[newName] = nvd[oldName];
                                        delete nvd[oldName];
                                      }

                                      const nvs = { ...productForm.variationSkus };
                                      if (oldName && nvs[oldName] !== undefined) {
                                        nvs[newName] = nvs[oldName];
                                        delete nvs[oldName];
                                      }

                                      const nvi = { ...productForm.variationImages };
                                      if (oldName && nvi[oldName] !== undefined) {
                                        nvi[newName] = nvi[oldName];
                                        delete nvi[oldName];
                                      }

                                      setProductForm({ ...productForm, sizes: ns, variationDimensions: nvd, variationSkus: nvs, variationImages: nvi });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-6 py-3.5 rounded-2xl font-bold"
                                  />
                                </div>
                                <div className="w-40 space-y-1">
                                  <label className="text-[9px] font-black uppercase text-slate-400 ml-1">SKU da Variação</label>
                                  <input
                                    placeholder="Ex: SKU-P"
                                    value={productForm.variationSkus?.[s] || ''}
                                    onChange={e => {
                                      const nvs = { ...(productForm.variationSkus || {}) };
                                      nvs[s] = e.target.value;
                                      setProductForm({ ...productForm, variationSkus: nvs });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-6 py-3.5 rounded-2xl font-bold uppercase"
                                  />
                                </div>
                                <div className="w-40 space-y-1">
                                  <label className="text-[9px] font-black uppercase text-slate-400 ml-1">Preço (R$)</label>
                                  <input type="number" step="0.01" value={productForm.sizePrices[idx]} onChange={e => { const np = [...productForm.sizePrices]; np[idx] = e.target.value; setProductForm({ ...productForm, sizePrices: np }); }} className="w-full bg-white border border-slate-200 px-6 py-3.5 rounded-2xl font-bold" />
                                </div>
                                <button type="button" onClick={() => handleRemoveSize(idx)} className="mt-7 p-3.5 text-red-400 bg-white border border-red-100 rounded-2xl hover:bg-red-500 hover:text-white transition-all shadow-sm"><Trash2 size={18} /></button>
                              </div>

                              {/* Upload de Imagem da Variação */}
                              <div className="flex gap-4 items-center bg-white p-4 rounded-2xl border border-slate-200/60">
                                <div className="w-14 h-14 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center overflow-hidden shrink-0">
                                  {productForm.variationImages?.[s] ? (
                                    <img src={productForm.variationImages[s]} alt={`Preview ${s}`} className="w-full h-full object-contain" />
                                  ) : (
                                    <ImageIcon className="text-slate-350" size={24} />
                                  )}
                                </div>
                                <div className="flex-1 space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 ml-1">Imagem desta Variação</label>
                                  <div className="flex gap-2">
                                    <input
                                      type="text"
                                      placeholder="URL da Imagem para esta variação..."
                                      value={productForm.variationImages?.[s] || ''}
                                      onChange={e => {
                                        const nvi = { ...(productForm.variationImages || {}) };
                                        nvi[s] = e.target.value;
                                        setProductForm({ ...productForm, variationImages: nvi });
                                      }}
                                      className="flex-1 bg-slate-50 border border-slate-200 px-4 py-2 rounded-xl text-xs font-bold"
                                    />
                                    <div className="relative">
                                      <input
                                        type="file"
                                        accept="image/*"
                                        onChange={async (e) => {
                                          const file = e.target.files?.[0];
                                          if (!file) return;
                                          try {
                                            const compressed = await compressImage(file, 800, 0.8) as Blob;
                                            const ext = file.name.split('.').pop();
                                            const path = `products/var_${Date.now()}.${ext}`;
                                            const { data, error } = await supabase.storage
                                              .from('onbio-images')
                                              .upload(path, compressed, { contentType: file.type, upsert: true });
                                            if (error) throw error;
                                            const { data: urlData } = supabase.storage.from('onbio-images').getPublicUrl(path);

                                            const nvi = { ...(productForm.variationImages || {}) };
                                            nvi[s] = urlData.publicUrl;
                                            setProductForm({ ...productForm, variationImages: nvi });
                                          } catch (err) {
                                            alert('Erro ao fazer upload da imagem da variação.');
                                          }
                                        }}
                                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                                      />
                                      <button type="button" className="px-4 py-2 bg-slate-800 text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap">
                                        <Upload size={12} /> Upload
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-slate-200/50">
                                <div className="space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 ml-1 flex items-center gap-1"><Scale size={10} /> Peso (kg)</label>
                                  <input
                                    type="number" step="0.001"
                                    value={productForm.variationDimensions?.[s]?.weight || ''}
                                    onChange={e => {
                                      const nvd = { ...(productForm.variationDimensions || {}) };
                                      nvd[s] = { ...(nvd[s] || { weight: 0, height: 0, width: 0, length: 0 }), weight: parseFloat(e.target.value) || 0 };
                                      setProductForm({ ...productForm, variationDimensions: nvd });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 ml-1 flex items-center gap-1"><Ruler size={10} className="rotate-90" /> Altura (cm)</label>
                                  <input
                                    type="number"
                                    value={productForm.variationDimensions?.[s]?.height || ''}
                                    onChange={e => {
                                      const nvd = { ...(productForm.variationDimensions || {}) };
                                      nvd[s] = { ...(nvd[s] || { weight: 0, height: 0, width: 0, length: 0 }), height: parseFloat(e.target.value) || 0 };
                                      setProductForm({ ...productForm, variationDimensions: nvd });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 ml-1 flex items-center gap-1"><Ruler size={10} /> Largh (cm)</label>
                                  <input
                                    type="number"
                                    value={productForm.variationDimensions?.[s]?.width || ''}
                                    onChange={e => {
                                      const nvd = { ...(productForm.variationDimensions || {}) };
                                      nvd[s] = { ...(nvd[s] || { weight: 0, height: 0, width: 0, length: 0 }), width: parseFloat(e.target.value) || 0 };
                                      setProductForm({ ...productForm, variationDimensions: nvd });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 ml-1 flex items-center gap-1"><ArrowRight size={10} /> Comp (cm)</label>
                                  <input
                                    type="number"
                                    value={productForm.variationDimensions?.[s]?.length || ''}
                                    onChange={e => {
                                      const nvd = { ...(productForm.variationDimensions || {}) };
                                      nvd[s] = { ...(nvd[s] || { weight: 0, height: 0, width: 0, length: 0 }), length: parseFloat(e.target.value) || 0 };
                                      setProductForm({ ...productForm, variationDimensions: nvd });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                          <button type="button" onClick={handleAddSize} className="w-full py-5 border-2 border-dashed border-slate-200 rounded-[2rem] text-[10px] font-black uppercase text-slate-400 hover:text-[#002b5c] hover:border-[#002b5c] hover:bg-white transition-all flex items-center justify-center gap-2 shadow-sm">
                            <PlusCircle size={20} /> Adicionar Variação / Tamanho
                          </button>
                        </div>
                        <div className="bg-amber-50 p-6 rounded-[2rem] border border-amber-100 flex gap-4">
                          <Info className="text-amber-600 shrink-0" size={24} />
                          <p className="text-[10px] font-bold text-amber-800 leading-relaxed uppercase">
                            <span className="font-black">Dica:</span> As dimensões acima serão usadas para o cálculo do frete. Se deixadas em zero, o sistema usará as dimensões globais do produto informadas na aba "Dados Técnicos".
                          </p>
                        </div>
                      </div>}
                    </div>
                    <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex gap-3 justify-between items-center"><button type="button" onClick={() => { setShowAddProduct(false); setProductFormTab('info'); }} className="px-5 py-2.5 text-slate-400 font-black uppercase text-[10px] hover:text-red-500 transition-colors">Descartar</button><div className="flex gap-3">{productFormTab !== 'info' && <button type="button" onClick={() => setProductFormTab(productFormTab === 'tech' ? 'info' : 'sizes' ? 'tech' : 'info')} className="px-5 py-2.5 bg-white border border-slate-200 rounded-xl font-black uppercase text-[10px] hover:bg-slate-50 transition-all">Voltar</button>}{productFormTab !== 'sizes' ? <button type="button" onClick={() => setProductFormTab(productFormTab === 'info' ? 'tech' : 'sizes')} className="px-5 py-2.5 bg-[#002b5c] text-white rounded-xl font-black uppercase text-[10px] shadow hover:brightness-110 transition-all">Próximo</button> : <button type="submit" className="px-6 py-2.5 bg-emerald-600 text-white rounded-xl font-black uppercase text-[10px] tracking-widest shadow hover:brightness-110 transition-all active:scale-95">{editingProduct ? 'Salvar' : 'Concluir'}</button>}</div></div>
                    </form>
                  </div>
                </div>
              )}
              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase font-black tracking-widest border-b border-slate-100">
                    <tr><th className="px-4 py-2.5">Produto</th><th className="px-4 py-2.5">Categoria</th><th className="px-4 py-2.5">Preço Base</th><th className="px-4 py-2.5">Estoque</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5 text-right">Ação</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(() => {
                      const filtered = products.filter(p => {
                        const matchSearch = (p.name || '').toLowerCase().includes((searchTerm || '').toLowerCase());
                        const matchStatus = productStatusFilter === 'ALL' ? true : productStatusFilter === 'ACTIVE' ? p.is_enabled !== false : p.is_enabled === false;
                        const matchCategory = productCategoryFilter === 'ALL' ? true : p.categoryId === productCategoryFilter;
                        return matchSearch && matchStatus && matchCategory;
                      });
                      const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
                      const paginated = filtered.slice((productsPage - 1) * ITEMS_PER_PAGE, productsPage * ITEMS_PER_PAGE);

                      return (
                        <>
                          {paginated.map(p => (
                            <tr key={p.id} className="hover:bg-slate-50 group">
                              <td className="px-4 py-2.5">
                                <div className="flex items-center gap-3">
                                  <div className="w-11 h-11 bg-slate-50 rounded-xl border border-slate-100 p-1 flex items-center justify-center shrink-0">
                                    <img src={p.images[0]} className="w-full h-full object-contain" />
                                  </div>
                                  <div className="max-w-md">
                                    <p className="font-black text-slate-900 italic">{p.name}</p>
                                    <p className="text-[10px] font-mono text-slate-400 uppercase tracking-tighter">#{p.id.toUpperCase()}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-2.5">
                                <span className="px-2.5 py-1 rounded-full bg-blue-50 text-[#002b5c] text-[9px] font-black uppercase">
                                  {categories.find(c => c.id === p.categoryId)?.name || '---'}
                                </span>
                              </td>
                              <td className="px-4 py-2.5"><p className="text-base font-black text-[#002b5c]">R$ {formatCurrency(p.price)}</p></td>
                              <td className="px-4 py-2.5">
                                <div className="flex items-center gap-2">
                                  <span className={`w-2 h-2 rounded-full ${p.stock > 10 ? 'bg-emerald-500' : 'bg-red-500'}`}></span>
                                  <p className="font-black">{p.stock} un</p>
                                </div>
                              </td>
                              <td className="px-4 py-2.5">
                                <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border ${p.is_enabled !== false ? 'bg-emerald-50 border-emerald-100 text-emerald-600' : 'bg-slate-50 border-slate-100 text-slate-400'}`}>
                                  {p.is_enabled !== false ? 'Ativo' : 'Inativo'}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <div className="flex justify-end gap-1.5">
                                  <button onClick={() => { setEditingProduct(p); setProductForm({ ...p, sku: p.sku || '', ncm: p.ncm || '', cfop: p.cfop || '', cstCsosn: p.cstCsosn || '', price: p.price.toString(), stock: p.stock.toString(), description: p.description, usageInstructions: p.usageInstructions || '', importantInfo: p.importantInfo || '', includedItems: p.includedItems || '', sizes: p.sizes || [], sizePrices: p.sizePrices ? p.sizePrices.map(sp => sp.toString()) : [], weight: p.weight?.toString() || '', width: p.width?.toString() || '', height: p.height?.toString() || '', length: p.length?.toString() || '', variationDimensions: p.variationDimensions || {}, variationSkus: p.variationSkus || {}, variationImages: p.variationImages || {}, fragranceIcon: p.fragranceIcon || '', is_enabled: p.is_enabled !== false, showFragrance: p.showFragrance !== false }); setProductFormTab('info'); setShowAddProduct(true); }} className="p-2 text-blue-600 bg-blue-50 rounded-lg"><Edit size={16} /></button>
                                  <button onClick={() => onDeleteProduct(p.id)} className="p-2 text-red-500 bg-red-50 rounded-lg"><Trash2 size={16} /></button>
                                </div>
                              </td>
                            </tr>
                          ))}
                          {totalPages > 1 && (
                            <tr>
                              <td colSpan={5} className="px-4 py-3 bg-slate-50 border-t border-slate-100">
                                <div className="flex items-center justify-between">
                                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Página {productsPage} de {totalPages}</p>
                                  <div className="flex gap-2">
                                    <button disabled={productsPage === 1} onClick={() => { setProductsPage(p => p - 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowLeft size={16} /></button>
                                    <button disabled={productsPage === totalPages} onClick={() => { setProductsPage(p => p + 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowRight size={16} /></button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      );
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'categories' && (
            <div className="space-y-4">
              {/* Cabeçalho do Módulo */}
              <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
                <div>
                  <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Controle de Categorias</h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Gestão de divisões, linhas e ordenação do catálogo</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCategory(null);
                    setNewCategoryName('');
                    setNewCategoryDesc('');
                    setNewCategoryDiscount('0');
                    setNewCategoryOrder('0');
                    setNewCategoryIsFeatured(false);
                    setNewCategoryIsEnabled(true);
                    setNewCategoryBannerUrl('');
                    setNewCategoryBannerUrlMobile('');
                    setNewCategoryInfoImageUrl('');
                    setNewCategoryInfoImageUrlMobile('');
                    setNewCategorySubCategories([]);
                    setNewCategoryVideos([]);
                    setShowCategoryForm(true);
                  }}
                  className="px-4 py-2 bg-[#002b5c] text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 hover:brightness-110 transition-all shadow-md"
                >
                  <Plus size={14} /> Nova Categoria
                </button>
              </div>

              <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase font-black tracking-widest border-b border-slate-100">
                      <tr>
                        <th className="px-4 py-2.5">Categoria</th>
                        <th className="px-4 py-2.5">Desconto</th>
                        <th className="px-4 py-2.5">Destaque</th>
                        <th className="px-4 py-2.5">Subcategorias</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {categories.map(cat => (
                        <tr key={cat.id} className="hover:bg-slate-50 group">
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 bg-blue-50 text-[#002b5c] rounded-xl flex items-center justify-center shrink-0">
                                <Droplets size={20} />
                              </div>
                              <div>
                                <p className="font-black text-slate-900 italic">{cat.name}</p>
                                <p className="text-[9px] text-slate-400 font-mono">#{cat.id.toUpperCase()}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            {cat.affiliateDiscountPercentage !== undefined && cat.affiliateDiscountPercentage > 0 ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-600 text-[9px] font-black uppercase">
                                {(cat.affiliateDiscountPercentage * 100).toFixed(0)}%
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-bold">---</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            {cat.isFeatured ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-600 text-[8px] font-black uppercase tracking-widest border border-amber-100">
                                <Star size={8} fill="currentColor" /> Ordem #{cat.featuredOrder || 0}
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-bold">Não</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            {cat.subCategories && cat.subCategories.length > 0 ? (
                              <div className="flex flex-wrap gap-1 max-w-[200px]">
                                {cat.subCategories.map(sc => (
                                  <span key={sc.id} className="px-1.5 py-0.5 bg-slate-100 text-slate-600 text-[8px] font-bold rounded-full">
                                    {sc.name}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-medium">Nenhuma</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest border ${cat.is_enabled !== false ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-slate-50 text-slate-400 border-slate-100'}`}>
                              {cat.is_enabled !== false ? 'Ativo' : 'Inativo'}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <div className="flex gap-2 justify-end">
                              <button
                                onClick={() => {
                                  setEditingCategory(cat);
                                  setNewCategoryName(cat.name);
                                  setNewCategoryDesc(cat.description || '');
                                  setNewCategoryDiscount(((cat.affiliateDiscountPercentage || 0) * 100).toString());
                                  setNewCategoryOrder((cat.featuredOrder || 0).toString());
                                  setNewCategoryIsFeatured(cat.isFeatured || false);
                                  setNewCategoryIsEnabled(cat.is_enabled !== false);
                                  setNewCategoryBannerUrl(cat.bannerUrl || '');
                                  setNewCategoryBannerUrlMobile(cat.bannerUrlMobile || '');
                                  setNewCategoryInfoImageUrl(cat.infoImageUrl || '');
                                  setNewCategoryInfoImageUrlMobile(cat.infoImageUrlMobile || '');
                                  setNewCategorySubCategories(cat.subCategories || []);
                                  setNewCategoryVideos(cat.videos || []);
                                  setShowCategoryForm(true);
                                }}
                                className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-colors"
                              >
                                <Edit size={12} />
                              </button>
                              <button
                                onClick={() => handleDeleteCategory(cat.id)}
                                className="p-1.5 bg-red-50 text-red-500 rounded-lg hover:bg-red-100 transition-colors"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Form Modal for Creating/Editing Category */}
              {showCategoryForm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
                  <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#002b5c] text-white flex items-center justify-center shadow-md shadow-[#002b5c]/10">
                          <LayoutList size={18} />
                        </div>
                        <div>
                          <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">
                            {editingCategory ? 'Editar Categoria' : 'Cadastrar Nova Categoria'}
                          </h3>
                          <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">
                            Divisões, linhas e ordenação do catálogo
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${newCategoryIsEnabled ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-400'}`}>
                          {newCategoryIsEnabled ? 'Categoria Ativa' : 'Categoria Inativa'}
                        </span>
                        <button
                          onClick={() => {
                            setShowCategoryForm(false);
                            setEditingCategory(null);
                          }}
                          className="p-2 bg-white border border-slate-200 text-slate-400 hover:text-red-500 rounded-xl hover:bg-slate-50 hover:shadow-sm transition-all"
                        >
                          <X size={18} />
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-6 space-y-4 scrollbar-hide">
                      <form onSubmit={handleAddCategory} className="space-y-4">
                        <div>
                          <label className="text-[9px] font-black uppercase text-slate-400 block mb-1.5 ml-1">Nome</label>
                          <input required value={newCategoryName} onChange={e => setNewCategoryName(e.target.value)} className="w-full bg-slate-50 px-3 py-2 rounded-xl border border-slate-100 font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                        </div>
                        <div className="grid grid-cols-3 gap-3">
                          <div className="col-span-1">
                            <label className="text-[9px] font-black uppercase text-slate-400 block mb-1.5 ml-1">Desconto (%)</label>
                            <input
                              type="text"
                              value={newCategoryDiscount}
                              onChange={e => setNewCategoryDiscount(e.target.value)}
                              placeholder="0"
                              className="w-full bg-slate-50 px-3 py-2 rounded-xl border border-slate-100 font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all"
                            />
                          </div>
                          <div className="col-span-1">
                            <label className="text-[9px] font-black uppercase text-slate-400 block mb-1.5 ml-1">Ordem Home</label>
                            <input
                              type="number"
                              value={newCategoryOrder}
                              onChange={e => setNewCategoryOrder(e.target.value)}
                              placeholder="0"
                              className="w-full bg-slate-50 px-3 py-2 rounded-xl border border-slate-100 font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all"
                            />
                          </div>
                          <div className="col-span-1 flex flex-col gap-2 pt-2">
                            <label className="flex items-center gap-2 cursor-pointer group">
                              <div className="relative shrink-0">
                                <input
                                  type="checkbox"
                                  className="sr-only peer"
                                  checked={newCategoryIsEnabled}
                                  onChange={e => setNewCategoryIsEnabled(e.target.checked)}
                                />
                                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#002b5c]"></div>
                              </div>
                              <span className="text-[8px] font-black uppercase text-slate-400 group-hover:text-[#002b5c] transition-colors leading-none">Categoria Ativa</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer group">
                              <div className="relative shrink-0">
                                <input
                                  type="checkbox"
                                  className="sr-only peer"
                                  checked={newCategoryIsFeatured}
                                  onChange={e => setNewCategoryIsFeatured(e.target.checked)}
                                />
                                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#002b5c]"></div>
                              </div>
                              <span className="text-[8px] font-black uppercase text-slate-400 group-hover:text-[#002b5c] transition-colors leading-none">Destaque Home</span>
                            </label>
                          </div>
                        </div>
                        <div>
                          <label className="text-[9px] font-black uppercase text-slate-400 block mb-1.5 ml-1">Descrição</label>
                          <textarea value={newCategoryDesc} onChange={e => setNewCategoryDesc(e.target.value)} className="w-full bg-slate-50 px-3 py-2 rounded-xl border border-slate-100 font-bold text-xs resize-none h-16 outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                        </div>

                        {/* BANNER DA CATEGORIA */}
                        <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                          <label className="text-[10px] font-black uppercase text-slate-400 block">🖼️ Banner da Categoria</label>
                          <p className="text-[9px] text-slate-400 font-medium">Formato recomendado: JPG/WebP · Proporção 16:4 · Mín. 1200×300px</p>

                          {newCategoryBannerUrl && (
                            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-white">
                              <img
                                src={newCategoryBannerUrl}
                                alt="Preview do banner"
                                className="w-full h-24 object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => setNewCategoryBannerUrl('')}
                                className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          )}

                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={newCategoryBannerUrl}
                              onChange={e => setNewCategoryBannerUrl(e.target.value)}
                              placeholder="Cole a URL da imagem do banner..."
                              className="flex-1 bg-white border border-slate-200 px-3 py-2.5 rounded-xl text-xs font-medium outline-none focus:border-[#002b5c]"
                            />
                            <div className="relative">
                              <input
                                type="file"
                                accept="image/*"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    const sanitized = file.name
                                      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                                      .replace(/[^a-zA-Z0-9._-]/g, '_');
                                    const path = `categories/banner_${Date.now()}_${sanitized}`;
                                    const { data, error } = await supabase.storage
                                      .from('onbio-images')
                                      .upload(path, file, { contentType: file.type, upsert: true });
                                    if (error) throw error;
                                    const { data: urlData } = supabase.storage.from('onbio-images').getPublicUrl(path);
                                    setNewCategoryBannerUrl(urlData.publicUrl);
                                  } catch (err) {
                                    console.error('Error uploading banner:', err);
                                    alert('Erro ao fazer upload de banner.');
                                  }
                                }}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              />
                              <button type="button" className="px-4 py-2.5 bg-[#002b5c] text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 whitespace-nowrap">
                                <Upload size={14} /> Upload
                              </button>
                            </div>
                          </div>

                          {/* BANNER MOBILE */}
                          <label className="text-[10px] font-black uppercase text-slate-400 block pt-3">📱 Banner Mobile da Categoria (Opcional)</label>
                          {newCategoryBannerUrlMobile && (
                            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-white">
                              <img
                                src={newCategoryBannerUrlMobile}
                                alt="Preview do banner mobile"
                                className="w-full h-24 object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => setNewCategoryBannerUrlMobile('')}
                                className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          )}

                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={newCategoryBannerUrlMobile}
                              onChange={e => setNewCategoryBannerUrlMobile(e.target.value)}
                              placeholder="Cole a URL da imagem do banner mobile..."
                              className="flex-1 bg-white border border-slate-200 px-3 py-2.5 rounded-xl text-xs font-medium outline-none focus:border-[#002b5c]"
                            />
                            <div className="relative">
                              <input
                                type="file"
                                accept="image/*"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    const sanitized = file.name
                                      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                                      .replace(/[^a-zA-Z0-9._-]/g, '_');
                                    const path = `categories/banner_mobile_${Date.now()}_${sanitized}`;
                                    const { data, error } = await supabase.storage
                                      .from('onbio-images')
                                      .upload(path, file, { contentType: file.type, upsert: true });
                                    if (error) throw error;
                                    const { data: urlData } = supabase.storage.from('onbio-images').getPublicUrl(path);
                                    setNewCategoryBannerUrlMobile(urlData.publicUrl);
                                  } catch (err) {
                                    console.error('Error uploading mobile banner:', err);
                                    alert('Erro ao fazer upload do banner mobile.');
                                  }
                                }}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              />
                              <button type="button" className="px-4 py-2.5 bg-[#002b5c] text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 whitespace-nowrap">
                                <Upload size={14} /> Upload
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* IMAGEM INFORMATIVA DA CATEGORIA */}
                        <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                          <label className="text-[10px] font-black uppercase text-slate-400 block">📋 Imagem Informativa da Categoria</label>
                          <p className="text-[9px] text-slate-400 font-medium">Exibida abaixo dos produtos. Ex: modo de uso, benefícios, composição.</p>

                          {newCategoryInfoImageUrl && (
                            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-white">
                              <img
                                src={newCategoryInfoImageUrl}
                                alt="Preview da imagem informativa"
                                className="w-full h-24 object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => setNewCategoryInfoImageUrl('')}
                                className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          )}

                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={newCategoryInfoImageUrl}
                              onChange={e => setNewCategoryInfoImageUrl(e.target.value)}
                              placeholder="Cole a URL da imagem informativa..."
                              className="flex-1 bg-white border border-slate-200 px-3 py-2.5 rounded-xl text-xs font-medium outline-none focus:border-[#002b5c]"
                            />
                            <div className="relative">
                              <input
                                type="file"
                                accept="image/*"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    const sanitized = file.name
                                      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                                      .replace(/[^a-zA-Z0-9._-]/g, '_');
                                    const path = `categories/info_${Date.now()}_${sanitized}`;
                                    const { data, error } = await supabase.storage
                                      .from('onbio-images')
                                      .upload(path, file, { contentType: file.type, upsert: true });
                                    if (error) throw error;
                                    const { data: urlData } = supabase.storage.from('onbio-images').getPublicUrl(path);
                                    setNewCategoryInfoImageUrl(urlData.publicUrl);
                                  } catch (err) {
                                    console.error('Error uploading info image:', err);
                                    alert('Erro ao fazer upload da imagem informativa.');
                                  }
                                }}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              />
                              <button type="button" className="px-4 py-2.5 bg-[#002b5c] text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 whitespace-nowrap">
                                <Upload size={14} /> Upload
                              </button>
                            </div>
                          </div>

                          {/* IMAGEM INFORMATIVA MOBILE */}
                          <label className="text-[10px] font-black uppercase text-slate-400 block pt-3">📱 Imagem Informativa Mobile (Opcional)</label>
                          {newCategoryInfoImageUrlMobile && (
                            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-white">
                              <img
                                src={newCategoryInfoImageUrlMobile}
                                alt="Preview da imagem informativa mobile"
                                className="w-full h-24 object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => setNewCategoryInfoImageUrlMobile('')}
                                className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          )}

                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={newCategoryInfoImageUrlMobile}
                              onChange={e => setNewCategoryInfoImageUrlMobile(e.target.value)}
                              placeholder="Cole a URL da imagem informativa mobile..."
                              className="flex-1 bg-white border border-slate-200 px-3 py-2.5 rounded-xl text-xs font-medium outline-none focus:border-[#002b5c]"
                            />
                            <div className="relative">
                              <input
                                type="file"
                                accept="image/*"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    const sanitized = file.name
                                      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                                      .replace(/[^a-zA-Z0-9._-]/g, '_');
                                    const path = `categories/info_mobile_${Date.now()}_${sanitized}`;
                                    const { data, error } = await supabase.storage
                                      .from('onbio-images')
                                      .upload(path, file, { contentType: file.type, upsert: true });
                                    if (error) throw error;
                                    const { data: urlData } = supabase.storage.from('onbio-images').getPublicUrl(path);
                                    setNewCategoryInfoImageUrlMobile(urlData.publicUrl);
                                  } catch (err) {
                                    console.error('Error uploading mobile info image:', err);
                                    alert('Erro ao fazer upload da imagem informativa mobile.');
                                  }
                                }}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              />
                              <button type="button" className="px-4 py-2.5 bg-[#002b5c] text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 whitespace-nowrap">
                                <Upload size={14} /> Upload
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* SUBCATEGORIAS */}
                        <div className="space-y-4 bg-slate-50 p-6 rounded-[2rem] border border-slate-100">
                          <div className="flex justify-between items-center">
                            <label className="text-[10px] font-black uppercase text-slate-450 block ml-1">🏷️ Subcategorias</label>
                            <button
                              type="button"
                              onClick={() => {
                                const name = prompt('Digite o nome da subcategoria:');
                                if (!name) return;
                                const ordStr = prompt('Ordem de exposição (ex: 1, 2, 3):', '0');
                                const order = parseInt(ordStr) || 0;
                                const discStr = prompt('Porcentagem de desconto para Afiliados/Gestores (ex: 10 para 10%):', '0');
                                const discount = (parseFloat(discStr) || 0) / 100;
                                const newSub = {
                                  id: `sub_${Date.now()}`,
                                  name,
                                  order,
                                  affiliateDiscountPercentage: discount
                                };
                                setNewCategorySubCategories(prev => [...prev, newSub].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
                              }}
                              className="text-[9px] font-black uppercase tracking-wider text-blue-600 bg-blue-50 px-3 py-1.5 rounded-lg hover:bg-blue-600 hover:text-white transition-all"
                            >
                              + Adicionar
                            </button>
                          </div>

                          {newCategorySubCategories.length > 0 ? (
                            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                              {newCategorySubCategories.map((sub, idx) => (
                                <div key={sub.id} className="flex gap-2 items-center bg-white p-3 rounded-xl border border-slate-200/80 shadow-sm justify-between">
                                  <div className="flex gap-2 items-center">
                                    <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center text-[9px] font-black text-slate-500">
                                      {sub.order ?? 0}
                                    </span>
                                    <div>
                                      <span className="text-xs font-bold text-slate-800">{sub.name}</span>
                                      {sub.affiliateDiscountPercentage !== undefined && sub.affiliateDiscountPercentage > 0 && (
                                        <p className="text-[8px] font-black text-emerald-600 uppercase tracking-wider">
                                          {(sub.affiliateDiscountPercentage * 100).toFixed(0)}% Desconto
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const name = prompt('Editar nome da subcategoria:', sub.name);
                                        if (!name) return;
                                        const ordStr = prompt('Editar ordem:', (sub.order ?? 0).toString());
                                        const order = parseInt(ordStr) || 0;
                                        const discStr = prompt('Editar porcentagem de desconto (ex: 10 para 10%):', ((sub.affiliateDiscountPercentage || 0) * 100).toString());
                                        const discount = (parseFloat(discStr) || 0) / 100;
                                        setNewCategorySubCategories(prev =>
                                          prev.map((s, i) => i === idx ? { ...s, name, order, affiliateDiscountPercentage: discount } : s).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
                                        );
                                      }}
                                      className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                                    >
                                      <Edit size={12} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setNewCategorySubCategories(prev => prev.filter((_, i) => i !== idx))}
                                      className="p-1 text-red-500 hover:bg-red-50 rounded"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[10px] text-slate-400 text-center py-2 font-medium">Nenhuma subcategoria cadastrada</p>
                          )}
                        </div>

                        {/* VÍDEOS DE USO */}
                        <div className="space-y-4 bg-slate-50 p-6 rounded-[2rem] border border-slate-100">
                          <div className="flex justify-between items-center">
                            <label className="text-[10px] font-black uppercase text-slate-450 block ml-1">🎬 Vídeos de Uso</label>
                            <button
                              type="button"
                              onClick={() => {
                                const url = prompt('Digite a URL do vídeo do YouTube:');
                                if (!url) return;
                                const title = prompt('Título do vídeo:');
                                if (!title) return;
                                const description = prompt('Descrição (opcional):') || '';
                                const newVid = {
                                  id: `vid_${Date.now()}`,
                                  url,
                                  title,
                                  description
                                };
                                setNewCategoryVideos(prev => [...prev, newVid]);
                              }}
                              className="text-[9px] font-black uppercase tracking-wider text-blue-600 bg-blue-50 px-3 py-1.5 rounded-lg hover:bg-blue-600 hover:text-white transition-all"
                            >
                              + Adicionar
                            </button>
                          </div>

                          {newCategoryVideos.length > 0 ? (
                            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                              {newCategoryVideos.map((vid, idx) => (
                                <div key={vid.id} className="flex gap-2 items-center bg-white p-3 rounded-xl border border-slate-200/80 shadow-sm justify-between">
                                  <div className="flex-1 min-w-0 pr-4">
                                    <span className="text-xs font-bold text-slate-800 block truncate">{vid.title}</span>
                                    <span className="text-[9px] text-slate-400 font-mono block truncate">{vid.url}</span>
                                  </div>
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const url = prompt('Editar URL:', vid.url);
                                        if (!url) return;
                                        const title = prompt('Editar Título:', vid.title);
                                        if (!title) return;
                                        const description = prompt('Editar Descrição:', vid.description || '');
                                        setNewCategoryVideos(prev =>
                                          prev.map((v, i) => i === idx ? { ...v, url, title, description } : v)
                                        );
                                      }}
                                      className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                                    >
                                      <Edit size={12} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setNewCategoryVideos(prev => prev.filter((_, i) => i !== idx))}
                                      className="p-1 text-red-500 hover:bg-red-50 rounded"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[10px] text-slate-400 text-center py-2 font-medium">Nenhum vídeo cadastrado</p>
                          )}
                        </div>

                        <div className="flex gap-3 pt-4 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => {
                              setShowCategoryForm(false);
                              setEditingCategory(null);
                            }}
                            className="flex-1 h-10 border border-slate-200 hover:bg-slate-50 text-slate-500 rounded-xl font-black uppercase text-xs tracking-wider"
                          >
                            Cancelar
                          </button>
                          <button type="submit" className="flex-[2] h-10 bg-[#002b5c] text-white rounded-xl font-black uppercase text-xs tracking-wider hover:brightness-110 transition-all shadow-md">
                            {editingCategory ? 'Salvar Alterações' : 'Criar Categoria'}
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'coupons' && (
            <div className="space-y-4">
              {/* Cabeçalho do Módulo */}
              <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
                <div>
                  <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Controle de Cupons</h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Gestão de códigos promocionais, descontos e frete grátis</p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => {
                      setEditingCoupon(null);
                      setCouponForm({
                        code: '',
                        type: 'PERCENT',
                        value: '',
                        minOrderValue: '',
                        expiryDate: '',
                        isFreeShipping: false,
                        startDate: '',
                        endDate: '',
                        startTime: '',
                        endTime: '',
                        isSingleUse: false,
                        isActive: true
                      });
                      setShowCouponForm(true);
                    }}
                    className="bg-[#002b5c] text-white px-4 py-2 rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 hover:brightness-110 transition-all shadow-md active:scale-95 whitespace-nowrap"
                  >
                    <Ticket size={15} /> Novo Cupom
                  </button>
                  <button
                    onClick={() => setShowCouponFilters(!showCouponFilters)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${showCouponFilters ? 'bg-[#002b5c] text-white shadow-md' : 'bg-slate-50 text-slate-500 border border-slate-100 hover:bg-slate-100'}`}
                  >
                    <Filter size={14} /> Filtrar
                  </button>
                </div>
              </div>

              {/* Filtros */}
              {showCouponFilters && (
                <div className="bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm animate-in slide-in-from-top-2 duration-200">
                  <div className="relative w-full max-w-md">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <input
                      type="text"
                      placeholder="Pesquisar cupons..."
                      value={couponSearchTerm}
                      onChange={e => setCouponSearchTerm(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-100 px-10 py-2.5 rounded-xl font-medium text-sm outline-none focus:border-[#002b5c] transition-all"
                    />
                  </div>
                </div>
              )}

              {showCouponForm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
                  <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col">
                    <div className="bg-[#2d3748] px-5 py-4 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center">
                          <Ticket size={14} className="text-white" />
                        </div>
                        <h3 className="text-xs font-black uppercase text-white tracking-wider">{editingCoupon ? 'Editar Cupom' : 'Criar Novo Cupom'}</h3>
                      </div>
                      <button onClick={() => setShowCouponForm(false)} className="p-1.5 text-white/60 hover:text-white rounded-lg hover:bg-white/10 transition-all">
                        <X size={16} />
                      </button>
                    </div>

                    <form onSubmit={handleCouponSubmit} className="p-4 space-y-2.5">

                      {/* Código + Valor Mínimo */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Código</label>
                          <input
                            required
                            placeholder="EX: VERÃO20"
                            value={couponForm.code}
                            onChange={e => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
                            className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold uppercase outline-none focus:border-[#2d3748] focus:bg-white transition-all"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Mínimo do Pedido <span className="normal-case text-slate-300">(opc)</span></label>
                          <input
                            type="number"
                            step="0.01"
                            placeholder="R$ 0,00"
                            value={couponForm.minOrderValue}
                            onChange={e => setCouponForm({ ...couponForm, minOrderValue: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:border-[#2d3748] focus:bg-white transition-all"
                          />
                        </div>
                      </div>

                      {/* Tipo + Valor */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Tipo</label>
                          <div className="relative">
                            <select
                              value={couponForm.type}
                              onChange={e => setCouponForm({ ...couponForm, type: e.target.value as any })}
                              className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold appearance-none cursor-pointer outline-none focus:border-[#2d3748] transition-all"
                            >
                              <option value="PERCENT">% Porcentagem</option>
                              <option value="FIXED">R$ Fixo</option>
                            </select>
                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={12} />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Valor</label>
                          <input
                            required
                            type="number"
                            step="0.01;0.1"
                            placeholder="Valor"
                            value={couponForm.value}
                            onChange={e => setCouponForm({ ...couponForm, value: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:border-[#2d3748] focus:bg-white transition-all"
                          />
                        </div>
                      </div>

                      {/* Vigência */}
                      <div className="rounded-xl border border-slate-100 overflow-hidden">
                        <div className="bg-slate-50 px-3 py-1 border-b border-slate-100">
                          <span className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Vigência <span className="normal-case text-slate-300">(opcional)</span></span>
                        </div>
                        <div className="p-2.5 grid grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <label className="text-[8px] font-black uppercase text-slate-400 ml-0.5">Data início</label>
                            <input
                              type="date"
                              value={couponForm.startDate}
                              onChange={e => setCouponForm({ ...couponForm, startDate: e.target.value })}
                              className="w-full bg-white border border-slate-100 px-2 py-1.5 rounded-lg text-xs font-bold outline-none focus:border-[#2d3748] transition-all"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[8px] font-black uppercase text-slate-400 ml-0.5">Hora início</label>
                            <input
                              type="time"
                              value={couponForm.startTime}
                              onChange={e => setCouponForm({ ...couponForm, startTime: e.target.value })}
                              className="w-full bg-white border border-slate-100 px-2 py-1.5 rounded-lg text-xs font-bold outline-none focus:border-[#2d3748] transition-all"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[8px] font-black uppercase text-slate-400 ml-0.5">Data limite</label>
                            <input
                              type="date"
                              value={couponForm.endDate || couponForm.expiryDate}
                              onChange={e => setCouponForm({ ...couponForm, endDate: e.target.value, expiryDate: e.target.value })}
                              className="w-full bg-white border border-slate-100 px-2 py-1.5 rounded-lg text-xs font-bold outline-none focus:border-[#2d3748] transition-all"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[8px] font-black uppercase text-slate-400 ml-0.5">Hora limite</label>
                            <input
                              type="time"
                              value={couponForm.endTime}
                              onChange={e => setCouponForm({ ...couponForm, endTime: e.target.value })}
                              className="w-full bg-white border border-slate-100 px-2 py-1.5 rounded-lg text-xs font-bold outline-none focus:border-[#2d3748] transition-all"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Toggles */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {[
                          {
                            key: 'isSingleUse',
                            label: 'Uso Único',
                            desc: 'Inativado após o 1º uso',
                            checked: couponForm.isSingleUse,
                            onChange: (v: boolean) => setCouponForm({ ...couponForm, isSingleUse: v }),
                          },
                          {
                            key: 'isActive',
                            label: 'Cupom Ativo',
                            desc: 'Uso imediato',
                            checked: couponForm.isActive,
                            onChange: (v: boolean) => setCouponForm({ ...couponForm, isActive: v }),
                          },
                          {
                            key: 'isFreeShipping',
                            label: 'Frete Grátis',
                            desc: 'Zera frete do pedido',
                            checked: couponForm.isFreeShipping,
                            onChange: (v: boolean) => setCouponForm({ ...couponForm, isFreeShipping: v }),
                          },
                        ].map(item => (
                          <label key={item.key} className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-100 rounded-xl cursor-pointer hover:border-slate-200 transition-all group">
                            <div className="min-w-0">
                              <p className="text-[10px] font-black text-slate-700 leading-tight">{item.label}</p>
                              <p className="text-[8px] text-slate-400 truncate">{item.desc}</p>
                            </div>
                            <div
                              onClick={() => item.onChange(!item.checked)}
                              className={`relative w-8 h-4.5 rounded-full transition-colors flex-shrink-0 cursor-pointer ${item.checked ? 'bg-[#2d3748]' : 'bg-slate-200'}`}
                              style={{ width: 32, height: 18 }}
                            >
                              <span
                                className={`absolute top-0.5 left-0.5 w-[14px] h-[14px] bg-white rounded-full shadow transition-transform ${item.checked ? 'translate-x-[14px]' : 'translate-x-0'}`}
                              />
                            </div>
                          </label>
                        ))}
                      </div>

                      {/* Botões */}
                      <div className="pt-2 flex gap-3">
                        <button
                          type="button"
                          onClick={() => setShowCouponForm(false)}
                          className="flex-1 bg-slate-100 text-slate-600 py-2.5 rounded-lg text-xs font-black uppercase hover:bg-slate-200 transition-all"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="flex-1 bg-[#2d3748] text-white py-2.5 rounded-lg text-xs font-black uppercase shadow hover:brightness-110 transition-all"
                        >
                          {editingCoupon ? 'Salvar' : 'Criar Cupom'}
                        </button>
                      </div>
                    </form>

                  </div>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-400 text-[9px] uppercase font-black tracking-widest border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-3">Cupom</th>
                      <th className="px-4 py-3">Desconto</th>
                      <th className="px-4 py-3">Min. Pedido</th>
                      <th className="px-4 py-3">Vencimento</th>
                      <th className="px-4 py-3">Usos</th>
                      <th className="px-4 py-3 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(() => {
                      const filtered = coupons.filter(c => (c.code || '').toLowerCase().includes((couponSearchTerm || '').toLowerCase()));
                      const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
                      const paginated = filtered.slice((couponsPage - 1) * ITEMS_PER_PAGE, couponsPage * ITEMS_PER_PAGE);

                      return (
                        <>
                          {paginated.map(c => (
                            <tr key={c.id} className="hover:bg-slate-50 group transition-colors">
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-1.5">
                                  <p className="font-black text-[#002b5c] italic text-sm">{c.code}</p>
                                  {c.isSingleUse && (
                                    <span className="bg-[#6366f1]/10 text-[#6366f1] text-[8px] font-bold px-1.5 py-0.5 rounded uppercase">Uso Único</span>
                                  )}
                                  {c.isActive === false && (
                                    <span className="bg-red-50 text-red-600 text-[8px] font-bold px-1.5 py-0.5 rounded uppercase">Inativo</span>
                                  )}
                                </div>
                                <p className="text-[9px] font-mono text-slate-400 uppercase tracking-tighter">ID: {c.id.split('_')[1]}</p>
                              </td>
                              <td className="px-4 py-3">
                                <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase ${c.type === 'PERCENT' ? 'bg-blue-50 text-blue-600' : 'bg-emerald-50 text-emerald-600'}`}>
                                  {c.type === 'PERCENT' ? `${(c.value * 100).toFixed(0)}% OFF` : `R$ ${formatCurrency(c.value)} OFF`}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-sm font-bold text-slate-600">
                                {c.minOrderValue && c.minOrderValue > 0 ? `R$ ${formatCurrency(c.minOrderValue)}` : 'Sem mínimo'}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-1.5">
                                  <Calendar size={14} className={c.expiryDate && new Date(c.expiryDate + 'T23:59:59') < new Date() ? 'text-red-400' : 'text-slate-300'} />
                                  <p className={`text-[10px] font-bold uppercase ${c.expiryDate && new Date(c.expiryDate + 'T23:59:59') < new Date() ? 'text-red-500' : 'text-slate-500'}`}>
                                    {c.expiryDate ? new Date(c.expiryDate + 'T23:59:59').toLocaleDateString('pt-BR') : 'Sem expiração'}
                                  </p>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-center">
                                <p className="font-black text-slate-900 text-sm">{c.usageCount}</p>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="flex justify-end gap-2">
                                  <button
                                    onClick={() => {
                                      setEditingCoupon(c);
                                      setCouponForm({
                                        code: c.code,
                                        type: c.type,
                                        value: c.type === 'PERCENT' ? (c.value * 100).toString() : c.value.toString(),
                                        minOrderValue: c.minOrderValue?.toString() || '',
                                        expiryDate: c.expiryDate || '',
                                        isFreeShipping: c.isFreeShipping || false,
                                        startDate: c.startDate || '',
                                        endDate: c.endDate || '',
                                        startTime: c.startTime || '',
                                        endTime: c.endTime || '',
                                        isSingleUse: c.isSingleUse || false,
                                        isActive: c.isActive !== false
                                      });
                                      setShowCouponForm(true);
                                    }}
                                    className="p-1.5 text-slate-400 hover:text-[#002b5c] hover:bg-slate-100 rounded-lg transition-all"
                                  >
                                    <Edit size={15} />
                                  </button>
                                  <button
                                    onClick={() => onUpdateCoupons(coupons.filter(cp => cp.id !== c.id))}
                                    className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                          {totalPages > 1 && (
                            <tr>
                              <td colSpan={6} className="px-4 py-3 bg-slate-50 border-t border-slate-100">
                                <div className="flex items-center justify-between">
                                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Página {couponsPage} de {totalPages}</p>
                                  <div className="flex gap-2">
                                    <button disabled={couponsPage === 1} onClick={() => { setCouponsPage(p => p - 1); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowLeft size={16} /></button>
                                    <button disabled={couponsPage === totalPages} onClick={() => { setCouponsPage(p => p + 1); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowRight size={16} /></button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      );
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {
            activeTab === 'testimonials' && (
              <div className="space-y-8">
                <div className="flex justify-between items-center"><div><h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Depoimentos</h3><p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Gestão de prova social da loja</p></div><button onClick={() => { setEditingTestimonial(null); setTestimonialForm({ name: '', role: '', content: '', rating: 5, avatar: '' }); setShowTestimonialForm(true); }} className="bg-[#002b5c] text-white px-8 py-3 rounded-xl font-black text-xs uppercase shadow-lg">Novo Depoimento</button></div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {testimonials.map(t => {
                    const product = products.find(p => p.id === t.productId);
                    return (
                      <div key={t.id} className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm flex flex-col group relative overflow-hidden">
                        {/* Status Badge */}
                        <div className="absolute top-0 right-0">
                          <span className={`px-4 py-1.5 rounded-bl-2xl text-[8px] font-black uppercase tracking-widest ${t.status?.toUpperCase() === 'APPROVED' ? 'bg-green-100 text-green-700' :
                            t.status?.toUpperCase() === 'REJECTED' ? 'bg-red-100 text-red-700' :
                              'bg-amber-100 text-amber-700'
                            }`}>
                            {t.status?.toUpperCase() === 'APPROVED' ? 'Aprovado' : t.status?.toUpperCase() === 'REJECTED' ? 'Rejeitado' : 'Pendente'}
                          </span>
                        </div>

                        <div className="flex gap-1 mb-6">
                          {[...Array(5)].map((_, i) => (
                            <Star key={i} size={14} className={i < t.rating ? 'text-amber-400' : 'text-slate-200'} fill={i < t.rating ? 'currentColor' : 'none'} />
                          ))}
                        </div>

                        <p className="text-slate-600 font-medium italic mb-6 flex-1 leading-relaxed">"{t.content}"</p>

                        {product && (
                          <div className="mb-6 p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center gap-3">
                            <div className="w-8 h-8 bg-white rounded-lg border border-slate-100 flex items-center justify-center overflow-hidden">
                              <img src={product.images[0]} className="w-full h-full object-contain" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">Produto Avaliado</p>
                              <p className="text-[10px] font-bold text-slate-700">{product.name}</p>
                            </div>
                          </div>
                        )}

                        <div className="flex items-center gap-4">
                          {t.avatar ? (
                            <img src={t.avatar} className="w-12 h-12 rounded-2xl object-cover" />
                          ) : (
                            <div className="w-12 h-12 bg-blue-50 text-[#002b5c] flex items-center justify-center rounded-2xl font-black uppercase">{t.name.charAt(0)}</div>
                          )}
                          <div>
                            <h4 className="font-black text-slate-900 text-sm">{t.name}</h4>
                            <p className="text-[10px] font-bold text-slate-400 uppercase">{t.role}</p>
                          </div>
                        </div>

                        <div className="mt-8 flex gap-2">
                          {(!t.status || t.status.toUpperCase() === 'PENDING') && (
                            <>
                              <button
                                onClick={() => onUpdateTestimonialStatus?.(t.id, 'APPROVED')}
                                className="flex-1 bg-green-50 text-green-600 py-3 rounded-xl font-black uppercase text-[10px] tracking-widest hover:bg-green-600 hover:text-white transition-all"
                              >
                                Aprovar
                              </button>
                              <button
                                onClick={() => onUpdateTestimonialStatus?.(t.id, 'REJECTED')}
                                className="flex-1 bg-red-50 text-red-600 py-3 rounded-xl font-black uppercase text-[10px] tracking-widest hover:bg-red-600 hover:text-white transition-all"
                              >
                                Rejeitar
                              </button>
                            </>
                          )}
                          {(t.status && (t.status.toUpperCase() === 'APPROVED' || t.status.toUpperCase() === 'REJECTED')) && (
                            <button
                              onClick={() => onUpdateTestimonialStatus?.(t.id, 'PENDING')}
                              className="flex-1 bg-slate-50 text-slate-400 py-3 rounded-xl font-black uppercase text-[10px] tracking-widest hover:bg-slate-200 transition-all"
                            >
                              Mudar para Pendente
                            </button>
                          )}
                        </div>

                        <div className="absolute bottom-6 right-6 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => { setEditingTestimonial(t); setTestimonialForm({ ...t, avatar: t.avatar || '' }); setShowTestimonialForm(true); }} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg"><Edit size={16} /></button>
                          <button onClick={() => { if (confirm('Excluir?')) onUpdateTestimonials(testimonials.filter(x => x.id !== t.id)); }} className="p-2 text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={16} /></button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )
          }

          {showTestimonialForm && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
              <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col">
                <div className="bg-[#002b5c] px-5 py-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center">
                      <Star size={14} className="text-white" />
                    </div>
                    <h3 className="text-xs font-black uppercase text-white tracking-wider">{editingTestimonial ? 'Editar Depoimento' : 'Novo Depoimento'}</h3>
                  </div>
                  <button onClick={() => setShowTestimonialForm(false)} className="p-1.5 text-white/60 hover:text-white rounded-lg hover:bg-white/10 transition-all">
                    <X size={16} />
                  </button>
                </div>

                <form onSubmit={handleTestimonialSubmit} className="p-4 space-y-2.5">
                  <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Nome *</label>
                    <input
                      required
                      placeholder="Ex: João Silva"
                      value={testimonialForm.name}
                      onChange={e => setTestimonialForm({ ...testimonialForm, name: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:border-[#002b5c] focus:bg-white transition-all"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Cargo / Subtítulo *</label>
                    <input
                      required
                      placeholder="Ex: Cliente Satisfeito / Afiliado"
                      value={testimonialForm.role}
                      onChange={e => setTestimonialForm({ ...testimonialForm, role: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:border-[#002b5c] focus:bg-white transition-all"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase text-slate-450 block ml-1">Avatar / Imagem de Perfil (Opcional)</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="URL da imagem de perfil..."
                        value={testimonialForm.avatar}
                        onChange={e => setTestimonialForm({ ...testimonialForm, avatar: e.target.value })}
                        className="flex-1 bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:border-[#002b5c] focus:bg-white transition-all"
                      />
                      <div className="relative">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleTestimonialAvatarUpload}
                          className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                        />
                        <button type="button" className="px-4 py-2 bg-[#002b5c] text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 whitespace-nowrap h-full">
                          <Upload size={14} /> Upload
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Nota (1 a 5) *</label>
                    <input
                      required
                      type="number"
                      min={1}
                      max={5}
                      value={testimonialForm.rating}
                      onChange={e => setTestimonialForm({ ...testimonialForm, rating: parseInt(e.target.value) || 5 })}
                      className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:border-[#002b5c] focus:bg-white transition-all"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Depoimento *</label>
                    <textarea
                      required
                      rows={4}
                      placeholder="Escreva o texto do depoimento aqui..."
                      value={testimonialForm.content}
                      onChange={e => setTestimonialForm({ ...testimonialForm, content: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:border-[#002b5c] focus:bg-white transition-all resize-none"
                    />
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowTestimonialForm(false)}
                      className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-3 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="flex-1 bg-[#002b5c] hover:brightness-110 text-white py-3 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all"
                    >
                      Salvar
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}



          {
            activeTab === 'finance' && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
                  <div>
                    <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Saque Plataforma</h3>
                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Gestão financeira e solicitações de saque da plataforma</p>
                  </div>
                  <button
                    onClick={() => setShowPlatformWithdrawModal(true)}
                    disabled={platformStats.available <= 0}
                    className="flex items-center gap-3 bg-[#002b5c] text-white px-6 py-3 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-[#003d82] transition-all shadow-lg shadow-blue-900/20 disabled:opacity-50 disabled:cursor-not-allowed group"
                  >
                    <Wallet size={18} className="group-hover:scale-110 transition-transform" />
                    Solicitar Saque
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4 group hover:border-[#002b5c]/20 transition-all">
                    <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-[#002b5c] group-hover:scale-110 transition-transform shrink-0">
                      <TrendingUp size={20} />
                    </div>
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Total Comissões</p>
                      <p className="text-xl font-black text-slate-900 italic">R$ {formatCurrency(platformStats.total)}</p>
                    </div>
                  </div>

                  <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4 group hover:border-[#002b5c]/20 transition-all">
                    <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600 group-hover:scale-110 transition-transform shrink-0">
                      <CheckCircle size={20} />
                    </div>
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Total Recebido</p>
                      <p className="text-xl font-black text-slate-900 italic">R$ {formatCurrency(platformStats.withdrawn)}</p>
                    </div>
                  </div>

                  <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4 group hover:border-[#002b5c]/20 transition-all">
                    <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center text-amber-600 group-hover:scale-110 transition-transform shrink-0">
                      <Clock size={20} />
                    </div>
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Em Quarentena <span className="hidden lg:inline">(7 dias)</span></p>
                      <p className="text-xl font-black text-slate-900 italic">R$ {formatCurrency(platformStats.pending)}</p>
                    </div>
                  </div>

                  <div className="bg-[#002b5c] p-4 rounded-xl shadow-xl shadow-blue-900/10 flex items-center gap-4 relative overflow-hidden group">
                    <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center text-white relative z-10 group-hover:scale-110 transition-transform shrink-0">
                      <DollarSign size={20} />
                    </div>
                    <div className="relative z-10">
                      <p className="text-[10px] font-black uppercase tracking-widest text-blue-200">Disponível p/ Saque</p>
                      <p className="text-xl font-black text-white italic">R$ {formatCurrency(platformStats.available)}</p>
                    </div>
                    <div className="absolute -right-4 -bottom-4 w-24 h-24 bg-white/5 rounded-full blur-2xl group-hover:bg-white/10 transition-all"></div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                    <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                      <h4 className="text-sm font-black text-[#002b5c] uppercase tracking-widest flex items-center gap-2">
                        <ClipboardList size={18} /> Detalhamento por Pedido
                      </h4>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase font-black tracking-widest border-b border-slate-100">
                          <tr>
                            <th className="px-4 py-2.5">Pedido</th>
                            <th className="px-4 py-2.5">Data</th>
                            <th className="px-4 py-2.5">Cliente</th>
                            <th className="px-4 py-2.5 text-right">Comissão</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(orders || []).filter(o => (o.platform_commission || 0) > 0).sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()).slice(0, 10).map(order => (
                            <tr key={order.id} className="hover:bg-slate-50/50 transition-colors group">
                              <td className="px-4 py-2.5 font-black text-[#002b5c] italic text-xs">#{order.id.slice(-6).toUpperCase()}</td>
                              <td className="px-4 py-2.5 text-[10px] font-bold text-slate-500">
                                {order.createdAt ? (
                                  <>{new Date(order.createdAt).toLocaleDateString('pt-BR')} <span className="text-[9px] text-slate-400 font-normal">às {new Date(order.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span></>
                                ) : '---'}
                              </td>
                              <td className="px-4 py-2.5">
                                <p className="text-[10px] font-black text-slate-700 leading-none">{order.customerName?.split(' ')[0]}</p>
                              </td>
                              <td className="px-4 py-2.5 text-right font-black text-[#002b5c] italic text-xs">R$ {formatCurrency(order.platform_commission || 0)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="p-4 bg-slate-50 border-t border-slate-100 text-center">
                      <button className="text-[10px] font-black text-[#002b5c] uppercase tracking-widest hover:underline">Ver todos os pedidos</button>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                    <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                      <h4 className="text-sm font-black text-[#002b5c] uppercase tracking-widest flex items-center gap-2">
                        <History size={18} /> Histórico de Saques
                      </h4>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase font-black tracking-widest border-b border-slate-100">
                          <tr>
                            <th className="px-4 py-2.5">Data</th>
                            <th className="px-4 py-2.5">Valor</th>
                            <th className="px-4 py-2.5 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(withdrawalRequests || []).filter(r => r && r.userId === currentUser?.id).sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()).map(req => (
                            <tr key={req.id} className="hover:bg-slate-50/50 transition-colors">
                              <td className="px-4 py-2.5 text-xs font-bold text-slate-500">
                                {req.createdAt ? new Date(req.createdAt).toLocaleDateString('pt-BR') : '---'}
                                {req.pixKey?.startsWith('PAGAMENTO_PEDIDO_') && (
                                  <span className="block text-[9px] text-emerald-500 mt-0.5 flex items-center gap-1"><Wallet size={10} />Uso na Loja</span>
                                )}
                              </td>
                              <td className="px-4 py-2.5 font-black text-slate-900 text-xs">R$ {formatCurrency(req.amount)}</td>
                              <td className="px-4 py-2.5 text-right">
                                <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${
                                  req.pixKey?.startsWith('PAGAMENTO_PEDIDO_') ? 'bg-emerald-50 text-emerald-600' :
                                  req.status === 'APPROVED' ? 'bg-green-50 text-green-600' :
                                  req.status === 'REJECTED' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'
                                  }`}>
                                  {req.pixKey?.startsWith('PAGAMENTO_PEDIDO_') ? 'ABATIDO' : req.status === 'APPROVED' ? 'Pago' : req.status === 'REJECTED' ? 'Rejeitado' : 'Pendente'}
                                </span>
                              </td>
                            </tr>
                          ))}
                          {(withdrawalRequests || []).filter(r => r && r.userId === currentUser?.id).length === 0 && (
                            <tr>
                              <td colSpan={3} className="px-8 py-10 text-center text-slate-400 italic text-xs">Nenhum saque solicitado.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Modal de Saque Plataforma */}
                {showPlatformWithdrawModal && (
                  <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
                    <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden p-6 space-y-6 animate-in zoom-in-95 duration-300">
                      <div className="flex items-center justify-between border-b border-slate-50 pb-4">
                        <h3 className="text-xl font-black text-[#002b5c] italic">Solicitar Saque Plataforma</h3>
                        <button
                          onClick={() => setShowPlatformWithdrawModal(false)}
                          className="text-slate-400 hover:text-red-500 transition-colors"
                        >
                          <X size={24} />
                        </button>
                      </div>
                      <div className="text-center bg-blue-50 py-4 rounded-xl border border-blue-100/50">
                        <p className="text-[10px] font-black text-[#002b5c]/60 uppercase tracking-widest mb-1">Disponível para Saque</p>
                        <h4 className="text-3xl font-black text-[#002b5c] tracking-tighter italic">R$ {formatCurrency(platformStats.available)}</h4>
                      </div>
                      <div className="space-y-6">
                        <div className="space-y-3">
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 ml-1">
                            <DollarSign size={14} /> Valor do Saque (R$)
                          </p>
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
                                setWithdrawalAmountStr(amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 }));
                              }}
                              className="w-full bg-slate-50 px-4 py-3 rounded-xl font-black text-xl text-[#002b5c] outline-none border-2 border-slate-100 focus:border-[#002b5c] focus:bg-white transition-all"
                              placeholder="0,00"
                            />
                            {withdrawalAmount > platformStats.available && (
                              <p className="text-[10px] font-black text-red-500 uppercase mt-2 ml-1">O valor excede o saldo disponível</p>
                            )}
                          </div>
                        </div>

                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-3">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center text-[#002b5c] shadow-sm">
                              <Landmark size={20} />
                            </div>
                            <div>
                              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Chave PIX (Admin)</p>
                              <p className="text-sm font-black text-[#002b5c]">{currentUser?.bankAccount?.pixKey || 'Não cadastrada'}</p>
                            </div>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={handlePlatformWithdrawal}
                        disabled={isSubmittingWithdrawal || withdrawalAmount <= 0 || withdrawalAmount > platformStats.available}
                        className="w-full bg-[#002b5c] text-white py-4 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-[#003d82] transition-all shadow-lg shadow-blue-900/20 disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {isSubmittingWithdrawal ? (
                          <>
                            <RefreshCw size={18} className="animate-spin" />
                            Processando...
                          </>
                        ) : (
                          <>
                            <Check size={18} />
                            Confirmar Saque
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          }

          {
            activeTab === 'withdrawals' && (
              <div className="space-y-4">
                <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
                  <div>
                    <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Solicitações de Saque</h3>
                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Gestão de pagamentos aos parceiros</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex bg-emerald-50 p-1.5 rounded-xl gap-1">
                      <button
                        onClick={() => setWithdrawalCycleFilter('ALL')}
                        className={`px-3 py-1.5 rounded-lg font-black text-[9px] uppercase tracking-widest transition-all ${withdrawalCycleFilter === 'ALL' ? 'bg-[#002b5c] text-white shadow-sm' : 'text-emerald-600 hover:bg-emerald-100'}`}
                      >
                        Todos
                      </button>
                      <button
                        onClick={() => setWithdrawalCycleFilter('30')}
                        className={`px-3 py-1.5 rounded-lg font-black text-[9px] uppercase tracking-widest transition-all ${withdrawalCycleFilter === '30' ? 'bg-[#002b5c] text-white shadow-sm' : 'text-emerald-600 hover:bg-emerald-100'}`}
                      >
                        Pgt. Dia 30
                      </button>
                      <button
                        onClick={() => setWithdrawalCycleFilter('15')}
                        className={`px-3 py-1.5 rounded-lg font-black text-[9px] uppercase tracking-widest transition-all ${withdrawalCycleFilter === '15' ? 'bg-[#002b5c] text-white shadow-sm' : 'text-emerald-600 hover:bg-emerald-100'}`}
                      >
                        Pgt. Dia 15
                      </button>
                    </div>
                    <button
                      onClick={() => setShowWithdrawalFilters(!showWithdrawalFilters)}
                      className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${showWithdrawalFilters ? 'bg-[#002b5c] text-white shadow-md' : 'bg-slate-50 text-slate-500 border border-slate-100 hover:bg-slate-100'}`}
                    >
                      <Filter size={14} /> Filtrar
                    </button>
                  </div>
                </div>

                {/* Filtros */}
                {showWithdrawalFilters && (
                  <div className="bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm space-y-3 animate-in slide-in-from-top-2 duration-200">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Buscar Solicitante</label>
                        <div className="relative">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
                          <input
                            type="text"
                            placeholder="Buscar por nome ou e-mail..."
                            value={withdrawalRequesterFilter}
                            onChange={e => setWithdrawalRequesterFilter(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-100 pl-10 pr-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Status da Solicitação</label>
                        <div className="relative">
                          <select
                            value={withdrawalStatusFilter}
                            onChange={e => setWithdrawalStatusFilter(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-100 px-4 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
                          >
                            <option value="ALL">Todos os Status</option>
                            <option value="PENDING">⏳ Pendente</option>
                            <option value="APPROVED">✅ Pago / Aprovado</option>
                            <option value="REJECTED">❌ Rejeitado</option>
                          </select>
                          <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                        </div>
                      </div>
                    </div>

                    {(withdrawalRequesterFilter || withdrawalStatusFilter !== 'ALL') && (
                      <div className="flex justify-start items-center pt-3 border-t border-slate-50">
                        <button
                          onClick={() => {
                            setWithdrawalRequesterFilter('');
                            setWithdrawalStatusFilter('ALL');
                          }}
                          className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-600 rounded-xl font-black text-[10px] uppercase hover:bg-red-600 hover:text-white transition-all shadow-sm"
                        >
                          <X size={14} /> Limpar Filtros
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Card Ciclo 15 */}
                  {(withdrawalCycleFilter === 'ALL' || withdrawalCycleFilter === '30') && (
                    <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4 group hover:border-[#002b5c]/20 transition-all">
                      <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-[#002b5c] group-hover:scale-110 transition-transform">
                        <Calendar size={20} />
                      </div>
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Total Ciclo Dia 30</p>
                        <p className="text-2xl font-black text-slate-900 italic">
                          R$ {formatCurrency(withdrawalRequests.filter(r => {
                            if (r.status !== 'PENDING') return false;
                            const d = new Date(r.createdAt);
                            const day = d.getDate();
                            const start = rules.CYCLE_1_START || 1;
                            const end = rules.CYCLE_1_END || 15;
                            if (start > end) return (day >= start || day <= end);
                            return (day >= start && day <= end);
                          }).reduce((acc, r) => acc + r.amount, 0))}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Card Ciclo 30 */}
                  {(withdrawalCycleFilter === 'ALL' || withdrawalCycleFilter === '15') && (
                    <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4 group hover:border-[#002b5c]/20 transition-all">
                      <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600 group-hover:scale-110 transition-transform">
                        <Calendar size={20} />
                      </div>
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Total Ciclo Dia 15</p>
                        <p className="text-2xl font-black text-slate-900 italic">
                          R$ {formatCurrency(withdrawalRequests.filter(r => {
                            if (r.status !== 'PENDING') return false;
                            const d = new Date(r.createdAt);
                            const day = d.getDate();
                            const start = rules.CYCLE_2_START || 16;
                            const end = rules.CYCLE_2_END || 31;
                            if (start > end) return (day >= start || day <= end);
                            return (day >= start && day <= end);
                          }).reduce((acc, r) => acc + r.amount, 0))}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Card Total Geral Pendente */}
                  {withdrawalCycleFilter === 'ALL' && (
                    <div className="bg-[#002b5c] p-4 rounded-xl shadow-xl shadow-blue-900/10 flex items-center gap-4 group">
                      <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center text-white shrink-0">
                        <DollarSign size={20} />
                      </div>
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-widest text-blue-200">Total Geral Pendente</p>
                        <p className="text-2xl font-black text-white italic">
                          R$ {formatCurrency(withdrawalRequests.filter(r => r.status === 'PENDING').reduce((acc, r) => acc + r.amount, 0))}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase font-black tracking-widest border-b border-slate-100">
                      <tr>
                        <th className="px-4 py-2.5">
                          {/* Checkbox column removed as requested */}
                        </th>
                        <th className="px-4 py-2.5">Solicitante</th>
                        <th className="px-4 py-2.5">Valor</th>
                        <th className="px-4 py-2.5">Dados Bancários / PIX</th>
                        <th className="px-4 py-2.5">Nota Fiscal</th>
                        <th className="px-4 py-2.5">Data</th>
                        <th className="px-4 py-2.5 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(() => {
                        const filtered = withdrawalRequests.filter(req => {
                          // Cycle filter
                          if (withdrawalCycleFilter !== 'ALL') {
                            const date = new Date(req.createdAt);
                            const day = date.getDate();

                            if (withdrawalCycleFilter === '30') {
                              const start = rules.CYCLE_1_START || 1;
                              const end = rules.CYCLE_1_END || 15;
                              const inCycle = start > end ? (day >= start || day <= end) : (day >= start && day <= end);
                              if (!inCycle) return false;
                            }
                            if (withdrawalCycleFilter === '15') {
                              const start = rules.CYCLE_2_START || 16;
                              const end = rules.CYCLE_2_END || 31;
                              const inCycle = start > end ? (day >= start || day <= end) : (day >= start && day <= end);
                              if (!inCycle) return false;
                            }
                          }

                          // Requester filter
                          if (withdrawalRequesterFilter) {
                            const user = users.find(u => u.id === req.userId);
                            const term = withdrawalRequesterFilter.toLowerCase();
                            const matches = (user?.name || '').toLowerCase().includes(term) || (user?.email || '').toLowerCase().includes(term);
                            if (!matches) return false;
                          }

                          // Status filter
                          if (withdrawalStatusFilter !== 'ALL') {
                            if (req.status !== withdrawalStatusFilter) return false;
                          }

                          return true;
                        });

                        if (filtered.length === 0) {
                          return (
                            <tr>
                              <td colSpan={7} className="px-8 py-10 text-center text-slate-400 italic">
                                Nenhuma solicitação de saque encontrada para os filtros aplicados.
                              </td>
                            </tr>
                          );
                        }

                        return filtered.map(req => {
                        const user = users.find(u => u.id === req.userId);
                        return (
                          <tr key={req.id} className="hover:bg-slate-50 transition-colors">
                            <td className="px-4 py-2.5">
                              {/* Checkbox column removed as requested */}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center font-black text-slate-500 text-xs">
                                  {user?.name.charAt(0) || '?'}
                                </div>
                                <div>
                                  <p className="font-black text-slate-900 leading-none mb-1">{user?.name || '---'}</p>
                                  <p className="text-[9px] font-bold text-slate-400 uppercase">{user?.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              <p className="font-black text-emerald-600 text-lg">R$ {formatCurrency(req.amount)}</p>
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="text-xs text-slate-600 space-y-1">
                                <p className="font-bold flex items-center gap-1"><Landmark size={12} className="text-slate-400" /> {req.bankName}</p>
                                <p>PIX: <span className="font-mono bg-slate-100 px-1 rounded">{req.pixKey}</span></p>
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              {req.invoiceUrl && req.invoiceUrl !== '' ? (
                                <a
                                  href={req.invoiceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-2 px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg text-[10px] font-black uppercase tracking-widest hover:bg-blue-100 transition-all border border-blue-100"
                                >
                                  <FileText size={12} /> Ver Nota
                                </a>
                              ) : (
                                <span className="text-[10px] text-slate-300 font-bold uppercase">Nenhuma</span>
                              )}
                            </td>
                            <td className="px-4 py-2.5">
                              <p className="text-[10px] font-bold text-slate-500 uppercase">{new Date(req.createdAt).toLocaleDateString()}</p>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              {req.status === 'PENDING' ? (
                                <div className="flex justify-end gap-2">
                                  <button
                                    onClick={() => onApproveWithdrawal(req.id)}
                                    className="p-2 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100 hover:scale-105 transition-all"
                                    title="Marcar como Pago"
                                  >
                                    <CheckCircle size={18} />
                                  </button>
                                  <button
                                    onClick={() => onRejectWithdrawal(req.id)}
                                    className="p-2 bg-red-50 text-red-500 rounded-lg hover:bg-red-100 hover:scale-105 transition-all"
                                    title="Rejeitar Saque"
                                  >
                                    <XCircle size={18} />
                                  </button>
                                </div>
                              ) : (
                                <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${req.status === 'APPROVED' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                                  }`}>
                                  {req.status === 'APPROVED' ? 'Pago' : 'Rejeitado'}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          }


          {
            activeTab === 'config' && (
              <div className="space-y-4">
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                  <div 
                    onClick={() => toggleConfigSection('rules')}
                    className="flex items-center justify-between cursor-pointer select-none group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-slate-100 text-[#002b5c] rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Calculator size={18} />
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-[#002b5c] italic tracking-tight">Regras Globais</h3>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Comissões, limites e prazos do sistema.</p>
                      </div>
                    </div>
                    <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 group-hover:text-[#002b5c] group-hover:bg-slate-100 transition-all">
                      {openConfigSections.rules ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </div>
                  </div>

                  {openConfigSections.rules && (
                  <div className="space-y-4 pt-2 border-t border-slate-100">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Comissão Afiliado (%)</label>
                      <input
                        type="text"
                        value={affiliateRateStr}
                        onChange={e => {
                          const val = e.target.value.replace(/[^0-9,.]/g, '');
                          setAffiliateRateStr(val);
                          const parsed = parseFloat(val.replace(',', '.')) / 100;
                          if (!isNaN(parsed)) {
                            setTempRules({ ...tempRules, AFFILIATE_FIXED_PERCENTAGE: parsed });
                          }
                        }}
                        className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm"
                      />
                      <p className="text-[9px] text-slate-400 font-bold ml-1">Percentual fixo ao afiliado</p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Comissão Base Gestor (%)</label>
                      <input
                        type="text"
                        value={managerRateStr}
                        onChange={e => {
                          const val = e.target.value.replace(/[^0-9,.]/g, '');
                          setManagerRateStr(val);
                          const parsed = parseFloat(val.replace(',', '.')) / 100;
                          if (!isNaN(parsed)) {
                            setTempRules({ ...tempRules, MANAGER_BASE_PERCENTAGE: parsed });
                          }
                        }}
                        className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm"
                      />
                      <p className="text-[9px] text-slate-400 font-bold ml-1">Valor base de bônus</p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Comissão de Supervisor (%)</label>
                      <input
                        type="text"
                        value={supervisorRateStr}
                        onChange={e => {
                          const val = e.target.value.replace(/[^0-9,.]/g, '');
                          setSupervisorRateStr(val);
                          const parsed = parseFloat(val.replace(',', '.')) / 100;
                          if (!isNaN(parsed)) {
                            setTempRules({ ...tempRules, SUPERVISOR_PERCENTAGE: parsed });
                          }
                        }}
                        className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm"
                      />
                      <p className="text-[9px] text-slate-400 font-bold ml-1">Percentual do Supervisor</p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Comissão de Embaixador (%)</label>
                      <input
                        type="text"
                        value={ambassadorRateStr}
                        onChange={e => {
                          const val = e.target.value.replace(/[^0-9,.]/g, '');
                          setAmbassadorRateStr(val);
                          const parsed = parseFloat(val.replace(',', '.')) / 100;
                          if (!isNaN(parsed)) {
                            setTempRules({ ...tempRules, AMBASSADOR_PERCENTAGE: parsed });
                          }
                        }}
                        className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm"
                      />
                      <p className="text-[9px] text-slate-400 font-bold ml-1">Percentual do Embaixador</p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Comissão de Diretor Executivo (%)</label>
                      <input
                        type="text"
                        value={executiveDirectorRateStr}
                        onChange={e => {
                          const val = e.target.value.replace(/[^0-9,.]/g, '');
                          setExecutiveDirectorRateStr(val);
                          const parsed = parseFloat(val.replace(',', '.')) / 100;
                          if (!isNaN(parsed)) {
                            setTempRules({ ...tempRules, EXECUTIVE_DIRECTOR_PERCENTAGE: parsed });
                          }
                        }}
                        className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm"
                      />
                      <p className="text-[9px] text-slate-400 font-bold ml-1">Percentual do Diretor Executivo</p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Comissão Plataforma (%)</label>
                      <input
                        type="text"
                        value={platformRateStr}
                        onChange={e => {
                          const val = e.target.value.replace(/[^0-9,.]/g, '');
                          setPlatformRateStr(val);
                          const parsed = parseFloat(val.replace(',', '.')) / 100;
                          if (!isNaN(parsed)) {
                            setTempRules({ ...tempRules, PLATFORM_COMMISSION_PERCENTAGE: parsed });
                          }
                        }}
                        className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm"
                      />
                      <p className="text-[9px] text-slate-400 font-bold ml-1">Comissão sobre venda líquida</p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Saque Mínimo (R$)</label>
                      <input
                        type="text"
                        value={minWithdrawalStr}
                        onChange={e => {
                          const val = e.target.value.replace(/[^0-9,.]/g, '');
                          setMinWithdrawalStr(val);
                          const parsed = parseFloat(val.replace(',', '.'));
                          if (!isNaN(parsed)) {
                            setTempRules({ ...tempRules, MIN_WITHDRAWAL_AMOUNT: parsed });
                          }
                        }}
                        className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm"
                      />
                      <p className="text-[9px] text-slate-400 font-bold ml-1">Valor mínimo para saque</p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Limite s/ Nota (CPF) (R$)</label>
                      <input
                        type="text"
                        value={withdrawalLimitStr}
                        onChange={e => {
                          const val = e.target.value.replace(/[^0-9,.]/g, '');
                          setWithdrawalLimitStr(val);
                          const parsed = parseFloat(val.replace(',', '.'));
                          if (!isNaN(parsed)) {
                            setTempRules({ ...tempRules, WITHDRAWAL_LIMIT: parsed });
                          }
                        }}
                        className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm"
                      />
                      <p className="text-[9px] text-slate-400 font-bold ml-1">Limite mensal para CPF s/ NF</p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Dias para Liberação</label>
                      <input
                        type="number"
                        value={releaseDaysStr}
                        onChange={e => {
                          setReleaseDaysStr(e.target.value);
                          const parsed = parseInt(e.target.value);
                          if (!isNaN(parsed)) {
                            setTempRules({ ...tempRules, RELEASE_DAYS: parsed });
                          }
                        }}
                        className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm"
                      />
                      <p className="text-[9px] text-slate-400 font-bold ml-1">Carência para saque (Dias)</p>
                    </div>
                  </div>

                  {/* Novos campos de Ciclo de Pagamento */}
                  <div className="border-t border-slate-100 pt-4 space-y-3">
                    <div>
                      <h4 className="text-xs font-black uppercase text-[#002b5c] italic tracking-widest flex items-center gap-2 mb-0.5">
                        <Calendar size={14} /> Ciclos e Datas de Pagamento
                      </h4>
                      <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Janelas de apuração e repasse</p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-100 space-y-3">
                        <p className="text-[9px] font-black uppercase text-blue-600 tracking-widest flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-blue-500"></span> Ciclo 01 (Dia 01 ao 15 / Pgt Dia 30)</p>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-[9px] font-black uppercase text-slate-500 block ml-1">Inicia Dia</label>
                            <input
                              type="number"
                              value={tempRules.CYCLE_1_START}
                              onChange={e => setTempRules({ ...tempRules, CYCLE_1_START: parseInt(e.target.value) })}
                              className="w-full bg-white px-3 py-2 rounded-lg font-bold text-slate-700 border border-blue-100 focus:border-blue-500 outline-none transition-all text-sm"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] font-black uppercase text-slate-500 block ml-1">Termina Dia</label>
                            <input
                              type="number"
                              value={tempRules.CYCLE_1_END}
                              onChange={e => setTempRules({ ...tempRules, CYCLE_1_END: parseInt(e.target.value) })}
                              className="w-full bg-white px-4 py-3 rounded-xl font-black text-slate-700 border border-blue-100 focus:border-blue-500 outline-none transition-all text-sm shadow-sm"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-500 block ml-1">Dia do Pagamento</label>
                          <input
                            type="number"
                            value={tempRules.PAYMENT_DAY_1}
                            onChange={e => setTempRules({ ...tempRules, PAYMENT_DAY_1: parseInt(e.target.value) })}
                            className="w-full bg-white px-3 py-2 rounded-lg font-bold text-slate-700 border border-blue-100 focus:border-blue-500 outline-none transition-all text-sm"
                          />
                        </div>
                      </div>

                      <div className="bg-emerald-50/50 p-4 rounded-xl border border-emerald-100 space-y-3">
                        <p className="text-[9px] font-black uppercase text-emerald-600 tracking-widest flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> Ciclo 02 (Dia 16 ao Fim / Pgt Dia 15)</p>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-[9px] font-black uppercase text-slate-500 block ml-1">Inicia Dia</label>
                            <input
                              type="number"
                              value={tempRules.CYCLE_2_START}
                              onChange={e => setTempRules({ ...tempRules, CYCLE_2_START: parseInt(e.target.value) })}
                              className="w-full bg-white px-3 py-2 rounded-lg font-bold text-slate-700 border border-emerald-100 focus:border-emerald-500 outline-none transition-all text-sm"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] font-black uppercase text-slate-500 block ml-1">Termina Dia</label>
                            <input
                              type="number"
                              value={tempRules.CYCLE_2_END}
                              onChange={e => setTempRules({ ...tempRules, CYCLE_2_END: parseInt(e.target.value) })}
                              className="w-full bg-white px-4 py-3 rounded-xl font-black text-slate-700 border border-emerald-100 focus:border-emerald-500 outline-none transition-all text-sm shadow-sm"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-500 block ml-1">Dia do Pagamento (0=Último)</label>
                          <input
                            type="number"
                            value={tempRules.PAYMENT_DAY_2}
                            onChange={e => setTempRules({ ...tempRules, PAYMENT_DAY_2: parseInt(e.target.value) })}
                            className="w-full bg-white px-3 py-2 rounded-lg font-bold text-slate-700 border border-emerald-100 focus:border-emerald-500 outline-none transition-all text-sm"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 flex justify-end border-t border-slate-100">
                    <button
                      onClick={() => onUpdateRules(tempRules)}
                      className="bg-[#2d3748] text-white px-6 py-2.5 rounded-lg font-black uppercase shadow hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-2 text-xs"
                    >
                      <Save size={14} /> Salvar Regras
                    </button>
                  </div>
                  </div>
                  )}
                </div>

                {/* ── PAINEL A: METAS DE DESEMPENHO ─────────────────────────── */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                  <div 
                    onClick={() => toggleConfigSection('goals')}
                    className="flex items-center justify-between cursor-pointer select-none group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform"><Target size={18} /></div>
                      <div>
                        <h3 className="text-sm font-black text-[#002b5c] italic tracking-tight">Metas de Desempenho</h3>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Valor mínimo mensal de vendas por cargo (sem frete)</p>
                      </div>
                    </div>
                    <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 group-hover:text-[#002b5c] group-hover:bg-slate-100 transition-all">
                      {openConfigSections.goals ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </div>
                  </div>

                  {openConfigSections.goals && (
                  <div className="space-y-4 pt-2 border-t border-slate-100">

                  {/* Afiliado */}
                  <div className="border-t border-slate-100 pt-3">
                    <p className="text-[9px] font-black uppercase text-slate-500 tracking-widest mb-2 flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-400 inline-block"></span> Afiliado</p>
                    <div className="grid grid-cols-1 gap-3 max-w-xs">
                      <div className="space-y-1">
                        <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Meta Pessoal (R$)</label>
                        <input type="number" min={0} step={0.01}
                          value={tempRules.GOAL_AFFILIATE ?? 0}
                          onChange={e => setTempRules({ ...tempRules, GOAL_AFFILIATE: parseFloat(e.target.value) || 0 })}
                          className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Gestores e acima */}
                  {[
                    { label: 'Gestor', personal: 'GOAL_MANAGER_PERSONAL', team: 'GOAL_MANAGER_TEAM', color: 'emerald' },
                    { label: 'Supervisor(a)', personal: 'GOAL_SUPERVISOR_PERSONAL', team: 'GOAL_SUPERVISOR_TEAM', color: 'teal' },
                    { label: 'Embaixador(a)', personal: 'GOAL_AMBASSADOR_PERSONAL', team: 'GOAL_AMBASSADOR_TEAM', color: 'cyan' },
                    { label: 'Diretor(a) Executivo(a)', personal: 'GOAL_EXECUTIVE_PERSONAL', team: 'GOAL_EXECUTIVE_TEAM', color: 'indigo' },
                  ].map(({ label, personal, team, color }) => (
                    <div key={personal} className="border-t border-slate-100 pt-3">
                      <p className="text-[9px] font-black uppercase text-slate-500 tracking-widest mb-2 flex items-center gap-1"><span className={`w-2 h-2 rounded-full bg-${color}-400 inline-block`}></span> {label}</p>
                      <div className="grid grid-cols-2 gap-3 max-w-lg">
                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Meta Pessoal (R$)</label>
                          <input type="number" min={0} step={0.01}
                            value={(tempRules as any)[personal] ?? 0}
                            onChange={e => setTempRules({ ...tempRules, [personal]: parseFloat(e.target.value) || 0 } as any)}
                            className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Meta de Equipe (R$)</label>
                          <input type="number" min={0} step={0.01}
                            value={(tempRules as any)[team] ?? 0}
                            onChange={e => setTempRules({ ...tempRules, [team]: parseFloat(e.target.value) || 0 } as any)}
                            className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm"
                          />
                        </div>
                      </div>
                    </div>
                  ))}

                  <div className="pt-3 flex justify-end border-t border-slate-100">
                    <button onClick={() => onUpdateRules(tempRules)}
                      className="bg-amber-600 text-white px-6 py-2.5 rounded-lg font-black uppercase shadow hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-2 text-xs">
                      <Save size={14} /> Salvar Metas
                    </button>
                  </div>
                  </div>
                  )}
                </div>

                {/* ── PAINEL B: CONFIG WHATSAPP ──────────────────────────────── */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                  <div 
                    onClick={() => toggleConfigSection('whatsappConfig')}
                    className="flex items-center justify-between cursor-pointer select-none group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-green-50 text-green-600 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform"><MessageCircle size={18} /></div>
                      <div>
                        <h3 className="text-sm font-black text-[#002b5c] italic tracking-tight">WhatsApp — API Meta</h3>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Credenciais da conta Meta for Developers</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button onClick={(e) => { e.stopPropagation(); setWaConfig(c => ({ ...c, enabled: !c.enabled })); }}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest transition-all ${
                          waConfig.enabled ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-400'}`}>
                        {waConfig.enabled ? <><ToggleRight size={14}/> Ativo</> : <><ToggleLeft size={14}/> Inativo</>}
                      </button>
                      <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 group-hover:text-[#002b5c] group-hover:bg-slate-100 transition-all">
                        {openConfigSections.whatsappConfig ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </div>
                    </div>
                  </div>

                  {openConfigSections.whatsappConfig && (
                  <div className="space-y-4 pt-2 border-t border-slate-100">

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Phone Number ID</label>
                      <input type="text" value={waConfig.phone_number_id}
                        onChange={e => setWaConfig(c => ({ ...c, phone_number_id: e.target.value }))}
                        placeholder="ex: 123456789012345"
                        className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-green-500 transition-all text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[9px] font-black uppercase text-slate-400 ml-1">Access Token</label>
                        <button onClick={() => setShowWaToken(v => !v)} className="text-green-600 text-[9px] font-black uppercase flex items-center gap-1">
                          {showWaToken ? <><EyeOff size={10}/> Ocultar</> : <><Eye size={10}/> Mostrar</>}
                        </button>
                      </div>
                      <div className="relative">
                        <input type={showWaToken ? 'text' : 'password'} value={waConfig.access_token}
                          onChange={e => setWaConfig(c => ({ ...c, access_token: e.target.value }))}
                          placeholder="Bearer token da Meta"
                          className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-green-500 transition-all text-sm"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Número Remetente (com DDI, sem +)</label>
                      <input type="text" value={waConfig.sender_number}
                        onChange={e => setWaConfig(c => ({ ...c, sender_number: e.target.value.replace(/\D/g, '') }))}
                        placeholder="ex: 5511999999999"
                        className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-green-500 transition-all text-sm"
                      />
                      <p className="text-[9px] text-slate-400 font-bold ml-1">Número cadastrado na conta Meta (sem + ou -)</p>
                    </div>
                  </div>

                  <div className="pt-3 flex justify-end border-t border-slate-100">
                    <button onClick={handleSaveWaConfig} disabled={waConfigLoading}
                      className="bg-green-700 text-white px-6 py-2.5 rounded-lg font-black uppercase shadow hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-2 text-xs disabled:opacity-60">
                      <Save size={14} /> {waConfigLoading ? 'Salvando...' : 'Salvar Config'}
                    </button>
                  </div>
                  </div>
                  )}
                </div>

                {/* ── PAINEL C: REGRAS DE NOTIFICAÇÃO ──────────────────────── */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                  <div 
                    onClick={() => toggleConfigSection('whatsappRules')}
                    className="flex items-center justify-between cursor-pointer select-none group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform"><Bell size={18} /></div>
                      <div>
                        <h3 className="text-sm font-black text-[#002b5c] italic tracking-tight">Regras de Notificação</h3>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Crie e gerencie gatilhos de mensagem WhatsApp</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button onClick={(e) => { e.stopPropagation(); handleOpenRuleModal(); }}
                        className="flex items-center gap-2 px-4 py-2 bg-[#002b5c] text-white rounded-xl text-[10px] font-black uppercase hover:brightness-110 transition-all">
                        <Plus size={13} /> Nova Regra
                      </button>
                      <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 group-hover:text-[#002b5c] group-hover:bg-slate-100 transition-all">
                        {openConfigSections.whatsappRules ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </div>
                    </div>
                  </div>

                  {openConfigSections.whatsappRules && (
                  <div className="space-y-4 pt-2 border-t border-slate-100">

                  {notifRules.length === 0 ? (
                    <div className="text-center py-8 text-slate-400">
                      <Bell size={32} className="mx-auto mb-2 opacity-30" />
                      <p className="text-xs font-bold">Nenhuma regra criada. Clique em "+ Nova Regra" para começar.</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {notifRules.map(rule => (
                        <div key={rule.id} className={`flex items-center justify-between p-3 rounded-xl border transition-all ${
                          rule.enabled ? 'bg-green-50/40 border-green-100' : 'bg-slate-50 border-slate-100 opacity-60'}`}>
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <button onClick={() => handleToggleRule(rule.id, !rule.enabled)} className="flex-shrink-0">
                              {rule.enabled
                                ? <ToggleRight size={22} className="text-green-600" />
                                : <ToggleLeft size={22} className="text-slate-300" />}
                            </button>
                            <div className="min-w-0">
                              <p className="text-xs font-black text-slate-800 truncate">{rule.name}</p>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-[9px] font-bold text-slate-400 uppercase">{TRIGGER_LABELS[rule.trigger_type] ?? rule.trigger_type}</span>
                                <span className="text-[9px] text-slate-300">•</span>
                                <span className="text-[9px] font-bold text-slate-400">{rule.target_roles.map(r => ROLE_OPTIONS.find(o => o.value === r)?.label ?? r).join(', ')}</span>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 flex-shrink-0 ml-2">
                            <button onClick={() => handleRunRule(rule.id)} disabled={ruleRunning === rule.id}
                              title="Disparar agora (teste)"
                              className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-all disabled:opacity-50">
                              {ruleRunning === rule.id ? <RefreshCw size={13} className="animate-spin" /> : <PlayCircle size={13} />}
                            </button>
                            <button onClick={() => handleOpenRuleModal(rule)} title="Editar"
                              className="p-1.5 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 transition-all">
                              <Pencil size={13} />
                            </button>
                            <button onClick={() => handleDeleteRule(rule.id)} title="Excluir"
                              className="p-1.5 bg-red-50 text-red-500 rounded-lg hover:bg-red-100 transition-all">
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  </div>
                  )}
                </div>

                {/* ── PAINEL D: HISTÓRICO DE ENVIOS ─────────────────────────── */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                  <div 
                    onClick={() => toggleConfigSection('whatsappHistory')}
                    className="flex items-center justify-between flex-wrap gap-2 cursor-pointer select-none group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-slate-100 text-slate-500 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform"><History size={18} /></div>
                      <div>
                        <h3 className="text-sm font-black text-[#002b5c] italic tracking-tight">Histórico de Envios</h3>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Log de mensagens WhatsApp enviadas</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                        <select value={logMonth} onChange={e => setLogMonth(Number(e.target.value))}
                          className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-700 outline-none">
                          {Array.from({ length: 12 }, (_, i) => (
                            <option key={i + 1} value={i + 1}>
                              {new Date(2000, i, 1).toLocaleString('pt-BR', { month: 'long' })}
                            </option>
                          ))}
                        </select>
                        <input type="number" value={logYear} onChange={e => setLogYear(Number(e.target.value))}
                          className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-700 outline-none w-20" />
                        <button onClick={loadWaLogs} className="p-1.5 bg-slate-100 rounded-lg hover:bg-slate-200 transition-all">
                          <RefreshCw size={13} className={notifLogsLoading ? 'animate-spin' : ''} />
                        </button>
                      </div>
                      <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 group-hover:text-[#002b5c] group-hover:bg-slate-100 transition-all">
                        {openConfigSections.whatsappHistory ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </div>
                    </div>
                  </div>

                  {openConfigSections.whatsappHistory && (
                  <div className="space-y-4 pt-2 border-t border-slate-100">

                  {notifLogs.length === 0 ? (
                    <p className="text-center text-xs font-bold text-slate-300 py-6">Nenhum envio registrado neste período.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-100">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-slate-50 text-left">
                            <th className="px-3 py-2 font-black text-slate-400 uppercase text-[9px] tracking-widest">Data</th>
                            <th className="px-3 py-2 font-black text-slate-400 uppercase text-[9px] tracking-widest">Regra</th>
                            <th className="px-3 py-2 font-black text-slate-400 uppercase text-[9px] tracking-widest">Destinatário</th>
                            <th className="px-3 py-2 font-black text-slate-400 uppercase text-[9px] tracking-widest">Telefone</th>
                            <th className="px-3 py-2 font-black text-slate-400 uppercase text-[9px] tracking-widest">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {notifLogs.map(log => (
                            <tr key={log.id} className="border-t border-slate-50 hover:bg-slate-50/50 transition-colors">
                              <td className="px-3 py-2 text-slate-500">{new Date(log.sent_at).toLocaleString('pt-BR')}</td>
                              <td className="px-3 py-2 font-bold text-slate-700 truncate max-w-[140px]">{log.rule_name}</td>
                              <td className="px-3 py-2 text-slate-600">{log.user_name}</td>
                              <td className="px-3 py-2 font-mono text-slate-500">{log.phone}</td>
                              <td className="px-3 py-2">
                                {log.success
                                  ? <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-[9px] font-black uppercase">✓ Enviado</span>
                                  : <span className="px-2 py-0.5 bg-red-100 text-red-600 rounded-full text-[9px] font-black uppercase" title={log.error_message ?? ''}>✗ Falhou</span>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  </div>
                  )}
                </div>

                {/* ── MODAL DE CRIAÇÃO/EDIÇÃO DE REGRA ─────────────────────── */}
                {showRuleModal && (
                  <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
                      <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                        <h3 className="font-black text-[#002b5c] text-sm italic">{editingRule ? 'Editar Regra' : 'Nova Regra de Notificação'}</h3>
                        <button onClick={() => setShowRuleModal(false)} className="p-1.5 hover:bg-slate-100 rounded-lg transition-all"><X size={16} /></button>
                      </div>
                      <div className="p-5 space-y-4">
                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Nome da Regra *</label>
                          <input type="text" value={ruleForm.name ?? ''}
                            onChange={e => setRuleForm(f => ({ ...f, name: e.target.value }))}
                            placeholder="ex: Meta mensal não atingida"
                            className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Descrição</label>
                          <input type="text" value={ruleForm.description ?? ''}
                            onChange={e => setRuleForm(f => ({ ...f, description: e.target.value }))}
                            placeholder="Descreva quando esta regra é disparada"
                            className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Tipo de Gatilho</label>
                          <select value={ruleForm.trigger_type ?? 'goal_miss'}
                            onChange={e => setRuleForm(f => ({ ...f, trigger_type: e.target.value as NotificationRule['trigger_type'] }))}
                            className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm">
                            {Object.entries(TRIGGER_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                          </select>
                        </div>

                        {/* Config do gatilho */}
                        {(ruleForm.trigger_type === 'monthly' || ruleForm.trigger_type === 'goal_miss') && (
                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Dia do Mês (disparo)</label>
                              <input type="number" min={1} max={28} value={ruleForm.trigger_config?.day ?? 1}
                                onChange={e => setRuleForm(f => ({ ...f, trigger_config: { ...(f.trigger_config ?? {}), day: parseInt(e.target.value) || 1 } }))}
                                className="w-full bg-slate-50 px-3 py-2 rounded-lg font-bold text-slate-700 border border-slate-200 outline-none text-sm" />
                            </div>
                            {ruleForm.trigger_type === 'goal_miss' && (
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Meses anteriores</label>
                                <input type="number" min={1} max={12} value={ruleForm.trigger_config?.month_offset ?? 1}
                                  onChange={e => setRuleForm(f => ({ ...f, trigger_config: { ...(f.trigger_config ?? {}), month_offset: parseInt(e.target.value) || 1 } }))}
                                  className="w-full bg-slate-50 px-3 py-2 rounded-lg font-bold text-slate-700 border border-slate-200 outline-none text-sm" />
                              </div>
                            )}
                          </div>
                        )}
                        {ruleForm.trigger_type === 'no_sales' && (
                          <div className="space-y-1">
                            <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Dias sem venda</label>
                            <input type="number" min={1} value={ruleForm.trigger_config?.days ?? 30}
                              onChange={e => setRuleForm(f => ({ ...f, trigger_config: { ...(f.trigger_config ?? {}), days: parseInt(e.target.value) || 30 } }))}
                              className="w-full bg-slate-50 px-3 py-2 rounded-lg font-bold text-slate-700 border border-slate-200 outline-none text-sm" />
                          </div>
                        )}
                        {ruleForm.trigger_type === 'goal_miss' && (
                          <div className="flex gap-4">
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer">
                              <input type="checkbox" checked={!!ruleForm.trigger_config?.check_personal}
                                onChange={e => setRuleForm(f => ({ ...f, trigger_config: { ...(f.trigger_config ?? {}), check_personal: e.target.checked } }))}
                                className="accent-blue-600" /> Verificar meta pessoal
                            </label>
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer">
                              <input type="checkbox" checked={!!ruleForm.trigger_config?.check_team}
                                onChange={e => setRuleForm(f => ({ ...f, trigger_config: { ...(f.trigger_config ?? {}), check_team: e.target.checked } }))}
                                className="accent-blue-600" /> Verificar meta de equipe
                            </label>
                          </div>
                        )}

                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Destinatários (cargos)</label>
                          <div className="flex flex-wrap gap-2">
                            {ROLE_OPTIONS.map(opt => (
                              <label key={opt.value} className="flex items-center gap-1.5 text-[10px] font-bold text-slate-600 cursor-pointer bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg hover:border-[#002b5c] transition-all">
                                <input type="checkbox"
                                  checked={(ruleForm.target_roles ?? []).includes(opt.value)}
                                  onChange={e => setRuleForm(f => ({
                                    ...f,
                                    target_roles: e.target.checked
                                      ? [...(f.target_roles ?? []), opt.value]
                                      : (f.target_roles ?? []).filter(r => r !== opt.value)
                                  }))}
                                  className="accent-blue-600" />
                                {opt.label}
                              </label>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Nome do Template Meta (Opcional)</label>
                          <input type="text" value={ruleForm.trigger_config?.template_name ?? ''}
                            onChange={e => setRuleForm(f => ({ ...f, trigger_config: { ...(f.trigger_config ?? {}), template_name: e.target.value } }))}
                            placeholder="ex: meta_nao_atingida (para envios após 24h)"
                            className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm"
                          />
                          <p className="text-[9px] text-slate-400 font-bold ml-1">
                            Preencha se seu modelo foi aprovado no Meta Manager para envios fora da janela de 24h.
                          </p>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Mensagem *</label>
                          <textarea rows={5} value={ruleForm.message_template ?? ''}
                            onChange={e => setRuleForm(f => ({ ...f, message_template: e.target.value }))}
                            placeholder="Olá, {nome}! Suas vendas foram R$ {valor_vendas}..."
                            className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-medium text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm resize-none"
                          />
                          <p className="text-[9px] text-slate-400 font-bold ml-1">
                            Variáveis: <span className="font-mono">{'{nome}'} {'{cargo}'} {'{valor_vendas}'} {'{meta_pessoal}'} {'{meta_equipe}'} {'{dias_sem_venda}'}</span>
                          </p>
                        </div>
                      </div>

                      <div className="p-4 border-t border-slate-100 flex justify-end gap-3">
                        <button onClick={() => setShowRuleModal(false)}
                          className="px-5 py-2.5 text-slate-400 font-black uppercase text-[10px] hover:text-red-500 transition-colors">
                          Cancelar
                        </button>
                        <button onClick={handleSaveRule}
                          className="px-6 py-2.5 bg-[#002b5c] text-white rounded-xl font-black uppercase text-[10px] shadow hover:brightness-110 transition-all active:scale-95">
                          <Save size={12} className="inline mr-1" /> {editingRule ? 'Salvar Alterações' : 'Criar Regra'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* SEÇÃO SUPER FRETE */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                  <div 
                    onClick={() => toggleConfigSection('superfrete')}
                    className="flex items-center justify-between cursor-pointer select-none group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-indigo-50 text-[#5c56e9] rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Globe size={18} />
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-[#002b5c] italic tracking-tight">Logística (Super Frete)</h3>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Integração oficial de Fretes.</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest ${logisticsConfig.enabled ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-400'}`}>
                        {logisticsConfig.enabled ? 'Ativo' : 'Desconectado'}
                      </span>
                      <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 group-hover:text-[#002b5c] group-hover:bg-slate-100 transition-all">
                        {openConfigSections.superfrete ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </div>
                    </div>
                  </div>

                  {openConfigSections.superfrete && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">API TOKEN</label>
                          <button onClick={() => setShowToken(!showToken)} className="text-indigo-600 hover:underline text-[9px] font-black uppercase tracking-widest flex items-center gap-1">
                            {showToken ? <><EyeOff size={10} /> Ocultar</> : <><Eye size={10} /> Mostrar</>}
                          </button>
                        </div>
                        <div className="relative">
                          <Fingerprint className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
                          <input
                            type={showToken ? "text" : "password"}
                            value={tempLogistics.superFreteToken}
                            onChange={e => setTempLogistics({ ...tempLogistics, superFreteToken: e.target.value })}
                            placeholder="Seu token da API Super Frete"
                            className="w-full bg-slate-50 border border-slate-100 pl-10 pr-4 py-3 rounded-xl text-sm font-black text-indigo-600 outline-none focus:bg-white focus:border-[#5c56e9] transition-all"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">CEP MESTRE (Origem)</label>
                        <div className="relative">
                          <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
                          <input
                            type="text"
                            value={tempLogistics.originZipCode}
                            onChange={e => setTempLogistics({ ...tempLogistics, originZipCode: e.target.value.replace(/\D/g, '').slice(0, 8) })}
                            placeholder="00000-000"
                            className="w-full bg-slate-50 border border-slate-100 pl-10 pr-4 py-3 rounded-xl text-sm font-black text-slate-900 outline-none focus:bg-white focus:border-[#002b5c] transition-all"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 bg-indigo-50/50 p-3 rounded-xl border border-indigo-100/50 group select-none cursor-pointer" onClick={() => setTempLogistics({ ...tempLogistics, isSandbox: !tempLogistics.isSandbox })}>
                        <div className={`w-10 h-6 rounded-full relative transition-all duration-300 ${tempLogistics.isSandbox ? 'bg-amber-500' : 'bg-slate-300'}`}>
                          <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all duration-300 ${tempLogistics.isSandbox ? 'left-5 shadow-sm' : 'left-1'}`} />
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-[10px] font-black text-slate-800 uppercase tracking-widest leading-none">Modo Homologação</p>
                          <p className="text-[9px] font-bold text-slate-500 tracking-tight leading-tight">Usa o ambiente de testes da Super Frete (Sandbox).</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 pt-2">
                        <button
                          onClick={() => {
                            onUpdateLogistics({ ...tempLogistics, enabled: true });
                            setSuccessMessage('Configurações do Super Frete salvas!');
                            setTimeout(() => setSuccessMessage(null), 5000);
                          }}
                          className="bg-indigo-600 text-white px-6 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-lg flex-1 flex items-center justify-center gap-2 hover:brightness-110 transition-all"
                        >
                          <Save size={16} /> {logisticsConfig.enabled ? 'Salvar' : 'Ativar'}
                        </button>

                        {logisticsConfig.enabled ? (
                          <button
                            onClick={() => {
                              onUpdateLogistics({ ...tempLogistics, enabled: false });
                              setSuccessMessage('Integração desativada.');
                              setTimeout(() => setSuccessMessage(null), 5000);
                            }}
                            className="bg-red-50 text-red-500 border border-red-100 px-4 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-red-100 transition-all"
                          >
                            Desativar
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              onUpdateLogistics({ ...tempLogistics, enabled: false });
                              setSuccessMessage('Configurações salvas (Inativo).');
                              setTimeout(() => setSuccessMessage(null), 5000);
                            }}
                            className="px-4 py-3 text-slate-400 font-black text-[10px] uppercase tracking-widest hover:text-indigo-600 transition-all"
                          >
                            Salvar
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="bg-slate-50/50 rounded-xl p-4 border border-slate-100 space-y-3">
                      <h4 className="font-black text-slate-900 text-xs uppercase tracking-tight flex items-center gap-2">
                        <Info size={16} className="text-indigo-500" /> Onde achar o token?
                      </h4>
                      <ol className="space-y-3 text-[10px] text-slate-500 font-medium leading-relaxed">
                        <li className="flex gap-2">
                          <span className="w-5 h-5 bg-white border border-slate-200 rounded shrink-0 font-black text-indigo-600 flex items-center justify-center shadow-sm">1</span>
                          <p>Acesse seu painel no <a href="https://superfrete.com" target="_blank" className="text-indigo-600 font-black underline">Super Frete</a>.</p>
                        </li>
                        <li className="flex gap-2">
                          <span className="w-5 h-5 bg-white border border-slate-200 rounded shrink-0 font-black text-indigo-600 flex items-center justify-center shadow-sm">2</span>
                          <p>Acesse <strong>Configurações</strong> {'>'} <strong>API</strong> para gerar.</p>
                        </li>
                      </ol>
                    </div>
                  </div>
                  )}
                </div>

                {/* SEÇÃO MERCADO PAGO */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                  <div 
                    onClick={() => toggleConfigSection('mercadopago')}
                    className="flex items-center justify-between cursor-pointer select-none group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-blue-50 text-[#009ee3] rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform">
                        <CreditCard size={18} />
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-[#002b5c] italic tracking-tight">Pagamento (Mercado Pago)</h3>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Configuração do Checkout Pro.</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest ${paymentConfig.mercadopagoEnabled ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-400'}`}>
                        {paymentConfig.mercadopagoEnabled ? 'Ativo' : 'Inativo'}
                      </span>
                      <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 group-hover:text-[#002b5c] group-hover:bg-slate-100 transition-all">
                        {openConfigSections.mercadopago ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </div>
                    </div>
                  </div>

                  {openConfigSections.mercadopago && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1 leading-none">Access Token (Prod)</label>
                          <button onClick={() => setShowMpToken(!showMpToken)} className="text-blue-600 hover:underline text-[9px] font-black uppercase tracking-widest flex items-center gap-1">
                            {showMpToken ? <><EyeOff size={10} /> Ocultar</> : <><Eye size={10} /> Mostrar</>}
                          </button>
                        </div>
                        <div className="relative">
                          <Fingerprint className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
                          <input
                            type={showMpToken ? "text" : "password"}
                            value={tempPayment.mercadopagoAccessToken}
                            onChange={(e) => setTempPayment({ ...tempPayment, mercadopagoAccessToken: e.target.value })}
                            placeholder="APP_USR-..."
                            className="w-full bg-slate-50 border border-slate-100 pl-10 pr-4 py-3 rounded-xl text-sm font-black text-[#009ee3] outline-none focus:bg-white focus:border-[#009ee3] transition-all"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1 leading-none">Webhook Secret</label>
                          <button onClick={() => setShowWebhookSecret(!showWebhookSecret)} className="text-blue-600 hover:underline text-[9px] font-black uppercase tracking-widest flex items-center gap-1">
                            {showWebhookSecret ? <><EyeOff size={10} /> Ocultar</> : <><Eye size={10} /> Mostrar</>}
                          </button>
                        </div>
                        <div className="relative">
                          <Fingerprint className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
                          <input
                            type={showWebhookSecret ? "text" : "password"}
                            value={tempPayment.mercadopagoWebhookSecret || ''}
                            onChange={(e) => setTempPayment({ ...tempPayment, mercadopagoWebhookSecret: e.target.value })}
                            placeholder="SecretKey_..."
                            className="w-full bg-slate-50 border border-slate-100 pl-10 pr-4 py-3 rounded-xl text-sm font-black text-slate-900 outline-none focus:bg-white focus:border-[#009ee3] transition-all"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1 leading-none">Public Key (Prod)</label>
                        <div className="relative">
                          <Fingerprint className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
                          <input
                            type="text"
                            value={tempPayment.mercadopagoPublicKey}
                            onChange={(e) => setTempPayment({ ...tempPayment, mercadopagoPublicKey: e.target.value })}
                            placeholder="APP_USR-..."
                            className="w-full bg-slate-50 border border-slate-100 pl-10 pr-4 py-3 rounded-xl text-sm font-black text-slate-900 outline-none focus:bg-white focus:border-[#002b5c] transition-all"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1 leading-none">Chave Pix Direta (Para QR via Loja)</label>
                        <input
                          value={tempPayment.directPixKey || ''}
                          onChange={(e) => setTempPayment({ ...tempPayment, directPixKey: e.target.value })}
                          className="w-full bg-slate-50 border border-slate-100 px-4 py-3 rounded-xl text-sm font-bold outline-none focus:bg-white focus:border-[#009ee3] transition-all"
                          placeholder="CPF, Email, ou Chave Aleatória"
                        />
                      </div>

                      <div className="pt-2">
                        {tempPayment.mercadopagoEnabled ? (
                          <button
                            onClick={async () => {
                              const success = await onUpdatePaymentConfig(tempPayment);
                              if (success) {
                                setSuccessMessage('Configurações salvas e ativadas!');
                                setTimeout(() => setSuccessMessage(null), 5000);
                              }
                            }}
                            className="w-full bg-[#009ee3] text-white py-3 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-md hover:brightness-110 active:scale-[0.98] transition-all"
                          >
                            Salvar Configurações
                          </button>
                        ) : (
                          <div className="flex gap-2">
                            <button
                              onClick={async () => {
                                const success = await onUpdatePaymentConfig({ ...tempPayment, mercadopagoEnabled: true });
                                if (success) {
                                  setSuccessMessage('Mercado Pago ATIVADO!');
                                  setTimeout(() => setSuccessMessage(null), 5000);
                                }
                              }}
                              className="flex-1 bg-emerald-600 text-white py-3 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-md hover:brightness-110 transition-all"
                            >
                              Ativar Mercado Pago
                            </button>
                            <button
                              onClick={async () => {
                                const success = await onUpdatePaymentConfig(tempPayment);
                                if (success) {
                                  setSuccessMessage('Configurações salvas (Inativo).');
                                  setTimeout(() => setSuccessMessage(null), 5000);
                                }
                              }}
                              className="px-4 py-3 text-slate-400 font-black text-[10px] uppercase tracking-widest hover:text-blue-600 transition-all border border-transparent hover:border-slate-200 rounded-xl"
                            >
                              Salvar
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="bg-slate-50/50 rounded-xl p-4 border border-slate-100 space-y-3">
                      <h4 className="font-black text-slate-900 text-xs uppercase tracking-tight flex items-center gap-2">
                        <Info size={16} className="text-[#009ee3]" /> Credenciais
                      </h4>
                      <p className="text-[10px] text-slate-500 font-medium leading-relaxed">
                        Acesse <a href="https://www.mercadopago.com.br/developers/panel" target="_blank" className="text-[#009ee3] font-black underline">Seus Desenvolvimentos</a> no MP.
                      </p>
                      <div className="bg-yellow-50 p-4 rounded-xl border border-yellow-100">
                        <p className="text-[9px] font-bold text-yellow-700 uppercase flex items-center gap-2"><AlertTriangle size={14} /> Atenção</p>
                        <p className="text-[10px] text-yellow-800 mt-1">Utilize credenciais de <strong>Produção</strong> para valer.</p>
                      </div>
                    </div>
                  </div>
                  )}
                </div>
              </div>
            )
          }


          {activeTab === 'bling' && (
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 bg-white px-4 py-3 rounded-xl border border-slate-200 shadow-sm">
                <div>
                  <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight flex items-center gap-2">
                    <Database className="text-indigo-600" /> Integração Bling V3
                  </h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Sincronização de pedidos e gestão de estoque</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 ${blingConfig.enabled && blingConfig.accessToken ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    <div className={`w-2 h-2 rounded-full ${blingConfig.enabled && blingConfig.accessToken ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></div>
                    {blingConfig.enabled && blingConfig.accessToken ? 'Conectado' : 'Desconectado'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 items-start gap-3">
                {/* Configuração */}
                <div className="self-start bg-white p-3 rounded-xl border border-slate-200 shadow-sm space-y-2.5">
                  <h4 className="text-sm font-black text-[#002b5c] uppercase tracking-widest flex items-center gap-2">
                    <Settings size={16} /> Configurações
                  </h4>
                  <div className="space-y-3">
                    <div>
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 block">Client ID</label>
                      <input
                        type="text"
                        name="bling-client-id"
                        autoComplete="off"
                        value={tempBling.clientId}
                        onChange={(e) => setTempBling({ ...tempBling, clientId: e.target.value })}
                        placeholder="Insira o Client ID"
                        className="w-full bg-slate-50 border-none rounded-lg px-3 py-2.5 text-sm font-bold focus:ring-2 focus:ring-indigo-500 transition-all"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Client Secret</label>
                        <button
                          type="button"
                          onClick={() => setShowBlingSecret(prev => !prev)}
                          className="text-indigo-600 hover:underline text-[9px] font-black uppercase tracking-widest flex items-center gap-1"
                        >
                          {showBlingSecret ? <><EyeOff size={10} /> Ocultar</> : <><Eye size={10} /> Mostrar</>}
                        </button>
                      </div>
                      <input
                        type={showBlingSecret ? "text" : "password"}
                        name="bling-client-secret"
                        autoComplete="new-password"
                        value={tempBling.clientSecret}
                        onChange={(e) => setTempBling({ ...tempBling, clientSecret: e.target.value })}
                        placeholder="Insira o Client Secret"
                        className="w-full bg-slate-50 border-none rounded-lg px-3 py-2.5 text-sm font-bold focus:ring-2 focus:ring-indigo-500 transition-all"
                      />
                    </div>
                    <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-100 flex flex-col gap-1.5">
                      <span className="text-[9px] font-black text-amber-700 uppercase tracking-widest">URI de Redirecionamento</span>
                      <code className="bg-white px-2 py-1.5 rounded border border-amber-200 text-[10px] font-mono font-bold text-amber-900 select-all block break-all">
                        {window.location.origin}
                      </code>
                    </div>
                    <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg">
                      <span className="text-[10px] font-bold text-slate-700 uppercase">Ativar Integração</span>
                      <button
                        onClick={() => setTempBling({ ...tempBling, enabled: !tempBling.enabled })}
                        className={`w-10 h-5 rounded-full transition-all relative ${tempBling.enabled ? 'bg-indigo-600' : 'bg-slate-300'}`}
                      >
                        <div className={`absolute top-1 w-3 h-3 bg-white rounded-full transition-all ${tempBling.enabled ? 'left-6' : 'left-1'}`}></div>
                      </button>
                    </div>

                    <div className="pt-3 border-t border-slate-100 space-y-3">
                      <div className="flex items-center gap-2 mb-1">
                        <CreditCard size={14} className="text-[#002b5c]" />
                        <h5 className="text-[10px] font-black text-[#002b5c] uppercase tracking-widest">IDs Formas de Pagamento Bling</h5>
                      </div>
                      <div className="grid grid-cols-1 gap-2">
                        <div>
                          <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 block">ID do Pix no Bling</label>
                          <input
                            type="number"
                            value={tempBling.paymentMapping?.pixId || ''}
                            onChange={(e) => setTempBling({
                              ...tempBling,
                              paymentMapping: { ...tempBling.paymentMapping, pixId: parseInt(e.target.value) || undefined }
                            })}
                            placeholder="Ex: 123456"
                            className="w-full bg-slate-50 border-none rounded-lg px-3 py-2 text-sm font-bold focus:ring-2 focus:ring-indigo-500 transition-all"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 block">ID do Cartão no Bling</label>
                          <input
                            type="number"
                            value={tempBling.paymentMapping?.cardId || ''}
                            onChange={(e) => setTempBling({
                              ...tempBling,
                              paymentMapping: { ...tempBling.paymentMapping, cardId: parseInt(e.target.value) || undefined }
                            })}
                            placeholder="Ex: 123457"
                            className="w-full bg-slate-50 border-none rounded-lg px-3 py-2 text-sm font-bold focus:ring-2 focus:ring-indigo-500 transition-all"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 block">ID do Boleto no Bling</label>
                          <input
                            type="number"
                            value={tempBling.paymentMapping?.boletoId || ''}
                            onChange={(e) => setTempBling({
                              ...tempBling,
                              paymentMapping: { ...tempBling.paymentMapping, boletoId: parseInt(e.target.value) || undefined }
                            })}
                            placeholder="Ex: 123458"
                            className="w-full bg-slate-50 border-none rounded-lg px-3 py-2 text-sm font-bold focus:ring-2 focus:ring-indigo-500 transition-all"
                          />
                        </div>
                        <p className="text-[9px] text-slate-500 font-medium leading-tight">
                          * Obtenha esses IDs em seu Bling em: Configurações - Finanças - Formas de Pagamento.
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        onUpdateBlingConfig(tempBling);
                        setSuccessMessage('Configurações do Bling salvas!');
                        setTimeout(() => setSuccessMessage(null), 5000);
                      }}
                      className="w-full bg-slate-900 text-white py-2.5 rounded-lg font-black uppercase text-[10px] hover:bg-black transition-all active:scale-95"
                    >
                      Salvar Credenciais
                    </button>

                    {!blingConfig.accessToken ? (
                      <button
                        onClick={() => {
                          const scopes = 'pedidos.vendas.read pedidos.vendas.create estoque.read produtos.read';
                          const redirectUri = window.location.origin;
                          const authUrl = `https://www.bling.com.br/Api/v3/oauth/authorize?response_type=code&client_id=${tempBling.clientId}&state=bling_auth&scope=${encodeURIComponent(scopes)}&redirect_uri=${encodeURIComponent(redirectUri)}`;
                          window.location.href = authUrl;
                        }}
                        disabled={!tempBling.clientId || !tempBling.clientSecret}
                        className="w-full bg-indigo-600 text-white py-2.5 rounded-lg font-black uppercase text-[10px] shadow-md hover:bg-indigo-700 transition-all active:scale-95 disabled:opacity-50 disabled:grayscale"
                      >
                        Autorizar no Bling
                      </button>
                    ) : (
                      <div className="space-y-2">
                        <div className="p-3 bg-green-50 border border-green-100 rounded-lg">
                          <p className="text-[10px] font-black text-green-700 uppercase leading-none mb-1">Token Válido</p>
                          <p className="text-[9px] text-green-600 font-bold">Atualizado em: {blingConfig.tokenUpdatedAt ? new Date(blingConfig.tokenUpdatedAt).toLocaleString() : '---'}</p>
                        </div>
                        <button
                          onClick={() => onUpdateBlingConfig({ ...blingConfig, accessToken: undefined, refreshToken: undefined })}
                          className="w-full text-slate-400 hover:text-red-500 text-[10px] font-black uppercase tracking-widest pt-2 transition-all"
                        >
                          Revogar Acesso
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Fila de Pedidos */}
                <div className="lg:col-span-2 self-start bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                  <div className="px-3 py-2 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-1.5">
                    <h4 className="text-xs font-black text-[#002b5c] uppercase tracking-widest flex items-center gap-1.5">
                      <ClipboardList size={14} /> Fila de Sincronização
                    </h4>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={onForceSyncBling}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-indigo-600 text-white text-[8px] font-black uppercase tracking-widest rounded-md hover:bg-indigo-700 transition-all active:scale-95 shadow-sm shadow-indigo-100"
                        title="Forçar Sincronização Agora"
                      >
                        <RefreshCw size={12} /> Sincronizar Agora
                      </button>
                      <button
                        onClick={onRefreshBlingQueue}
                        className="p-1.5 bg-slate-50 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 rounded-md transition-all"
                        title="Atualizar Fila"
                      >
                        <Clock size={15} />
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-auto max-h-[260px]">
                    <table className="w-full text-left">
                      <thead className="sticky top-0 bg-slate-50 text-slate-400 text-[9px] uppercase font-black tracking-widest border-b border-slate-100">
                        <tr>
                          <th className="px-3 py-1">Pedido #</th>
                          <th className="px-3 py-1">Status</th>
                          <th className="px-3 py-1">Tentativas</th>
                          <th className="px-3 py-1">Última Atualização</th>
                          <th className="px-3 py-1 text-right">Ação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {blingQueue.map(item => (
                          <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                            <td className="px-3 py-1">
                              <p className="text-sm leading-none font-black text-slate-900">#{item.orderId.slice(0, 8)}</p>
                            </td>
                            <td className="px-3 py-1">
                              <span className={`px-1.5 py-0.5 rounded text-[7px] font-black uppercase tracking-widest ${item.status === 'success' ? 'bg-green-100 text-green-700' :
                                item.status === 'error' ? 'bg-red-100 text-red-700' :
                                  'bg-amber-100 text-amber-700'
                                }`}>
                                {item.status === 'success' ? 'Sincronizado' : item.status === 'error' ? 'Erro' : 'Pendente'}
                              </span>
                              {item.lastError && item.status === 'error' && (
                                <p className="text-[8px] text-red-400 font-bold mt-0.5 truncate max-w-[150px]" title={item.lastError}>
                                  {item.lastError}
                                </p>
                              )}
                            </td>
                            <td className="px-3 py-1">
                              <div className="flex items-center gap-1">
                                <span className={`text-[9px] font-bold ${item.attempts >= 5 ? 'text-red-500' : 'text-slate-500'}`}>
                                  {item.attempts}/5
                                </span>
                                {item.attempts > 0 && (
                                  <div className="w-9 h-1 bg-slate-100 rounded-full overflow-hidden">
                                    <div className="h-full bg-indigo-500" style={{ width: `${(item.attempts / 5) * 100}%` }}></div>
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-1">
                              <p className="text-[9px] leading-none font-bold text-slate-400 uppercase italic">
                                {item.updatedAt ? new Date(item.updatedAt).toLocaleString() : '---'}
                              </p>
                            </td>
                            <td className="px-3 py-1 text-right">
                              {item.status !== 'success' && (
                                <button
                                  onClick={() => onReprocessBlingOrder(item.id)}
                                  className="p-1 text-indigo-600 hover:bg-indigo-50 rounded-md transition-all"
                                  title="Re-processar"
                                >
                                  <ArrowRight size={14} />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                        {blingQueue.length === 0 && (
                          <tr>
                            <td colSpan={5} className="px-8 py-12 text-center">
                              <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Nenhum pedido na fila</p>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}
          {activeTab === 'contracts' && (
            <div className="space-y-6">
              <div className="flex justify-between items-center bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm">
                <div>
                  <h3 className="text-2xl font-black text-slate-900 italic tracking-tight">Gestão de Contratos</h3>
                  <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mt-1">Versionamento e Termos de Uso</p>
                </div>
                <button onClick={() => { setShowContractForm(true); loadContracts(); }} className="px-6 py-3 bg-[#002b5c] text-white rounded-xl font-black uppercase text-[10px] tracking-widest hover:brightness-110 flex items-center gap-2 shadow-xl shadow-blue-100"><Plus size={16} /> Nova Versão</button>
              </div>

              {showContractForm && (
                <div className="bg-white p-8 rounded-[2.5rem] border-2 border-dashed border-[#002b5c]/20 animate-in slide-in-from-top-4 duration-300">
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">VERSÃO (Ex: v1.1)</label>
                        <input value={newContract.version} onChange={e => setNewContract({ ...newContract, version: e.target.value })} placeholder="v1.1" className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold" />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">CARGO / FUNÇÃO ALVO</label>
                        <select 
                          value={newContract.target_role} 
                          onChange={e => setNewContract({ ...newContract, target_role: e.target.value })} 
                          className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-bold outline-none focus:bg-white focus:border-[#002b5c] transition-all"
                        >
                          <option value="ALL">Geral (Todos os cargos)</option>
                          <option value="CUSTOMER">Cliente</option>
                          <option value="AFFILIATE">Afiliado</option>
                          <option value="MANAGER">Gestor</option>
                          <option value="SUPERVISORA">Supervisor</option>
                          <option value="EMBAIXADORA">Embaixador</option>
                          <option value="DIRETORA_EXECUTIVA">Diretor Executivo</option>
                          <option value="ADMIN">Administrador</option>
                        </select>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between items-center px-1">
                        <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block">CONTEÚDO DO CONTRATO (Markdown/Texto)</label>
                        <span className="text-[9px] font-bold text-blue-500 uppercase tracking-tighter">Dica: Use **Negrito** e ### Títulos</span>
                      </div>
                      <textarea rows={15} value={newContract.content} onChange={e => setNewContract({ ...newContract, content: e.target.value })} placeholder="O presente termo regula..." className="w-full bg-slate-50 border border-slate-100 px-6 py-4 rounded-2xl font-medium text-sm leading-relaxed outline-none focus:bg-white focus:border-[#002b5c] transition-all min-h-[400px]" />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <button
                        onClick={() => handleCreateContract(false)}
                        className="flex-1 py-4 bg-slate-100 text-slate-700 rounded-2xl font-black uppercase text-xs tracking-widest hover:bg-slate-200 transition-all flex items-center justify-center gap-2"
                      >
                        <FileText size={16} /> SALVAR RASCUNHO
                      </button>
                      <button
                        onClick={() => handleCreateContract(true)}
                        className="flex-1 py-4 bg-[#002b5c] text-white rounded-2xl font-black uppercase text-xs tracking-widest shadow-xl shadow-blue-100 hover:scale-[1.01] transition-all flex items-center justify-center gap-2"
                      >
                        <Send size={16} /> PUBLICAR AGORA
                      </button>
                      <button onClick={() => setShowContractForm(false)} className="px-10 py-4 bg-slate-50 text-slate-400 rounded-2xl font-black uppercase text-xs hover:text-slate-600 transition-all">CANCELAR</button>
                    </div>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/50">
                        <th className="px-8 py-5 text-[10px] font-black uppercase text-slate-400 tracking-widest">Status</th>
                        <th className="px-6 py-5 text-[10px] font-black uppercase text-slate-400 tracking-widest">Versão</th>
                        <th className="px-6 py-5 text-[10px] font-black uppercase text-slate-400 tracking-widest">Cargo Alvo</th>
                        <th className="px-6 py-5 text-[10px] font-black uppercase text-slate-400 tracking-widest">Conteúdo</th>
                        <th className="px-6 py-5 text-[10px] font-black uppercase text-slate-400 tracking-widest">Data</th>
                        <th className="px-6 py-5 text-[10px] font-black uppercase text-slate-400 tracking-widest">Hash</th>
                        <th className="px-8 py-5 text-[10px] font-black uppercase text-slate-400 tracking-widest text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {contracts.map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-8 py-5">
                            {c.is_active ? (
                              <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-600 px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border border-blue-100">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" /> Ativo
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-600 px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border border-amber-200">
                                Rascunho
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-5 font-black text-slate-900 text-sm">
                            Versão {c.version}
                          </td>
                          <td className="px-6 py-5">
                            <span className="inline-block bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border border-slate-200">
                              {c.target_role ? (
                                c.target_role === 'AFFILIATE' ? 'Afiliado' :
                                c.target_role === 'MANAGER' ? 'Gestor' :
                                c.target_role === 'SUPERVISORA' ? 'Supervisor' :
                                c.target_role === 'EMBAIXADORA' ? 'Embaixador' :
                                c.target_role === 'DIRETORA_EXECUTIVA' ? 'Diretor Executivo' :
                                c.target_role === 'CUSTOMER' ? 'Cliente' :
                                c.target_role === 'ADMIN' ? 'Administrador' : c.target_role
                              ) : 'Geral (Todos)'}
                            </span>
                          </td>
                          <td className="px-6 py-5 max-w-xs truncate text-xs text-slate-500 font-medium">
                            {c.content}
                          </td>
                          <td className="px-6 py-5 text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                            {new Date(c.created_at).toLocaleString('pt-BR')}
                          </td>
                          <td className="px-6 py-5">
                            <code className="text-[10px] bg-slate-50 px-2 py-1 rounded text-slate-600 border border-slate-100 font-mono">
                              {c.content_hash?.substring(0, 8)}...
                            </code>
                          </td>
                          <td className="px-8 py-5 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => setPreviewContract(c)}
                                className="p-2 bg-slate-50 hover:bg-slate-100 text-slate-500 rounded-lg text-[10px] font-black uppercase tracking-widest border border-slate-200/60 transition-all"
                                title="Visualizar"
                              >
                                <Eye size={12} />
                              </button>
                              {!c.is_active && (
                                <>
                                  <button
                                    onClick={() => handlePublishContract(c.id, c.target_role || null)}
                                    className="p-2 bg-[#002b5c] text-white rounded-lg text-[10px] font-black uppercase tracking-widest hover:brightness-110 shadow-md shadow-blue-100 transition-all"
                                    title="Publicar"
                                  >
                                    <Send size={12} />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteContract(c.id)}
                                    className="p-2 bg-red-50 hover:bg-red-100 text-red-400 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all"
                                    title="Excluir"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {contracts.length === 0 && (
                        <tr>
                          <td colSpan={7} className="px-8 py-16 text-center">
                            <ShieldCheck size={36} className="mx-auto text-slate-300 mb-3" />
                            <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Nenhum contrato cadastrado</p>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {previewContract && (
                <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
                  <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-2xl max-w-2xl w-full max-h-[80vh] flex flex-col animate-in zoom-in-95 duration-200">
                    <div className="flex justify-between items-center pb-4 border-b border-slate-100">
                      <div>
                        <h3 className="text-xl font-black text-[#002b5c] italic tracking-tight">Visualizar Contrato</h3>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Versão {previewContract.version}</p>
                      </div>
                      <button onClick={() => setPreviewContract(null)} className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-50 transition-all">
                        <X size={20} />
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto py-6 whitespace-pre-wrap text-sm text-slate-600 font-sans leading-relaxed">
                      {previewContract.content}
                    </div>
                    <div className="pt-4 border-t border-slate-100 flex justify-end">
                      <button onClick={() => setPreviewContract(null)} className="px-6 py-3 bg-[#002b5c] text-white rounded-xl font-black text-[10px] uppercase tracking-widest hover:brightness-110 shadow-lg shadow-blue-100">Fechar</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
          {activeTab === 'home-comercial' && (
            <div className="space-y-8 animate-in fade-in duration-300">
              <div className="flex justify-between items-center bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm">
                <div>
                  <h3 className="text-2xl font-black text-slate-900 italic tracking-tight">CMS Home Comercial</h3>
                  <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mt-1">Gerencie banners, linhas de produtos, vídeos, ambientes e afiliados</p>
                </div>
                <div className="flex gap-3">
                  <input
                    value={newVersionName}
                    onChange={e => setNewVersionName(e.target.value)}
                    placeholder="Nome da Nova Versão (ex: Lançamento Outono)"
                    className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold w-64 bg-slate-50 focus:bg-white"
                  />
                  <button
                    onClick={handleSaveHomeVersion}
                    className="px-6 py-3 bg-[#002b5c] text-white rounded-xl font-black uppercase text-[10px] tracking-widest hover:brightness-110 flex items-center gap-2 shadow-xl shadow-blue-100"
                  >
                    <Save size={16} /> Salvar Nova Versão
                  </button>
                </div>
              </div>

              {isLoadingHome ? (
                <div className="bg-white p-20 rounded-[2.5rem] border border-slate-100 text-center text-slate-400 font-bold uppercase tracking-widest">
                  Carregando Configurações...
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
                  {/* Menu lateral de sub-abas da Home */}
                  <div className="bg-white p-6 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-2 h-fit">
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-4 ml-2">SEÇÕES DA PÁGINA</p>
                    {['banners', 'sobre', 'linhas', 'videos', 'ambientes', 'beneficios', 'afiliados', 'versoes'].map(tab => (
                      <button
                        key={tab}
                        onClick={() => setActiveHomeSubTab(tab)}
                        className={`w-full text-left px-5 py-3 text-xs font-black uppercase tracking-wider rounded-xl transition-all ${activeHomeSubTab === tab
                          ? 'bg-indigo-50 text-indigo-600'
                          : 'text-slate-500 hover:bg-slate-50'
                          }`}
                      >
                        {tab === 'banners' && '1. Hero & Banners'}
                        {tab === 'sobre' && '2. O que é Onbio'}
                        {tab === 'linhas' && '3. Linhas de Produtos'}
                        {tab === 'videos' && '4. Vídeo Publicitário'}
                        {tab === 'ambientes' && '5. Ambientes de Uso'}
                        {tab === 'beneficios' && '6. Benefícios rápidos'}
                        {tab === 'afiliados' && '7. Programa Afiliados'}
                        {tab === 'versoes' && '8. Histórico de Versões'}
                      </button>
                    ))}
                  </div>

                  {/* Formulários dinâmicos baseados na aba ativa */}
                  <div className="lg:col-span-3 bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-8">
                    {/* SUB-TAB: BANNERS */}
                    {activeHomeSubTab === 'banners' && (
                      <div className="space-y-6">
                        <div className="flex justify-between items-center border-b border-slate-100 pb-4">
                          <h4 className="text-lg font-black uppercase text-slate-800 tracking-wider">Banners Cadastrados</h4>
                          <button
                            onClick={() => {
                              const newBanners = [...(homeConfig?.hero?.banners || [])];
                              if (newBanners.length >= 3) {
                                alert('Você pode cadastrar no máximo 3 banners.');
                                return;
                              }
                              newBanners.push({
                                id: String(Date.now()),
                                title: 'Título Novo Banner',
                                subtitle: 'Subtítulo do Banner',
                                description: 'Breve descrição de demonstração do novo banner comercial.',
                                imageUrl: '',
                                buttonText: 'COMPRAR AGORA',
                                buttonLink: '#produtos',
                                isActive: true
                              });
                              setHomeConfig({
                                ...homeConfig,
                                hero: { ...homeConfig.hero, banners: newBanners }
                              });
                            }}
                            disabled={(homeConfig?.hero?.banners || []).length >= 3}
                            className="px-4 py-2 bg-indigo-50 text-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-indigo-100 flex items-center gap-1.5"
                          >
                            <Plus size={14} /> Adicionar Banner (Máx. 3)
                          </button>
                        </div>

                        <div className="space-y-6">
                          {homeConfig?.hero?.banners.map((banner: any, index: number) => (
                            <div key={banner.id} className="bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-4 relative">
                              <div className="absolute top-4 right-4 flex gap-2">
                                <button
                                  onClick={() => {
                                    const newBanners = [...homeConfig.hero.banners];
                                    if (index > 0) {
                                      const temp = newBanners[index];
                                      newBanners[index] = newBanners[index - 1];
                                      newBanners[index - 1] = temp;
                                      setHomeConfig({ ...homeConfig, hero: { ...homeConfig.hero, banners: newBanners } });
                                    }
                                  }}
                                  disabled={index === 0}
                                  className="p-1.5 text-slate-400 hover:text-slate-800 disabled:opacity-30"
                                >
                                  ▲
                                </button>
                                <button
                                  onClick={() => {
                                    const newBanners = [...homeConfig.hero.banners];
                                    if (index < newBanners.length - 1) {
                                      const temp = newBanners[index];
                                      newBanners[index] = newBanners[index + 1];
                                      newBanners[index + 1] = temp;
                                      setHomeConfig({ ...homeConfig, hero: { ...homeConfig.hero, banners: newBanners } });
                                    }
                                  }}
                                  disabled={index === homeConfig.hero.banners.length - 1}
                                  className="p-1.5 text-slate-400 hover:text-slate-800 disabled:opacity-30"
                                >
                                  ▼
                                </button>
                                <button
                                  onClick={() => {
                                    if (confirm('Deseja excluir este banner?')) {
                                      const newBanners = homeConfig.hero.banners.filter((b: any) => b.id !== banner.id);
                                      setHomeConfig({ ...homeConfig, hero: { ...homeConfig.hero, banners: newBanners } });
                                    }
                                  }}
                                  className="p-1.5 text-red-500 hover:bg-red-50 rounded"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                  <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Link de Destino (Ao clicar no banner)</label>
                                  <input
                                    value={banner.buttonLink}
                                    onChange={e => {
                                      const newBanners = [...homeConfig.hero.banners];
                                      newBanners[index].buttonLink = e.target.value;
                                      setHomeConfig({ ...homeConfig, hero: { ...homeConfig.hero, banners: newBanners } });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                                    placeholder="Ex: #produtos ou URL externa"
                                  />
                                </div>
                                <div className="space-y-2">
                                  <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">Status</label>
                                  <select
                                    value={banner.isActive ? 'true' : 'false'}
                                    onChange={e => {
                                      const newBanners = [...homeConfig.hero.banners];
                                      newBanners[index].isActive = e.target.value === 'true';
                                      setHomeConfig({ ...homeConfig, hero: { ...homeConfig.hero, banners: newBanners } });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                                  >
                                    <option value="true">Ativo</option>
                                    <option value="false">Inativo</option>
                                  </select>
                                </div>
                              </div>

                              <div className="space-y-2">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">Imagem de Fundo do Banner (Recomendado WebP 2000x800px)</label>
                                <div className="flex gap-4 items-center">
                                  <img src={banner.imageUrl} className="w-24 h-12 object-cover rounded border border-slate-200" />
                                  <input
                                    type="text"
                                    value={banner.imageUrl}
                                    onChange={e => {
                                      const newBanners = [...homeConfig.hero.banners];
                                      newBanners[index].imageUrl = e.target.value;
                                      setHomeConfig({ ...homeConfig, hero: { ...homeConfig.hero, banners: newBanners } });
                                    }}
                                    className="flex-1 bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                                    placeholder="URL da Imagem Desktop"
                                  />
                                  <div className="relative">
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={e => handleHomeMediaUpload(e, 'hero', (url) => {
                                        const newBanners = [...homeConfig.hero.banners];
                                        newBanners[index].imageUrl = url;
                                        setHomeConfig({ ...homeConfig, hero: { ...homeConfig.hero, banners: newBanners } });
                                      })}
                                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                                    />
                                    <button type="button" className="px-4 py-2.5 bg-slate-200 hover:bg-slate-350 text-slate-700 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2">
                                      <Upload size={14} /> Upload Desktop
                                    </button>
                                  </div>
                                </div>
                              </div>

                              <div className="space-y-2">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">Imagem Opcional para Celular (Recomendado proporção vertical ou quadrada ex: 800x1000px)</label>
                                <div className="flex gap-4 items-center">
                                  <img src={banner.imageUrlMobile || 'https://via.placeholder.com/80x100?text=Sem+Imagem'} className="w-24 h-12 object-cover rounded border border-slate-200" />
                                  <input
                                    type="text"
                                    value={banner.imageUrlMobile || ''}
                                    onChange={e => {
                                      const newBanners = [...homeConfig.hero.banners];
                                      newBanners[index].imageUrlMobile = e.target.value;
                                      setHomeConfig({ ...homeConfig, hero: { ...homeConfig.hero, banners: newBanners } });
                                    }}
                                    className="flex-1 bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                                    placeholder="URL da Imagem Mobile (Opcional)"
                                  />
                                  <div className="relative">
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={e => handleHomeMediaUpload(e, 'hero_mobile', (url) => {
                                        const newBanners = [...homeConfig.hero.banners];
                                        newBanners[index].imageUrlMobile = url;
                                        setHomeConfig({ ...homeConfig, hero: { ...homeConfig.hero, banners: newBanners } });
                                      })}
                                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                                    />
                                    <button type="button" className="px-4 py-2.5 bg-slate-200 hover:bg-slate-350 text-slate-700 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2">
                                      <Upload size={14} /> Upload Mobile
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="pt-6 border-t border-slate-100 flex justify-end">
                          <button
                            onClick={() => handleSaveHomeSection('Hero & Banners')}
                            className="px-6 py-3 bg-[#002b5c] hover:bg-[#001f42] text-white rounded-xl font-bold uppercase text-[10px] tracking-widest transition-all active:scale-95 shadow-md flex items-center gap-2"
                          >
                            <Save size={14} /> Salvar Seção: Hero & Banners
                          </button>
                        </div>
                      </div>
                    )}

                    {/* SUB-TAB: SOBRE / O QUE É ONBIO */}
                    {activeHomeSubTab === 'sobre' && (
                      <div className="space-y-6">
                        <h4 className="text-lg font-black uppercase text-slate-800 tracking-wider border-b border-slate-100 pb-4">Apresentação: O que é Onbio</h4>

                        <div className="space-y-2">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Link de Destino (Ao clicar na imagem)</label>
                          <input
                            value={homeConfig?.about?.linkUrl || ''}
                            onChange={e => setHomeConfig({
                              ...homeConfig,
                              about: { ...homeConfig.about, linkUrl: e.target.value }
                            })}
                            className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                            placeholder="Ex: #produtos, #pre-cadastro, ou URL externa"
                          />
                        </div>

                        <div className="space-y-2">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">Imagem de Destaque Desktop (Recomendado WebP 1200x800px)</label>
                          <div className="flex gap-4 items-center">
                            {homeConfig?.about?.imageUrl && (
                              <img src={homeConfig.about.imageUrl} className="w-24 h-16 object-cover rounded border" />
                            )}
                            <input
                              type="text"
                              value={homeConfig?.about?.imageUrl || ''}
                              onChange={e => setHomeConfig({
                                ...homeConfig,
                                about: { ...homeConfig.about, imageUrl: e.target.value }
                              })}
                              className="flex-1 bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                            />
                            <div className="relative">
                              <input
                                type="file"
                                accept="image/*"
                                onChange={e => handleHomeMediaUpload(e, 'about', (url) => {
                                  setHomeConfig({
                                    ...homeConfig,
                                    about: { ...homeConfig.about, imageUrl: url }
                                  });
                                })}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              />
                              <button type="button" className="px-4 py-2.5 bg-slate-200 hover:bg-slate-350 text-slate-700 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2">
                                <Upload size={14} /> Upload Desktop
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">Imagem Opcional Destaque Mobile (Recomendado proporção vertical ou quadrada)</label>
                          <div className="flex gap-4 items-center">
                            <img src={homeConfig?.about?.imageUrlMobile || 'https://via.placeholder.com/80x100?text=Sem+Imagem'} className="w-24 h-16 object-cover rounded border" />
                            <input
                              type="text"
                              value={homeConfig?.about?.imageUrlMobile || ''}
                              onChange={e => setHomeConfig({
                                ...homeConfig,
                                about: { ...homeConfig.about, imageUrlMobile: e.target.value }
                              })}
                              className="flex-1 bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                              placeholder="URL da Imagem Mobile (Opcional)"
                            />
                            <div className="relative">
                              <input
                                type="file"
                                accept="image/*"
                                onChange={e => handleHomeMediaUpload(e, 'about_mobile', (url) => {
                                  setHomeConfig({
                                    ...homeConfig,
                                    about: { ...homeConfig.about, imageUrlMobile: url }
                                  });
                                })}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              />
                              <button type="button" className="px-4 py-2.5 bg-slate-200 hover:bg-slate-350 text-slate-700 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2">
                                <Upload size={14} /> Upload Mobile
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="pt-6 border-t border-slate-100 flex justify-end">
                          <button
                            onClick={() => handleSaveHomeSection('O que é Onbio')}
                            className="px-6 py-3 bg-[#002b5c] hover:bg-[#001f42] text-white rounded-xl font-bold uppercase text-[10px] tracking-widest transition-all active:scale-95 shadow-md flex items-center gap-2"
                          >
                            <Save size={14} /> Salvar Seção: O que é Onbio
                          </button>
                        </div>
                      </div>
                    )}

                    {/* SUB-TAB: LINHAS DE PRODUTOS */}
                    {activeHomeSubTab === 'linhas' && (
                      <div className="space-y-6">
                        <div className="flex justify-between items-center border-b border-slate-100 pb-4">
                          <h4 className="text-lg font-black uppercase text-slate-800 tracking-wider">Linhas de Produtos em Destaque</h4>
                          <button
                            onClick={() => {
                              const newLines = [...(homeConfig?.lines || [])];
                              newLines.push({
                                id: String(Date.now()),
                                name: 'Nova Linha',
                                description: 'Breve descrição sobre o que esta linha de produtos Onbio representa.',
                                imageUrl: '',
                                buttonLink: '#produtos',
                                order: newLines.length + 1
                              });
                              setHomeConfig({ ...homeConfig, lines: newLines });
                            }}
                            className="px-4 py-2 bg-indigo-50 text-indigo-600 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-indigo-100 flex items-center gap-1.5"
                          >
                            <Plus size={14} /> Adicionar Linha
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-6">
                          {homeConfig?.lines.map((line: any, index: number) => (
                            <div key={line.id} className="bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-4 relative">
                              <button
                                onClick={() => {
                                  if (confirm('Deseja excluir esta linha de produtos?')) {
                                    const newLines = homeConfig.lines.filter((l: any) => l.id !== line.id);
                                    setHomeConfig({ ...homeConfig, lines: newLines });
                                  }
                                }}
                                className="absolute top-4 right-4 p-1.5 text-red-500 hover:bg-red-50 rounded"
                              >
                                <Trash2 size={16} />
                              </button>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                  <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Nome da Linha</label>
                                  <input
                                    value={line.name}
                                    onChange={e => {
                                      const newLines = [...homeConfig.lines];
                                      newLines[index].name = e.target.value;
                                      setHomeConfig({ ...homeConfig, lines: newLines });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                                  />
                                </div>
                                <div className="space-y-2">
                                  <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Ordem de Exibição</label>
                                  <input
                                    type="number"
                                    value={line.order}
                                    onChange={e => {
                                      const newLines = [...homeConfig.lines];
                                      newLines[index].order = parseInt(e.target.value) || 0;
                                      setHomeConfig({ ...homeConfig, lines: newLines });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                                  />
                                </div>
                              </div>

                              <div className="space-y-2">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Link de Destino (Ao clicar na imagem)</label>
                                <input
                                  value={line.buttonLink || ''}
                                  onChange={e => {
                                    const newLines = [...homeConfig.lines];
                                    newLines[index].buttonLink = e.target.value;
                                    setHomeConfig({ ...homeConfig, lines: newLines });
                                  }}
                                  className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                                  placeholder="Ex: #produtos, /categoria, etc."
                                />
                              </div>

                              <div className="space-y-2">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-1">
                                  🏷️ Vincular à Página de Categoria
                                  <span className="text-slate-300 normal-case font-medium ml-1">(prioridade sobre o link acima)</span>
                                </label>
                                <select
                                  value={line.categoryId || ''}
                                  onChange={e => {
                                    const newLines = [...homeConfig.lines];
                                    newLines[index].categoryId = e.target.value || undefined;
                                    setHomeConfig({ ...homeConfig, lines: newLines });
                                  }}
                                  className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                                >
                                  <option value="">— Nenhuma categoria vinculada —</option>
                                  {categories.filter(c => c.is_enabled !== false).map((cat: any) => (
                                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                                  ))}
                                </select>
                                {line.categoryId && (
                                  <p className="text-[9px] text-emerald-600 font-bold">
                                    ✓ Ao clicar, irá para: {categories.find((c: any) => c.id === line.categoryId)?.name || line.categoryId}
                                  </p>
                                )}
                              </div>

                              <div className="space-y-2">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">Imagem de Capa (Recomendado WebP 600x450px)</label>
                                <div className="flex gap-4 items-center">
                                  <img src={line.imageUrl} className="w-16 h-12 object-cover rounded border" />
                                  <input
                                    type="text"
                                    value={line.imageUrl}
                                    onChange={e => {
                                      const newLines = [...homeConfig.lines];
                                      newLines[index].imageUrl = e.target.value;
                                      setHomeConfig({ ...homeConfig, lines: newLines });
                                    }}
                                    className="flex-1 bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                                  />
                                  <div className="relative">
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={e => handleHomeMediaUpload(e, 'lines', (url) => {
                                        const newLines = [...homeConfig.lines];
                                        newLines[index].imageUrl = url;
                                        setHomeConfig({ ...homeConfig, lines: newLines });
                                      })}
                                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                                    />
                                    <button className="px-4 py-2.5 bg-slate-200 hover:bg-slate-350 text-slate-700 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2">
                                      <Upload size={14} /> Upload
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="pt-6 border-t border-slate-100 flex justify-end">
                          <button
                            onClick={() => handleSaveHomeSection('Linhas de Produtos')}
                            className="px-6 py-3 bg-[#002b5c] hover:bg-[#001f42] text-white rounded-xl font-bold uppercase text-[10px] tracking-widest transition-all active:scale-95 shadow-md flex items-center gap-2"
                          >
                            <Save size={14} /> Salvar Seção: Linhas de Produtos
                          </button>
                        </div>
                      </div>
                    )}

                    {/* SUB-TAB: VÍDEOS PUBLICITÁRIOS */}
                    {activeHomeSubTab === 'videos' && (
                      <div className="space-y-6">
                        <h4 className="text-lg font-black uppercase text-slate-800 tracking-wider border-b border-slate-100 pb-4">Vídeo Publicitário</h4>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Título da Seção de Vídeo</label>
                            <input
                              value={homeConfig?.videoSection?.title || ''}
                              onChange={e => setHomeConfig({
                                ...homeConfig,
                                videoSection: { ...homeConfig.videoSection, title: e.target.value }
                              })}
                              className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Headline / Frase de Impacto</label>
                            <input
                              value={homeConfig?.videoSection?.headline || ''}
                              onChange={e => setHomeConfig({
                                ...homeConfig,
                                videoSection: { ...homeConfig.videoSection, headline: e.target.value }
                              })}
                              className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                            />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Texto Explicativo</label>
                          <textarea
                            value={homeConfig?.videoSection?.description || ''}
                            onChange={e => setHomeConfig({
                              ...homeConfig,
                              videoSection: { ...homeConfig.videoSection, description: e.target.value }
                            })}
                            rows={3}
                            className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-medium"
                          />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">URL do Vídeo Principal (YouTube Embed ou Link)</label>
                            <input
                              value={homeConfig?.videoSection?.youtubeUrl || ''}
                              onChange={e => setHomeConfig({
                                ...homeConfig,
                                videoSection: { ...homeConfig.videoSection, youtubeUrl: e.target.value }
                              })}
                              className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Upload Vídeo MP4 (Link Direto Opcional)</label>
                            <input
                              value={homeConfig?.videoSection?.mp4Url || ''}
                              onChange={e => setHomeConfig({
                                ...homeConfig,
                                videoSection: { ...homeConfig.videoSection, mp4Url: e.target.value }
                              })}
                              className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                            />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">Imagem de Capa (Thumbnail)</label>
                          <div className="flex gap-4 items-center">
                            <img src={homeConfig?.videoSection?.thumbnailUrl} className="w-24 h-14 object-cover rounded border" />
                            <input
                              type="text"
                              value={homeConfig?.videoSection?.thumbnailUrl || ''}
                              onChange={e => setHomeConfig({
                                ...homeConfig,
                                videoSection: { ...homeConfig.videoSection, thumbnailUrl: e.target.value }
                              })}
                              className="flex-1 bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                            />
                            <div className="relative">
                              <input
                                type="file"
                                accept="image/*"
                                onChange={e => handleHomeMediaUpload(e, 'video', (url) => {
                                  setHomeConfig({
                                    ...homeConfig,
                                    videoSection: { ...homeConfig.videoSection, thumbnailUrl: url }
                                  });
                                })}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              />
                              <button className="px-4 py-2.5 bg-slate-200 hover:bg-slate-350 text-slate-700 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2">
                                <Upload size={14} /> Upload
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Abas associadas ao vídeo */}
                        <div className="space-y-4 pt-4 border-t border-slate-100">
                          <div className="flex justify-between items-center">
                            <h5 className="text-sm font-black uppercase text-slate-700 tracking-wide">Abas / Segmentos de Vídeo</h5>
                            <button
                              onClick={() => {
                                const newTabs = [...(homeConfig?.videoSection?.tabs || [])];
                                newTabs.push({ name: 'Nova Aba', videoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ' });
                                setHomeConfig({
                                  ...homeConfig,
                                  videoSection: { ...homeConfig.videoSection, tabs: newTabs }
                                });
                              }}
                              className="px-3 py-1.5 bg-indigo-50 text-indigo-600 rounded-lg text-[9px] font-black uppercase tracking-widest hover:bg-indigo-100"
                            >
                              + Add Aba
                            </button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {homeConfig?.videoSection?.tabs.map((tab: any, tIdx: number) => (
                              <div key={tIdx} className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 relative">
                                <button
                                  onClick={() => {
                                    const newTabs = homeConfig.videoSection.tabs.filter((_: any, idx: number) => idx !== tIdx);
                                    setHomeConfig({
                                      ...homeConfig,
                                      videoSection: { ...homeConfig.videoSection, tabs: newTabs }
                                    });
                                  }}
                                  className="absolute top-2 right-2 text-red-500 hover:bg-red-50 p-1 rounded"
                                >
                                  <Trash2 size={12} />
                                </button>
                                <div className="space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400">Nome do Segmento</label>
                                  <input
                                    value={tab.name}
                                    onChange={e => {
                                      const newTabs = [...homeConfig.videoSection.tabs];
                                      newTabs[tIdx].name = e.target.value;
                                      setHomeConfig({
                                        ...homeConfig,
                                        videoSection: { ...homeConfig.videoSection, tabs: newTabs }
                                      });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-lg text-xs font-bold"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400">URL do Vídeo no YouTube (Embed)</label>
                                  <input
                                    value={tab.videoUrl}
                                    onChange={e => {
                                      const newTabs = [...homeConfig.videoSection.tabs];
                                      newTabs[tIdx].videoUrl = e.target.value;
                                      setHomeConfig({
                                        ...homeConfig,
                                        videoSection: { ...homeConfig.videoSection, tabs: newTabs }
                                      });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-lg text-xs font-bold"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="pt-6 border-t border-slate-100 flex justify-end">
                          <button
                            onClick={() => handleSaveHomeSection('Vídeo Publicitário')}
                            className="px-6 py-3 bg-[#002b5c] hover:bg-[#001f42] text-white rounded-xl font-bold uppercase text-[10px] tracking-widest transition-all active:scale-95 shadow-md flex items-center gap-2"
                          >
                            <Save size={14} /> Salvar Seção: Vídeo Publicitário
                          </button>
                        </div>
                      </div>
                    )}

                    {/* SUB-TAB: AMBIENTES DE USO */}
                    {activeHomeSubTab === 'ambientes' && (
                      <div className="space-y-6">
                        <div className="flex justify-between items-center border-b border-slate-100 pb-4">
                          <h4 className="text-lg font-black uppercase text-slate-800 tracking-wider">Ambientes de Uso</h4>
                          <button
                            onClick={() => {
                              const newItems = [...(homeConfig?.environments?.items || [])];
                              newItems.push({
                                id: String(Date.now()),
                                name: 'Novo Ambiente',
                                imageUrl: '',
                                description: ''
                              });
                              setHomeConfig({
                                ...homeConfig,
                                environments: { ...homeConfig.environments, items: newItems }
                              });
                            }}
                            className="px-4 py-2 bg-indigo-50 text-indigo-600 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-indigo-100 flex items-center gap-1.5"
                          >
                            <Plus size={14} /> Adicionar Ambiente
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                          {homeConfig?.environments?.items.map((env: any, index: number) => (
                            <div key={env.id} className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3 relative">
                              <button
                                onClick={() => {
                                  if (confirm('Excluir ambiente?')) {
                                    const newItems = homeConfig.environments.items.filter((i: any) => i.id !== env.id);
                                    setHomeConfig({
                                      ...homeConfig,
                                      environments: { ...homeConfig.environments, items: newItems }
                                    });
                                  }
                                }}
                                className="absolute top-2 right-2 text-red-500 hover:bg-red-50 p-1 rounded"
                              >
                                <Trash2 size={14} />
                              </button>

                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400">Nome do Ambiente</label>
                                <input
                                  value={env.name}
                                  onChange={e => {
                                    const newItems = [...homeConfig.environments.items];
                                    newItems[index].name = e.target.value;
                                    setHomeConfig({
                                      ...homeConfig,
                                      environments: { ...homeConfig.environments, items: newItems }
                                    });
                                  }}
                                  className="w-full bg-white border border-slate-200 px-3 py-2 rounded-lg text-xs font-bold"
                                />
                              </div>

                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400">Foto Redonda</label>
                                <div className="flex gap-2 items-center">
                                  <img src={env.imageUrl} className="w-10 h-10 rounded-full border object-cover" />
                                  <input
                                    type="text"
                                    value={env.imageUrl}
                                    onChange={e => {
                                      const newItems = [...homeConfig.environments.items];
                                      newItems[index].imageUrl = e.target.value;
                                      setHomeConfig({
                                        ...homeConfig,
                                        environments: { ...homeConfig.environments, items: newItems }
                                      });
                                    }}
                                    className="flex-1 bg-white border border-slate-200 px-2 py-1 rounded text-[10px] font-medium"
                                  />
                                  <div className="relative">
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={e => handleHomeMediaUpload(e, 'env', (url) => {
                                        const newItems = [...homeConfig.environments.items];
                                        newItems[index].imageUrl = url;
                                        setHomeConfig({
                                          ...homeConfig,
                                          environments: { ...homeConfig.environments, items: newItems }
                                        });
                                      })}
                                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                                    />
                                    <button className="px-2 py-1.5 bg-slate-200 hover:bg-slate-350 text-slate-700 rounded-lg text-[9px] font-black uppercase tracking-wider">
                                      Upload
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="pt-6 border-t border-slate-100 flex justify-end">
                          <button
                            onClick={() => handleSaveHomeSection('Ambientes de Uso')}
                            className="px-6 py-3 bg-[#002b5c] hover:bg-[#001f42] text-white rounded-xl font-bold uppercase text-[10px] tracking-widest transition-all active:scale-95 shadow-md flex items-center gap-2"
                          >
                            <Save size={14} /> Salvar Seção: Ambientes de Uso
                          </button>
                        </div>
                      </div>
                    )}

                    {/* SUB-TAB: BENEFÍCIOS */}
                    {activeHomeSubTab === 'beneficios' && (
                      <div className="space-y-6">
                        <h4 className="text-lg font-black uppercase text-slate-800 tracking-wider border-b border-slate-100 pb-4">Benefícios "Por que Onbio?"</h4>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {homeConfig?.benefits?.items.map((benefit: any, index: number) => (
                            <div key={benefit.id} className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                              <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400">Título</label>
                                  <input
                                    value={benefit.title}
                                    onChange={e => {
                                      const newItems = [...homeConfig.benefits.items];
                                      newItems[index].title = e.target.value;
                                      setHomeConfig({
                                        ...homeConfig,
                                        benefits: { ...homeConfig.benefits, items: newItems }
                                      });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-lg text-xs font-bold"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 font-bold block">Ícone</label>
                                  <select
                                    value={benefit.icon}
                                    onChange={e => {
                                      const newItems = [...homeConfig.benefits.items];
                                      newItems[index].icon = e.target.value;
                                      setHomeConfig({
                                        ...homeConfig,
                                        benefits: { ...homeConfig.benefits, items: newItems }
                                      });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-lg text-xs font-bold"
                                  >
                                    <option value="Shield">Bactericida (Shield)</option>
                                    <option value="Leaf">Biodegradável (Leaf)</option>
                                    <option value="Zap">Concentrado (Zap)</option>
                                    <option value="CheckSquare">Registro (CheckSquare)</option>
                                    <option value="Droplet">Alto Rendimento (Droplet)</option>
                                    <option value="Clock">Praticidade (Clock)</option>
                                    <option value="DollarSign">Economia (DollarSign)</option>
                                    <option value="Heart">Bem-estar (Heart)</option>
                                  </select>
                                </div>
                              </div>

                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400">Descrição Curta</label>
                                <input
                                  value={benefit.description}
                                  onChange={e => {
                                    const newItems = [...homeConfig.benefits.items];
                                    newItems[index].description = e.target.value;
                                    setHomeConfig({
                                      ...homeConfig,
                                      benefits: { ...homeConfig.benefits, items: newItems }
                                    });
                                  }}
                                  className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-lg text-xs font-medium"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="pt-6 border-t border-slate-100 flex justify-end">
                          <button
                            onClick={() => handleSaveHomeSection('Benefícios rápidos')}
                            className="px-6 py-3 bg-[#002b5c] hover:bg-[#001f42] text-white rounded-xl font-bold uppercase text-[10px] tracking-widest transition-all active:scale-95 shadow-md flex items-center gap-2"
                          >
                            <Save size={14} /> Salvar Seção: Benefícios
                          </button>
                        </div>
                      </div>
                    )}

                    {/* SUB-TAB: PROGRAMA DE AFILIADOS */}
                    {activeHomeSubTab === 'afiliados' && (
                      <div className="space-y-6">
                        <h4 className="text-lg font-black uppercase text-slate-800 tracking-wider border-b border-slate-100 pb-4">Programa de Afiliados</h4>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Título Principal</label>
                            <input
                              value={homeConfig?.affiliate?.title || ''}
                              onChange={e => setHomeConfig({
                                ...homeConfig,
                                affiliate: { ...homeConfig.affiliate, title: e.target.value }
                              })}
                              className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Subtítulo explicativo</label>
                            <input
                              value={homeConfig?.affiliate?.subtitle || ''}
                              onChange={e => setHomeConfig({
                                ...homeConfig,
                                affiliate: { ...homeConfig.affiliate, subtitle: e.target.value }
                              })}
                              className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Texto do Botão</label>
                            <input
                              value={homeConfig?.affiliate?.buttonText || ''}
                              onChange={e => setHomeConfig({
                                ...homeConfig,
                                affiliate: { ...homeConfig.affiliate, buttonText: e.target.value }
                              })}
                              className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Link do Botão</label>
                            <input
                              value={homeConfig?.affiliate?.buttonLink || ''}
                              onChange={e => setHomeConfig({
                                ...homeConfig,
                                affiliate: { ...homeConfig.affiliate, buttonLink: e.target.value }
                              })}
                              className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                            />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">Foto do Afiliado Destaque (Recomendado WebP 600x400px)</label>
                          <div className="flex gap-4 items-center">
                            <img src={homeConfig?.affiliate?.imageUrl} className="w-24 h-16 object-cover rounded border" />
                            <input
                              type="text"
                              value={homeConfig?.affiliate?.imageUrl || ''}
                              onChange={e => setHomeConfig({
                                ...homeConfig,
                                affiliate: { ...homeConfig.affiliate, imageUrl: e.target.value }
                              })}
                              className="flex-1 bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold"
                            />
                            <div className="relative">
                              <input
                                type="file"
                                accept="image/*"
                                onChange={e => handleHomeMediaUpload(e, 'affiliate', (url) => {
                                  setHomeConfig({
                                    ...homeConfig,
                                    affiliate: { ...homeConfig.affiliate, imageUrl: url }
                                  });
                                })}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              />
                              <button className="px-4 py-2.5 bg-slate-200 hover:bg-slate-350 text-slate-700 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2">
                                <Upload size={14} /> Upload
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Benefícios da afiliação */}
                        <div className="space-y-4 pt-4 border-t border-slate-100">
                          <h5 className="text-sm font-black uppercase text-slate-700 tracking-wide">Benefícios da Afiliação (Até 4 itens)</h5>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {homeConfig?.affiliate?.benefits.map((b: any, bIdx: number) => (
                              <div key={bIdx} className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                                <div className="grid grid-cols-2 gap-2">
                                  <div className="space-y-1">
                                    <label className="text-[8px] font-black uppercase text-slate-400">Título Rápido</label>
                                    <input
                                      value={b.title}
                                      onChange={e => {
                                        const newBenefits = [...homeConfig.affiliate.benefits];
                                        newBenefits[bIdx].title = e.target.value;
                                        setHomeConfig({
                                          ...homeConfig,
                                          affiliate: { ...homeConfig.affiliate, benefits: newBenefits }
                                        });
                                      }}
                                      className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-lg text-xs font-bold"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <label className="text-[8px] font-black uppercase text-slate-400">Ícone</label>
                                    <select
                                      value={b.icon}
                                      onChange={e => {
                                        const newBenefits = [...homeConfig.affiliate.benefits];
                                        newBenefits[bIdx].icon = e.target.value;
                                        setHomeConfig({
                                          ...homeConfig,
                                          affiliate: { ...homeConfig.affiliate, benefits: newBenefits }
                                        });
                                      }}
                                      className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-lg text-xs font-bold"
                                    >
                                      <option value="DollarSign">Comissão (DollarSign)</option>
                                      <option value="BookOpen">Material Apoio (BookOpen)</option>
                                      <option value="Headphones">Suporte (Headphones)</option>
                                      <option value="Users">Consultores (Users)</option>
                                    </select>
                                  </div>
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400">Subtítulo</label>
                                  <input
                                    value={b.description}
                                    onChange={e => {
                                      const newBenefits = [...homeConfig.affiliate.benefits];
                                      newBenefits[bIdx].description = e.target.value;
                                      setHomeConfig({
                                        ...homeConfig,
                                        affiliate: { ...homeConfig.affiliate, benefits: newBenefits }
                                      });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-lg text-xs font-medium"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="pt-6 border-t border-slate-100 flex justify-end">
                          <button
                            onClick={() => handleSaveHomeSection('Programa Afiliados')}
                            className="px-6 py-3 bg-[#002b5c] hover:bg-[#001f42] text-white rounded-xl font-bold uppercase text-[10px] tracking-widest transition-all active:scale-95 shadow-md flex items-center gap-2"
                          >
                            <Save size={14} /> Salvar Seção: Programa Afiliados
                          </button>
                        </div>
                      </div>
                    )}

                    {/* SUB-TAB: CONTROLE DE VERSÕES */}
                    {activeHomeSubTab === 'versoes' && (
                      <div className="space-y-6">
                        <h4 className="text-lg font-black uppercase text-slate-800 tracking-wider border-b border-slate-100 pb-4">Controle de Versão da Home</h4>
                        <div className="space-y-4">
                          {homeVersions.map((v: any) => (
                            <div key={v.id} className={`p-5 rounded-2xl border ${v.is_active ? 'border-indigo-200 bg-indigo-50/20' : 'border-slate-200'} flex justify-between items-center`}>
                              <div>
                                <div className="flex items-center gap-3">
                                  <h5 className="font-black text-slate-800 text-sm">{v.name}</h5>
                                  {v.is_active && (
                                    <span className="bg-indigo-600 text-white font-black uppercase text-[8px] tracking-widest px-2 py-0.5 rounded-md">Ativo</span>
                                  )}
                                </div>
                                <p className="text-[10px] text-slate-400 font-bold uppercase mt-1">Salvo em {new Date(v.created_at).toLocaleString('pt-BR')}</p>
                              </div>
                              <div className="flex gap-2">
                                {!v.is_active && (
                                  <button
                                    onClick={() => handleActivateHomeVersion(v.id)}
                                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-750 text-white text-[10px] font-black uppercase tracking-wider rounded-lg transition-all"
                                  >
                                    Ativar
                                  </button>
                                )}
                                <button
                                  onClick={() => {
                                    setHomeConfig(v.config);
                                    alert('Versão carregada no editor!');
                                  }}
                                  className="px-3 py-1.5 bg-slate-200 hover:bg-slate-350 text-slate-700 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all"
                                >
                                  Editar
                                </button>
                                <button
                                  onClick={() => handleDeleteHomeVersion(v.id)}
                                  className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'analytics' && (
            <div className="animate-in fade-in duration-300">
              <AdminAnalytics />
            </div>
          )}

          {activeTab === 'campaigns' && (
            <div className="animate-in fade-in duration-300">
              <AdminCampaigns products={products} coupons={coupons} categories={categories} />
            </div>
          )}

          {activeTab === 'performance' && (
            <PerformanceTab
              users={users}
              rules={rules}
              onUpdateRules={onUpdateRules}
              onUpdateUser={onUpdateUser}
              commissions={commissions}
              onUpdateCommission={onUpdateCommission}
            />
          )}
        </div>
      </main>
    </div>
  );
};

export default AdminView;


