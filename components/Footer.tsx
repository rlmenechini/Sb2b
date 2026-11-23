import React from 'react';
import { Instagram, ShieldCheck, Truck, CreditCard, RefreshCcw, Lock, AlertTriangle, Mail, Info, Phone, MessageCircle } from 'lucide-react';

interface FooterProps {
  onViewChange: (view: any) => void;
  logo?: string;
}

const Footer: React.FC<FooterProps> = ({ onViewChange, logo }) => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-[#2B0D65] text-slate-300 pt-10 pb-6 border-t border-white/10">
      <div className="container mx-auto px-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-8">
          {/* Coluna 1: Logo e Social */}
          <div className="space-y-4">
            <a
              href="/"
              onClick={(e) => { e.preventDefault(); window.scrollTo(0, 0); onViewChange('home-comercial'); }}
              className="flex items-center mb-2"
              aria-label="Página Inicial Onbio"
            >
              {logo && !logo.includes('placeholder') && !logo.includes('logotipo_onbio') && !logo.toLowerCase().endsWith('.jpg') ? (
                <img src={logo} alt="Onbio Logo" className="h-10 brightness-0 invert opacity-80" />
              ) : (
                <img src="/onbio-logo-white.png" alt="Onbio Logo" className="h-10 opacity-90 hover:opacity-100 transition-opacity" />
              )}
            </a>
            <p className="text-sm text-slate-400 font-medium leading-relaxed">
              Transformando ambientes através de soluções ecológicas concentradas, alto rendimento e respeito à natureza.
            </p>
            <div className="flex items-center gap-3">
              <a
                href="https://www.instagram.com/onbio.eco"
                target="_blank"
                rel="noopener noreferrer"
                className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center hover:bg-[#1E0B36] hover:text-white transition-all group"
                aria-label="Instagram Oficial Onbio"
              >
                <Instagram size={20} className="group-hover:scale-110 transition-transform text-pink-400" />
              </a>
              <a
                href="https://wa.me/5511956804080"
                target="_blank"
                rel="noopener noreferrer"
                className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center hover:bg-[#1E0B36] hover:text-white transition-all group"
                aria-label="WhatsApp Oficial Onbio"
              >
                <MessageCircle size={20} className="group-hover:scale-110 transition-transform text-emerald-400" />
              </a>
            </div>
          </div>

          {/* Coluna 2: Institucional */}
          <div className="space-y-4">
            <h4 className="text-white font-black uppercase text-xs tracking-widest">Institucional</h4>
            <ul className="space-y-3 text-sm font-medium">
              <li>
                <a
                  href="/?view=about"
                  onClick={(e) => { e.preventDefault(); onViewChange('about'); }}
                  className="hover:text-white transition-colors flex items-center gap-2"
                >
                  Conheça a Onbio
                </a>
              </li>
              <li>
                <a
                  href="/?view=contact"
                  onClick={(e) => { e.preventDefault(); onViewChange('contact'); }}
                  className="hover:text-white transition-colors"
                >
                  Fale Conosco
                </a>
              </li>
              <li>
                <a
                  href="/?view=pre-cadastro"
                  onClick={(e) => { e.preventDefault(); onViewChange('pre-cadastro'); }}
                  className="hover:text-white transition-colors"
                >
                  Seja um Afiliado / Consultor
                </a>
              </li>
              <li className="flex items-center gap-2 text-slate-400 text-xs mt-3">
                <Mail size={14} className="text-emerald-400" /> contato@onbio.eco.br
              </li>
              <li className="flex items-center gap-2 text-slate-400 text-xs">
                <Phone size={14} className="text-emerald-400" /> (11) 95680-4080
              </li>
            </ul>
          </div>

          {/* Coluna 3: Ajuda e Suporte */}
          <div className="space-y-4">
            <h4 className="text-white font-black uppercase text-xs tracking-widest">Ajuda e Suporte</h4>
            <ul className="space-y-3 text-sm font-medium">
              <li>
                <a
                  href="/?view=payment"
                  onClick={(e) => { e.preventDefault(); onViewChange('payment'); }}
                  className="hover:text-white transition-colors"
                >
                  Formas de Pagamento
                </a>
              </li>
              <li>
                <a
                  href="/?view=shipping"
                  onClick={(e) => { e.preventDefault(); onViewChange('shipping'); }}
                  className="hover:text-white transition-colors"
                >
                  Política de Envio e Entregas
                </a>
              </li>
              <li>
                <a
                  href="/?view=returns"
                  onClick={(e) => { e.preventDefault(); onViewChange('returns'); }}
                  className="hover:text-white transition-colors"
                >
                  Trocas, Devoluções e Cancelamentos
                </a>
              </li>
            </ul>
          </div>

          {/* Coluna 4: Segurança e Legal */}
          <div className="space-y-4">
            <h4 className="text-white font-black uppercase text-xs tracking-widest">Segurança e Privacidade</h4>
            <ul className="space-y-3 text-sm font-medium">
              <li className="flex items-center gap-2">
                <ShieldCheck size={14} className="text-emerald-500" />
                <a
                  href="/?view=security"
                  onClick={(e) => { e.preventDefault(); onViewChange('security'); }}
                  className="hover:text-white transition-colors"
                >
                  Segurança do Site
                </a>
              </li>
              <li>
                <a
                  href="/?view=security"
                  onClick={(e) => { e.preventDefault(); onViewChange('security'); }}
                  className="hover:text-white transition-colors"
                >
                  Política de Privacidade e Cookies
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Dados Legais da Empresa (Decreto 7.962/2013 e E-E-A-T do Google) */}
        <div className="pt-6 pb-4 border-t border-white/10 text-xs text-slate-400 flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
          <div>
            <p className="font-semibold text-slate-200">
              Onbio Dimpack Industria e Comercio de Produtos Ecoeficientes LTDA
            </p>
            <p className="text-[11px] text-slate-400">
              CNPJ: 10.747.518/0001-47 • Guarulhos / SP • WhatsApp / Atendimento: (11) 95680-4080
            </p>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5"><ShieldCheck size={14} className="text-emerald-400" /> Registro Anvisa</span>
            <span className="flex items-center gap-1.5"><Lock size={14} className="text-emerald-400" /> SSL 256-bit</span>
          </div>
        </div>

        {/* Selos e Rodapé Final */}
        <div className="pt-4 border-t border-white/10 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex flex-wrap justify-center gap-4 text-slate-400">
            <div className="flex items-center gap-2 border border-white/10 px-3 py-1.5 rounded-lg text-xs">
              <CreditCard size={16} />
              <span className="text-[10px] font-black uppercase tracking-widest">Pagamento Seguro</span>
            </div>
            <div className="flex items-center gap-2 border border-white/10 px-3 py-1.5 rounded-lg text-xs">
              <Lock size={16} />
              <span className="text-[10px] font-black uppercase tracking-widest">SSL Protegido</span>
            </div>
          </div>
          <div className="text-center md:text-right flex flex-col md:flex-row items-center md:justify-end gap-3 md:gap-5">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">
              © {currentYear} Onbio. Todos os direitos reservados.
            </p>
            <div className="hidden md:block w-px h-6 bg-white/10"></div>
            <div className="flex items-center gap-3 opacity-90 hover:opacity-100 transition-opacity">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest hidden lg:inline">
                Desenvolvido por MeneTech Solutions
              </span>
              <img src="/menetech-logo.png" alt="MeneTech Smart Software Solutions" className="h-12 md:h-16 object-contain" />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
