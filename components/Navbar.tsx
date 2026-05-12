import React, { useState } from 'react';
import { User, UserRole, Category } from '../types';
import { ShoppingCart, User as UserIcon, LogOut, LayoutDashboard, Store, Settings, Menu, X, Package, Link2, ChevronRight, Home, Info, Tag, ChevronDown, List, Sparkles } from 'lucide-react';

interface NavbarProps {
  currentUser: User | null;
  activeAffiliate: User | null;
  cartCount: number;
  onViewChange: (view: any) => void;
  onLogin: (role: UserRole) => void;
  onLogout: () => void;
  onSimulateAffiliate?: (code: string) => void;
  logo?: string;
  categories: Category[];
  onSelectCategory: (id: string | null) => void;
  onClearAffiliate: () => void;
}

const Navbar: React.FC<NavbarProps> = ({
  currentUser, activeAffiliate, cartCount, onViewChange, onLogin, onLogout, onSimulateAffiliate, onClearAffiliate, logo, categories, onSelectCategory
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showCategoriesMenu, setShowCategoriesMenu] = useState(false);
  const [simCode, setSimCode] = useState('');

  const handleSimulate = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSimulateAffiliate && simCode) {
      onSimulateAffiliate(simCode);
      setSimCode('');
    }
  };

  const handleProfileClick = () => {
    if (!currentUser) return;
    if (currentUser.role === UserRole.CUSTOMER) {
      onViewChange('customer-dashboard');
    } else if (currentUser.role === UserRole.AFFILIATE || currentUser.role === UserRole.MANAGER) {
      onViewChange('dashboard');
    } else if (currentUser.role === UserRole.ADMIN) {
      onViewChange('admin');
    }
  };

  const handleCategorySelect = (id: string | null) => {
    onSelectCategory(id);
    setShowCategoriesMenu(false);
  };

  return (
    <nav className="bg-white border-b border-slate-200 sticky top-0 z-50">
      {activeAffiliate && (
        <div className="bg-gradient-to-r from-[#001f42] via-[#002b5c] to-[#001f42] text-white py-2.5 px-4 text-[10px] sm:text-xs font-black uppercase tracking-[0.15em] flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-6 animate-in fade-in slide-in-from-top-2 duration-500 shadow-inner border-b border-white/5 relative overflow-hidden">
          <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')] opacity-5 pointer-events-none"></div>
          <div className="flex items-center gap-2 relative z-10">
            <Link2 size={14} className="text-blue-300" />
            {activeAffiliate.id === currentUser?.id ? (
              <span>Seu <span className="text-blue-300">benefício de parceiro</span> está ativo:</span>
            ) : (
              <span>Você está comprando com <span className="text-blue-300">indicação especial</span> de:</span>
            )}
            <span className="bg-white/10 px-3 py-1 rounded-lg border border-white/10 shadow-sm ml-1 text-white/90">
              {activeAffiliate.name}
            </span>
          </div>
          <div className="h-4 w-px bg-white/10 hidden sm:block relative z-10"></div>
          <div className="flex items-center gap-2 text-emerald-400 font-black relative z-10">
            <Sparkles size={14} className="animate-pulse" />
            <span className="animate-pulse">
              Descontos de {currentUser?.role === 'MANAGER' ? 'Gestor' : 'Afiliado'} Ativados em várias categorias!
            </span>
          </div>

          <button
            onClick={onClearAffiliate}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-white/40 hover:text-white transition-colors p-1 z-20"
            title="Remover indicação"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="container mx-auto px-4">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center gap-10">
            <button
              onClick={() => { onSelectCategory(null); onViewChange('store'); }}
              className="flex items-center"
            >
              {logo && !logo.includes('placeholder') ? (
                <img src={logo} alt="Onbio Logo" className="h-10 md:h-12 w-auto object-contain" />
              ) : (
                <div className="flex flex-col items-start">
                  <span className="text-3xl font-black text-[#002b5c] italic tracking-tighter leading-none">Onbio</span>
                </div>
              )}
            </button>
            <div className="hidden lg:flex items-center gap-8">
              <button
                onClick={() => { onSelectCategory(null); onViewChange('store'); }}
                className="text-slate-600 hover:text-[#002b5c] font-black text-sm flex items-center gap-1.5 transition-all tracking-tight uppercase"
              >
                <Home size={18} /> Loja
              </button>

              <div className="relative">
                <button
                  onMouseEnter={() => setShowCategoriesMenu(true)}
                  onClick={() => setShowCategoriesMenu(!showCategoriesMenu)}
                  className="text-slate-600 hover:text-[#002b5c] font-black text-sm flex items-center gap-1.5 transition-all tracking-tight uppercase"
                >
                  <List size={18} /> Categorias <ChevronDown size={14} className={`transition-transform duration-200 ${showCategoriesMenu ? 'rotate-180' : ''}`} />
                </button>
                {showCategoriesMenu && (
                  <div
                    className="absolute left-0 mt-3 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl py-3 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200"
                    onMouseLeave={() => setShowCategoriesMenu(false)}
                  >
                    <button
                      onClick={() => handleCategorySelect(null)}
                      className="w-full text-left px-5 py-3 text-sm text-slate-700 hover:bg-slate-50 font-black uppercase tracking-widest border-b border-slate-50 transition-colors"
                    >
                      Todos os Produtos
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        onClick={() => handleCategorySelect(cat.id)}
                        className="w-full text-left px-5 py-3 text-sm text-slate-700 hover:bg-slate-50 font-black uppercase tracking-widest transition-colors flex items-center justify-between group"
                      >
                        {cat.name}
                        <ChevronRight size={14} className="text-slate-300 group-hover:text-[#002b5c] transition-colors" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                onClick={() => onViewChange('about')}
                className="text-slate-600 hover:text-[#002b5c] font-black text-sm flex items-center gap-1.5 transition-all tracking-tight uppercase"
              >
                <Info size={18} /> Sobre
              </button>

              <div className="h-6 w-px bg-slate-200 my-auto mx-2"></div>

              {currentUser?.role === UserRole.ADMIN && (
                <button onClick={() => onViewChange('admin')} className="text-slate-600 hover:text-blue-600 font-bold text-sm flex items-center gap-1.5 transition-all">
                  <Settings size={18} /> Admin
                </button>
              )}
              {(currentUser?.role === UserRole.AFFILIATE || currentUser?.role === UserRole.MANAGER) && (
                <button onClick={() => onViewChange('dashboard')} className="text-slate-600 hover:text-blue-600 font-bold text-sm flex items-center gap-1.5 transition-all">
                  <LayoutDashboard size={18} /> Painel
                </button>
              )}
              {currentUser?.role === UserRole.CUSTOMER && (
                <button onClick={() => onViewChange('customer-dashboard')} className="text-slate-600 hover:text-blue-600 font-bold text-sm flex items-center gap-1.5 transition-all">
                  <Package size={18} /> Meus Pedidos
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Campo Cód. Afiliado Estilizado conforme Imagem */}
            <form onSubmit={handleSimulate} className="hidden xl:flex items-center bg-white border border-slate-200 rounded-full overflow-hidden shadow-sm hover:border-slate-300 transition-all">
              <input
                type="text"
                placeholder="CÓD. AFILIADO"
                value={simCode}
                onChange={(e) => setSimCode(e.target.value.toUpperCase())}
                className="bg-transparent text-[10px] font-black text-slate-500 placeholder:text-slate-300 px-5 py-2.5 w-32 outline-none tracking-widest"
              />
              <button
                type="submit"
                className="bg-slate-50 px-3.5 py-2.5 border-l border-slate-100 hover:bg-[#002b5c] hover:text-white transition-all text-slate-400"
              >
                <ChevronRight size={16} strokeWidth={3} />
              </button>
            </form>

            <button
              onClick={() => onViewChange('checkout')}
              className="relative p-2.5 text-slate-600 hover:text-[#002b5c] transition-colors"
            >
              <ShoppingCart size={22} />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-600 text-white text-[10px] font-black w-5 h-5 flex items-center justify-center rounded-full shadow-lg border-2 border-white">
                  {cartCount}
                </span>
              )}
            </button>

            <div className="relative">
              {currentUser ? (
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleProfileClick}
                    className="text-sm font-black text-[#002b5c] hover:underline underline-offset-4 decoration-2 transition-all truncate max-w-[100px] sm:max-w-none"
                  >
                    {currentUser.name.split(' ')[0]}
                  </button>
                  <button onClick={onLogout} className="p-2 text-slate-400 hover:text-red-600 transition-colors">
                    <LogOut size={20} />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => onViewChange('login')}
                  className="flex items-center gap-2 bg-[#002b5c] text-white px-5 py-2.5 rounded-xl text-sm font-bold transition-all hover:brightness-110 shadow-lg shadow-blue-900/10"
                >
                  <UserIcon size={18} /> Entrar
                </button>
              )}
            </div>

            <button className="lg:hidden p-2 text-slate-600" onClick={() => setIsOpen(!isOpen)}>
              {isOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;