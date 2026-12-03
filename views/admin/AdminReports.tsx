import React, { useMemo, useState, useEffect } from 'react';
import {
  BarChart3, Calendar, Filter, RotateCcw, Trophy, Users, Megaphone,
  DollarSign, ShoppingBag, TrendingUp, Repeat, X, Award, ChevronDown, Package
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Cell, LineChart, Line, Legend, LabelList
} from 'recharts';
import { Campaign, Category, Commission, Order, OrderStatus, Product, User, UserRole, WithdrawalRequest } from '../../types';
import { orderMatchesCampaign } from '../../src/utils/campaignMatch';
import { getCampaigns } from '../../src/services/analytics';
import { formatCurrency } from '../../src/utils/formatters';
import { ReportsProductsTab } from './ReportsProductsTab';
import { ReportsFinanceTab } from './ReportsFinanceTab';

interface AdminReportsProps {
  orders: Order[];
  users: User[];
  campaigns?: Campaign[];
  products: Product[];
  categories?: Category[];
  commissions?: Commission[];
  withdrawalRequests?: WithdrawalRequest[];
  currentUserId?: string;
  rules?: any;
  initialReport?: 'dashboard' | 'products' | 'finance';
}

const PAID_ORDER_STATUSES = new Set<string>([
  OrderStatus.APPROVED,
  OrderStatus.LABEL_GENERATED,
  OrderStatus.PRINT_LABEL,
  OrderStatus.IN_TRANSIT,
  OrderStatus.DELIVERED,
  'SHIPPED'
]);

const getOrderNetValue = (order: Order): number => {
  return Math.max(0, Number(order.total || 0) - Number(order.shippingCost || 0));
};

const formatCompactCurrency = (value: number): string => {
  if (value >= 1000000) return `R$ ${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `R$ ${(value / 1000).toFixed(1)}k`;
  return `R$ ${value.toFixed(0)}`;
};

const formatShortPersonName = (fullName?: string): string => {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] || '';
  const connectors = new Set(['de', 'da', 'do', 'dos', 'das', 'e']);
  const second = connectors.has(parts[1].toLowerCase()) && parts[2] ? parts[2] : parts[1];
  return `${parts[0]} ${second}`;
};

interface CampaignAffiliateRow {
  affiliateId: string;
  managerName: string;
  affiliateName: string;
  netRevenue: number;
}

interface CampaignProductRow {
  key: string;
  productName: string;
  variantLabel: string;
  quantity: number;
  totalValue: number;
}

interface CampaignChartEntry {
  id: string;
  name: string;
  shortName: string;
  netRevenue: number;
  orderCount: number;
}

const AdminReports: React.FC<AdminReportsProps> = ({
  orders,
  users,
  campaigns: propCampaigns,
  products,
  categories = [],
  commissions = [],
  withdrawalRequests = [],
  currentUserId,
  rules,
  initialReport = 'dashboard'
}) => {
  const [activeReport, setActiveReport] = useState<'dashboard' | 'products' | 'finance'>(initialReport);
  const [campaigns, setCampaigns] = useState<Campaign[]>(propCampaigns || []);

  useEffect(() => {
    setActiveReport(initialReport);
  }, [initialReport]);

  useEffect(() => {
    if (activeReport === 'finance') {
      setManagerFilter('ALL');
      setCampaignFilter('ALL');
      setCategoryFilter('ALL');
    }
  }, [activeReport]);

  // Filtros
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');
  const [managerFilter, setManagerFilter] = useState('ALL');
  const [affiliateFilter, setAffiliateFilter] = useState('ALL');
  const [campaignFilter, setCampaignFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  // Modal Top 10 Afiliadas / Produtos da Campanha
  const [selectedCampaignModal, setSelectedCampaignModal] = useState<Campaign | null>(null);
  const [campaignModalTab, setCampaignModalTab] = useState<'ranking' | 'products'>('ranking');
  // Modal Todos os Gestores
  const [showAllManagersModal, setShowAllManagersModal] = useState(false);
  const [managerSortKey, setManagerSortKey] = useState<'name' | 'orderCount' | 'teamRevenue' | 'directRevenue' | 'netRevenue'>('netRevenue');
  const [managerSortDir, setManagerSortDir] = useState<'asc' | 'desc'>('desc');
  // Modal Todos os Afiliados
  const [showAllAffiliatesModal, setShowAllAffiliatesModal] = useState(false);
  const [affiliateSortKey, setAffiliateSortKey] = useState<'name' | 'managerName' | 'orderCount' | 'netRevenue'>('netRevenue');
  const [affiliateSortDir, setAffiliateSortDir] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    if (propCampaigns && propCampaigns.length > 0) {
      setCampaigns(propCampaigns);
    } else {
      getCampaigns().then(setCampaigns).catch(console.error);
    }
  }, [propCampaigns]);

  const userMap = useMemo(() => {
    return new Map<string, User>(users.map(u => [u.id, u]));
  }, [users]);

  const getEffectiveManagerId = (order: Order): string | undefined => {
    if (order.managerId) return order.managerId;
    if (order.affiliateId) {
      const affUser = userMap.get(order.affiliateId);
      if (affUser?.managerId) return affUser.managerId;
      if (affUser?.role === UserRole.MANAGER) return order.affiliateId;
    }
    return undefined;
  };

  const managerOptions = useMemo(() => {
    return users
      .filter(u =>
        u.role === UserRole.MANAGER ||
        orders.some(o => o.managerId === u.id)
      )
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [users, orders]);

  const affiliateOptions = useMemo(() => {
    return users
      .filter(u =>
        u.role === UserRole.AFFILIATE ||
        orders.some(o => o.affiliateId === u.id)
      )
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [users, orders]);

  // Pedidos base (pagos + filtros de data, gestor e afiliado)
  const baseFilteredOrders = useMemo(() => {
    const start = dateStart ? new Date(`${dateStart}T00:00:00`) : null;
    const end = dateEnd ? new Date(`${dateEnd}T23:59:59.999`) : null;

    return orders.filter(o => {
      if (!PAID_ORDER_STATUSES.has(String(o.status))) return false;

      const orderDate = new Date(o.createdAt);
      if (start && orderDate < start) return false;
      if (end && orderDate > end) return false;

      if (managerFilter !== 'ALL') {
        const effectiveManagerId = getEffectiveManagerId(o);
        if (effectiveManagerId !== managerFilter) return false;
      }

      if (affiliateFilter !== 'ALL' && o.affiliateId !== affiliateFilter) {
        return false;
      }

      return true;
    });
  }, [orders, userMap, dateStart, dateEnd, managerFilter, affiliateFilter]);

  // Pedidos com filtro de campanha e categoria aplicados
  const filteredOrders = useMemo(() => {
    let list = baseFilteredOrders;

    if (campaignFilter !== 'ALL') {
      const selectedCamp = campaigns.find(c => c.id === campaignFilter);
      list = selectedCamp ? list.filter(o => orderMatchesCampaign(o, selectedCamp, products)) : [];
    }

    if (categoryFilter !== 'ALL') {
      const productCategoryMap = new Map(products.map(p => [p.id, String(p.categoryId || '')]));
      list = list.filter(o =>
        (o.items || []).some(it => productCategoryMap.get(it.productId) === categoryFilter)
      );
    }

    return list;
  }, [baseFilteredOrders, campaignFilter, categoryFilter, campaigns, products]);

  // Pedidos não cancelados/reembolsados (inclui PENDING, igual à tela de Pedidos) para conciliação no Financeiro
  const nonCancelledFilteredOrders = useMemo(() => {
    const start = dateStart ? new Date(`${dateStart}T00:00:00`) : null;
    const end = dateEnd ? new Date(`${dateEnd}T23:59:59.999`) : null;
    const selectedCamp = campaignFilter !== 'ALL' ? campaigns.find(c => c.id === campaignFilter) : undefined;
    const productCategoryMap = categoryFilter !== 'ALL'
      ? new Map(products.map(p => [p.id, String(p.categoryId || '')]))
      : null;

    return orders.filter(o => {
      if (o.status === OrderStatus.CANCELLED || o.status === OrderStatus.REFUNDED) return false;

      const orderDate = new Date(o.createdAt);
      if (start && orderDate < start) return false;
      if (end && orderDate > end) return false;

      if (managerFilter !== 'ALL') {
        const effectiveManagerId = getEffectiveManagerId(o);
        if (effectiveManagerId !== managerFilter) return false;
      }

      if (affiliateFilter !== 'ALL' && o.affiliateId !== affiliateFilter) {
        return false;
      }

      if (campaignFilter !== 'ALL') {
        if (!selectedCamp || !orderMatchesCampaign(o, selectedCamp, products)) return false;
      }

      if (productCategoryMap) {
        if (!(o.items || []).some(it => productCategoryMap.get(it.productId) === categoryFilter)) return false;
      }

      return true;
    });
  }, [orders, userMap, dateStart, dateEnd, managerFilter, affiliateFilter, campaignFilter, categoryFilter, campaigns, products]);

  // KPIs + Métricas extras (Ticket Médio, Taxa de Recompra, Participação Afiliados)
  const kpis = useMemo(() => {
    let totalNet = 0;
    let affiliateNet = 0;
    const ordersByCustomer = new Map<string, number>();

    filteredOrders.forEach(o => {
      const net = getOrderNetValue(o);
      totalNet += net;
      if (o.affiliateId) affiliateNet += net;

      const customerKey = o.customerId || o.customerEmail || o.id;
      ordersByCustomer.set(customerKey, (ordersByCustomer.get(customerKey) || 0) + 1);
    });

    const totalOrders = filteredOrders.length;
    const avgTicket = totalOrders > 0 ? totalNet / totalOrders : 0;
    const uniqueCustomers = ordersByCustomer.size;
    const returningCustomers = Array.from(ordersByCustomer.values()).filter(count => count >= 2).length;
    const repurchaseRate = uniqueCustomers > 0 ? (returningCustomers / uniqueCustomers) * 100 : 0;
    const affiliateShare = totalNet > 0 ? (affiliateNet / totalNet) * 100 : 0;

    return {
      totalNet,
      totalOrders,
      avgTicket,
      repurchaseRate,
      returningCustomers,
      uniqueCustomers,
      affiliateShare
    };
  }, [filteredOrders]);

  // Todos os Gestores de Vendas + TOP 10 (Valor Líquido s/ frete, separando Equipe x Venda Direta)
  const allManagers = useMemo(() => {
    const totals = new Map<string, {
      id: string;
      name: string;
      netRevenue: number;
      orderCount: number;
      teamRevenue: number;
      teamOrders: number;
      directRevenue: number;
      directOrders: number;
    }>();

    users
      .filter(u => u.role === UserRole.MANAGER)
      .forEach(u => {
        totals.set(u.id, {
          id: u.id,
          name: formatShortPersonName(u.name || u.email || 'Gestor'),
          netRevenue: 0,
          orderCount: 0,
          teamRevenue: 0,
          teamOrders: 0,
          directRevenue: 0,
          directOrders: 0
        });
      });

    filteredOrders.forEach(o => {
      const mgrId = getEffectiveManagerId(o);
      if (!mgrId) return;
      const mgrUser = userMap.get(mgrId);
      const mgrName = formatShortPersonName(mgrUser?.name) || 'Gestor Desconhecido';
      const current = totals.get(mgrId) || {
        id: mgrId,
        name: mgrName,
        netRevenue: 0,
        orderCount: 0,
        teamRevenue: 0,
        teamOrders: 0,
        directRevenue: 0,
        directOrders: 0
      };
      const orderNet = getOrderNetValue(o);
      current.netRevenue += orderNet;
      current.orderCount += 1;

      if (o.affiliateId && o.affiliateId !== mgrId) {
        current.teamRevenue += orderNet;
        current.teamOrders += 1;
      } else {
        current.directRevenue += orderNet;
        current.directOrders += 1;
      }

      totals.set(mgrId, current);
    });

    return Array.from(totals.values())
      .sort((a, b) => b.netRevenue - a.netRevenue || a.name.localeCompare(b.name));
  }, [filteredOrders, users, userMap]);

  const topManagers = useMemo(() => {
    return allManagers.filter(m => m.orderCount > 0).slice(0, 10);
  }, [allManagers]);

  const sortedAllManagers = useMemo(() => {
    const dir = managerSortDir === 'asc' ? 1 : -1;
    return [...allManagers].sort((a, b) => {
      if (managerSortKey === 'name') {
        return a.name.localeCompare(b.name) * dir;
      }
      const diff = (a[managerSortKey] - b[managerSortKey]) * dir;
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    });
  }, [allManagers, managerSortKey, managerSortDir]);

  const handleToggleManagerSort = (key: 'name' | 'orderCount' | 'teamRevenue' | 'directRevenue' | 'netRevenue') => {
    if (managerSortKey === key) {
      setManagerSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setManagerSortKey(key);
      setManagerSortDir('asc');
    }
  };

  // Todos os Afiliados + TOP 10 (Valor Líquido s/ frete)
  const allAffiliates = useMemo(() => {
    const totals = new Map<string, { id: string; name: string; managerName: string; netRevenue: number; orderCount: number }>();

    users
      .filter(u => u.role === UserRole.AFFILIATE)
      .forEach(u => {
        const mgrName = u.managerId ? (formatShortPersonName(userMap.get(u.managerId)?.name) || 'Sem Gestora') : 'Sem Gestora';
        totals.set(u.id, {
          id: u.id,
          name: formatShortPersonName(u.name || u.email || 'Afiliado'),
          managerName: mgrName,
          netRevenue: 0,
          orderCount: 0
        });
      });

    filteredOrders.forEach(o => {
      if (!o.affiliateId) return;
      const affUser = userMap.get(o.affiliateId);
      const affName = formatShortPersonName(affUser?.name) || 'Afiliado Desconhecido';
      const mgrId = getEffectiveManagerId(o);
      const mgrName = mgrId ? (formatShortPersonName(userMap.get(mgrId)?.name) || 'Sem Gestora') : 'Sem Gestora';

      const current = totals.get(o.affiliateId) || {
        id: o.affiliateId,
        name: affName,
        managerName: mgrName,
        netRevenue: 0,
        orderCount: 0
      };
      current.netRevenue += getOrderNetValue(o);
      current.orderCount += 1;
      totals.set(o.affiliateId, current);
    });

    return Array.from(totals.values())
      .sort((a, b) => b.netRevenue - a.netRevenue || a.name.localeCompare(b.name));
  }, [filteredOrders, users, userMap]);

  const topAffiliates = useMemo(() => {
    return allAffiliates.filter(a => a.orderCount > 0).slice(0, 10);
  }, [allAffiliates]);

  const sortedAllAffiliates = useMemo(() => {
    const dir = affiliateSortDir === 'asc' ? 1 : -1;
    return [...allAffiliates].sort((a, b) => {
      if (affiliateSortKey === 'name' || affiliateSortKey === 'managerName') {
        const cmp = a[affiliateSortKey].localeCompare(b[affiliateSortKey]) * dir;
        return cmp !== 0 ? cmp : a.name.localeCompare(b.name);
      }
      const diff = (a[affiliateSortKey] - b[affiliateSortKey]) * dir;
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    });
  }, [allAffiliates, affiliateSortKey, affiliateSortDir]);

  const handleToggleAffiliateSort = (key: 'name' | 'managerName' | 'orderCount' | 'netRevenue') => {
    if (affiliateSortKey === key) {
      setAffiliateSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setAffiliateSortKey(key);
      setAffiliateSortDir('asc');
    }
  };

  // Gráfico de barras com todas as campanhas
  const campaignChartData: CampaignChartEntry[] = useMemo(() => {
    const targetCampaigns = campaignFilter === 'ALL'
      ? campaigns
      : campaigns.filter(c => c.id === campaignFilter);

    return targetCampaigns.map(camp => {
      let netRevenue = 0;
      let orderCount = 0;

      baseFilteredOrders.forEach(o => {
        if (orderMatchesCampaign(o, camp, products)) {
          netRevenue += getOrderNetValue(o);
          orderCount += 1;
        }
      });

      const shortName = camp.name.length > 18 ? `${camp.name.slice(0, 16)}…` : camp.name;
      return {
        id: camp.id,
        name: camp.name,
        shortName,
        netRevenue,
        orderCount
      };
    }).sort((a, b) => b.netRevenue - a.netRevenue);
  }, [campaigns, campaignFilter, baseFilteredOrders, products]);

  // Evolução Diária comparativa (1 linha por mês, eixo X = dia do mês 01..31)
  const monthlyDailySeries = useMemo(() => {
    const MONTH_COLORS = ['#002b5c', '#059669', '#0284c7', '#d97706', '#e11d48', '#0d9488', '#475569', '#b45309'];
    const MONTH_NAMES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

    const monthKeysSet = new Set<string>();
    const totalsByMonthDay = new Map<string, number>();

    filteredOrders.forEach(o => {
      const dt = new Date(o.createdAt);
      if (Number.isNaN(dt.getTime())) return;
      const year = dt.getFullYear();
      const monthIdx = dt.getMonth();
      const day = dt.getDate();
      const monthKey = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
      const mapKey = `${monthKey}-${day}`;

      monthKeysSet.add(monthKey);
      totalsByMonthDay.set(mapKey, (totalsByMonthDay.get(mapKey) || 0) + getOrderNetValue(o));
    });

    const sortedMonths = Array.from(monthKeysSet).sort();
    if (sortedMonths.length === 0) {
      return { months: [] as { key: string; label: string; color: string }[], rows: [] as Record<string, any>[] };
    }

    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const currentDay = now.getDate();

    const months = sortedMonths.map((key, idx) => {
      const [yStr, mStr] = key.split('-');
      const mIdx = Math.max(0, Math.min(11, parseInt(mStr, 10) - 1));
      return {
        key,
        label: `${MONTH_NAMES[mIdx]}/${yStr}`,
        color: MONTH_COLORS[idx % MONTH_COLORS.length]
      };
    });

    const rows: Record<string, any>[] = [];
    for (let d = 1; d <= 31; d++) {
      const row: Record<string, any> = { day: String(d).padStart(2, '0') };
      months.forEach(m => {
        const [yStr, mStr] = m.key.split('-');
        const daysInMonth = new Date(parseInt(yStr, 10), parseInt(mStr, 10), 0).getDate();
        if (d > daysInMonth) return;
        if (m.key === currentMonthKey && d > currentDay) return;
        row[m.key] = totalsByMonthDay.get(`${m.key}-${d}`) || 0;
      });
      rows.push(row);
    }

    return { months, rows };
  }, [filteredOrders]);

  // Dados consolidados da campanha selecionada no modal (garante 100% de conciliação entre abas)
  const modalCampaignData = useMemo(() => {
    if (!selectedCampaignModal) {
      return {
        totalNet: 0,
        affiliateNet: 0,
        directNet: 0,
        orderCount: 0,
        topAffiliates: [] as CampaignAffiliateRow[],
        products: [] as CampaignProductRow[]
      };
    }

    const byAffiliate = new Map<string, CampaignAffiliateRow>();
    const productMap = new Map(products.map(p => [p.id, p]));
    const byProduct = new Map<string, CampaignProductRow>();

    let totalNet = 0;
    let affiliateNet = 0;
    let directNet = 0;
    let orderCount = 0;

    baseFilteredOrders.forEach(o => {
      if (!orderMatchesCampaign(o, selectedCampaignModal, products)) return;

      const orderNet = getOrderNetValue(o);
      totalNet += orderNet;
      orderCount += 1;

      if (o.affiliateId) {
        affiliateNet += orderNet;
        const affUser = userMap.get(o.affiliateId);
        const affName = formatShortPersonName(affUser?.name) || 'Afiliada Desconhecida';
        const mgrId = getEffectiveManagerId(o);
        const mgrName = mgrId ? (formatShortPersonName(userMap.get(mgrId)?.name) || 'Sem Gestora') : 'Sem Gestora';

        const cur = byAffiliate.get(o.affiliateId) || {
          affiliateId: o.affiliateId,
          managerName: mgrName,
          affiliateName: affName,
          netRevenue: 0
        };
        cur.netRevenue += orderNet;
        byAffiliate.set(o.affiliateId, cur);
      } else {
        directNet += orderNet;
      }

      const items = o.items || [];
      const itemsGrossSum = items.reduce(
        (sum, it) => sum + Number(it.price || 0) * Number(it.quantity || 0),
        0
      );

      items.forEach(item => {
        const prod = productMap.get(item.productId);
        const productName = prod?.name || `Produto (${item.productId.slice(0, 8)})`;
        const variantParts = [item.selectedVariation, item.selectedSize].filter(Boolean);
        const variantLabel = variantParts.join(' • ');
        const key = `${item.productId}:::${variantLabel}`;

        const qty = Number(item.quantity || 0);
        const itemGross = Number(item.price || 0) * qty;
        const itemNetValue = itemsGrossSum > 0
          ? orderNet * (itemGross / itemsGrossSum)
          : (items.length > 0 ? orderNet / items.length : 0);

        const cur = byProduct.get(key) || {
          key,
          productName,
          variantLabel,
          quantity: 0,
          totalValue: 0
        };
        cur.quantity += qty;
        cur.totalValue += itemNetValue;
        byProduct.set(key, cur);
      });
    });

    return {
      totalNet,
      affiliateNet,
      directNet,
      orderCount,
      topAffiliates: Array.from(byAffiliate.values())
        .sort((a, b) => b.netRevenue - a.netRevenue)
        .slice(0, 10),
      products: Array.from(byProduct.values()).sort((a, b) => b.totalValue - a.totalValue)
    };
  }, [selectedCampaignModal, baseFilteredOrders, products, userMap]);

  const hasActiveFilters = Boolean(
    dateStart ||
    dateEnd ||
    managerFilter !== 'ALL' ||
    affiliateFilter !== 'ALL' ||
    campaignFilter !== 'ALL' ||
    categoryFilter !== 'ALL'
  );

  const handleClearFilters = () => {
    setDateStart('');
    setDateEnd('');
    setManagerFilter('ALL');
    setAffiliateFilter('ALL');
    setCampaignFilter('ALL');
    setCategoryFilter('ALL');
  };

  const handleOpenCampaignModal = (campaignId: string) => {
    const camp = campaigns.find(c => c.id === campaignId);
    if (camp) {
      setCampaignModalTab('ranking');
      setSelectedCampaignModal(camp);
    }
  };

  return (
    <div className="space-y-1.5 text-slate-800">
      {/* Header do Módulo Relatórios */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#002b5c] text-white flex items-center justify-center shadow-sm">
            <BarChart3 size={14} />
          </div>
          <div>
            <p className="text-[8px] font-black uppercase tracking-[0.2em] text-slate-400 leading-none">Relatórios</p>
            <h2 className="text-sm font-black text-[#002b5c] tracking-tight leading-tight">
              {activeReport === 'dashboard' ? 'Dashboard Executivo' : activeReport === 'products' ? 'Vendas por Produto' : 'Financeiro'}
            </h2>
          </div>
        </div>

        {/* Sub-navegação de relatórios */}
        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveReport('dashboard')}
            className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider transition-all ${activeReport === 'dashboard'
              ? 'bg-[#002b5c] text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-800'
              }`}
          >
            Dashboard
          </button>
          <button
            type="button"
            onClick={() => setActiveReport('products')}
            className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider transition-all ${activeReport === 'products'
              ? 'bg-[#002b5c] text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-800'
              }`}
          >
            Vendas por Produto
          </button>
          <button
            type="button"
            onClick={() => setActiveReport('finance')}
            className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider transition-all ${activeReport === 'finance'
              ? 'bg-[#002b5c] text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-800'
              }`}
          >
            Financeiro
          </button>
        </div>
      </div>

      {/* Barra de Filtros */}
      <div className="bg-white p-2.5 px-3 rounded-xl border border-slate-200/80 shadow-sm space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[#002b5c]">
            <Filter size={12} />
            <span className="text-[10px] font-black uppercase tracking-wider">Filtros</span>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 text-[9px] font-black uppercase tracking-wider transition-colors"
            >
              <RotateCcw size={10} />
              Limpar
            </button>
          )}
        </div>

        <div className={`grid items-stretch gap-1.5 ${activeReport === 'finance' ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-6'}`}>
          <div className="flex flex-col gap-1">
            <label className="h-3.5 text-[8px] font-black uppercase text-slate-400 tracking-widest ml-0.5 flex items-center gap-1 leading-none">
              <Calendar size={9} /> Data Início
            </label>
            <input
              type="date"
              value={dateStart}
              onChange={e => setDateStart(e.target.value)}
              className="block w-full h-[30px] bg-slate-50 border border-slate-200 px-2 rounded-lg font-semibold text-[11px] text-slate-700 outline-none focus:bg-white focus:border-[#002b5c] transition-all"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="h-3.5 text-[8px] font-black uppercase text-slate-400 tracking-widest ml-0.5 flex items-center gap-1 leading-none">
              <Calendar size={9} /> Data Fim
            </label>
            <input
              type="date"
              value={dateEnd}
              onChange={e => setDateEnd(e.target.value)}
              className="block w-full h-[30px] bg-slate-50 border border-slate-200 px-2 rounded-lg font-semibold text-[11px] text-slate-700 outline-none focus:bg-white focus:border-[#002b5c] transition-all"
            />
          </div>

          {activeReport !== 'finance' && (
            <div className="flex flex-col gap-1">
              <label className="h-3.5 text-[8px] font-black uppercase text-slate-400 tracking-widest ml-0.5 flex items-center leading-none">
                Gestor
              </label>
              <div className="relative">
                <select
                  value={managerFilter}
                  onChange={e => setManagerFilter(e.target.value)}
                  className="block w-full h-[30px] bg-slate-50 border border-slate-200 px-2 pr-6 rounded-lg font-semibold text-[11px] text-slate-700 outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
                >
                  <option value="ALL">Todos os Gestores</option>
                  {managerOptions.map(m => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={12} />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label className="h-3.5 text-[8px] font-black uppercase text-slate-400 tracking-widest ml-0.5 flex items-center leading-none">
              Afiliado
            </label>
            <div className="relative">
              <select
                value={affiliateFilter}
                onChange={e => setAffiliateFilter(e.target.value)}
                className="block w-full h-[30px] bg-slate-50 border border-slate-200 px-2 pr-6 rounded-lg font-semibold text-[11px] text-slate-700 outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
              >
                <option value="ALL">Todos os Afiliados</option>
                {affiliateOptions.map(a => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={12} />
            </div>
          </div>

          {activeReport !== 'finance' && (
            <div className="flex flex-col gap-1">
              <label className="h-3.5 text-[8px] font-black uppercase text-slate-400 tracking-widest ml-0.5 flex items-center leading-none">
                Campanhas
              </label>
              <div className="relative">
                <select
                  value={campaignFilter}
                  onChange={e => setCampaignFilter(e.target.value)}
                  className="block w-full h-[30px] bg-slate-50 border border-slate-200 px-2 pr-6 rounded-lg font-semibold text-[11px] text-slate-700 outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
                >
                  <option value="ALL">Todas as Campanhas</option>
                  {campaigns.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={12} />
              </div>
            </div>
          )}

          {activeReport !== 'finance' && (
            <div className="flex flex-col gap-1">
              <label className="h-3.5 text-[8px] font-black uppercase text-slate-400 tracking-widest ml-0.5 flex items-center leading-none">
                Categoria
              </label>
              <div className="relative">
                <select
                  value={categoryFilter}
                  onChange={e => setCategoryFilter(e.target.value)}
                  className="block w-full h-[30px] bg-slate-50 border border-slate-200 px-2 pr-6 rounded-lg font-semibold text-[11px] text-slate-700 outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
                >
                  <option value="ALL">Todas as Categorias</option>
                  {[...categories]
                    .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
                    .map(cat => (
                      <option key={cat.id} value={String(cat.id)}>{cat.name}</option>
                    ))}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={12} />
              </div>
            </div>
          )}
        </div>
      </div>

      {activeReport === 'products' ? (
        <ReportsProductsTab
          filteredOrders={filteredOrders}
          products={products}
          categories={categories}
          categoryFilter={categoryFilter}
        />
      ) : activeReport === 'finance' ? (
        <ReportsFinanceTab
          filteredOrders={filteredOrders}
          nonCancelledOrders={nonCancelledFilteredOrders}
          allOrders={orders}
          users={users}
          commissions={commissions}
          withdrawalRequests={withdrawalRequests}
          currentUserId={currentUserId}
          dateStart={dateStart}
          dateEnd={dateEnd}
          rules={rules}
        />
      ) : (
        <>
          {/* KPIs Executivos + Métrica Extra (Ticket Médio & Taxa de Recompra) */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-1.5">
            <div className="bg-white px-3 py-2 rounded-xl border border-slate-200/80 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[8px] font-black uppercase tracking-widest text-slate-400">Líquido s/ Frete</span>
                <div className="w-5 h-5 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <DollarSign size={11} />
                </div>
              </div>
              <p className="text-base font-black text-slate-900 tabular-nums leading-tight mt-0.5">R$ {formatCurrency(kpis.totalNet)}</p>
              <p className="text-[9px] font-semibold text-slate-500">
                {kpis.affiliateShare.toFixed(1)}% via afiliados
              </p>
            </div>

            <div className="bg-white px-3 py-2 rounded-xl border border-slate-200/80 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[8px] font-black uppercase tracking-widest text-slate-400">Pedidos Pagos</span>
                <div className="w-5 h-5 rounded-md bg-sky-50 text-sky-700 flex items-center justify-center">
                  <ShoppingBag size={11} />
                </div>
              </div>
              <p className="text-base font-black text-slate-900 tabular-nums leading-tight mt-0.5">{kpis.totalOrders.toLocaleString('pt-BR')}</p>
              <p className="text-[9px] font-semibold text-slate-500">
                {kpis.uniqueCustomers} clientes únicos
              </p>
            </div>

            <div className="bg-white px-3 py-2 rounded-xl border border-slate-200/80 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[8px] font-black uppercase tracking-widest text-slate-400">Ticket Médio</span>
                <div className="w-5 h-5 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center">
                  <TrendingUp size={11} />
                </div>
              </div>
              <p className="text-base font-black text-slate-900 tabular-nums leading-tight mt-0.5">R$ {formatCurrency(kpis.avgTicket)}</p>
              <p className="text-[9px] font-semibold text-slate-500">
                Por pedido s/ frete
              </p>
            </div>

            <div className="bg-white px-3 py-2 rounded-xl border border-slate-200/80 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[8px] font-black uppercase tracking-widest text-slate-400">Taxa de Recompra</span>
                <div className="w-5 h-5 rounded-md bg-slate-100 text-[#002b5c] flex items-center justify-center">
                  <Repeat size={11} />
                </div>
              </div>
              <p className="text-base font-black text-slate-900 tabular-nums leading-tight mt-0.5">{kpis.repurchaseRate.toFixed(1)}%</p>
              <p className="text-[9px] font-semibold text-slate-500">
                {kpis.returningCustomers} recorrentes
              </p>
            </div>
          </div>

          {/* Gráficos TOP 10 Gestores e TOP 10 Afiliados */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {/* TOP 10 Gestores de Vendas */}
            <div className="bg-white p-3 rounded-xl border border-slate-100 shadow-sm">
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-[#002b5c]/10 text-[#002b5c] flex items-center justify-center">
                    <Trophy size={14} />
                  </div>
                  <div>
                    <h3 className="text-xs font-black text-slate-900 leading-tight">TOP 10 Gestores de Vendas</h3>
                    <p className="text-[10px] font-medium text-slate-500">Valor Líquido s/ frete (pedidos pagos)</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllManagersModal(true)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#002b5c] text-[#002b5c] hover:text-white text-[10px] font-black uppercase tracking-wider transition-all shrink-0"
                >
                  Ver Todos ({allManagers.length})
                </button>
              </div>

              {topManagers.length === 0 ? (
                <div className="h-72 flex items-center justify-center text-xs font-semibold text-slate-400">
                  Nenhum dado de gestor encontrado para os filtros aplicados.
                </div>
              ) : (
                <div className="h-80 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topManagers} layout="vertical" margin={{ top: 6, right: 92, left: 6, bottom: 6 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                      <XAxis
                        type="number"
                        tickFormatter={formatCompactCurrency}
                        tick={{ fontSize: 10, fill: '#64748b', fontWeight: 700 }}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={145}
                        interval={0}
                        tickFormatter={(name: string) => (name && name.length > 20 ? `${name.slice(0, 18)}…` : name)}
                        tick={{ fontSize: 11, fill: '#0f172a', fontWeight: 700 }}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload || !payload.length) return null;
                          const data = payload[0].payload as (typeof topManagers)[number];
                          return (
                            <div className="bg-white border border-slate-200 rounded-xl shadow-lg px-3 py-2 text-[11px] space-y-1">
                              <p className="font-black text-[#002b5c] border-b border-slate-100 pb-1">
                                {data.name} ({data.orderCount} ped.)
                              </p>
                              <div className="flex items-center justify-between gap-4">
                                <span className="text-slate-500 font-semibold">Equipe (Afiliadas):</span>
                                <span className="font-bold text-emerald-700 tabular-nums">
                                  R$ {formatCurrency(data.teamRevenue)} ({data.teamOrders})
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-4">
                                <span className="text-slate-500 font-semibold">Venda Direta (Gestora):</span>
                                <span className="font-bold text-sky-700 tabular-nums">
                                  R$ {formatCurrency(data.directRevenue)} ({data.directOrders})
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-100">
                                <span className="font-black text-slate-700">Total Líquido s/ frete:</span>
                                <span className="font-black text-[#002b5c] tabular-nums">
                                  R$ {formatCurrency(data.netRevenue)}
                                </span>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar dataKey="netRevenue" fill="#002b5c" radius={[0, 6, 6, 0]} barSize={20}>
                        <LabelList
                          dataKey="netRevenue"
                          position="right"
                          formatter={(v: any) => `R$ ${formatCurrency(Number(v))}`}
                          style={{ fontSize: 10, fontWeight: 800, fill: '#002b5c' }}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* TOP 10 Afiliados */}
            <div className="bg-white p-3 rounded-xl border border-slate-100 shadow-sm">
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Users size={14} />
                  </div>
                  <div>
                    <h3 className="text-xs font-black text-slate-900 leading-tight">TOP 10 Afiliados</h3>
                    <p className="text-[10px] font-medium text-slate-500">Valor Líquido s/ frete (pedidos pagos)</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllAffiliatesModal(true)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-600 text-emerald-700 hover:text-white text-[10px] font-black uppercase tracking-wider transition-all shrink-0"
                >
                  Ver Todos ({allAffiliates.length})
                </button>
              </div>

              {topAffiliates.length === 0 ? (
                <div className="h-72 flex items-center justify-center text-xs font-semibold text-slate-400">
                  Nenhum dado de afiliado encontrado para os filtros aplicados.
                </div>
              ) : (
                <div className="h-80 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topAffiliates} layout="vertical" margin={{ top: 6, right: 92, left: 6, bottom: 6 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                      <XAxis
                        type="number"
                        tickFormatter={formatCompactCurrency}
                        tick={{ fontSize: 10, fill: '#64748b', fontWeight: 700 }}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={145}
                        interval={0}
                        tickFormatter={(name: string) => (name && name.length > 20 ? `${name.slice(0, 18)}…` : name)}
                        tick={{ fontSize: 11, fill: '#0f172a', fontWeight: 700 }}
                      />
                      <Tooltip
                        formatter={(value: any) => [`R$ ${formatCurrency(Number(value))}`, 'Líquido s/ frete']}
                        labelFormatter={(label: any) => `Afiliado: ${label}`}
                        contentStyle={{
                          borderRadius: '14px',
                          border: '1px solid #e2e8f0',
                          boxShadow: '0 10px 25px -5px rgba(0,0,0,0.08)',
                          fontSize: '12px',
                          fontWeight: 700
                        }}
                      />
                      <Bar dataKey="netRevenue" fill="#059669" radius={[0, 6, 6, 0]} barSize={20}>
                        <LabelList
                          dataKey="netRevenue"
                          position="right"
                          formatter={(v: any) => `R$ ${formatCurrency(Number(v))}`}
                          style={{ fontSize: 10, fontWeight: 800, fill: '#059669' }}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Gráfico de Barras de Todas as Campanhas (interativo -> Modal Top 10 Afiliadas) */}
          <div className="bg-white p-3 rounded-xl border border-slate-100 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1.5">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Megaphone size={14} />
                </div>
                <div>
                  <h3 className="text-xs font-black text-slate-900 leading-tight">Desempenho de Campanhas</h3>
                  <p className="text-[10px] font-medium text-slate-500">
                    Valor Líquido s/ frete por campanha — clique em uma campanha para ver o Top 10 de afiliadas
                  </p>
                </div>
              </div>
            </div>

            {campaignChartData.length === 0 ? (
              <div className="h-52 flex items-center justify-center text-xs font-semibold text-slate-400">
                Nenhuma campanha cadastrada.
              </div>
            ) : (
              <>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={campaignChartData} margin={{ top: 24, right: 16, left: 6, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis
                        dataKey="shortName"
                        tick={{ fontSize: 10, fill: '#0f172a', fontWeight: 700 }}
                        interval={0}
                        angle={campaignChartData.length > 6 ? -18 : 0}
                        textAnchor={campaignChartData.length > 6 ? 'end' : 'middle'}
                        height={44}
                      />
                      <YAxis
                        tickFormatter={formatCompactCurrency}
                        tick={{ fontSize: 10, fill: '#64748b', fontWeight: 700 }}
                      />
                      <Tooltip
                        formatter={(value: any) => [`R$ ${formatCurrency(Number(value))}`, 'Líquido s/ frete']}
                        labelFormatter={(_label: any, payload: any) => {
                          const entry = payload?.[0]?.payload as CampaignChartEntry | undefined;
                          return entry ? `${entry.name} (${entry.orderCount} pedidos)` : '';
                        }}
                        contentStyle={{
                          borderRadius: '14px',
                          border: '1px solid #e2e8f0',
                          boxShadow: '0 10px 25px -5px rgba(0,0,0,0.08)',
                          fontSize: '12px',
                          fontWeight: 700
                        }}
                      />
                      <Bar
                        dataKey="netRevenue"
                        radius={[6, 6, 0, 0]}
                        barSize={38}
                        className="cursor-pointer"
                        onClick={(data: any) => {
                          const id = data?.id || data?.payload?.id;
                          if (id) handleOpenCampaignModal(id);
                        }}
                      >
                        <LabelList
                          dataKey="netRevenue"
                          position="top"
                          formatter={(v: any) => formatCompactCurrency(Number(v))}
                          style={{ fontSize: 10, fontWeight: 800, fill: '#0f172a' }}
                        />
                        {campaignChartData.map((entry, idx) => (
                          <Cell
                            key={entry.id}
                            fill={idx % 2 === 0 ? '#0284c7' : '#002b5c'}
                            className="cursor-pointer hover:opacity-85 transition-opacity"
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Atalhos clicáveis de campanhas para facilitar acesso em telas touch */}
                <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-1">
                  {campaignChartData.map(camp => (
                    <button
                      key={camp.id}
                      type="button"
                      onClick={() => handleOpenCampaignModal(camp.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-[#002b5c] hover:text-white text-slate-700 border border-slate-200 text-[11px] font-bold transition-colors"
                    >
                      <span>{camp.name}</span>
                      <span className="text-[10px] font-black opacity-75">
                        R$ {formatCurrency(camp.netRevenue)}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Métrica Extra: Evolução Diária Comparativa por Mês */}
          <div className="bg-white p-3 rounded-xl border border-slate-100 shadow-sm">
            <div className="flex items-center gap-2 mb-1.5">
              <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center">
                <TrendingUp size={14} />
              </div>
              <div>
                <h3 className="text-xs font-black text-slate-900 leading-tight">Evolução Diária de Vendas Líquidas s/ Frete (Comparativo Mensal)</h3>
                <p className="text-[10px] font-medium text-slate-500">1 linha por mês (dias 01 a 31) para comparar os dias de maior pico</p>
              </div>
            </div>

            {monthlyDailySeries.months.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-xs font-semibold text-slate-400">
                Sem movimentação no período selecionado.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthlyDailySeries.rows} margin={{ top: 12, right: 16, left: 6, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#64748b', fontWeight: 700 }} />
                    <YAxis tickFormatter={formatCompactCurrency} tick={{ fontSize: 10, fill: '#64748b', fontWeight: 700 }} />
                    <Tooltip
                      itemSorter={(item: any) => {
                        const idx = monthlyDailySeries.months.findIndex(m => m.key === item?.dataKey);
                        return idx >= 0 ? idx : 999;
                      }}
                      formatter={(value: any, name: any) => [`R$ ${formatCurrency(Number(value))}`, name]}
                      labelFormatter={(day: any) => `Dia ${day}`}
                      contentStyle={{
                        borderRadius: '14px',
                        border: '1px solid #e2e8f0',
                        boxShadow: '0 10px 25px -5px rgba(0,0,0,0.08)',
                        fontSize: '12px',
                        fontWeight: 700
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 700 }} />
                    {monthlyDailySeries.months.map(m => (
                      <Line
                        key={m.key}
                        type="monotone"
                        dataKey={m.key}
                        name={m.label}
                        stroke={m.color}
                        strokeWidth={2.2}
                        dot={{ r: 2.5 }}
                        activeDot={{ r: 5 }}
                        connectNulls={false}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal: Todos os Gestores de Vendas */}
      {showAllManagersModal && (
        <div
          className="fixed inset-0 z-[250] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3"
          onClick={() => setShowAllManagersModal(false)}
        >
          <div
            className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden flex flex-col max-h-[85vh]"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#002b5c] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
                  <Trophy size={15} />
                </div>
                <div>
                  <p className="text-[9px] font-black uppercase tracking-[0.2em] text-blue-200">
                    Ranking Completo ({allManagers.length} gestores)
                  </p>
                  <h4 className="text-sm font-black leading-tight">Todos os Gestores de Vendas</h4>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAllManagersModal(false)}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
                aria-label="Fechar"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-3 overflow-y-auto">
              {allManagers.length === 0 ? (
                <div className="py-10 text-center text-xs font-semibold text-slate-400">
                  Nenhum gestor encontrado.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[9px] font-black uppercase tracking-widest text-slate-400">
                        <th className="py-2 px-2">#</th>
                        <th
                          onClick={() => handleToggleManagerSort('name')}
                          className="py-2 px-2 cursor-pointer select-none hover:text-[#002b5c] transition-colors"
                        >
                          Gestor {managerSortKey === 'name' ? (managerSortDir === 'asc' ? '↑' : '↓') : '↕'}
                        </th>
                        <th
                          onClick={() => handleToggleManagerSort('orderCount')}
                          className="py-2 px-2 text-center cursor-pointer select-none hover:text-[#002b5c] transition-colors"
                        >
                          Pedidos {managerSortKey === 'orderCount' ? (managerSortDir === 'asc' ? '↑' : '↓') : '↕'}
                        </th>
                        <th
                          onClick={() => handleToggleManagerSort('teamRevenue')}
                          className="py-2 px-2 text-right cursor-pointer select-none hover:text-[#002b5c] transition-colors"
                        >
                          Equipe {managerSortKey === 'teamRevenue' ? (managerSortDir === 'asc' ? '↑' : '↓') : '↕'}
                        </th>
                        <th
                          onClick={() => handleToggleManagerSort('directRevenue')}
                          className="py-2 px-2 text-right cursor-pointer select-none hover:text-[#002b5c] transition-colors"
                        >
                          Venda Direta {managerSortKey === 'directRevenue' ? (managerSortDir === 'asc' ? '↑' : '↓') : '↕'}
                        </th>
                        <th
                          onClick={() => handleToggleManagerSort('netRevenue')}
                          className="py-2 px-2 text-right cursor-pointer select-none hover:text-[#002b5c] transition-colors"
                        >
                          Total Líquido {managerSortKey === 'netRevenue' ? (managerSortDir === 'asc' ? '↑' : '↓') : '↕'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {sortedAllManagers.map((mgr, idx) => {
                        const hasNoSales = mgr.teamOrders === 0 && mgr.directOrders === 0;
                        return (
                          <tr
                            key={mgr.id}
                            className={`transition-colors ${hasNoSales
                                ? 'bg-red-50/70 hover:bg-red-100/70 text-red-700'
                                : 'hover:bg-slate-50/80'
                              }`}
                          >
                            <td className={`py-1.5 px-2 font-black tabular-nums ${hasNoSales ? 'text-red-500' : 'text-slate-500'}`}>
                              {idx + 1}º
                            </td>
                            <td className={`py-1.5 px-2 font-bold ${hasNoSales ? 'text-red-700' : 'text-slate-900'}`}>
                              {mgr.name}
                            </td>
                            <td className={`py-1.5 px-2 text-center font-bold tabular-nums ${hasNoSales ? 'text-red-600' : 'text-slate-700'}`}>
                              {mgr.orderCount}
                            </td>
                            <td className="py-1.5 px-2 text-right tabular-nums">
                              <span className={`font-bold ${hasNoSales ? 'text-red-600' : 'text-slate-700'}`}>
                                R$ {formatCurrency(mgr.teamRevenue)}
                              </span>
                              <span className={`text-[10px] ml-1 ${hasNoSales ? 'text-red-400' : 'text-slate-400'}`}>
                                ({mgr.teamOrders})
                              </span>
                            </td>
                            <td className="py-1.5 px-2 text-right tabular-nums">
                              <span className={`font-bold ${hasNoSales ? 'text-red-600' : 'text-slate-700'}`}>
                                R$ {formatCurrency(mgr.directRevenue)}
                              </span>
                              <span className={`text-[10px] ml-1 ${hasNoSales ? 'text-red-400' : 'text-slate-400'}`}>
                                ({mgr.directOrders})
                              </span>
                            </td>
                            <td className={`py-1.5 px-2 text-right font-black tabular-nums ${hasNoSales ? 'text-red-700' : 'text-emerald-600'}`}>
                              R$ {formatCurrency(mgr.netRevenue)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 bg-slate-50 text-xs">
                        <td colSpan={2} className="py-2 px-2 font-black text-[#002b5c] uppercase text-[10px] tracking-wider">
                          Total Geral
                        </td>
                        <td className="py-2 px-2 text-center font-black text-[#002b5c] tabular-nums">
                          {allManagers.reduce((acc, m) => acc + m.orderCount, 0)}
                        </td>
                        <td className="py-2 px-2 text-right font-black text-slate-700 tabular-nums">
                          R$ {formatCurrency(allManagers.reduce((acc, m) => acc + m.teamRevenue, 0))}
                        </td>
                        <td className="py-2 px-2 text-right font-black text-slate-700 tabular-nums">
                          R$ {formatCurrency(allManagers.reduce((acc, m) => acc + m.directRevenue, 0))}
                        </td>
                        <td className="py-2 px-2 text-right font-black text-emerald-700 tabular-nums">
                          R$ {formatCurrency(allManagers.reduce((acc, m) => acc + m.netRevenue, 0))}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Todos os Afiliados */}
      {showAllAffiliatesModal && (
        <div
          className="fixed inset-0 z-[250] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3"
          onClick={() => setShowAllAffiliatesModal(false)}
        >
          <div
            className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden flex flex-col max-h-[85vh]"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#002b5c] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
                  <Users size={15} />
                </div>
                <div>
                  <p className="text-[9px] font-black uppercase tracking-[0.2em] text-blue-200">
                    Ranking Completo ({allAffiliates.length} afiliadas)
                  </p>
                  <h4 className="text-sm font-black leading-tight">Relação de Vendas — Todas as Afiliadas</h4>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAllAffiliatesModal(false)}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
                aria-label="Fechar"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-3 overflow-y-auto">
              {allAffiliates.length === 0 ? (
                <div className="py-10 text-center text-xs font-semibold text-slate-400">
                  Nenhuma afiliada encontrada.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[9px] font-black uppercase tracking-widest text-slate-400">
                        <th className="py-2 px-2">#</th>
                        <th
                          onClick={() => handleToggleAffiliateSort('name')}
                          className="py-2 px-2 cursor-pointer select-none hover:text-[#002b5c] transition-colors"
                        >
                          Afiliada {affiliateSortKey === 'name' ? (affiliateSortDir === 'asc' ? '↑' : '↓') : '↕'}
                        </th>
                        <th
                          onClick={() => handleToggleAffiliateSort('managerName')}
                          className="py-2 px-2 cursor-pointer select-none hover:text-[#002b5c] transition-colors"
                        >
                          Gestora {affiliateSortKey === 'managerName' ? (affiliateSortDir === 'asc' ? '↑' : '↓') : '↕'}
                        </th>
                        <th
                          onClick={() => handleToggleAffiliateSort('orderCount')}
                          className="py-2 px-2 text-center cursor-pointer select-none hover:text-[#002b5c] transition-colors"
                        >
                          Pedidos {affiliateSortKey === 'orderCount' ? (affiliateSortDir === 'asc' ? '↑' : '↓') : '↕'}
                        </th>
                        <th
                          onClick={() => handleToggleAffiliateSort('netRevenue')}
                          className="py-2 px-2 text-right cursor-pointer select-none hover:text-[#002b5c] transition-colors"
                        >
                          Total Líquido {affiliateSortKey === 'netRevenue' ? (affiliateSortDir === 'asc' ? '↑' : '↓') : '↕'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {sortedAllAffiliates.map((aff, idx) => {
                        const hasNoSales = aff.orderCount === 0;
                        return (
                          <tr
                            key={aff.id}
                            className={`transition-colors ${
                              hasNoSales
                                ? 'bg-red-50/70 hover:bg-red-100/70 text-red-700'
                                : 'hover:bg-slate-50/80'
                            }`}
                          >
                            <td className={`py-1.5 px-2 font-black tabular-nums ${hasNoSales ? 'text-red-500' : 'text-slate-500'}`}>
                              {idx + 1}º
                            </td>
                            <td className={`py-1.5 px-2 font-bold ${hasNoSales ? 'text-red-700' : 'text-slate-900'}`}>
                              {aff.name}
                            </td>
                            <td className={`py-1.5 px-2 font-medium ${hasNoSales ? 'text-red-500' : 'text-slate-500'}`}>
                              {aff.managerName}
                            </td>
                            <td className={`py-1.5 px-2 text-center font-bold tabular-nums ${hasNoSales ? 'text-red-600' : 'text-slate-700'}`}>
                              {aff.orderCount}
                            </td>
                            <td className={`py-1.5 px-2 text-right font-black tabular-nums ${hasNoSales ? 'text-red-700' : 'text-emerald-600'}`}>
                              R$ {formatCurrency(aff.netRevenue)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 bg-slate-50 text-xs">
                        <td colSpan={3} className="py-2 px-2 font-black text-[#002b5c] uppercase text-[10px] tracking-wider">
                          Total Geral
                        </td>
                        <td className="py-2 px-2 text-center font-black text-[#002b5c] tabular-nums">
                          {allAffiliates.reduce((acc, a) => acc + a.orderCount, 0)}
                        </td>
                        <td className="py-2 px-2 text-right font-black text-emerald-700 tabular-nums">
                          R$ {formatCurrency(allAffiliates.reduce((acc, a) => acc + a.netRevenue, 0))}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Top 10 Afiliadas / Produtos da Campanha */}
      {selectedCampaignModal && (
        <div
          className="fixed inset-0 z-[250] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3"
          onClick={() => setSelectedCampaignModal(null)}
        >
          <div
            className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden flex flex-col max-h-[85vh]"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-gradient-to-r from-slate-50 to-white border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <Award size={16} />
                </div>
                <div className="min-w-0">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                    Campanha • {modalCampaignData.orderCount} pedidos pagos
                  </p>
                  <h4 className="text-sm font-black text-[#002b5c] leading-tight truncate">
                    {selectedCampaignModal.name}
                  </h4>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right hidden sm:block">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Total Líquido s/ Frete</p>
                  <p className="text-sm font-black text-emerald-600 tabular-nums">
                    R$ {formatCurrency(modalCampaignData.totalNet)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCampaignModal(null)}
                  className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Abas do Modal + Resumo de Conciliação */}
            <div className="px-4 py-2 bg-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCampaignModalTab('ranking')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${campaignModalTab === 'ranking'
                      ? 'bg-[#002b5c] text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                >
                  <Trophy size={11} />
                  Top 10 Afiliadas
                </button>
                <button
                  type="button"
                  onClick={() => setCampaignModalTab('products')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${campaignModalTab === 'products'
                      ? 'bg-[#002b5c] text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                >
                  <Package size={11} />
                  Produtos ({modalCampaignData.products.length})
                </button>
              </div>

              <div className="flex items-center gap-2 text-[10px] font-semibold text-slate-500 tabular-nums">
                <span>Afiliadas: <strong className="text-slate-800">R$ {formatCurrency(modalCampaignData.affiliateNet)}</strong></span>
                <span className="text-slate-300">•</span>
                <span>Venda Direta: <strong className="text-slate-800">R$ {formatCurrency(modalCampaignData.directNet)}</strong></span>
              </div>
            </div>

            <div className="overflow-y-auto flex-1 px-4 py-3">
              {campaignModalTab === 'ranking' ? (
                modalCampaignData.topAffiliates.length === 0 ? (
                  <div className="py-8 text-center text-xs font-semibold text-slate-400">
                    Nenhuma venda com afiliada encontrada para esta campanha nos filtros atuais.
                    {modalCampaignData.directNet > 0 && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        Total em venda direta (sem afiliada): <strong>R$ {formatCurrency(modalCampaignData.directNet)}</strong>
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-[9px] font-black uppercase tracking-widest text-slate-400">
                          <th className="py-2 px-2">Gestora</th>
                          <th className="py-2 px-2">Afiliada</th>
                          <th className="py-2 px-2 text-right">Valor Líquido s/ frete</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {modalCampaignData.topAffiliates.map((row, idx) => (
                          <tr key={row.affiliateId} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-2 px-2 font-medium text-slate-600">
                              {row.managerName}
                            </td>
                            <td className="py-2 px-2 font-bold text-slate-900">
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-black ${idx === 0
                                    ? 'bg-amber-400 text-white'
                                    : idx === 1
                                      ? 'bg-slate-300 text-slate-800'
                                      : idx === 2
                                        ? 'bg-amber-700/70 text-white'
                                        : 'bg-slate-100 text-slate-600'
                                    }`}
                                >
                                  {idx + 1}
                                </span>
                                <span>{row.affiliateName}</span>
                              </span>
                            </td>
                            <td className="py-2 px-2 text-right font-black text-emerald-600 tabular-nums">
                              R$ {formatCurrency(row.netRevenue)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        {modalCampaignData.directNet > 0 && (
                          <tr className="border-t border-slate-200 bg-slate-50/50 text-[11px]">
                            <td colSpan={2} className="py-2 px-2 font-semibold text-slate-500">
                              Venda Direta (pedidos sem afiliada)
                            </td>
                            <td className="py-2 px-2 text-right font-bold text-slate-700 tabular-nums">
                              R$ {formatCurrency(modalCampaignData.directNet)}
                            </td>
                          </tr>
                        )}
                        <tr className="border-t-2 border-slate-200 bg-slate-50 text-xs">
                          <td colSpan={2} className="py-2 px-2 font-black text-[#002b5c] uppercase text-[10px] tracking-wider">
                            Total da Campanha (Líquido s/ frete)
                          </td>
                          <td className="py-2 px-2 text-right font-black text-emerald-700 tabular-nums">
                            R$ {formatCurrency(modalCampaignData.totalNet)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )
              ) : modalCampaignData.products.length === 0 ? (
                <div className="py-8 text-center text-xs font-semibold text-slate-400">
                  Nenhum produto vendido encontrado para esta campanha nos filtros atuais.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[9px] font-black uppercase tracking-widest text-slate-400">
                        <th className="py-2 px-2">Produto</th>
                        <th className="py-2 px-2 text-center">Quantidade</th>
                        <th className="py-2 px-2 text-right">Valor Líquido s/ frete</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {modalCampaignData.products.map(prod => (
                        <tr key={prod.key} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2 px-2">
                            <p className="font-bold text-slate-900 leading-tight">{prod.productName}</p>
                            {prod.variantLabel && (
                              <p className="text-[10px] font-medium text-slate-500">{prod.variantLabel}</p>
                            )}
                          </td>
                          <td className="py-2 px-2 text-center font-black text-slate-700 tabular-nums">
                            {prod.quantity}
                          </td>
                          <td className="py-2 px-2 text-right font-black text-emerald-600 tabular-nums">
                            R$ {formatCurrency(prod.totalValue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 bg-slate-50 text-xs">
                        <td className="py-2 px-2 font-black text-[#002b5c] uppercase text-[10px] tracking-wider">
                          Total
                        </td>
                        <td className="py-2 px-2 text-center font-black text-[#002b5c] tabular-nums">
                          {modalCampaignData.products.reduce((acc, p) => acc + p.quantity, 0)}
                        </td>
                        <td className="py-2 px-2 text-right font-black text-emerald-700 tabular-nums">
                          R$ {formatCurrency(modalCampaignData.products.reduce((acc, p) => acc + p.totalValue, 0))}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminReports;

