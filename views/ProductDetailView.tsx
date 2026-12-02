import React, { useState } from 'react';
import { Product, User, Testimonial } from '../types';
import {
  Plus, Minus, ShoppingBag, ArrowLeft, ShieldCheck,
  Star, ChevronDown, ChevronUp, CreditCard,
  MessageSquare, ChevronRight, ChevronLeft, User as UserIcon, Send, Sparkles,
  Truck, Clock, Package, Tag, PlayCircle, Layers, Download
} from 'lucide-react';
import { Alert } from '../components/Alert';
import { getVariationStock, isVariationSoldOut } from '../src/utils/stock';
import { isSingleUnitProduct } from '../src/utils/singleUnitRule';

interface ProductDetailViewProps {
  product: Product;
  categoryName?: string;
  onAddToCart: (p: Product, qty: number, variation?: string, size?: string) => void;
  onBack: () => void;
  currentUser: User | null;
  testimonials: Testimonial[];
  onAddTestimonial: (t: Testimonial) => void;
  initialSize?: string;
}

const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  product, categoryName, onAddToCart, onBack, currentUser, testimonials, onAddTestimonial, initialSize
}) => {
  const minQty = Math.max(1, Number(product.minOrderQty || 1));
  const maxQty = product.maxOrderQty && product.maxOrderQty > 0 ? Number(product.maxOrderQty) : undefined;
  const [quantity, setQuantity] = useState(minQty);
  const [selectedSize, setSelectedSize] = useState(() => {
    if (initialSize && product.sizes?.includes(initialSize)) {
      return initialSize;
    }
    if (product.sizes && product.sizes.length === 1) {
      return product.sizes[0];
    }
    return '';
  });
  
  const [mainImage, setMainImage] = useState(() => {
    let initialImg = product.images[0];
    let activeSize = '';
    
    if (initialSize && product.sizes?.includes(initialSize)) {
      activeSize = initialSize;
    } else if (product.sizes && product.sizes.length === 1) {
      activeSize = product.sizes[0];
    }

    if (activeSize && product.sizes && product.variationImages) {
      if (product.variationImages[activeSize]) {
        initialImg = product.variationImages[activeSize];
      } else {
        const idx = product.sizes.indexOf(activeSize);
        if (idx !== -1 && (product.variationImages as any)[idx]) {
          initialImg = (product.variationImages as any)[idx];
        }
      }
    }
    return initialImg;
  });
  const [openSection, setOpenSection] = useState<'eval' | null>(null);
  const [sizeError, setSizeError] = useState(false);
  const [openInfoSections, setOpenInfoSections] = useState<Record<string, boolean>>({ specs: true });

  const isAromaCategory = categoryName?.toLowerCase() === 'kits premium dia das mães' || 
                          categoryName?.toLowerCase() === 'kits essenciais dia das mães';
  const variationAxisLabel = product.variationLabels?.[0]?.trim() || (isAromaCategory ? 'Aroma' : 'Tamanho / Opção');

  const sortedWholesaleTiers = React.useMemo(() => {
    return (product.wholesaleTiers || [])
      .filter(t => t.minQty > 0 && t.price > 0)
      .sort((a, b) => a.minQty - b.minQty);
  }, [product.wholesaleTiers]);

  const getVideoEmbedUrl = (url?: string): { type: 'iframe' | 'video'; src: string } | null => {
    if (!url || !url.trim()) return null;
    const trimmed = url.trim();
    const ytMatch = trimmed.match(/^.*(youtu\.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=|shorts\/)([^#&?]{11}).*/);
    if (ytMatch?.[2]) return { type: 'iframe', src: `https://www.youtube.com/embed/${ytMatch[2]}` };
    const vimeoMatch = trimmed.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vimeoMatch?.[1]) return { type: 'iframe', src: `https://player.vimeo.com/video/${vimeoMatch[1]}` };
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(trimmed)) return { type: 'video', src: trimmed };
    return null;
  };
  const videoEmbed = React.useMemo(() => getVideoEmbedUrl(product.videoUrl), [product.videoUrl]);

  // Review form state
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const productReviews = testimonials.filter(t => t.productId === product.id && t.status === 'APPROVED');

  const formatCurrency = (value: number) => {
    return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const { currentPrice, originalPriceForSize, activeWholesaleTier } = React.useMemo(() => {
    const basePrice = product.originalPrice || product.price;
    let resolvedCurrent = product.discountPrice || product.price;
    let resolvedOriginal: number | undefined = product.discountPrice ? basePrice : undefined;

    if (product.sizes && product.sizePrices && selectedSize) {
      const idx = product.sizes.indexOf(selectedSize);
      if (idx !== -1 && product.sizePrices[idx] !== undefined) {
        let sizePrice = product.sizePrices[idx];
        let originalPrice = undefined;

        if (product.originalSizePrices && product.originalSizePrices[idx] !== undefined) {
          originalPrice = product.originalSizePrices[idx];
        }
        else if (product.originalPrice && product.discountPrice && product.originalPrice > 0) {
          const discountRatio = product.discountPrice / product.originalPrice;
          originalPrice = sizePrice;
          sizePrice = Number((sizePrice * discountRatio).toFixed(2));
        }
        else if (product.originalSizePrices) {
          originalPrice = product.originalSizePrices[idx];
        }

        resolvedCurrent = sizePrice;
        resolvedOriginal = originalPrice;
      }
    }

    // Faixa de atacado B2B ativa pela quantidade selecionada
    const matchingTier = [...sortedWholesaleTiers]
      .reverse()
      .find(t => quantity >= t.minQty && t.price < resolvedCurrent);

    if (matchingTier) {
      resolvedOriginal = resolvedOriginal || resolvedCurrent;
      resolvedCurrent = matchingTier.price;
    } else if (!resolvedOriginal && product.compareAtPrice && product.compareAtPrice > resolvedCurrent) {
      resolvedOriginal = product.compareAtPrice;
    }

    return {
      currentPrice: resolvedCurrent,
      originalPriceForSize: resolvedOriginal,
      activeWholesaleTier: matchingTier || null
    };
  }, [product, selectedSize, quantity, sortedWholesaleTiers]);

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value);
    const maxStock = selectedSize ? getVariationStock(product, selectedSize) : undefined;
    const upperBound = [maxStock, maxQty].filter((v): v is number => v !== undefined && v > 0).reduce((a, b) => Math.min(a, b), Infinity);
    if (!isNaN(val)) {
      const clamped = Number.isFinite(upperBound) ? Math.min(upperBound, val) : val;
      setQuantity(Math.max(minQty, clamped));
    } else {
      setQuantity(minQty);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment) return;

    setIsSubmitting(true);
    try {
      const newReview: Testimonial = {
        id: `rev_${Date.now()}`,
        name: currentUser?.name || 'Cliente',
        role: currentUser?.role === 'CUSTOMER' ? 'Cliente' : 'Afiliado',
        content: comment,
        rating: rating,
        avatar: undefined,
        status: 'PENDING',
        userId: currentUser?.id,
        productId: product.id
      };

      await onAddTestimonial(newReview);
      setSuccessMessage('Avaliação enviada com sucesso! Ela será exibida após aprovação.');
      setComment('');
      setRating(5);
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err) {
      setErrorMessage('Erro ao enviar avaliação.');
      setTimeout(() => setErrorMessage(null), 5000);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto pb-20 px-4 sm:px-6 lg:px-8 animate-in fade-in">
      {(successMessage || errorMessage) && (
        <div className="fixed top-8 left-1/2 -translate-x-1/2 z-[100] w-full max-w-md px-4 pointer-events-none">
          <div className="pointer-events-auto">
            {successMessage && <Alert type="success" message={successMessage} />}
            {errorMessage && <Alert type="error" message={errorMessage} />}
          </div>
        </div>
      )}

      {/* Breadcrumb simulado conforme imagem */}
      <nav className="flex items-center gap-2 text-xs text-slate-400 font-black uppercase tracking-wider mb-6 pb-4 border-b border-slate-50">
        <button onClick={onBack} className="hover:text-[#002b5c] transition-colors">Home</button>
        <ChevronRight size={8} />
        <button onClick={onBack} className="hover:text-[#002b5c] transition-colors">Produtos</button>
        <ChevronRight size={8} />
        <span className="text-[#002b5c] font-black">{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* COLUNA 1: Galeria Vertical */}
        <div className="lg:col-span-1 hidden lg:flex flex-col gap-3.5 items-center">
          <button className="text-slate-350 hover:text-[#002b5c] transition-colors">
            <ChevronUp size={18} />
          </button>
          <div className="flex flex-col gap-2.5">
            {product.images.map((img, i) => (
              <button
                key={i}
                onClick={() => setMainImage(img)}
                className={`w-16 h-16 rounded-xl overflow-hidden border-2 transition-all p-1 bg-white flex items-center justify-center hover:scale-[1.02] shadow-sm ${mainImage === img ? 'border-[#002b5c] scale-[1.03]' : 'border-slate-100 hover:border-slate-350'}`}
              >
                <img src={img} className="w-full h-full object-contain" />
              </button>
            ))}
          </div>
          <button className="text-slate-350 hover:text-[#002b5c] transition-colors">
            <ChevronDown size={18} />
          </button>
        </div>

        {/* COLUNA 2: Imagem Principal */}
        <div className="lg:col-span-5">
          <div className="bg-white rounded-2xl overflow-hidden aspect-square flex items-center justify-center p-6 sm:p-10 relative group transition-all duration-300">
            <img
              key={mainImage}
              src={mainImage}
              alt={product.name}
              className="w-full h-full object-contain mix-blend-multiply group-hover:scale-105 transition-transform duration-500"
            />
            {product.discountPrice && (
              <div className="absolute top-4 left-4 bg-emerald-600 text-white px-3 py-1 rounded-xl font-black text-[9px] uppercase tracking-widest shadow-md flex items-center gap-1 animate-pulse">
                <Sparkles size={11} /> Desconto Ativo
              </div>
            )}
          </div>
          {/* Thumbnails para mobile */}
          <div className="flex lg:hidden gap-2 mt-4 overflow-x-auto pb-2 scrollbar-hide">
            {product.images.map((img, i) => (
              <button
                key={i}
                onClick={() => setMainImage(img)}
                className={`w-14 h-14 rounded-xl overflow-hidden border-2 shrink-0 p-1 bg-white ${mainImage === img ? 'border-[#002b5c]' : 'border-slate-100'}`}
              >
                <img src={img} className="w-full h-full object-contain" />
              </button>
            ))}
          </div>
        </div>

        {/* COLUNA 3: Informações */}
        <div className="lg:col-span-6 flex flex-col space-y-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[9px] font-black uppercase tracking-widest text-[#002b5c] bg-slate-100 px-2.5 py-1 rounded-lg">{categoryName || 'Catálogo'}</span>
              {product.customBadge && (
                <span className="text-[9px] font-black uppercase tracking-wider text-white bg-[#002b5c] px-2.5 py-1 rounded-lg">
                  {product.customBadge}
                </span>
              )}
              {product.isFeatured && (
                <span className="text-[9px] font-black uppercase text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg flex items-center gap-1">
                  <Star size={9} fill="currentColor" /> Destaque
                </span>
              )}
              {product.freeShipping && (
                <span className="text-[9px] font-black uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg flex items-center gap-1">
                  <Truck size={10} /> Frete Grátis
                </span>
              )}
              {product.productType === 'DIGITAL' && (
                <span className="text-[9px] font-black uppercase text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-lg flex items-center gap-1">
                  <Download size={10} /> Entrega Digital
                </span>
              )}
              {product.productType === 'KIT' && (
                <span className="text-[9px] font-black uppercase text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-lg flex items-center gap-1">
                  <Package size={10} /> Kit / Combo
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-tight italic">{product.name}</h1>

            {product.shortDescription && (
              <p className="text-sm font-medium text-slate-600 leading-relaxed">
                {product.shortDescription}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-500 uppercase tracking-wider">
              <span className="text-[#002b5c] font-black">{product.brand || 'OFICIAL'}</span>
              <span className="w-1.5 h-1.5 bg-slate-200 rounded-full"></span>
              <span>SKU: {product.sku || product.id.toUpperCase()}</span>
              {product.gtinEan && (
                <>
                  <span className="w-1.5 h-1.5 bg-slate-200 rounded-full"></span>
                  <span>EAN: {product.gtinEan}</span>
                </>
              )}
              {product.unitOfMeasure && product.unitOfMeasure !== 'UN' && (
                <>
                  <span className="w-1.5 h-1.5 bg-slate-200 rounded-full"></span>
                  <span>UN: {product.unitOfMeasure}</span>
                </>
              )}
            </div>

            {product.handlingDays && product.handlingDays > 0 ? (
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-lg">
                <Clock size={12} /> Prazo adicional de preparo: +{product.handlingDays} {product.handlingDays === 1 ? 'dia útil' : 'dias úteis'}
              </div>
            ) : null}

            <div className="flex items-center gap-4 pt-1">
              <div className="flex gap-0.5">
                {[...Array(5)].map((_, i) => (
                  <Star
                    key={i}
                    size={14}
                    className={i < (productReviews.reduce((acc, r) => acc + r.rating, 0) / productReviews.length || 0) ? "text-amber-400" : "text-slate-200"}
                    fill={i < (productReviews.reduce((acc, r) => acc + r.rating, 0) / productReviews.length || 0) ? "currentColor" : "none"}
                  />
                ))}
              </div>
              <button
                onClick={() => {
                  setOpenSection('eval');
                  setTimeout(() => {
                    document.getElementById('reviews-anchor')?.scrollIntoView({ behavior: 'smooth' });
                  }, 200);
                }}
                className="text-[#002b5c] text-xs font-black uppercase tracking-wider hover:underline"
              >
                {productReviews.length} {productReviews.length === 1 ? 'Opinião' : 'Opiniões'}
              </button>
            </div>
          </div>

          {product.sizes && product.sizes.length > 0 && (
          <div
            id="size-selector" className={`border-t pt-5 space-y-3 transition-all duration-300 ${
              sizeError ? 'border-red-400 bg-red-50/10 p-3 rounded-xl' : 'border-slate-100'
            } ${sizeError ? 'animate-shake' : ''}`}
          >
            <p className={`text-xs font-black uppercase tracking-widest flex items-center gap-1.5 ${
              sizeError ? 'text-red-500' : 'text-slate-500'
            }`}>
              <Plus size={12} className={sizeError ? 'text-red-500' : 'text-blue-600'} />
              {sizeError 
                ? `Selecione ${variationAxisLabel} para continuar` 
                : `Escolha: ${variationAxisLabel}`}
            </p>
            <div className="flex flex-wrap gap-2">
              {product.sizes.map((size, idx) => {
                const imgOffset = product.images.length > (product.sizes?.length ?? 0)
                  ? product.images.length - (product.sizes?.length ?? 0)
                  : 0;
                const targetImg = product.images[idx + imgOffset] || product.images[idx];
                const isSoldOut = product.trackStock === false || product.allowBackorder ? false : isVariationSoldOut(product, size);
                return (
                  <button
                    key={size}
                    disabled={isSoldOut}
                    onClick={() => { 
                      if (isSoldOut) return;
                      setSelectedSize(size); 
                      setSizeError(false);
                      setQuantity(minQty); 
                      
                      const varImage = product.variationImages?.[size];
                      if (varImage) {
                        setMainImage(varImage);
                      } else if (targetImg) {
                        setMainImage(targetImg);
                      }
                    }}
                    className={`px-4 py-2.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all border shadow-sm ${
                      isSoldOut
                        ? 'bg-slate-100 text-slate-400 border-slate-200 line-through cursor-not-allowed opacity-60'
                        : selectedSize === size
                          ? 'bg-[#002b5c] text-white border-[#002b5c] scale-[1.03]'
                          : sizeError
                            ? 'bg-white text-red-500 border-red-200 hover:border-red-400 hover:bg-red-50/20'
                            : 'bg-white text-slate-600 border-slate-100 hover:border-slate-350 hover:bg-slate-50'
                    }`}
                  >
                    {size} {isSoldOut && '(Esgotado)'}
                  </button>
                );
              })}
            </div>
          </div>
          )}

          <div className="space-y-3 bg-white p-4.5 rounded-xl border border-slate-100">
            {originalPriceForSize && Math.round(originalPriceForSize * 100) !== Math.round(currentPrice * 100) ? (
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-black text-slate-400 uppercase tracking-widest">De:</span>
                  <p className="text-xs font-bold text-slate-450 line-through leading-none">R$ {formatCurrency(originalPriceForSize)}</p>
                  <span className="bg-red-50 text-red-600 px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest">
                    -{Math.round((1 - currentPrice / originalPriceForSize) * 100)}% OFF
                  </span>
                  {activeWholesaleTier && (
                    <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider">
                      Atacado ({activeWholesaleTier.minQty}+ un.)
                    </span>
                  )}
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-black text-emerald-600 uppercase tracking-widest">Por apenas:</span>
                  <p className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tighter">R$ {formatCurrency(currentPrice)}</p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col">
                <span className="text-xs font-black text-slate-450 uppercase tracking-widest">Valor Unitário</span>
                <p className="text-3xl sm:text-4xl font-black text-[#002b5c] tracking-tighter">R$ {formatCurrency(currentPrice)}</p>
              </div>
            )}

            {/* Tabela de Preços Atacado Progressivo (B2B) */}
            {sortedWholesaleTiers.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-emerald-700 flex items-center gap-1.5">
                  <Layers size={12} /> Desconto Progressivo no Atacado (clique para selecionar)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {sortedWholesaleTiers.map((tier, i) => {
                    const isActive = activeWholesaleTier?.minQty === tier.minQty;
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setQuantity(Math.max(minQty, tier.minQty))}
                        className={`text-left px-3 py-2 rounded-xl border transition-all ${
                          isActive
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-emerald-50/50 text-slate-800 border-emerald-200 hover:bg-emerald-50'
                        }`}
                      >
                        <div className={`text-[10px] font-black uppercase tracking-wider ${isActive ? 'text-emerald-100' : 'text-emerald-700'}`}>
                          A partir de {tier.minQty} un.
                        </div>
                        <div className="text-sm font-black mt-0.5">
                          R$ {formatCurrency(tier.price)}<span className="text-[10px] font-bold opacity-80">/un</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {(() => {
            const isSelectedSoldOut = product.trackStock === false || product.allowBackorder
              ? false
              : (selectedSize ? isVariationSoldOut(product, selectedSize) : product.stock <= 0);
            const isOverallSoldOut = isSelectedSoldOut;
            const currentVarStock = product.trackStock === false || product.allowBackorder
              ? undefined
              : (selectedSize ? getVariationStock(product, selectedSize) : undefined);

            const isSingleUnit = isSingleUnitProduct(product);
            const upperLimit = [currentVarStock, maxQty].filter((v): v is number => v !== undefined && v > 0).reduce((a, b) => Math.min(a, b), Infinity);
            return (
              <div className="space-y-2 pt-1">
              <div className="flex flex-wrap gap-4 items-center">
                <div className={`flex items-center border rounded-xl overflow-hidden bg-white h-12 shadow-sm ${isOverallSoldOut || isSingleUnit ? 'opacity-70 border-slate-100' : 'border-slate-200 focus-within:border-slate-450'}`}>
                  <button 
                    disabled={isOverallSoldOut || isSingleUnit || quantity <= minQty}
                    onClick={() => setQuantity(prev => Math.max(minQty, prev - 1))} 
                    className="w-10 h-full hover:bg-slate-50 text-slate-400 flex items-center justify-center border-r border-slate-100 transition-colors disabled:cursor-not-allowed"
                  >
                    <Minus size={14} />
                  </button>
                  <input
                    type="number"
                    min={minQty}
                    max={isSingleUnit ? 1 : (Number.isFinite(upperLimit) ? upperLimit : undefined)}
                    disabled={isOverallSoldOut || isSingleUnit}
                    value={isSingleUnit ? 1 : quantity}
                    onChange={handleQuantityChange}
                    className="w-12 text-center font-black text-slate-950 outline-none h-full bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none disabled:cursor-not-allowed text-base"
                  />
                  <button 
                    disabled={isOverallSoldOut || isSingleUnit || (Number.isFinite(upperLimit) && quantity >= upperLimit)}
                    onClick={() => setQuantity(prev => prev + 1)} 
                    title={isSingleUnit ? 'Limite de 1 unidade por pedido' : undefined}
                    className="w-10 h-full hover:bg-slate-50 text-slate-400 flex items-center justify-center border-l border-slate-100 transition-colors disabled:cursor-not-allowed"
                  >
                    <Plus size={14} />
                  </button>
                </div>

                <button
                  disabled={isOverallSoldOut}
                  onClick={() => {
                    const hasSizes = product.sizes && product.sizes.length > 0;
                    if (hasSizes && !selectedSize) {
                      setSizeError(true);
                      setTimeout(() => setSizeError(false), 3000);
                      document.getElementById('size-selector')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      return;
                    }
                    if (isSelectedSoldOut) return;
                    onAddToCart(product, quantity, '', selectedSize);
                    setSuccessMessage('Item adicionado ao carrinho!');
                    setTimeout(() => setSuccessMessage(null), 3000);
                  }}
                  className={`flex-1 h-12 rounded-xl font-black text-xs sm:text-sm uppercase tracking-widest transition-all shadow-md flex items-center justify-center gap-2 ${
                    isOverallSoldOut 
                    ? 'bg-slate-100 text-slate-450 cursor-not-allowed border border-slate-100 shadow-none' 
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white hover:shadow-emerald-500/10 active:scale-[0.98]'
                  }`}
                >
                  <ShoppingBag size={14} />
                  {isOverallSoldOut ? (isSelectedSoldOut ? 'Variação Esgotada' : 'Produto Esgotado') : 'Adicionar ao Carrinho'}
                </button>
              </div>
              {(minQty > 1 || maxQty) && !isSingleUnit && (
                <p className="text-[11px] font-bold text-slate-500">
                  {minQty > 1 ? `Pedido mínimo: ${minQty} un.` : ''}
                  {minQty > 1 && maxQty ? ' • ' : ''}
                  {maxQty ? `Limite máximo: ${maxQty} un. por pedido` : ''}
                </p>
              )}
              </div>
            );
          })()}

          {/* SEÇÃO DE INFORMAÇÕES DO PRODUTO (ACORDEÕES EM LISTA) */}
          <div className="pt-8 border-t border-slate-100">
            {/* 1. Descrição Geral */}
            <div className="border-b border-slate-100">
              <button
                type="button"
                onClick={() => setOpenInfoSections(prev => ({ ...prev, desc: !prev.desc }))}
                className="w-full flex items-center justify-between py-4 text-left text-xs sm:text-sm font-black text-slate-800 tracking-wider hover:text-[#002b5c] transition-colors"
              >
                <span>Descrição Geral</span>
                {openInfoSections.desc ? <ChevronUp size={14} className="text-slate-400" /> : <ChevronDown size={14} className="text-slate-400" />}
              </button>
              {openInfoSections.desc && (
                <div className="pb-4 animate-in slide-in-from-top-1 duration-200">
                  <p className="text-sm text-slate-500 font-medium leading-relaxed whitespace-pre-wrap">
                    {product.description}
                  </p>
                </div>
              )}
            </div>

            {/* 2. Modo de Uso */}
            {product.usageInstructions && (
              <div className="border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => setOpenInfoSections(prev => ({ ...prev, usage: !prev.usage }))}
                  className="w-full flex items-center justify-between py-2.5 text-left text-[11px] font-black text-slate-800 tracking-wider hover:text-[#002b5c] transition-colors"
                >
                  <span>Modo de Uso</span>
                  {openInfoSections.usage ? <ChevronUp size={14} className="text-slate-400" /> : <ChevronDown size={14} className="text-slate-400" />}
                </button>
                {openInfoSections.usage && (
                  <div className="pb-4 animate-in slide-in-from-top-1 duration-200">
                    <p className="text-xs text-slate-500 font-medium leading-relaxed whitespace-pre-wrap">
                      {product.usageInstructions}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* 3. Info. Importantes */}
            {product.importantInfo && (
              <div className="border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => setOpenInfoSections(prev => ({ ...prev, info: !prev.info }))}
                  className="w-full flex items-center justify-between py-2.5 text-left text-[11px] font-black text-slate-800 tracking-wider hover:text-[#002b5c] transition-colors"
                >
                  <span>Info. Importantes</span>
                  {openInfoSections.info ? <ChevronUp size={14} className="text-slate-400" /> : <ChevronDown size={14} className="text-slate-400" />}
                </button>
                {openInfoSections.info && (
                  <div className="pb-4 animate-in slide-in-from-top-1 duration-200">
                    <p className="text-xs text-slate-500 font-medium leading-relaxed whitespace-pre-wrap">
                      {product.importantInfo}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* 4. Itens Inclusos */}
            {product.includedItems && (
              <div className="border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => setOpenInfoSections(prev => ({ ...prev, items: !prev.items }))}
                  className="w-full flex items-center justify-between py-2.5 text-left text-[11px] font-black text-slate-800 tracking-wider hover:text-[#002b5c] transition-colors"
                >
                  <span>Itens Inclusos</span>
                  {openInfoSections.items ? <ChevronUp size={14} className="text-slate-400" /> : <ChevronDown size={14} className="text-slate-400" />}
                </button>
                {openInfoSections.items && (
                  <div className="pb-4 animate-in slide-in-from-top-1 duration-200">
                    <p className="text-xs text-slate-500 font-medium leading-relaxed whitespace-pre-wrap">
                      {product.includedItems}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* 5. Ficha Técnica Dinâmica (Multi-Nicho) */}
            {product.attributes && product.attributes.length > 0 && (
              <div className="border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => setOpenInfoSections(prev => ({ ...prev, specs: !prev.specs }))}
                  className="w-full flex items-center justify-between py-3 text-left text-xs font-black text-slate-800 tracking-wider hover:text-[#002b5c] transition-colors"
                >
                  <span>Ficha Técnica</span>
                  {openInfoSections.specs ? <ChevronUp size={14} className="text-slate-400" /> : <ChevronDown size={14} className="text-slate-400" />}
                </button>
                {openInfoSections.specs && (
                  <div className="pb-4 animate-in slide-in-from-top-1 duration-200">
                    <div className="rounded-xl border border-slate-100 overflow-hidden">
                      <table className="w-full text-xs">
                        <tbody>
                          {product.attributes.map((attr, idx) => (
                            <tr key={idx} className={idx % 2 === 0 ? 'bg-slate-50/70' : 'bg-white'}>
                              <td className="px-3.5 py-2.5 font-black text-slate-700 w-2/5 border-r border-slate-100">
                                {attr.key}
                              </td>
                              <td className="px-3.5 py-2.5 font-medium text-slate-600">
                                {attr.value}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 6. Composição do Kit / Combo */}
            {product.kitItems && product.kitItems.length > 0 && (
              <div className="border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => setOpenInfoSections(prev => ({ ...prev, kit: !prev.kit }))}
                  className="w-full flex items-center justify-between py-3 text-left text-xs font-black text-slate-800 tracking-wider hover:text-[#002b5c] transition-colors"
                >
                  <span>Composição do Kit ({product.kitItems.length} {product.kitItems.length === 1 ? 'item' : 'itens'})</span>
                  {openInfoSections.kit ? <ChevronUp size={14} className="text-slate-400" /> : <ChevronDown size={14} className="text-slate-400" />}
                </button>
                {openInfoSections.kit && (
                  <div className="pb-4 space-y-1.5 animate-in slide-in-from-top-1 duration-200">
                    {product.kitItems.map((ki, idx) => (
                      <div key={idx} className="flex items-center justify-between px-3 py-2 bg-slate-50 rounded-lg text-xs">
                        <span className="font-bold text-slate-800">{ki.name || ki.productId}</span>
                        <span className="font-black text-[#002b5c] bg-white px-2 py-0.5 rounded border border-slate-200">{ki.qty}x</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 7. Vídeo Demonstrativo */}
            {videoEmbed && (
              <div className="border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => setOpenInfoSections(prev => ({ ...prev, video: !prev.video }))}
                  className="w-full flex items-center justify-between py-3 text-left text-xs font-black text-slate-800 tracking-wider hover:text-[#002b5c] transition-colors"
                >
                  <span className="flex items-center gap-1.5"><PlayCircle size={14} className="text-[#002b5c]" /> Vídeo do Produto</span>
                  {openInfoSections.video ? <ChevronUp size={14} className="text-slate-400" /> : <ChevronDown size={14} className="text-slate-400" />}
                </button>
                {openInfoSections.video && (
                  <div className="pb-4 animate-in slide-in-from-top-1 duration-200">
                    <div className="aspect-video w-full rounded-xl overflow-hidden bg-slate-900 border border-slate-200">
                      {videoEmbed.type === 'iframe' ? (
                        <iframe
                          src={videoEmbed.src}
                          title={`Vídeo - ${product.name}`}
                          frameBorder="0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="w-full h-full"
                        />
                      ) : (
                        <video src={videoEmbed.src} controls className="w-full h-full object-contain" />
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tags de Busca */}
            {product.tags && product.tags.length > 0 && (
              <div className="pt-4 pb-2 flex flex-wrap items-center gap-1.5">
                <Tag size={12} className="text-slate-400 mr-1" />
                {product.tags.map((t, i) => (
                  <span key={i} className="text-[10px] font-bold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full">
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* AVALIAÇÕES */}
          <div id="reviews-anchor" className="border-b border-slate-100">
            <button
              onClick={() => setOpenSection(openSection === 'eval' ? null : 'eval')}
              className="w-full flex items-center justify-between py-2.5 text-left text-[11px] font-black text-slate-800 tracking-wider hover:text-[#002b5c] transition-colors"
            >
              Avaliações ({productReviews.length}) {openSection === 'eval' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            {openSection === 'eval' && (
              <div className="pb-10 pt-4 animate-in slide-in-from-top-2 duration-300 space-y-8">
                {/* Form de Avaliação */}
                {currentUser ? (
                  <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100">
                    <h4 className="text-[11px] font-black uppercase text-slate-900 mb-4 tracking-tight">Avaliar este produto</h4>
                    <form onSubmit={handleSubmitReview} className="space-y-4">
                      <div className="flex items-center gap-2">
                        {[...Array(5)].map((_, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setRating(i + 1)}
                            className="transition-transform hover:scale-110"
                          >
                            <Star
                              size={20}
                              className={i < rating ? "text-amber-400" : "text-slate-200"}
                              fill={i < rating ? "currentColor" : "none"}
                            />
                          </button>
                        ))}
                        <span className="text-[10px] font-bold text-slate-400 ml-2 uppercase">{rating} estrelas</span>
                      </div>
                      <textarea
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Conte sua experiência com este produto..."
                        required
                        className="w-full bg-white border border-slate-200 rounded-xl p-4 text-xs font-medium text-slate-900 outline-none focus:border-[#002b5c] transition-colors resize-none h-24"
                      />
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full bg-[#002b5c] text-white h-12 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-50 transition-all"
                      >
                        <Send size={14} /> {isSubmitting ? 'Enviando...' : 'Publicar Avaliação'}
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="bg-blue-50/50 rounded-2xl p-8 border border-blue-100/50 text-center relative overflow-hidden">
                    <div className="relative z-10 flex flex-col items-center">
                      <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center shadow-sm mb-4">
                        <UserIcon size={20} className="text-blue-500" />
                      </div>
                      <p className="text-blue-700 font-black text-sm mb-1 uppercase tracking-tight">Faça login para avaliar este produto</p>
                      <p className="text-blue-500 font-black text-[10px] uppercase tracking-widest">Queremos saber sua experiência!</p>
                    </div>
                    <div className="absolute -bottom-6 -right-6 text-slate-200/40 pointer-events-none">
                      <MessageSquare size={120} />
                    </div>
                  </div>
                )}

                {/* Listagem de Avaliações */}
                <div className="space-y-6">
                  {productReviews.length > 0 ? (
                    productReviews.map((rev) => (
                      <div key={rev.id} className="border-b border-slate-50 pb-6 last:border-0">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 bg-slate-100 text-[#002b5c] rounded-full flex items-center justify-center text-[10px] font-black uppercase">
                              {rev.name.charAt(0)}
                            </div>
                            <div>
                              <p className="text-xs font-black text-slate-900 leading-none">{rev.name}</p>
                              <div className="flex gap-0.5 mt-1">
                                {[...Array(5)].map((_, i) => (
                                  <Star
                                    key={i}
                                    size={10}
                                    className={i < rev.rating ? "text-amber-400" : "text-slate-200"}
                                    fill={i < rev.rating ? "currentColor" : "none"}
                                  />
                                ))}
                              </div>
                            </div>
                          </div>
                          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Verificado</span>
                        </div>
                        <p className="text-xs text-slate-600 font-medium leading-relaxed italic">"{rev.content}"</p>
                      </div>
                    ))
                  ) : (
                    <div className="flex flex-col items-center justify-center text-slate-300 py-4">
                      <MessageSquare size={40} strokeWidth={1} className="mb-4 opacity-50" />
                      <p className="text-[10px] font-black uppercase tracking-widest">Nenhuma avaliação publicada ainda.</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProductDetailView;
