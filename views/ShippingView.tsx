
import React from 'react';
import { Truck, ArrowLeft, Clock, AlertCircle, MapPin, Package, ShieldCheck } from 'lucide-react';

interface ShippingViewProps {
  onBack: () => void;
}

const ShippingView: React.FC<ShippingViewProps> = ({ onBack }) => {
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
          <div className="w-20 h-20 bg-indigo-50 text-indigo-600 rounded-3xl flex items-center justify-center mx-auto shadow-inner border border-indigo-100">
            <Truck size={40} />
          </div>
          <h1 className="text-4xl font-black text-slate-900 tracking-tighter italic uppercase">Política de Envio e Entregas</h1>
          <div className="h-1 w-20 bg-indigo-500 mx-auto rounded-full"></div>
          <p className="text-slate-500 font-medium leading-relaxed max-w-xl mx-auto">
            A Onbio realiza envios para todo o Brasil, de acordo com a disponibilidade de atendimento da transportadora ou dos Correios para a região informada no pedido.
          </p>
        </header>

        {/* Prazo de postagem */}
        <section className="space-y-4">
          <h2 className="text-xl font-black italic tracking-tight text-[#002b5c] flex items-center gap-3">
            <Clock size={24} /> Prazo de Postagem
          </h2>
          <div className="bg-indigo-50/50 rounded-[1.5rem] border border-indigo-100 p-6">
            <p className="text-sm text-slate-600 font-medium leading-relaxed">
              Após a confirmação do pagamento, o pedido será separado e postado em até <strong className="text-[#002b5c]">3 dias úteis</strong>.
            </p>
          </div>
        </section>

        {/* Prazo de entrega */}
        <section className="space-y-4">
          <h2 className="text-xl font-black italic tracking-tight text-[#002b5c] flex items-center gap-3">
            <MapPin size={24} /> Prazo de Entrega
          </h2>
          <div className="bg-slate-50 rounded-[1.5rem] border border-slate-100 p-6">
            <p className="text-sm text-slate-600 font-medium leading-relaxed">
              O prazo de entrega varia conforme o CEP de destino, a modalidade de envio escolhida e a disponibilidade da transportadora. O prazo estimado será informado no momento da compra.
            </p>
          </div>
        </section>

        {/* Informações Importantes */}
        <section className="space-y-6">
          <h2 className="text-xl font-black italic tracking-tight text-[#002b5c] flex items-center gap-3">
            <AlertCircle size={24} /> Informações Importantes
          </h2>

          <ul className="space-y-4">
            {[
              'O prazo de entrega começa a contar após a confirmação do pagamento.',
              'Eventuais atrasos podem ocorrer por fatores externos, como greve, problemas climáticos, restrições logísticas, endereço incorreto ou ausência de recebedor no local.',
              'É de responsabilidade do cliente preencher corretamente os dados de entrega.',
              'Caso o pedido retorne por endereço incorreto, incompleto, destinatário ausente ou recusa injustificada, um novo frete poderá ser cobrado para reenvio.',
              'Em algumas localidades, os Correios ou transportadoras poderão, por critérios próprios de logística e operação, direcionar a encomenda para retirada na agência/unidade mais próxima do endereço informado no pedido. Essas definições são realizadas exclusivamente pela transportadora responsável e não podem ser alteradas pela Onbio.',
            ].map((item, idx) => (
              <li key={idx} className="flex items-start gap-4 bg-slate-50 rounded-[1.25rem] border border-slate-100 p-5">
                <div className="w-6 h-6 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center shrink-0 text-[10px] font-black mt-0.5">
                  {idx + 1}
                </div>
                <p className="text-sm text-slate-600 font-medium leading-relaxed">{item}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Conferência no recebimento */}
        <section className="space-y-4">
          <h2 className="text-xl font-black italic tracking-tight text-[#002b5c] flex items-center gap-3">
            <ShieldCheck size={24} /> Conferência no Recebimento
          </h2>
          <div className="bg-amber-50/50 rounded-[1.5rem] border border-amber-100 p-6">
            <p className="text-sm text-slate-600 font-medium leading-relaxed">
              No momento da entrega, é importante que o cliente confira a embalagem. Caso o produto apresente sinais de violação, avaria ou divergência no pedido, recomendamos <strong className="text-amber-700">recusar o recebimento</strong> e entrar em contato imediatamente com nossa equipe.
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

export default ShippingView;
