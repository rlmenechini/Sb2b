
import React from 'react';
import { ShieldCheck, Sparkles, Leaf, Users, Globe, Award, ArrowLeft } from 'lucide-react';

interface AboutViewProps {
  onBack: () => void;
}

const AboutView: React.FC<AboutViewProps> = ({ onBack }) => {
  const values = [
    {
      icon: <Users className="text-blue-600" size={32} />,
      title: "Respeito",
      description: "Valorizamos relacionamentos transparentes e duradouros com nossos clientes, parceiros e colaboradores."
    },
    {
      icon: <Leaf className="text-emerald-600" size={32} />,
      title: "Responsabilidade",
      description: "Atuamos com compromisso ético e busca contínua por práticas sustentáveis em toda a nossa cadeia."
    },
    {
      icon: <Globe className="text-cyan-600" size={32} />,
      title: "Eficiência",
      description: "Entregamos soluções de alto desempenho com excelente custo-benefício para varejo e atacado."
    },
    {
      icon: <Sparkles className="text-amber-500" size={32} />,
      title: "Inovação",
      description: "Aprimoramos constantemente nosso catálogo e nossa experiência de compra para superar expectativas."
    },
    {
      icon: <Award className="text-orange-500" size={32} />,
      title: "Excelência",
      description: "Cuidamos de cada detalhe, da seleção dos produtos ao suporte pós-venda, garantindo alto padrão."
    },
    {
      icon: <ShieldCheck className="text-[#002b5c]" size={32} />,
      title: "Confiança",
      description: "Oferecemos compra segura, entregas rastreadas e suporte dedicado para você comprar com tranquilidade."
    }
  ];

  return (
    <div className="w-full bg-white min-h-screen">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-10 pb-10 pt-4 animate-in fade-in duration-700">
      {/* Hero Section */}
      <section className="text-center space-y-3 pt-4">
        <h1 className="text-5xl md:text-6xl font-black text-slate-900 tracking-tighter italic">Nossa História</h1>
        <p className="text-xl text-slate-500 font-medium max-w-2xl mx-auto leading-relaxed">
          Nascemos da união entre tecnologia, qualidade e o compromisso de oferecer a melhor experiência para clientes e parceiros.
        </p>
        <div className="h-1 w-24 bg-blue-600 mx-auto rounded-full"></div>
      </section>

      {/* Grid Institucional */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="h-full relative">
          <div className="rounded-[3rem] overflow-hidden shadow-2xl sticky top-32">
            <img
              src="/placeholder-about.jpg"
              alt="Nossa História"
              className="w-full object-cover max-h-[85vh]"
            />
          </div>
        </div>
        <div className="space-y-5">
          <div className="space-y-4">
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">Quem Somos</h2>
            <div className="text-slate-600 font-medium leading-relaxed space-y-4 text-justify">
              <p>Nossa história começou com o propósito de levar soluções confiáveis, acessíveis e de alta qualidade para clientes e parceiros comerciais em todo o Brasil.</p>
              <p>Combinamos tecnologia, curadoria criteriosa de produtos e logística eficiente para oferecer uma jornada de compra simples, segura e transparente — tanto para consumidores finais quanto para revendedores e empresas B2B.</p>
              <p>Hoje continuamos evoluindo com foco em atendimento próximo, entrega ágil e resultados reais para quem confia em nossa marca todos os dias.</p>
            </div>
          </div>
          <div className="space-y-4">
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">Nossa Missão</h2>
            <p className="text-slate-600 font-medium leading-relaxed">
              Entregar produtos de alta qualidade com agilidade, transparência e excelente custo-benefício, gerando valor real para clientes e oportunidades sustentáveis de crescimento para nossos parceiros.
            </p>
          </div>
          <div className="space-y-4">
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">Nossa Visão</h2>
            <p className="text-slate-600 font-medium leading-relaxed">
              Ser referência nacional em comércio digital e vendas diretas, reconhecida pela excelência no atendimento, inovação contínua e confiança construída em cada pedido.
            </p>
          </div>
        </div>
      </section>

      {/* Nossos Valores */}
      <section className="bg-white rounded-3xl p-8 md:p-12 shadow-sm border border-slate-100">
        <div className="text-center mb-8">
          <h2 className="text-4xl font-black text-slate-900 italic tracking-tight">Nossos Pilares</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {values.map((val, idx) => (
            <div key={idx} className="space-y-2 text-center group">
              <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto transition-transform group-hover:scale-110 group-hover:rotate-3 shadow-sm border border-slate-100">
                {val.icon}
              </div>
              <h3 className="text-xl font-black text-slate-900">{val.title}</h3>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                {val.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA Final */}
      <section className="bg-slate-900 rounded-3xl p-8 text-center text-white space-y-5 overflow-hidden relative">
        <div className="absolute top-0 right-0 p-10 opacity-10 pointer-events-none">
          <Globe size={200} />
        </div>
        <h2 className="text-4xl font-black italic tracking-tight relative z-10">Faça parte da nossa rede</h2>
        <p className="text-slate-400 font-medium max-w-xl mx-auto relative z-10">
          Seja como cliente ou como parceiro afiliado, oferecemos o suporte que você precisa para crescer.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center relative z-10">
          <button
            onClick={onBack}
            className="bg-blue-600 px-10 py-5 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-blue-700 transition-all shadow-xl shadow-blue-500/20 active:scale-95"
          >
            Conhecer Produtos
          </button>
        </div>
      </section>
      </div>
    </div>
  );
};

export default AboutView;
