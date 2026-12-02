import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Building2, Plus, Search, RefreshCw, ExternalLink, Settings, Edit3,
  PauseCircle, PlayCircle, CheckCircle2, AlertTriangle, XCircle, Clock,
  DollarSign, Percent, Users, Package, ShoppingCart, Globe, Copy, Check,
  Upload, X, ShieldCheck, Eye, EyeOff, KeyRound, Calendar, Layers
} from 'lucide-react';
import { supabase } from '../src/lib/supabase';
import { formatCurrency } from '../src/utils/formatters';
import { TenantModules, TenantOverview, TenantStatus } from '../types';
import { useTenant } from '../src/contexts/TenantContext';

interface SuperAdminTenantsViewProps {
  onOpenStore?: () => void;
}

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

  // Modal Create / Edit
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState<TenantOverview | null>(null);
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
    platform_fee_percent: '3.00',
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
        users_count: Number(row.users_count || 0),
        products_count: Number(row.products_count || 0),
        orders_count: Number(row.orders_count || 0),
        paid_orders_count: Number(row.paid_orders_count || 0),
        gmv_total: Number(row.gmv_total || 0),
        platform_fee_due: Number(row.platform_fee_due || 0),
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
    const totalPlatformRevenue = tenants.reduce((acc, t) => acc + t.platform_fee_due, 0);
    const avgFee = total > 0
      ? tenants.reduce((acc, t) => acc + t.platform_fee_percent, 0) / total
      : 0;
    return { total, active, trial, suspended, totalGmv, totalPlatformRevenue, avgFee };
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

  const openCreateModal = () => {
    setEditingTenant(null);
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
      platform_fee_percent: '3.00',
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

  const openEditModal = (t: TenantOverview) => {
    setEditingTenant(t);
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
      platform_fee_percent: Number(t.platform_fee_percent || 0).toFixed(2),
      billing_cycle_day: String(t.billing_cycle_day || 5),
      next_due_date: t.next_due_date || '',
      notes: t.notes || '',
      enabled_modules: { ...DEFAULT_MODULES, ...(t.enabled_modules || {}) },
      admin_name: '',
      admin_email: '',
      admin_password: '',
    });
    setModalOpen(true);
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
      const feeNum = parseFloat(form.platform_fee_percent.replace(',', '.'));
      if (isNaN(feeNum) || feeNum < 0 || feeNum > 100) {
        throw new Error('Informe um percentual sobre vendas válido entre 0% e 100%.');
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-16 space-y-6">
      {/* Header Executivo */}
      <div className="bg-[#0f172a] text-white rounded-2xl p-6 sm:p-8 border border-slate-800 shadow-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[10px] font-black uppercase tracking-[0.2em]">
            <ShieldCheck size={13} /> Painel Master • Super Admin
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Gestão de Clientes <span className="text-emerald-400">Multi-Tenant</span>
          </h1>
          <p className="text-sm text-slate-400 max-w-2xl">
            Provisione empresas isoladas, configure o percentual sobre vendas realizadas, controle módulos ativos e acompanhe faturamento em tempo real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex bg-slate-900 border border-slate-700 rounded-xl p-1 text-xs font-bold">
            {([
              { id: 'month', label: 'Este mês' },
              { id: '30d', label: '30 dias' },
              { id: 'all', label: 'Tudo' },
            ] as const).map(opt => (
              <button
                key={opt.id}
                onClick={() => setPeriod(opt.id)}
                className={`px-3 py-1.5 rounded-lg transition-all ${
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
            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors"
            title="Atualizar métricas"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider shadow-md transition-all active:scale-95"
          >
            <Plus size={16} /> Novo Cliente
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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Clientes (Tenants)</span>
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-[#002b5c] flex items-center justify-center">
              <Building2 size={16} />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 tabular-nums">{kpis.total}</div>
          <div className="mt-2 flex items-center gap-2 text-[11px] font-bold">
            <span className="text-emerald-700">{kpis.active} ativos</span>
            {kpis.trial > 0 && <span className="text-amber-600">• {kpis.trial} trial</span>}
            {kpis.suspended > 0 && <span className="text-red-600">• {kpis.suspended} bloqueados</span>}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">GMV Vendas Realizadas</span>
            <div className="w-8 h-8 rounded-lg bg-sky-50 text-[#002b5c] flex items-center justify-center">
              <ShoppingCart size={16} />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
            {formatCurrency(kpis.totalGmv)}
          </div>
          <p className="mt-2 text-[11px] font-semibold text-slate-400">
            Soma de pedidos pagos no período
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-emerald-200 shadow-sm ring-1 ring-emerald-100">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-700">Receita Plataforma (%)</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <DollarSign size={16} />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-700 tabular-nums">
            {formatCurrency(kpis.totalPlatformRevenue)}
          </div>
          <p className="mt-2 text-[11px] font-semibold text-emerald-700/70">
            Calculado sobre vendas realizadas
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Taxa Média Configurada</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
              <Percent size={16} />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 tabular-nums">
            {kpis.avgFee.toFixed(2).replace('.', ',')}%
          </div>
          <p className="mt-2 text-[11px] font-semibold text-slate-400">
            Modelo: % sobre vendas pagas
          </p>
        </div>
      </div>

      {/* Barra de Busca e Filtros */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, CNPJ, slug, domínio ou e-mail..."
            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:bg-white focus:border-[#002b5c] outline-none transition-all"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'ACTIVE', 'TRIAL', 'SUSPENDED', 'CANCELLED'] as const).map(st => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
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
        <div className="bg-white rounded-2xl border border-slate-200 p-16 flex flex-col items-center justify-center gap-3">
          <div className="w-9 h-9 border-4 border-slate-200 border-t-[#002b5c] rounded-full animate-spin" />
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Carregando clientes...</p>
        </div>
      ) : filteredTenants.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center space-y-3">
          <Building2 size={36} className="mx-auto text-slate-300" />
          <h3 className="text-base font-black text-slate-800">Nenhum cliente encontrado</h3>
          <p className="text-sm text-slate-500">Crie o primeiro cliente clicando em "+ Novo Cliente".</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTenants.map((t) => {
            const st = STATUS_META[t.status] || STATUS_META.ACTIVE;
            const isCurrent = activeTenant?.id === t.id;
            return (
              <div
                key={t.id}
                className={`bg-white rounded-2xl border p-5 shadow-sm transition-all hover:border-slate-300 ${
                  isCurrent ? 'border-[#002b5c] ring-1 ring-[#002b5c]/15' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5">
                  {/* Identificação */}
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="w-14 h-14 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden p-1.5">
                      {t.logo_url ? (
                        <img src={t.logo_url} alt={t.name} className="max-w-full max-h-full object-contain" />
                      ) : (
                        <Building2 size={24} className="text-slate-400" />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-black text-slate-900 truncate">{t.name}</h3>
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${st.badge}`}>
                          {st.icon} {st.label}
                        </span>
                        {t.is_default && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-900 text-white">
                            Padrão
                          </span>
                        )}
                        {isCurrent && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-sky-50 text-[#002b5c] border border-sky-200">
                            Contexto Atual
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 font-medium">
                        <button
                          onClick={() => copyTenantUrl(t)}
                          className="inline-flex items-center gap-1 text-[#002b5c] hover:underline font-semibold"
                          title="Copiar link de acesso do cliente"
                        >
                          <Globe size={12} />
                          {t.custom_domain ? t.custom_domain : `/?tenant=${t.slug}`}
                          {copiedSlug === t.slug ? <Check size={12} className="text-emerald-600" /> : <Copy size={11} className="opacity-60" />}
                        </button>
                        {t.cnpj && <span>CNPJ: {t.cnpj}</span>}
                        {t.owner_email && <span>{t.owner_email}</span>}
                        {t.owner_phone && <span>{t.owner_phone}</span>}
                      </div>

                      {/* Módulos ativos */}
                      <div className="flex flex-wrap items-center gap-1 pt-1">
                        {MODULE_LABELS.map(m => (
                          <span
                            key={m.key}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              t.enabled_modules[m.key]
                                ? 'bg-slate-50 text-slate-700 border-slate-200'
                                : 'bg-slate-50/50 text-slate-300 border-slate-100 line-through'
                            }`}
                          >
                            {m.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Métricas + Cobrança % + Ações */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 xl:gap-6 shrink-0 border-t xl:border-t-0 pt-4 xl:pt-0 border-slate-100">
                    <div className="grid grid-cols-3 gap-3 text-center bg-slate-50 border border-slate-200/80 rounded-xl px-4 py-2.5">
                      <div>
                        <div className="text-[9px] font-black uppercase text-slate-400">Usuários</div>
                        <div className="text-sm font-black text-slate-800 tabular-nums">{t.users_count}</div>
                      </div>
                      <div>
                        <div className="text-[9px] font-black uppercase text-slate-400">Produtos</div>
                        <div className="text-sm font-black text-slate-800 tabular-nums">{t.products_count}</div>
                      </div>
                      <div>
                        <div className="text-[9px] font-black uppercase text-slate-400">Pedidos</div>
                        <div className="text-sm font-black text-slate-800 tabular-nums">{t.paid_orders_count}</div>
                      </div>
                    </div>

                    <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-4 py-2.5 min-w-[190px]">
                      <div className="flex items-center justify-between text-[10px] font-black uppercase text-emerald-800">
                        <span>Plano % Vendas</span>
                        <span className="bg-emerald-700 text-white px-1.5 py-0.5 rounded tabular-nums">
                          {t.platform_fee_percent.toFixed(2).replace('.', ',')}%
                        </span>
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-3">
                        <span className="text-[11px] font-semibold text-slate-500">
                          GMV: <strong className="text-slate-800 tabular-nums">{formatCurrency(t.gmv_total)}</strong>
                        </span>
                      </div>
                      <div className="text-xs font-black text-emerald-700 tabular-nums mt-0.5">
                        Taxa: {formatCurrency(t.platform_fee_due)}
                      </div>
                    </div>

                    {/* Botões de Ação */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => openEditModal(t)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
                        title="Editar configurações e módulos do cliente"
                      >
                        <Edit3 size={14} /> Editar
                      </button>

                      <button
                        onClick={() => openResetPasswordModal(t)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold transition-colors"
                        title="Resetar senha do administrador deste cliente"
                      >
                        <KeyRound size={14} /> Senha
                      </button>

                      <button
                        onClick={() => switchTenantBySlug(t.slug, 'admin')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#002b5c] hover:bg-[#001f42] text-white text-xs font-bold transition-colors"
                        title="Abrir painel administrativo deste cliente"
                      >
                        <Settings size={14} /> Admin
                      </button>

                      <button
                        onClick={() => switchTenantBySlug(t.slug, 'home-comercial')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold transition-colors"
                        title="Abrir vitrine/loja deste cliente"
                      >
                        <ExternalLink size={14} /> Loja
                      </button>

                      {!t.is_default && (
                        <button
                          onClick={() => handleQuickStatusToggle(t)}
                          className={`p-2 rounded-xl border transition-colors ${
                            t.status === 'SUSPENDED' || t.status === 'CANCELLED'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100'
                          }`}
                          title={t.status === 'SUSPENDED' || t.status === 'CANCELLED' ? 'Reativar cliente' : 'Suspender cliente'}
                        >
                          {t.status === 'SUSPENDED' || t.status === 'CANCELLED' ? <PlayCircle size={15} /> : <PauseCircle size={15} />}
                        </button>
                      )}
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
                <h2 className="text-base font-black tracking-tight">
                  {editingTenant ? `Editar Cliente: ${editingTenant.name}` : 'Cadastrar Novo Cliente (Tenant)'}
                </h2>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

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

              {/* 2. Comercial (% sobre vendas) & Status */}
              <div className="space-y-3">
                <h3 className="text-xs font-black uppercase tracking-widest text-emerald-700 border-b border-slate-100 pb-2">
                  2. Plano Comercial (% sobre Vendas) & Status
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Status *</label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm(prev => ({ ...prev, status: e.target.value as TenantStatus }))}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold focus:bg-white focus:border-[#002b5c] outline-none"
                    >
                      <option value="ACTIVE">Ativo</option>
                      <option value="TRIAL">Trial</option>
                      <option value="SUSPENDED">Suspenso</option>
                      <option value="CANCELLED">Cancelado</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] font-black uppercase text-emerald-700 block mb-1">% Sobre Vendas *</label>
                    <div className="relative">
                      <input
                        required
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        value={form.platform_fee_percent}
                        onChange={(e) => setForm(prev => ({ ...prev, platform_fee_percent: e.target.value }))}
                        className="w-full px-3 py-2.5 pr-8 bg-emerald-50/50 border border-emerald-300 rounded-xl text-sm font-black text-emerald-900 tabular-nums focus:bg-white focus:border-emerald-600 outline-none"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-black text-emerald-700">%</span>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Dia Fechamento</label>
                    <input
                      type="number"
                      min="1"
                      max="28"
                      value={form.billing_cycle_day}
                      onChange={(e) => setForm(prev => ({ ...prev, billing_cycle_day: e.target.value }))}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold tabular-nums focus:bg-white focus:border-[#002b5c] outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Próx. Vencimento</label>
                    <input
                      type="date"
                      value={form.next_due_date}
                      onChange={(e) => setForm(prev => ({ ...prev, next_due_date: e.target.value }))}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:bg-white focus:border-[#002b5c] outline-none"
                    />
                  </div>
                </div>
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
    </div>
  );
};

export default SuperAdminTenantsView;
