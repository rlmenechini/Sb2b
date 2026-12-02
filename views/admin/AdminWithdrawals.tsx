import React, { useState } from 'react';
import { Filter, Search, ChevronDown, X, Calendar, DollarSign, Landmark, FileText, CheckCircle, XCircle, ShieldCheck } from 'lucide-react';
import { User, WithdrawalRequest } from '../../types';

interface AdminWithdrawalsProps {
  withdrawalRequests: WithdrawalRequest[];
  users: User[];
  rules: any;
  isSuperAdmin?: boolean;
  onApproveWithdrawal: (id: string) => void;
  onRejectWithdrawal: (id: string, reason?: string) => void;
}

const formatCurrency = (value: number | string | undefined | null) => {
  if (value === undefined || value === null) return '0,00';
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return '0,00';
  return num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const AdminWithdrawals: React.FC<AdminWithdrawalsProps> = ({
  withdrawalRequests,
  users,
  rules,
  isSuperAdmin = false,
  onApproveWithdrawal,
  onRejectWithdrawal
}) => {
  const [withdrawalRequesterFilter, setWithdrawalRequesterFilter] = useState('');
  const [withdrawalStatusFilter, setWithdrawalStatusFilter] = useState('ALL');
  const [withdrawalCycleFilter, setWithdrawalCycleFilter] = useState<'ALL' | '15' | '30'>('ALL');
  const [showWithdrawalFilters, setShowWithdrawalFilters] = useState(false);

  return (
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

      {/* Cards de Métricas e Totais */}
      {(() => {
        const currentStatus = withdrawalStatusFilter === 'ALL' ? 'PENDING' : withdrawalStatusFilter;
        const isPaidFilter = withdrawalStatusFilter === 'APPROVED';

        const matchesRequester = (req: WithdrawalRequest) => {
          if (!withdrawalRequesterFilter) return true;
          const user = users.find(u => u.id === req.userId);
          const term = withdrawalRequesterFilter.toLowerCase();
          if (req.isPlatformBilling) {
            const label = `cobrança plataforma ${req.billingBreakdown?.beneficiaryName || ''}`.toLowerCase();
            if (label.includes(term)) return true;
          }
          return (user?.name || '').toLowerCase().includes(term) || (user?.email || '').toLowerCase().includes(term);
        };

        const seenKeys = new Set<string>();
        const baseFilteredRequests = withdrawalRequests.filter(r => {
          if (!matchesRequester(r)) return false;
          const key = (r.pixKey && r.pixKey.startsWith('PAGAMENTO_PEDIDO_')) ? r.pixKey : r.id;
          if (seenKeys.has(key)) return false;
          seenKeys.add(key);
          return true;
        });

        const cycle1Total = baseFilteredRequests.filter(r => {
          if (r.status !== currentStatus) return false;
          const d = new Date(r.createdAt);
          const day = d.getDate();
          const start = rules?.CYCLE_1_START || 1;
          const end = rules?.CYCLE_1_END || 15;
          if (start > end) return (day >= start || day <= end);
          return (day >= start && day <= end);
        }).reduce((acc, r) => acc + r.amount, 0);

        const cycle2Total = baseFilteredRequests.filter(r => {
          if (r.status !== currentStatus) return false;
          const d = new Date(r.createdAt);
          const day = d.getDate();
          const start = rules?.CYCLE_2_START || 16;
          const end = rules?.CYCLE_2_END || 31;
          if (start > end) return (day >= start || day <= end);
          return (day >= start && day <= end);
        }).reduce((acc, r) => acc + r.amount, 0);

        const generalTotal = baseFilteredRequests
          .filter(r => r.status === currentStatus)
          .reduce((acc, r) => acc + r.amount, 0);

        const generalTotalLabel = isPaidFilter
          ? 'Total Geral Pago'
          : withdrawalStatusFilter === 'REJECTED'
            ? 'Total Geral Rejeitado'
            : 'Total Geral Pendente';

        return (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Card Ciclo 30 */}
            {(withdrawalCycleFilter === 'ALL' || withdrawalCycleFilter === '30') && (
              <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4 group hover:border-[#002b5c]/20 transition-all">
                <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-[#002b5c] group-hover:scale-110 transition-transform">
                  <Calendar size={20} />
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Total Ciclo Dia 30 {isPaidFilter ? '(Pago)' : ''}
                  </p>
                  <p className="text-2xl font-black text-slate-900 italic">
                    R$ {formatCurrency(cycle1Total)}
                  </p>
                </div>
              </div>
            )}

            {/* Card Ciclo 15 */}
            {(withdrawalCycleFilter === 'ALL' || withdrawalCycleFilter === '15') && (
              <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4 group hover:border-[#002b5c]/20 transition-all">
                <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600 group-hover:scale-110 transition-transform">
                  <Calendar size={20} />
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Total Ciclo Dia 15 {isPaidFilter ? '(Pago)' : ''}
                  </p>
                  <p className="text-2xl font-black text-slate-900 italic">
                    R$ {formatCurrency(cycle2Total)}
                  </p>
                </div>
              </div>
            )}

            {/* Card Total Geral */}
            {withdrawalCycleFilter === 'ALL' && (
              <div className={`${isPaidFilter ? 'bg-emerald-700 shadow-emerald-900/10' : 'bg-[#002b5c] shadow-blue-900/10'} p-4 rounded-xl shadow-xl flex items-center gap-4 group transition-colors`}>
                <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center text-white shrink-0">
                  <DollarSign size={20} />
                </div>
                <div>
                  <p className={`text-[10px] font-black uppercase tracking-widest ${isPaidFilter ? 'text-emerald-200' : 'text-blue-200'}`}>
                    {generalTotalLabel}
                  </p>
                  <p className="text-2xl font-black text-white italic">
                    R$ {formatCurrency(generalTotal)}
                  </p>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
        <table className="w-full text-left">
          <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase font-black tracking-widest border-b border-slate-100">
            <tr>
              <th className="px-4 py-2.5"></th>
              <th className="px-4 py-2.5">Solicitante</th>
              <th className="px-4 py-2.5">Valor</th>
              <th className="px-4 py-2.5">Dados Bancários / PIX</th>
              <th className="px-4 py-2.5">Nota Fiscal</th>
              <th className="px-4 py-2.5">Data da Solicitação</th>
              <th className="px-4 py-2.5">Data do Pagamento</th>
              <th className="px-4 py-2.5">Motivo</th>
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
                    const start = rules?.CYCLE_1_START || 1;
                    const end = rules?.CYCLE_1_END || 15;
                    const inCycle = start > end ? (day >= start || day <= end) : (day >= start && day <= end);
                    if (!inCycle) return false;
                  }
                  if (withdrawalCycleFilter === '15') {
                    const start = rules?.CYCLE_2_START || 16;
                    const end = rules?.CYCLE_2_END || 31;
                    const inCycle = start > end ? (day >= start || day <= end) : (day >= start && day <= end);
                    if (!inCycle) return false;
                  }
                }

                // Requester filter
                if (withdrawalRequesterFilter) {
                  const user = users.find(u => u.id === req.userId);
                  const term = withdrawalRequesterFilter.toLowerCase();
                  const platLabel = req.isPlatformBilling
                    ? `cobrança plataforma ${req.billingBreakdown?.beneficiaryName || ''}`.toLowerCase()
                    : '';
                  const matches =
                    (user?.name || '').toLowerCase().includes(term) ||
                    (user?.email || '').toLowerCase().includes(term) ||
                    (platLabel && platLabel.includes(term));
                  if (!matches) return false;
                }

                // Status filter
                if (withdrawalStatusFilter !== 'ALL') {
                  if (req.status !== withdrawalStatusFilter) return false;
                }

                return true;
              });

              // Deduplica por pixKey para débitos de pedido e por id para saques
              const seenKeys = new Set<string>();
              const deduplicated = filtered.filter(req => {
                const key = (req.pixKey && req.pixKey.startsWith('PAGAMENTO_PEDIDO_')) ? req.pixKey : req.id;
                if (seenKeys.has(key)) return false;
                seenKeys.add(key);
                return true;
              });

              if (deduplicated.length === 0) {
                return (
                  <tr>
                    <td colSpan={9} className="px-8 py-10 text-center text-slate-400 italic">
                      Nenhuma solicitação de saque encontrada para os filtros aplicados.
                    </td>
                  </tr>
                );
              }

              return deduplicated.map(req => {
                const user = users.find(u => u.id === req.userId);
                const isPlat = Boolean(req.isPlatformBilling);
                const bd = req.billingBreakdown;
                const dueLabel = req.billingDueDate
                  ? new Date(req.billingDueDate + 'T12:00:00').toLocaleDateString('pt-BR')
                  : null;
                return (
                  <tr
                    key={req.id}
                    className={`hover:bg-slate-50 transition-colors ${isPlat ? 'bg-slate-50/70' : ''}`}
                  >
                    <td className="px-4 py-2.5"></td>
                    <td className="px-4 py-2.5">
                      {isPlat ? (
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-[#1d1d1f] text-emerald-400 rounded-xl flex items-center justify-center shrink-0">
                            <ShieldCheck size={18} />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                              <span className="px-2 py-0.5 rounded-md bg-[#1d1d1f] text-white text-[9px] font-black uppercase tracking-wider">
                                Cobrança Plataforma
                              </span>
                              {dueLabel && (
                                <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-black uppercase">
                                  Venc. {dueLabel}
                                </span>
                              )}
                            </div>
                            <p className="font-black text-slate-900 text-xs">
                              {bd?.beneficiaryName || 'Plataforma SB2B'}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center font-black text-slate-500 text-xs">
                            {user?.name.charAt(0) || '?'}
                          </div>
                          <div>
                            <p className="font-black text-slate-900 leading-none mb-1">{user?.name || '---'}</p>
                            <p className="text-[9px] font-bold text-slate-400 uppercase">{user?.email}</p>
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="font-black text-emerald-600 text-lg tabular-nums">R$ {formatCurrency(req.amount)}</p>
                      {isPlat && bd && (
                        <div className="text-[10px] font-semibold text-slate-600 space-y-0.5 mt-1">
                          {(bd.salesFeeAvailable || 0) > 0 && (
                            <p>• % Vendas (&gt;7d): <strong className="text-slate-900">R$ {formatCurrency(bd.salesFeeAvailable)}</strong></p>
                          )}
                          {(bd.retentionFeeAvailable || 0) > 0 && (
                            <p>• Custeio 1ªs Com.: <strong className="text-amber-800">R$ {formatCurrency(bd.retentionFeeAvailable)}</strong></p>
                          )}
                          {(bd.databaseCost || 0) > 0 && (
                            <p>• Banco de Dados: <strong className="text-slate-900">R$ {formatCurrency(bd.databaseCost)}</strong></p>
                          )}
                          {(bd.salesFeePendingSnapshot || 0) > 0 && (
                            <p className="text-[9px] text-amber-700">
                              (Pendente ≤7d: R$ {formatCurrency(bd.salesFeePendingSnapshot)} p/ próx. ciclo)
                            </p>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="text-xs text-slate-600 space-y-1">
                        <p className="font-bold flex items-center gap-1">
                          <Landmark size={12} className="text-slate-400" />
                          {req.bankName || user?.bankAccount?.bankName || '---'}
                        </p>
                        {((isPlat ? (bd?.agency || bd?.account) : (user?.bankAccount?.agency || user?.bankAccount?.account))) && (
                          <p className="text-[11px] font-semibold text-slate-600">
                            Ag: <span className="font-mono bg-slate-100 px-1 rounded">{(isPlat ? bd?.agency : user?.bankAccount?.agency) || '---'}</span>{' '}
                            | Conta: <span className="font-mono bg-slate-100 px-1 rounded">{(isPlat ? bd?.account : user?.bankAccount?.account) || '---'}</span>
                          </p>
                        )}
                        {(req.pixKey && !req.pixKey.startsWith('Ag: ')) || user?.bankAccount?.pixKey ? (
                          <p>
                            PIX: <span className="font-mono bg-slate-100 px-1 rounded">{(req.pixKey && !req.pixKey.startsWith('Ag: ')) ? req.pixKey : user?.bankAccount?.pixKey}</span>
                          </p>
                        ) : null}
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
                      <p className="text-[10px] font-bold text-slate-500 uppercase">
                        {new Date(req.createdAt).toLocaleDateString('pt-BR')}
                      </p>
                      <p className="text-[9px] text-slate-400 font-medium">
                        {new Date(req.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </td>
                    <td className="px-4 py-2.5">
                      {req.processedAt ? (
                        <div>
                          <p className="text-[10px] font-bold text-emerald-600 uppercase">
                            {new Date(req.processedAt).toLocaleDateString('pt-BR')}
                          </p>
                          <p className="text-[9px] text-slate-400 font-medium">
                            {new Date(req.processedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-300 font-bold uppercase">
                          {req.status === 'PENDING' ? 'Pendente' : '---'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      {req.status === 'REJECTED' && req.rejectReason ? (
                        <p className="text-[10px] text-slate-500 italic max-w-[150px] truncate" title={req.rejectReason}>
                          {req.rejectReason}
                        </p>
                      ) : (
                        <span className="text-[10px] text-slate-300 font-bold uppercase">---</span>
                      )}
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
                          {(!isPlat || isSuperAdmin) && (
                            <button
                              onClick={() => {
                                const reason = window.prompt(isPlat ? 'Motivo do cancelamento desta cobrança da plataforma?' : 'Qual o motivo da rejeição?');
                                if (reason !== null) {
                                  onRejectWithdrawal(req.id, reason);
                                }
                              }}
                              className="p-2 bg-red-50 text-red-500 rounded-lg hover:bg-red-100 hover:scale-105 transition-all"
                              title={isPlat ? 'Cancelar Cobrança (Super Admin)' : 'Rejeitar Saque'}
                            >
                              <XCircle size={18} />
                            </button>
                          )}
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
  );
};

export default AdminWithdrawals;
