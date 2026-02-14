
import React from 'react';
import { ShieldCheck, Sparkles, Leaf, Users, Globe, Award, ArrowLeft } from 'lucide-react';

interface AboutViewProps {
  onBack: () => void;
}

const AboutView: React.FC<AboutViewProps> = ({ onBack }) => {
  const values = [
    {
      icon: <Users className="text-blue-500" size={32} />,
      title: "Respeito",
      description: "Respeito é a base de tudo. Respeito pelas pessoas, respeito pela natureza, respeito pelo tempo de cada um, respeito pela limpeza, pelos nossos clientes, parceiros, e claro, por quem limpa."
    },
    {
      icon: <Leaf className="text-emerald-500" size={32} />,
      title: "Sustentabilidade",
      description: "Reduzimos o consumo de plástico, utilizando um produto concentrado que substitui os outros e uma embalagem que rende mais. Reduzimos o uso de água, utilizando um único limpador geral. Reduzimos espaço, diminuindo a quantidade de produtos de limpeza no armário."
    },
    {
      icon: <Globe className="text-cyan-500" size={32} />,
      title: "Economia",
      description: "Economizamos tempo e esforço na limpeza utilizando o limpador geral multiuso Onbio. Economizamos dinheiro eliminando gastos desnecessários com múltiplos produtos."
    },
    {
      icon: <Sparkles className="text-amber-500" size={32} />,
      title: "Conforto",
      description: "Zelamos pelo conforto da sensação de limpeza, pelo aconchego de um ambiente limpo em que tudo flui."
    },
    {
      icon: <Award className="text-orange-500" size={32} />,
      title: "Gratidão",
      description: "Sim, existimos e fomos feitos para facilitar sua forma de limpar. Facilitamos e agilizamos a limpeza para quem preza por um ambiente limpo e confortável."
    },
    {
      icon: <ShieldCheck className="text-indigo-500" size={32} />,
      title: "Confiança",
      description: "Confia que te oferecemos qualidade e praticidade em único limpador geral multiuso. Confia que existimos para auxiliar na sua limpeza. Confia que estamos aqui por você."
    }
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-20 pb-20 animate-in fade-in duration-700">
      {/* Hero Section */}
      <section className="text-center space-y-6 pt-10">
        <h1 className="text-5xl md:text-6xl font-black text-slate-900 tracking-tighter italic">Nossa História</h1>
        <p className="text-xl text-slate-500 font-medium max-w-2xl mx-auto leading-relaxed">
          A Nexus Commerce nasceu da união entre tecnologia de ponta e o desejo de transformar ambientes através de experiências sensoriais únicas.
        </p>
        <div className="h-1 w-24 bg-blue-600 mx-auto rounded-full"></div>
      </section>

      {/* Grid Institucional */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
        <div className="rounded-[3rem] overflow-hidden shadow-2xl">
          <img
            src="https://images.unsplash.com/photo-1528740561666-dc2479dc08ab?auto=format&fit=crop&q=80&w=1200"
            alt="Nossa Fábrica"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="space-y-8">
          <div className="space-y-4">
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">Quem Somos</h2>
            <p className="text-slate-600 font-medium leading-relaxed">
              Fundada em 2020, a Nexus consolidou-se como referência no mercado de limpeza profissional e perfumação de ambientes. Com as marcas Onbio e Haroma, entregamos não apenas produtos, mas o cuidado que sua família merece.
            </p>
          </div>
          <div className="space-y-4">
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">Nossa Missão</h2>
            <p className="text-slate-600 font-medium leading-relaxed">
              Promover uma limpeza rápida e prática deixando o ambiente cheiroso, otimizando tempo e esforço das pessoas, justamente por utilizar um único produto, trazendo conforto e aconchego através de um perfume que preenche o espaço, proporcionando mais qualidade de vida.
            </p>
          </div>
          <div className="space-y-4">
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">Nossa Visão</h2>
            <p className="text-slate-600 font-medium leading-relaxed">
              Olhar para um mundo onde a limpeza não é vista como uma tarefa árdua, por ser feita por um único produto de limpeza, que diminui o esforço e deixa o ambiente mais cheiroso e limpo, gerando conforto para as pessoas, enquanto economiza tempo e dinheiro, agindo de forma sustentável por utilizar menos plástico.
            </p>
          </div>
        </div>
      </section>

      {/* Nossos Valores */}
      <section className="bg-white rounded-[4rem] p-12 md:p-20 shadow-sm border border-slate-100">
        <div className="text-center mb-16">
          <h2 className="text-4xl font-black text-slate-900 italic tracking-tight">Nossos Pilares</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
          {values.map((val, idx) => (
            <div key={idx} className="space-y-4 text-center group">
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
      <section className="bg-slate-900 rounded-[4rem] p-12 text-center text-white space-y-8 overflow-hidden relative">
        <div className="absolute top-0 right-0 p-10 opacity-10 pointer-events-none">
          <Globe size={200} />
        </div>
        <h2 className="text-4xl font-black italic tracking-tight relative z-10">Faça parte da nossa rede</h2>
        <p className="text-slate-400 font-medium max-w-xl mx-auto relative z-10">
          Seja como cliente ou como parceiro afiliado, a Nexus oferece o suporte que você precisa para crescer.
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
  );
};

export default AboutView;
