
import React, { useState } from 'react';
import { ShieldCheck, ArrowRight, Download, Printer, Info, Check } from 'lucide-react';
import { Contract } from '../src/services/contractService';

interface ContractModalProps {
  contract: Contract;
  onAccept: () => void;
  userName: string;
}

export const ContractModal: React.FC<ContractModalProps> = ({ contract, onAccept, userName }) => {
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop <= clientHeight + 50) {
      setHasScrolledToBottom(true);
    }
  };

  const handleAccept = async () => {
    if (!accepted) return;
    setIsSubmitting(true);
    try {
      await onAccept();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-0 sm:p-4 bg-slate-900/40 backdrop-blur-xl animate-in fade-in duration-500">
      <div className="w-full h-full sm:h-auto sm:max-w-4xl bg-white sm:rounded-[3rem] shadow-2xl shadow-blue-900/20 flex flex-col overflow-hidden sm:max-h-[90vh] border border-white/20 animate-in zoom-in-95 duration-500">
        
        {/* Header */}
        <div className="p-5 md:p-10 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50 to-white shrink-0">
          <div className="flex items-center gap-3 md:gap-6">
            <div className="w-10 h-10 md:w-16 md:h-16 bg-[#002b5c] rounded-xl md:rounded-[1.5rem] flex items-center justify-center shadow-2xl shadow-blue-900/20 shrink-0">
              <ShieldCheck className="text-white" size={20} md={32} />
            </div>
            <div>
              <h2 className="text-lg md:text-3xl font-black text-[#002b5c] italic tracking-tighter leading-none mb-1 md:mb-2 uppercase">Termos de Parceria</h2>
              <p className="text-[8px] md:text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                Versão: <span className="text-blue-600">{contract.version}</span> <span className="hidden md:inline">• Identificador: <span className="text-slate-600 font-mono tracking-normal lowercase">{contract.content_hash.substring(0, 12)}...</span></span>
              </p>
            </div>
          </div>
          <div className="hidden md:flex items-center gap-3">
            <button className="p-3 bg-slate-50 text-slate-400 rounded-2xl hover:text-slate-600 transition-all border border-slate-100" title="Imprimir">
              <Printer size={20} />
            </button>
            <button className="p-3 bg-slate-50 text-slate-400 rounded-2xl hover:text-slate-600 transition-all border border-slate-100" title="Baixar PDF">
              <Download size={20} />
            </button>
          </div>
        </div>
        {/* Content Area */}
        <div className="flex-1 overflow-hidden flex flex-col">
          <div className="p-4 md:p-10 bg-blue-50/50 shrink-0">
            <div className="flex items-start gap-3 md:gap-4 p-4 md:p-5 bg-white rounded-2xl border border-blue-100 shadow-sm transition-all hover:shadow-md">
              <div className="w-8 h-8 md:w-10 md:h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0">
                <Info size={16} md={20} />
              </div>
              <p className="text-[10px] md:text-xs font-bold text-slate-600 leading-relaxed uppercase tracking-widest">
                Olá <span className="text-[#002b5c] font-black">{userName}</span>, por favor leia os termos abaixo.
              </p>
            </div>
          </div>

          <div 
            className="flex-1 overflow-y-auto p-5 md:p-10 font-medium text-slate-700 leading-relaxed text-sm scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent"
            onScroll={handleScroll}
          >
            <div className="max-w-3xl mx-auto whitespace-pre-wrap font-sans text-base md:text-lg">
              {contract.content}
            </div>
          </div>
        </div>

        {/* Footer / Acceptance */}
        <div className="p-5 md:p-10 border-t border-slate-100 bg-slate-50/80 backdrop-blur-sm shrink-0">
          <div className="max-w-3xl mx-auto space-y-4 md:space-y-8">
            <label className={`flex items-start gap-3 md:gap-5 p-4 md:p-6 rounded-2xl md:rounded-3xl border-2 transition-all cursor-pointer group ${accepted ? 'bg-blue-600 border-blue-600 shadow-xl shadow-blue-200' : 'bg-white border-slate-200 hover:border-blue-200'}`}>
              <div className="mt-1">
                <input 
                  type="checkbox" 
                  className="hidden" 
                  checked={accepted} 
                  disabled={isSubmitting}
                  onChange={(e) => setAccepted(e.target.checked)}
                />
                <div className={`w-6 h-6 md:w-8 md:h-8 rounded-lg md:rounded-xl border-2 flex items-center justify-center transition-all ${accepted ? 'bg-white border-white' : 'bg-slate-50 border-slate-200 group-hover:border-blue-300'} ${isSubmitting ? 'opacity-50' : ''}`}>
                  {accepted && <Check className="text-blue-600" size={14} md={20} strokeWidth={4} />}
                </div>
              </div>
              <div className="flex-1">
                <p className={`text-[10px] md:text-sm font-black uppercase tracking-widest leading-none md:leading-normal mb-0.5 md:mb-1 ${accepted ? 'text-white' : 'text-slate-900'}`}>
                  Li e concordo com os Termos
                </p>
                <p className={`text-[8px] md:text-[10px] font-bold uppercase tracking-widest ${accepted ? 'text-blue-100' : 'text-slate-400'}`}>
                  Declaro estar de acordo com todas as cláusulas.
                </p>
              </div>
            </label>

            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex-1" />
              <button
                disabled={!accepted || isSubmitting}
                onClick={handleAccept}
                className={`w-full md:w-auto px-10 py-4 md:px-12 md:py-5 rounded-xl md:rounded-[1.5rem] font-black uppercase text-xs md:text-sm tracking-widest transition-all shadow-2xl flex items-center justify-center gap-3 active:scale-95 ${
                  accepted && !isSubmitting
                    ? 'bg-[#002b5c] text-white hover:brightness-110 shadow-blue-900/20'
                    : isSubmitting 
                    ? 'bg-blue-800 text-white opacity-70 cursor-not-allowed'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                }`}
              >
                {isSubmitting ? 'PROCESSANDO...' : 'CONFIRMAR ACEITE'}
                <ArrowRight size={18} md={20} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
