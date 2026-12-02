
import React, { useState, useMemo } from 'react';
import { User, Commission, WithdrawalRequest } from '../types';
import { supabase } from '../src/lib/supabase';
import {
  AlertTriangle, LogOut, DollarSign, Clock, Wallet,
  History, ArrowDownRight, ChevronDown, ChevronUp,
  CheckCircle, XCircle, Banknote, Upload, X, Plus
} from 'lucide-react';

interface DeactivatedDashboardViewProps {
  user: User;
  commissions: Commission[];
  withdrawalRequests: WithdrawalRequest[];
  onWithdrawalRequest: (req: WithdrawalRequest) => void;
  onLogout: () => void;
  rules?: any;
}

const formatCurrency = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

const formatDate = (d: string) =>
  new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendente',
  APPROVED: 'Aprovado',
  REJECTED: 'Rejeitado',
};

const DeactivatedDashboardView: React.FC<DeactivatedDashboardViewProps> = ({
  user, commissions, withdrawalRequests, onWithdrawalRequest, onLogout, rules
}) => {
  const [showWithdrawalModal, setShowWithdrawalModal] = useState(false);
  const [withdrawalAmount, setWithdrawalAmount] = useState(0);
  const [withdrawalAmountStr, setWithdrawalAmountStr] = useState('');
  const [declarations, setDeclarations] = useState({ commissions: false, taxes: false, noEmployment: false });
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);
  const [isUploadingInvoice, setIsUploadingInvoice] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showHistory, setShowHistory] = useState(true);

  const minWithdrawal = 0.01;

  const today = useMemo(() => new Date(), []);

  const myCommissions = useMemo(
    () => commissions.filter(c => c.userId === user.id),
    [commissions, user.id]
  );

  const pendingCommissions = useMemo(
    () => myCommissions.filter(c => c.status === 'PENDING'),
    [myCommissions]
  );

  const myWithdrawals = useMemo(
    () => withdrawalRequests.filter(w => w.userId === user.id).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [withdrawalRequests, user.id]
  );

  const totalWithdrawalPending = useMemo(
    () => myWithdrawals.filter(w => w.status === 'PENDING').reduce((acc, w) => acc + w.amount, 0),
    [myWithdrawals]
  );

  const totalAutoDebited = useMemo(
    () => myWithdrawals
      .filter(w => w.status === 'APPROVED' && w.bankName?.includes('Débito Interno'))
      .reduce((acc, w) => acc + w.amount, 0),
    [myWithdrawals]
  );

  const availableBalance = useMemo(() => {
    const raw = pendingCommissions.filter(c => new Date(c.releaseDate) <= today).reduce((s, c) => s + c.amount, 0);
    return Math.max(0, raw - totalWithdrawalPending - totalAutoDebited);
  }, [pendingCommissions, today, totalWithdrawalPending, totalAutoDebited]);

  const pendingBalance = useMemo(() => {
    return pendingCommissions.filter(c => new Date(c.releaseDate) > today).reduce((s, c) => s + c.amount, 0);
  }, [pendingCommissions, today]);

  const canWithdraw = availableBalance >= minWithdrawal;

  const handleWithdrawal = async () => {
    if (!declarations.commissions || !declarations.taxes || !declarations.noEmployment) {
      alert('Confirme todas as declarações antes de solicitar o saque.');
      return;
    }
    if (withdrawalAmount < minWithdrawal || withdrawalAmount > availableBalance) {
      alert(`Valor inválido. Disponível para saque: ${formatCurrency(availableBalance)}`);
      return;
    }
    if (!user.bankAccount?.pixKey) {
      alert('Cadastre uma chave PIX no seu perfil antes de solicitar o saque.');
      return;
    }

    setIsProcessing(true);
    try {
      let invoiceUrl: string | undefined;
      if (invoiceFile) {
        setIsUploadingInvoice(true);
        const ext = invoiceFile.name.split('.').pop();
        const path = `invoices/${user.id}/${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage.from('documents').upload(path, invoiceFile);
        if (!uploadError) {
          const { data: urlData } = supabase.storage.from('documents').getPublicUrl(path);
          invoiceUrl = urlData?.publicUrl;
        }
        setIsUploadingInvoice(false);
      }

      const req: WithdrawalRequest = {
        id: `wr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: user.id,
        amount: withdrawalAmount,
        status: 'PENDING',
        pixKey: user.bankAccount.pixKey,
        bankName: user.bankAccount.bankName,
        createdAt: new Date().toISOString(),
        declarationCommissions: declarations.commissions,
        declarationTaxes: declarations.taxes,
        declarationNoEmployment: declarations.noEmployment,
        invoiceUrl,
      };
      await onWithdrawalRequest(req);
      setShowWithdrawalModal(false);
      setWithdrawalAmount(0);
      setWithdrawalAmountStr('');
      setDeclarations({ commissions: false, taxes: false, noEmployment: false });
      setInvoiceFile(null);
    } catch (e) {
      console.error('[Withdrawal] Erro:', e);
      alert('Erro ao solicitar saque.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-4 py-4">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center">
              <span className="text-slate-600 font-black text-base">{user.name.charAt(0).toUpperCase()}</span>
            </div>
            <div>
              <p className="font-black text-slate-800 text-sm">{user.name}</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Conta Desativada</p>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="flex items-center gap-2 px-3 py-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg text-xs font-bold transition-all"
          >
            <LogOut size={14} /> Sair
          </button>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6 space-y-5">
        {/* Aviso Conta Desativada */}
        <div className="bg-red-50 border border-red-200 rounded-2xl p-5 flex gap-4">
          <div className="flex-shrink-0 w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center">
            <AlertTriangle className="text-red-600" size={20} />
          </div>
          <div>
            <h2 className="font-black text-red-800 text-sm mb-1">Conta desativada</h2>
            <p className="text-xs text-red-700 font-medium leading-relaxed">
              Seu link de divulgação não está mais ativo para geração de comissões e descontos. Para mais informações ou regularização, entre em contato com o seu gestor.
            </p>
          </div>
        </div>

        {/* Saldo Cards */}
        <div className="flex flex-col gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <Clock className="text-orange-600 mb-1.5" size={18} />
            <p className="text-slate-400 text-[10px] font-black tracking-widest uppercase mb-0.5">Comissões Pendentes</p>
            <h3 className="text-3xl font-black text-slate-900 tracking-tighter italic">R$ {formatCurrency(pendingBalance).replace('R$', '').trim()}</h3>
          </div>

          <div className="bg-[#002b5c] p-5 rounded-2xl text-white shadow-md relative group overflow-hidden">
            <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-white/5 rounded-full blur-2xl"></div>
            <Wallet className="text-emerald-400 mb-1.5 relative z-10" size={18} />
            <p className="text-white/60 text-[10px] font-black tracking-widest uppercase relative z-10 mb-0.5">Disponível para Saque</p>
            <h3 className="text-3xl font-black tracking-tighter italic relative z-10">R$ {formatCurrency(availableBalance).replace('R$', '').trim()}</h3>
            <button onClick={() => setShowWithdrawalModal(true)} className="absolute top-1/2 -translate-y-1/2 right-5 bg-emerald-500 text-white p-2 rounded-xl hover:scale-105 transition-transform shadow z-20">
              <Plus size={20} strokeWidth={3} />
            </button>
          </div>
        </div>

        {/* Histórico de Saques */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <button
            onClick={() => setShowHistory(v => !v)}
            className="w-full flex items-center justify-between px-5 py-4 hover:bg-slate-50 transition"
          >
            <div className="flex items-center gap-2">
              <History className="text-slate-500" size={16} />
              <h3 className="font-black text-slate-800 text-sm">Histórico de Saques</h3>
              <span className="text-[10px] font-black bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">{myWithdrawals.length}</span>
            </div>
            {showHistory ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
          </button>

          {showHistory && (
            myWithdrawals.length === 0 ? (
              <div className="px-5 pb-5">
                <p className="text-center text-xs text-slate-400 font-bold py-6">Nenhuma solicitação de saque encontrada.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {myWithdrawals.map(w => (
                  <div key={w.id} className="px-5 py-3 flex items-center justify-between">
                    <div>
                      <p className="font-black text-slate-800 text-sm">{formatCurrency(w.amount)}</p>
                      <p className="text-[10px] text-slate-400 font-bold">{formatDate(w.createdAt)}</p>
                    </div>
                    <span className={`text-[10px] font-black px-2 py-1 rounded-lg uppercase ${
                      w.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-700' :
                      w.status === 'REJECTED' ? 'bg-red-100 text-red-700' :
                      'bg-amber-100 text-amber-700'
                    }`}>
                      {w.status === 'APPROVED' ? <CheckCircle size={10} className="inline mr-1" /> :
                       w.status === 'REJECTED' ? <XCircle size={10} className="inline mr-1" /> :
                       <Clock size={10} className="inline mr-1" />}
                      {STATUS_LABELS[w.status] ?? w.status}
                    </span>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      </div>

      {/* Modal de Saque */}
      {showWithdrawalModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[500] flex items-center justify-center p-4" onClick={() => setShowWithdrawalModal(false)}>
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-black text-[#002b5c] text-xl">Solicitar Saque</h3>
              <button onClick={() => setShowWithdrawalModal(false)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 transition-colors"><X size={18} /></button>
            </div>

            <div className="text-center py-4 mb-4">
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1">Saldo Disponível para Saque</p>
              <h4 className="text-3xl font-black text-[#002b5c] tracking-tighter italic">R$ {formatCurrency(availableBalance).replace('R$', '').trim()}</h4>
            </div>

            <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 space-y-4 mb-6">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[10px] font-black uppercase text-slate-400 flex items-center gap-1">
                    <DollarSign size={12}/> Valor do Saque (R$)
                  </label>
                  {availableBalance > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setWithdrawalAmount(availableBalance);
                        setWithdrawalAmountStr(formatCurrency(availableBalance).replace('R$', '').trim());
                      }}
                      className="text-[10px] font-bold text-emerald-600 hover:text-emerald-700 hover:underline"
                    >
                      Sacar valor total
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="R$ 0,00"
                  value={withdrawalAmountStr}
                  onChange={e => {
                    const raw = e.target.value.replace(/\D/g, '');
                    const num = Number(raw) / 100;
                    setWithdrawalAmount(num);
                    setWithdrawalAmountStr(num > 0 ? formatCurrency(num).replace('R$', '').trim() : '');
                  }}
                  className="w-full px-4 py-3 border border-slate-200 rounded-xl font-bold text-[#002b5c] focus:border-[#002b5c] outline-none text-base bg-white shadow-sm"
                />
                <p className="text-[9px] font-bold text-emerald-600 mt-1.5 flex items-center gap-1">
                  <CheckCircle size={10} /> Conta desativada: sem valor mínimo para solicitação de saque.
                </p>
              </div>

              <div className="pt-3 border-t border-slate-200">
                <label className="text-[10px] font-black uppercase text-slate-400 flex items-center gap-1 mb-1"><Banknote size={12}/> Destino PIX</label>
                <p className="text-sm font-bold text-[#002b5c]">{user.bankAccount?.pixKey || 'Chave PIX não cadastrada'}</p>
                {user.bankAccount?.bankName && <p className="text-[10px] text-slate-500 font-medium">{user.bankAccount.bankName}</p>}
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Declarações Obrigatórias</p>
              {[
                { key: 'commissions', label: 'Declaro que os valores solicitados referem-se às comissões geradas por minha atuação como afiliado(a) da plataforma.' },
                { key: 'taxes', label: 'Declaro que estou ciente de que sou responsável pela declaração e recolhimento de eventuais tributos sobre os valores recebidos, isentando a empresa de qualquer responsabilidade.' },
                { key: 'noEmployment', label: 'Declaro que não possuo vínculo empregatício, societário ou de representação com a empresa, tratando-se de relação autônoma de afiliado(a).' },
              ].map(d => (
                <label key={d.key} className="flex items-start gap-3 cursor-pointer bg-white border border-slate-100 rounded-xl p-3 hover:border-slate-200 transition-colors">
                  <input
                    type="checkbox"
                    checked={declarations[d.key as keyof typeof declarations]}
                    onChange={e => setDeclarations(prev => ({ ...prev, [d.key]: e.target.checked }))}
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#002b5c] focus:ring-[#002b5c]"
                  />
                  <span className="text-[11px] text-slate-600 leading-snug flex-1 font-medium">{d.label}</span>
                </label>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowWithdrawalModal(false)}
                className="flex-1 py-3.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-500 font-black text-[11px] uppercase tracking-widest rounded-xl transition-all"
              >
                Cancelar
              </button>
              <button
                onClick={handleWithdrawal}
                disabled={isProcessing || withdrawalAmount < minWithdrawal || withdrawalAmount > availableBalance || !declarations.commissions || !declarations.taxes || !declarations.noEmployment}
                className="flex-1 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] uppercase tracking-widest rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isProcessing ? 'Processando...' : 'Confirmar Saque'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DeactivatedDashboardView;
