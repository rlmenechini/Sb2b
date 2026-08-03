import React, { useState, useEffect, useMemo } from 'react';
import {
  Target, AlertTriangle, CheckCircle, Clock, RefreshCw,
  ChevronDown, ChevronUp, UserCheck, UserX, Users, PlayCircle,
  Save, ArrowRight, Loader
} from 'lucide-react';
import { supabase } from '../src/lib/supabase';
import { User, UserRole, Commission } from '../types';

import { Calendar } from 'lucide-react';

const MONITORED_ROLES: UserRole[] = [
  UserRole.AFFILIATE,
  UserRole.MANAGER,
  UserRole.SUPERVISORA,
  UserRole.EMBAIXADORA,
  UserRole.DIRETORA_EXECUTIVA,
];

const ROLE_LABELS: Record<string, string> = {
  CUSTOMER: 'Cliente (sem acesso de afiliado)',
  AFFILIATE: 'Afiliado',
  MANAGER: 'Gestor',
  SUPERVISORA: 'Supervisor(a)',
  EMBAIXADORA: 'Embaixador(a)',
  DIRETORA_EXECUTIVA: 'Diretora Executiva',
  ADMIN: 'Administrador',
};

// Cargos disponíveis para reatribuição (inclui CUSTOMER para downgrade)
const TRANSFER_ROLES: { value: UserRole | 'DEACTIVATED'; label: string; description?: string }[] = [
  { value: 'DEACTIVATED', label: 'Desativado', description: 'Conta restrita a saques e comissões bloqueadas' },
  { value: UserRole.CUSTOMER, label: 'Cliente', description: 'Perde acesso de afiliado à plataforma' },
  { value: UserRole.AFFILIATE, label: 'Afiliado' },
  { value: UserRole.MANAGER, label: 'Gestor' },
  { value: UserRole.SUPERVISORA, label: 'Supervisor(a)' },
  { value: UserRole.EMBAIXADORA, label: 'Embaixador(a)' },
  { value: UserRole.DIRETORA_EXECUTIVA, label: 'Diretora Executiva' },
];

const THRESHOLD_KEYS: { key: string; role: string; label: string }[] = [
  { key: 'PERFORMANCE_THRESHOLD_AFFILIATE', role: 'AFFILIATE', label: 'Afiliados' },
  { key: 'PERFORMANCE_THRESHOLD_MANAGER', role: 'MANAGER', label: 'Gestores' },
  { key: 'PERFORMANCE_THRESHOLD_SUPERVISORA', role: 'SUPERVISORA', label: 'Supervisoras' },
  { key: 'PERFORMANCE_THRESHOLD_EMBAIXADORA', role: 'EMBAIXADORA', label: 'Embaixadoras' },
  { key: 'PERFORMANCE_THRESHOLD_DIRETORA_EXECUTIVA', role: 'DIRETORA_EXECUTIVA', label: 'Diretoras Executivas' },
];

interface PerformanceRecord {
  id: string;
  user_id: string;
  year: number;
  month: number;
  personal_sales: number;
  personal_goal: number;
  team_sales: number;
  team_goal: number;
  missed_personal: boolean;
  missed_team: boolean;
  consecutive_misses: number;
  flagged_at: string | null;
  resolved_at: string | null;
  resolved_by: string | null;
}

interface PerformanceTabProps {
  users: User[];
  rules: any;
  onUpdateRules: (rules: any) => void;
  onUpdateUser: (id: string, updates: Partial<User>) => void;
  commissions: Commission[];
  onUpdateCommission: (id: string, updates: Partial<Commission>) => void;
}

export const PerformanceTab: React.FC<PerformanceTabProps> = ({
  users, rules, onUpdateRules, onUpdateUser, commissions, onUpdateCommission
}) => {
  // Accordion sections
  const [openSections, setOpenSections] = useState<Set<string>>(new Set(['flagged']));
  const toggleSection = (key: string) => {
    setOpenSections(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  // Performance data
  const [perfRecords, setPerfRecords] = useState<PerformanceRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [runResult, setRunResult] = useState<any>(null);

  // Thresholds (editable)
  const [thresholds, setThresholds] = useState<Record<string, number>>({});


  // Filters for history
  const [histYear, setHistYear] = useState(new Date().getFullYear());
  const [histMonth, setHistMonth] = useState(new Date().getMonth() || 12);
  const [histRole, setHistRole] = useState('ALL');

  // Breakdown records preloaded
  const [flaggedBreakdowns, setFlaggedBreakdowns] = useState<Record<string, Record<string, number>>>({});

  // Filter for flagged section
  const [flaggedRoleFilter, setFlaggedRoleFilter] = useState('ALL');

  // Multi-select for bulk actions
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Transfer modal
  const [transferModalUser, setTransferModalUser] = useState<{ userId: string; userName: string } | null>(null);
  const [transferManagerId, setTransferManagerId] = useState('');
  const [transferRole, setTransferRole] = useState<UserRole | 'DEACTIVATED'>(UserRole.AFFILIATE);
  const [teamTransferManagerId, setTeamTransferManagerId] = useState('');
  const [isTransferring, setIsTransferring] = useState(false);

  // Derivados para modal
  const transferModalTeam = useMemo(() => {
    if (!transferModalUser) return [];
    return users.filter(u => u.managerId === transferModalUser.userId && !u.deletedAt);
  }, [transferModalUser, users]);

  const hasTeam = transferModalTeam.length > 0;

  // Load thresholds from rules
  useEffect(() => {
    const t: Record<string, number> = {};
    THRESHOLD_KEYS.forEach(({ key }) => {
      t[key] = Number(rules?.[key] ?? 3);
    });
    setThresholds(t);
  }, [rules]);

  const loadPerfRecords = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('performance_tracking')
        .select('*')
        .order('year', { ascending: false })
        .order('month', { ascending: false });
      if (error) throw error;
      setPerfRecords(data || []);
    } catch (err: any) {
      alert('Erro ao carregar registros: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { loadPerfRecords(); }, []);

  // Flagged users (most recent record per user with flagged_at set)
  const flaggedRecords = useMemo(() => {
    const seen = new Map<string, PerformanceRecord>();
    perfRecords
      .filter(r => r.flagged_at && !r.resolved_at)
      .forEach(r => {
        const existing = seen.get(r.user_id);
        if (!existing || r.year > existing.year || (r.year === existing.year && r.month > existing.month)) {
          seen.set(r.user_id, r);
        }
      });
    return Array.from(seen.values());
  }, [perfRecords]);

  // Filtered flagged records by role
  const filteredFlaggedRecords = useMemo(() => {
    if (flaggedRoleFilter === 'ALL') return flaggedRecords;
    return flaggedRecords.filter(r => {
      const user = users.find(u => u.id === r.user_id);
      return user?.role === flaggedRoleFilter;
    });
  }, [flaggedRecords, flaggedRoleFilter, users]);

  // Pre-load breakdowns for flagged users
  useEffect(() => {
    if (flaggedRecords.length === 0) {
      setFlaggedBreakdowns({});
      return;
    }
    const loadBreakdowns = async () => {
      try {
        const userIds = flaggedRecords.map(r => r.user_id);
        const maxMonths = 12;
        const now = new Date();
        const startDate = new Date(now);
        startDate.setMonth(startDate.getMonth() - maxMonths);

        const { data: orders } = await supabase
          .from('orders')
          .select('affiliate_id, total, shipping_cost, created_at')
          .in('affiliate_id', userIds)
          .in('status', ['DELIVERED', 'SHIPPED', 'APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL'])
          .gte('created_at', startDate.toISOString())
          .lte('created_at', now.toISOString());
        
        if (!orders) return;
        
        const breakdowns: Record<string, Record<string, number>> = {};
        userIds.forEach(uid => { breakdowns[uid] = {}; });
        
        orders.forEach(o => {
          if (!o.affiliate_id) return;
          const orderDate = new Date(o.created_at);
          const monthKey = orderDate.toLocaleString('pt-BR', { month: 'short', year: '2-digit' }).toUpperCase();
          if (!breakdowns[o.affiliate_id][monthKey]) breakdowns[o.affiliate_id][monthKey] = 0;
          breakdowns[o.affiliate_id][monthKey] += (Number(o.total) || 0) - (Number(o.shipping_cost) || 0);
        });
        
        setFlaggedBreakdowns(breakdowns);
      } catch (err) {
        console.error(err);
      }
    };
    loadBreakdowns();
  }, [flaggedRecords]);

  // History records with filters
  const historyRecords = useMemo(() => {
    return perfRecords.filter(r => {
      const user = users.find(u => u.id === r.user_id);
      const matchYear = r.year === histYear;
      const matchMonth = r.month === histMonth;
      const matchRole = histRole === 'ALL' || user?.role === histRole;
      return matchYear && matchMonth && matchRole;
    });
  }, [perfRecords, histYear, histMonth, histRole, users]);

  // Available managers/supervisors for transfer
  const eligibleManagers = useMemo(() =>
    users.filter(u =>
      [UserRole.MANAGER, UserRole.SUPERVISORA, UserRole.EMBAIXADORA, UserRole.DIRETORA_EXECUTIVA].includes(u.role as UserRole)
      && !u.deletedAt
    ),
    [users]
  );

  // Save thresholds to app_settings
  const handleSaveThresholds = async () => {
    try {
      const updates = { ...rules, ...thresholds };
      const { error } = await supabase
        .from('app_settings')
        .update({ rules: updates })
        .eq('id', 'default');
      if (error) throw error;
      onUpdateRules(updates);
      alert('Limiares salvos com sucesso!');
    } catch (err: any) {
      alert('Erro ao salvar: ' + err.message);
    }
  };

  // Run evaluate-performance
  const handleRunEvaluation = async () => {
    if (!window.confirm('Executar avaliação de performance para o mês anterior?')) return;
    setIsRunning(true);
    setRunResult(null);
    try {
      const { data, error } = await supabase.functions.invoke('evaluate-performance', {
        body: {},
      });
      if (error) throw error;
      setRunResult(data);
      await loadPerfRecords();
    } catch (err: any) {
      alert('Erro: ' + err.message);
    } finally {
      setIsRunning(false);
    }
  };

  // Open transfer modal
  const openTransfer = async (userId: string) => {
    const user = users.find(u => u.id === userId);
    if (!user) return;

    if (user.role === UserRole.AFFILIATE) {
      if (window.confirm(`Deseja realmente desativar o afiliado ${user.name}?`)) {
        setIsTransferring(true);
        try {
          await onUpdateUser(userId, { deletedAt: new Date().toISOString() });
          await supabase
            .from('performance_tracking')
            .update({ flagged_at: null, resolved_at: new Date().toISOString(), consecutive_misses: 0 })
            .eq('user_id', userId)
            .is('resolved_at', null);
          await loadPerfRecords();
          alert('Afiliado desativado com sucesso!');
        } catch (err: any) {
          alert('Erro: ' + err.message);
        } finally {
          setIsTransferring(false);
        }
      }
      return;
    }

    setTransferModalUser({ userId, userName: user.name });
    setTransferManagerId('');
    setTeamTransferManagerId('');
    setTransferRole('DEACTIVATED');
  };

  // Confirm transfer
  const handleConfirmTransfer = async () => {
    if (!transferModalUser) return;
    
    const isLosingTeamCapability = transferRole === UserRole.CUSTOMER || transferRole === UserRole.AFFILIATE || transferRole === 'DEACTIVATED';

    // Gestor obrigatório apenas quando o novo cargo NÃO é CUSTOMER e NÃO é DEACTIVATED
    const needsManager = transferRole !== UserRole.CUSTOMER && transferRole !== 'DEACTIVATED';
    if (needsManager && !transferManagerId) { alert('Selecione o novo gestor/supervisor.'); return; }

    if (hasTeam && isLosingTeamCapability && !teamTransferManagerId) {
      alert('Selecione quem assumirá a equipe deste usuário.');
      return;
    }

    setIsTransferring(true);
    try {
      if (transferRole === 'DEACTIVATED') {
        await onUpdateUser(transferModalUser.userId, {
          deletedAt: new Date().toISOString()
        });
      } else {
        await onUpdateUser(transferModalUser.userId, {
          managerId: transferRole === UserRole.CUSTOMER ? '' : transferManagerId,
          role: transferRole as UserRole,
        });
      }

      // Transfer team if needed
      if (hasTeam && isLosingTeamCapability && teamTransferManagerId) {
        for (const member of transferModalTeam) {
          await onUpdateUser(member.id, { managerId: teamTransferManagerId });
        }
      }

      // Zera contagem após reatribuição
      await supabase
        .from('performance_tracking')
        .update({ flagged_at: null, resolved_at: new Date().toISOString(), consecutive_misses: 0 })
        .eq('user_id', transferModalUser.userId)
        .is('resolved_at', null);

      await loadPerfRecords();
      setTransferModalUser(null);
      alert('Reatribuição realizada e contagem zerada!');
    } catch (err: any) {
      alert('Erro: ' + err.message);
    } finally {
      setIsTransferring(false);
    }
  };

  // Bulk transfer (opens single modal for first selected, iterates)
  const handleBulkTransfer = async () => {
    if (selectedIds.size === 0) return;
    
    const allAffiliates = Array.from(selectedIds).every(id => {
      const u = users.find(user => user.id === id);
      return u?.role === UserRole.AFFILIATE;
    });

    if (allAffiliates) {
      if (window.confirm(`Deseja realmente desativar os ${selectedIds.size} afiliados selecionados?`)) {
        setIsTransferring(true);
        try {
          for (const id of selectedIds) {
            await onUpdateUser(id, { deletedAt: new Date().toISOString() });
            await supabase
              .from('performance_tracking')
              .update({ flagged_at: null, resolved_at: new Date().toISOString(), consecutive_misses: 0 })
              .eq('user_id', id)
              .is('resolved_at', null);
          }
          await loadPerfRecords();
          setSelectedIds(new Set());
          alert('Afiliados desativados com sucesso!');
        } catch (err: any) {
          alert('Erro: ' + err.message);
        } finally {
          setIsTransferring(false);
        }
      }
      return;
    }

    const firstId = Array.from(selectedIds)[0] as string;
    openTransfer(firstId);
  };

  const formatCurrency = (v: number) =>
    'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const MONTH_NAMES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

  const SectionHeader = ({ id, icon, title, badge }: { id: string; icon: React.ReactNode; title: string; badge?: number }) => (
    <button
      onClick={() => toggleSection(id)}
      className="w-full flex items-center justify-between p-4 hover:bg-slate-50 transition-colors"
    >
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">{icon}</div>
        <span className="font-black text-slate-800 text-sm">{title}</span>
        {badge !== undefined && badge > 0 && (
          <span className="bg-red-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full animate-pulse">{badge}</span>
        )}
      </div>
      {openSections.has(id) ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
    </button>
  );

  return (
    <div className="space-y-4 animate-in fade-in duration-300">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-black text-[#002b5c] italic tracking-tight">⚠️ Gestão de Performance</h2>
            <p className="text-xs text-slate-500 font-bold uppercase tracking-widest mt-0.5">
              Monitoramento de metas consecutivas por cargo
            </p>
          </div>
          <button
            onClick={handleRunEvaluation}
            disabled={isRunning}
            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow disabled:opacity-60"
          >
            {isRunning ? <Loader size={16} className="animate-spin" /> : <PlayCircle size={16} />}
            {isRunning ? 'Avaliando...' : 'Avaliar Agora'}
          </button>
        </div>

        {runResult && (
          <div className={`mt-4 p-4 rounded-xl text-sm font-bold ${runResult.success ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-red-50 border border-red-200 text-red-800'}`}>
            {runResult.success ? (
              <div className="space-y-1">
                <p>✅ Avaliação concluída — Período: <strong>{runResult.period}</strong></p>
                <p>👥 Avaliados: <strong>{runResult.totalEvaluated}</strong> | 🚨 Flagados: <strong>{runResult.totalFlagged}</strong> | ✅ Zerados: <strong>{runResult.totalCleared}</strong></p>
                {runResult.errors?.length > 0 && (
                  <p className="text-red-600">⚠️ Erros: {runResult.errors.join(', ')}</p>
                )}
              </div>
            ) : (
              <p>❌ Erro: {runResult.error}</p>
            )}
          </div>
        )}
      </div>

      {/* Section 1 — Flagged users */}
      <div className="bg-white rounded-2xl border border-red-100 shadow-sm overflow-hidden">
        <SectionHeader id="flagged" icon={<AlertTriangle size={18} />} title="🚨 Usuários Flagados" badge={flaggedRecords.length} />
        {openSections.has('flagged') && (
          <div className="px-4 pb-4 space-y-3">
            {/* Filter + select-all bar */}
            <div className="flex flex-wrap items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="select-all-flagged"
                  className="accent-indigo-600 w-4 h-4"
                  checked={filteredFlaggedRecords.length > 0 && filteredFlaggedRecords.every(r => selectedIds.has(r.user_id))}
                  onChange={e => {
                    if (e.target.checked) {
                      setSelectedIds(new Set(filteredFlaggedRecords.map(r => r.user_id)));
                    } else {
                      setSelectedIds(new Set());
                    }
                  }}
                />
                <label htmlFor="select-all-flagged" className="text-[9px] font-black uppercase text-slate-500 cursor-pointer">Selecionar Todos</label>
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <label className="text-[9px] font-black uppercase text-slate-400">Cargo</label>
                <select
                  value={flaggedRoleFilter}
                  onChange={e => { setFlaggedRoleFilter(e.target.value); setSelectedIds(new Set()); }}
                  className="bg-white border border-slate-200 px-2 py-1 rounded-lg text-xs font-bold text-slate-700 outline-none"
                >
                  <option value="ALL">Todos ({flaggedRecords.length})</option>
                  {MONITORED_ROLES.map(r => {
                    const count = flaggedRecords.filter(rec => users.find(u => u.id === rec.user_id)?.role === r).length;
                    return count > 0 ? <option key={r} value={r}>{ROLE_LABELS[r]} ({count})</option> : null;
                  })}
                </select>
              </div>
            </div>

            {/* Bulk actions */}
            {selectedIds.size > 0 && (
              <div className="flex flex-wrap items-center gap-3 p-3 bg-indigo-50 rounded-xl border border-indigo-200">
                <span className="text-xs font-black text-indigo-700">{selectedIds.size} selecionados</span>
                <button onClick={handleBulkTransfer} className="px-3 py-1.5 bg-indigo-600 text-white text-[10px] font-black uppercase rounded-lg hover:bg-indigo-700 transition">
                  Desativar Selecionados
                </button>

                <button onClick={() => setSelectedIds(new Set())} className="px-3 py-1.5 bg-slate-200 text-slate-700 text-[10px] font-black uppercase rounded-lg hover:bg-slate-300 transition">
                  Limpar
                </button>
              </div>
            )}

            {isLoading ? (
              <div className="py-12 text-center">
                <Loader size={32} className="animate-spin text-indigo-400 mx-auto mb-2" />
                <p className="text-sm text-slate-400 font-bold">Carregando...</p>
              </div>
            ) : filteredFlaggedRecords.length === 0 ? (
              <div className="py-12 text-center">
                <CheckCircle className="mx-auto text-emerald-200 mb-3" size={40} />
                <p className="text-sm font-black text-slate-400 uppercase tracking-widest">
                  {flaggedRecords.length === 0 ? 'Nenhum usuário flagado no momento' : 'Nenhum usuário flagado neste cargo'}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredFlaggedRecords.map(rec => {
                  const user = users.find(u => u.id === rec.user_id);
                  const manager = users.find(u => u.id === user?.managerId);
                  const isSelected = selectedIds.has(rec.user_id);
                  return (
                    <div
                      key={rec.id}
                      className={`p-4 rounded-xl border-2 transition-all ${isSelected ? 'border-indigo-300 bg-indigo-50/40' : 'border-red-100 bg-red-50/20 hover:border-red-200'}`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => setSelectedIds(prev => {
                              const next = new Set(prev);
                              if (next.has(rec.user_id)) next.delete(rec.user_id); else next.add(rec.user_id);
                              return next;
                            })}
                            className="mt-1 accent-indigo-600"
                          />
                          <div>
                            <p className="font-black text-slate-800 text-sm">{user?.name ?? rec.user_id}</p>
                            <div className="flex flex-wrap gap-2 mt-1">
                              <span className="text-[9px] font-black uppercase tracking-wider bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
                                {ROLE_LABELS[user?.role ?? ''] ?? user?.role}
                              </span>
                              <span className="text-[9px] font-black uppercase tracking-wider bg-red-100 text-red-700 px-2 py-0.5 rounded-md animate-pulse">
                                Não atingiu a meta (período de {rec.consecutive_misses} meses)
                              </span>
                              {manager && (
                                <span className="text-[9px] font-black uppercase tracking-wider bg-blue-50 text-blue-600 px-2 py-0.5 rounded-md">
                                  Gestor: {manager.name}
                                </span>
                              )}
                            </div>
                            <div className="flex gap-4 mt-1.5 text-[10px] text-slate-500 font-bold">
                              <span>Pessoal: {formatCurrency(rec.personal_sales)} / {formatCurrency(rec.personal_goal)}</span>
                              {rec.team_goal > 0 && <span>Equipe: {formatCurrency(rec.team_sales)} / {formatCurrency(rec.team_goal)}</span>}
                            </div>
                            <div className="mt-2 bg-slate-50 p-2 rounded-lg border border-slate-100 w-fit">
                              <p className="text-[9px] font-black uppercase text-slate-400 mb-1 flex items-center gap-1">
                                <Calendar size={10} /> Mês a Mês (Vendido)
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {(() => {
                                    const tKey = THRESHOLD_KEYS.find(k => k.role === user?.role)?.key;
                                    const monthsNum = tKey ? (thresholds[tKey] ?? 3) : 3;
                                    const blocks = [];
                                    for (let i = 0; i < monthsNum; i++) {
                                      const d = new Date();
                                      d.setMonth(d.getMonth() - i);
                                      const mKey = d.toLocaleString('pt-BR', { month: 'short', year: '2-digit' }).toUpperCase();
                                      const val = flaggedBreakdowns[rec.user_id]?.[mKey] || 0;
                                      blocks.push(
                                        <div key={mKey} className="bg-white px-2 py-1 rounded border border-slate-200">
                                          <span className="text-[9px] font-bold text-slate-400 block">{mKey}</span>
                                          <span className="text-[10px] font-black text-slate-700">{formatCurrency(val)}</span>
                                        </div>
                                      );
                                    }
                                    return blocks;
                                })()}
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-2 shrink-0">
                          <button
                            onClick={() => openTransfer(rec.user_id)}
                            className="px-3 py-1.5 bg-indigo-100 text-indigo-700 hover:bg-indigo-200 text-[10px] font-black uppercase rounded-lg transition flex items-center gap-1"
                          >
                            <UserX size={12} /> Desativar
                          </button>

                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>




      {/* Section 3 — Thresholds config */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <SectionHeader id="thresholds" icon={<Target size={18} />} title="⚙️ Limiares de Performance por Cargo" />
        {openSections.has('thresholds') && (
          <div className="px-4 pb-4 space-y-3">
            <p className="text-xs text-slate-500 font-bold">
              Define a janela de meses (contando a partir de hoje para trás) avaliada para validar o atingimento da meta de cada cargo.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {THRESHOLD_KEYS.map(({ key, label }) => (
                <div key={key} className="space-y-1">
                  <label className="text-[9px] font-black uppercase text-slate-400 block">{label}</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={thresholds[key] ?? 3}
                      onChange={e => setThresholds(prev => ({ ...prev, [key]: Number(e.target.value) }))}
                      className="w-full bg-slate-50 px-3 py-2 rounded-lg font-black text-slate-700 border border-slate-200 outline-none focus:border-indigo-400 text-sm"
                    />
                    <span className="text-xs text-slate-400 font-bold whitespace-nowrap">meses</span>
                  </div>
                </div>
              ))}
            </div>
            <button
              onClick={handleSaveThresholds}
              className="flex items-center gap-2 px-4 py-2.5 bg-[#002b5c] hover:bg-[#003d7a] text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow"
            >
              <Save size={14} /> Salvar Limiares
            </button>
          </div>
        )}
      </div>

      {/* Transfer Modal */}
      {transferModalUser && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[500] flex items-center justify-center p-4" onClick={() => setTransferModalUser(null)}>
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6 space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="font-black text-slate-800 text-lg">⛔ Desativar Usuário</h3>
            <p className="text-sm font-bold text-slate-600">Usuário: <span className="text-indigo-700">{transferModalUser.userName}</span></p>

            <div className="space-y-1">
              <p className="text-[10px] text-red-700 font-bold bg-red-50 border border-red-200 px-3 py-2 rounded-lg mt-1">
                ⛔ O usuário será completamente desativado. Ele poderá acessar apenas a tela restrita de saques.
              </p>
            </div>

            {transferRole !== UserRole.CUSTOMER && transferRole !== 'DEACTIVATED' && (
              <div className="space-y-1">
                <label className="text-[9px] font-black uppercase text-slate-400 block">Novo Gestor/Supervisor (Para o Usuário) *</label>
                <select
                  value={transferManagerId}
                  onChange={e => setTransferManagerId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 px-3 py-2.5 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-indigo-400"
                >
                  <option value="">Selecione o novo gestor...</option>
                  {eligibleManagers.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({ROLE_LABELS[m.role] ?? m.role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {hasTeam && (transferRole === UserRole.CUSTOMER || transferRole === UserRole.AFFILIATE || transferRole === 'DEACTIVATED') && (
              <div className="space-y-1 bg-amber-50 p-3 rounded-xl border border-amber-200">
                <label className="text-[9px] font-black uppercase text-amber-700 block">Transferir Equipe ({transferModalTeam.length} membros) *</label>
                <p className="text-[10px] text-amber-600 font-bold mb-2">Este usuário perderá o cargo de gestão. Selecione quem assumirá sua equipe:</p>
                <select
                  value={teamTransferManagerId}
                  onChange={e => setTeamTransferManagerId(e.target.value)}
                  className="w-full bg-white border border-amber-200 px-3 py-2.5 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-amber-400"
                >
                  <option value="">Selecione o novo gestor da equipe...</option>
                  {eligibleManagers.filter(m => m.id !== transferModalUser?.userId).map(m => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({ROLE_LABELS[m.role] ?? m.role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button onClick={() => setTransferModalUser(null)} className="flex-1 px-4 py-2.5 bg-slate-100 text-slate-600 text-sm font-black uppercase rounded-xl hover:bg-slate-200 transition">
                Cancelar
              </button>
              <button
                onClick={handleConfirmTransfer}
                disabled={
                  isTransferring || 
                  (transferRole !== UserRole.CUSTOMER && transferRole !== 'DEACTIVATED' && !transferManagerId) ||
                  (hasTeam && (transferRole === UserRole.CUSTOMER || transferRole === UserRole.AFFILIATE || transferRole === 'DEACTIVATED') && !teamTransferManagerId)
                }
                className="flex-1 px-4 py-2.5 bg-indigo-600 text-white text-sm font-black uppercase rounded-xl hover:bg-indigo-700 transition flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isTransferring ? <Loader size={16} className="animate-spin" /> : <ArrowRight size={16} />}
                {isTransferring ? 'Salvando...' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PerformanceTab;
