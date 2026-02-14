
import React, { useMemo, useState, useEffect } from 'react';
import { Product, Category, Testimonial } from '../types';
import { Plus, ShoppingBag, LayoutGrid, Droplets, Wind, ChevronRight, Sparkles, Star, ArrowRight, ChevronLeft, Quote } from 'lucide-react';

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

  const sectionLimpadores = useMemo(() =>
    products.filter(p => p.categoryId === 'cat_limpador').slice(0, 4)
    , [products]);

  const sectionGold = useMemo(() =>
    products.filter(p => p.subCategoryId === 'sub_gold').slice(0, 4)
    , [products]);

  const sectionPrestige = useMemo(() =>
    products.filter(p => p.subCategoryId === 'sub_prestige').slice(0, 4)
    , [products]);

  const filteredProducts = useMemo(() => {
    if (!selectedCategoryId) return null;
    return products.filter(p => p.categoryId === selectedCategoryId);
  }, [products, selectedCategoryId]);

  const approvedTestimonials = useMemo(() =>
    testimonials.filter(t => t.status === 'APPROVED')
    , [testimonials]);

  const ProductCard: React.FC<{ product: Product }> = ({ product }) => (
    <div
      onClick={() => onProductClick(product)}
      className="group cursor-pointer bg-white rounded-[2rem] border border-slate-200 overflow-hidden hover:border-[#002b5c]/30 hover:shadow-xl transition-all duration-300 flex flex-col h-full"
    >
      <div className="relative overflow-hidden aspect-[1.2/1] p-4 bg-[#fcfcfc] flex items-center justify-center">
        <img
          src={product.images[0]}
          alt={product.name}
          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500 ease-out"
        />
        {product.subCategoryId === 'sub_prestige' && (
          <div className="absolute top-4 right-4 bg-[#002b5c] text-white p-2 rounded-xl shadow-lg">
            <Star size={12} fill="white" />
          </div>
        )}
      </div>

      <div className="p-8 flex-1 flex flex-col">
        <h3 className="text-2xl font-black text-slate-900 mb-3 group-hover:text-[#002b5c] transition-colors tracking-tighter leading-tight h-[4rem] line-clamp-2">
          {product.name}
        </h3>
        <p className="text-slate-500 text-base font-medium line-clamp-2 mb-6 opacity-80 leading-relaxed h-[3.5rem]">
          {product.description}
        </p>
        <div className="flex items-center justify-between pt-6 border-t border-slate-100 mt-auto">
          <div className="flex flex-col">
            <span className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Valor Unitário</span>
            <span className="text-3xl font-black text-slate-900 tracking-tighter">R$ {formatCurrency(product.price)}</span>
          </div>
          <div className="bg-slate-100 p-3 rounded-2xl text-[#002b5c] group-hover:bg-[#002b5c] group-hover:text-white transition-all shadow-sm">
            <Plus size={24} strokeWidth={3} />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-24">
      <section className="px-4 md:px-8 lg:px-12">
        <div className="relative overflow-hidden bg-[#002b5c] rounded-[2.5rem] min-h-[250px] md:min-h-[450px] flex items-center shadow-2xl group/banner">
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

      <section className="flex items-center justify-center sticky top-24 z-30 -mt-16">
        <div className="bg-white/90 backdrop-blur-md p-2 rounded-[2rem] flex gap-1 shadow-xl border border-slate-100 overflow-x-auto scrollbar-hide">
          <button onClick={() => onSelectCategory(null)} className={`px-10 py-4 rounded-[1.5rem] font-black text-sm transition-all uppercase tracking-widest ${!selectedCategoryId ? 'bg-[#002b5c] text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}>Início</button>
          {categories.map(cat => (
            <button key={cat.id} onClick={() => onSelectCategory(cat.id)} className={`px-10 py-4 rounded-[1.5rem] font-black text-sm transition-all uppercase tracking-widest ${selectedCategoryId === cat.id ? 'bg-[#002b5c] text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}>{cat.name}</button>
          ))}
        </div>
      </section>

      {selectedCategoryId ? (
        <section className="animate-in fade-in duration-500 px-4 md:px-8 lg:px-16">
          <h2 className="text-4xl font-black text-slate-900 mb-12 tracking-tighter uppercase border-l-[10px] border-[#002b5c] pl-8 italic">{categories.find(c => c.id === selectedCategoryId)?.name}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
            {filteredProducts?.map(p => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      ) : (
        <div className="space-y-32">
          <section className="px-4 md:px-8 lg:px-16">
            <div className="flex items-center gap-6 mb-12">
              <div className="w-14 h-14 rounded-2xl bg-[#002b5c] text-white flex items-center justify-center shadow-lg"><Droplets size={32} /></div>
              <h2 className="text-3xl font-black text-slate-900 tracking-tighter uppercase italic">Limpadores Multi-uso Onbio</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
              {sectionLimpadores.map(p => <ProductCard key={p.id} product={p} />)}
            </div>
          </section>

          <section className="px-4 md:px-8 lg:px-16">
            <div className="flex items-center gap-6 mb-12">
              <div className="w-14 h-14 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-lg"><Sparkles size={32} /></div>
              <h2 className="text-3xl font-black text-slate-900 tracking-tighter uppercase italic">Difusores de Ambiente Linha Gold</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
              {sectionGold.map(p => <ProductCard key={p.id} product={p} />)}
            </div>
          </section>

          <section className="px-4 md:px-8 lg:px-16">
            <div className="flex items-center gap-6 mb-12">
              <div className="w-14 h-14 rounded-2xl bg-[#1a2b6d] text-white flex items-center justify-center shadow-lg"><Star size={32} /></div>
              <h2 className="text-3xl font-black text-slate-900 tracking-tighter uppercase italic">Difusores de Ambiente linha Prestigie</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
              {sectionPrestige.map(p => <ProductCard key={p.id} product={p} />)}
            </div>
          </section>

          {/* Grid de Depoimentos */}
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
