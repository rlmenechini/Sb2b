
import React from 'react';
// Added Settings2 and Briefcase to imports to fix "Cannot find name" errors on lines 98 and 107
import { ShieldCheck, ArrowLeft, Lock, FileText, Users, Eye, ShieldAlert, Settings2, Briefcase } from 'lucide-react';

interface SecurityViewProps {
  onBack: () => void;
}

const SecurityView: React.FC<SecurityViewProps> = ({ onBack }) => {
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
          <div className="w-20 h-20 bg-emerald-50 text-emerald-600 rounded-3xl flex items-center justify-center mx-auto shadow-inner border border-emerald-100">
            <ShieldCheck size={40} />
          </div>
          <h1 className="text-4xl font-black text-slate-900 tracking-tighter italic uppercase">Segurança e Privacidade de Dados</h1>
          <div className="h-1 w-20 bg-emerald-500 mx-auto rounded-full"></div>
        </header>

        <section className="space-y-6">
          <div className="flex items-center gap-3 text-[#002b5c]">
            <FileText size={24} />
            <h2 className="text-xl font-black italic tracking-tight">1. Escopo</h2>
          </div>
          <p className="text-slate-600 font-medium leading-relaxed">
            A Onbio Dimpack Indústria e Comércio de Produtos Ecoeficientes Ltda (“Controladora”) valoriza a proteção dos dados pessoais e está comprometida em garantir a privacidade e a segurança das informações de todos os usuários, clientes e visitantes de suas plataformas.
          </p>
          <p className="text-slate-600 font-medium leading-relaxed">
            Nossa atuação é pautada pela transparência, ética e responsabilidade. Por isso, disponibilizamos esta Política de Privacidade (“Política”), que tem como objetivo explicar de forma clara como os dados pessoais são coletados, utilizados, armazenados e tratados em nossas operações.
          </p>
          <p className="text-slate-600 font-medium leading-relaxed">
            Toda a presente Política está em conformidade com a Lei nº 13.709/2018 – Lei Geral de Proteção de Dados Pessoais (LGPD), observando rigorosamente seus princípios, fundamentos e diretrizes, a fim de assegurar o tratamento adequado e seguro das informações.
          </p>
        </section>

        <section className="space-y-8">
          <div className="flex items-center gap-3 text-[#002b5c]">
            <Users size={24} />
            <h2 className="text-xl font-black italic tracking-tight">2. Dados pessoais coletados e suas finalidades</h2>
          </div>

          <div className="bg-slate-50 p-8 rounded-[2rem] border border-slate-100 space-y-4">
            <h3 className="font-black text-[#002b5c] text-sm uppercase tracking-widest">Clientes e Usuários Cadastrados</h3>
            <div className="space-y-2">
              <p className="text-xs font-black text-slate-400 uppercase">Dados coletados:</p>
              <p className="text-sm text-slate-700 font-bold">Nome completo, CPF, RG, gênero, data de nascimento, e-mail, telefone, endereço, informações de pagamento e cookies (quando autorizados).</p>
            </div>
            <div className="space-y-2 pt-2">
              <p className="text-xs font-black text-slate-400 uppercase">Finalidades:</p>
              <ul className="list-disc list-inside text-sm text-slate-600 font-medium space-y-1 ml-2">
                <li>Viabilizar o acesso aos produtos e serviços oferecidos pela Onbio Dimpack;</li>
                <li>Processar pedidos, entregas e faturamentos;</li>
                <li>Gerenciar cobranças e obrigações contratuais;</li>
                <li>Manter contato com o usuário;</li>
                <li>Enviar comunicações institucionais, ofertas, promoções e newsletters, mediante consentimento do titular.</li>
              </ul>
            </div>
          </div>

          <div className="bg-slate-50 p-8 rounded-[2rem] border border-slate-100 space-y-4">
            <h3 className="font-black text-[#002b5c] text-sm uppercase tracking-widest">Visitantes do site</h3>
            <div className="space-y-2">
              <p className="text-xs font-black text-slate-400 uppercase">Dados coletados:</p>
              <p className="text-sm text-slate-700 font-bold">Endereço de IP, cookies e demais informações de navegação.</p>
            </div>
            <div className="space-y-2 pt-2">
              <p className="text-xs font-black text-slate-400 uppercase">Finalidades:</p>
              <ul className="list-disc list-inside text-sm text-slate-600 font-medium space-y-1 ml-2">
                <li>Garantir a segurança do ambiente digital;</li>
                <li>Prevenir fraudes e acessos indevidos;</li>
                <li>Aprimorar a experiência do usuário;</li>
                <li>Otimizar funcionalidades, conteúdos e comunicações;</li>
                <li>Enviar campanhas e informativos, quando autorizado pelo usuário.</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="space-y-6">
          <div className="flex items-center gap-3 text-[#002b5c]">
            <ShieldAlert size={24} />
            <h2 className="text-xl font-black italic tracking-tight">3. Compartilhamento e tratamento de dados pessoais</h2>
          </div>
          <p className="text-slate-600 font-medium leading-relaxed">
            A Onbio Dimpack adota práticas rigorosas de segurança e confidencialidade. O acesso aos dados pessoais é restrito apenas a parceiros e prestadores de serviços devidamente autorizados, sempre na medida necessária para o cumprimento de suas finalidades.
          </p>
          <div className="grid grid-cols-1 gap-6 pt-4">
            <div className="flex gap-4">
              <div className="w-10 h-10 bg-blue-50 text-[#002b5c] rounded-xl flex items-center justify-center shrink-0">
                <Settings2 size={20} />
              </div>
              <div>
                <h4 className="font-black text-slate-900 text-sm uppercase tracking-widest mb-1">Provedores técnicos</h4>
                <p className="text-sm text-slate-500 font-medium">Empresas responsáveis por serviços de hospedagem, armazenamento de dados, infraestrutura tecnológica, redes de telecomunicações, manutenção de sistemas e segurança da informação.</p>
              </div>
            </div>
            <div className="flex gap-4">
              <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center shrink-0">
                <Briefcase size={20} />
              </div>
              <div>
                <h4 className="font-black text-slate-900 text-sm uppercase tracking-widest mb-1">Parceiros comerciais</h4>
                <p className="text-sm text-slate-500 font-medium">Afiliados, representantes, distribuidores, influenciadores e demais colaboradores envolvidos na execução das atividades e operações da Onbio Dimpack.</p>
              </div>
            </div>
            <div className="flex gap-4">
              <div className="w-10 h-10 bg-red-50 text-red-600 rounded-xl flex items-center justify-center shrink-0">
                <Lock size={20} />
              </div>
              <div>
                <h4 className="font-black text-slate-900 text-sm uppercase tracking-widest mb-1">Autoridades legais</h4>
                <p className="text-sm text-slate-500 font-medium">Órgãos administrativos, regulatórios ou judiciais, sempre que o compartilhamento for exigido por lei, regulamentação ou determinação oficial.</p>
              </div>
            </div>
          </div>
        </section>

        <footer className="pt-10 border-t border-slate-100 text-center">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Última atualização: Março de 2024</p>
        </footer>
      </div>
    </div>
  );
};

export default SecurityView;
