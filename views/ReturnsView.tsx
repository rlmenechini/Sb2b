
import React from 'react';
import { RefreshCcw, ArrowLeft, RotateCcw, AlertTriangle, XCircle, Wallet, QrCode, CreditCard } from 'lucide-react';

interface ReturnsViewProps {
  onBack: () => void;
}

const ReturnsView: React.FC<ReturnsViewProps> = ({ onBack }) => {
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
          <div className="w-20 h-20 bg-rose-50 text-rose-500 rounded-3xl flex items-center justify-center mx-auto shadow-inner border border-rose-100">
            <RefreshCcw size={40} />
          </div>
          <h1 className="text-4xl font-black text-slate-900 tracking-tighter italic uppercase">Trocas, Devoluções e Cancelamento</h1>
          <div className="h-1 w-20 bg-rose-400 mx-auto rounded-full"></div>
          <p className="text-slate-500 font-medium leading-relaxed max-w-xl mx-auto">
            A política de trocas, devoluções e cancelamento da Onbio respeita o Código de Defesa do Consumidor.
          </p>
        </header>

        {/* 1. Direito de arrependimento */}
        <section className="space-y-5">
          <h2 className="text-xl font-black italic tracking-tight text-[#002b5c] flex items-center gap-3">
            <RotateCcw size={24} /> 1. Direito de Arrependimento
          </h2>
          <p className="text-sm text-slate-600 font-medium leading-relaxed">
            Para compras realizadas pela internet, o cliente pode solicitar o cancelamento da compra em até <strong className="text-[#002b5c]">7 dias corridos</strong>, contados a partir do recebimento do produto, conforme o art. 49 do Código de Defesa do Consumidor. Nesse caso, os valores pagos devem ser devolvidos. O exercício do arrependimento deve poder ser feito pela mesma ferramenta usada na contratação, sem prejuízo de outros meios.
          </p>
          <div className="bg-slate-50 rounded-[1.5rem] border border-slate-100 p-6 space-y-3">
            <p className="text-xs font-black text-slate-400 uppercase tracking-widest">Para solicitar o cancelamento, o produto deverá ser devolvido:</p>
            <ul className="space-y-2">
              {[
                'Sem indícios de uso indevido;',
                'Com embalagem original;',
                'Acompanhado dos itens enviados;',
                'Com nota fiscal ou comprovante do pedido.',
              ].map((item, idx) => (
                <li key={idx} className="flex items-center gap-3 text-sm text-slate-600 font-medium">
                  <div className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-sm text-slate-600 font-medium leading-relaxed">
            Após o recebimento e análise do produto, a restituição será realizada conforme a forma de pagamento utilizada na compra.
          </p>
        </section>

        {/* 2. Produto com defeito */}
        <section className="space-y-5">
          <h2 className="text-xl font-black italic tracking-tight text-[#002b5c] flex items-center gap-3">
            <AlertTriangle size={24} /> 2. Produto com Defeito ou Avaria
          </h2>
          <p className="text-sm text-slate-600 font-medium leading-relaxed">
            Se o produto for recebido com defeito de fabricação, avaria no transporte ou divergência em relação ao pedido realizado, o cliente deverá entrar em contato com a Onbio em até <strong className="text-[#002b5c]">7 dias úteis</strong>.
          </p>
          <p className="text-sm text-slate-600 font-medium leading-relaxed">
            A solicitação será analisada e, se confirmada, o cliente poderá optar por:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { icon: RefreshCcw, label: 'Troca do produto', color: 'text-indigo-600', bg: 'bg-indigo-50', border: 'border-indigo-100' },
              { icon: Wallet, label: 'Vale-compra', color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-100' },
              { icon: RotateCcw, label: 'Reembolso, quando aplicável', color: 'text-rose-500', bg: 'bg-rose-50', border: 'border-rose-100' },
            ].map(({ icon: Icon, label, color, bg, border }, idx) => (
              <div key={idx} className={`${bg} rounded-[1.5rem] border ${border} p-5 flex flex-col items-center gap-3 text-center`}>
                <Icon size={24} className={color} />
                <p className={`text-xs font-black uppercase tracking-wide ${color}`}>{label}</p>
              </div>
            ))}
          </div>
          <div className="bg-amber-50/50 rounded-[1.5rem] border border-amber-100 p-6 space-y-2">
            <p className="text-sm text-slate-600 font-medium leading-relaxed">
              Poderemos solicitar fotos, vídeos e outras informações para agilizar a análise.
            </p>
            <p className="text-sm font-black text-amber-700 uppercase tracking-wide">
              ⚠ O produto NÃO PODE TER SIDO USADO.
            </p>
          </div>
        </section>

        {/* 3. Cancelamento antes do envio */}
        <section className="space-y-5">
          <h2 className="text-xl font-black italic tracking-tight text-[#002b5c] flex items-center gap-3">
            <XCircle size={24} /> 3. Cancelamento Antes do Envio
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-emerald-50/50 rounded-[1.5rem] border border-emerald-100 p-6">
              <p className="text-xs font-black text-emerald-700 uppercase tracking-widest mb-2">Pedido não despachado</p>
              <p className="text-sm text-slate-600 font-medium leading-relaxed">
                O cliente poderá solicitar o cancelamento e o reembolso do valor pago.
              </p>
            </div>
            <div className="bg-amber-50/50 rounded-[1.5rem] border border-amber-100 p-6">
              <p className="text-xs font-black text-amber-700 uppercase tracking-widest mb-2">Pedido já enviado</p>
              <p className="text-sm text-slate-600 font-medium leading-relaxed">
                O cancelamento deverá seguir as regras de devolução aplicáveis.
              </p>
            </div>
          </div>
        </section>

        {/* 4. Restituição */}
        <section className="space-y-5">
          <h2 className="text-xl font-black italic tracking-tight text-[#002b5c] flex items-center gap-3">
            <Wallet size={24} /> 4. Restituição de Valores
          </h2>
          <p className="text-sm text-slate-600 font-medium leading-relaxed">
            A restituição dos valores será feita após a confirmação da devolução ou cancelamento, conforme o meio de pagamento utilizado:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-slate-50 rounded-[1.5rem] border border-slate-100 p-6 flex items-start gap-4">
              <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center shrink-0">
                <QrCode size={20} />
              </div>
              <div>
                <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Pix</p>
                <p className="text-sm text-slate-600 font-medium leading-relaxed">Reembolso para conta de mesma titularidade.</p>
              </div>
            </div>
            <div className="bg-slate-50 rounded-[1.5rem] border border-slate-100 p-6 flex items-start gap-4">
              <div className="w-10 h-10 bg-blue-50 text-[#002b5c] rounded-xl flex items-center justify-center shrink-0">
                <CreditCard size={20} />
              </div>
              <div>
                <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Cartão de Crédito</p>
                <p className="text-sm text-slate-600 font-medium leading-relaxed">Estorno conforme regras da operadora.</p>
              </div>
            </div>
          </div>
          <div className="bg-slate-50 rounded-[1.5rem] border border-slate-100 p-5">
            <p className="text-sm text-slate-500 font-medium leading-relaxed">
              O prazo para visualização do estorno pode variar conforme a administradora do cartão ou instituição financeira.
            </p>
          </div>
        </section>

        <footer className="pt-10 border-t border-slate-100 text-center">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Última atualização: Março de 2025</p>
        </footer>
      </div>
    </div>
  );
};

export default ReturnsView;
