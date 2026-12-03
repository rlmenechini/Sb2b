

import React, { useState, useMemo, lazy, Suspense } from 'react';
const AdminProducts = lazy(() => import('./admin/AdminProducts'));
const AdminUsers = lazy(() => import('./admin/AdminUsers'));
const AdminOrders = lazy(() => import('./admin/AdminOrders'));
const AdminWithdrawals = lazy(() => import('./admin/AdminWithdrawals'));
const AdminCoupons = lazy(() => import('./admin/AdminCoupons'));
const AdminCategories = lazy(() => import('./admin/AdminCategories'));
const AdminTestimonials = lazy(() => import('./admin/AdminTestimonials'));
const AdminReports = lazy(() => import('./admin/AdminReports'));
const AdminPaymentQueue = lazy(() => import('./admin/AdminPaymentQueue'));
import { formatCurrency, maskCPF, maskPhone, maskCEP } from '../src/utils/formatters';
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
  Bell, MessageCircle, Target, PlayCircle, ToggleLeft, ToggleRight, ChevronUp, Pencil, BarChart3
} from 'lucide-react';
import { calculateFreight, emitShippingLabel, syncTrackingInfo } from '../src/services/superfrete';
import { syncBlingInvoices, syncBlingStock } from '../src/services/bling';
import { supabase } from '../src/lib/supabase';
import { useTenant } from '../src/contexts/TenantContext';
import { compressImage } from '../src/utils/imageUtils';
import { Alert } from '../components/Alert';
import { contractService } from '../src/services/contractService';
import { DEFAULT_HOME_COMERCIAL_CONFIG, HomeComercialConfig, HomeSectionKey } from './HomeComercialView';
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
  withdrawals?: any[];
  onUpdateWithdrawal?: (id: string, status: any) => void;
  onUpdateCategory?: (id: string, category: any) => void;
  onDeleteCategory?: (id: string) => void;
  onUpdateCoupon?: (id: string, coupon: any) => void;
  onDeleteCoupon?: (id: string) => void;
  onUpdateTestimonial?: (id: string, testimonial: any) => void;
  onDeleteTestimonial?: (id: string) => void;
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
  onOrderAffiliateAssigned?: (orderId: string, affiliateId: string, managerId?: string, commissions?: Commission[]) => void;
  paymentConfig: PaymentConfig;
  onUpdatePaymentConfig: (config: PaymentConfig) => void;
  onDeleteUser?: (id: string, skipConfirm?: boolean) => void | Promise<void>;
  onLoadUsers?: () => void;
  blingConfig: BlingConfig;
  onUpdateBlingConfig: (config: BlingConfig) => void;
  blingQueue: BlingOrderQueue[];
  onRefreshBlingQueue: () => void;
  onReprocessBlingOrder: (id: string) => void;
  onForceSyncBling: () => void;
  currentUser: User | null;
  onWithdrawalRequest: (req: WithdrawalRequest) => Promise<void>;
  onRefreshProducts?: () => void;
  totalOrdersCount?: number;
  isLoadingOrdersPage?: boolean;
  onLoadOrdersPage?: (page: number, pageSize?: number) => Promise<string[]>;
  onLoadAllOrders?: () => Promise<void>;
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
  withdrawalRequests, onApproveWithdrawal, onRejectWithdrawal, logisticsConfig, onUpdateLogistics, onUpdateOrder, onOrderAffiliateAssigned,
  paymentConfig, onUpdatePaymentConfig, onDeleteUser, onLoadUsers,
  blingConfig, onUpdateBlingConfig, blingQueue, onRefreshBlingQueue,
  onReprocessBlingOrder, onForceSyncBling,
  currentUser, onWithdrawalRequest, campaigns, withdrawals = [], onUpdateWithdrawal = () => {}, onUpdateCategory = () => {}, onDeleteCategory = () => {}, onUpdateCoupon = () => {}, onDeleteCoupon = () => {}, onUpdateTestimonial = () => {}, onDeleteTestimonial = () => {},
  onRefreshProducts, totalOrdersCount, isLoadingOrdersPage, onLoadOrdersPage, onLoadAllOrders
}) => {
  const { isModuleEnabled, tenantId } = useTenant();
  const [activeTab, setActiveTab] = useState<'orders' | 'payment-queue' | 'products' | 'categories' | 'users' | 'config' | 'payments' | 'coupons' | 'testimonials' | 'affiliations' | 'withdrawals' | 'bling' | 'finance' | 'contracts' | 'home-comercial' | 'analytics' | 'campaigns' | 'performance' | 'reports' | 'reports-products' | 'reports-finance'>('orders');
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

  const HOME_SECTIONS_META: { tab: string; key: HomeSectionKey; label: string; desc: string }[] = [
    { tab: 'banners', key: 'hero', label: '1. Hero & Banners', desc: 'Slider principal de destaque no topo da Home V2' },
    { tab: 'sobre', key: 'about', label: '2. Sobre a Empresa', desc: 'Bloco institucional com imagem/banner e link' },
    { tab: 'linhas', key: 'lines', label: '3. Linhas de Produtos', desc: 'Grade de categorias e linhas comerciais' },
    { tab: 'videos', key: 'videoSection', label: '4. Vídeo Publicitário', desc: 'Seção Em Ação com vídeos demonstrativos' },
    { tab: 'ambientes', key: 'environments', label: '5. Ambientes de Uso', desc: 'Seção Onde Usar com aplicações dos produtos' },
    { tab: 'beneficios', key: 'benefits', label: '6. Benefícios Rápidos', desc: 'Seção Por que nos escolher com diferenciais' },
    { tab: 'depoimentos', key: 'testimonials', label: '7. Depoimentos', desc: 'Carrossel de avaliações aprovadas de clientes' },
    { tab: 'afiliados', key: 'affiliate', label: '8. Programa Afiliados', desc: 'Chamada comercial Seja um Afiliado no rodapé' },
  ];

  const isHomeSectionEnabled = (key: HomeSectionKey) => homeConfig?.sectionsEnabled?.[key] !== false;

  const handleToggleHomeSection = async (sectionKey: HomeSectionKey, sectionLabel: string) => {
    const currentlyEnabled = isHomeSectionEnabled(sectionKey);
    const nextEnabled = !currentlyEnabled;
    const nextConfig: HomeComercialConfig = {
      ...homeConfig,
      sectionsEnabled: {
        ...(DEFAULT_HOME_COMERCIAL_CONFIG.sectionsEnabled || {}),
        ...(homeConfig?.sectionsEnabled || {}),
        [sectionKey]: nextEnabled,
      },
    };
    setHomeConfig(nextConfig);

    try {
      const activeVersion = homeVersions.find((v: any) => v.is_active) || homeVersions[0];
      if (activeVersion) {
        const { error } = await supabase
          .from('home_comercial_versions')
          .update({ config: nextConfig })
          .eq('id', activeVersion.id);
        if (error) throw error;
        setHomeVersions((prev: any[]) => prev.map((v: any) => v.id === activeVersion.id ? { ...v, config: nextConfig } : v));
      } else {
        const { data: { user: authUser } } = await supabase.auth.getUser();
        const rawAuthId = authUser?.id || currentUser?.auth_id || null;
        const isValidUuid = (uuid: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid);
        const finalAuthId = rawAuthId && isValidUuid(rawAuthId) ? rawAuthId : null;
        const { data: inserted, error } = await supabase
          .from('home_comercial_versions')
          .insert({
            name: 'Versão Inicial Autosalva',
            config: nextConfig,
            is_active: true,
            created_by: finalAuthId
          })
          .select()
          .single();
        if (error) throw error;
        if (inserted) setHomeVersions([inserted]);
      }

      setSuccessMessage(
        nextEnabled
          ? `Seção "${sectionLabel}" habilitada na Home V2.`
          : `Seção "${sectionLabel}" desabilitada — oculta e página remodelada automaticamente.`
      );
      setTimeout(() => setSuccessMessage(null), 3500);
    } catch (err: any) {
      console.error('Erro ao alternar visibilidade da seção:', err);
      setHomeConfig(homeConfig);
      setErrorMessage('Erro ao salvar visibilidade da seção: ' + (err?.message || 'tente novamente'));
      setTimeout(() => setErrorMessage(null), 4000);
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
          .from('SB2B-images')
          .upload(`home-comercial/${pathPrefix}/${fileName}`, file, { contentType: file.type });
        if (error) throw error;
        const { data: { publicUrl } } = supabase.storage
          .from('SB2B-images')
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
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'RELEASED' | 'BLOCKED'>('PENDING');
  const [dateFilterStart, setDateFilterStart] = useState<string>('');
  const [dateFilterEnd, setDateFilterEnd] = useState<string>('');
  // Estados para Usuários
  const [showDeletionRequests, setShowDeletionRequests] = useState(false);
  const [userManagerFilter, setUserManagerFilter] = useState('ALL');

  // Estados para Usuários
  const [withdrawalCycleFilter, setWithdrawalCycleFilter] = useState<'ALL' | '15' | '30'>('ALL');

  // Novos filtros para Comissões
  const [commissionAffiliateSearch, setCommissionAffiliateSearch] = useState('');
  const [commissionManagerFilter, setCommissionManagerFilter] = useState('ALL');
  const [commissionMonthFilter, setCommissionMonthFilter] = useState('');

  // Estados para Paginação
  const ITEMS_PER_PAGE = 10;
  const [commissionsPage, setCommissionsPage] = useState(1);
  const [commissionSortKey, setCommissionSortKey] = useState<'name' | 'totalSales' | 'actualPending' | 'availableBalance' | 'nextReleaseDate'>('availableBalance');
  const [commissionSortDir, setCommissionSortDir] = useState<'asc' | 'desc'>('desc');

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
  React.useEffect(() => { setCommissionsPage(1); }, [statusFilter, dateFilterStart, dateFilterEnd, commissionAffiliateSearch, commissionManagerFilter, commissionMonthFilter]);
  React.useEffect(() => { setOrdersPage(1); }, [orderSearchTerm, orderStatusFilter, orderDateStart, orderDateEnd, orderMonthFilter]);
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
  const [additionalShippingDaysStr, setAdditionalShippingDaysStr] = useState((rules.ADDITIONAL_SHIPPING_DAYS ?? 2).toString());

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
    setAdditionalShippingDaysStr((rules.ADDITIONAL_SHIPPING_DAYS ?? 2).toString());
  }, [rules]);

  // Estado Sanfona (Accordion) das Configurações Gerais
  const [openConfigSections, setOpenConfigSections] = React.useState<Record<string, boolean>>({
    branding: true,
    rules: true,
    goals: false,
    whatsappConfig: false,
    whatsappRules: false,
    whatsappHistory: false,
    superfrete: false,
    mercadopago: false,
  });

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoUrlInput, setLogoUrlInput] = useState(customization.logo || '');

  React.useEffect(() => {
    setLogoUrlInput(customization.logo || '');
  }, [customization.logo]);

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
  const [isSyncingBlingInvoices, setIsSyncingBlingInvoices] = useState(false);
  const [isSyncingBlingStock, setIsSyncingBlingStock] = useState(false);

  const handleSyncBlingStock = async () => {
    setIsSyncingBlingStock(true);
    try {
      const res = await syncBlingStock();
      if (res.message && res.skusChecked === 0) {
        setErrorMessage(res.message);
        setTimeout(() => setErrorMessage(null), 5000);
      } else {
        setSuccessMessage(
          `Estoque Bling (Saldo Virtual): ${res.skusChecked} SKU(s) verificado(s), ${res.productsUpdated} produto(s) atualizado(s), ${res.unchanged} sem alteração${res.notFoundInBling > 0 ? `, ${res.notFoundInBling} não encontrado(s) no Bling` : ''}.`
        );
        setTimeout(() => setSuccessMessage(null), 7000);
        if (onRefreshProducts && res.productsUpdated > 0) {
          onRefreshProducts();
        }
      }
    } catch (err: any) {
      setErrorMessage(`Erro ao sincronizar estoque Bling: ${err?.message || 'verifique se bling-sync-stock está publicada.'}`);
      setTimeout(() => setErrorMessage(null), 6000);
    } finally {
      setIsSyncingBlingStock(false);
    }
  };

  const handleSyncBlingInvoices = async () => {
    setIsSyncingBlingInvoices(true);
    try {
      const res = await syncBlingInvoices();
      if (res.message && res.checked === 0) {
        setErrorMessage(res.message);
        setTimeout(() => setErrorMessage(null), 5000);
      } else {
        setSuccessMessage(
          `NF-e Bling: ${res.checked} pedidos verificados, ${res.updated} nota(s) importada(s), ${res.waiting} aguardando emissão.`
        );
        setTimeout(() => setSuccessMessage(null), 6000);
        if (res.updated > 0 && onLoadOrdersPage) onLoadOrdersPage(1);
      }
    } catch (err: any) {
      setErrorMessage(`Erro ao buscar NF-e no Bling: ${err?.message || 'verifique se bling-sync-invoices está publicada.'}`);
      setTimeout(() => setErrorMessage(null), 6000);
    } finally {
      setIsSyncingBlingInvoices(false);
    }
  };
  const [tempBling, setTempBling] = useState<BlingConfig>(blingConfig);
  React.useEffect(() => {
    setTempBling(blingConfig);
  }, [blingConfig]);

  // Carregar usuários quando a aba Usuários, Saque Plataforma ou Relatórios for aberta
  React.useEffect(() => {
    if (['users', 'finance', 'reports', 'reports-products', 'reports-finance'].includes(activeTab) && onLoadUsers) {
      onLoadUsers();
    }
  }, [activeTab, onLoadUsers]);

  // Carregar todos os pedidos sob demanda apenas ao abrir abas que consolidam relatórios/KPIs globais
  React.useEffect(() => {
    const FULL_ORDERS_TABS = ['reports', 'reports-products', 'reports-finance', 'analytics', 'performance', 'finance', 'users', 'affiliations'];
    if (FULL_ORDERS_TABS.includes(activeTab) && onLoadAllOrders) {
      onLoadAllOrders();
    }
  }, [activeTab, onLoadAllOrders]);

  const adminUserIds = useMemo(() => {
    const ids = new Set(
      (users || [])
        .filter(u => u.role === UserRole.ADMIN || u.role === 'ADMIN' || u.role === UserRole.SUPER_ADMIN || u.role === 'SUPER_ADMIN')
        .map(u => u.id)
    );
    if (currentUser?.id) ids.add(currentUser.id);
    return ids;
  }, [users, currentUser]);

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

    // Withdrawals by Admin (saques realizados por qualquer administrador da plataforma)
    const adminWithdrawals = safeWithdrawals.filter(w => w && (adminUserIds.has(w.userId) || w.userId === currentUser?.id));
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
  }, [orders, withdrawalRequests, currentUser, adminUserIds]);

  const [platformBillingSummary, setPlatformBillingSummary] = useState<any | null>(null);
  const [loadingPlatformBilling, setLoadingPlatformBilling] = useState(false);
  const [generatingPlatformBilling, setGeneratingPlatformBilling] = useState(false);
  const [platformBillingError, setPlatformBillingError] = useState<string | null>(null);
  const [platformBillingSuccess, setPlatformBillingSuccess] = useState<string | null>(null);
  const [platformPaymentAlert, setPlatformPaymentAlert] = useState<any | null>(null);
  const [copiedAlertPix, setCopiedAlertPix] = useState(false);

  const loadPlatformPaymentAlert = React.useCallback(async () => {
    try {
      const { data, error } = await supabase.rpc('get_tenant_platform_payment_alert', {
        p_tenant_id: tenantId || null,
      });
      if (!error && data) {
        setPlatformPaymentAlert(data);
      }
    } catch (err) {
      console.warn('[PlatformAlert] Falha ao verificar alerta de vencimento:', err);
    }
  }, [tenantId]);

  React.useEffect(() => {
    loadPlatformPaymentAlert();
  }, [loadPlatformPaymentAlert, activeTab]);

  const loadPlatformBillingSummary = React.useCallback(async () => {
    setLoadingPlatformBilling(true);
    setPlatformBillingError(null);
    try {
      const { data, error } = await supabase.rpc('get_tenant_platform_billing_summary', {
        p_tenant_id: tenantId || null,
      });
      if (error) throw error;
      setPlatformBillingSummary(data);
    } catch (err: any) {
      console.error('[SaquePlataforma] Erro ao carregar resumo:', err);
      setPlatformBillingError(err?.message || 'Erro ao carregar valores da plataforma.');
    } finally {
      setLoadingPlatformBilling(false);
    }
  }, [tenantId]);

  React.useEffect(() => {
    if (activeTab === 'finance') {
      loadPlatformBillingSummary();
    }
  }, [activeTab, loadPlatformBillingSummary]);

  const handleGeneratePlatformBillingNow = async () => {
    if (!platformBillingSummary?.tenantId) return;
    const dueStr = platformBillingSummary.nextDueDate
      ? new Date(platformBillingSummary.nextDueDate + 'T12:00:00').toLocaleDateString('pt-BR')
      : new Date().toLocaleDateString('pt-BR');
    const msg = [
      `Gerar registro em "Saques Parceiros" com os valores disponíveis a pagar para a plataforma?`,
      ``,
      `• % sobre Pedidos (> 7 dias CDC): R$ ${formatCurrency(platformBillingSummary.salesFeeAvailable || 0)}`,
      `• Custeio 1ªs Comissões (> 7 dias): R$ ${formatCurrency(platformBillingSummary.retentionFeeAvailable || 0)}`,
      `• Custo com Banco de Dados: R$ ${formatCurrency(platformBillingSummary.databaseCostAmount || 0)}`,
      `-----------------------------------------`,
      `TOTAL A PAGAR: R$ ${formatCurrency(platformBillingSummary.totalAvailableToPay || 0)}`,
      `Vencimento: ${dueStr}`,
    ].join('\n');
    if (!window.confirm(msg)) return;

    setGeneratingPlatformBilling(true);
    setPlatformBillingError(null);
    setPlatformBillingSuccess(null);
    try {
      const { data, error } = await supabase.rpc('generate_tenant_platform_billing', {
        p_tenant_id: platformBillingSummary.tenantId,
        p_force: true,
      });
      if (error) throw error;
      setPlatformBillingSuccess(
        `Cobrança de R$ ${formatCurrency((data as any)?.total_amount || 0)} lançada em Saques Parceiros!`
      );
      await loadPlatformBillingSummary();
    } catch (err: any) {
      setPlatformBillingError(err?.message || 'Erro ao gerar cobrança da plataforma.');
    } finally {
      setGeneratingPlatformBilling(false);
    }
  };

  const [showPlatformWithdrawModal, setShowPlatformWithdrawModal] = useState(false);
  const [isSubmittingWithdrawal, setIsSubmittingWithdrawal] = useState(false);
  const [withdrawalAmount, setWithdrawalAmount] = useState(0);
  const [withdrawalAmountStr, setWithdrawalAmountStr] = useState('');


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







  const [isSyncingTracking, setIsSyncingTracking] = useState(false);


  // Sincronização automática em segundo plano para todos os pedidos ativos com rastreio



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

  // Funções de Produto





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
          .from('SB2B-images')
          .upload(`testimonials/${fileName}`, compressedBlob, { contentType: 'image/webp' });

        if (error) throw error;

        const { data: { publicUrl } } = supabase.storage
          .from('SB2B-images')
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
  // Totais de comissões: "em aberto" = PENDING + RELEASED; "a pagar" = apenas PENDING
  const commissionTotals = useMemo(() => {
    const userMap = new Map<string, User>(users.map(u => [u.id, u] as [string, User]));
    const managerRoles = [UserRole.MANAGER];

    const openTotals = { affiliateTotal: 0, managerTotal: 0, grandTotal: 0 };
    const pendingTotals = { affiliateTotal: 0, managerTotal: 0, grandTotal: 0 };

    filteredCommissions.forEach(c => {
      const recipient = userMap.get(c.userId);
      const isOpen = c.status === 'PENDING' || c.status === 'RELEASED';
      const isPending = c.status === 'PENDING';

      if (isOpen) {
        if (managerRoles.includes(recipient?.role as UserRole)) {
          openTotals.managerTotal += c.amount;
        } else if (recipient?.role === UserRole.AFFILIATE) {
          openTotals.affiliateTotal += c.amount;
        }
        openTotals.grandTotal += c.amount;
      }

      if (isPending) {
        if (managerRoles.includes(recipient?.role as UserRole)) {
          pendingTotals.managerTotal += c.amount;
        } else if (recipient?.role === UserRole.AFFILIATE) {
          pendingTotals.affiliateTotal += c.amount;
        }
        pendingTotals.grandTotal += c.amount;
      }
    });

    return { openTotals, pendingTotals };
  }, [filteredCommissions, users]);

  // Filtragem de Pedidos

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
      if (field === 'logo') setUploadingLogo(true);
      try {
        // Logo: preserva transparência/SVG quando aplicável; demais formatos com compressão leve.
        const isSvgOrPng = file.type === 'image/svg+xml' || file.type === 'image/png';
        const uploadData = field === 'logo' && !isSvgOrPng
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
          .from('SB2B-images')
          .upload(`${pathPrefix}/${fileName}`, uploadData, { contentType: file.type || 'image/webp' });

        if (error) throw error;

        const { data: { publicUrl } } = supabase.storage
          .from('SB2B-images')
          .getPublicUrl(data.path);

        if (field === 'logo') {
          setLogoUrlInput(publicUrl);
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
      } finally {
        if (field === 'logo') setUploadingLogo(false);
        e.target.value = '';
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
            {isModuleEnabled('affiliates') && <SidebarItem id="affiliations" label="Afiliações" badge={affiliateRequests.length} icon={<UserPlus size={18} />} />}
            <SidebarItem id="users" label="Usuários" icon={<Users size={18} />} />
            {isModuleEnabled('affiliates') && <SidebarItem id="performance" label="Gestão de Performance" icon={<Target size={18} />} />}
            <SidebarItem id="products" label="Produtos" icon={<Package size={18} />} />
            <SidebarItem id="categories" label="Categorias" icon={<LayoutList size={18} />} />
          </nav>
        </div>

        {isModuleEnabled('affiliates') && (
          <div>
            <p className="text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1 ml-2">FINANCEIRO</p>
            <nav className="space-y-1">
              <SidebarItem id="withdrawals" label="Saques Parceiros" badge={withdrawalRequests.filter(r => r.status === 'PENDING').length} icon={<Wallet size={18} />} />
              <SidebarItem id="finance" label="Saque Plataforma" icon={<Banknote size={18} />} />
              <SidebarItem id="payments" label="Comissões" icon={<DollarSign size={18} />} />
            </nav>
          </div>
        )}

        <div>
          <p className="text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1 ml-2">MARKETING E VENDAS</p>
          <nav className="space-y-1">
            <SidebarItem id="analytics" label="Desempenho" icon={<Activity size={18} />} />
            {isModuleEnabled('campaigns') && <SidebarItem id="campaigns" label="Campanhas" icon={<Megaphone size={18} />} />}
            <SidebarItem id="coupons" label="Cupons" icon={<Ticket size={18} />} />
            <SidebarItem id="testimonials" label="Depoimentos" icon={<Star size={18} />} />
          </nav>
        </div>

        <div>
          <p className="text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1 ml-2">RELATÓRIOS</p>
          <nav className="space-y-1">
            <SidebarItem id="reports" label="Dashboard" icon={<BarChart3 size={18} />} />
            <SidebarItem id="reports-products" label="Vendas por Produto" icon={<Package size={18} />} />
            <SidebarItem id="reports-finance" label="Financeiro" icon={<DollarSign size={18} />} />
          </nav>
        </div>

        <div>
          <p className="text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1 ml-2">CONFIGURAÇÕES</p>
          <nav className="space-y-1">
            <SidebarItem id="config" label="Configurações Gerais" icon={<Settings size={18} />} />
            <SidebarItem id="home-comercial" label="Home Comercial V2" icon={<Layers size={18} />} />
            {isModuleEnabled('bling') && <SidebarItem id="bling" label="Integração Bling" badge={blingQueue.filter(q => q.status === 'error').length} icon={<Database size={18} />} />}
            {isModuleEnabled('contracts') && <SidebarItem id="contracts" label="Contratos" icon={<ShieldCheck size={18} />} />}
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
              <h1 className="text-xl sm:text-2xl font-black text-[#002b5c] tracking-tight">GCV - Gestão Central de Vendas</h1>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {/* Cards removidos do header global */}
          </div>
        </header>

        {/* Banner fixo de alerta de vencimento e risco de desativação da plataforma */}
        {platformPaymentAlert?.showAlert && (() => {
          const al = platformPaymentAlert;
          const isDeactivationRisk = al.stage === 'DEACTIVATION_RISK';
          const isOverdue = al.stage === 'OVERDUE';
          const isCritical = isDeactivationRisk || isOverdue;

          const containerStyle = isDeactivationRisk
            ? 'bg-red-950 border-red-700 text-white'
            : isOverdue
              ? 'bg-red-50 border-red-300 text-red-950'
              : 'bg-amber-50 border-amber-300 text-amber-950';

          const badgeStyle = isDeactivationRisk
            ? 'bg-red-600 text-white'
            : isOverdue
              ? 'bg-red-600 text-white'
              : 'bg-amber-600 text-white';

          const subTextStyle = isDeactivationRisk
            ? 'text-red-100'
            : isOverdue
              ? 'text-red-900'
              : 'text-amber-900';

          return (
            <div className={`rounded-2xl border-2 p-4 shadow-sm transition-all ${containerStyle}`}>
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${badgeStyle}`}>
                    <AlertTriangle size={20} />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest ${badgeStyle}`}>
                        {isDeactivationRisk
                          ? 'Risco Iminente de Desativação'
                          : isOverdue
                            ? 'Pagamento em Atraso'
                            : al.stage === 'DUE_TODAY'
                              ? 'Vence Hoje'
                              : 'Vencimento Próximo'}
                      </span>
                      <h4 className="text-sm font-black tracking-tight leading-snug">
                        {al.title}
                      </h4>
                    </div>

                    <p className={`text-xs font-semibold leading-relaxed ${subTextStyle}`}>
                      {al.message}{' '}
                      <strong className="underline underline-offset-2">{al.deactivationNotice}</strong>
                    </p>

                    {al.pixKey && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                        <span className={`font-bold ${isDeactivationRisk ? 'text-red-200' : 'text-slate-600'}`}>
                          PIX ({al.bankName || 'Plataforma'}):
                        </span>
                        <code className={`px-2 py-0.5 rounded font-mono font-bold ${isDeactivationRisk ? 'bg-black/40 text-amber-300' : 'bg-white border border-slate-200 text-black'}`}>
                          {al.pixKey}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(al.pixKey);
                            setCopiedAlertPix(true);
                            setTimeout(() => setCopiedAlertPix(false), 2000);
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase transition-colors ${
                            isDeactivationRisk
                              ? 'bg-white/15 hover:bg-white/25 text-white'
                              : 'bg-white hover:bg-slate-100 border border-slate-300 text-black'
                          }`}
                        >
                          {copiedAlertPix ? <><Check size={11} /> Copiado</> : <><Copy size={11} /> Copiar PIX</>}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('finance')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                      isDeactivationRisk
                        ? 'bg-white text-red-950 hover:bg-red-50'
                        : isCritical
                          ? 'bg-red-700 text-white hover:bg-red-800'
                          : 'bg-[#1d1d1f] text-white hover:bg-black'
                    }`}
                  >
                    <DollarSign size={14} /> Ver Saque Plataforma
                  </button>
                  {al.hasOpenWithdrawal && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('withdrawals')}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider border transition-all ${
                        isDeactivationRisk
                          ? 'bg-red-900/60 border-red-400/40 text-white hover:bg-red-800'
                          : 'bg-white border-slate-300 text-black hover:bg-slate-50'
                      }`}
                    >
                      <Wallet size={14} /> Saques Parceiros
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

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
            <Suspense fallback={<div className="flex justify-center p-8"><RefreshCw className="animate-spin text-[#002b5c]" size={32} /></div>}>
              <AdminOrders 
                orders={orders}
                products={products}
                users={users}
                logisticsConfig={logisticsConfig}
                affiliateRequests={affiliateRequests}
                customization={customization}
                campaigns={campaigns}
                commissions={commissions}
                onUpdateOrder={onUpdateOrder}
                onUpdateOrderStatus={onUpdateOrderStatus}
                onOrderAffiliateAssigned={onOrderAffiliateAssigned}
                onLoadUsers={onLoadUsers}
                totalOrdersCount={totalOrdersCount}
                isLoadingOrdersPage={isLoadingOrdersPage}
                onLoadOrdersPage={onLoadOrdersPage}
                onLoadAllOrders={onLoadAllOrders}
                setErrorMessage={setErrorMessage}
                setSuccessMessage={setSuccessMessage}
              />
            </Suspense>
          )}

          {activeTab === 'payment-queue' && (
            <Suspense fallback={<div className="flex justify-center p-8"><RefreshCw className="animate-spin text-[#002b5c]" size={32} /></div>}>
              <AdminPaymentQueue
                onShowAlert={(type, msg) => {
                  if (type === 'success') {
                    setSuccessMessage(msg);
                    setTimeout(() => setSuccessMessage(null), 5000);
                  } else {
                    setErrorMessage(msg);
                    setTimeout(() => setErrorMessage(null), 5000);
                  }
                }}
                onRefreshOrders={() => onLoadOrdersPage?.(1)}
              />
            </Suspense>
          )}

          {activeTab === 'users' && (
            <Suspense fallback={<div className="flex justify-center p-8"><RefreshCw className="animate-spin text-[#002b5c]" size={32} /></div>}>
              <AdminUsers 
                users={users}
                orders={orders}
                commissions={commissions}
                withdrawalRequests={withdrawals || []}
                onAddUser={onAddUser}
                onUpdateUser={onUpdateUser}
                onDeleteUser={onDeleteUser}
                onLoadUsers={onLoadUsers}
                totalOrdersCount={totalOrdersCount}
                isLoadingOrdersPage={isLoadingOrdersPage}
                onLoadOrdersPage={onLoadOrdersPage}
                onLoadAllOrders={onLoadAllOrders}
                setErrorMessage={setErrorMessage}
                setSuccessMessage={setSuccessMessage}
              />
            </Suspense>
          )}

          {/* Modal de Desativação com Transferência */}
          

          {activeTab === 'payments' && (
            <div className="space-y-4">
              {/* Cabeçalho do Módulo */}
              <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
                <div>
                  <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Controle de Comissões</h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Acompanhamento de saldo, repasses e faturamento de afiliados</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      // Monta todos os dados para CSV
                      const today = new Date();
                      const csvRows: string[][] = [['Afiliado', 'Função', 'Gestor', 'Total de Vendas', 'Comissões Pendentes', 'Disponível p/ Saque', 'Próxima Liberação']];
                      const userMapCsv = new Map<string, any>();
                      filteredCommissions.forEach(comm => {
                        if (!userMapCsv.has(comm.userId)) userMapCsv.set(comm.userId, { userId: comm.userId, myCommissions: [] });
                        userMapCsv.get(comm.userId).myCommissions.push(comm);
                      });
                      Array.from(userMapCsv.values()).forEach(userStats => {
                        const usr = users.find(u => u.id === userStats.userId);
                        const manager = usr?.managerId ? users.find(u => u.id === usr.managerId) : null;
                        const roleLabel = usr?.role === UserRole.MANAGER ? 'Gestora' : 'Afiliada';
                        const uniqueOrderIds = Array.from(new Set<string>(userStats.myCommissions.map((c: any) => c.orderId)));
                        const totalSales = uniqueOrderIds.reduce((acc: number, id: string) => {
                          const order = orders.find(o => o.id === id);
                          if (order && [OrderStatus.APPROVED, OrderStatus.LABEL_GENERATED, OrderStatus.PRINT_LABEL, OrderStatus.IN_TRANSIT, OrderStatus.DELIVERED, 'SHIPPED'].includes(order.status as any)) return acc + (order.total - (order.shippingCost || 0));
                          return acc;
                        }, 0);
                        const pendingComms = userStats.myCommissions.filter((c: any) => c.status === 'PENDING');
                        const actualPending = pendingComms.filter((c: any) => new Date(c.releaseDate) > today).reduce((acc: number, c: any) => acc + c.amount, 0);
                        const rawAvailable = pendingComms.filter((c: any) => new Date(c.releaseDate) <= today).reduce((acc: number, c: any) => acc + c.amount, 0);
                        const myW = withdrawalRequests.filter(w => w.userId === userStats.userId);
                        const totalWithdrawn = myW.filter(w => w.status === 'APPROVED').reduce((acc, w) => acc + w.amount, 0);
                        const totalWithdrawalPending = myW.filter(w => w.status === 'PENDING').reduce((acc, w) => acc + w.amount, 0);
                        const availableBalance = Math.max(0, rawAvailable - totalWithdrawalPending);
                        const futureDates = pendingComms.filter((c: any) => new Date(c.releaseDate) > today).map((c: any) => new Date(c.releaseDate).getTime());
                        const nextRelease = futureDates.length > 0 ? new Date(Math.min(...futureDates)).toLocaleDateString('pt-BR') : '';
                        csvRows.push([usr?.name || 'Parceiro', roleLabel, manager?.name || '', totalSales.toFixed(2).replace('.', ','), actualPending.toFixed(2).replace('.', ','), availableBalance.toFixed(2).replace('.', ','), nextRelease]);
                      });
                      const csvContent = csvRows.map(r => r.map(v => `"${v}"`).join(';')).join('\n');
                      const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
                      const link = document.createElement('a');
                      link.href = URL.createObjectURL(blob);
                      link.download = `comissoes_${new Date().toISOString().split('T')[0]}.csv`;
                      link.click();
                      URL.revokeObjectURL(link.href);
                    }}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest bg-emerald-50 text-emerald-700 border border-emerald-100 hover:bg-emerald-100 transition-all"
                    title="Exportar CSV"
                  >
                    <FileText size={14} /> Exportar CSV
                  </button>
                  <button
                    onClick={() => setShowCommissionFilters(!showCommissionFilters)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${showCommissionFilters ? 'bg-[#002b5c] text-white shadow-md' : 'bg-slate-50 text-slate-500 border border-slate-100 hover:bg-slate-100'}`}
                  >
                    <Filter size={14} /> Filtrar
                  </button>
                </div>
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
                {/* Card: Total Afiliados — Em Aberto (PENDING + RELEASED) */}
                <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4 group hover:border-blue-100 transition-all flex-1 min-w-[240px]">
                  <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                    <UserPlus size={20} />
                  </div>
                  <div>
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-0.5">Total Afiliados</p>
                    <p className="text-xl font-black text-slate-900 tracking-tighter leading-none">R$ {formatCurrency(commissionTotals.openTotals.affiliateTotal)}</p>
                    <p className="text-[8px] font-bold text-orange-400 uppercase tracking-widest mt-0.5">A pagar: R$ {formatCurrency(commissionTotals.pendingTotals.affiliateTotal)}</p>
                  </div>
                </div>
                {/* Card: Total Gestores — Em Aberto (PENDING + RELEASED) */}
                <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4 group hover:border-purple-100 transition-all flex-1 min-w-[240px]">
                  <div className="w-10 h-10 bg-purple-50 text-purple-600 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                    <Building2 size={20} />
                  </div>
                  <div>
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-0.5">Total Gestores</p>
                    <p className="text-xl font-black text-slate-900 tracking-tighter leading-none">R$ {formatCurrency(commissionTotals.openTotals.managerTotal)}</p>
                    <p className="text-[8px] font-bold text-orange-400 uppercase tracking-widest mt-0.5">A pagar: R$ {formatCurrency(commissionTotals.pendingTotals.managerTotal)}</p>
                  </div>
                </div>
                {/* Card: Total Geral — Em Aberto */}
                <div className="bg-[#002b5c] p-4 rounded-xl shadow-xl shadow-blue-900/10 flex items-center gap-4 group transition-all flex-1 min-w-[240px]">
                  <div className="w-10 h-10 bg-white/10 text-white rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                    <TrendingUp size={20} />
                  </div>
                  <div>
                    <p className="text-[9px] font-black text-blue-200 uppercase tracking-widest leading-none mb-0.5">Total Geral (Filtrado)</p>
                    <p className="text-xl font-black text-white tracking-tighter leading-none">R$ {formatCurrency(commissionTotals.openTotals.grandTotal)}</p>
                    <p className="text-[8px] font-bold text-blue-300 uppercase tracking-widest mt-0.5">A pagar: R$ {formatCurrency(commissionTotals.pendingTotals.grandTotal)}</p>
                  </div>
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-400 text-[9px] uppercase font-black tracking-widest border-b border-slate-100">
                    <tr>
                      {([
                        { key: 'name', label: 'Afiliado / Gestor' },
                        { key: 'totalSales', label: 'Total de Vendas' },
                        { key: 'actualPending', label: 'Comissões Pendentes' },
                        { key: 'availableBalance', label: 'Disponível p/ Saque' },
                        { key: 'nextReleaseDate', label: 'Próxima Liberação' },
                      ] as const).map(col => (
                        <th
                          key={col.key}
                          className="px-4 py-1.5 cursor-pointer select-none hover:text-[#002b5c] transition-colors group"
                          onClick={() => {
                            if (commissionSortKey === col.key) {
                              setCommissionSortDir(d => d === 'asc' ? 'desc' : 'asc');
                            } else {
                              setCommissionSortKey(col.key);
                              setCommissionSortDir('desc');
                            }
                            setCommissionsPage(1);
                          }}
                        >
                          <span className="flex items-center gap-1">
                            {col.label}
                            <span className={`transition-opacity ${commissionSortKey === col.key ? 'opacity-100 text-[#002b5c]' : 'opacity-0 group-hover:opacity-40'}`}>
                              {commissionSortKey === col.key && commissionSortDir === 'asc' ? '▲' : '▼'}
                            </span>
                          </span>
                        </th>
                      ))}
                    </tr>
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

                        // Descontar APENAS saques pendentes do saldo disponível (pois os aprovados já mudaram o status da comissão para RELEASED/PAID)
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
                      }).sort((a, b) => {
                        const dir = commissionSortDir === 'asc' ? 1 : -1;
                        switch (commissionSortKey) {
                          case 'name': return dir * (a.usr?.name || '').localeCompare(b.usr?.name || '', 'pt-BR');
                          case 'totalSales': return dir * (a.totalSales - b.totalSales);
                          case 'actualPending': return dir * (a.actualPending - b.actualPending);
                          case 'nextReleaseDate': {
                            const aT = a.nextReleaseDate?.getTime() ?? 0;
                            const bT = b.nextReleaseDate?.getTime() ?? 0;
                            return dir * (aT - bT);
                          }
                          default: return dir * (a.availableBalance - b.availableBalance);
                        }
                      });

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
                                    data.usr?.role === UserRole.MANAGER ? 'bg-purple-50 text-purple-600 border-purple-100' : 'bg-blue-50 text-blue-600 border-blue-100'
                                  }`}>
                                    {data.usr?.role === UserRole.MANAGER ? '1N' : 'A'}
                                  </div>
                                  <div>
                                    <p className="font-black text-slate-900 leading-none mb-0.5 group-hover:text-[#002b5c] transition-colors text-xs">{data.usr?.name || 'Parceiro'}</p>
                                    <p className="text-[8px] font-bold text-slate-400 tracking-widest uppercase">
                                      {data.usr?.role === UserRole.MANAGER ? '1º Nível' : 'Afiliado'}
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
            <Suspense fallback={<div className="flex justify-center p-8"><RefreshCw className="animate-spin text-[#002b5c]" size={32} /></div>}>
              <AdminProducts 
                products={products}
                categories={categories}
                onAddProduct={onAddProduct}
                onUpdateProduct={onUpdateProduct}
                onDeleteProduct={onDeleteProduct}
                onUpdateCategories={onUpdateCategories}
                setErrorMessage={setErrorMessage}
                setSuccessMessage={setSuccessMessage}
                onLoadUsers={onLoadUsers}
                onRefreshProducts={onRefreshProducts}
              />
            </Suspense>
          )}

          {activeTab === 'categories' && (
            <Suspense fallback={<div className="flex justify-center p-8"><RefreshCw className="animate-spin text-[#002b5c]" size={32} /></div>}>
              <AdminCategories 
                categories={categories}
                onUpdateCategories={onUpdateCategories}
              />
            </Suspense>
          )}

          {activeTab === 'coupons' && (
            <Suspense fallback={<div className="flex justify-center p-8"><RefreshCw className="animate-spin text-[#002b5c]" size={32} /></div>}>
              <AdminCoupons 
                coupons={coupons}
                onUpdateCoupons={onUpdateCoupons}
              />
            </Suspense>
          )}

          {activeTab === 'testimonials' && (
            <Suspense fallback={<div className="flex justify-center p-8"><RefreshCw className="animate-spin text-[#002b5c]" size={32} /></div>}>
              <AdminTestimonials 
                testimonials={testimonials}
                products={products}
                onUpdateTestimonials={onUpdateTestimonials}
                onUpdateTestimonialStatus={onUpdateTestimonialStatus}
                setErrorMessage={setErrorMessage}
              />
            </Suspense>
          )}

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
            activeTab === 'finance' && (() => {
              const s = platformBillingSummary;
              const isSuperAdmin = currentUser?.role === UserRole.SUPER_ADMIN;
              const usesPercent = s?.billingModel === 'PERCENT_SALES' || s?.billingModel === 'HYBRID';
              const usesRetention = s?.billingModel === 'COMMISSION_RETENTION' || s?.billingModel === 'HYBRID';
              const dueLabel = s?.nextDueDate
                ? new Date(s.nextDueDate + 'T12:00:00').toLocaleDateString('pt-BR')
                : 'Não definido';

              return (
                <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                  {/* Cabeçalho */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-black text-black tracking-tight">Saque Plataforma</h3>
                        {s && (
                          <span className="px-2 py-0.5 rounded-full bg-[#1d1d1f] text-white text-[10px] font-black uppercase tracking-wider">
                            {s.billingModel === 'COMMISSION_RETENTION'
                              ? 'Custeio 1ªs Comissões'
                              : s.billingModel === 'HYBRID'
                                ? 'Modelo Híbrido'
                                : '% sobre Vendas'}
                          </span>
                        )}
                        {s?.nextDueDate && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-black uppercase">
                            Próx. Vencimento: {dueLabel}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 font-medium">
                        Valores consolidados que o cliente pagará à plataforma (Regra CDC 7 dias + Custeio 1ªs Comissões + Banco de Dados).
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        onClick={loadPlatformBillingSummary}
                        disabled={loadingPlatformBilling}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                        title="Atualizar valores"
                      >
                        <RefreshCw size={15} className={loadingPlatformBilling ? 'animate-spin' : ''} />
                      </button>

                      <button
                        onClick={() => setActiveTab('withdrawals')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-colors"
                      >
                        <Wallet size={14} /> Ver em Saques Parceiros
                        {(s?.openCount || 0) > 0 && (
                          <span className="ml-1 px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black">
                            {s.openCount}
                          </span>
                        )}
                      </button>

                      {isSuperAdmin && (
                        <button
                          onClick={handleGeneratePlatformBillingNow}
                          disabled={generatingPlatformBilling || loadingPlatformBilling || (s?.totalAvailableToPay || 0) <= 0}
                          className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-200 disabled:text-slate-400 text-white px-4 py-2 rounded-xl font-black text-xs uppercase tracking-wider transition-all shadow-sm"
                        >
                          <DollarSign size={14} /> {generatingPlatformBilling ? 'Gerando...' : 'Gerar Cobrança Agora'}
                        </button>
                      )}
                    </div>
                  </div>

                  {platformBillingError && (
                    <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between">
                      <span>{platformBillingError}</span>
                      <button onClick={() => setPlatformBillingError(null)}><X size={14} /></button>
                    </div>
                  )}

                  {platformBillingSuccess && (
                    <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between">
                      <span>{platformBillingSuccess}</span>
                      <button onClick={() => setPlatformBillingSuccess(null)}><X size={14} /></button>
                    </div>
                  )}

                  {loadingPlatformBilling && !s ? (
                    <div className="bg-white rounded-xl border border-slate-200 p-12 flex flex-col items-center justify-center gap-2">
                      <RefreshCw size={22} className="animate-spin text-slate-400" />
                      <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Calculando valores da plataforma...</p>
                    </div>
                  ) : (
                    <>
                      {/* 4 Cards Principais */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="bg-[#1d1d1f] text-white p-4 rounded-xl shadow-md flex items-center gap-3.5">
                          <div className="w-10 h-10 bg-emerald-500/20 rounded-xl flex items-center justify-center text-emerald-400 shrink-0">
                            <DollarSign size={20} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[10px] font-black uppercase tracking-wider text-emerald-300">Disponível p/ Pagar (&gt;7d)</p>
                            <p className="text-xl font-black text-white tabular-nums">R$ {formatCurrency(s?.totalAvailableToPay || 0)}</p>
                            <p className="text-[10px] text-slate-300 truncate">Vencimento: {dueLabel}</p>
                          </div>
                        </div>

                        <div className="bg-white p-4 rounded-xl border border-amber-200 shadow-sm flex items-center gap-3.5">
                          <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center text-amber-700 shrink-0">
                            <Clock size={20} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[10px] font-black uppercase tracking-wider text-amber-800">Comissão Pendente (≤7d)</p>
                            <p className="text-xl font-black text-black tabular-nums">R$ {formatCurrency(s?.totalPending7d || 0)}</p>
                            <p className="text-[10px] text-slate-500 truncate">Prazo legal CDC (7 dias)</p>
                          </div>
                        </div>

                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3.5">
                          <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center text-slate-800 shrink-0">
                            <Wallet size={20} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Em Aberto (Saques)</p>
                            <p className="text-xl font-black text-black tabular-nums">R$ {formatCurrency(s?.totalOpenToPay || 0)}</p>
                            <p className="text-[10px] text-slate-500 truncate">{s?.openCount || 0} cobrança(s) aguardando pgto</p>
                          </div>
                        </div>

                        <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-sm flex items-center gap-3.5">
                          <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-700 shrink-0">
                            <CheckCircle size={20} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Total Pago à Plataforma</p>
                            <p className="text-xl font-black text-emerald-700 tabular-nums">R$ {formatCurrency(s?.totalPaidToPlatform || 0)}</p>
                            <p className="text-[10px] text-slate-500 truncate">Histórico liquidado</p>
                          </div>
                        </div>
                      </div>

                      {/* Composição Detalhada do Valor a Pagar + Dados PIX da Plataforma */}
                      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                          <h4 className="text-xs font-black uppercase tracking-widest text-black">
                            Composição da Cobrança da Plataforma (Valores a Pagar)
                          </h4>
                          <span className="text-[11px] font-semibold text-slate-500">
                            Fechamento dia <strong className="text-black">{s?.billingCycleDay || 5}</strong> • Próximo vencimento: <strong className="text-black">{dueLabel}</strong>
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                          <div className={`rounded-xl border p-3 ${usesPercent ? 'bg-emerald-50/40 border-emerald-200' : 'bg-slate-50 border-slate-200 opacity-60'}`}>
                            <div className="flex items-center justify-between text-[10px] font-black uppercase text-emerald-800">
                              <span>% sobre Pedidos</span>
                              <span className="bg-emerald-700 text-white px-1.5 py-0.5 rounded tabular-nums">
                                {Number(s?.platformFeePercent || 0).toFixed(2).replace('.', ',')}%
                              </span>
                            </div>
                            <p className="text-lg font-black text-black tabular-nums mt-1">
                              R$ {formatCurrency(s?.salesFeeAvailable || 0)}
                            </p>
                            <p className="text-[10px] font-semibold text-slate-500 mt-0.5">
                              Disponível (&gt;7d) • Pendente ≤7d: R$ {formatCurrency(s?.salesFeePending || 0)}
                            </p>
                          </div>

                          <div className={`rounded-xl border p-3 ${usesRetention ? 'bg-amber-50/50 border-amber-200' : 'bg-slate-50 border-slate-200 opacity-60'}`}>
                            <div className="flex items-center justify-between text-[10px] font-black uppercase text-amber-900">
                              <span>Custeio 1ªs Comissões</span>
                              <span className="bg-amber-600 text-white px-1.5 py-0.5 rounded tabular-nums">
                                R$ {formatCurrency(s?.monthlyCommissionFeeAmount || 0)}/mês
                              </span>
                            </div>
                            <p className="text-lg font-black text-black tabular-nums mt-1">
                              R$ {formatCurrency(s?.retentionFeeAvailable || 0)}
                            </p>
                            <p className="text-[10px] font-semibold text-slate-500 mt-0.5">
                              Disponível (&gt;7d) • Pendente ≤7d: R$ {formatCurrency(s?.retentionFeePending || 0)}
                            </p>
                          </div>

                          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                            <div className="flex items-center justify-between text-[10px] font-black uppercase text-slate-600">
                              <span>Banco de Dados</span>
                              <span className="bg-[#1d1d1f] text-white px-1.5 py-0.5 rounded">Fixo/mês</span>
                            </div>
                            <p className="text-lg font-black text-black tabular-nums mt-1">
                              R$ {formatCurrency(s?.databaseCostAmount || 0)}
                            </p>
                            <p className="text-[10px] font-semibold text-slate-500 mt-0.5">
                              Infraestrutura dedicada mensal
                            </p>
                          </div>

                          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
                            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase text-slate-500">
                              <Landmark size={12} /> PIX de Destino
                            </div>
                            <p className="text-xs font-black text-black truncate">{s?.beneficiaryName || 'Plataforma SB2B'}</p>
                            <p className="text-[11px] font-mono font-bold text-emerald-700 truncate" title={s?.pixKey}>
                              {s?.pixKey || 'Configurar no Painel Master'}
                            </p>
                            <p className="text-[10px] text-slate-500 truncate">
                              {s?.bankName || 'Plataforma'}
                              {(s?.agency || s?.account) ? ` • Ag ${s.agency || '-'} / Cc ${s.account || '-'}` : ''}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Tabelas: Detalhamento por Pedido + Histórico de Cobranças */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                          <div className="p-3.5 border-b border-slate-100 bg-slate-50/70 flex justify-between items-center">
                            <h4 className="text-xs font-black text-black uppercase tracking-widest flex items-center gap-2">
                              <ClipboardList size={15} /> Detalhamento por Pedido (Regra 7d CDC)
                            </h4>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-left">
                              <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase font-black tracking-widest border-b border-slate-100">
                                <tr>
                                  <th className="px-3.5 py-2.5">Pedido / Data</th>
                                  <th className="px-3.5 py-2.5 text-right">Valor</th>
                                  <th className="px-3.5 py-2.5 text-right">Plataforma</th>
                                  <th className="px-3.5 py-2.5 text-right">Situação</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {(s?.ordersBreakdown || []).map((ord: any) => {
                                  const totalOrderFee = Number(ord.salesFeeAmount || 0) + Number(ord.retentionAmount || 0);
                                  return (
                                    <tr key={ord.orderId} className="hover:bg-slate-50/60 transition-colors">
                                      <td className="px-3.5 py-2.5">
                                        <p className="font-black text-black text-xs">#{String(ord.orderId).slice(-6).toUpperCase()}</p>
                                        <p className="text-[10px] text-slate-500">
                                          {ord.createdAt ? new Date(ord.createdAt).toLocaleDateString('pt-BR') : '---'} • {ord.customerName?.split(' ')[0]}
                                        </p>
                                      </td>
                                      <td className="px-3.5 py-2.5 text-right text-xs font-bold text-slate-700 tabular-nums">
                                        R$ {formatCurrency(ord.orderTotal || 0)}
                                      </td>
                                      <td className="px-3.5 py-2.5 text-right">
                                        <p className="font-black text-black text-xs tabular-nums">R$ {formatCurrency(totalOrderFee)}</p>
                                        {Number(ord.retentionAmount || 0) > 0 && (
                                          <p className="text-[9px] font-bold text-amber-700 tabular-nums">
                                            Custeio: R$ {formatCurrency(ord.retentionAmount)}
                                          </p>
                                        )}
                                      </td>
                                      <td className="px-3.5 py-2.5 text-right">
                                        {ord.isBilled ? (
                                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[9px] font-black uppercase">
                                            Faturado
                                          </span>
                                        ) : ord.isAvailable7d ? (
                                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-black uppercase">
                                            Disponível (&gt;7d)
                                          </span>
                                        ) : (
                                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-black uppercase">
                                            Pendente (≤7d)
                                          </span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                                {(!s?.ordersBreakdown || s.ordersBreakdown.length === 0) && (
                                  <tr>
                                    <td colSpan={4} className="px-6 py-8 text-center text-slate-400 italic text-xs">
                                      Nenhum pedido pago registrado neste cliente ainda.
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                          <div className="p-3.5 border-b border-slate-100 bg-slate-50/70 flex justify-between items-center">
                            <h4 className="text-xs font-black text-black uppercase tracking-widest flex items-center gap-2">
                              <History size={15} /> Histórico de Cobranças da Plataforma
                            </h4>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-left">
                              <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase font-black tracking-widest border-b border-slate-100">
                                <tr>
                                  <th className="px-3.5 py-2.5">Vencimento / Composição</th>
                                  <th className="px-3.5 py-2.5 text-right">Total</th>
                                  <th className="px-3.5 py-2.5 text-right">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {(s?.invoices || []).map((inv: any) => (
                                  <tr key={inv.id} className="hover:bg-slate-50/60 transition-colors">
                                    <td className="px-3.5 py-2.5">
                                      <p className="text-xs font-black text-black">
                                        Venc. {inv.dueDate ? new Date(inv.dueDate + 'T12:00:00').toLocaleDateString('pt-BR') : '---'}
                                      </p>
                                      <p className="text-[10px] text-slate-500 font-medium">
                                        {Number(inv.salesFeeAvailable || 0) > 0 && `% Vendas: R$ ${formatCurrency(inv.salesFeeAvailable)} `}
                                        {Number(inv.retentionFeeAvailable || 0) > 0 && `• Custeio: R$ ${formatCurrency(inv.retentionFeeAvailable)} `}
                                        {Number(inv.databaseCostAmount || 0) > 0 && `• BD: R$ ${formatCurrency(inv.databaseCostAmount)}`}
                                      </p>
                                    </td>
                                    <td className="px-3.5 py-2.5 text-right font-black text-black text-xs tabular-nums">
                                      R$ {formatCurrency(inv.totalAmount || 0)}
                                    </td>
                                    <td className="px-3.5 py-2.5 text-right">
                                      <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider ${
                                        inv.status === 'PAID'
                                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                          : inv.status === 'CANCELLED'
                                            ? 'bg-red-50 text-red-700 border border-red-200'
                                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                                      }`}>
                                        {inv.status === 'PAID' ? 'Pago' : inv.status === 'CANCELLED' ? 'Cancelado' : 'Pendente'}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                                {(!s?.invoices || s.invoices.length === 0) && (
                                  <tr>
                                    <td colSpan={3} className="px-6 py-8 text-center text-slate-400 italic text-xs">
                                      Nenhuma cobrança gerada ainda. Elas são lançadas automaticamente na data de vencimento em Saques Parceiros.
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })()
          }

          {activeTab === 'withdrawals' && (
            <Suspense fallback={<div className="flex justify-center p-8"><RefreshCw className="animate-spin text-[#002b5c]" size={32} /></div>}>
              <AdminWithdrawals 
                withdrawalRequests={withdrawalRequests || withdrawals}
                users={users}
                rules={rules}
                isSuperAdmin={currentUser?.role === UserRole.SUPER_ADMIN}
                onApproveWithdrawal={onApproveWithdrawal}
                onRejectWithdrawal={onRejectWithdrawal}
              />
            </Suspense>
          )}


          {
            activeTab === 'config' && (
              <div className="space-y-4">
                {/* Identidade Visual & Logotipo da Empresa */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                  <div
                    onClick={() => toggleConfigSection('branding')}
                    className="flex items-center justify-between cursor-pointer select-none group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-emerald-50 text-emerald-700 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform">
                        <ImageIcon size={18} />
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-[#002b5c] italic tracking-tight">Logotipo da Empresa</h3>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Configure o logotipo exibido no cabeçalho, rodapé e carregamento.</p>
                      </div>
                    </div>
                    <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 group-hover:text-[#002b5c] group-hover:bg-slate-100 transition-all">
                      {openConfigSections.branding ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </div>
                  </div>

                  {openConfigSections.branding && (
                    <div className="space-y-4 pt-3 border-t border-slate-100">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                        <div className="space-y-2">
                          <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Pré-visualização Atual</label>
                          <div className="grid grid-cols-2 gap-3">
                            <div className="h-24 rounded-xl border border-slate-200 bg-white flex flex-col items-center justify-center p-3">
                              {customization.logo && !customization.logo.includes('placeholder') ? (
                                <img src={customization.logo} alt="Logotipo em fundo claro" className="max-h-14 max-w-full object-contain" />
                              ) : (
                                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Sem logotipo</span>
                              )}
                              <span className="text-[8px] font-bold uppercase text-slate-400 mt-1.5">Cabeçalho (Claro)</span>
                            </div>
                            <div className="h-24 rounded-xl border border-slate-800 bg-slate-900 flex flex-col items-center justify-center p-3">
                              {customization.logo && !customization.logo.includes('placeholder') ? (
                                <img src={customization.logo} alt="Logotipo em fundo escuro" className="max-h-14 max-w-full object-contain" />
                              ) : (
                                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Sem logotipo</span>
                              )}
                              <span className="text-[8px] font-bold uppercase text-slate-500 mt-1.5">Rodapé (Escuro)</span>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <label className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition-all ${uploadingLogo ? 'bg-slate-200 text-slate-500 cursor-wait' : 'bg-[#002b5c] text-white hover:bg-[#001f42] shadow-sm'}`}>
                              <Upload size={14} />
                              {uploadingLogo ? 'Enviando...' : 'Enviar Logotipo'}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                className="hidden"
                                disabled={uploadingLogo}
                                onChange={(e) => handleFileChange(e, 'logo')}
                              />
                            </label>

                            {customization.logo && !customization.logo.includes('placeholder') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setLogoUrlInput('');
                                  onUpdateCustomization({ ...customization, logo: '' });
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 transition-all"
                              >
                                <Trash2 size={14} /> Remover
                              </button>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400 font-medium">
                            Recomendado: PNG ou SVG com fundo transparente (salvo no bucket <code className="font-mono text-slate-600">SB2B-images</code>).
                          </p>

                          <div className="flex gap-2">
                            <input
                              type="url"
                              placeholder="Ou cole a URL direta do logotipo (https://...)"
                              value={logoUrlInput}
                              onChange={(e) => setLogoUrlInput(e.target.value)}
                              className="flex-1 bg-slate-50 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 border border-slate-200 focus:bg-white focus:border-[#002b5c] outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => onUpdateCustomization({ ...customization, logo: logoUrlInput.trim() })}
                              className="px-3.5 py-2 rounded-lg text-xs font-black uppercase tracking-wider bg-slate-800 text-white hover:bg-slate-900 transition-all flex items-center gap-1.5"
                            >
                              <Save size={13} /> Salvar
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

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
                      <p className="text-[9px] text-slate-400 font-bold ml-1">Percentual de comissão do Afiliado</p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Comissão Base 1º Nível (%)</label>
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
                      <p className="text-[9px] text-slate-400 font-bold ml-1">Percentual base do 1º Nível</p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Comissão de 2º Nível (%)</label>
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
                      <p className="text-[9px] text-slate-400 font-bold ml-1">Percentual do 2º Nível</p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Comissão de 3º Nível (%)</label>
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
                      <p className="text-[9px] text-slate-400 font-bold ml-1">Percentual do 3º Nível</p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Comissão de 4º Nível (%)</label>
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
                      <p className="text-[9px] text-slate-400 font-bold ml-1">Percentual do 4º Nível</p>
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

                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Dias Adicional de Frete</label>
                      <input
                        type="number"
                        min={0}
                        value={additionalShippingDaysStr}
                        onChange={e => {
                          setAdditionalShippingDaysStr(e.target.value);
                          const parsed = parseInt(e.target.value);
                          if (!isNaN(parsed) && parsed >= 0) {
                            setTempRules({ ...tempRules, ADDITIONAL_SHIPPING_DAYS: parsed });
                          }
                        }}
                        className="w-full bg-slate-50 px-3 py-2.5 rounded-lg font-bold text-slate-700 focus:bg-white outline-none border border-slate-200 focus:border-[#002b5c] transition-all text-sm"
                      />
                      <p className="text-[9px] text-slate-400 font-bold ml-1">Somado ao prazo da entrega</p>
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

                  {/* 1º Nível e acima */}
                  {[
                    { label: '1º Nível', personal: 'GOAL_MANAGER_PERSONAL', team: 'GOAL_MANAGER_TEAM', color: 'emerald' },
                    { label: '2º Nível', personal: 'GOAL_SUPERVISOR_PERSONAL', team: 'GOAL_SUPERVISOR_TEAM', color: 'teal' },
                    { label: '3º Nível', personal: 'GOAL_AMBASSADOR_PERSONAL', team: 'GOAL_AMBASSADOR_TEAM', color: 'cyan' },
                    { label: '4º Nível', personal: 'GOAL_EXECUTIVE_PERSONAL', team: 'GOAL_EXECUTIVE_TEAM', color: 'indigo' },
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
                    <div className="p-2.5 bg-emerald-50 rounded-lg border border-emerald-100 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[9px] font-black text-emerald-700 uppercase tracking-widest">Webhook NF-e (Bling V3)</span>
                        <button
                          type="button"
                          onClick={() => {
                            const baseUrl = (import.meta.env.VITE_SUPABASE_URL?.trim() || 'https://ppnjfawmeayynawqodkv.supabase.co').replace(/\/$/, '');
                            const whUrl = `${baseUrl}/functions/v1/bling-invoice-webhook${tenant?.id ? `?tenant_id=${tenant.id}` : ''}`;
                            navigator.clipboard.writeText(whUrl);
                            setSuccessMessage('URL do Webhook de NF-e copiada!');
                            setTimeout(() => setSuccessMessage(null), 3000);
                          }}
                          className="text-[9px] font-black uppercase text-emerald-700 hover:underline flex items-center gap-1"
                        >
                          <Copy size={10} /> Copiar
                        </button>
                      </div>
                      <code className="bg-white px-2 py-1.5 rounded border border-emerald-200 text-[10px] font-mono font-bold text-emerald-900 select-all block break-all">
                        {`${(import.meta.env.VITE_SUPABASE_URL?.trim() || 'https://ppnjfawmeayynawqodkv.supabase.co').replace(/\/$/, '')}/functions/v1/bling-invoice-webhook${tenant?.id ? `?tenant_id=${tenant.id}` : ''}`}
                      </code>
                      <p className="text-[9px] text-emerald-700/80 font-medium leading-tight">
                        Cadastre no Bling (Webhooks → Nota Fiscal) para receber PDF, XML e Chave automaticamente. O sistema também busca a cada 10 min via API.
                      </p>
                    </div>
                    <div className="p-2.5 bg-sky-50 rounded-lg border border-sky-100 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[9px] font-black text-sky-800 uppercase tracking-widest">Webhook Estoque (Bling V3)</span>
                        <button
                          type="button"
                          onClick={() => {
                            const baseUrl = (import.meta.env.VITE_SUPABASE_URL?.trim() || 'https://ppnjfawmeayynawqodkv.supabase.co').replace(/\/$/, '');
                            const whUrl = `${baseUrl}/functions/v1/bling-stock-webhook${tenant?.id ? `?tenant_id=${tenant.id}` : ''}`;
                            navigator.clipboard.writeText(whUrl);
                            setSuccessMessage('URL do Webhook de Estoque copiada!');
                            setTimeout(() => setSuccessMessage(null), 3000);
                          }}
                          className="text-[9px] font-black uppercase text-sky-800 hover:underline flex items-center gap-1"
                        >
                          <Copy size={10} /> Copiar
                        </button>
                      </div>
                      <code className="bg-white px-2 py-1.5 rounded border border-sky-200 text-[10px] font-mono font-bold text-sky-900 select-all block break-all">
                        {`${(import.meta.env.VITE_SUPABASE_URL?.trim() || 'https://ppnjfawmeayynawqodkv.supabase.co').replace(/\/$/, '')}/functions/v1/bling-stock-webhook${tenant?.id ? `?tenant_id=${tenant.id}` : ''}`}
                      </code>
                      <p className="text-[9px] text-sky-800/80 font-medium leading-tight">
                        Cadastre no Bling (Webhooks → Estoque) para atualizar pelo <strong>Saldo Virtual</strong> em tempo real. Um cron automático também sincroniza a cada 10 min.
                      </p>
                      {blingConfig.stockLastSyncedAt && (
                        <p className="text-[9px] font-black text-sky-900 bg-white/80 px-2 py-1 rounded border border-sky-200">
                          Última sincronização: {new Date(blingConfig.stockLastSyncedAt).toLocaleString('pt-BR')}
                          {blingConfig.stockSyncSummary
                            ? ` • ${blingConfig.stockSyncSummary.productsUpdated} atualizado(s) de ${blingConfig.stockSyncSummary.skusChecked} SKU(s)`
                            : ''}
                        </p>
                      )}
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
                          const scopes = 'pedidos.vendas.read pedidos.vendas.create estoque.read produtos.read nfe.read';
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
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isSyncingBlingStock}
                        onClick={handleSyncBlingStock}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-sky-600 text-white text-[8px] font-black uppercase tracking-widest rounded-md hover:bg-sky-700 transition-all active:scale-95 shadow-sm disabled:opacity-50"
                        title="Atualizar estoque de todos os produtos e variações pelo Saldo Virtual do Bling"
                      >
                        <Package size={12} className={isSyncingBlingStock ? 'animate-spin' : ''} />
                        {isSyncingBlingStock ? 'Sincronizando Estoque...' : 'Sincronizar Estoque'}
                      </button>
                      <button
                        type="button"
                        disabled={isSyncingBlingInvoices}
                        onClick={handleSyncBlingInvoices}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-600 text-white text-[8px] font-black uppercase tracking-widest rounded-md hover:bg-emerald-700 transition-all active:scale-95 shadow-sm disabled:opacity-50"
                        title="Buscar notas fiscais autorizadas no Bling (PDF, XML e Chave)"
                      >
                        <Receipt size={12} className={isSyncingBlingInvoices ? 'animate-spin' : ''} />
                        {isSyncingBlingInvoices ? 'Buscando NF-e...' : 'Buscar NF-e no Bling'}
                      </button>
                      <button
                        onClick={onForceSyncBling}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#002b5c] text-white text-[8px] font-black uppercase tracking-widest rounded-md hover:bg-slate-800 transition-all active:scale-95 shadow-sm"
                        title="Forçar Sincronização de Pedidos Agora"
                      >
                        <RefreshCw size={12} /> Sincronizar Pedidos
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
                  {/* Menu lateral de sub-abas da Home com controles Habilitar/Desabilitar */}
                  <div className="bg-white p-5 rounded-[2rem] border border-slate-200/80 shadow-sm space-y-2 h-fit">
                    <div className="flex items-center justify-between mb-3 px-1">
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">SEÇÕES DA PÁGINA</p>
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {HOME_SECTIONS_META.filter(s => isHomeSectionEnabled(s.key)).length}/{HOME_SECTIONS_META.length} ativas
                      </span>
                    </div>

                    {HOME_SECTIONS_META.map((sec) => {
                      const enabled = isHomeSectionEnabled(sec.key);
                      const isActiveTab = activeHomeSubTab === sec.tab;
                      return (
                        <div
                          key={sec.tab}
                          onClick={() => setActiveHomeSubTab(sec.tab)}
                          className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl transition-all cursor-pointer border ${
                            isActiveTab
                              ? 'bg-[#002b5c] text-white border-[#002b5c] shadow-sm'
                              : enabled
                                ? 'bg-white text-slate-700 border-transparent hover:bg-slate-50'
                                : 'bg-slate-50/70 text-slate-400 border-dashed border-slate-200 hover:bg-slate-100/70'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className={`text-[11px] font-black uppercase tracking-wide truncate ${!enabled && !isActiveTab ? 'line-through opacity-75' : ''}`}>
                              {sec.label}
                            </p>
                            <p className={`text-[9px] font-bold uppercase tracking-wider mt-0.5 ${
                              isActiveTab
                                ? (enabled ? 'text-emerald-300' : 'text-amber-300')
                                : (enabled ? 'text-emerald-600' : 'text-slate-400')
                            }`}>
                              {enabled ? 'Visível' : 'Desabilitada'}
                            </p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            title={enabled ? `Desabilitar ${sec.label}` : `Habilitar ${sec.label}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleHomeSection(sec.key, sec.label);
                            }}
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                              enabled ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                enabled ? 'translate-x-4.5' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })}

                    <div className="pt-2 border-t border-slate-100 mt-2">
                      <button
                        type="button"
                        onClick={() => setActiveHomeSubTab('versoes')}
                        className={`w-full text-left px-3.5 py-2.5 text-[11px] font-black uppercase tracking-wider rounded-xl transition-all ${
                          activeHomeSubTab === 'versoes'
                            ? 'bg-[#002b5c] text-white'
                            : 'text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        9. Histórico de Versões
                      </button>
                    </div>
                  </div>

                  {/* Formulários dinâmicos baseados na aba ativa */}
                  <div className="lg:col-span-3 bg-white p-8 rounded-[2rem] border border-slate-200/80 shadow-sm space-y-6">
                    {/* Faixa de status e controle rápido da seção atual */}
                    {(() => {
                      const currentSec = HOME_SECTIONS_META.find(s => s.tab === activeHomeSubTab);
                      if (!currentSec) return null;
                      const enabled = isHomeSectionEnabled(currentSec.key);
                      return (
                        <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          enabled
                            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}>
                          <div className="flex items-start gap-3">
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                              enabled ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'
                            }`}>
                              {enabled ? <Eye size={16} /> : <EyeOff size={16} />}
                            </div>
                            <div>
                              <p className="text-xs font-black uppercase tracking-wider">
                                {currentSec.label} — {enabled ? 'Seção Habilitada' : 'Seção Desabilitada'}
                              </p>
                              <p className="text-[11px] font-medium opacity-80 mt-0.5">
                                {enabled
                                  ? `${currentSec.desc}. Visível na Home Comercial V2.`
                                  : 'Esta seção está oculta na Home Comercial V2 e a página é remodelada automaticamente sem espaços vazios.'}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleToggleHomeSection(currentSec.key, currentSec.label)}
                            className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest shrink-0 transition-all ${
                              enabled
                                ? 'bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                                : 'bg-[#002b5c] text-white hover:bg-slate-800'
                            }`}
                          >
                            {enabled ? 'Desabilitar Seção' : 'Habilitar Seção'}
                          </button>
                        </div>
                      );
                    })()}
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
                                  <img src={banner.imageUrlMobile || 'https://placehold.co/80x100?text=Sem+Imagem'} className="w-24 h-12 object-cover rounded border border-slate-200" />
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

                    {/* SUB-TAB: SOBRE / APRESENTAÇÃO */}
                    {activeHomeSubTab === 'sobre' && (
                      <div className="space-y-6">
                        <h4 className="text-lg font-black uppercase text-slate-800 tracking-wider border-b border-slate-100 pb-4">Apresentação: Sobre a Empresa</h4>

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
                            <img src={homeConfig?.about?.imageUrlMobile || 'https://placehold.co/80x100?text=Sem+Imagem'} className="w-24 h-16 object-cover rounded border" />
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
                            onClick={() => handleSaveHomeSection('Sobre a Empresa')}
                            className="px-6 py-3 bg-[#002b5c] hover:bg-[#001f42] text-white rounded-xl font-bold uppercase text-[10px] tracking-widest transition-all active:scale-95 shadow-md flex items-center gap-2"
                          >
                            <Save size={14} /> Salvar Seção: Sobre a Empresa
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
                                description: 'Breve descrição sobre o que esta linha de produtos representa.',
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
                        <h4 className="text-lg font-black uppercase text-slate-800 tracking-wider border-b border-slate-100 pb-4">Benefícios da Plataforma</h4>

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
                                    <option value="Shield">Segurança / Garantia (Shield)</option>
                                    <option value="Leaf">Sustentabilidade (Leaf)</option>
                                    <option value="Zap">Agilidade / Destaque (Zap)</option>
                                    <option value="CheckSquare">Qualidade / Verificado (CheckSquare)</option>
                                    <option value="Award">Excelência (Award)</option>
                                    <option value="Clock">Rapidez (Clock)</option>
                                    <option value="DollarSign">Economia (DollarSign)</option>
                                    <option value="Heart">Cuidado / Confiança (Heart)</option>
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

                    {/* SUB-TAB: DEPOIMENTOS */}
                    {activeHomeSubTab === 'depoimentos' && (
                      <div className="space-y-6">
                        <h4 className="text-lg font-black uppercase text-slate-800 tracking-wider border-b border-slate-100 pb-4">
                          Seção de Depoimentos (Quem usa, recomenda)
                        </h4>
                        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-4">
                          <p className="text-sm font-medium text-slate-600 leading-relaxed">
                            Esta seção exibe automaticamente um carrossel com os depoimentos aprovados dos seus clientes. Use o botão acima ou o interruptor na barra lateral para exibir ou ocultar esta seção na Home Comercial V2.
                          </p>
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="text-xs font-black uppercase tracking-wider px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-[#002b5c]">
                              {testimonials.filter(t => t.status?.toUpperCase() === 'APPROVED').length} depoimento(s) aprovado(s)
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveTab('testimonials')}
                              className="px-4 py-2 bg-[#002b5c] hover:bg-slate-800 text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all"
                            >
                              Gerenciar Depoimentos
                            </button>
                          </div>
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

          {(activeTab === 'reports' || activeTab === 'reports-products' || activeTab === 'reports-finance') && (
            <Suspense fallback={<div className="flex justify-center p-8"><RefreshCw className="animate-spin text-[#002b5c]" size={32} /></div>}>
              <AdminReports
                orders={orders}
                users={users}
                campaigns={campaigns}
                products={products}
                categories={categories}
                commissions={commissions}
                withdrawalRequests={withdrawalRequests}
                currentUserId={currentUser?.id}
                rules={rules}
                initialReport={activeTab === 'reports-products' ? 'products' : activeTab === 'reports-finance' ? 'finance' : 'dashboard'}
              />
            </Suspense>
          )}
        </div>
      </main>
    </div>
  );
};

export default AdminView;


