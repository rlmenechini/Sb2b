const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\components\\CartDrawer.tsx");

const newContent = `import React from 'react';
import { X, Plus, Minus, ShoppingBag, Trash2, ChevronLeft } from 'lucide-react';
import { CartItem } from '../types';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  onUpdateQty: (id: string, delta: number) => void;
  onRemove: (id: string, size?: string, variation?: string) => void;
  onCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cart,
  onUpdateQty,
  onRemove,
  onCheckout,
}) => {
  const [shouldRender, setShouldRender] = React.useState(isOpen);
  const [isAnimating, setIsAnimating] = React.useState(false);

  React.useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      const frame = requestAnimationFrame(() => {
        setIsAnimating(true);
      });
      return () => cancelAnimationFrame(frame);
    } else {
      setIsAnimating(false);
      const timer = setTimeout(() => {
        setShouldRender(false);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  if (!shouldRender) return null;

  // Calculate Subtotal
  const cartSubtotal = cart.reduce((acc, item) => {
    let itemPrice = item.price;
    if (item.discountPrice && item.discountPrice < item.price) {
      itemPrice = item.discountPrice;
    }
    if (item.selectedSize && item.sizePrices && item.sizes) {
      const idx = item.sizes.indexOf(item.selectedSize);
      if (idx !== -1 && item.sizePrices[idx]) {
        itemPrice = item.sizePrices[idx];
      }
    }
    return acc + itemPrice * item.quantity;
  }, 0);

  const handleContentClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  return (
    <div 
      className={\`fixed inset-0 z-[100] flex justify-end bg-black/50 backdrop-blur-sm transition-opacity ease-out duration-1000 \${
        isAnimating ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }\`}
      style={{ transition: 'opacity 1000ms cubic-bezier(0.16, 1, 0.3, 1)' }}
      onClick={onClose}
    >
      <div 
        className={\`w-full max-w-md bg-white h-full flex flex-col shadow-2xl transition-transform ease-out duration-1000 transform \${
          isAnimating ? 'translate-x-0' : 'translate-x-full'
        }\`}
        style={{ transition: 'transform 1000ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        onClick={handleContentClick}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-100">
          <button 
            onClick={onClose}
            className="flex items-center gap-2 text-slate-800 hover:text-indigo-600 font-semibold transition-colors"
          >
            <ChevronLeft size={20} />
            Fechar
          </button>
          <div className="flex items-center gap-2 font-bold text-slate-900">
            Carrinho de Compras
          </div>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-slate-400 space-y-4">
              <ShoppingBag size={48} className="opacity-50" />
              <p className="font-medium text-lg">Seu carrinho está vazio</p>
              <button 
                onClick={onClose}
                className="px-6 py-2 bg-indigo-50 text-indigo-600 font-bold rounded-full hover:bg-indigo-100 transition-colors"
              >
                Começar a comprar
              </button>
            </div>
          ) : (
            cart.map((item) => {
              const variationImg =
                (item.selectedSize && item.variationImages?.[item.selectedSize]) ||
                (item.selectedVariation && item.variationImages?.[item.selectedVariation]) ||
                null;
              const realImage =
                variationImg ||
                item.images?.find(url => url && !url.includes('placeholder.com') && !url.includes('via.placeholder'));
              const uniqueId = \`\${item.id}-\${item.selectedVariation || 'default'}-\${item.selectedSize || 'default'}\`;
              
              let currentPrice = item.price;
              
              if (item.discountPrice && item.discountPrice < item.price) {
                currentPrice = item.discountPrice;
              }

              if (item.selectedSize && item.sizePrices && item.sizes) {
                const idx = item.sizes.indexOf(item.selectedSize);
                if (idx !== -1 && item.sizePrices[idx]) {
                  currentPrice = item.sizePrices[idx];
                }
              }

              return (
                <div key={uniqueId} className="flex gap-4 p-3 bg-white border border-slate-100 rounded-2xl shadow-sm relative">
                  <div className="w-20 h-20 rounded-xl overflow-hidden bg-slate-50 shrink-0 border border-slate-100">
                    {realImage ? (
                      <img
                        src={realImage}
                        alt={item.name}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                          (e.target as HTMLImageElement).nextElementSibling?.classList.remove('hidden');
                        }}
                      />
                    ) : null}
                    <div className={\`w-full h-full flex items-center justify-center text-slate-300 \${realImage ? 'hidden' : ''}\`}>
                      <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="3" width="18" height="18" rx="2"/>
                        <circle cx="8.5" cy="8.5" r="1.5"/>
                        <polyline points="21 15 16 10 5 21"/>
                      </svg>
                    </div>
                  </div>
                  <div className="flex-1 flex flex-col justify-between">
                    <div>
                      <h4 className="font-bold text-slate-800 text-sm leading-tight pr-6 line-clamp-2">
                        {item.name}
                      </h4>
                      {(item.selectedVariation || item.selectedSize) && (
                        <p className="text-xs text-slate-500 mt-1 font-medium">
                          {item.selectedVariation && <span>Cor: {item.selectedVariation}</span>}
                          {item.selectedVariation && item.selectedSize && <span> | </span>}
                          {item.selectedSize && <span>Tam: {item.selectedSize}</span>}
                        </p>
                      )}
                    </div>
                    
                    <div className="flex items-end justify-between mt-2">
                      <div className="flex flex-col">
                        <span className="font-black text-slate-900">
                          R$ {currentPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      
                      <div className="flex items-center gap-3 bg-slate-50 rounded-full px-2 py-1 border border-slate-200">
                        <button
                          onClick={() => onUpdateQty(item.id, -1)}
                          disabled={item.quantity <= 1}
                          className="w-6 h-6 flex items-center justify-center rounded-full text-slate-600 hover:bg-white hover:shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="font-bold text-sm w-4 text-center text-slate-800">{item.quantity}</span>
                        <button
                          onClick={() => onUpdateQty(item.id, 1)}
                          className="w-6 h-6 flex items-center justify-center rounded-full text-slate-600 hover:bg-white hover:shadow-sm transition-all"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                  
                  {/* Remove Button */}
                  <button
                    onClick={() => onRemove(item.id, item.selectedSize, item.selectedVariation)}
                    className="absolute top-3 right-3 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-full p-1.5 transition-colors"
                  >
                    <X size={16} />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        {cart.length > 0 && (
          <div className="p-4 border-t border-slate-100 bg-slate-50/50 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-semibold text-sm">Total:</span>
              <span className="text-2xl font-black text-slate-900">
                R$ {cartSubtotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            </div>
            
            <div className="space-y-2">
              <button
                onClick={() => {
                  onClose();
                  onCheckout();
                }}
                className="w-full py-4 bg-[#05a31a] hover:bg-[#048815] text-white rounded-full font-black text-sm uppercase tracking-wider transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5 active:translate-y-0 flex items-center justify-center gap-2"
              >
                Finalizar Compra
              </button>
              
              <button
                onClick={onClose}
                className="w-full py-4 bg-white border-2 border-slate-900 hover:bg-slate-50 text-slate-900 rounded-full font-black text-sm uppercase tracking-wider transition-all"
              >
                Continuar Comprando
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
`;

fs.writeFileSync(filePath, newContent, 'utf-8');
console.log("Successfully added slow opening and closing transition to CartDrawer.tsx");
