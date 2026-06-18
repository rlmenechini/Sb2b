
import React, { useMemo, useState, useEffect } from 'react';
import { Product, Category, Testimonial } from '../types';
import { Plus, ShoppingBag, LayoutGrid, Droplets, Wind, ChevronRight, Sparkles, Star, ArrowRight, ChevronLeft, Quote, Home } from 'lucide-react';

interface StoreViewProps {
  products: Product[];
  categories: Category[];
  testimonials?: Testimonial[];
  onAddToCart: (p: Product) => void;
  onProductClick: (p: Product) => void;
  onCheckout: () => void;
  banners?: string[];
  selectedCategoryId: string | null;
  onSelectCategory: (id: string | null) => void;
}

const StoreView: React.FC<StoreViewProps> = ({ products, categories, testimonials = [], onAddToCart, onProductClick, onCheckout, banners = [], selectedCategoryId, onSelectCategory }) => {
  const [currentBanner, setCurrentBanner] = useState(0);

  const formatCurrency = (value: number) => {
    return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  // Autoplay para o Carrossel
  useEffect(() => {
    if (banners.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentBanner(prev => (prev + 1) % banners.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [banners.length]);

  const featuredSections = useMemo(() => {
    return categories
      .filter(c => c.is_featured && c.is_enabled !== false)
      .sort((a, b) => (a.featured_order || 0) - (b.featured_order || 0))
      .map(cat => ({
        category: cat,
        products: products
          .filter(p => p.categoryId === cat.id && p.is_enabled !== false && p.id !== 'p_kit_adesao')
          .sort((a, b) => {
            // 1. Prioridade: Em estoque primeiro
            const aOut = a.stock <= 0;
            const bOut = b.stock <= 0;
            if (aOut !== bOut) return aOut ? 1 : -1;
            // 2. Secundário: Preço do menor para o maior
            return (a.discountPrice || a.price) - (b.discountPrice || b.price);
          })
      }))
      .filter(section => section.products.length > 0);
  }, [products, categories]);

  const filteredProducts = useMemo(() => {
    if (!selectedCategoryId) return null;
    return products.filter(p => p.categoryId === selectedCategoryId && p.is_enabled !== false && p.id !== 'p_kit_adesao');
  }, [products, selectedCategoryId]);

  const approvedTestimonials = useMemo(() =>
    testimonials.filter(t => t.status === 'APPROVED')
    , [testimonials]);

  const getCategoryIcon = (name: string) => {
    const lowerName = name.toLowerCase();
    if (lowerName.includes('difusor')) return <Wind size={20} />;
    if (lowerName.includes('limpador')) return <Droplets size={20} />;
    if (lowerName.includes('gold')) return <Sparkles size={20} />;
    if (lowerName.includes('prestige') || lowerName.includes('prestigie')) return <Star size={20} />;
    if (lowerName.includes('acessórios') || lowerName.includes('acessorios')) return <ShoppingBag size={20} />;
    if (lowerName.includes('adicionais')) return <Plus size={20} />;
    return <LayoutGrid size={20} />;
  };

  const getCategoryColor = (name: string) => {
    const lowerName = name.toLowerCase();
    if (lowerName.includes('limpador')) return 'bg-[#002b5c]';
    if (lowerName.includes('difusor')) return 'bg-blue-600';
    if (lowerName.includes('gold')) return 'bg-amber-500';
    if (lowerName.includes('prestige') || lowerName.includes('prestigie')) return 'bg-[#1a2b6d]';
    if (lowerName.includes('acessórios') || lowerName.includes('acessorios')) return 'bg-slate-800';
    return 'bg-indigo-600';
  };

  const ProductCard: React.FC<{ product: Product }> = ({ product }) => (
    <div
      onClick={() => onProductClick(product)}
      className="group cursor-pointer bg-white rounded-[1.5rem] border border-slate-200 overflow-hidden hover:border-[#002b5c]/30 hover:shadow-lg transition-all duration-300 flex flex-col h-full"
    >
      <div className="relative overflow-hidden aspect-[1.3/1] p-3 bg-[#fcfcfc] flex items-center justify-center">
        <img
          src={product.images[0]}
          alt={product.name}
          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500 ease-out"
        />
        {product.discountPrice && product.stock > 0 && (
          <div className="absolute top-3 left-3 bg-emerald-600 text-white px-2 py-1 rounded-lg font-black text-[9px] uppercase tracking-widest shadow flex items-center gap-1 animate-pulse">
            <Sparkles size={10} /> -{Math.round((1 - product.discountPrice / (product.originalPrice || product.price)) * 100)}%
          </div>
        )}
      </div>

      <div className="p-4 sm:p-5 flex-1 flex flex-col">
        <h3 className="text-[12px] sm:text-[15px] font-black text-slate-900 mb-2 group-hover:text-[#002b5c] transition-colors leading-tight uppercase italic line-clamp-3 min-h-[2.8rem] sm:min-h-[2.5rem]">
          {product.name}
        </h3>
        
        <div className="flex items-center justify-between pt-3 sm:pt-4 border-t border-slate-100 mt-auto gap-1">
          <div className="flex flex-col min-w-0">
            {product.stock <= 0 ? (
              <div className="flex flex-col">
                <span className="text-[8px] sm:text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">Status</span>
                <span className="text-lg sm:text-xl font-black text-red-600 tracking-tighter italic uppercase leading-none">Esgotado</span>
              </div>
            ) : product.discountPrice ? (
              <div className="flex flex-col min-w-0">
                <span className="text-[7px] sm:text-[8px] font-black text-slate-400 uppercase tracking-widest leading-none mb-0.5 truncate">De R$ {formatCurrency(product.originalPrice || product.price)}</span>
                <div className="flex flex-col">
                  <span className="text-[8px] sm:text-[9px] font-black text-emerald-600 uppercase tracking-widest leading-none">Por</span>
                  <span className="text-lg sm:text-xl font-black text-emerald-600 tracking-tighter whitespace-nowrap">R$ {formatCurrency(product.discountPrice)}</span>
                </div>
              </div>
            ) : (
              <div className="flex flex-col">
                <span className="text-[8px] sm:text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none">Apenas</span>
                <span className="text-lg sm:text-xl font-black text-slate-900 tracking-tighter whitespace-nowrap">R$ {formatCurrency(product.price)}</span>
              </div>
            )}
          </div>
          
          <div className="flex items-center gap-0.5 sm:gap-1 text-[#002b5c] group-hover:translate-x-1 transition-transform shrink-0">
            <span className="hidden sm:inline text-[9px] font-black uppercase tracking-widest">Ver detalhes</span>
            <ChevronRight size={16} strokeWidth={3} />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-12">
      <section className="px-4 md:px-8 lg:px-12">
        <div className="relative overflow-hidden bg-[#002b5c] rounded-[1.5rem] min-h-[200px] md:min-h-[300px] flex items-center shadow-lg group/banner">
          {banners.length > 0 ? (
            <>
              {banners.map((img, idx) => (
                <img
                  key={idx}
                  src={img}
                  alt={`Banner Onbio ${idx + 1}`}
                  className={`absolute inset-0 w-full h-full object-cover object-[center_20%] transition-opacity duration-1000 ease-in-out ${idx === currentBanner ? 'opacity-100' : 'opacity-0'}`}
                />
              ))}

              {/* Controles de Navegação do Carrossel */}
              {banners.length > 1 && (
                <>
                  <div className="absolute inset-y-0 left-4 flex items-center opacity-0 group-hover/banner:opacity-100 transition-opacity z-20">
                    <button onClick={() => setCurrentBanner(prev => (prev - 1 + banners.length) % banners.length)} className="bg-white/10 backdrop-blur-md hover:bg-white/30 text-white p-3 rounded-full transition-all">
                      <ChevronLeft size={24} />
                    </button>
                  </div>
                  <div className="absolute inset-y-0 right-4 flex items-center opacity-0 group-hover/banner:opacity-100 transition-opacity z-20">
                    <button onClick={() => setCurrentBanner(prev => (prev + 1) % banners.length)} className="bg-white/10 backdrop-blur-md hover:bg-white/30 text-white p-3 rounded-full transition-all">
                      <ChevronRight size={24} />
                    </button>
                  </div>

                  {/* Dots do Carrossel */}
                  <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-3 z-20">
                    {banners.map((_, idx) => (
                      <button
                        key={idx}
                        onClick={() => setCurrentBanner(idx)}
                        className={`h-2 rounded-full transition-all duration-300 ${idx === currentBanner ? 'w-8 bg-white shadow-lg' : 'w-2 bg-white/40'}`}
                      />
                    ))}
                  </div>
                </>
              )}
            </>
          ) : (
            <img
              src="https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&q=80&w=2000"
              alt="Banner Default"
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          )}
        </div>
      </section>

      <section className="flex items-center justify-center sticky top-24 z-30 -mt-8">
        <div className="bg-white/90 backdrop-blur-md p-1.5 rounded-[1.5rem] flex gap-1 shadow-lg border border-slate-100 overflow-x-auto scrollbar-hide">
          <button onClick={() => onSelectCategory(null)} className={`px-6 py-2.5 rounded-[1rem] font-black text-xs transition-all uppercase tracking-widest ${!selectedCategoryId ? 'bg-[#002b5c] text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}>Início</button>
          {categories.filter(c => c.is_enabled !== false).map(cat => (
            <button key={cat.id} onClick={() => onSelectCategory(cat.id)} className={`px-6 py-2.5 rounded-[1rem] font-black text-xs transition-all uppercase tracking-widest ${selectedCategoryId === cat.id ? 'bg-[#002b5c] text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}>{cat.name}</button>
          ))}
        </div>
      </section>

      {selectedCategoryId ? (
        <section className="animate-in fade-in duration-500 px-4 md:px-8 lg:px-16">
          <h2 className="text-xl font-black text-slate-900 mb-6 tracking-tighter uppercase border-l-[6px] border-[#002b5c] pl-4 italic">{categories.find(c => c.id === selectedCategoryId)?.name}</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredProducts?.map(p => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      ) : (
        <div className="space-y-16">
          {featuredSections.length > 0 ? (
            featuredSections.map((section, idx) => (
              <section key={section.category.id} className={`px-4 md:px-8 lg:px-16 ${idx > 0 ? 'pt-8' : ''}`}>
                <div className="flex items-center gap-4 mb-6">
                  <div className={`w-10 h-10 rounded-xl ${getCategoryColor(section.category.name)} text-white flex items-center justify-center shadow-md`}>
                    {getCategoryIcon(section.category.name)}
                  </div>
                  <h2 className="text-xl font-black text-slate-900 tracking-tighter uppercase italic">{section.category.name}</h2>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-6">
                  {section.products.map(p => <ProductCard key={p.id} product={p} />)}
                </div>
              </section>
            ))
          ) : products.length > 0 ? (
            <section className="px-4 md:px-8 lg:px-16">
              <div className="flex items-center gap-4 mb-6">
                <div className="w-10 h-10 rounded-xl bg-[#002b5c] text-white flex items-center justify-center shadow-md">
                  <LayoutGrid size={20} />
                </div>
                <h2 className="text-xl font-black text-slate-900 tracking-tighter uppercase italic">Todos os Produtos</h2>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-6">
                {products.filter(p => p.is_enabled !== false && p.id !== 'p_kit_adesao').map(p => <ProductCard key={p.id} product={p} />)}
              </div>
            </section>
          ) : null}

          {testimonials.length > 0 && (
            <section className="py-24 px-4 md:px-8 lg:px-16">
              <div className="bg-white rounded-[4rem] p-8 md:p-16 border border-slate-100 shadow-sm overflow-hidden relative">
                <div className="absolute top-0 right-0 p-12 opacity-[0.03] pointer-events-none">
                  <Quote size={200} />
                </div>
                <div className="text-center mb-16 relative z-10">
                  <h2 className="text-4xl font-black text-slate-900 tracking-tighter uppercase italic">O que dizem nossos clientes</h2>
                  <p className="text-slate-500 font-medium mt-2">Experiências reais com produtos Onbio</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                  {approvedTestimonials.slice(0, 4).map((t) => (
                    <div key={t.id} className="bg-slate-50 p-8 rounded-[2.5rem] border border-slate-100 flex flex-col hover:shadow-lg transition-all duration-300">
                      <div className="flex gap-1 mb-6">
                        {[...Array(5)].map((_, i) => (
                          <Star key={i} size={14} className={i < t.rating ? 'text-amber-400' : 'text-slate-200'} fill={i < t.rating ? 'currentColor' : 'none'} />
                        ))}
                      </div>
                      <p className="text-slate-600 font-medium italic mb-8 flex-1 leading-relaxed">"{t.content}"</p>
                      <div className="flex items-center gap-4">
                        {t.avatar ? (
                          <img src={t.avatar} alt={t.name} className="w-12 h-12 rounded-2xl object-cover shadow-sm" />
                        ) : (
                          <div className="w-12 h-12 bg-[#002b5c] text-white flex items-center justify-center rounded-2xl font-black uppercase shadow-sm">
                            {t.name.charAt(0)}
                          </div>
                        )}
                        <div>
                          <h4 className="font-black text-slate-900 text-sm tracking-tight">{t.name}</h4>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t.role}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};

export default StoreView;
