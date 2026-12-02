import React, { useMemo, useState } from 'react';
import { Product, Category, Testimonial } from '../types';
import { Plus, ShoppingBag, LayoutGrid, Droplets, Wind, ChevronRight, Sparkles, Star, ArrowRight, Quote, Home, Edit, Trash2 } from 'lucide-react';
import { trackEvent } from '../src/services/analytics';
import { isVariationSoldOut } from '../src/utils/stock';

interface StoreViewProps {
  products: Product[];
  categories: Category[];
  testimonials?: Testimonial[];
  onAddToCart: (p: Product) => void;
  onCheckout: () => void;
  banners?: string[];
  selectedCategoryId: string | null;
  onSelectCategory: (id: string | null) => void;
  footerImageUrl?: string;
  onProductClick?: (product: Product) => void;
}

const StoreView: React.FC<StoreViewProps> = ({ products, categories, testimonials = [], onAddToCart, onCheckout, banners = [], selectedCategoryId, onSelectCategory, footerImageUrl, onProductClick }) => {
  const [activeVideoEmbed, setActiveVideoEmbed] = useState<string | null>(null);

  const formatCurrency = (value: number) => {
    return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  // Banner dinâmico: categoria selecionada ou primeiro banner padrão
  const activeBannerUrl = useMemo(() => {
    if (selectedCategoryId) {
      const cat = categories.find(c => c.id === selectedCategoryId);
      if (cat?.bannerUrl) return cat.bannerUrl;
    }
    return banners[0] || null;
  }, [selectedCategoryId, categories, banners]);

  const sortCatalogProducts = (a: Product, b: Product) => {
    // 1. Prioridade: Em estoque primeiro (ignora se trackStock=false ou allowBackorder=true)
    const aOut = a.trackStock !== false && !a.allowBackorder && a.stock <= 0;
    const bOut = b.trackStock !== false && !b.allowBackorder && b.stock <= 0;
    if (aOut !== bOut) return aOut ? 1 : -1;
    // 2. Produtos em Destaque primeiro
    if (Boolean(a.isFeatured) !== Boolean(b.isFeatured)) return a.isFeatured ? -1 : 1;
    // 3. Ordem manual de exibição (>0 aparece antes de 0/padrão)
    const aOrder = a.displayOrder && a.displayOrder > 0 ? a.displayOrder : 999999;
    const bOrder = b.displayOrder && b.displayOrder > 0 ? b.displayOrder : 999999;
    if (aOrder !== bOrder) return aOrder - bOrder;
    // 4. Secundário: Preço do menor para o maior
    return (a.discountPrice || a.price) - (b.discountPrice || b.price);
  };

  const featuredSections = useMemo(() => {
    return categories
      .filter(c => c.is_featured && c.is_enabled !== false)
      .sort((a, b) => (a.featured_order || 0) - (b.featured_order || 0))
      .map(cat => ({
        category: cat,
        products: products
          .filter(p => p.categoryId === cat.id && p.is_enabled !== false && p.id !== 'p_kit_adesao' && !p.isAdhesionKit && !p.isMarketingKit)
          .sort(sortCatalogProducts)
      }))
      .filter(section => section.products.length > 0);
  }, [products, categories]);

  const approvedTestimonials = useMemo(() =>
    testimonials.filter(t => t.status?.toUpperCase() === 'APPROVED')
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

  const ProductCard: React.FC<{ product: Product }> = ({ product }) => {
    const [selectedSize, setSelectedSize] = useState<string>(
      () => product.sizes?.find(s => !isVariationSoldOut(product, s)) ?? product.sizes?.[0] ?? ''
    );

    const selectedSizeIndex = useMemo(() => {
      if (!selectedSize || !product.sizes) return -1;
      return product.sizes.indexOf(selectedSize);
    }, [selectedSize, product.sizes]);

    const displayPrice = useMemo(() => {
      if (selectedSizeIndex !== -1 && product.sizePrices && product.sizePrices[selectedSizeIndex] !== undefined) {
        return product.sizePrices[selectedSizeIndex];
      }
      return product.discountPrice || product.price;
    }, [selectedSizeIndex, product.sizePrices, product.discountPrice, product.price]);

    const displayImage = useMemo(() => {
      if (selectedSize && product.variationImages && product.variationImages[selectedSize]) {
        return product.variationImages[selectedSize];
      }
      return product.images[0] || 'https://placehold.co/400';
    }, [selectedSize, product.variationImages, product.images]);

    const isCurrentSoldOut = product.trackStock === false || product.allowBackorder
      ? false
      : (selectedSize ? isVariationSoldOut(product, selectedSize) : product.stock <= 0);

    const lowestWholesalePrice = useMemo(() => {
      if (!product.wholesaleTiers || product.wholesaleTiers.length === 0) return null;
      const valid = product.wholesaleTiers.filter(t => t.minQty > 0 && t.price > 0);
      if (valid.length === 0) return null;
      const min = Math.min(...valid.map(t => t.price));
      return min < displayPrice ? min : null;
    }, [product.wholesaleTiers, displayPrice]);

    const showFragranceHeader = product.showFragrance !== false && (fragrance.name !== 'Sem Aroma' || Boolean(product.fragranceIcon));

    const getBuyButtonColor = () => {
      if (isCurrentSoldOut) return 'bg-slate-300 pointer-events-none text-slate-500';
      const name = product.name.toLowerCase();
      if (name.includes('lavanda')) return 'bg-indigo-700 hover:bg-indigo-850';
      if (name.includes('algas') || name.includes('azul')) return 'bg-[#0052a3] hover:bg-[#003d7a]';
      if (name.includes('campestre') || name.includes('vermelho') || name.includes('laranja')) return 'bg-orange-700 hover:bg-orange-850';
      if (name.includes('citrus') || name.includes('limão') || name.includes('verde')) return 'bg-emerald-700 hover:bg-emerald-850';
      return 'bg-slate-700 hover:bg-slate-800';
    };

    const getFragranceLabel = () => {
      const storageBase = `${(import.meta.env.VITE_SUPABASE_URL?.trim() || 'https://ppnjfawmeayynawqodkv.supabase.co').replace(/\/$/, '')}/storage/v1/object/public/SB2B-images/site-assets`;
      if (product.name.toLowerCase().includes('lavanda')) return { name: 'Lavanda', color: 'text-indigo-700', icon: `${storageBase}/lavender-icon.png` };
      if (product.name.toLowerCase().includes('algas')) return { name: 'Algas', color: 'text-[#0052a3]', icon: `${storageBase}/algas-icon.png` };
      if (product.name.toLowerCase().includes('campestre')) return { name: 'Campestre', color: 'text-orange-700', icon: `${storageBase}/campestre-icon.png` };
      if (product.name.toLowerCase().includes('citrus')) return { name: 'Cítrus', color: 'text-emerald-700', icon: `${storageBase}/citrus-icon.png` };
      return { name: 'Sem Aroma', color: 'text-slate-700', icon: `${storageBase}/semaroma-icon.png` };
    };

    const fragrance = getFragranceLabel();

    const handleBuyClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      trackEvent('product_click', product.id);

      const itemToCart: Product = {
        ...product,
        price: displayPrice,
        discountPrice: undefined
      };
      onAddToCart({
        ...itemToCart,
        selectedSize: selectedSize || undefined
      });
    };

    const renderFragranceIllustration = () => {
      const name = fragrance.name.toLowerCase();
      if (name === 'lavanda') {
        return (
          <div className="flex justify-center items-center gap-1 opacity-80 h-10">
            <svg width="60" height="24" viewBox="0 0 60 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M30 22V8" stroke="#6366f1" strokeWidth="1.5" strokeLinecap="round" />
              <circle cx="30" cy="6" r="3" fill="#818cf8" />
              <circle cx="27" cy="10" r="2.5" fill="#a78bfa" />
              <circle cx="33" cy="11" r="2.5" fill="#a78bfa" />
            </svg>
          </div>
        );
      }
      return (
        <div className="flex justify-center items-center gap-1 opacity-85 h-10">
          <svg width="60" height="24" viewBox="0 0 60 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="30" cy="12" r="2.5" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="1" />
            <circle cx="30" cy="12" r="1.5" fill="#eab308" />
          </svg>
        </div>
      );
    };

    const getCardStyles = () => {
      const name = fragrance.name.toLowerCase();
      if (name === 'lavanda') return { bg: 'bg-[#f6f3ff]', border: 'border-purple-100 hover:border-purple-200' };
      if (name === 'algas') return { bg: 'bg-[#f0f7ff]', border: 'border-blue-100 hover:border-blue-200' };
      if (name === 'campestre') return { bg: 'bg-[#fffbf5]', border: 'border-orange-100 hover:border-orange-200' };
      if (name === 'cítrus') return { bg: 'bg-[#f5fbf0]', border: 'border-emerald-100 hover:border-emerald-200' };
      return { bg: 'bg-[#fafafa]', border: 'border-slate-200/60 hover:border-slate-350' };
    };

    const cardStyle = getCardStyles();

    return (
      <div
        onClick={() => {
          trackEvent('product_click', product.id);
          if (onProductClick) onProductClick(product);
        }}
        className={`group rounded-[1.5rem] sm:rounded-[2rem] border overflow-hidden hover:shadow-2xl transition-all duration-300 flex flex-col h-full p-2 sm:p-3 space-y-1 sm:space-y-2 cursor-pointer ${cardStyle.bg} ${cardStyle.border}`}
      >
        {showFragranceHeader ? (
          <>
            <div className="text-center">
              {product.brand && (
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 leading-none mb-0.5">{product.brand}</p>
              )}
              <h4 className={`text-xs sm:text-sm font-black tracking-tight ${fragrance.color}`}>{fragrance.name}</h4>
            </div>

            {product.fragranceIcon ? (
              <div className="flex justify-center items-center h-20 w-full overflow-hidden mt-0">
                <img src={product.fragranceIcon} alt="Fragrância ícone" className="h-full object-contain mix-blend-multiply" />
              </div>
            ) : (
              renderFragranceIllustration()
            )}
          </>
        ) : (
          <div className="text-center px-1 pt-0.5 min-h-[40px] flex flex-col justify-center">
            {product.brand && (
              <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 leading-none mb-0.5 truncate">{product.brand}</p>
            )}
            <h4 className="text-xs sm:text-sm font-black text-slate-900 tracking-tight leading-tight line-clamp-2">{product.name}</h4>
            {product.shortDescription && (
              <p className="text-[10px] font-medium text-slate-500 line-clamp-1 mt-0.5">{product.shortDescription}</p>
            )}
          </div>
        )}

        <div className="relative aspect-[5/4] w-full flex items-center justify-center -my-1 overflow-hidden">
          <img src={displayImage} alt={product.name} className={`w-full h-full object-contain group-hover:scale-105 transition-transform duration-500 mix-blend-multiply ${isCurrentSoldOut ? 'opacity-60 grayscale-[30%]' : ''}`} />
          {isCurrentSoldOut ? (
            <span className="absolute top-2 left-2 bg-slate-800/90 text-white text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg shadow-md">
              Esgotado
            </span>
          ) : product.customBadge ? (
            <span className="absolute top-2 left-2 bg-[#002b5c] text-white text-[9px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg shadow-md">
              {product.customBadge}
            </span>
          ) : product.isFeatured ? (
            <span className="absolute top-2 left-2 bg-amber-500 text-white text-[9px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg shadow-md flex items-center gap-1">
              <Star size={9} fill="currentColor" /> Destaque
            </span>
          ) : null}

          <div className="absolute bottom-1.5 left-2 flex flex-wrap gap-1">
            {product.freeShipping && (
              <span className="bg-emerald-600/95 text-white text-[8px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md shadow-sm">
                Frete Grátis
              </span>
            )}
            {product.productType === 'DIGITAL' && (
              <span className="bg-sky-600/95 text-white text-[8px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md shadow-sm">
                Digital
              </span>
            )}
            {product.productType === 'KIT' && (
              <span className="bg-slate-800/90 text-white text-[8px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md shadow-sm">
                Kit
              </span>
            )}
          </div>

          {(() => {
            const hasPartnerOrCampaignDiscount =
              (product.originalSizePrices && product.sizePrices && selectedSizeIndex !== -1 &&
                product.originalSizePrices[selectedSizeIndex] > product.sizePrices[selectedSizeIndex]) ||
              (product.originalPrice && product.originalPrice > displayPrice);

            const hasCompareAtDiscount = !hasPartnerOrCampaignDiscount && product.compareAtPrice && product.compareAtPrice > displayPrice;

            if (!hasPartnerOrCampaignDiscount && !hasCompareAtDiscount) return null;

            const originalVal = hasPartnerOrCampaignDiscount
              ? ((product.originalSizePrices && selectedSizeIndex !== -1
                  ? product.originalSizePrices[selectedSizeIndex]
                  : product.originalPrice) || 0)
              : (product.compareAtPrice || 0);
            const currentVal =
              (product.sizePrices && selectedSizeIndex !== -1
                ? product.sizePrices[selectedSizeIndex]
                : displayPrice) || displayPrice;
            const pct = originalVal > 0 ? Math.round((1 - currentVal / originalVal) * 100) : 0;

            if (pct <= 0) return null;

            const isCampaignDiscount = Boolean(
              (selectedSize && (product as any).appliedCampaignBySize?.[selectedSize]) ||
              (product as any).appliedCampaignName
            );

            const badgeLabel = hasCompareAtDiscount ? 'Oferta' : (isCampaignDiscount ? 'Campanha' : 'Parceiro');
            const badgeGradient = hasCompareAtDiscount
              ? 'from-amber-500 to-amber-600 shadow-amber-500/30'
              : isCampaignDiscount
                ? 'from-amber-500 to-orange-600 shadow-orange-500/30'
                : 'from-emerald-500 to-green-600 shadow-green-500/30';

            return (
              <div className={`absolute top-2 right-2 flex flex-col items-center justify-center bg-gradient-to-br text-white rounded-xl px-2.5 py-1.5 shadow-lg animate-in zoom-in duration-300 ${badgeGradient}`}>
                <span className="text-[9px] font-black uppercase tracking-wider leading-none opacity-90">{badgeLabel}</span>
                <span className="text-lg font-black leading-tight">-{pct}%</span>
              </div>
            );
          })()}
        </div>

        {product.sizes && product.sizes.length > 0 ? (
          <div className="flex flex-wrap gap-1 sm:gap-2 justify-center items-center">
            {product.sizes.map((size) => {
              const isVarSold = isVariationSoldOut(product, size);
              return (
                <button
                  key={size}
                  type="button"
                  disabled={isVarSold}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isVarSold) return;
                    trackEvent('product_click', product.id);
                    setSelectedSize(size);
                  }}
                  className={`px-1.5 sm:px-3 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-[8px] sm:text-[9px] font-black uppercase tracking-wide whitespace-nowrap transition-all border ${isVarSold
                      ? 'bg-slate-100 border-slate-200 text-slate-300 line-through cursor-not-allowed opacity-60'
                      : selectedSize === size
                        ? 'bg-white border-indigo-600 text-indigo-900 shadow-sm'
                        : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                    }`}
                >
                  {size}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="h-[38px]" />
        )}

        <div className="text-center py-1 flex flex-col justify-center items-center min-h-[50px]">
          {(() => {
            const hasDiscount = selectedSizeIndex !== -1 && product.originalSizePrices && product.originalSizePrices[selectedSizeIndex] !== undefined && product.originalSizePrices[selectedSizeIndex] > displayPrice;
            const originalVal = hasDiscount
              ? product.originalSizePrices![selectedSizeIndex]
              : (product.originalPrice && product.originalPrice > displayPrice
                  ? product.originalPrice
                  : (product.compareAtPrice && product.compareAtPrice > displayPrice ? product.compareAtPrice : null));

            if (originalVal) {
              return (
                <>
                  <p className="text-[10px] font-bold text-[#7a8a9e] uppercase tracking-wider leading-none line-through">
                    DE R$ {formatCurrency(originalVal)}
                  </p>
                  <p className="text-[10px] font-black text-[#0fa87f] uppercase tracking-wider mt-0.5 leading-none">POR</p>
                  <p className="text-xl font-black text-[#0f8c6e] tracking-tight">R$ {formatCurrency(displayPrice)}</p>
                </>
              );
            }
            return (
              <>
                <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">Valor</p>
                <p className="text-lg font-black text-[#002b5c] tracking-tight">R$ {formatCurrency(displayPrice)}</p>
              </>
            );
          })()}
          {lowestWholesalePrice !== null && (
            <p className="text-[9px] font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full mt-1">
              Atacado a partir de R$ {formatCurrency(lowestWholesalePrice)}
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={isCurrentSoldOut}
          onClick={handleBuyClick}
          className={`w-full py-2.5 sm:py-4 rounded-xl sm:rounded-2xl text-white font-black text-[9px] sm:text-[10px] uppercase tracking-widest transition-all ${getBuyButtonColor()} ${!isCurrentSoldOut ? 'active:scale-98 shadow-md' : 'opacity-80'}`}
        >
          {isCurrentSoldOut ? 'ESGOTADO' : 'COMPRAR'}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-12">
      <section className="w-screen relative left-1/2 -translate-x-1/2">
        <div className="w-full overflow-hidden bg-[#002b5c]">
          {(() => {
            const cat = selectedCategoryId ? categories.find(c => c.id === selectedCategoryId) : null;
            if (cat) {
              if (cat.bannerUrlMobile) {
                return (
                  <>
                    <img
                      key={cat.bannerUrlMobile}
                      src={cat.bannerUrlMobile}
                      alt="Banner Mobile"
                      className="w-full h-auto block sm:hidden transition-opacity duration-700 ease-in-out"
                    />
                    <img
                      key={cat.bannerUrl || 'default'}
                      src={cat.bannerUrl || ''}
                      alt="Banner Desktop"
                      className="w-full h-auto hidden sm:block transition-opacity duration-700 ease-in-out"
                    />
                  </>
                );
              }
              if (cat.bannerUrl) {
                return (
                  <img
                    key={cat.bannerUrl}
                    src={cat.bannerUrl}
                    alt="Banner"
                    className="w-full h-auto block transition-opacity duration-700 ease-in-out"
                  />
                );
              }
            }

            const defaultBanner = banners[0] || "";
            return (
              <img
                src={defaultBanner}
                alt="Banner Default"
                className="w-full h-auto block"
              />
            );
          })()}
        </div>
      </section>






      {selectedCategoryId ? (
        <div className="space-y-12">
          <div className="animate-in fade-in duration-500 space-y-8">
            {(() => {
              const cat = categories.find(c => c.id === selectedCategoryId);
              const titleText = cat ? (cat.name.toLowerCase().includes('difusor') ? 'Escolha seu difusor preferido' : cat.name.toLowerCase().includes('limpador') ? 'Escolha seu aroma preferido' : (cat.name.toLowerCase().includes('acessórios') || cat.name.toLowerCase().includes('acessorios')) ? 'Complemente sua experiência' : `Escolha os produtos de ${cat.name.toLowerCase()}`) : '';
              const subtitleText = cat?.name.toLowerCase().includes('difusor') ? 'Fragrâncias exclusivas para harmonizar e perfumar o seu ambiente' : cat?.name.toLowerCase().includes('limpador') ? 'Aromas diferentes mesmo poder de limpeza' : (cat?.name.toLowerCase().includes('acessórios') || cat?.name.toLowerCase().includes('acessorios')) ? 'Aventais, borrifadores e complementos perfeitos para o seu dia a dia' : (cat?.description || 'Soluções de alta qualidade para sua casa');

              return (
                <section className="text-center px-4 max-w-4xl mx-auto my-5 sm:my-8 space-y-2">
                  <span className="text-xs sm:text-sm font-black uppercase text-[#9D53EB] tracking-widest block">
                    {titleText}
                  </span>
                  <h3 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-[#002b5c] tracking-tight leading-tight">
                    {subtitleText}
                  </h3>
                </section>
              );
            })()}

            <div className="space-y-12">
              {(() => {
                const cat = categories.find(c => c.id === selectedCategoryId);
                if (!cat) return null;

                const subCategories = cat.subCategories ? [...cat.subCategories].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) : [];
                const catProducts = products
                  .filter(p => p.categoryId === selectedCategoryId && p.is_enabled !== false && !p.isMarketingKit)
                  .sort(sortCatalogProducts);

                if (subCategories.length === 0) {
                  return (
                    <section className="px-4 md:px-8 lg:px-16">
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5 2xl:grid-cols-5 gap-4 md:gap-6">
                        {catProducts.map(p => <ProductCard key={p.id} product={p} />)}
                      </div>
                    </section>
                  );
                }

                return (
                  <div className="space-y-12">
                    {subCategories.map(sub => {
                      const subProducts = catProducts.filter(p => p.subCategoryId === sub.id);
                      if (subProducts.length === 0) return null;
                      return (
                        <section key={sub.id} className="px-4 md:px-8 lg:px-16">
                          <div className="text-center mb-6">
                            <h4 className="text-lg sm:text-2xl font-bold text-slate-800 tracking-wide relative inline-block after:content-[''] after:absolute after:-bottom-2 after:left-1/4 after:right-1/4 after:h-[2px] after:bg-slate-300 after:rounded-full">
                              {sub.name}
                            </h4>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5 2xl:grid-cols-5 gap-4 md:gap-6">
                            {subProducts.map(p => <ProductCard key={p.id} product={p} />)}
                          </div>
                        </section>
                      );
                    })}

                    {(() => {
                      const noSubProducts = catProducts.filter(p => !p.subCategoryId);
                      if (noSubProducts.length === 0) return null;
                      return (
                        <section className="px-4 md:px-8 lg:px-16">
                          <div className="text-center mb-6">
                            <h4 className="text-lg sm:text-2xl font-bold text-slate-400 tracking-wide relative inline-block after:content-[''] after:absolute after:-bottom-2 after:left-1/4 after:right-1/4 after:h-[2px] after:bg-slate-200 after:rounded-full">
                              Outros Produtos
                            </h4>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5 2xl:grid-cols-5 gap-4 md:gap-6">
                            {noSubProducts.map(p => <ProductCard key={p.id} product={p} />)}
                          </div>
                        </section>
                      );
                    })()}
                  </div>
                );
              })()}
            </div>

            {/* Seção de Vídeos de Uso da Categoria */}
            {(() => {
              const currentCat = categories.find(c => c.id === selectedCategoryId);
              const videos = currentCat?.videos || [];
              if (videos.length === 0) return null;

              const getYouTubeId = (url: string) => {
                if (!url) return null;
                const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=|shorts\/)([^#\&\?]*).*/;
                const match = url.match(regExp);
                return (match && match[2].length === 11) ? match[2] : null;
              };

              return (
                <section className="py-6 sm:py-8 px-4 md:px-8 lg:px-16 border-t border-slate-100 mt-4 sm:mt-6 bg-slate-50/50 rounded-[2rem] sm:rounded-[3rem]">
                  <div className="text-center mb-6 sm:mb-10">
                    <h2 className="text-lg sm:text-2xl font-bold text-slate-800 tracking-wide">Como usar</h2>
                    <p className="text-slate-400 font-medium text-xs sm:text-sm mt-1.5">Assista aos vídeos e descubra como um único produto pode transformar toda a sua rotina.</p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-6">
                    {videos.map((vid) => {
                      const ytId = getYouTubeId(vid.url);
                      const thumbUrl = ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : 'https://placehold.co/480x360';
                      return (
                        <div
                          key={vid.id}
                          onClick={() => ytId && setActiveVideoEmbed(ytId)}
                          className="group bg-white rounded-3xl border border-slate-100 overflow-hidden shadow-sm hover:shadow-lg transition-all duration-300 cursor-pointer flex flex-col h-full"
                        >
                          <div className="relative aspect-video bg-slate-100 overflow-hidden">
                            <img src={thumbUrl} alt={vid.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                            <div className="absolute inset-0 bg-black/30 flex items-center justify-center group-hover:bg-black/40 transition-colors">
                              <div className="w-12 h-12 rounded-full bg-white text-indigo-900 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className="ml-1 text-[#002b5c]">
                                  <polygon points="5 3 19 12 5 21 5 3" />
                                </svg>
                              </div>
                            </div>
                          </div>
                          <div className="p-2 sm:p-4 flex-1 flex flex-col justify-between">
                            <div>
                              <h4 className="font-bold text-slate-800 text-xs sm:text-sm leading-tight line-clamp-2">{vid.title}</h4>
                              {vid.description && <p className="text-[10px] sm:text-xs text-slate-500 mt-1 line-clamp-2 font-medium">{vid.description}</p>}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })()}
          </div>
        </div>
      ) : (
        <div className="space-y-16">
          {featuredSections.length > 0 ? (
            featuredSections.map((section, idx) => (
              <section key={section.category.id} className={`px-4 md:px-8 lg:px-16 ${idx > 0 ? 'pt-8' : ''}`}>
                <div className="flex items-center gap-4 mb-6">
                  <div className={`w-10 h-10 rounded-xl ${getCategoryColor(section.category.name)} text-white flex items-center justify-center shadow-md`}>
                    {getCategoryIcon(section.category.name)}
                  </div>
                  <h2 className="text-sm sm:text-lg font-bold text-slate-700 tracking-wide uppercase">{section.category.name}</h2>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5 2xl:grid-cols-5 gap-4 md:gap-6">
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
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5 2xl:grid-cols-5 gap-4 md:gap-6">
                {products.filter(p => p.is_enabled !== false && p.id !== 'p_kit_adesao' && !p.isAdhesionKit && !p.isMarketingKit).sort(sortCatalogProducts).map(p => <ProductCard key={p.id} product={p} />)}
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
                  <p className="text-slate-500 font-medium mt-2">Experiências reais dos nossos clientes</p>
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

      {/* Imagem informativa por categoria (ou rodapé global na home) */}
      {(() => {
        const currentCat = selectedCategoryId ? categories.find(c => c.id === selectedCategoryId) : null;
        if (!selectedCategoryId) {
          if (!footerImageUrl) return null;
          return (
            <section className="w-screen relative left-1/2 -translate-x-1/2 mt-12 overflow-hidden">
              <img
                key={footerImageUrl}
                src={footerImageUrl}
                alt="Informações da categoria"
                className="w-full h-auto block"
              />
            </section>
          );
        }

        if (!currentCat) return null;

        if (currentCat.infoImageUrlMobile) {
          return (
            <section className="w-screen relative left-1/2 -translate-x-1/2 mt-12 overflow-hidden">
              <img
                key={currentCat.infoImageUrlMobile}
                src={currentCat.infoImageUrlMobile}
                alt="Informações Mobile"
                className="w-full h-auto block sm:hidden"
              />
              <img
                key={currentCat.infoImageUrl || 'info-desktop'}
                src={currentCat.infoImageUrl || ''}
                alt="Informações Desktop"
                className="w-full h-auto hidden sm:block"
              />
            </section>
          );
        }

        if (currentCat.infoImageUrl) {
          return (
            <section className="w-screen relative left-1/2 -translate-x-1/2 mt-12 overflow-hidden">
              <img
                key={currentCat.infoImageUrl}
                src={currentCat.infoImageUrl}
                alt="Informações"
                className="w-full h-auto block"
              />
            </section>
          );
        }

        return null;
      })()}

      {/* Modal Iframe Player de Vídeo do YouTube */}
      {activeVideoEmbed && (
        <div
          className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-300"
          onClick={() => setActiveVideoEmbed(null)}
        >
          <div
            className="w-full max-w-4xl aspect-video bg-black rounded-3xl overflow-hidden shadow-2xl relative border border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setActiveVideoEmbed(null)}
              className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
            <iframe
              src={`https://www.youtube.com/embed/${activeVideoEmbed}?autoplay=1`}
              title="YouTube video player"
              frameBorder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className="w-full h-full"
            ></iframe>
          </div>
        </div>
      )}
    </div>
  );
};

export default StoreView;

