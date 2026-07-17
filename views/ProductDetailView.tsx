
import React, { useState } from 'react';
import { Product, User, Testimonial } from '../types';
import {
  Plus, Minus, ShoppingBag, ArrowLeft, ShieldCheck,
  Star, ChevronDown, ChevronUp, CreditCard,
  MessageSquare, ChevronRight, ChevronLeft, User as UserIcon, Send, Sparkles
} from 'lucide-react';
import { Alert } from '../components/Alert';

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
    return '';
  });
  const [mainImage, setMainImage] = useState(product.images[0]);
  const [openSection, setOpenSection] = useState<'eval' | null>(null);
  const [sizeError, setSizeError] = useState(false);
  const [activeInfoTab, setActiveInfoTab] = useState<'desc' | 'usage' | 'info' | 'items'>('desc');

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
    // Definimos o preço base real do produto (sempre o originalPrice se existir)
    const basePrice = product.originalPrice || product.price;

    if (product.sizes && product.sizePrices && selectedSize) {
      const idx = product.sizes.indexOf(selectedSize);
      if (idx !== -1 && product.sizePrices[idx] !== undefined) {
        let sizePrice = product.sizePrices[idx];
        let originalPrice = undefined;

        // Caso 1: Desconto PROMOCIONAL (definido pelo admin no cadastro do produto)
        if (product.originalSizePrices && product.originalSizePrices[idx] !== undefined) {
          originalPrice = product.originalSizePrices[idx];
          // O sizePrice já é o valor com desconto
        }
        // Caso 2: Desconto de AFILIADO (proporcional ou injetado via App.tsx)
        else if (product.originalPrice && product.discountPrice && product.originalPrice > 0) {
          const discountRatio = product.discountPrice / product.originalPrice;
          originalPrice = sizePrice;
          sizePrice = Number((sizePrice * discountRatio).toFixed(2));
        }
        // Caso 3: Fallback para quando o desconto de AFILIADO foi aplicado diretamente no sizePrices (nova lógica de App.tsx)
        else if (product.originalSizePrices) {
          originalPrice = product.originalSizePrices[idx];
          // sizePrice já é o valor com desconto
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
    <div className="max-w-7xl mx-auto pb-20 animate-in fade-in">
      {(successMessage || errorMessage) && (
        <div className="fixed top-8 left-1/2 -translate-x-1/2 z-[100] w-full max-w-md px-4 pointer-events-none">
          <div className="pointer-events-auto">
            {successMessage && <Alert type="success" message={successMessage} />}
            {errorMessage && <Alert type="error" message={errorMessage} />}
          </div>
        </div>
      )}
      {/* Breadcrumb simulado conforme imagem */}
      <nav className="flex items-center gap-2 text-[9px] text-slate-400 font-medium mb-6">
        <button onClick={onBack} className="hover:text-slate-900">Home</button>
        <ChevronRight size={8} />
        <button onClick={onBack} className="hover:text-slate-900">Produtos</button>
        <ChevronRight size={8} />
        <span className="text-slate-900 font-bold uppercase">{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">

        {/* COLUNA 1: Galeria Vertical */}
        <div className="lg:col-span-1 hidden lg:flex flex-col gap-4 items-center">
          <button className="text-slate-300 hover:text-slate-600 transition-colors">
            <ChevronUp size={20} />
          </button>
          <div className="flex flex-col gap-3">
            {product.images.map((img, i) => (
              <button
                key={i}
                onClick={() => setMainImage(img)}
                className={`w-20 h-20 rounded-lg overflow-hidden border-2 transition-all p-1 bg-white flex items-center justify-center ${mainImage === img ? 'border-[#002b5c]' : 'border-slate-100'}`}
              >
                <img src={img} className="w-full h-full object-contain" />
              </button>
            ))}
          </div>
          <button className="text-slate-300 hover:text-slate-600 transition-colors">
            <ChevronDown size={20} />
          </button>
        </div>

        {/* COLUNA 2: Imagem Principal */}
        <div className="lg:col-span-5">
          <div className="bg-white rounded-[1rem] border border-slate-50 overflow-hidden aspect-square flex items-center justify-center p-8 relative">
            <img
              key={mainImage}
              src={mainImage}
              alt={product.name}
              className="w-full h-full object-contain animate-in fade-in duration-500"
            />
            {product.discountPrice && (
              <div className="absolute top-4 left-4 bg-emerald-600 text-white px-3 py-1.5 rounded-xl font-black text-[9px] uppercase tracking-widest shadow-lg flex items-center gap-1.5 animate-pulse">
                <Sparkles size={12} /> Desconto Ativo
              </div>
            )}
          </div>
          {/* Thumbnails para mobile */}
          <div className="flex lg:hidden gap-3 mt-4 overflow-x-auto pb-2">
            {product.images.map((img, i) => (
              <button
                key={i}
                onClick={() => setMainImage(img)}
                className={`w-16 h-16 rounded-lg overflow-hidden border-2 shrink-0 p-1 bg-white ${mainImage === img ? 'border-[#002b5c]' : 'border-slate-100'}`}
              >
                <img src={img} className="w-full h-full object-contain" />
              </button>
            ))}
          </div>
        </div>

        {/* COLUNA 3: Informações */}
        <div className="lg:col-span-6 flex flex-col space-y-8">

          <div className="space-y-3">
            <div className="bg-amber-100/50 text-amber-600 px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest w-fit flex items-center gap-1">
              <Star size={8} fill="currentColor" /> Best Seller
            </div>

            <h1 className="text-2xl font-black text-slate-900 tracking-tight leading-tight uppercase italic">{product.name}</h1>

            <div className="space-y-0.5 text-[9px] font-bold uppercase tracking-tight">
              <p className="text-slate-400">Marca: <span className="text-[#002b5c] font-black">ONBIO INDÚSTRIA LTDA</span></p>
              <p className="text-slate-400">Referência: <span className="text-slate-900 font-black uppercase">{product.id.toUpperCase()}</span></p>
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
                onClick={() => setOpenSection('eval')}
                className="text-blue-500 text-[11px] font-bold hover:underline"
              >
                {productReviews.length} {productReviews.length === 1 ? 'Opinião' : 'Opiniões'}
              </button>
            </div>
          </div>

          <div
            id="size-selector"
            className={`border-t pt-6 space-y-3 transition-all duration-300 ${
              sizeError ? 'border-red-400' : 'border-slate-100'
            } ${sizeError ? 'animate-shake' : ''}`}
          >
            <p className={`text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 ${
              sizeError ? 'text-red-500' : 'text-slate-400'
            }`}>
              <Plus size={12} className={sizeError ? 'text-red-500' : 'text-blue-500'} />
              {sizeError 
                ? (isAromaCategory ? '⚠ Selecione um aroma para continuar' : '⚠ Selecione um tamanho para continuar') 
                : (isAromaCategory ? 'Escolha o Aroma' : 'Escolha o tamanho')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {product.sizes?.map((size, idx) => {
                // Se há mais imagens do que tamanhos, a diferença é um offset
                // (ex: 4 imgs e 3 tamanhos → imagem composta em [0], tamanhos em [1],[2],[3])
                const imgOffset = product.images.length > (product.sizes?.length ?? 0)
                  ? product.images.length - (product.sizes?.length ?? 0)
                  : 0;
                const targetImg = product.images[idx + imgOffset] || product.images[idx];
                return (
                <button
                  key={size}
                  onClick={() => { 
                    setSelectedSize(size); 
                    setSizeError(false);
                    setQuantity(1); 
                    if (targetImg) setMainImage(targetImg);
                  }}
                  className={`px-4 py-2 rounded-lg text-[10px] font-black transition-all border ${
                    selectedSize === size
                      ? 'bg-[#002b5c] text-white border-[#002b5c]'
                      : sizeError
                        ? 'bg-white text-red-500 border-red-300 hover:border-red-500'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  {size}
                </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            {originalPriceForSize && Math.round(originalPriceForSize * 100) !== Math.round(currentPrice * 100) ? (
              <div className="space-y-3">
                <div className="flex flex-col">
                  <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Valor Real</span>
                  <p className="text-base font-bold text-slate-400 line-through leading-none">R$ {formatCurrency(originalPriceForSize)}</p>
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-col">
                    <span className="text-[9px] font-black text-emerald-600 uppercase tracking-widest">Valor com Desconto</span>
                    <p className="text-4xl font-black text-slate-900 tracking-tighter">R$ {formatCurrency(currentPrice)}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col">
                <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Valor Unitário</span>
                <p className="text-4xl font-black text-slate-900 tracking-tighter">R$ {formatCurrency(currentPrice)}</p>
              </div>
            )}


          </div>

          <div className="flex flex-wrap gap-4 pt-4 items-center">
            <div className={`flex items-center border rounded-lg overflow-hidden bg-white h-14 ${product.stock <= 0 ? 'opacity-50 border-slate-100' : 'border-slate-200'}`}>
              <button 
                disabled={product.stock <= 0}
                onClick={() => setQuantity(prev => Math.max(1, prev - 1))} 
                className="w-12 h-full hover:bg-slate-50 text-slate-400 flex items-center justify-center border-r border-slate-100 transition-colors disabled:cursor-not-allowed"
              >
                <Minus size={16} />
              </button>
              <input
                type="number"
                min="1"
                disabled={product.stock <= 0}
                value={quantity}
                onChange={handleQuantityChange}
                className="w-12 text-center font-black text-slate-900 outline-none h-full bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none disabled:cursor-not-allowed"
              />
              <button 
                disabled={product.stock <= 0}
                onClick={() => setQuantity(prev => prev + 1)} 
                className="w-12 h-full hover:bg-slate-50 text-slate-400 flex items-center justify-center border-l border-slate-100 transition-colors disabled:cursor-not-allowed"
              >
                <Plus size={16} />
              </button>
            </div>

            <button
              disabled={product.stock <= 0}
              onClick={() => {
                const hasSizes = product.sizes && product.sizes.length > 0;
                if (hasSizes && !selectedSize) {
                  setSizeError(true);
                  setTimeout(() => setSizeError(false), 3000);
                  document.getElementById('size-selector')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  return;
                }
                onAddToCart(product, quantity, '', selectedSize);
                setSuccessMessage('Item adicionado ao carrinho!');
                setTimeout(() => setSuccessMessage(null), 3000);
              }}
              className={`flex-1 h-14 rounded-lg font-black text-lg uppercase tracking-widest transition-all shadow-lg flex items-center justify-center gap-3 ${
                product.stock <= 0 
                ? 'bg-slate-200 text-slate-400 cursor-not-allowed border-2 border-slate-100 shadow-none' 
                : 'bg-[#00a859] hover:bg-[#008f4b] text-white active:scale-[0.98]'
              }`}
            >
              {product.stock <= 0 ? 'Produto Esgotado' : 'Comprar'}
            </button>
          </div>

          {/* ACORDEÕES CONFORME IMAGEM */}
          <div className="pt-10 space-y-2">

            {/* INFORMAÇÕES DO PRODUTO (ABAS HORIZONTAIS) */}
            <div className="border border-slate-100 rounded-2xl overflow-hidden bg-white mb-6">
              <div className="flex overflow-x-auto border-b border-slate-100 scrollbar-hide">
                <button
                  onClick={() => setActiveInfoTab('desc')}
                  className={`px-6 py-4 text-[11px] font-black uppercase tracking-widest whitespace-nowrap transition-colors ${activeInfoTab === 'desc' ? 'text-[#002b5c] border-b-2 border-[#002b5c] bg-slate-50' : 'text-slate-400 hover:text-slate-900 hover:bg-slate-50'}`}
                >
                  Descrição Geral
                </button>
                {product.usageInstructions && (
                  <button
                    onClick={() => setActiveInfoTab('usage')}
                    className={`px-6 py-4 text-[11px] font-black uppercase tracking-widest whitespace-nowrap transition-colors ${activeInfoTab === 'usage' ? 'text-[#002b5c] border-b-2 border-[#002b5c] bg-slate-50' : 'text-slate-400 hover:text-slate-900 hover:bg-slate-50'}`}
                  >
                    Modo de Uso
                  </button>
                )}
                {product.importantInfo && (
                  <button
                    onClick={() => setActiveInfoTab('info')}
                    className={`px-6 py-4 text-[11px] font-black uppercase tracking-widest whitespace-nowrap transition-colors ${activeInfoTab === 'info' ? 'text-[#002b5c] border-b-2 border-[#002b5c] bg-slate-50' : 'text-slate-400 hover:text-slate-900 hover:bg-slate-50'}`}
                  >
                    Info. Importantes
                  </button>
                )}
                {product.includedItems && (
                  <button
                    onClick={() => setActiveInfoTab('items')}
                    className={`px-6 py-4 text-[11px] font-black uppercase tracking-widest whitespace-nowrap transition-colors ${activeInfoTab === 'items' ? 'text-[#002b5c] border-b-2 border-[#002b5c] bg-slate-50' : 'text-slate-400 hover:text-slate-900 hover:bg-slate-50'}`}
                  >
                    Itens Inclusos
                  </button>
                )}
              </div>
              <div className="p-6">
                {activeInfoTab === 'desc' && (
                  <div className="animate-in fade-in duration-300">
                    <p className="text-xs text-slate-500 font-medium leading-relaxed whitespace-pre-wrap">
                      {product.description}
                    </p>
                  </div>
                )}
                {activeInfoTab === 'usage' && product.usageInstructions && (
                  <div className="animate-in fade-in duration-300">
                    <p className="text-xs text-slate-500 font-medium leading-relaxed whitespace-pre-wrap">
                      {product.usageInstructions}
                    </p>
                  </div>
                )}
                {activeInfoTab === 'info' && product.importantInfo && (
                  <div className="animate-in fade-in duration-300">
                    <p className="text-xs text-slate-500 font-medium leading-relaxed whitespace-pre-wrap">
                      {product.importantInfo}
                    </p>
                  </div>
                )}
                {activeInfoTab === 'items' && product.includedItems && (
                  <div className="animate-in fade-in duration-300">
                    <p className="text-xs text-slate-500 font-medium leading-relaxed whitespace-pre-wrap">
                      {product.includedItems}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* AVALIAÇÕES */}
            <div className="border-b border-slate-100">
              <button
                onClick={() => setOpenSection(openSection === 'eval' ? null : 'eval')}
                className="w-full flex items-center justify-between py-4 text-[11px] font-black uppercase text-slate-900 tracking-widest"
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
    </div>
  );
};

export default ProductDetailView;
