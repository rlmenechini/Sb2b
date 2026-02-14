
import React, { useState } from 'react';
import { Product } from '../types';
import { 
  Plus, Minus, ShoppingBag, ArrowLeft, ShieldCheck, 
  Star, ChevronDown, ChevronUp, QrCode, CreditCard, 
  MessageSquare, ChevronRight, ChevronLeft, User as UserIcon
} from 'lucide-react';

interface ProductDetailViewProps {
  product: Product;
  onAddToCart: (p: Product, qty: number, variation?: string, size?: string) => void;
  onBack: () => void;
}

const ProductDetailView: React.FC<ProductDetailViewProps> = ({ product, onAddToCart, onBack }) => {
  const [quantity, setQuantity] = useState(1);
  const [selectedSize, setSelectedSize] = useState(product.sizes?.[0] || '');
  const [mainImage, setMainImage] = useState(product.images[0]);
  const [openSection, setOpenSection] = useState<'desc' | 'eval' | null>('desc');
  
  const formatCurrency = (value: number) => {
    return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const currentPrice = React.useMemo(() => {
    if (product.sizes && product.sizePrices && selectedSize) {
      const idx = product.sizes.indexOf(selectedSize);
      if (idx !== -1 && product.sizePrices[idx] !== undefined) {
        return product.sizePrices[idx];
      }
    }
    return product.price;
  }, [product, selectedSize]);

  const installments = (currentPrice / 6).toFixed(2).replace('.', ',');

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value);
    if (!isNaN(val)) {
      setQuantity(Math.max(1, val));
    } else {
      setQuantity(1);
    }
  };

  return (
    <div className="max-w-7xl mx-auto pb-20 animate-in fade-in">
      {/* Breadcrumb simulado conforme imagem */}
      <nav className="flex items-center gap-2 text-[10px] text-slate-400 font-medium mb-8">
        <button onClick={onBack} className="hover:text-slate-900">Home</button>
        <ChevronRight size={10} />
        <button onClick={onBack} className="hover:text-slate-900">Produtos</button>
        <ChevronRight size={10} />
        <span className="text-slate-900 font-black">{product.name}</span>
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
          <div className="bg-white rounded-[1.5rem] border border-slate-50 overflow-hidden aspect-square flex items-center justify-center p-12">
            <img 
              key={mainImage} 
              src={mainImage} 
              alt={product.name} 
              className="w-full h-full object-contain animate-in fade-in duration-500" 
            />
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
          
          <div className="space-y-4">
            <div className="bg-amber-100/50 text-amber-600 px-3 py-1 rounded text-[9px] font-black uppercase tracking-widest w-fit flex items-center gap-1">
              <Star size={10} fill="currentColor" /> Best Seller
            </div>
            
            <h1 className="text-4xl font-black text-slate-900 tracking-tight leading-tight uppercase italic">{product.name}</h1>
            
            <div className="space-y-1 text-[11px] font-bold uppercase tracking-tight">
              <p className="text-slate-400">Marca: <span className="text-[#002b5c] font-black">ONBIO INDÚSTRIA LTDA</span></p>
              <p className="text-slate-400">Disponibilidade: <span className="text-emerald-500 font-black">IMEDIATA</span></p>
              <p className="text-slate-400">Referência: <span className="text-slate-900 font-black uppercase">{product.id.toUpperCase()}</span></p>
            </div>

            <div className="flex items-center gap-4 pt-1">
               <div className="flex gap-0.5">
                  {[...Array(5)].map((_, i) => <Star key={i} size={14} className="text-slate-200" />)}
               </div>
               <button className="text-blue-500 text-[11px] font-bold hover:underline">0 Opiniões</button>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-8 space-y-4">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
              <Plus size={14} className="text-blue-500" /> Escolha o tamanho
            </p>
            <div className="flex flex-wrap gap-2">
              {product.sizes?.map((size) => (
                <button 
                  key={size} 
                  onClick={() => { setSelectedSize(size); setQuantity(1); }}
                  className={`px-6 py-2.5 rounded-lg text-xs font-black transition-all border ${selectedSize === size ? 'bg-[#002b5c] text-white border-[#002b5c]' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'}`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-4xl font-black text-slate-900 tracking-tighter">R$ {formatCurrency(currentPrice)}</p>
            <div className="flex items-center gap-2 text-emerald-600">
               <QrCode size={18} />
               <p className="text-sm font-black uppercase tracking-tight">R$ {formatCurrency(currentPrice)} <span className="font-medium text-xs">no pix</span></p>
            </div>
            <p className="text-slate-400 text-[11px] font-bold uppercase">ou 6x de R$ {installments} Sem juros</p>
          </div>

          <div className="flex flex-wrap gap-4 pt-4 items-center">
            <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white h-14">
              <button onClick={() => setQuantity(prev => Math.max(1, prev - 1))} className="w-12 h-full hover:bg-slate-50 text-slate-400 flex items-center justify-center border-r border-slate-100 transition-colors">
                <Minus size={16} />
              </button>
              <input 
                type="number"
                min="1"
                value={quantity}
                onChange={handleQuantityChange}
                className="w-12 text-center font-black text-slate-900 outline-none h-full bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button onClick={() => setQuantity(prev => prev + 1)} className="w-12 h-full hover:bg-slate-50 text-slate-400 flex items-center justify-center border-l border-slate-100 transition-colors">
                <Plus size={16} />
              </button>
            </div>
            
            <button 
              onClick={() => { onAddToCart(product, quantity, '', selectedSize); alert('Item adicionado!'); }}
              className="flex-1 bg-[#00a859] hover:bg-[#008f4b] text-white h-14 rounded-lg font-black text-lg uppercase tracking-widest transition-all shadow-lg active:scale-[0.98] flex items-center justify-center gap-3"
            >
              Comprar
            </button>
          </div>

          {/* ACORDEÕES CONFORME IMAGEM */}
          <div className="pt-10 space-y-2">
            
            {/* DESCRIÇÃO GERAL */}
            <div className="border-b border-slate-100">
              <button 
                onClick={() => setOpenSection(openSection === 'desc' ? null : 'desc')}
                className="w-full flex items-center justify-between py-4 text-[11px] font-black uppercase text-slate-900 tracking-widest group"
              >
                Descrição Geral {openSection === 'desc' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
              {openSection === 'desc' && (
                <div className="pb-6 animate-in slide-in-from-top-2 duration-300">
                  <p className="text-xs text-slate-500 font-medium leading-relaxed">
                    {product.description}
                  </p>
                </div>
              )}
            </div>

            {/* AVALIAÇÕES */}
            <div className="border-b border-slate-100">
              <button 
                onClick={() => setOpenSection(openSection === 'eval' ? null : 'eval')}
                className="w-full flex items-center justify-between py-4 text-[11px] font-black uppercase text-slate-900 tracking-widest"
              >
                Avaliações (0) {openSection === 'eval' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
              {openSection === 'eval' && (
                <div className="pb-10 pt-4 animate-in slide-in-from-top-2 duration-300">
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
                   <div className="mt-10 flex flex-col items-center justify-center text-slate-300">
                      <MessageSquare size={40} strokeWidth={1} className="mb-4 opacity-50" />
                      <p className="text-[10px] font-black uppercase tracking-widest">Nenhuma avaliação publicada ainda.</p>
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
