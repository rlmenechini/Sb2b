import React, { useState } from 'react';
import { User, UserRole, Category } from '../types';
import { ShoppingBag, User as UserIcon, LogOut, LayoutDashboard, Settings, Menu, X, Package, Link2, ChevronRight, Home, Info, ChevronDown, List, Sparkles, Search, MapPin, UserPlus, Mail, Building2 } from 'lucide-react';

interface NavbarProps {
  currentUser: User | null;
  activeAffiliate: User | null;
  cartCount: number;
  onViewChange: (view: any) => void;
  onLogin: (role: UserRole) => void;
  onLogout: () => void;
  onSimulateAffiliate?: (code: string) => void;
  logo?: string;
  brandName?: string;
  categories: Category[];
  onSelectCategory: (id: string | null) => void;
  onClearAffiliate: () => void;
  currentView?: string;
  onOpenCart?: () => void;
}

const Navbar: React.FC<NavbarProps> = ({
  currentUser, activeAffiliate, cartCount, onViewChange, onLogin, onLogout, onSimulateAffiliate, onClearAffiliate, logo, brandName, categories, onSelectCategory, currentView, onOpenCart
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
    } else if (
      currentUser.role === UserRole.AFFILIATE ||
      currentUser.role === UserRole.MANAGER
    ) {
      onViewChange('dashboard');
    } else if (currentUser.role === UserRole.SUPER_ADMIN) {
      onViewChange('super-admin');
    } else if (currentUser.role === UserRole.ADMIN) {
      onViewChange('admin');
    }
  };

  const handleCategorySelect = (id: string | null) => {
    onSelectCategory(id);
    setShowCategoriesMenu(false);
  };

  const isStoreActive = currentView === 'store' || currentView === 'home-comercial' || currentView === 'product-detail';
  const isAboutActive = currentView === 'about';
  const isAdminActive = currentView === 'admin';
  const isDashboardActive = currentView === 'dashboard';
  const isCustomerDashboardActive = currentView === 'customer-dashboard';

  const linkClass = (isActive: boolean) => `
    h-full flex items-center gap-1 transition-all text-[11px] xl:text-[13px] font-semibold whitespace-nowrap shrink-0 border-b-2 px-0.5 pb-0.5
    ${isActive
      ? 'text-black border-black font-bold'
      : 'text-black/80 hover:text-black border-transparent hover:border-black/30'
    }
  `;

  return (
    <nav className="bg-white/80 backdrop-blur-md border-b border-slate-100 sticky top-0 z-50 transition-all">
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

      <div className="max-w-[1440px] mx-auto px-3 sm:px-5">
        <div className="flex justify-between items-center h-24 gap-3">
          <div className="flex items-center gap-4 xl:gap-6 h-full min-w-0">
            <a
              href="/"
              onClick={(e) => { e.preventDefault(); onSelectCategory(null); onViewChange('home-comercial'); }}
              className="flex items-center shrink-0 h-full"
              aria-label="Página Inicial"
            >
              {logo && !logo.includes('placeholder') ? (
                <img src={logo} alt={brandName || 'Logotipo'} className="h-[80px] sm:h-[88px] md:h-[96px] w-auto max-w-[280px] object-contain" />
              ) : (
                <div className="flex flex-col items-start">
                  <span className="text-lg xl:text-xl font-black text-black italic tracking-tighter leading-none whitespace-nowrap">{brandName || 'SB2B'}</span>
                </div>
              )}
            </a>
            <div className="hidden lg:flex items-center gap-2.5 xl:gap-5 h-full">
              <a
                href="/"
                onClick={(e) => { e.preventDefault(); onSelectCategory(null); onViewChange('home-comercial'); }}
                className={linkClass(isStoreActive)}
              >
                <Home size={14} className="shrink-0" /> Início
              </a>

              <div className="relative h-full flex items-center shrink-0">
                <button
                  type="button"
                  onMouseEnter={() => setShowCategoriesMenu(true)}
                  onClick={() => setShowCategoriesMenu(!showCategoriesMenu)}
                  className={linkClass(showCategoriesMenu)}
                  aria-expanded={showCategoriesMenu}
                  aria-haspopup="true"
                >
                  <List size={14} className="shrink-0" /> Linha de Produtos <ChevronDown size={12} className={`shrink-0 transition-transform duration-200 ${showCategoriesMenu ? 'rotate-180' : ''}`} />
                </button>
                {showCategoriesMenu && (
                  <div
                    className="absolute left-0 top-full mt-1 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl py-3 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200"
                    onMouseLeave={() => setShowCategoriesMenu(false)}
                  >
                    {categories.filter(cat => cat.is_enabled !== false).map((cat) => (
                      <a
                        key={cat.id}
                        href={`/?view=store&cat=${cat.id}`}
                        onClick={(e) => { e.preventDefault(); handleCategorySelect(cat.id); }}
                        className="w-full text-left px-5 py-3 text-sm text-slate-700 hover:bg-slate-50 font-medium transition-colors flex items-center justify-between group"
                      >
                        {cat.name}
                        <ChevronRight size={14} className="text-slate-300 group-hover:text-[#4f46e5] transition-colors" />
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <a
                href="/#onde-usar"
                onClick={(e) => {
                  e.preventDefault();
                  onSelectCategory(null);
                  onViewChange('home-comercial');
                  setTimeout(() => {
                    document.getElementById('onde-usar')?.scrollIntoView({ behavior: 'smooth' });
                  }, 100);
                }}
                className={linkClass(false)}
              >
                <MapPin size={14} className="shrink-0" /> Onde Usar
              </a>

              <a
                href="/#seja-afiliado"
                onClick={(e) => {
                  e.preventDefault();
                  onSelectCategory(null);
                  onViewChange('home-comercial');
                  setTimeout(() => {
                    document.getElementById('seja-afiliado')?.scrollIntoView({ behavior: 'smooth' });
                  }, 100);
                }}
                className={linkClass(false)}
              >
                <UserPlus size={14} className="shrink-0" /> Seja um afiliado
              </a>

              <a
                href="/?view=about"
                onClick={(e) => { e.preventDefault(); onViewChange('about'); }}
                className={linkClass(isAboutActive)}
              >
                <Info size={14} className="shrink-0" /> Sobre nós
              </a>

              <a
                href="/?view=contact"
                onClick={(e) => { e.preventDefault(); onViewChange('contact'); }}
                className={linkClass(currentView === 'contact')}
              >
                <Mail size={14} className="shrink-0" /> Contato
              </a>

            </div>
          </div>

          <div className="flex items-center gap-1.5 xl:gap-2.5 shrink-0 pl-2">
            {/* Search Icon */}
            <button
              onClick={() => { onSelectCategory(null); onViewChange('store'); }}
              className="p-1.5 text-black hover:opacity-70 transition-opacity"
              title="Buscar"
              aria-label="Buscar produtos"
            >
              <Search size={19} />
            </button>

            {/* Atalho rápido para SUPER_ADMIN: Gestão de Clientes */}
            {currentUser?.role === UserRole.SUPER_ADMIN && (
              <div className="hidden sm:flex items-center gap-1">
                <button
                  onClick={() => onViewChange('super-admin')}
                  className={`inline-flex items-center gap-1 px-2 xl:px-2.5 py-1.5 rounded-xl text-[10px] xl:text-[11px] font-black uppercase tracking-wider whitespace-nowrap transition-all border ${
                    currentView === 'super-admin'
                      ? 'bg-[#1d1d1f] text-emerald-400 border-neutral-800 shadow-sm'
                      : 'bg-slate-100 text-black border-slate-200 hover:bg-slate-200'
                  }`}
                  title="Gestão de Clientes Multi-Tenant"
                >
                  <Building2 size={12} /> Clientes
                </button>
                <button
                  onClick={() => onViewChange('admin')}
                  className={`inline-flex items-center gap-1 px-2 xl:px-2.5 py-1.5 rounded-xl text-[10px] xl:text-[11px] font-black uppercase tracking-wider whitespace-nowrap transition-all border ${
                    currentView === 'admin'
                      ? 'bg-[#1d1d1f] text-white border-[#1d1d1f] shadow-sm'
                      : 'bg-slate-50 text-black border-slate-200 hover:bg-slate-100'
                  }`}
                  title="Painel Admin do Tenant Atual"
                >
                  <Settings size={12} /> Admin
                </button>
              </div>
            )}

            {/* Profile Icon */}
            <div className="relative">
              {currentUser ? (
                <div className="flex items-center gap-1">
                  <button
                    onClick={handleProfileClick}
                    className="p-1.5 text-black hover:opacity-70 transition-opacity flex items-center"
                    title={currentUser.name}
                    aria-label={`Perfil de ${currentUser.name}`}
                  >
                    <UserIcon size={19} />
                  </button>
                  <button onClick={onLogout} className="p-1.5 text-slate-400 hover:text-red-600 transition-colors" title="Sair" aria-label="Sair da conta">
                    <LogOut size={17} />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => onViewChange('login')}
                  className="p-1.5 text-black hover:opacity-70 transition-opacity"
                  title="Entrar"
                  aria-label="Acessar conta"
                >
                  <UserIcon size={19} />
                </button>
              )}
            </div>

            {/* Shopping Bag Icon */}
            <button
              onClick={() => {
                if (onOpenCart) {
                  onOpenCart();
                } else {
                  onViewChange('checkout');
                }
              }}
              className="relative p-1.5 text-black hover:opacity-70 transition-opacity"
              title="Sacola de Compras"
              aria-label={`Sacola de Compras com ${cartCount} itens`}
            >
              <ShoppingBag size={19} />
              {cartCount > 0 && (
                <span className="absolute top-1 right-1 bg-red-600 text-white text-[10px] font-black w-4.5 h-4.5 flex items-center justify-center rounded-full shadow-lg border border-white">
                  {cartCount}
                </span>
              )}
            </button>

            <button 
              className="lg:hidden p-2 text-[#1e1b4b]" 
              onClick={() => setIsOpen(!isOpen)}
              aria-label={isOpen ? "Fechar menu" : "Abrir menu"}
            >
              {isOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>
      </div>
      {/* Mobile Menu Drawer */}
      {isOpen && (
        <div className="lg:hidden border-t border-slate-100 bg-white/95 backdrop-blur-md py-4 px-6 space-y-3 animate-in slide-in-from-top-4 duration-200">
          <a
            href="/"
            onClick={(e) => { e.preventDefault(); setIsOpen(false); onSelectCategory(null); onViewChange('home-comercial'); }}
            className="w-full text-left py-2 font-semibold text-[#1e1b4b] hover:text-[#4f46e5] flex items-center gap-2"
          >
            <Home size={18} /> Início
          </a>
          <div className="space-y-1">
            <span className="text-[11px] font-bold text-slate-400 tracking-wider uppercase block pb-1">Linha de Produtos</span>
            {categories.filter(cat => cat.is_enabled !== false).map((cat) => (
              <a
                key={cat.id}
                href={`/?view=store&cat=${cat.id}`}
                onClick={(e) => { e.preventDefault(); setIsOpen(false); handleCategorySelect(cat.id); }}
                className="w-full text-left py-1.5 pl-4 text-sm font-medium text-slate-600 hover:text-[#4f46e5] flex items-center justify-between"
              >
                {cat.name}
              </a>
            ))}
          </div>
          <a
            href="/#onde-usar"
            onClick={(e) => {
              e.preventDefault();
              setIsOpen(false);
              onSelectCategory(null);
              onViewChange('home-comercial');
              setTimeout(() => {
                document.getElementById('onde-usar')?.scrollIntoView({ behavior: 'smooth' });
              }, 100);
            }}
            className="w-full text-left py-2 font-semibold text-[#1e1b4b] hover:text-[#4f46e5] flex items-center gap-2"
          >
            <MapPin size={18} /> Onde Usar
          </a>
          <a
            href="/#seja-afiliado"
            onClick={(e) => {
              e.preventDefault();
              setIsOpen(false);
              onSelectCategory(null);
              onViewChange('home-comercial');
              setTimeout(() => {
                document.getElementById('seja-afiliado')?.scrollIntoView({ behavior: 'smooth' });
              }, 100);
            }}
            className="w-full text-left py-2 font-semibold text-[#1e1b4b] hover:text-[#4f46e5] flex items-center gap-2"
          >
            <UserPlus size={18} /> Seja um afiliado
          </a>
          <a
            href="/?view=about"
            onClick={(e) => { e.preventDefault(); setIsOpen(false); onViewChange('about'); }}
            className="w-full text-left py-2 font-semibold text-[#1e1b4b] hover:text-[#4f46e5] flex items-center gap-2"
          >
            <Info size={18} /> Sobre nós
          </a>
          <a
            href="/?view=contact"
            onClick={(e) => { e.preventDefault(); setIsOpen(false); onViewChange('contact'); }}
            className="w-full text-left py-2 font-semibold text-[#1e1b4b] hover:text-[#4f46e5] flex items-center gap-2"
          >
            <Mail size={18} /> Contato
          </a>
        </div>
      )}
    </nav>
  );
};

export default Navbar;