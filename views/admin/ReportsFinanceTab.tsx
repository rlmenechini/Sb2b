import React, { useMemo, useState } from 'react';
import {
  Hash, DollarSign, Truck, CheckCircle, Wallet, Landmark, Calendar, BarChart2
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList
} from 'recharts';
import { Commission, Order, OrderStatus, User, UserRole, WithdrawalRequest } from '../../types';
import { formatCurrency } from '../../src/utils/formatters';

interface ReportsFinanceTabProps {
  filteredOrders: Order[];
  nonCancelledOrders?: Order[];
  allOrders: Order[];
  users: User[];
  commissions: Commission[];
  withdrawalRequests: WithdrawalRequest[];
  currentUserId?: string;
}

const PAID_STATUS_SET = new Set<string>([
  OrderStatus.APPROVED,
  OrderStatus.LABEL_GENERATED,
  OrderStatus.PRINT_LABEL,
  OrderStatus.IN_TRANSIT,
  OrderStatus.DELIVERED,
  'SHIPPED'
]);

const MONTH_NAMES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

const formatCompactCurrency = (value: number): string => {
  if (value >= 1000000) return `R$ ${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `R$ ${(value / 1000).toFixed(1)}k`;
  return `R$ ${value.toFixed(0)}`;
};

export const ReportsFinanceTab: React.FC<ReportsFinanceTabProps> = ({
  filteredOrders,
  nonCancelledOrders,
  allOrders,
  users,
  commissions,
  withdrawalRequests,
  currentUserId
}) => {
  const [includePending, setIncludePending] = useState(true);
  const [scheduleStatusFilter, setScheduleStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');

  const activeOrders = useMemo(() => {
    return includePending && nonCancelledOrders ? nonCancelledOrders : filteredOrders;
  }, [includePending, nonCancelledOrders, filteredOrders]);

  const pendingOnlyStats = useMemo(() => {
    if (!nonCancelledOrders) return { count: 0, gross: 0, net: 0 };
    const paidIds = new Set(filteredOrders.map(o => o.id));
    const pendingList = nonCancelledOrders.filter(o => !paidIds.has(o.id));
    let gross = 0;
    let net = 0;
    pendingList.forEach(o => {
      const g = Number(o.total || 0);
      const s = Number(o.shippingCost || 0);
      gross += g;
      net += Math.max(0, g - s);
    });
    return { count: pendingList.length, gross, net };
  }, [filteredOrders, nonCancelledOrders]);

  // 1. Totais Gerais (Qtde de Pedidos, Valor Bruto, Valor Líquido, Valor de Frete)
  const salesTotals = useMemo(() => {
    let grossTotal = 0;
    let shippingTotal = 0;
    let netTotal = 0;

    activeOrders.forEach(o => {
      const gross = Number(o.total || 0);
      const shipping = Number(o.shippingCost || 0);
      grossTotal += gross;
      shippingTotal += shipping;
      netTotal += Math.max(0, gross - shipping);
    });

    return {
      orderCount: activeOrders.length,
      grossTotal,
      netTotal,
      shippingTotal
    };
  }, [activeOrders]);

  // 2. Comissões de Parceiros: Pendente de Saque + Cronograma (Dia 15 e Dia 30)
  const commissionStats = useMemo(() => {
    const orderIdFilterSet = new Set(activeOrders.map(o => o.id));
    const baseCount = includePending
      ? allOrders.filter(o => o.status !== OrderStatus.CANCELLED && o.status !== OrderStatus.REFUNDED).length
      : allOrders.filter(o => PAID_STATUS_SET.has(String(o.status))).length;
    const hasOrderFilter = activeOrders.length !== baseCount;

    const relevantCommissions = hasOrderFilter
      ? commissions.filter(c => orderIdFilterSet.has(c.orderId))
      : commissions;

    let totalPendingWithdrawal = 0;
    let payDay15Total = 0;
    let payDay15Count = 0;
    let payDay30Total = 0;
    let payDay30Count = 0;

    const scheduleByDate = new Map<string, {
      dateKey: string;
      displayDate: string;
      cycle: 'DIA 15' | 'DIA 30';
      amount: number;
      count: number;
      partnerIds: Set<string>;
    }>();

    relevantCommissions
      .filter(c => c.status === 'PENDING')
      .forEach(c => {
        const amt = Number(c.amount || 0);
        totalPendingWithdrawal += amt;

        const dt = new Date(c.releaseDate);
        if (Number.isNaN(dt.getTime())) return;

        const day = dt.getUTCDate();
        const cycle: 'DIA 15' | 'DIA 30' = day <= 15 ? 'DIA 15' : 'DIA 30';

        if (cycle === 'DIA 15') {
          payDay15Total += amt;
          payDay15Count += 1;
        } else {
          payDay30Total += amt;
          payDay30Count += 1;
        }

        const yyyy = dt.getUTCFullYear();
        const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(dt.getUTCDate()).padStart(2, '0');
        const dateKey = `${yyyy}-${mm}-${dd}`;
        const displayDate = `${dd}/${mm}/${yyyy}`;

        const entry = scheduleByDate.get(dateKey) || {
          dateKey,
          displayDate,
          cycle,
          amount: 0,
          count: 0,
          partnerIds: new Set<string>()
        };
        entry.amount += amt;
        entry.count += 1;
        entry.partnerIds.add(c.userId);
        scheduleByDate.set(dateKey, entry);
      });

    const requestedWithdrawalsPending = (withdrawalRequests || [])
      .filter(w => w.status === 'PENDING')
      .reduce((acc, w) => acc + Number(w.amount || 0), 0);

    const scheduleRows = Array.from(scheduleByDate.values())
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .map(r => ({
        dateKey: r.dateKey,
        displayDate: r.displayDate,
        cycle: r.cycle,
        amount: r.amount,
        count: r.count,
        partnerCount: r.partnerIds.size
      }));

    return {
      totalPendingWithdrawal,
      requestedWithdrawalsPending,
      payDay15Total,
      payDay15Count,
      payDay30Total,
      payDay30Count,
      scheduleRows
    };
  }, [commissions, activeOrders, allOrders, withdrawalRequests, includePending]);

  // 3. Comissão de Plataforma Pendente de Saque (Total Comissão Plataforma - Saques Aprovados)
  const platformStats = useMemo(() => {
    const activeOrderIds = new Set(activeOrders.map(o => o.id));
    const baseCount = includePending
      ? allOrders.filter(o => o.status !== OrderStatus.CANCELLED && o.status !== OrderStatus.REFUNDED).length
      : allOrders.filter(o => PAID_STATUS_SET.has(String(o.status))).length;
    const hasOrderFilter = activeOrders.length !== baseCount;

    const targetOrders = hasOrderFilter
      ? activeOrders
      : (allOrders || []).filter(o => PAID_STATUS_SET.has(String(o.status)));

    const totalCommission = targetOrders.reduce(
      (acc, o) => acc + Number(o.platform_commission || 0),
      0
    );

    const adminUserIds = new Set(users.filter(u => u.role === UserRole.ADMIN).map(u => u.id));
    if (currentUserId) adminUserIds.add(currentUserId);

    const totalWithdrawn = (withdrawalRequests || [])
      .filter(w => w && adminUserIds.has(w.userId) && w.status === 'APPROVED')
      .reduce((acc, w) => acc + Number(w.amount || 0), 0);

    const pendingWithdrawal = hasOrderFilter
      ? totalCommission
      : Math.max(0, totalCommission - totalWithdrawn);

    // Também garante que activeOrderIds seja referenciado para consistência
    void activeOrderIds;

    return {
      totalCommission,
      totalWithdrawn,
      pendingWithdrawal
    };
  }, [activeOrders, allOrders, withdrawalRequests, users, currentUserId, includePending]);

  // 4. Gráfico: Comissões Calculadas por Mês (Parceiros + Plataforma)
  const monthlyCommissionsData = useMemo(() => {
    const orderById = new Map(activeOrders.map(o => [o.id, o]));
    const activeOrderIds = new Set(activeOrders.map(o => o.id));

    const monthMap = new Map<string, {
      monthKey: string;
      label: string;
      partnerCommissions: number;
      platformCommissions: number;
      total: number;
      count: number;
    }>();

    const ensureMonth = (dateStr?: string) => {
      if (!dateStr) return null;
      const dt = new Date(dateStr);
      if (Number.isNaN(dt.getTime())) return null;
      const yyyy = dt.getFullYear();
      const mmIndex = dt.getMonth();
      const monthKey = `${yyyy}-${String(mmIndex + 1).padStart(2, '0')}`;
      const label = `${MONTH_NAMES[mmIndex]}/${String(yyyy).slice(-2)}`;
      if (!monthMap.has(monthKey)) {
        monthMap.set(monthKey, {
          monthKey,
          label,
          partnerCommissions: 0,
          platformCommissions: 0,
          total: 0,
          count: 0
        });
      }
      return monthMap.get(monthKey)!;
    };

    commissions
      .filter(c => activeOrderIds.has(c.orderId) && c.status !== 'BLOCKED')
      .forEach(c => {
        const order = orderById.get(c.orderId);
        const bucket = ensureMonth(order?.createdAt || c.createdAt);
        if (!bucket) return;
        const amt = Number(c.amount || 0);
        bucket.partnerCommissions += amt;
        bucket.total += amt;
        bucket.count += 1;
      });

    activeOrders.forEach(o => {
      const plat = Number(o.platform_commission || 0);
      if (plat <= 0) return;
      const bucket = ensureMonth(o.createdAt);
      if (!bucket) return;
      bucket.platformCommissions += plat;
      bucket.total += plat;
    });

    return Array.from(monthMap.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  }, [activeOrders, commissions]);

  // 5. Cronograma de Pagamentos de Comissões Solicitadas (WithdrawalRequests) com filtro de status e ação
  const { withdrawalScheduleRows, pendingWithdrawalByCycle, scheduleStatusTotals } = useMemo(() => {
    const userMap = new Map(users.map(u => [u.id, u]));
    const seenKeys = new Set<string>();
    const deduped = (withdrawalRequests || []).filter(r => {
      const key = (r.pixKey && r.pixKey.startsWith('PAGAMENTO_PEDIDO_')) ? r.pixKey : r.id;
      if (seenKeys.has(key)) return false;
      seenKeys.add(key);
      return true;
    });

    let pendingDay15 = 0;
    let pendingDay30 = 0;
    let totalPending = 0;
    let totalApproved = 0;
    let totalRejected = 0;

    deduped.forEach(r => {
      const amt = Number(r.amount || 0);
      if (r.status === 'PENDING') {
        totalPending += amt;
        const dt = new Date(r.createdAt);
        const day = Number.isNaN(dt.getTime()) ? 1 : dt.getDate();
        if (day <= 15) pendingDay15 += amt;
        else pendingDay30 += amt;
      } else if (r.status === 'APPROVED') {
        totalApproved += amt;
      } else if (r.status === 'REJECTED') {
        totalRejected += amt;
      }
    });

    const rows = deduped
      .filter(r => scheduleStatusFilter === 'ALL' || r.status === scheduleStatusFilter)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map(r => {
        const dt = new Date(r.createdAt);
        const day = Number.isNaN(dt.getTime()) ? 1 : dt.getDate();
        const cycle: 'DIA 15' | 'DIA 30' = day <= 15 ? 'DIA 15' : 'DIA 30';
        const dateDisplay = Number.isNaN(dt.getTime())
          ? '-'
          : `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
        const partner = userMap.get(r.userId);
        return {
          id: r.id,
          dateDisplay,
          cycle,
          partnerName: partner?.name || partner?.email || 'Parceiro',
          amount: Number(r.amount || 0),
          status: r.status
        };
      });

    return {
      withdrawalScheduleRows: rows,
      pendingWithdrawalByCycle: { day15: pendingDay15, day30: pendingDay30 },
      scheduleStatusTotals: { pending: totalPending, approved: totalApproved, rejected: totalRejected }
    };
  }, [withdrawalRequests, users, scheduleStatusFilter]);

  return (
    <div className="space-y-1.5">
      {/* Barra de Modo de Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Base de Pedidos:</span>
          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setIncludePending(true)}
              className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider transition-all ${includePending ? 'bg-[#002b5c] text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
            >
              Todos Ativos ({nonCancelledOrders ? nonCancelledOrders.length : filteredOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setIncludePending(false)}
              className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider transition-all ${!includePending ? 'bg-[#002b5c] text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
            >
              Somente Pagos ({filteredOrders.length})
            </button>
          </div>
        </div>
        {pendingOnlyStats.count > 0 && (
          <div className="text-[10px] font-semibold text-slate-500 tabular-nums">
            <span className="font-black text-amber-600">{pendingOnlyStats.count} aguardando pagamento</span>: Bruto{' '}
            <span className="font-bold text-slate-700">R$ {formatCurrency(pendingOnlyStats.gross)}</span> · Líquido{' '}
            <span className="font-bold text-slate-700">R$ {formatCurrency(pendingOnlyStats.net)}</span>
          </div>
        )}
      </div>

      {/* Cards Somente com Totais */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-1.5">
        <div className="bg-white px-3 py-2.5 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[8px] font-black uppercase tracking-widest text-slate-400">Qtde de Pedidos</span>
            <div className="w-6 h-6 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
              <Hash size={12} />
            </div>
          </div>
          <p className="text-lg font-black text-teal-700 tabular-nums leading-tight mt-1">
            {salesTotals.orderCount.toLocaleString('pt-BR')}
          </p>
        </div>

        <div className="bg-white px-3 py-2.5 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[8px] font-black uppercase tracking-widest text-slate-400">Valor Bruto</span>
            <div className="w-6 h-6 rounded-lg bg-[#002b5c]/10 text-[#002b5c] flex items-center justify-center">
              <DollarSign size={12} />
            </div>
          </div>
          <p className="text-lg font-black text-[#002b5c] tabular-nums leading-tight mt-1">
            R$ {formatCurrency(salesTotals.grossTotal)}
          </p>
        </div>

        <div className="bg-white px-3 py-2.5 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[8px] font-black uppercase tracking-widest text-slate-400">Valor Líquido</span>
            <div className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle size={12} />
            </div>
          </div>
          <p className="text-lg font-black text-emerald-600 tabular-nums leading-tight mt-1">
            R$ {formatCurrency(salesTotals.netTotal)}
          </p>
        </div>

        <div className="bg-white px-3 py-2.5 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[8px] font-black uppercase tracking-widest text-slate-400">Valor de Frete</span>
            <div className="w-6 h-6 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center">
              <Truck size={12} />
            </div>
          </div>
          <p className="text-lg font-black text-slate-900 tabular-nums leading-tight mt-1">
            R$ {formatCurrency(salesTotals.shippingTotal)}
          </p>
        </div>

        <div className="bg-white px-3 py-2.5 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[8px] font-black uppercase tracking-widest text-slate-400">Comissão Pendente Saque</span>
            <div className="w-6 h-6 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Wallet size={12} />
            </div>
          </div>
          <p className="text-lg font-black text-amber-600 tabular-nums leading-tight mt-1">
            R$ {formatCurrency(commissionStats.totalPendingWithdrawal)}
          </p>
        </div>

        <div className="bg-white px-3 py-2.5 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[8px] font-black uppercase tracking-widest text-slate-400">Plataforma Pendente Saque</span>
            <div className="w-6 h-6 rounded-lg bg-slate-100 text-[#002b5c] flex items-center justify-center">
              <Landmark size={12} />
            </div>
          </div>
          <p className="text-lg font-black text-[#002b5c] tabular-nums leading-tight mt-1">
            R$ {formatCurrency(platformStats.pendingWithdrawal)}
          </p>
        </div>
      </div>

      {/* Gráfico: Comissões Calculadas por Mês */}
      <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-sm space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#002b5c]/10 text-[#002b5c] flex items-center justify-center">
              <BarChart2 size={14} />
            </div>
            <div>
              <h3 className="text-xs font-black text-slate-900 leading-tight">
                Comissões Calculadas por Mês
              </h3>
              <p className="text-[10px] font-medium text-slate-500">
                Evolução mensal das comissões de parceiros e comissão da plataforma
              </p>
            </div>
          </div>
        </div>

        {monthlyCommissionsData.length === 0 ? (
          <div className="py-8 text-center text-xs font-semibold text-slate-400">
            Nenhuma comissão calculada encontrada para o recorte atual.
          </div>
        ) : (
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyCommissionsData} margin={{ top: 22, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: '#64748b', fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatCompactCurrency}
                  tick={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                  width={60}
                />
                <Tooltip
                  formatter={(value: number, name: string) => [
                    `R$ ${formatCurrency(Number(value || 0))}`,
                    name
                  ]}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    fontSize: '11px',
                    fontWeight: 600
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '10px', fontWeight: 700 }} />
                <Bar
                  dataKey="partnerCommissions"
                  name="Comissões Parceiros"
                  fill="#002b5c"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                >
                  <LabelList
                    dataKey="partnerCommissions"
                    position="top"
                    formatter={(val: unknown) => {
                      const num = Number(val || 0);
                      return num > 0 ? `R$ ${formatCurrency(num)}` : '';
                    }}
                    style={{ fontSize: 9, fontWeight: 700, fill: '#002b5c' }}
                  />
                </Bar>
                <Bar
                  dataKey="platformCommissions"
                  name="Comissão Plataforma"
                  fill="#059669"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                >
                  <LabelList
                    dataKey="platformCommissions"
                    position="top"
                    formatter={(val: unknown) => {
                      const num = Number(val || 0);
                      return num > 0 ? `R$ ${formatCurrency(num)}` : '';
                    }}
                    style={{ fontSize: 9, fontWeight: 700, fill: '#059669' }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Cronograma de Pagamentos de Comissões Solicitadas */}
      <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-sm space-y-2">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center">
              <Calendar size={14} />
            </div>
            <div>
              <h3 className="text-xs font-black text-slate-900 leading-tight">
                Cronograma de Pagamentos de Comissões
              </h3>
              <p className="text-[10px] font-medium text-slate-500">
                Solicitações de saque por ciclo (Dia 15 / Dia 30) e status de pagamento
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-50 border border-sky-200/80 text-[10px] font-black text-sky-800 tabular-nums">
              Pendente Dia 15: R$ {formatCurrency(pendingWithdrawalByCycle.day15)}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 border border-amber-200/80 text-[10px] font-black text-amber-800 tabular-nums">
              Pendente Dia 30: R$ {formatCurrency(pendingWithdrawalByCycle.day30)}
            </span>

            <select
              value={scheduleStatusFilter}
              onChange={e => setScheduleStatusFilter(e.target.value as 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED')}
              aria-label="Filtrar status do cronograma"
              className="bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg font-bold text-[10px] text-slate-700 outline-none focus:bg-white focus:border-[#002b5c] cursor-pointer"
            >
              <option value="ALL">Status: Todos</option>
              <option value="APPROVED">Pago</option>
              <option value="PENDING">Pendente</option>
              <option value="REJECTED">Rejeitado</option>
            </select>
          </div>
        </div>

        {withdrawalScheduleRows.length === 0 ? (
          <div className="py-6 text-center text-xs font-semibold text-slate-400">
            Nenhuma solicitação de pagamento encontrada para o status selecionado.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[320px] overflow-y-auto border border-slate-100 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-50 z-10 shadow-[0_1px_0_0_#e2e8f0]">
                <tr className="text-[9px] font-black uppercase tracking-widest text-slate-500">
                  <th className="py-2 px-2">Data</th>
                  <th className="py-2 px-2">Ciclo</th>
                  <th className="py-2 px-2">Parceiro</th>
                  <th className="py-2 px-2 text-right">Valor</th>
                  <th className="py-2 px-2 text-center">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[11px]">
                {withdrawalScheduleRows.map(row => (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-1.5 px-2 font-bold text-slate-900 tabular-nums">{row.dateDisplay}</td>
                    <td className="py-1.5 px-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${row.cycle === 'DIA 15'
                            ? 'bg-sky-50 text-sky-700 border-sky-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                      >
                        {row.cycle}
                      </span>
                    </td>
                    <td className="py-1.5 px-2 font-semibold text-slate-700 truncate max-w-[200px]">
                      {row.partnerName}
                    </td>
                    <td className="py-1.5 px-2 text-right font-black text-[#002b5c] tabular-nums">
                      R$ {formatCurrency(row.amount)}
                    </td>
                    <td className="py-1.5 px-2 text-center">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${row.status === 'APPROVED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : row.status === 'REJECTED'
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                      >
                        {row.status === 'APPROVED' ? 'Pago' : row.status === 'REJECTED' ? 'Rejeitado' : 'Pendente'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="bg-amber-50 border border-amber-200/80 rounded-xl px-4 py-2.5 flex items-center justify-between">
          <span className="text-[11px] font-black uppercase tracking-wider text-amber-800">Total Pendente</span>
          <span className="text-sm font-black text-amber-900 tabular-nums">R$ {formatCurrency(scheduleStatusTotals.pending)}</span>
        </div>
        <div className="bg-emerald-50 border border-emerald-200/80 rounded-xl px-4 py-2.5 flex items-center justify-between">
          <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800">Total Pago</span>
          <span className="text-sm font-black text-emerald-900 tabular-nums">R$ {formatCurrency(scheduleStatusTotals.approved)}</span>
        </div>
        <div className="bg-red-50 border border-red-200/80 rounded-xl px-4 py-2.5 flex items-center justify-between">
          <span className="text-[11px] font-black uppercase tracking-wider text-red-800">Total Rejeitado</span>
          <span className="text-sm font-black text-red-900 tabular-nums">R$ {formatCurrency(scheduleStatusTotals.rejected)}</span>
        </div>
      </div>
    </div>
  );
};
