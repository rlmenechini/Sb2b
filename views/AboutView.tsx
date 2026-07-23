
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
    <div className="w-full bg-white min-h-screen">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-10 pb-10 pt-4 animate-in fade-in duration-700">
      {/* Hero Section */}
      <section className="text-center space-y-3 pt-4">
        <h1 className="text-5xl md:text-6xl font-black text-slate-900 tracking-tighter italic">Nossa História</h1>
        <p className="text-xl text-slate-500 font-medium max-w-2xl mx-auto leading-relaxed">
          A Onbio nasceu da união entre tecnologia de ponta e o desejo de transformar ambientes através de experiências sensoriais únicas.
        </p>
        <div className="h-1 w-24 bg-blue-600 mx-auto rounded-full"></div>
      </section>

      {/* Grid Institucional */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="h-full relative">
          <div className="rounded-[3rem] overflow-hidden shadow-2xl sticky top-32">
            <img
              src="/sobre-onbio.jpg"
              alt="História da Onbio"
              className="w-full object-cover max-h-[85vh]"
            />
          </div>
        </div>
        <div className="space-y-5">
          <div className="space-y-4">
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">Quem Somos</h2>
            <div className="text-slate-600 font-medium leading-relaxed space-y-4 text-justify">
              <p>A história da Onbio começou muito antes da marca existir.</p>
              <p>Em 2006, nossa mãe iniciou nossa trajetória no mercado de produtos de limpeza. Ela sempre teve um espírito empreendedor e uma grande determinação para construir algo próprio. Apaixonada por fragrâncias e pelo cuidado com os ambientes, foi através dela que demos os primeiros passos nesse setor.</p>
              <p>Durante muitos anos trabalhamos com distribuição, adquirindo experiência, conhecimento e construindo relacionamentos importantes no mercado.</p>
              <p>Alguns anos depois, uma oportunidade especial mudou o rumo da nossa história. Recebemos o apoio de alguém que acreditou no nosso potencial e nos ajudou a dar um novo passo dentro do mercado.</p>
              <p>Esse momento marcou o início de uma nova fase para a empresa e despertou em nós o desejo de desenvolver e fabricar nossos próprios produtos.</p>
              <p>Em 2021, durante a pandemia, enfrentamos um dos momentos mais difíceis da nossa história com a perda da nossa mãe, fundadora e grande inspiração da empresa.</p>
              <p>Foi então que tomamos uma decisão: seguir em frente e honrar tudo o que ela construiu.</p>
              <p>Em 2022, iniciamos oficialmente nossa jornada como indústria, passando a fabricar nossos próprios produtos e dando origem a uma nova fase da nossa história.</p>
              <p>Hoje, a Onbio continua crescendo com o mesmo propósito que deu início a tudo: levar qualidade, eficiência e confiança para dentro dos lares e empresas.</p>
              <p className="italic font-bold text-slate-800 text-center mt-6">“Essa história começou com uma mãe empreendedora e continua hoje com a força de seus filhos, que decidiram seguir em frente.”</p>
            </div>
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
          Seja como cliente ou como parceiro afiliado, a Onbio oferece o suporte que você precisa para crescer.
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
