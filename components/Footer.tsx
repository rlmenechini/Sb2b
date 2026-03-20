
import React from 'react';
import { Instagram, ShieldCheck, Truck, CreditCard, RefreshCcw, Lock, AlertTriangle, Mail, Info } from 'lucide-react';

interface FooterProps {
  onViewChange: (view: any) => void;
  logo?: string;
}

const Footer: React.FC<FooterProps> = ({ onViewChange, logo }) => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-slate-900 text-slate-300 pt-20 pb-10 border-t border-slate-800">
      <div className="container mx-auto px-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12 mb-16">
          {/* Coluna 1: Logo e Social */}
          <div className="space-y-6">
            <button
              onClick={() => { window.scrollTo(0, 0); onViewChange('store'); }}
              className="flex items-center mb-4"
            >
              {logo && !logo.includes('placeholder') && !logo.includes('logotipo_onbio') && !logo.toLowerCase().endsWith('.jpg') ? (
                <img src={logo} alt="Onbio Logo" className="h-10 brightness-0 invert opacity-80" />
              ) : (
                <img src="/onbio-logo-white.png" alt="Onbio Logo" className="h-10 opacity-90 hover:opacity-100 transition-opacity" />
              )}
            </button>
            <p className="text-sm text-slate-400 font-medium leading-relaxed">
              Transformando ambientes através de experiências sensoriais únicas e soluções tecnológicas de limpeza.
            </p>
            <div className="flex gap-4">
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noopener noreferrer"
                className="w-10 h-10 bg-slate-800 rounded-xl flex items-center justify-center hover:bg-[#002b5c] hover:text-white transition-all group"
              >
                <Instagram size={20} className="group-hover:scale-110 transition-transform" />
              </a>
            </div>
          </div>

          {/* Coluna 2: Institucional */}
          <div className="space-y-6">
            <h4 className="text-white font-black uppercase text-xs tracking-widest">Institucional</h4>
            <ul className="space-y-3 text-sm font-medium">
              <li>
                <button onClick={() => onViewChange('about')} className="hover:text-white transition-colors flex items-center gap-2">
                  Conheça Onbio
                </button>
              </li>
              <li>
                <button
                  onClick={() => onViewChange('contact')}
                  className="hover:text-white transition-colors"
                >
                  Fale Conosco
                </button>
              </li>
              <li className="flex items-center gap-2 text-slate-500 mt-4">
                <Mail size={14} /> contato@onbio.eco.br
              </li>
            </ul>
          </div>

          {/* Coluna 3: Ajuda e Suporte */}
          <div className="space-y-6">
            <h4 className="text-white font-black uppercase text-xs tracking-widest">Ajuda e Suporte</h4>
            <ul className="space-y-3 text-sm font-medium">
              <li><button onClick={() => onViewChange('payment')} className="hover:text-white transition-colors">Formas de Pagamento</button></li>
              <li><button onClick={() => onViewChange('shipping')} className="hover:text-white transition-colors">Política de Envio e Entregas</button></li>
              <li><button onClick={() => onViewChange('returns')} className="hover:text-white transition-colors">Trocas, Devoluções e Cancelamentos</button></li>
            </ul>
          </div>

          {/* Coluna 4: Segurança e Legal */}
          <div className="space-y-6">
            <h4 className="text-white font-black uppercase text-xs tracking-widest">Segurança e Privacidade</h4>
            <ul className="space-y-3 text-sm font-medium">
              <li className="flex items-center gap-2">
                <ShieldCheck size={14} className="text-emerald-500" />
                <button onClick={() => onViewChange('security')} className="hover:text-white transition-colors">Segurança do Site</button>
              </li>
              <li><button onClick={() => onViewChange('security')} className="hover:text-white transition-colors">Política de Privacidade e Cookies</button></li>
              <li className="flex items-center gap-2">
                <AlertTriangle size={14} className="text-amber-500" />
                <button className="hover:text-white transition-colors">Aviso de Fraudes</button>
              </li>
            </ul>
          </div>
        </div>

        {/* Selos e Rodapé Final */}
        <div className="pt-10 border-t border-slate-800 flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex flex-wrap justify-center gap-6 opacity-40 grayscale hover:grayscale-0 transition-all">
            <div className="flex items-center gap-2 border border-slate-700 px-3 py-1.5 rounded-lg">
              <CreditCard size={18} />
              <span className="text-[10px] font-black uppercase tracking-widest">Pagamento Seguro</span>
            </div>
            <div className="flex items-center gap-2 border border-slate-700 px-3 py-1.5 rounded-lg">
              <Lock size={18} />
              <span className="text-[10px] font-black uppercase tracking-widest">SSL Protegido</span>
            </div>
          </div>
          <div className="text-center md:text-right flex flex-col md:flex-row items-center md:justify-end gap-3 md:gap-5">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">
              © {currentYear} Onbio Tecnologia em Limpeza. Todos os direitos reservados.
            </p>
            <div className="hidden md:block w-px h-6 bg-slate-700"></div>
            <div className="flex items-center gap-3 opacity-90 hover:opacity-100 transition-opacity">
              <span className="text-[10px] font-bold text-slate-100 uppercase tracking-widest hidden lg:inline">
                Desenvolvido por MeneTech Solutions
              </span>
              <img src="/menetech-logo.png" alt="MeneTech Smart Software Solutions" className="h-16 md:h-20 object-contain" />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
