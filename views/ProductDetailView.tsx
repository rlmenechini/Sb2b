import React, { useState } from 'react';
import { Product, User, Testimonial } from '../types';
import {
  Plus, Minus, ShoppingBag, ArrowLeft, ShieldCheck,
  Star, ChevronDown, ChevronUp, CreditCard,
  MessageSquare, ChevronRight, ChevronLeft, User as UserIcon, Send, Sparkles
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
  const [quantity, setQuantity] = useState(1);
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
      const idx = product.sizes.indexOf(activeSize);
      if (idx !== -1 && product.variationImages[idx]) {
        initialImg = product.variationImages[idx];
      }
    }
    return initialImg;
  });
  const [openSection, setOpenSection] = useState<'eval' | null>(null);
  const [sizeError, setSizeError] = useState(false);
  const [openInfoSections, setOpenInfoSections] = useState<Record<string, boolean>>({});

  const isAromaCategory = categoryName?.toLowerCase() === 'kits premium dia das mães' || 
                          categoryName?.toLowerCase() === 'kits essenciais dia das mães';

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

  const { currentPrice, originalPriceForSize } = React.useMemo(() => {
    const basePrice = product.originalPrice || product.price;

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

        return {
          currentPrice: sizePrice,
          originalPriceForSize: originalPrice
        };
      }
    }

    return {
      currentPrice: product.discountPrice || product.price,
      originalPriceForSize: product.discountPrice ? basePrice : undefined
    };
  }, [product, selectedSize]);

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value);
    if (!isNaN(val)) {
      setQuantity(Math.max(1, val));
    } else {
      setQuantity(1);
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
        <div className="lg:col-span-6 flex flex-col space-y-7">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="text-[9px] font-black uppercase tracking-widest text-[#8F47EB] bg-purple-50 px-2 py-0.5 rounded-lg">{categoryName || 'Linha Onbio'}</span>
              <span className="text-[9px] font-black uppercase text-amber-600 bg-amber-50 px-2 py-0.5 rounded-lg flex items-center gap-1">
                <Star size={8} fill="currentColor" /> Best Seller
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-tight italic">{product.name}</h1>

            <div className="flex items-center gap-3 text-xs font-bold text-slate-450 uppercase tracking-wider">
              <span className="text-[#002b5c] font-black">ONBIO®</span>
              <span className="w-1.5 h-1.5 bg-slate-200 rounded-full"></span>
              <span>SKU: {product.sku || product.id.toUpperCase()}</span>
            </div>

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

          <div
            id="size-selector" className={`border-t pt-5 space-y-3 transition-all duration-300 ${
              sizeError ? 'border-red-400 bg-red-50/10 p-3 rounded-xl' : 'border-slate-100'
            } ${sizeError ? 'animate-shake' : ''}`}
          >
            <p className={`text-xs font-black uppercase tracking-widest flex items-center gap-1.5 ${
              sizeError ? 'text-red-500' : 'text-slate-450'
            }`}>
              <Plus size={12} className={sizeError ? 'text-red-500' : 'text-blue-600'} />
              {sizeError 
                ? (isAromaCategory ? 'Selecione um aroma para continuar' : 'Selecione um tamanho para continuar') 
                : (isAromaCategory ? 'Escolha o Aroma' : 'Escolha o tamanho')}
            </p>
            <div className="flex flex-wrap gap-2">
              {product.sizes?.map((size, idx) => {
                const imgOffset = product.images.length > (product.sizes?.length ?? 0)
                  ? product.images.length - (product.sizes?.length ?? 0)
                  : 0;
                const targetImg = product.images[idx + imgOffset] || product.images[idx];
                const isSoldOut = isVariationSoldOut(product, size);
                return (
                  <button
                    key={size}
                    disabled={isSoldOut}
                    onClick={() => { 
                      if (isSoldOut) return;
                      setSelectedSize(size); 
                      setSizeError(false);
                      setQuantity(1); 
                      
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

          <div className="space-y-2 bg-white p-4.5 rounded-xl border border-slate-100">
            {originalPriceForSize && Math.round(originalPriceForSize * 100) !== Math.round(currentPrice * 100) ? (
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-slate-400 uppercase tracking-widest">De:</span>
                  <p className="text-xs font-bold text-slate-450 line-through leading-none">R$ {formatCurrency(originalPriceForSize)}</p>
                  <span className="bg-red-50 text-red-600 px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest">
                    -{Math.round((1 - currentPrice / originalPriceForSize) * 100)}% OFF
                  </span>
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
          </div>

          {(() => {
            const isSelectedSoldOut = selectedSize ? isVariationSoldOut(product, selectedSize) : false;
            const isOverallSoldOut = product.stock <= 0 || isSelectedSoldOut;
            const currentVarStock = selectedSize ? getVariationStock(product, selectedSize) : undefined;

            const isSingleUnit = isSingleUnitProduct(product);
            return (
              <div className="flex flex-wrap gap-4 pt-3 items-center">
                <div className={`flex items-center border rounded-xl overflow-hidden bg-white h-12 shadow-sm ${isOverallSoldOut || isSingleUnit ? 'opacity-70 border-slate-100' : 'border-slate-200 focus-within:border-slate-450'}`}>
                  <button 
                    disabled={isOverallSoldOut || isSingleUnit}
                    onClick={() => setQuantity(prev => Math.max(1, prev - 1))} 
                    className="w-10 h-full hover:bg-slate-50 text-slate-400 flex items-center justify-center border-r border-slate-100 transition-colors disabled:cursor-not-allowed"
                  >
                    <Minus size={14} />
                  </button>
                  <input
                    type="number"
                    min="1"
                    max={isSingleUnit ? 1 : (currentVarStock !== undefined ? currentVarStock : undefined)}
                    disabled={isOverallSoldOut || isSingleUnit}
                    value={isSingleUnit ? 1 : quantity}
                    onChange={handleQuantityChange}
                    className="w-12 text-center font-black text-slate-950 outline-none h-full bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none disabled:cursor-not-allowed text-base"
                  />
                  <button 
                    disabled={isOverallSoldOut || isSingleUnit || (currentVarStock !== undefined && quantity >= currentVarStock)}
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
