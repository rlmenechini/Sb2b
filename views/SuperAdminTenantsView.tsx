import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Building2, Plus, Search, RefreshCw, ExternalLink, Settings, Edit3,
  PauseCircle, PlayCircle, CheckCircle2, AlertTriangle, XCircle, Clock,
  DollarSign, Percent, Users, Package, ShoppingCart, Globe, Copy, Check,
  Upload, X, ShieldCheck, Eye, EyeOff, KeyRound, Calendar, Layers, Coins,
  Database, Receipt, Landmark, Bell, History
} from 'lucide-react';
import { supabase } from '../src/lib/supabase';
import { formatCurrency } from '../src/utils/formatters';
import { TenantBillingModel, TenantModules, TenantOverview, TenantStatus } from '../types';
import { useTenant } from '../src/contexts/TenantContext';

const BILLING_MODEL_OPTIONS: Array<{
  value: TenantBillingModel;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    value: 'PERCENT_SALES',
    label: '% sobre Vendas',
    shortLabel: '% Vendas',
    description: 'Percentual calculado sobre o volume de pedidos pagos do cliente.',
  },
  {
    value: 'COMMISSION_RETENTION',
    label: 'Custeio via 1ªs Comissões',
    shortLabel: '1ªs Comissões',
    description: 'As primeiras comissões do mês de cada Afiliado/Gestor custeiam a plataforma até o teto R$.',
  },
  {
    value: 'HYBRID',
    label: 'Híbrido (Ambos)',
    shortLabel: '% + 1ªs Comissões',
    description: 'Combina % sobre vendas realizadas com o custeio mensal via 1ªs comissões dos parceiros.',
  },
];

interface SuperAdminTenantsViewProps {
  onOpenStore?: () => void;
}

interface TenantPaymentHistoryItem {
  id: string;
  withdrawalRequestId?: string | null;
  referenceMonth?: string | null;
  dueDate?: string | null;
  salesFeeAvailable: number;
  salesFeePendingSnapshot: number;
  retentionFeeAvailable: number;
  databaseCostAmount: number;
  totalAmount: number;
  ordersCount: number;
  retentionsCount: number;
  status: 'PENDING' | 'PAID' | 'CANCELLED' | string;
  pixKey?: string | null;
  bankName?: string | null;
  beneficiaryName?: string | null;
  createdAt?: string | null;
  paidAt?: string | null;
  receiptUrl?: string | null;
  rejectReason?: string | null;
}

interface TenantPaymentHistoryData {
  tenantId: string;
  tenantName: string;
  nextDueDate?: string | null;
  totalPaid: number;
  totalPending: number;
  totalCancelled: number;
  paidCount: number;
  pendingCount: number;
  cancelledCount: number;
  lastPaidAt?: string | null;
  items: TenantPaymentHistoryItem[];
}

const formatRefMonth = (ref?: string | null) => {
  if (!ref) return '—';
  const parts = ref.split('-');
  if (parts.length === 2) return `${parts[1]}/${parts[0]}`;
  return ref;
};

const formatDateBR = (iso?: string | null) => {
  if (!iso) return '—';
  const normalized = iso.length === 10 ? `${iso}T12:00:00` : iso;
  const d = new Date(normalized);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('pt-BR');
};

const DEFAULT_MODULES: TenantModules = {
  affiliates: true,
  bling: true,
  whatsapp: true,
  mercadopago: true,
  superfrete: true,
  campaigns: true,
  contracts: true,
};

const MODULE_LABELS: { key: keyof TenantModules; label: string; desc: string }[] = [
  { key: 'affiliates', label: 'Afiliados & Rede', desc: 'Comissões, níveis e links de indicação' },
  { key: 'mercadopago', label: 'MercadoPago', desc: 'Checkout Pix e Cartão' },
  { key: 'superfrete', label: 'SuperFrete', desc: 'Cálculo e emissão de etiquetas' },
  { key: 'bling', label: 'Bling ERP', desc: 'Sincronização de pedidos e notas' },
  { key: 'whatsapp', label: 'WhatsApp', desc: 'Réguas e notificações automáticas' },
  { key: 'campaigns', label: 'Campanhas', desc: 'Promoções e metas comerciais' },
  { key: 'contracts', label: 'Contratos', desc: 'Termos e aceite digital' },
];

const STATUS_META: Record<TenantStatus, { label: string; badge: string; icon: React.ReactNode }> = {
  ACTIVE: {
    label: 'Ativo',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: <CheckCircle2 size={12} />,
  },
  TRIAL: {
    label: 'Trial',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: <Clock size={12} />,
  },
  SUSPENDED: {
    label: 'Suspenso',
    badge: 'bg-red-50 text-red-700 border-red-200',
    icon: <PauseCircle size={12} />,
  },
  CANCELLED: {
    label: 'Cancelado',
    badge: 'bg-slate-100 text-slate-600 border-slate-300',
    icon: <XCircle size={12} />,
  },
};

const slugify = (val: string) =>
  val
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const generateStrongPassword = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let out = 'Sb2b@';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out + '!';
};

const SuperAdminTenantsView: React.FC<SuperAdminTenantsViewProps> = () => {
  const { tenant: activeTenant, switchTenantBySlug, refreshTenant } = useTenant();

  const [tenants, setTenants] = useState<TenantOverview[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TenantStatus>('ALL');
  const [period, setPeriod] = useState<'all' | 'month' | '30d'>('month');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  // Modal Create / Edit + Histórico de Pagamentos do Cliente
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'config' | 'history'>('config');
  const [editingTenant, setEditingTenant] = useState<TenantOverview | null>(null);
  const [paymentHistory, setPaymentHistory] = useState<TenantPaymentHistoryData | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'ALL' | 'PAID' | 'PENDING' | 'CANCELLED'>('ALL');
  const [updatingInvoiceId, setUpdatingInvoiceId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [createdCredentials, setCreatedCredentials] = useState<{
    title?: string;
    name: string;
    slug: string;
    email: string;
    password: string;
    requireReset?: boolean;
  } | null>(null);

  // Modal Resetar Senha do Admin do Tenant
  const [resetModalTenant, setResetModalTenant] = useState<TenantOverview | null>(null);
  const [tenantAdmins, setTenantAdmins] = useState<Array<{ id: string; auth_id?: string; name: string; email: string; role: string }>>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [selectedAdminId, setSelectedAdminId] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(true);
  const [requireResetOnLogin, setRequireResetOnLogin] = useState(true);
  const [resettingPassword, setResettingPassword] = useState(false);

  // Geração manual de cobrança (Saques Parceiros) & disparo manual de alerta
  const [generatingBillingId, setGeneratingBillingId] = useState<string | null>(null);
  const [sendingAlertId, setSendingAlertId] = useState<string | null>(null);

  // Modal Dados PIX / Bancários & Alertas da Plataforma (Override sobre Super Admin)
  const [pixModalOpen, setPixModalOpen] = useState(false);
  const [pixLoading, setPixLoading] = useState(false);
  const [pixSaving, setPixSaving] = useState(false);
  const [pixForm, setPixForm] = useState({
    beneficiaryName: 'Plataforma SB2B',
    overridePixKey: '',
    overrideBankName: '',
    overrideAgency: '',
    overrideAccount: '',
    superAdminPixKey: '',
    superAdminBankName: '',
    effectivePixKey: '',
    effectiveBankName: '',
    alertDaysBeforeDue: '5',
    graceDaysAfterDue: '3',
    alertEmailEnabled: true,
    alertWhatsappEnabled: true,
    alertSenderEmail: '',
  });

  // Modal Equipe Super Admin
  const [saModalOpen, setSaModalOpen] = useState(false);
  const [saLoading, setSaLoading] = useState(false);
  const [saSaving, setSaSaving] = useState(false);
  const [saList, setSaList] = useState<Array<{
    id: string;
    auth_id?: string;
    name: string;
    email: string;
    phone?: string | null;
    joined_at?: string;
    deleted_at?: string | null;
    is_self?: boolean;
  }>>([]);
  const [saForm, setSaForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    requireReset: true,
  });
  const [showSaPassword, setShowSaPassword] = useState(true);
  const [saModalError, setSaModalError] = useState<string | null>(null);
  const [saCredentialsBanner, setSaCredentialsBanner] = useState<{
    title: string;
    email: string;
    password: string;
  } | null>(null);

  const [form, setForm] = useState({
    name: '',
    legal_name: '',
    cnpj: '',
    slug: '',
    custom_domain: '',
    logo_url: '',
    owner_name: '',
    owner_email: '',
    owner_phone: '',
    status: 'ACTIVE' as TenantStatus,
    billing_model: 'PERCENT_SALES' as TenantBillingModel,
    platform_fee_percent: '3.00',
    monthly_commission_fee_amount: '0.00',
    database_cost_amount: '0.00',
    billing_cycle_day: '5',
    next_due_date: '',
    notes: '',
    enabled_modules: { ...DEFAULT_MODULES },
    admin_name: 'Administrador',
    admin_email: '',
    admin_password: '',
  });

  const getPeriodBounds = useCallback(() => {
    const now = new Date();
    if (period === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
      return { p_start_date: start.toISOString(), p_end_date: null };
    }
    if (period === '30d') {
      const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      return { p_start_date: start.toISOString(), p_end_date: null };
    }
    return { p_start_date: null, p_end_date: null };
  }, [period]);

  const loadTenants = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const bounds = getPeriodBounds();
      const { data, error } = await supabase.rpc('get_tenants_overview', bounds);
      if (error) throw error;
      const mapped: TenantOverview[] = (data || []).map((row: any) => ({
        ...row,
        platform_fee_percent: Number(row.platform_fee_percent || 0),
        billing_model: (row.billing_model || 'PERCENT_SALES') as TenantBillingModel,
        monthly_commission_fee_amount: Number(row.monthly_commission_fee_amount || 0),
        database_cost_amount: Number(row.database_cost_amount || 0),
        users_count: Number(row.users_count || 0),
        products_count: Number(row.products_count || 0),
        orders_count: Number(row.orders_count || 0),
        paid_orders_count: Number(row.paid_orders_count || 0),
        gmv_total: Number(row.gmv_total || 0),
        platform_fee_due: Number(row.platform_fee_due || 0),
        platform_fee_pending: Number(row.platform_fee_pending || 0),
        platform_fee_available: Number(row.platform_fee_available || 0),
        platform_retention_due: Number(row.platform_retention_due || 0),
        platform_retention_pending: Number(row.platform_retention_pending || 0),
        platform_retention_available: Number(row.platform_retention_available || 0),
        retained_partners_count: Number(row.retained_partners_count || 0),
        total_platform_due: Number(row.total_platform_due ?? (Number(row.platform_fee_due || 0) + Number(row.platform_retention_due || 0) + Number(row.database_cost_amount || 0))),
        next_billing_available_total: Number(row.next_billing_available_total ?? (Number(row.platform_fee_available || 0) + Number(row.platform_retention_available || 0) + Number(row.database_cost_amount || 0))),
        open_billing_withdrawals_count: Number(row.open_billing_withdrawals_count || 0),
        open_billing_withdrawals_total: Number(row.open_billing_withdrawals_total || 0),
        enabled_modules: { ...DEFAULT_MODULES, ...(row.enabled_modules || {}) },
      }));
      setTenants(mapped);
    } catch (err: any) {
      console.error('[SuperAdmin] Erro ao carregar clientes:', err);
      setErrorMsg(err?.message || 'Erro ao carregar lista de clientes.');
    } finally {
      setLoading(false);
    }
  }, [getPeriodBounds]);

  useEffect(() => {
    loadTenants();
  }, [loadTenants]);

  const kpis = useMemo(() => {
    const total = tenants.length;
    const active = tenants.filter(t => t.status === 'ACTIVE').length;
    const trial = tenants.filter(t => t.status === 'TRIAL').length;
    const suspended = tenants.filter(t => t.status === 'SUSPENDED' || t.status === 'CANCELLED').length;
    const totalGmv = tenants.reduce((acc, t) => acc + t.gmv_total, 0);
    const totalSalesFeePending = tenants.reduce((acc, t) => acc + t.platform_fee_pending, 0);
    const totalSalesFeeAvailable = tenants.reduce((acc, t) => acc + t.platform_fee_available, 0);
    const totalRetentionPending = tenants.reduce((acc, t) => acc + t.platform_retention_pending, 0);
    const totalRetentionAvailable = tenants.reduce((acc, t) => acc + t.platform_retention_available, 0);
    const totalDatabaseCost = tenants.reduce((acc, t) => acc + t.database_cost_amount, 0);
    const totalNextBillingAvailable = tenants.reduce((acc, t) => acc + t.next_billing_available_total, 0);
    const totalOpenWithdrawalsCount = tenants.reduce((acc, t) => acc + t.open_billing_withdrawals_count, 0);
    const totalOpenWithdrawalsAmount = tenants.reduce((acc, t) => acc + t.open_billing_withdrawals_total, 0);
    const totalSalesFeeRevenue = tenants.reduce((acc, t) => acc + t.platform_fee_due, 0);
    const totalRetentionRevenue = tenants.reduce((acc, t) => acc + t.platform_retention_due, 0);
    const totalPlatformRevenue = tenants.reduce((acc, t) => acc + t.total_platform_due, 0);
    const totalRetainedPartners = tenants.reduce((acc, t) => acc + t.retained_partners_count, 0);
    const retentionTenantsCount = tenants.filter(
      t => (t.billing_model === 'COMMISSION_RETENTION' || t.billing_model === 'HYBRID') && t.monthly_commission_fee_amount > 0
    ).length;
    const avgFee = total > 0
      ? tenants.reduce((acc, t) => acc + t.platform_fee_percent, 0) / total
      : 0;
    return {
      total,
      active,
      trial,
      suspended,
      totalGmv,
      totalSalesFeePending,
      totalSalesFeeAvailable,
      totalRetentionPending,
      totalRetentionAvailable,
      totalDatabaseCost,
      totalNextBillingAvailable,
      totalOpenWithdrawalsCount,
      totalOpenWithdrawalsAmount,
      totalSalesFeeRevenue,
      totalRetentionRevenue,
      totalPlatformRevenue,
      totalRetainedPartners,
      retentionTenantsCount,
      avgFee,
    };
  }, [tenants]);

  const filteredTenants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tenants.filter(t => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        (t.legal_name || '').toLowerCase().includes(q) ||
        (t.cnpj || '').toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        (t.custom_domain || '').toLowerCase().includes(q) ||
        (t.owner_email || '').toLowerCase().includes(q)
      );
    });
  }, [tenants, search, statusFilter]);

  const currentEditingTenant = useMemo(() => {
    if (!editingTenant) return null;
    return tenants.find(t => t.id === editingTenant.id) || editingTenant;
  }, [tenants, editingTenant]);

  const filteredPaymentItems = useMemo(() => {
    const list = paymentHistory?.items || [];
    if (historyStatusFilter === 'ALL') return list;
    return list.filter(item => item.status === historyStatusFilter);
  }, [paymentHistory, historyStatusFilter]);

  const loadTenantPaymentHistory = useCallback(async (tenantId: string) => {
    setLoadingHistory(true);
    setHistoryError(null);
    try {
      const { data, error } = await supabase.rpc('super_admin_get_tenant_payment_history', {
        p_tenant_id: tenantId,
      });
      if (error) throw error;
      const raw = (data || {}) as any;
      const items: TenantPaymentHistoryItem[] = Array.isArray(raw.items)
        ? raw.items.map((item: any) => ({
            ...item,
            salesFeeAvailable: Number(item.salesFeeAvailable || 0),
            salesFeePendingSnapshot: Number(item.salesFeePendingSnapshot || 0),
            retentionFeeAvailable: Number(item.retentionFeeAvailable || 0),
            databaseCostAmount: Number(item.databaseCostAmount || 0),
            totalAmount: Number(item.totalAmount || 0),
            ordersCount: Number(item.ordersCount || 0),
            retentionsCount: Number(item.retentionsCount || 0),
          }))
        : [];

      setPaymentHistory({
        tenantId: raw.tenantId || tenantId,
        tenantName: raw.tenantName || '',
        nextDueDate: raw.nextDueDate || null,
        totalPaid: Number(raw.totalPaid || 0),
        totalPending: Number(raw.totalPending || 0),
        totalCancelled: Number(raw.totalCancelled || 0),
        paidCount: Number(raw.paidCount || 0),
        pendingCount: Number(raw.pendingCount || 0),
        cancelledCount: Number(raw.cancelledCount || 0),
        lastPaidAt: raw.lastPaidAt || null,
        items,
      });
    } catch (err: any) {
      console.error('[SuperAdmin] Erro ao carregar histórico de pagamentos:', err);
      setHistoryError(err?.message || 'Erro ao carregar histórico de pagamentos do cliente.');
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const handleUpdateInvoiceStatus = async (item: TenantPaymentHistoryItem, nextStatus: 'PAID' | 'CANCELLED') => {
    if (!currentEditingTenant) return;
    let reason: string | null = null;

    if (nextStatus === 'PAID') {
      const ok = window.confirm(
        `Confirmar recebimento da fatura de R$ ${formatCurrency(item.totalAmount)} (venc. ${formatDateBR(item.dueDate)}) de "${currentEditingTenant.name}"?`
      );
      if (!ok) return;
    } else {
      const input = window.prompt(
        `Deseja cancelar a fatura de R$ ${formatCurrency(item.totalAmount)} (venc. ${formatDateBR(item.dueDate)})?\nOs pedidos e retenções vinculados voltarão a ficar disponíveis para o próximo ciclo.\n\nInforme o motivo (opcional):`,
        'Cancelado pelo Super Admin'
      );
      if (input === null) return;
      reason = input.trim() || 'Cancelado pelo Super Admin';
    }

    setUpdatingInvoiceId(item.id);
    setHistoryError(null);
    setSuccessMsg(null);
    try {
      const { error } = await supabase.rpc('super_admin_update_billing_invoice_status', {
        p_invoice_id: item.id,
        p_status: nextStatus,
        p_reason: reason,
      });
      if (error) throw error;
      setSuccessMsg(
        nextStatus === 'PAID'
          ? `Pagamento de R$ ${formatCurrency(item.totalAmount)} confirmado para "${currentEditingTenant.name}"!`
          : `Fatura de R$ ${formatCurrency(item.totalAmount)} cancelada com sucesso.`
      );
      await Promise.all([
        loadTenantPaymentHistory(currentEditingTenant.id),
        loadTenants(),
      ]);
    } catch (err: any) {
      setHistoryError(err?.message || 'Erro ao atualizar status da fatura.');
    } finally {
      setUpdatingInvoiceId(null);
    }
  };

  const openCreateModal = () => {
    setEditingTenant(null);
    setModalTab('config');
    setPaymentHistory(null);
    setHistoryError(null);
    setHistoryStatusFilter('ALL');
    setErrorMsg(null);
    setForm({
      name: '',
      legal_name: '',
      cnpj: '',
      slug: '',
      custom_domain: '',
      logo_url: '',
      owner_name: '',
      owner_email: '',
      owner_phone: '',
      status: 'ACTIVE',
      billing_model: 'PERCENT_SALES',
      platform_fee_percent: '3.00',
      monthly_commission_fee_amount: '0.00',
      database_cost_amount: '0.00',
      billing_cycle_day: '5',
      next_due_date: '',
      notes: '',
      enabled_modules: { ...DEFAULT_MODULES },
      admin_name: 'Administrador',
      admin_email: '',
      admin_password: generateStrongPassword(),
    });
    setModalOpen(true);
  };

  const openEditModal = (t: TenantOverview, initialTab: 'config' | 'history' = 'config') => {
    setEditingTenant(t);
    setModalTab(initialTab);
    setPaymentHistory(null);
    setHistoryError(null);
    setHistoryStatusFilter('ALL');
    setErrorMsg(null);
    setForm({
      name: t.name || '',
      legal_name: t.legal_name || '',
      cnpj: t.cnpj || '',
      slug: t.slug || '',
      custom_domain: t.custom_domain || '',
      logo_url: t.logo_url || '',
      owner_name: t.owner_name || '',
      owner_email: t.owner_email || '',
      owner_phone: t.owner_phone || '',
      status: t.status,
      billing_model: t.billing_model || 'PERCENT_SALES',
      platform_fee_percent: Number(t.platform_fee_percent || 0).toFixed(2),
      monthly_commission_fee_amount: Number(t.monthly_commission_fee_amount || 0).toFixed(2),
      database_cost_amount: Number(t.database_cost_amount || 0).toFixed(2),
      billing_cycle_day: String(t.billing_cycle_day || 5),
      next_due_date: t.next_due_date || '',
      notes: t.notes || '',
      enabled_modules: { ...DEFAULT_MODULES, ...(t.enabled_modules || {}) },
      admin_name: '',
      admin_email: '',
      admin_password: '',
    });
    setModalOpen(true);
    if (initialTab === 'history') {
      void loadTenantPaymentHistory(t.id);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const cleanName = file.name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9.-]/g, '_');
      const path = `tenants/${form.slug || 'novo'}_${Date.now()}_${cleanName}`;
      const { data, error } = await supabase.storage
        .from('SB2B-images')
        .upload(path, file, { contentType: file.type || 'image/png', upsert: true });
      if (error) throw error;
      const { data: pub } = supabase.storage.from('SB2B-images').getPublicUrl(data.path);
      setForm(prev => ({ ...prev, logo_url: pub.publicUrl }));
    } catch (err: any) {
      setErrorMsg('Erro ao enviar logotipo: ' + (err?.message || 'falha no upload'));
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const usesPercent = form.billing_model === 'PERCENT_SALES' || form.billing_model === 'HYBRID';
      const usesRetention = form.billing_model === 'COMMISSION_RETENTION' || form.billing_model === 'HYBRID';

      const feeNum = usesPercent ? parseFloat(form.platform_fee_percent.replace(',', '.')) : 0;
      if (isNaN(feeNum) || feeNum < 0 || feeNum > 100) {
        throw new Error('Informe um percentual sobre vendas válido entre 0% e 100%.');
      }

      const monthlyRetentionNum = usesRetention
        ? parseFloat((form.monthly_commission_fee_amount || '0').replace(',', '.'))
        : 0;
      if (isNaN(monthlyRetentionNum) || monthlyRetentionNum < 0) {
        throw new Error('Informe um valor mensal de custeio (R$) válido.');
      }
      if (usesRetention && monthlyRetentionNum <= 0) {
        throw new Error('Informe um valor mensal maior que R$ 0,00 para o custeio via primeiras comissões.');
      }

      const dbCostNum = parseFloat((form.database_cost_amount || '0').replace(',', '.'));
      if (isNaN(dbCostNum) || dbCostNum < 0) {
        throw new Error('Informe um custo mensal de banco de dados (R$) válido.');
      }

      const cycleDay = Math.min(28, Math.max(1, parseInt(form.billing_cycle_day || '5', 10) || 5));

      if (editingTenant) {
        const { error } = await supabase.rpc('super_admin_update_tenant', {
          p_tenant_id: editingTenant.id,
          p_name: form.name,
          p_slug: form.slug,
          p_legal_name: form.legal_name || null,
          p_cnpj: form.cnpj || null,
          p_custom_domain: form.custom_domain || null,
          p_logo_url: form.logo_url || '',
          p_owner_name: form.owner_name || null,
          p_owner_email: form.owner_email || null,
          p_owner_phone: form.owner_phone || null,
          p_status: form.status,
          p_platform_fee_percent: feeNum,
          p_billing_cycle_day: cycleDay,
          p_next_due_date: form.next_due_date || null,
          p_enabled_modules: form.enabled_modules,
          p_notes: form.notes || null,
          p_billing_model: form.billing_model,
          p_monthly_commission_fee_amount: monthlyRetentionNum,
          p_database_cost_amount: dbCostNum,
        });
        if (error) throw error;
        setSuccessMsg(`Cliente "${form.name}" atualizado com sucesso.`);
        setModalOpen(false);
        await loadTenants();
        if (activeTenant?.id === editingTenant.id) {
          await refreshTenant();
        }
      } else {
        if (!form.admin_email.trim()) {
          throw new Error('Informe o e-mail do primeiro usuário Administrador do cliente.');
        }
        if (form.admin_password.length < 8) {
          throw new Error('A senha do administrador deve ter pelo menos 8 caracteres.');
        }

        const { data, error } = await supabase.rpc('super_admin_create_tenant_with_admin', {
          p_name: form.name,
          p_slug: form.slug || slugify(form.name),
          p_admin_email: form.admin_email.trim(),
          p_admin_password: form.admin_password,
          p_admin_name: form.admin_name.trim() || 'Administrador',
          p_legal_name: form.legal_name || null,
          p_cnpj: form.cnpj || null,
          p_custom_domain: form.custom_domain || null,
          p_logo_url: form.logo_url || null,
          p_owner_name: form.owner_name || form.admin_name || null,
          p_owner_email: form.owner_email || form.admin_email || null,
          p_owner_phone: form.owner_phone || null,
          p_status: form.status,
          p_platform_fee_percent: feeNum,
          p_billing_cycle_day: cycleDay,
          p_next_due_date: form.next_due_date || null,
          p_enabled_modules: form.enabled_modules,
          p_notes: form.notes || null,
          p_billing_model: form.billing_model,
          p_monthly_commission_fee_amount: monthlyRetentionNum,
          p_database_cost_amount: dbCostNum,
        });
        if (error) throw error;

        setCreatedCredentials({
          name: form.name,
          slug: data?.slug || form.slug,
          email: form.admin_email.trim().toLowerCase(),
          password: form.admin_password,
        });
        setModalOpen(false);
        await loadTenants();
      }
    } catch (err: any) {
      console.error('[SuperAdmin] Erro ao salvar cliente:', err);
      setErrorMsg(err?.message || 'Erro ao salvar cliente.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusToggle = async (t: TenantOverview) => {
    if (t.is_default && t.status === 'ACTIVE') {
      setErrorMsg('O tenant padrão não pode ser suspenso.');
      return;
    }
    const nextStatus: TenantStatus = t.status === 'SUSPENDED' || t.status === 'CANCELLED' ? 'ACTIVE' : 'SUSPENDED';
    const verb = nextStatus === 'SUSPENDED' ? 'suspender' : 'reativar';
    if (!window.confirm(`Deseja realmente ${verb} o cliente "${t.name}"?`)) return;

    try {
      const { error } = await supabase.rpc('super_admin_update_tenant', {
        p_tenant_id: t.id,
        p_name: t.name,
        p_slug: t.slug,
        p_legal_name: t.legal_name || null,
        p_cnpj: t.cnpj || null,
        p_custom_domain: t.custom_domain || null,
        p_logo_url: t.logo_url || null,
        p_owner_name: t.owner_name || null,
        p_owner_email: t.owner_email || null,
        p_owner_phone: t.owner_phone || null,
        p_status: nextStatus,
        p_platform_fee_percent: t.platform_fee_percent,
        p_billing_cycle_day: t.billing_cycle_day || 5,
        p_next_due_date: t.next_due_date || null,
        p_enabled_modules: t.enabled_modules,
        p_notes: t.notes || null,
        p_billing_model: t.billing_model || 'PERCENT_SALES',
        p_monthly_commission_fee_amount: t.monthly_commission_fee_amount || 0,
        p_database_cost_amount: t.database_cost_amount || 0,
      });
      if (error) throw error;
      setSuccessMsg(`Cliente "${t.name}" alterado para ${STATUS_META[nextStatus].label}.`);
      await loadTenants();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao atualizar status.');
    }
  };

  const copyTenantUrl = (t: TenantOverview) => {
    const url = t.custom_domain
      ? `https://${t.custom_domain}`
      : `${window.location.origin}/?tenant=${t.slug}`;
    navigator.clipboard.writeText(url);
    setCopiedSlug(t.slug);
    setTimeout(() => setCopiedSlug(null), 2000);
  };

  const openPixModal = async () => {
    setPixModalOpen(true);
    setPixLoading(true);
    setErrorMsg(null);
    try {
      const { data, error } = await supabase.rpc('get_platform_billing_settings');
      if (error) throw error;
      if (data && typeof data === 'object') {
        setPixForm({
          beneficiaryName: (data as any).beneficiaryName || 'Plataforma SB2B',
          overridePixKey: (data as any).overridePixKey || '',
          overrideBankName: (data as any).overrideBankName || '',
          overrideAgency: (data as any).overrideAgency || '',
          overrideAccount: (data as any).overrideAccount || '',
          superAdminPixKey: (data as any).superAdminPixKey || '',
          superAdminBankName: (data as any).superAdminBankName || '',
          effectivePixKey: (data as any).effectivePixKey || '',
          effectiveBankName: (data as any).effectiveBankName || '',
          alertDaysBeforeDue: String((data as any).alertDaysBeforeDue ?? 5),
          graceDaysAfterDue: String((data as any).graceDaysAfterDue ?? 3),
          alertEmailEnabled: (data as any).alertEmailEnabled !== false,
          alertWhatsappEnabled: (data as any).alertWhatsappEnabled !== false,
          alertSenderEmail: (data as any).alertSenderEmail || '',
        });
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao carregar dados bancários/PIX da plataforma.');
    } finally {
      setPixLoading(false);
    }
  };

  const handleSavePixSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setPixSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const alertDays = Math.min(30, Math.max(1, parseInt(pixForm.alertDaysBeforeDue || '5', 10) || 5));
      const graceDays = Math.min(30, Math.max(0, parseInt(pixForm.graceDaysAfterDue || '3', 10) || 0));

      const { data, error } = await supabase.rpc('upsert_platform_billing_settings', {
        p_beneficiary_name: pixForm.beneficiaryName,
        p_pix_key: pixForm.overridePixKey || null,
        p_bank_name: pixForm.overrideBankName || null,
        p_agency: pixForm.overrideAgency || null,
        p_account: pixForm.overrideAccount || null,
        p_alert_days_before_due: alertDays,
        p_grace_days_after_due: graceDays,
        p_alert_email_enabled: pixForm.alertEmailEnabled,
        p_alert_whatsapp_enabled: pixForm.alertWhatsappEnabled,
        p_alert_sender_email: pixForm.alertSenderEmail || null,
      });
      if (error) throw error;
      if (data && typeof data === 'object') {
        setPixForm(prev => ({
          ...prev,
          effectivePixKey: (data as any).effectivePixKey || '',
          effectiveBankName: (data as any).effectiveBankName || '',
        }));
      }
      setSuccessMsg('Configurações de PIX e Alertas de Vencimento salvas com sucesso!');
      setPixModalOpen(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao salvar dados PIX e alertas.');
    } finally {
      setPixSaving(false);
    }
  };

  const handleSendManualAlert = async (t: TenantOverview) => {
    if (!window.confirm(`Enviar agora o alerta de vencimento (E-mail/WhatsApp) com informativo de desativação para "${t.name}"?`)) return;
    setSendingAlertId(t.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const { data, error } = await supabase.functions.invoke('send-platform-billing-alerts', {
        body: { tenantId: t.id, force: true },
      });
      if (error) throw error;
      const first = (data as any)?.results?.[0];
      if (!first) {
        setSuccessMsg(`O cliente "${t.name}" ainda não está dentro da janela de alerta ou não possui valor em aberto/disponível.`);
      } else {
        setSuccessMsg(
          `Alerta processado para "${t.name}" — E-mail: ${first.email || 'ignorado'} | WhatsApp: ${first.whatsapp || 'ignorado'}.`
        );
      }
    } catch (err: any) {
      setErrorMsg(
        'Não foi possível disparar o alerta externo (verifique se a Edge Function send-platform-billing-alerts está publicada): ' +
          (err?.message || 'erro de rede')
      );
    } finally {
      setSendingAlertId(null);
    }
  };

  const handleGenerateBilling = async (t: TenantOverview) => {
    const dueLabel = t.next_due_date
      ? new Date(t.next_due_date + 'T12:00:00').toLocaleDateString('pt-BR')
      : new Date().toLocaleDateString('pt-BR');

    const lines = [
      `Gerar registro em "Saques Parceiros" do cliente "${t.name}"?`,
      ``,
      `• % Vendas Disponível (> 7 dias CDC): R$ ${formatCurrency(t.platform_fee_available)}`,
      `• % Vendas Pendente (≤ 7 dias — fica p/ próximo ciclo): R$ ${formatCurrency(t.platform_fee_pending)}`,
      `• Custeio 1ªs Comissões Disponível (> 7 dias): R$ ${formatCurrency(t.platform_retention_available)}`,
      `• Custo Mensal Banco de Dados: R$ ${formatCurrency(t.database_cost_amount)}`,
      `-----------------------------------------`,
      `TOTAL A COBRAR AGORA: R$ ${formatCurrency(t.next_billing_available_total)}`,
      `Vencimento: ${dueLabel} (próximo vencimento avançará +1 mês)`,
    ];

    if (!window.confirm(lines.join('\n'))) return;

    setGeneratingBillingId(t.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const { data, error } = await supabase.rpc('generate_tenant_platform_billing', {
        p_tenant_id: t.id,
        p_force: true,
      });
      if (error) throw error;
      const total = Number((data as any)?.total_amount || 0);
      const nextDue = (data as any)?.next_due_date
        ? new Date((data as any).next_due_date + 'T12:00:00').toLocaleDateString('pt-BR')
        : '';
      setSuccessMsg(
        `Cobrança de R$ ${formatCurrency(total)} registrada em Saques Parceiros de "${t.name}"!` +
          (nextDue ? ` Próximo vencimento atualizado para ${nextDue}.` : '')
      );
      await loadTenants();
      if (modalOpen && editingTenant?.id === t.id) {
        await loadTenantPaymentHistory(t.id);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao gerar cobrança da plataforma.');
    } finally {
      setGeneratingBillingId(null);
    }
  };

  const loadSuperAdmins = async () => {
    setSaLoading(true);
    setSaModalError(null);
    try {
      const { data, error } = await supabase.rpc('super_admin_list_super_admins');
      if (error) throw error;
      setSaList(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setSaModalError(err?.message || 'Erro ao carregar equipe Super Admin.');
    } finally {
      setSaLoading(false);
    }
  };

  const openSuperAdminModal = async () => {
    setSaModalOpen(true);
    setSaModalError(null);
    setSaCredentialsBanner(null);
    setSaForm({
      name: '',
      email: '',
      phone: '',
      password: generateStrongPassword(),
      requireReset: true,
    });
    setShowSaPassword(true);
    await loadSuperAdmins();
  };

  const handleCreateSuperAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaSaving(true);
    setSaModalError(null);
    setSaCredentialsBanner(null);
    try {
      if (!saForm.name.trim()) throw new Error('Informe o nome do Super Admin.');
      if (!saForm.email.trim()) throw new Error('Informe o e-mail de login.');
      if (saForm.password.length < 8) throw new Error('A senha deve ter no mínimo 8 caracteres.');

      const { error } = await supabase.rpc('super_admin_create_super_admin', {
        p_name: saForm.name.trim(),
        p_email: saForm.email.trim(),
        p_password: saForm.password,
        p_phone: saForm.phone.trim() || null,
        p_require_reset: saForm.requireReset,
      });
      if (error) throw error;

      setSaCredentialsBanner({
        title: `Super Admin "${saForm.name.trim()}" criado com sucesso!`,
        email: saForm.email.trim().toLowerCase(),
        password: saForm.password,
      });
      setSaForm({
        name: '',
        email: '',
        phone: '',
        password: generateStrongPassword(),
        requireReset: true,
      });
      await loadSuperAdmins();
    } catch (err: any) {
      setSaModalError(err?.message || 'Erro ao criar usuário Super Admin.');
    } finally {
      setSaSaving(false);
    }
  };

  const handleToggleSuperAdminStatus = async (sa: { id: string; name: string; deleted_at?: string | null }) => {
    const activating = Boolean(sa.deleted_at);
    const verb = activating ? 'reativar' : 'desativar';
    if (!window.confirm(`Deseja realmente ${verb} o Super Admin "${sa.name}"?`)) return;
    setSaModalError(null);
    try {
      const { error } = await supabase.rpc('super_admin_toggle_super_admin_status', {
        p_target_user_id: sa.id,
        p_active: activating,
      });
      if (error) throw error;
      await loadSuperAdmins();
    } catch (err: any) {
      setSaModalError(err?.message || `Erro ao ${verb} Super Admin.`);
    }
  };

  const handleQuickResetSuperAdminPassword = async (sa: { id: string; name: string; email: string }) => {
    if (!window.confirm(`Gerar nova senha temporária para o Super Admin "${sa.name}" (${sa.email})?`)) return;
    setSaModalError(null);
    setSaCredentialsBanner(null);
    try {
      const newPass = generateStrongPassword();
      const { error } = await supabase.rpc('admin_reset_user_password', {
        p_target_user_id: sa.id,
        p_new_password: newPass,
        p_require_reset: true,
      });
      if (error) throw error;
      setSaCredentialsBanner({
        title: `Senha de "${sa.name}" redefinida (troca obrigatória no login)`,
        email: sa.email,
        password: newPass,
      });
    } catch (err: any) {
      setSaModalError(err?.message || 'Erro ao redefinir senha do Super Admin.');
    }
  };

  const openResetPasswordModal = async (t: TenantOverview) => {
    setResetModalTenant(t);
    setTenantAdmins([]);
    setSelectedAdminId('');
    setResetPassword(generateStrongPassword());
    setShowResetPassword(true);
    setRequireResetOnLogin(true);
    setErrorMsg(null);
    setLoadingAdmins(true);
    try {
      const { data, error } = await supabase.rpc('super_admin_get_tenant_admins', {
        p_tenant_id: t.id,
      });
      if (error) throw error;
      const list = data || [];
      setTenantAdmins(list);
      if (list.length > 0) {
        setSelectedAdminId(list[0].id);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao buscar administradores deste cliente.');
    } finally {
      setLoadingAdmins(false);
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalTenant || !selectedAdminId) return;
    if (resetPassword.length < 8) {
      setErrorMsg('A nova senha deve ter no mínimo 8 caracteres.');
      return;
    }

    setResettingPassword(true);
    setErrorMsg(null);
    try {
      const { data, error } = await supabase.rpc('admin_reset_user_password', {
        p_target_user_id: selectedAdminId,
        p_new_password: resetPassword,
        p_require_reset: requireResetOnLogin,
      });
      if (error) throw error;

      const targetAdmin = tenantAdmins.find(a => a.id === selectedAdminId);
      setCreatedCredentials({
        title: `Senha do administrador de "${resetModalTenant.name}" redefinida com sucesso!`,
        name: resetModalTenant.name,
        slug: resetModalTenant.slug,
        email: data?.email || targetAdmin?.email || '',
        password: resetPassword,
        requireReset: requireResetOnLogin,
      });
      setResetModalTenant(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao resetar senha do administrador.');
    } finally {
      setResettingPassword(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-5 pb-12 space-y-3.5">
      {/* Header Executivo */}
      <div className="bg-[#0f172a] text-white rounded-2xl p-4 sm:p-5 border border-slate-800 shadow-md flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[10px] font-black uppercase tracking-[0.18em]">
            <ShieldCheck size={12} /> Painel Master • Super Admin
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight">
            Gestão de Clientes <span className="text-emerald-400">Multi-Tenant</span>
          </h1>
          <p className="text-xs text-slate-400 max-w-2xl">
            Provisione empresas isoladas, configure % sobre vendas, custeio via 1ªs comissões e custo de banco de dados com cobrança automática.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-slate-900 border border-slate-700 rounded-xl p-1 text-xs font-bold">
            {([
              { id: 'month', label: 'Este mês' },
              { id: '30d', label: '30 dias' },
              { id: 'all', label: 'Tudo' },
            ] as const).map(opt => (
              <button
                key={opt.id}
                onClick={() => setPeriod(opt.id)}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  period === opt.id
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            onClick={loadTenants}
            disabled={loading}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors"
            title="Atualizar métricas"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            onClick={openSuperAdminModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-black uppercase tracking-wider transition-all"
            title="Gerenciar usuários Super Admin da plataforma"
          >
            <Users size={14} className="text-emerald-400" /> Super Admins
          </button>

          <button
            onClick={openPixModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-black uppercase tracking-wider transition-all"
            title="Configurar Chave PIX e régua de alertas de vencimento da plataforma"
          >
            <Bell size={14} className="text-emerald-400" /> PIX & Alertas
          </button>

          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider shadow-md transition-all active:scale-95"
          >
            <Plus size={15} /> Novo Cliente
          </button>
        </div>
      </div>

      {/* Alertas */}
      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} /> {errorMsg}
          </div>
          <button onClick={() => setErrorMsg(null)} className="p-1 hover:bg-red-100 rounded-lg">
            <X size={15} />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} /> {successMsg}
          </div>
          <button onClick={() => setSuccessMsg(null)} className="p-1 hover:bg-emerald-100 rounded-lg">
            <X size={15} />
          </button>
        </div>
      )}

      {/* Card de Credenciais recém-criadas ou redefinidas */}
      {createdCredentials && (
        <div className="bg-emerald-950 text-white border border-emerald-700 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-md">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-emerald-300 text-xs font-black uppercase tracking-wider">
              <KeyRound size={15} /> {createdCredentials.title || `Cliente "${createdCredentials.name}" provisionado com sucesso!`}
            </div>
            <p className="text-xs text-slate-300">
              URL de acesso: <code className="bg-black/30 px-2 py-0.5 rounded font-mono text-emerald-200">{window.location.origin}/?tenant={createdCredentials.slug}</code>
            </p>
            <p className="text-xs text-slate-300">
              Admin: <strong className="text-white">{createdCredentials.email}</strong> • Nova Senha: <code className="bg-black/30 px-2 py-0.5 rounded font-mono text-amber-300">{createdCredentials.password}</code>
              {createdCredentials.requireReset && (
                <span className="ml-2 text-[10px] font-bold uppercase bg-amber-500/20 text-amber-200 px-2 py-0.5 rounded">
                  Troca obrigatória no login
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                navigator.clipboard.writeText(
                  `Empresa: ${createdCredentials.name}\nURL: ${window.location.origin}/?tenant=${createdCredentials.slug}\nAdmin: ${createdCredentials.email}\nSenha: ${createdCredentials.password}`
                );
                setSuccessMsg('Credenciais copiadas para a área de transferência!');
              }}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black uppercase tracking-wider flex items-center gap-1.5"
            >
              <Copy size={14} /> Copiar Acesso
            </button>
            <button
              onClick={() => setCreatedCredentials(null)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {/* KPIs Globais */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Clientes (Tenants)</span>
            <div className="w-7 h-7 rounded-lg bg-slate-100 text-[#002b5c] flex items-center justify-center">
              <Building2 size={14} />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 tabular-nums leading-tight">{kpis.total}</div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold">
            <span className="text-emerald-700">{kpis.active} ativos</span>
            {kpis.trial > 0 && <span className="text-amber-600">• {kpis.trial} trial</span>}
            {kpis.suspended > 0 && <span className="text-red-600">• {kpis.suspended} bloq.</span>}
          </div>
        </div>

        <div className="bg-white rounded-xl p-3.5 border border-amber-200 shadow-sm">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-800">Pendente (≤ 7d CDC)</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
              <Clock size={14} />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 tabular-nums leading-tight">
            R$ {formatCurrency(kpis.totalSalesFeePending + kpis.totalRetentionPending)}
          </div>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 truncate">
            % Pedidos: R$ {formatCurrency(kpis.totalSalesFeePending)}
            {kpis.totalRetentionPending > 0 && ` • Custeio: R$ ${formatCurrency(kpis.totalRetentionPending)}`}
          </p>
        </div>

        <div className="bg-white rounded-xl p-3.5 border border-emerald-200 shadow-sm ring-1 ring-emerald-100">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Disponível p/ Cobrança (&gt; 7d)</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <DollarSign size={14} />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-700 tabular-nums leading-tight">
            R$ {formatCurrency(kpis.totalNextBillingAvailable)}
          </div>
          <p className="mt-1 text-[11px] font-semibold text-emerald-700/80 truncate">
            % Disp: R$ {formatCurrency(kpis.totalSalesFeeAvailable)}
            {kpis.totalRetentionAvailable > 0 && ` • Cust: R$ ${formatCurrency(kpis.totalRetentionAvailable)}`}
            {kpis.totalDatabaseCost > 0 && ` • BD: R$ ${formatCurrency(kpis.totalDatabaseCost)}`}
          </p>
        </div>

        <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Em Aberto (Saques)</span>
            <div className="w-7 h-7 rounded-lg bg-slate-100 text-[#1d1d1f] flex items-center justify-center">
              <Receipt size={14} />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 tabular-nums leading-tight">
            R$ {formatCurrency(kpis.totalOpenWithdrawalsAmount)}
          </div>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 truncate">
            {kpis.totalOpenWithdrawalsCount} aguardando pgto • GMV: R$ {formatCurrency(kpis.totalGmv)}
          </p>
        </div>
      </div>

      {/* Barra de Busca e Filtros */}
      <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="relative flex-1 max-w-md">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, CNPJ, slug, domínio ou e-mail..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:bg-white focus:border-[#002b5c] outline-none transition-all"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'ACTIVE', 'TRIAL', 'SUSPENDED', 'CANCELLED'] as const).map(st => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${
                statusFilter === st
                  ? 'bg-[#002b5c] text-white border-[#002b5c]'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {st === 'ALL' ? 'Todos' : STATUS_META[st].label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista de Clientes */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 flex flex-col items-center justify-center gap-2.5">
          <div className="w-8 h-8 border-4 border-slate-200 border-t-[#002b5c] rounded-full animate-spin" />
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Carregando clientes...</p>
        </div>
      ) : filteredTenants.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center space-y-2">
          <Building2 size={32} className="mx-auto text-slate-300" />
          <h3 className="text-sm font-black text-slate-800">Nenhum cliente encontrado</h3>
          <p className="text-xs text-slate-500">Crie o primeiro cliente clicando em "+ Novo Cliente".</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredTenants.map((t) => {
            const st = STATUS_META[t.status] || STATUS_META.ACTIVE;
            const isCurrent = activeTenant?.id === t.id;
            const usesPercent = t.billing_model === 'PERCENT_SALES' || t.billing_model === 'HYBRID';
            const usesRetention = t.billing_model === 'COMMISSION_RETENTION' || t.billing_model === 'HYBRID';
            return (
              <div
                key={t.id}
                className={`bg-white rounded-xl border p-3.5 shadow-sm transition-all hover:border-slate-300 space-y-3 ${
                  isCurrent ? 'border-[#002b5c] ring-1 ring-[#002b5c]/15' : 'border-slate-200'
                }`}
              >
                {/* Linha 1: Identificação completa + Botões de Ação */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden p-1">
                      {t.logo_url ? (
                        <img src={t.logo_url} alt={t.name} className="max-w-full max-h-full object-contain" />
                      ) : (
                        <Building2 size={20} className="text-slate-400" />
                      )}
                    </div>

                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-base font-black text-slate-900 leading-tight">{t.name}</h3>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${st.badge}`}>
                          {st.icon} {st.label}
                        </span>
                        {t.is_default && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#1d1d1f] text-white">
                            Padrão
                          </span>
                        )}
                        {isCurrent && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-sky-50 text-[#002b5c] border border-sky-200">
                            Contexto Atual
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 font-medium">
                        <button
                          onClick={() => copyTenantUrl(t)}
                          className="inline-flex items-center gap-1 text-[#002b5c] hover:underline font-semibold whitespace-nowrap"
                          title="Copiar link de acesso do cliente"
                        >
                          <Globe size={12} className="shrink-0" />
                          <span>{t.custom_domain ? t.custom_domain : `/?tenant=${t.slug}`}</span>
                          {copiedSlug === t.slug ? <Check size={12} className="text-emerald-600 shrink-0" /> : <Copy size={11} className="opacity-60 shrink-0" />}
                        </button>
                        {t.cnpj && <span className="whitespace-nowrap">CNPJ: {t.cnpj}</span>}
                        {t.owner_email && <span className="truncate">{t.owner_email}</span>}
                        {t.owner_phone && <span className="whitespace-nowrap">{t.owner_phone}</span>}
                      </div>
                    </div>
                  </div>

                  {/* Botões de Ação */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleGenerateBilling(t)}
                      disabled={generatingBillingId === t.id || t.next_billing_available_total <= 0}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-100 disabled:text-slate-400 text-white text-[11px] font-bold transition-colors"
                      title="Gerar cobrança disponível (> 7 dias + Custo BD) agora em Saques Parceiros"
                    >
                      <Receipt size={13} /> {generatingBillingId === t.id ? 'Gerando...' : 'Gerar Cobrança'}
                    </button>

                    <button
                      onClick={() => handleSendManualAlert(t)}
                      disabled={sendingAlertId === t.id || (!t.next_due_date && t.open_billing_withdrawals_count === 0) || (t.next_billing_available_total <= 0 && t.open_billing_withdrawals_total <= 0)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 disabled:bg-slate-100 disabled:text-slate-400 border border-amber-200 disabled:border-slate-200 text-amber-800 text-[11px] font-bold transition-colors"
                      title="Disparar lembrete de vencimento (E-mail/WhatsApp) com aviso de desativação"
                    >
                      <Bell size={13} /> {sendingAlertId === t.id ? 'Enviando...' : 'Alertar'}
                    </button>

                    <button
                      onClick={() => openEditModal(t, 'history')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold transition-colors"
                      title="Ver histórico de pagamentos e cobranças deste cliente"
                    >
                      <History size={13} /> Histórico
                    </button>

                    <button
                      onClick={() => openEditModal(t, 'config')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold transition-colors"
                      title="Editar configurações e módulos do cliente"
                    >
                      <Edit3 size={13} /> Editar
                    </button>

                    <button
                      onClick={() => openResetPasswordModal(t)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold transition-colors"
                      title="Resetar senha do administrador deste cliente"
                    >
                      <KeyRound size={13} /> Senha
                    </button>

                    <button
                      onClick={() => switchTenantBySlug(t.slug, 'admin')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#002b5c] hover:bg-[#001f42] text-white text-[11px] font-bold transition-colors"
                      title="Abrir painel administrativo deste cliente"
                    >
                      <Settings size={13} /> Admin
                    </button>

                    <button
                      onClick={() => switchTenantBySlug(t.slug, 'home-comercial')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-[11px] font-bold transition-colors"
                      title="Abrir vitrine/loja deste cliente"
                    >
                      <ExternalLink size={13} /> Loja
                    </button>

                    {!t.is_default && (
                      <button
                        onClick={() => handleQuickStatusToggle(t)}
                        className={`p-1.5 rounded-lg border transition-colors ${
                          t.status === 'SUSPENDED' || t.status === 'CANCELLED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100'
                        }`}
                        title={t.status === 'SUSPENDED' || t.status === 'CANCELLED' ? 'Reativar cliente' : 'Suspender cliente'}
                      >
                        {t.status === 'SUSPENDED' || t.status === 'CANCELLED' ? <PlayCircle size={14} /> : <PauseCircle size={14} />}
                      </button>
                    )}
                  </div>
                </div>

                {/* Linha 2: Métricas + Módulos à esquerda | Painel Financeiro organizado à direita */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-2.5 border-t border-slate-100 items-start">
                  {/* Esquerda: Resumo Operacional + Módulos */}
                  <div className="lg:col-span-5 space-y-2">
                    <div className="grid grid-cols-4 gap-2 bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-1.5 text-center">
                      <div>
                        <div className="text-[9px] font-black uppercase text-slate-400">Usuários</div>
                        <div className="text-xs font-black text-slate-900 tabular-nums">{t.users_count}</div>
                      </div>
                      <div>
                        <div className="text-[9px] font-black uppercase text-slate-400">Produtos</div>
                        <div className="text-xs font-black text-slate-900 tabular-nums">{t.products_count}</div>
                      </div>
                      <div>
                        <div className="text-[9px] font-black uppercase text-slate-400">Pedidos</div>
                        <div className="text-xs font-black text-slate-900 tabular-nums">{t.paid_orders_count}</div>
                      </div>
                      <div>
                        <div className="text-[9px] font-black uppercase text-slate-400">GMV</div>
                        <div className="text-xs font-black text-slate-900 tabular-nums truncate">R$ {formatCurrency(t.gmv_total)}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      {MODULE_LABELS.map(m => (
                        <span
                          key={m.key}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                            t.enabled_modules[m.key]
                              ? 'bg-slate-50 text-slate-700 border-slate-200'
                              : 'bg-slate-50/40 text-slate-300 border-slate-100 line-through'
                          }`}
                        >
                          {m.label}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Direita: Painel de Cobrança Organizado */}
                  <div className="lg:col-span-7 bg-emerald-50/50 border border-emerald-200/80 rounded-xl px-3 py-2 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black uppercase text-emerald-900">
                        <span>
                          {t.billing_model === 'COMMISSION_RETENTION'
                            ? 'Custeio 1ªs Comissões'
                            : t.billing_model === 'HYBRID'
                              ? 'Plano Híbrido'
                              : 'Plano % Vendas'}
                        </span>
                        {usesPercent && (
                          <span className="bg-emerald-700 text-white px-1.5 py-0.5 rounded tabular-nums">
                            {t.platform_fee_percent.toFixed(2).replace('.', ',')}%
                          </span>
                        )}
                        {usesRetention && (
                          <span className="bg-amber-600 text-white px-1.5 py-0.5 rounded tabular-nums">
                            R$ {formatCurrency(t.monthly_commission_fee_amount)}/mês
                          </span>
                        )}
                        {t.database_cost_amount > 0 && (
                          <span className="bg-[#1d1d1f] text-white px-1.5 py-0.5 rounded tabular-nums">
                            BD R$ {formatCurrency(t.database_cost_amount)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-[10px] font-bold text-slate-600">
                        {t.next_due_date && (
                          <span className="tabular-nums">
                            Venc. <strong className="text-slate-900">{new Date(t.next_due_date + 'T12:00:00').toLocaleDateString('pt-BR')}</strong>
                          </span>
                        )}
                        {t.open_billing_withdrawals_count > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-white border border-slate-300 text-[#1d1d1f] font-black tabular-nums">
                            {t.open_billing_withdrawals_count} aberto: R$ {formatCurrency(t.open_billing_withdrawals_total)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="bg-amber-50/90 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                        <div className="text-[9px] font-black uppercase text-amber-800">Pendente (≤7d)</div>
                        <div className="text-xs font-black text-amber-950 tabular-nums">
                          R$ {formatCurrency(t.platform_fee_pending + t.platform_retention_pending)}
                        </div>
                      </div>

                      <div className="bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5">
                        <div className="text-[9px] font-black uppercase text-emerald-700">% Disp. (&gt;7d)</div>
                        <div className="text-xs font-black text-emerald-800 tabular-nums">
                          R$ {formatCurrency(t.platform_fee_available)}
                        </div>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                        <div className="text-[9px] font-black uppercase text-slate-500">
                          {usesRetention ? 'Custeio + BD' : 'Banco de Dados'}
                        </div>
                        <div className="text-xs font-black text-slate-900 tabular-nums">
                          R$ {formatCurrency(t.platform_retention_available + t.database_cost_amount)}
                        </div>
                      </div>

                      <div className="bg-[#1d1d1f] text-white rounded-lg px-2.5 py-1.5">
                        <div className="text-[9px] font-black uppercase text-emerald-300">Total a Cobrar</div>
                        <div className="text-xs font-black text-white tabular-nums">
                          R$ {formatCurrency(t.next_billing_available_total)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Criar / Editar Cliente */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl my-8 overflow-hidden">
            <div className="bg-[#0f172a] text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Building2 size={18} className="text-emerald-400" />
                <div>
                  <h2 className="text-base font-black tracking-tight">
                    {currentEditingTenant ? `Cliente: ${currentEditingTenant.name}` : 'Cadastrar Novo Cliente (Tenant)'}
                  </h2>
                  {currentEditingTenant && (
                    <p className="text-[11px] text-slate-400">
                      {modalTab === 'history'
                        ? 'Histórico completo de faturas, baixas e cobranças da plataforma'
                        : 'Dados cadastrais, modelo comercial e módulos habilitados'}
                    </p>
                  )}
                </div>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {currentEditingTenant && (
              <div className="px-6 pt-3 pb-0 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalTab('config')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors -mb-px ${
                    modalTab === 'config'
                      ? 'border-[#1d1d1f] text-[#1d1d1f] bg-white rounded-t-lg'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Settings size={14} /> Dados & Cobrança
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModalTab('history');
                    void loadTenantPaymentHistory(currentEditingTenant.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors -mb-px ${
                    modalTab === 'history'
                      ? 'border-[#1d1d1f] text-[#1d1d1f] bg-white rounded-t-lg'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <History size={14} /> Histórico de Pagamentos
                  {(paymentHistory?.pendingCount ?? currentEditingTenant.open_billing_withdrawals_count) > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold tabular-nums">
                      {paymentHistory?.pendingCount ?? currentEditingTenant.open_billing_withdrawals_count}
                    </span>
                  )}
                </button>
              </div>
            )}

            {currentEditingTenant && modalTab === 'history' ? (
              <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
                {historyError && (
                  <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5"><AlertTriangle size={14} /> {historyError}</span>
                    <button type="button" onClick={() => setHistoryError(null)} className="p-0.5 hover:bg-red-100 rounded">
                      <X size={13} />
                    </button>
                  </div>
                )}

                {/* Resumo KPIs de Pagamentos do Cliente */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-emerald-800">Total Pago</span>
                      <CheckCircle2 size={15} className="text-emerald-600" />
                    </div>
                    <div className="text-xl font-bold text-emerald-900 tabular-nums">
                      R$ {formatCurrency(paymentHistory?.totalPaid || 0)}
                    </div>
                    <p className="text-[11px] text-emerald-800/80 mt-0.5">
                      {paymentHistory?.paidCount || 0} fatura(s)
                      {paymentHistory?.lastPaidAt ? ` • Último: ${formatDateBR(paymentHistory.lastPaidAt)}` : ''}
                    </p>
                  </div>

                  <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-amber-800">Em Aberto / Pendente</span>
                      <Clock size={15} className="text-amber-600" />
                    </div>
                    <div className="text-xl font-bold text-amber-950 tabular-nums">
                      R$ {formatCurrency(paymentHistory?.totalPending || 0)}
                    </div>
                    <p className="text-[11px] text-amber-900/80 mt-0.5">
                      {paymentHistory?.pendingCount || 0} aguardando baixa
                      {currentEditingTenant.next_due_date ? ` • Próx. venc.: ${formatDateBR(currentEditingTenant.next_due_date)}` : ''}
                    </p>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-600">Cancelado</span>
                      <XCircle size={15} className="text-slate-400" />
                    </div>
                    <div className="text-xl font-bold text-slate-900 tabular-nums">
                      R$ {formatCurrency(paymentHistory?.totalCancelled || 0)}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {paymentHistory?.cancelledCount || 0} fatura(s) cancelada(s)
                    </p>
                  </div>
                </div>

                {/* Barra de Filtros e Ações Rápidas */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {([
                      { id: 'ALL', label: `Todos (${paymentHistory?.items.length || 0})` },
                      { id: 'PAID', label: `Pagos (${paymentHistory?.paidCount || 0})` },
                      { id: 'PENDING', label: `Pendentes (${paymentHistory?.pendingCount || 0})` },
                      { id: 'CANCELLED', label: `Cancelados (${paymentHistory?.cancelledCount || 0})` },
                    ] as const).map(tab => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setHistoryStatusFilter(tab.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                          historyStatusFilter === tab.id
                            ? 'bg-[#1d1d1f] text-white border-[#1d1d1f]'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {currentEditingTenant.next_billing_available_total > 0 && (
                      <button
                        type="button"
                        onClick={() => handleGenerateBilling(currentEditingTenant)}
                        disabled={generatingBillingId === currentEditingTenant.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-semibold transition-colors"
                        title="Gerar nova fatura com o saldo disponível (> 7 dias + Custo BD)"
                      >
                        <Receipt size={13} />
                        {generatingBillingId === currentEditingTenant.id
                          ? 'Gerando...'
                          : `Gerar Cobrança (R$ ${formatCurrency(currentEditingTenant.next_billing_available_total)})`}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => loadTenantPaymentHistory(currentEditingTenant.id)}
                      disabled={loadingHistory}
                      className="p-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 transition-colors"
                      title="Atualizar histórico"
                    >
                      <RefreshCw size={14} className={loadingHistory ? 'animate-spin' : ''} />
                    </button>
                  </div>
                </div>

                {/* Lista de Faturas / Cobranças */}
                {loadingHistory ? (
                  <div className="py-12 flex flex-col items-center justify-center gap-2.5">
                    <div className="w-7 h-7 border-4 border-slate-200 border-t-[#1d1d1f] rounded-full animate-spin" />
                    <p className="text-xs font-medium text-slate-500">Carregando histórico de pagamentos...</p>
                  </div>
                ) : filteredPaymentItems.length === 0 ? (
                  <div className="py-12 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl space-y-1.5">
                    <History size={28} className="mx-auto text-slate-300" />
                    <p className="text-sm font-semibold text-slate-700">
                      {paymentHistory && paymentHistory.items.length > 0
                        ? 'Nenhuma fatura encontrada para este filtro'
                        : 'Nenhum pagamento ou cobrança registrado para este cliente'}
                    </p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Quando as cobranças mensais forem geradas (automaticamente no vencimento ou pelo botão "Gerar Cobrança"), elas aparecerão aqui com detalhamento completo.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredPaymentItems.map(item => {
                      const isPaid = item.status === 'PAID';
                      const isPending = item.status === 'PENDING';
                      const isCancelled = item.status === 'CANCELLED';
                      const isBusy = updatingInvoiceId === item.id;

                      return (
                        <div
                          key={item.id}
                          className={`rounded-xl border p-4 space-y-3 transition-colors ${
                            isPending
                              ? 'bg-amber-50/30 border-amber-200'
                              : isPaid
                                ? 'bg-white border-slate-200'
                                : 'bg-slate-50/70 border-slate-200 opacity-85'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${
                                  isPaid
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : isPending
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-slate-100 text-slate-600 border-slate-300'
                                }`}
                              >
                                {isPaid ? <CheckCircle2 size={11} /> : isPending ? <Clock size={11} /> : <XCircle size={11} />}
                                {isPaid ? 'Pago' : isPending ? 'Pendente' : 'Cancelado'}
                              </span>

                              <span className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1">
                                <Calendar size={12} className="text-slate-400" />
                                Competência {formatRefMonth(item.referenceMonth)}
                              </span>

                              <span className="text-xs text-slate-500">
                                • Vencimento: <strong className="text-slate-800 tabular-nums">{formatDateBR(item.dueDate)}</strong>
                              </span>
                            </div>

                            <div className="text-lg font-bold text-slate-900 tabular-nums">
                              R$ {formatCurrency(item.totalAmount)}
                            </div>
                          </div>

                          {/* Composição da Fatura */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <div className="bg-white border border-slate-200/80 rounded-lg px-2.5 py-1.5">
                              <div className="text-[10px] uppercase text-slate-500">% Vendas (&gt; 7d CDC)</div>
                              <div className="text-xs font-semibold text-slate-900 tabular-nums">
                                R$ {formatCurrency(item.salesFeeAvailable)}
                                {item.ordersCount > 0 && (
                                  <span className="text-[10px] text-slate-500 font-normal"> ({item.ordersCount} ped.)</span>
                                )}
                              </div>
                            </div>

                            <div className="bg-white border border-slate-200/80 rounded-lg px-2.5 py-1.5">
                              <div className="text-[10px] uppercase text-slate-500">Custeio 1ªs Comissões</div>
                              <div className="text-xs font-semibold text-slate-900 tabular-nums">
                                R$ {formatCurrency(item.retentionFeeAvailable)}
                                {item.retentionsCount > 0 && (
                                  <span className="text-[10px] text-slate-500 font-normal"> ({item.retentionsCount} reg.)</span>
                                )}
                              </div>
                            </div>

                            <div className="bg-white border border-slate-200/80 rounded-lg px-2.5 py-1.5">
                              <div className="text-[10px] uppercase text-slate-500">Banco de Dados</div>
                              <div className="text-xs font-semibold text-slate-900 tabular-nums">
                                R$ {formatCurrency(item.databaseCostAmount)}
                              </div>
                            </div>
                          </div>

                          {/* Rodapé da Fatura + Ações de Baixa */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-[11px] text-slate-500">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span>Emitida em {formatDateBR(item.createdAt)}</span>
                              {isPaid && item.paidAt && (
                                <span className="text-emerald-700 font-semibold">
                                  • Pago em {formatDateBR(item.paidAt)}
                                </span>
                              )}
                              {item.pixKey && (
                                <span className="font-mono text-[10px] text-slate-600">
                                  • PIX: {item.pixKey}
                                </span>
                              )}
                              {item.salesFeePendingSnapshot > 0 && (
                                <span className="text-amber-700">
                                  • ≤7d p/ próx. ciclo: R$ {formatCurrency(item.salesFeePendingSnapshot)}
                                </span>
                              )}
                              {isCancelled && item.rejectReason && (
                                <span className="text-red-600">• Motivo: {item.rejectReason}</span>
                              )}
                              {item.receiptUrl && (
                                <a
                                  href={item.receiptUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[#002b5c] hover:underline font-semibold"
                                >
                                  <ExternalLink size={11} /> Comprovante
                                </a>
                              )}
                            </div>

                            {isPending && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleUpdateInvoiceStatus(item, 'PAID')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-semibold transition-colors"
                                >
                                  <CheckCircle2 size={12} /> {isBusy ? 'Processando...' : 'Confirmar Pgto'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleUpdateInvoiceStatus(item, 'CANCELLED')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-red-50 border border-red-200 disabled:opacity-50 text-red-600 text-[11px] font-semibold transition-colors"
                                >
                                  <XCircle size={12} /> Cancelar
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center justify-end pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            ) : (
            <form onSubmit={handleSubmit} className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
              {/* 1. Dados da Empresa */}
              <div className="space-y-3">
                <h3 className="text-xs font-black uppercase tracking-widest text-[#002b5c] border-b border-slate-100 pb-2">
                  1. Dados da Empresa & Domínio
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Nome Fantasia *</label>
                    <input
                      required
                      value={form.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm(prev => ({
                          ...prev,
                          name: val,
                          slug: editingTenant ? prev.slug : slugify(val),
                        }));
                      }}
                      placeholder="Ex: Distribuidora Silva"
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:bg-white focus:border-[#002b5c] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Slug de Acesso *</label>
                    <input
                      required
                      value={form.slug}
                      onChange={(e) => setForm(prev => ({ ...prev, slug: slugify(e.target.value) }))}
                      placeholder="distribuidora-silva"
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-semibold focus:bg-white focus:border-[#002b5c] outline-none"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">
                      URL: <code>/?tenant={form.slug || 'slug'}</code> ou subdomínio <code>{form.slug || 'slug'}.seudominio</code>
                    </p>
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Razão Social</label>
                    <input
                      value={form.legal_name}
                      onChange={(e) => setForm(prev => ({ ...prev, legal_name: e.target.value }))}
                      placeholder="Razão Social LTDA"
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-[#002b5c] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">CNPJ</label>
                    <input
                      value={form.cnpj}
                      onChange={(e) => setForm(prev => ({ ...prev, cnpj: e.target.value }))}
                      placeholder="00.000.000/0001-00"
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-[#002b5c] outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Domínio Próprio (Opcional)</label>
                    <input
                      value={form.custom_domain}
                      onChange={(e) => setForm(prev => ({ ...prev, custom_domain: e.target.value }))}
                      placeholder="loja.empresacliente.com.br"
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:bg-white focus:border-[#002b5c] outline-none"
                    />
                  </div>
                </div>

                {/* Logo Upload */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-2 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                  <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 flex items-center justify-center p-1.5 shrink-0">
                    {form.logo_url ? (
                      <img src={form.logo_url} alt="Prévia" className="max-w-full max-h-full object-contain" />
                    ) : (
                      <Building2 size={22} className="text-slate-300" />
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-black uppercase cursor-pointer transition-colors ${uploadingLogo ? 'bg-slate-200 text-slate-500' : 'bg-[#002b5c] text-white hover:bg-[#001f42]'}`}>
                        <Upload size={13} /> {uploadingLogo ? 'Enviando...' : 'Upload Logotipo'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          className="hidden"
                          disabled={uploadingLogo}
                          onChange={handleLogoUpload}
                        />
                      </label>
                      {form.logo_url && (
                        <button
                          type="button"
                          onClick={() => setForm(prev => ({ ...prev, logo_url: '' }))}
                          className="px-2.5 py-2 rounded-lg text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100"
                        >
                          Remover
                        </button>
                      )}
                    </div>
                    <input
                      type="url"
                      value={form.logo_url}
                      onChange={(e) => setForm(prev => ({ ...prev, logo_url: e.target.value }))}
                      placeholder="Ou cole a URL do logotipo..."
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs outline-none focus:border-[#002b5c]"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Plano Comercial & Modelo de Cobrança */}
              <div className="space-y-4">
                <h3 className="text-xs font-black uppercase tracking-widest text-emerald-700 border-b border-slate-100 pb-2">
                  2. Plano Comercial, Modelo de Cobrança & Status
                </h3>

                {/* Seletor de Modelo de Cobrança */}
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-2">
                    Forma de Cobrança da Plataforma *
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    {BILLING_MODEL_OPTIONS.map(opt => {
                      const active = form.billing_model === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setForm(prev => ({ ...prev, billing_model: opt.value }))}
                          className={`text-left p-3 rounded-xl border transition-all ${
                            active
                              ? 'bg-[#1d1d1f] text-white border-[#1d1d1f] shadow-sm'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black">{opt.label}</span>
                            <span
                              className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                active ? 'border-emerald-400 bg-emerald-400' : 'border-slate-300'
                              }`}
                            />
                          </div>
                          <p className={`text-[10px] mt-1 leading-snug ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                            {opt.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  className={`grid gap-2.5 items-end ${
                    form.billing_model === 'HYBRID'
                      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
                      : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
                  }`}
                >
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1 whitespace-nowrap">Status *</label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm(prev => ({ ...prev, status: e.target.value as TenantStatus }))}
                      className="w-full h-[38px] px-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:border-[#002b5c] outline-none"
                    >
                      <option value="ACTIVE">Ativo</option>
                      <option value="TRIAL">Trial</option>
                      <option value="SUSPENDED">Suspenso</option>
                      <option value="CANCELLED">Cancelado</option>
                    </select>
                  </div>

                  {(form.billing_model === 'PERCENT_SALES' || form.billing_model === 'HYBRID') && (
                    <div>
                      <label className="text-[10px] font-black uppercase text-emerald-700 block mb-1 whitespace-nowrap">% Vendas *</label>
                      <div className="relative">
                        <input
                          required
                          type="number"
                          step="0.01"
                          min="0"
                          max="100"
                          value={form.platform_fee_percent}
                          onChange={(e) => setForm(prev => ({ ...prev, platform_fee_percent: e.target.value }))}
                          className="w-full h-[38px] px-2 pr-6 bg-emerald-50/50 border border-emerald-300 rounded-xl text-xs font-black text-emerald-900 tabular-nums focus:bg-white focus:border-emerald-600 outline-none"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-black text-emerald-700">%</span>
                      </div>
                    </div>
                  )}

                  {(form.billing_model === 'COMMISSION_RETENTION' || form.billing_model === 'HYBRID') && (
                    <div>
                      <label className="text-[10px] font-black uppercase text-amber-800 block mb-1 whitespace-nowrap">
                        Custeio Mensal *
                      </label>
                      <div className="relative">
                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-black text-amber-800">R$</span>
                        <input
                          required
                          type="number"
                          step="0.01"
                          min="0.01"
                          placeholder="20.00"
                          value={form.monthly_commission_fee_amount}
                          onChange={(e) => setForm(prev => ({ ...prev, monthly_commission_fee_amount: e.target.value }))}
                          className="w-full h-[38px] pl-7 pr-2 bg-amber-50/60 border border-amber-300 rounded-xl text-xs font-black text-amber-950 tabular-nums focus:bg-white focus:border-amber-600 outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-700 block mb-1 whitespace-nowrap">
                      Custo BD (R$/mês)
                    </label>
                    <div className="relative">
                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-black text-slate-600">R$</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={form.database_cost_amount}
                        onChange={(e) => setForm(prev => ({ ...prev, database_cost_amount: e.target.value }))}
                        className="w-full h-[38px] pl-7 pr-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-black text-slate-900 tabular-nums focus:bg-white focus:border-[#1d1d1f] outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1 whitespace-nowrap">Dia Fech.</label>
                    <input
                      type="number"
                      min="1"
                      max="28"
                      value={form.billing_cycle_day}
                      onChange={(e) => setForm(prev => ({ ...prev, billing_cycle_day: e.target.value }))}
                      className="w-full h-[38px] px-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold tabular-nums focus:bg-white focus:border-[#002b5c] outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1 whitespace-nowrap">Vencimento</label>
                    <input
                      type="date"
                      value={form.next_due_date}
                      onChange={(e) => setForm(prev => ({ ...prev, next_due_date: e.target.value }))}
                      className="w-full h-[38px] px-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-[#002b5c] outline-none"
                    />
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-700 leading-relaxed">
                  <strong>Regra CDC (7 dias) + Cobrança Automática:</strong> Na data de vencimento, o sistema gera automaticamente um registro em <strong>Saques Parceiros</strong> deste cliente somando o <strong>valor disponível (&gt; 7 dias)</strong> do % sobre vendas, o <strong>custeio mensal disponível (&gt; 7 dias)</strong> e o <strong>Custo com Banco de Dados</strong>. Pedidos dentro de 7 dias permanecem como <em>Comissão Pendente</em> para o ciclo seguinte.
                </div>

                {(form.billing_model === 'COMMISSION_RETENTION' || form.billing_model === 'HYBRID') && (
                  <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 text-[11px] text-amber-900 leading-relaxed">
                    <strong>Regra automática de custeio:</strong> Todo mês (calendário), as primeiras comissões (diretas ou indiretas) de cada <strong>Afiliado</strong> e <strong>Gestor</strong> deste cliente serão direcionadas automaticamente para custear a plataforma até atingir{' '}
                    <strong className="tabular-nums">
                      {formatCurrency(parseFloat((form.monthly_commission_fee_amount || '0').replace(',', '.')) || 0)}
                    </strong>
                    . Após atingir esse valor no mês, 100% das demais comissões vão para o parceiro. Em caso de pedido cancelado ou estornado, o custeio é estornado automaticamente.
                  </div>
                )}
              </div>

              {/* 3. Responsável */}
              <div className="space-y-3">
                <h3 className="text-xs font-black uppercase tracking-widest text-[#002b5c] border-b border-slate-100 pb-2">
                  3. Responsável & Contato
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Nome Responsável</label>
                    <input
                      value={form.owner_name}
                      onChange={(e) => setForm(prev => ({ ...prev, owner_name: e.target.value }))}
                      placeholder="Nome completo"
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:border-[#002b5c] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">E-mail Contato</label>
                    <input
                      type="email"
                      value={form.owner_email}
                      onChange={(e) => setForm(prev => ({ ...prev, owner_email: e.target.value }))}
                      placeholder="contato@empresa.com"
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:border-[#002b5c] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">WhatsApp / Telefone</label>
                    <input
                      value={form.owner_phone}
                      onChange={(e) => setForm(prev => ({ ...prev, owner_phone: e.target.value }))}
                      placeholder="(11) 99999-9999"
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:border-[#002b5c] outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* 4. Provisionamento do 1º Admin (somente na criação) */}
              {!editingTenant && (
                <div className="space-y-3 bg-amber-50/60 border border-amber-200 rounded-xl p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-black uppercase tracking-widest text-amber-900 flex items-center gap-1.5">
                      <KeyRound size={14} /> 4. Primeiro Administrador da Empresa (Provisionamento Automático)
                    </h3>
                    <button
                      type="button"
                      onClick={() => setForm(prev => ({ ...prev, admin_password: generateStrongPassword() }))}
                      className="text-[11px] font-bold text-amber-800 hover:underline"
                    >
                      Gerar nova senha
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[10px] font-black uppercase text-amber-900/70 block mb-1">Nome do Admin</label>
                      <input
                        value={form.admin_name}
                        onChange={(e) => setForm(prev => ({ ...prev, admin_name: e.target.value }))}
                        placeholder="Administrador"
                        className="w-full px-3 py-2.5 bg-white border border-amber-200 rounded-xl text-sm focus:border-amber-600 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-amber-900/70 block mb-1">E-mail de Login *</label>
                      <input
                        required
                        type="email"
                        value={form.admin_email}
                        onChange={(e) => setForm(prev => ({ ...prev, admin_email: e.target.value }))}
                        placeholder="admin@cliente.com.br"
                        className="w-full px-3 py-2.5 bg-white border border-amber-200 rounded-xl text-sm font-semibold focus:border-amber-600 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-amber-900/70 block mb-1">Senha Inicial *</label>
                      <div className="relative">
                        <input
                          required
                          type={showAdminPassword ? 'text' : 'password'}
                          value={form.admin_password}
                          onChange={(e) => setForm(prev => ({ ...prev, admin_password: e.target.value }))}
                          className="w-full px-3 py-2.5 pr-9 bg-white border border-amber-200 rounded-xl text-sm font-mono focus:border-amber-600 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAdminPassword(v => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        >
                          {showAdminPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 5. Módulos Habilitados */}
              <div className="space-y-3">
                <h3 className="text-xs font-black uppercase tracking-widest text-[#002b5c] border-b border-slate-100 pb-2 flex items-center gap-1.5">
                  <Layers size={14} /> {editingTenant ? '4.' : '5.'} Módulos Habilitados
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {MODULE_LABELS.map(m => {
                    const checked = form.enabled_modules[m.key];
                    return (
                      <label
                        key={m.key}
                        className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                          checked
                            ? 'bg-emerald-50/60 border-emerald-300'
                            : 'bg-slate-50 border-slate-200 opacity-70'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setForm(prev => ({
                              ...prev,
                              enabled_modules: { ...prev.enabled_modules, [m.key]: e.target.checked },
                            }))
                          }
                          className="mt-0.5 accent-emerald-600"
                        />
                        <div>
                          <div className="text-xs font-black text-slate-800">{m.label}</div>
                          <div className="text-[10px] text-slate-500">{m.desc}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Observações */}
              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Observações Internas</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="Condições comerciais, observações de onboarding..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:border-[#002b5c] outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white shadow-md disabled:opacity-50 transition-all"
                >
                  {saving ? 'Salvando...' : editingTenant ? 'Salvar Alterações' : 'Criar Cliente & Admin'}
                </button>
              </div>
            </form>
            )}
          </div>
        </div>
      )}
      {/* Modal Resetar Senha do Admin do Tenant */}
      {resetModalTenant && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-[#0f172a] text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <KeyRound size={18} className="text-amber-400" />
                <div>
                  <h2 className="text-sm font-black tracking-tight">Resetar Senha do Administrador</h2>
                  <p className="text-[11px] text-slate-400">{resetModalTenant.name}</p>
                </div>
              </div>
              <button
                onClick={() => setResetModalTenant(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmResetPassword} className="p-6 space-y-4">
              {loadingAdmins ? (
                <div className="py-8 flex flex-col items-center gap-2">
                  <div className="w-7 h-7 border-4 border-slate-200 border-t-[#002b5c] rounded-full animate-spin" />
                  <p className="text-xs font-bold text-slate-400">Buscando administradores...</p>
                </div>
              ) : tenantAdmins.length === 0 ? (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs font-semibold text-amber-800">
                  Nenhum usuário com perfil Administrador foi encontrado para este cliente.
                </div>
              ) : (
                <>
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                      Usuário Administrador *
                    </label>
                    <select
                      required
                      value={selectedAdminId}
                      onChange={(e) => setSelectedAdminId(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:bg-white focus:border-[#002b5c] outline-none"
                    >
                      {tenantAdmins.map(a => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.email}) — {a.role}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[10px] font-black uppercase text-slate-500">Nova Senha *</label>
                      <button
                        type="button"
                        onClick={() => setResetPassword(generateStrongPassword())}
                        className="text-[11px] font-bold text-[#002b5c] hover:underline"
                      >
                        Gerar senha forte
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        required
                        minLength={8}
                        type={showResetPassword ? 'text' : 'password'}
                        value={resetPassword}
                        onChange={(e) => setResetPassword(e.target.value)}
                        placeholder="Mínimo 8 caracteres"
                        className="w-full px-3 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-semibold focus:bg-white focus:border-[#002b5c] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetPassword(v => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showResetPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={requireResetOnLogin}
                      onChange={(e) => setRequireResetOnLogin(e.target.checked)}
                      className="mt-0.5 accent-amber-600"
                    />
                    <div>
                      <div className="text-xs font-black text-amber-900">Exigir troca de senha no próximo login</div>
                      <div className="text-[10px] text-amber-800/80">
                        Ao entrar com a senha temporária, o usuário deverá cadastrar uma senha pessoal.
                      </div>
                    </div>
                  </label>
                </>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setResetModalTenant(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200"
                >
                  Cancelar
                </button>
                {tenantAdmins.length > 0 && (
                  <button
                    type="submit"
                    disabled={resettingPassword}
                    className="px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-amber-600 hover:bg-amber-500 text-white shadow-sm disabled:opacity-50"
                  >
                    {resettingPassword ? 'Redefinindo...' : 'Redefinir Senha'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Dados PIX / Bancários & Alertas de Vencimento da Plataforma */}
      {pixModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl my-8 overflow-hidden">
            <div className="bg-[#1d1d1f] text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Bell size={18} className="text-emerald-400" />
                <div>
                  <h2 className="text-sm font-black tracking-tight">PIX & Alertas de Vencimento da Plataforma</h2>
                  <p className="text-[11px] text-slate-400">Destino financeiro e régua de avisos com informativo de desativação</p>
                </div>
              </div>
              <button
                onClick={() => setPixModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSavePixSettings} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
              {pixLoading ? (
                <div className="py-8 flex flex-col items-center gap-2">
                  <div className="w-7 h-7 border-4 border-slate-200 border-t-[#1d1d1f] rounded-full animate-spin" />
                  <p className="text-xs font-bold text-slate-400">Carregando configurações...</p>
                </div>
              ) : (
                <>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-600 space-y-1">
                    <p className="font-bold text-slate-800">Dados Bancários / PIX (Prioridade):</p>
                    <p>
                      Por padrão usa o perfil do <strong>Super Admin</strong>
                      {pixForm.superAdminPixKey ? ` (PIX atual: ${pixForm.superAdminPixKey})` : ' (sem PIX no perfil)'}.
                      Preencha abaixo para definir um <strong>override</strong> exclusivo da plataforma.
                    </p>
                  </div>

                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Nome do Beneficiário</label>
                    <input
                      value={pixForm.beneficiaryName}
                      onChange={(e) => setPixForm(prev => ({ ...prev, beneficiaryName: e.target.value }))}
                      placeholder="Ex: MeneTech Plataforma LTDA"
                      className="w-full h-[38px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-[#1d1d1f] outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[10px] font-black uppercase text-emerald-700 block mb-1">Chave PIX (Override)</label>
                      <input
                        value={pixForm.overridePixKey}
                        onChange={(e) => setPixForm(prev => ({ ...prev, overridePixKey: e.target.value }))}
                        placeholder="CNPJ, E-mail, Celular ou Aleatória"
                        className="w-full h-[38px] px-3 bg-emerald-50/40 border border-emerald-200 rounded-xl text-xs font-mono font-semibold focus:bg-white focus:border-emerald-600 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Banco (Override)</label>
                      <input
                        value={pixForm.overrideBankName}
                        onChange={(e) => setPixForm(prev => ({ ...prev, overrideBankName: e.target.value }))}
                        placeholder="Ex: Banco Inter / Itaú / Nubank"
                        className="w-full h-[38px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-[#1d1d1f] outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Agência (Opcional)</label>
                      <input
                        value={pixForm.overrideAgency}
                        onChange={(e) => setPixForm(prev => ({ ...prev, overrideAgency: e.target.value }))}
                        placeholder="0001"
                        className="w-full h-[38px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white focus:border-[#1d1d1f] outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Conta (Opcional)</label>
                      <input
                        value={pixForm.overrideAccount}
                        onChange={(e) => setPixForm(prev => ({ ...prev, overrideAccount: e.target.value }))}
                        placeholder="123456-7"
                        className="w-full h-[38px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white focus:border-[#1d1d1f] outline-none"
                      />
                    </div>
                  </div>

                  {/* Régua de Alertas de Vencimento & Aviso de Desativação */}
                  <div className="border-t border-slate-200 pt-4 space-y-3">
                    <h3 className="text-[11px] font-black uppercase tracking-widest text-amber-800 flex items-center gap-1.5">
                      <AlertTriangle size={14} /> Alertas de Vencimento & Aviso de Desativação
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[10px] font-black uppercase text-slate-600 block mb-1">
                          Iniciar alertas (dias antes do venc.)
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="30"
                          value={pixForm.alertDaysBeforeDue}
                          onChange={(e) => setPixForm(prev => ({ ...prev, alertDaysBeforeDue: e.target.value }))}
                          className="w-full h-[38px] px-3 bg-amber-50/50 border border-amber-300 rounded-xl text-xs font-black text-amber-950 tabular-nums focus:bg-white focus:border-amber-600 outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-black uppercase text-slate-600 block mb-1">
                          Carência informada (dias após venc.)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="30"
                          value={pixForm.graceDaysAfterDue}
                          onChange={(e) => setPixForm(prev => ({ ...prev, graceDaysAfterDue: e.target.value }))}
                          className="w-full h-[38px] px-3 bg-red-50/50 border border-red-200 rounded-xl text-xs font-black text-red-900 tabular-nums focus:bg-white focus:border-red-600 outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 pt-1">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pixForm.alertEmailEnabled}
                          onChange={(e) => setPixForm(prev => ({ ...prev, alertEmailEnabled: e.target.checked }))}
                          className="accent-emerald-600"
                        />
                        Enviar alerta diário por E-mail
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pixForm.alertWhatsappEnabled}
                          onChange={(e) => setPixForm(prev => ({ ...prev, alertWhatsappEnabled: e.target.checked }))}
                          className="accent-emerald-600"
                        />
                        Enviar alerta diário por WhatsApp
                      </label>
                    </div>

                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                        Remetente E-mail (Opcional — Resend)
                      </label>
                      <input
                        value={pixForm.alertSenderEmail}
                        onChange={(e) => setPixForm(prev => ({ ...prev, alertSenderEmail: e.target.value }))}
                        placeholder="Financeiro <financeiro@seudominio.com.br>"
                        className="w-full h-[38px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:border-[#1d1d1f] outline-none"
                      />
                    </div>

                    <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-2.5 text-[11px] text-amber-950 leading-relaxed">
                      <strong>Modo informativo/crítico:</strong> o cliente vê o banner fixo no Painel Admin e recebe avisos diários informando o risco de desativação após <strong>{pixForm.graceDaysAfterDue || '3'} dia(s)</strong> de atraso. A suspensão definitiva continua sob seu controle manual.
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPixModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={pixSaving || pixLoading}
                  className="px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm disabled:opacity-50"
                >
                  {pixSaving ? 'Salvando...' : 'Salvar Configurações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Equipe Super Admin */}
      {saModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl my-8 overflow-hidden">
            <div className="bg-[#1d1d1f] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck size={18} className="text-emerald-400" />
                <div>
                  <h2 className="text-sm font-black tracking-tight">Equipe Super Admin (Gestão da Plataforma)</h2>
                  <p className="text-[11px] text-slate-400">Usuários com acesso Master a todos os clientes e cobranças</p>
                </div>
              </div>
              <button
                onClick={() => setSaModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
              {saModalError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5"><AlertTriangle size={14} /> {saModalError}</span>
                  <button onClick={() => setSaModalError(null)} className="p-0.5 hover:bg-red-100 rounded"><X size={13} /></button>
                </div>
              )}

              {saCredentialsBanner && (
                <div className="bg-emerald-950 text-white border border-emerald-700 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <div className="font-black text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 size={14} /> {saCredentialsBanner.title}
                    </div>
                    <p className="text-slate-300">
                      Login: <strong className="text-white">{saCredentialsBanner.email}</strong> • Senha:{' '}
                      <code className="bg-black/40 px-1.5 py-0.5 rounded font-mono text-amber-300">{saCredentialsBanner.password}</code>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        `Acesso Super Admin\nURL: ${window.location.origin}\nE-mail: ${saCredentialsBanner.email}\nSenha: ${saCredentialsBanner.password}`
                      );
                      setSuccessMsg('Credenciais do Super Admin copiadas!');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-black uppercase tracking-wider flex items-center gap-1 shrink-0"
                  >
                    <Copy size={13} /> Copiar
                  </button>
                </div>
              )}

              {/* Formulário Novo Super Admin */}
              <form onSubmit={handleCreateSuperAdmin} className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-black uppercase tracking-widest text-slate-700">
                    Adicionar Novo Super Admin
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSaForm(prev => ({ ...prev, password: generateStrongPassword() }))}
                    className="text-[11px] font-bold text-[#002b5c] hover:underline"
                  >
                    Gerar senha forte
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Nome *</label>
                    <input
                      required
                      value={saForm.name}
                      onChange={(e) => setSaForm(prev => ({ ...prev, name: e.target.value }))}
                      placeholder="Nome completo"
                      className="w-full h-[38px] px-3 bg-white border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:border-[#1d1d1f]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">E-mail de Login *</label>
                    <input
                      required
                      type="email"
                      value={saForm.email}
                      onChange={(e) => setSaForm(prev => ({ ...prev, email: e.target.value }))}
                      placeholder="gestor@suaplataforma.com.br"
                      className="w-full h-[38px] px-3 bg-white border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:border-[#1d1d1f]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">WhatsApp / Telefone</label>
                    <input
                      value={saForm.phone}
                      onChange={(e) => setSaForm(prev => ({ ...prev, phone: e.target.value }))}
                      placeholder="(11) 99999-9999"
                      className="w-full h-[38px] px-3 bg-white border border-slate-200 rounded-xl text-xs outline-none focus:border-[#1d1d1f]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Senha Inicial *</label>
                    <div className="relative">
                      <input
                        required
                        minLength={8}
                        type={showSaPassword ? 'text' : 'password'}
                        value={saForm.password}
                        onChange={(e) => setSaForm(prev => ({ ...prev, password: e.target.value }))}
                        className="w-full h-[38px] px-3 pr-9 bg-white border border-slate-200 rounded-xl text-xs font-mono font-semibold outline-none focus:border-[#1d1d1f]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSaPassword(v => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showSaPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saForm.requireReset}
                      onChange={(e) => setSaForm(prev => ({ ...prev, requireReset: e.target.checked }))}
                      className="accent-emerald-600"
                    />
                    Exigir troca de senha no 1º login
                  </label>
                  <button
                    type="submit"
                    disabled={saSaving}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider shadow-sm disabled:opacity-50"
                  >
                    <Plus size={14} /> {saSaving ? 'Criando...' : 'Criar Super Admin'}
                  </button>
                </div>
              </form>

              {/* Lista de Super Admins existentes */}
              <div className="space-y-2">
                <h3 className="text-[11px] font-black uppercase tracking-widest text-slate-500">
                  Super Admins Cadastrados ({saList.length})
                </h3>

                {saLoading ? (
                  <div className="py-6 flex flex-col items-center gap-2">
                    <div className="w-6 h-6 border-3 border-slate-200 border-t-[#1d1d1f] rounded-full animate-spin" />
                    <p className="text-xs text-slate-400 font-semibold">Carregando...</p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {saList.map(sa => {
                      const isInactive = Boolean(sa.deleted_at);
                      return (
                        <div key={sa.id} className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${isInactive ? 'bg-slate-50/80 opacity-75' : 'bg-white'}`}>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-black text-slate-900">{sa.name}</span>
                              {sa.is_self && (
                                <span className="px-1.5 py-0.5 rounded bg-[#1d1d1f] text-white text-[9px] font-black uppercase">Você</span>
                              )}
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${isInactive ? 'bg-red-50 text-red-700 border-red-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                                {isInactive ? 'Desativado' : 'Ativo'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 font-medium truncate">
                              {sa.email}{sa.phone ? ` • ${sa.phone}` : ''}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleQuickResetSuperAdminPassword(sa)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold"
                              title="Gerar nova senha temporária"
                            >
                              <KeyRound size={12} /> Resetar Senha
                            </button>
                            {!sa.is_self && (
                              <button
                                type="button"
                                onClick={() => handleToggleSuperAdminStatus(sa)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold ${
                                  isInactive
                                    ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-700'
                                    : 'bg-red-50 hover:bg-red-100 border-red-200 text-red-700'
                                }`}
                              >
                                {isInactive ? <><PlayCircle size={12} /> Reativar</> : <><PauseCircle size={12} /> Desativar</>}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SuperAdminTenantsView;
