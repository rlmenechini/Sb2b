
import React from 'react';
import { CreditCard, ArrowLeft, QrCode, ShieldCheck, AlertCircle } from 'lucide-react';

interface PaymentViewProps {
  onBack: () => void;
}

const PaymentView: React.FC<PaymentViewProps> = ({ onBack }) => {
  return (
    <div className="max-w-4xl mx-auto py-12 px-6 animate-in fade-in duration-700">
      <button
        onClick={onBack}
        className="flex items-center gap-2 text-slate-400 hover:text-[#002b5c] font-black uppercase text-[10px] tracking-widest mb-10 transition-colors"
      >
        <ArrowLeft size={16} /> Voltar para Início
      </button>

      <div className="bg-white rounded-[3rem] border border-slate-200 p-8 md:p-16 shadow-sm space-y-12">
        <header className="text-center space-y-4">
          <div className="w-20 h-20 bg-blue-50 text-[#002b5c] rounded-3xl flex items-center justify-center mx-auto shadow-inner border border-blue-100">
            <CreditCard size={40} />
          </div>
          <h1 className="text-4xl font-black text-slate-900 tracking-tighter italic uppercase">Formas de Pagamento</h1>
          <div className="h-1 w-20 bg-[#002b5c] mx-auto rounded-full"></div>
          <p className="text-slate-500 font-medium leading-relaxed max-w-xl mx-auto">
            Na Onbio, oferecemos formas de pagamento práticas e seguras para facilitar sua compra.
          </p>
        </header>

        {/* Métodos disponíveis */}
        <section className="space-y-6">
          <h2 className="text-xl font-black italic tracking-tight text-[#002b5c] flex items-center gap-3">
            <ShieldCheck size={24} /> Formas de pagamento disponíveis
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="bg-slate-50 rounded-[2rem] border border-slate-100 p-8 flex items-start gap-5">
              <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center shrink-0">
                <QrCode size={24} />
              </div>
              <div>
                <h3 className="font-black text-slate-900 text-sm uppercase tracking-widest mb-2">Pix</h3>
                <p className="text-sm text-slate-500 font-medium leading-relaxed">
                  Pagamento instantâneo disponível 24h. Confirmação imediata após o pagamento.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-[2rem] border border-slate-100 p-8 flex items-start gap-5">
              <div className="w-12 h-12 bg-blue-50 text-[#002b5c] rounded-2xl flex items-center justify-center shrink-0">
                <CreditCard size={24} />
              </div>
              <div>
                <h3 className="font-black text-slate-900 text-sm uppercase tracking-widest mb-2">Cartão de Crédito</h3>
                <p className="text-sm text-slate-500 font-medium leading-relaxed">
                  Parcelamento disponível. Sujeito a análise e aprovação da operadora.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Informações importantes */}
        <section className="space-y-6">
          <h2 className="text-xl font-black italic tracking-tight text-[#002b5c] flex items-center gap-3">
            <AlertCircle size={24} /> Informações Importantes
          </h2>

          <div className="space-y-5">
            <div className="bg-blue-50/50 rounded-[1.5rem] border border-blue-100 p-6">
              <p className="text-sm text-slate-600 font-medium leading-relaxed">
                O pedido será processado após a confirmação do pagamento pela instituição financeira ou plataforma de pagamento.
              </p>
            </div>

            <div className="bg-amber-50/50 rounded-[1.5rem] border border-amber-100 p-6">
              <h4 className="font-black text-amber-700 text-xs uppercase tracking-widest mb-2">Cartão de Crédito</h4>
              <p className="text-sm text-slate-600 font-medium leading-relaxed">
                Em compras realizadas por cartão de crédito, a aprovação pode passar por análise de segurança. Caso haja divergência de dados, o pedido poderá ser cancelado automaticamente pela operadora ou intermediador de pagamento.
              </p>
            </div>

            <div className="bg-emerald-50/50 rounded-[1.5rem] border border-emerald-100 p-6">
              <h4 className="font-black text-emerald-700 text-xs uppercase tracking-widest mb-2">Pix</h4>
              <p className="text-sm text-slate-600 font-medium leading-relaxed">
                No caso de pagamento via Pix, o pedido poderá ser cancelado automaticamente caso o pagamento não seja concluído dentro do prazo informado no momento da compra.
              </p>
            </div>
          </div>
        </section>

        <footer className="pt-10 border-t border-slate-100 text-center">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Última atualização: Março de 2025</p>
        </footer>
      </div>
    </div>
  );
};

export default PaymentView;
