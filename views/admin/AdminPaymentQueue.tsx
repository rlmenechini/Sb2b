import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { supabase } from '../../src/lib/supabase';
import { triggerPaymentReconciler, triggerPaymentWorker } from '../../src/services/mercadopago';
import {
  Activity, RefreshCw, Play, ShieldCheck, AlertCircle, CheckCircle,
  Clock, Loader2, RotateCcw, Search
} from 'lucide-react';

interface PaymentQueueJob {
  id: string;
  order_id: string;
  job_type: string;
  payment_method: string | null;
  amount: number | null;
  priority: number;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  retry_count: number;
  max_retries: number;
  next_retry_at: string | null;
  locked_at: string | null;
  error_log: string | null;
  result: any;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

interface AdminPaymentQueueProps {
  onShowAlert?: (type: 'success' | 'error', msg: string) => void;
  onRefreshOrders?: () => void;
}

const AdminPaymentQueue: React.FC<AdminPaymentQueueProps> = ({ onShowAlert, onRefreshOrders }) => {
  const [jobs, setJobs] = useState<PaymentQueueJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [isDraining, setIsDraining] = useState(false);
  const [isReconciling, setIsReconciling] = useState(false);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const notify = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    onShowAlert?.(type, text);
    setTimeout(() => setFeedback(null), 6000);
  };

  const fetchJobs = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const { data, error } = await supabase
        .from('payment_queue')
        .select('id, order_id, job_type, payment_method, amount, priority, status, retry_count, max_retries, next_retry_at, locked_at, error_log, result, created_at, updated_at, completed_at')
        .order('created_at', { ascending: false })
        .limit(150);

      if (error) throw error;
      setJobs((data || []) as PaymentQueueJob[]);
    } catch (err: any) {
      if (!silent) notify('error', `Erro ao carregar fila de pagamentos: ${err?.message || 'desconhecido'}`);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => fetchJobs(true), 10000);
    return () => clearInterval(id);
  }, [autoRefresh, fetchJobs]);

  const counts = useMemo(() => ({
    pending: jobs.filter(j => j.status === 'PENDING').length,
    processing: jobs.filter(j => j.status === 'PROCESSING').length,
    completed: jobs.filter(j => j.status === 'COMPLETED').length,
    failed: jobs.filter(j => j.status === 'FAILED').length,
  }), [jobs]);

  const filteredJobs = useMemo(() => {
    return jobs.filter(j => {
      if (statusFilter !== 'ALL' && j.status !== statusFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchOrder = j.order_id.toLowerCase().includes(q);
        const matchMethod = (j.payment_method || '').toLowerCase().includes(q);
        const matchErr = (j.error_log || '').toLowerCase().includes(q);
        if (!matchOrder && !matchMethod && !matchErr) return false;
      }
      return true;
    });
  }, [jobs, statusFilter, searchTerm]);

  const handleDrainQueue = async () => {
    setIsDraining(true);
    try {
      const res = await triggerPaymentWorker(15);
      notify('success', `Worker executado: ${res?.claimed ?? 0} reservados, ${res?.completed ?? 0} concluídos, ${res?.retried ?? 0} reagendados, ${res?.failed ?? 0} com falha.`);
      await fetchJobs(true);
      onRefreshOrders?.();
    } catch (err: any) {
      notify('error', `Falha ao acionar worker: ${err?.message || 'verifique se payment-worker está publicado'}`);
    } finally {
      setIsDraining(false);
    }
  };

  const handleReconcile = async (orderId?: string) => {
    if (orderId) setBusyJobId(orderId);
    else setIsReconciling(true);
    try {
      const res = await triggerPaymentReconciler(orderId);
      notify(
        'success',
        `Reconciliação concluída: ${res?.checked ?? 0} verificados, ${res?.approved ?? 0} aprovados, ${res?.cancelled ?? 0} cancelados${res?.refunded ? `, ${res.refunded} estornados` : ''}.`
      );
      await fetchJobs(true);
      onRefreshOrders?.();
    } catch (err: any) {
      notify('error', `Falha ao reconciliar com Mercado Pago: ${err?.message || 'verifique se reconcile-payments está publicado'}`);
    } finally {
      setIsReconciling(false);
      setBusyJobId(null);
    }
  };

  const handleRequeueJob = async (job: PaymentQueueJob) => {
    setBusyJobId(job.id);
    try {
      const { error } = await supabase.rpc('requeue_payment_job', { p_job_id: job.id });
      if (error) throw error;
      try {
        await triggerPaymentWorker(1, job.id);
      } catch (_workerErr) {
        // Cron will pick it up even if manual nudge fails
      }
      notify('success', `Job do pedido #${job.order_id} reenviado para a fila.`);
      await fetchJobs(true);
      onRefreshOrders?.();
    } catch (err: any) {
      notify('error', `Erro ao reprocessar job: ${err?.message || 'desconhecido'}`);
    } finally {
      setBusyJobId(null);
    }
  };

  const formatCurrency = (val: number | null) =>
    val === null || val === undefined
      ? '—'
      : `R$ ${Number(val).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const formatDateTime = (iso: string | null) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const formatMethod = (m: string | null) => {
    if (!m) return '—';
    const up = m.toUpperCase();
    if (up === 'CARD_PIX') return 'Cartão + Pix';
    if (up === 'CARD_CARD') return '2 Cartões';
    if (up === 'PIX') return 'PIX';
    if (up === 'CARD' || up === 'MERCADO_PAGO') return 'Cartão';
    return m;
  };

  const renderStatusBadge = (status: PaymentQueueJob['status']) => {
    if (status === 'COMPLETED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle size={11} /> Concluído
        </span>
      );
    }
    if (status === 'PROCESSING') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-sky-50 text-sky-700 border border-sky-200">
          <Loader2 size={11} className="animate-spin" /> Processando
        </span>
      );
    }
    if (status === 'FAILED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-rose-50 text-rose-700 border border-rose-200">
          <AlertCircle size={11} /> Falhou
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-50 text-amber-700 border border-amber-200">
        <Clock size={11} /> Na Fila
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-black text-[#002b5c] tracking-tight flex items-center gap-2">
            <Activity size={20} /> Monitor da Fila Assíncrona & Reconciliador MP
          </h3>
          <p className="text-xs font-medium text-slate-500 mt-0.5">
            Processamento controlado por lotes (FOR UPDATE SKIP LOCKED), retries rápidos e reconciliação automática a cada 2 minutos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh(prev => !prev)}
            className={`px-3 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider border transition-all flex items-center gap-1.5 ${
              autoRefresh ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-500 border-slate-200'
            }`}
          >
            <RefreshCw size={13} className={autoRefresh ? 'animate-spin' : ''} />
            Auto 10s: {autoRefresh ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            disabled={isDraining}
            onClick={handleDrainQueue}
            className="px-3.5 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider bg-[#002b5c] hover:bg-slate-800 text-white transition-all flex items-center gap-1.5 disabled:opacity-50"
          >
            {isDraining ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
            Processar Fila Agora
          </button>

          <button
            type="button"
            disabled={isReconciling}
            onClick={() => handleReconcile()}
            className="px-3.5 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white transition-all flex items-center gap-1.5 disabled:opacity-50"
          >
            {isReconciling ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
            Reconciliar com MP
          </button>
        </div>
      </div>

      {feedback && (
        <div className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
          feedback.type === 'success'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          {feedback.type === 'success' ? <CheckCircle size={15} /> : <AlertCircle size={15} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter('PENDING')}
          className={`text-left p-4 rounded-2xl border bg-white transition-all ${statusFilter === 'PENDING' ? 'border-amber-400 ring-2 ring-amber-100' : 'border-slate-200 hover:border-slate-300'}`}
        >
          <p className="text-[10px] font-black uppercase tracking-widest text-amber-600">Na Fila (Aguardando)</p>
          <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">{counts.pending}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('PROCESSING')}
          className={`text-left p-4 rounded-2xl border bg-white transition-all ${statusFilter === 'PROCESSING' ? 'border-sky-400 ring-2 ring-sky-100' : 'border-slate-200 hover:border-slate-300'}`}
        >
          <p className="text-[10px] font-black uppercase tracking-widest text-sky-600">Processando Agora</p>
          <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">{counts.processing}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('COMPLETED')}
          className={`text-left p-4 rounded-2xl border bg-white transition-all ${statusFilter === 'COMPLETED' ? 'border-emerald-400 ring-2 ring-emerald-100' : 'border-slate-200 hover:border-slate-300'}`}
        >
          <p className="text-[10px] font-black uppercase tracking-widest text-emerald-600">Concluídos</p>
          <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">{counts.completed}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('FAILED')}
          className={`text-left p-4 rounded-2xl border bg-white transition-all ${statusFilter === 'FAILED' ? 'border-rose-400 ring-2 ring-rose-100' : 'border-slate-200 hover:border-slate-300'}`}
        >
          <p className="text-[10px] font-black uppercase tracking-widest text-rose-600">Com Falha</p>
          <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">{counts.failed}</p>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {([
            { id: 'ALL', label: `Todos (${jobs.length})` },
            { id: 'PENDING', label: `Na Fila (${counts.pending})` },
            { id: 'PROCESSING', label: `Processando (${counts.processing})` },
            { id: 'COMPLETED', label: `Concluídos (${counts.completed})` },
            { id: 'FAILED', label: `Falhas (${counts.failed})` },
          ] as const).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all ${
                statusFilter === tab.id ? 'bg-[#002b5c] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar pedido, meio ou erro..."
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium outline-none focus:border-[#002b5c]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-widest text-slate-500">
                <th className="px-4 py-3">Pedido</th>
                <th className="px-4 py-3">Pagamento</th>
                <th className="px-4 py-3">Valor</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Tentativas</th>
                <th className="px-4 py-3">Horários</th>
                <th className="px-4 py-3">Retorno / Erro</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400 font-bold">
                    <Loader2 size={20} className="animate-spin mx-auto mb-2 text-[#002b5c]" />
                    Carregando fila de pagamentos...
                  </td>
                </tr>
              ) : filteredJobs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400 font-bold">
                    Nenhum registro encontrado na fila para o filtro selecionado.
                  </td>
                </tr>
              ) : (
                filteredJobs.map(job => {
                  const mpStatus = job.result?.status || (job.result?.bothApproved ? 'approved' : job.result?.payment1?.status);
                  const mpDetail = job.result?.status_detail || job.result?.error;
                  return (
                    <tr key={job.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono font-bold text-[#002b5c] whitespace-nowrap">
                        #{job.order_id}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-black text-slate-800">{formatMethod(job.payment_method)}</span>
                        <span className="ml-1.5 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                          {job.job_type === 'SPLIT' ? 'Dividido' : 'Único'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-black text-slate-800 whitespace-nowrap tabular-nums">
                        {formatCurrency(job.amount)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {renderStatusBadge(job.status)}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-600 whitespace-nowrap tabular-nums">
                        {job.retry_count} / {job.max_retries || 3}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-500 whitespace-nowrap">
                        <div>Criado: {formatDateTime(job.created_at)}</div>
                        {job.completed_at && <div className="text-emerald-700 font-semibold">Fim: {formatDateTime(job.completed_at)}</div>}
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        {job.error_log ? (
                          <p className="text-[11px] font-semibold text-rose-700 line-clamp-2" title={job.error_log}>
                            {job.error_log}
                          </p>
                        ) : mpStatus ? (
                          <p className="text-[11px] font-semibold text-slate-600">
                            MP: <span className="font-black uppercase">{mpStatus}</span>
                            {mpDetail ? ` (${mpDetail})` : ''}
                          </p>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {(job.status === 'FAILED' || job.status === 'PROCESSING') && (
                            <button
                              type="button"
                              disabled={busyJobId === job.id}
                              onClick={() => handleRequeueJob(job)}
                              className="px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 inline-flex items-center gap-1 disabled:opacity-50"
                              title="Colocar novamente na fila para tentar processar"
                            >
                              {busyJobId === job.id ? <Loader2 size={11} className="animate-spin" /> : <RotateCcw size={11} />}
                              Reprocessar
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyJobId === job.order_id}
                            onClick={() => handleReconcile(job.order_id)}
                            className="px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 inline-flex items-center gap-1 disabled:opacity-50"
                            title="Consultar status real deste pedido no Mercado Pago"
                          >
                            {busyJobId === job.order_id ? <Loader2 size={11} className="animate-spin" /> : <ShieldCheck size={11} />}
                            Sincronizar MP
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AdminPaymentQueue;
