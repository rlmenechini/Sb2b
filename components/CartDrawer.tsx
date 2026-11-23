import React from 'react';
import { X, Plus, Minus, ShoppingBag, Trash2, ChevronLeft, Gift, Share2, Copy, Check } from 'lucide-react';
import { CartItem } from '../types';
import { supabase } from '../src/lib/supabase';
import { generateCartShareUrl, generateWhatsAppCartMessage } from '../src/utils/cartShare';
import { isSingleUnitProduct } from '../src/utils/singleUnitRule';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  onUpdateQty: (id: string, delta: number) => void;
  onRemove: (id: string, size?: string, variation?: string) => void;
  onCheckout: () => void;
  affiliateCode?: string;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cart,
  onUpdateQty,
  onRemove,
  onCheckout,
  affiliateCode,
}) => {
  const [shouldRender, setShouldRender] = React.useState(isOpen);
  const [isAnimating, setIsAnimating] = React.useState(false);
  const [isShareOpen, setIsShareOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [valueCampaign, setValueCampaign] = React.useState<any>(null);
  const [bogoCampaigns, setBogoCampaigns] = React.useState<any[]>([]);

  React.useEffect(() => {
    if (isOpen) {
      setShouldRender(true);

      const fetchCampaign = async () => {
        const now = new Date().toISOString();
        const { data } = await supabase.from('campaigns')
          .select('*')
          .eq('status', 'ACTIVE')
          .eq('campaign_type', 'VALUE_TIERS')
          .lte('start_date', now)
          .gte('end_date', now)
          .maybeSingle();
        if (data) {
          setValueCampaign(data);
        } else {
          setValueCampaign(null);
        }

        const { data: bogoData } = await supabase.from('campaigns')
          .select('*')
          .eq('status', 'ACTIVE')
          .eq('campaign_type', 'BOGO')
          .lte('start_date', now)
          .gte('end_date', now);
        if (bogoData) {
          setBogoCampaigns(bogoData);
        } else {
          setBogoCampaigns([]);
        }
      };
      fetchCampaign();

      // Retardo de 400ms antes de iniciar a transição de abertura
      const timer = setTimeout(() => {
        setIsAnimating(true);
      }, 400);
      return () => clearTimeout(timer);
    } else {
      // Retardo de 400ms antes de iniciar a transição de fechamento
      const timerAnim = setTimeout(() => {
        setIsAnimating(false);
      }, 400);

      const timerRender = setTimeout(() => {
        setShouldRender(false);
      }, 800); // 400ms retardo + 400ms duração da animação

      return () => {
        clearTimeout(timerAnim);
        clearTimeout(timerRender);
      };
    }
  }, [isOpen]);

  if (!shouldRender) return null;

  // Calculate Subtotal
  const cartSubtotal = cart.reduce((acc, item) => {
    let itemPrice = item.price;
    if (item.selectedSize && item.sizePrices && item.sizes) {
      const idx = item.sizes.findIndex(
        s => s.toLowerCase().trim() === (item.selectedSize || '').toLowerCase().trim()
      );
      if (idx !== -1 && item.sizePrices[idx]) {
        itemPrice = item.sizePrices[idx];
      }
    }
    if (item.discountPrice && item.discountPrice > 0 && item.discountPrice < itemPrice) {
      itemPrice = item.discountPrice;
    }
    return acc + itemPrice * item.quantity;
  }, 0);

  const handleContentClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  let currentTier = null;
  let nextTier = null;
  let progress = 0;

  // Calcula subtotal apenas dos itens elegíveis para a campanha de valor
  let eligibleCartSubtotal = 0;
  if (valueCampaign) {
    const targetType = valueCampaign.target_type || 'ALL';
    const targetIds = (valueCampaign.target_ids && valueCampaign.target_ids.length > 0)
      ? valueCampaign.target_ids
      : (valueCampaign.product_ids || []);

    cart.forEach(item => {
      let isEligible = false;
      if (targetType === 'ALL') {
        isEligible = true;
      } else if (targetType === 'CATEGORY' && targetIds.includes(String(item.categoryId))) {
        isEligible = true;
      } else if (targetType === 'SUBCATEGORY' && item.subCategoryId && targetIds.includes(String(item.subCategoryId))) {
        isEligible = true;
      } else if (targetType === 'PRODUCT') {
        const pId = item.id || (item as any).productId;
        if (targetIds.includes(pId)) isEligible = true;
        else if (item.selectedSize && targetIds.includes(`${pId}:::${item.selectedSize}`)) isEligible = true;
        else if (item.selectedVariation && targetIds.includes(`${pId}:::${item.selectedVariation}`)) isEligible = true;
      }

      if (isEligible) {
        let currentPrice = item.price;
        if (item.discountPrice && item.discountPrice < item.price) {
          currentPrice = item.discountPrice;
        }
        eligibleCartSubtotal += (currentPrice * item.quantity);
      }
    });
  }

  if (valueCampaign && valueCampaign.value_tiers && valueCampaign.value_tiers.length > 0) {
    const sortedTiers = [...valueCampaign.value_tiers].sort((a, b) => a.minValue - b.minValue);

    for (let i = 0; i < sortedTiers.length; i++) {
      if (eligibleCartSubtotal >= sortedTiers[i].minValue) {
        currentTier = sortedTiers[i];
      } else {
        nextTier = sortedTiers[i];
        break;
      }
    }

    if (nextTier) {
      progress = (eligibleCartSubtotal / nextTier.minValue) * 100;
    } else if (currentTier) {
      progress = 100;
    }
  }

  // Calculate BOGO discount and messages
  let bogoDiscount = 0;
  type BogoMessageType = { type: 'success', text: string } | { type: 'warning', text: string, missing: number, name: string, getQty: number, progress: number };
  const bogoMessages: BogoMessageType[] = [];

  console.log('[DEBUG BOGO] BOGO Campaigns:', bogoCampaigns);
  console.log('[DEBUG BOGO] Cart Items:', cart);

  bogoCampaigns.forEach(campaign => {
    const targetIds = (campaign.target_ids && campaign.target_ids.length > 0)
      ? campaign.target_ids
      : (campaign.product_ids || []);
    const targetType = campaign.target_type || 'PRODUCT';

    // Contar itens elegíveis
    let eligibleItems = [];
    if (targetType === 'ALL') {
      eligibleItems = cart;
    } else {
      eligibleItems = cart.filter(item => {
        if (targetType === 'CATEGORY') return targetIds.includes(item.categoryId);
        if (targetType === 'SUBCATEGORY') return targetIds.includes(item.subCategoryId);
        const pId = item.id || (item as any).productId;
        if (targetIds.includes(pId)) return true;
        if (item.selectedSize && targetIds.includes(`${pId}:::${item.selectedSize}`)) return true;
        if (item.selectedVariation && targetIds.includes(`${pId}:::${item.selectedVariation}`)) return true;
        return false;
      });
    }

    console.log(`[DEBUG BOGO] Campaign ${campaign.id} | TargetIds: ${targetIds} | EligibleItems:`, eligibleItems);

    const quantitiesByProduct: Record<string, { qty: number, price: number, name: string }> = {};
    eligibleItems.forEach(item => {
      let currentPrice = item.price;
      if (item.discountPrice && item.discountPrice < item.price) {
        currentPrice = item.discountPrice;
      }
      const pId = item.id || (item as any).productId;
      const itemKey = `${pId}${item.selectedSize ? `:::${item.selectedSize}` : (item.selectedVariation ? `:::${item.selectedVariation}` : '')}`;
      const itemDisplayName = item.name + (item.selectedSize ? ` (${item.selectedSize})` : (item.selectedVariation ? ` (${item.selectedVariation})` : ''));
      if (!quantitiesByProduct[itemKey]) {
        quantitiesByProduct[itemKey] = { qty: 0, price: currentPrice, name: itemDisplayName };
      }
      quantitiesByProduct[itemKey].qty += item.quantity;
    });

    const buyQty = campaign.buy_quantity || 1;
    const getQty = campaign.get_quantity || 1;

    Object.entries(quantitiesByProduct).forEach(([productId, data]) => {
      const combos = Math.floor(data.qty / buyQty);
      const freeItems = combos * getQty;

      if (freeItems > 0) {
        bogoDiscount += (freeItems * data.price);
        bogoMessages.push({ type: 'success', text: `Parabéns! ${freeItems}x ${data.name} saíram de graça (Leve ${buyQty} Pague ${buyQty - getQty})!` });
      }

      const remainder = data.qty % buyQty;
      if (remainder > 0 && remainder < buyQty) {
        const missing = buyQty - remainder;
        const progress = (remainder / buyQty) * 100;
        bogoMessages.push({
          type: 'warning',
          text: `Faltam ${missing} unidade(s) de ${data.name} para ganhar ${getQty} de graça!`,
          missing,
          name: data.name,
          getQty,
          progress
        });
      }
    });
  });

  const cartTotal = cartSubtotal - bogoDiscount;

  return (
    <div
      className={`fixed inset-0 z-[100] flex justify-end bg-black/50 backdrop-blur-sm transition-opacity ease-out duration-400 ${isAnimating ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      style={{ transition: 'opacity 400ms cubic-bezier(0.16, 1, 0.3, 1)' }}
      onClick={onClose}
    >
      <div
        className={`w-full max-w-md bg-white h-full flex flex-col shadow-2xl transition-transform ease-out duration-400 transform ${isAnimating ? 'translate-x-0' : 'translate-x-full'
          }`}
        style={{ transition: 'transform 400ms cubic-bezier(0.16, 1, 0.3, 1)' }}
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

        {valueCampaign && (
          <div className="p-4 bg-indigo-50 border-b border-indigo-100 shrink-0">
            {currentTier ? (
              <div className="text-sm font-bold text-indigo-700 flex items-center gap-2 mb-2">
                <Gift size={16} /> {currentTier.message}
              </div>
            ) : (
              <div className="text-sm font-bold text-indigo-700 flex items-center gap-2 mb-2">
                <Gift size={16} /> Ganhe brindes nas suas compras!
              </div>
            )}

            {nextTier ? (
              <>
                <div className="text-xs text-indigo-600 mb-2">
                  Faltam <strong className="font-black">R$ {(nextTier.minValue - eligibleCartSubtotal).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong> para ganhar: {nextTier.giftDescription}
                </div>
                <div className="w-full bg-indigo-200 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-indigo-600 h-1.5 rounded-full transition-all duration-500 ease-out" style={{ width: `${Math.min(progress, 100)}%` }} />
                </div>
              </>
            ) : (
              <div className="text-xs text-indigo-600 mb-1 font-bold flex items-center gap-1">
                Você alcançou o nível máximo de brindes desta campanha!
              </div>
            )}
          </div>
        )}

        {bogoMessages.filter(m => m.type === 'warning').length > 0 && (
          <div className="flex flex-col">
            {bogoMessages.filter(m => m.type === 'warning').map((msg: any, idx) => (
              <div key={`warn-${idx}`} className="p-4 bg-indigo-50 border-b border-indigo-100 shrink-0">
                <div className="text-sm font-bold text-indigo-700 flex items-center gap-2 mb-2">
                  <Gift size={16} /> Ganhe brindes nas suas compras!
                </div>
                <div className="text-xs text-indigo-600 mb-2">
                  Faltam <strong className="font-black">{msg.missing} unidade(s)</strong> de {msg.name} para ganhar: {msg.getQty} de graça
                </div>
                <div className="w-full bg-indigo-200 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-indigo-600 h-1.5 rounded-full transition-all duration-500 ease-out" style={{ width: `${Math.min(msg.progress, 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}

        {bogoMessages.filter(m => m.type === 'success').length > 0 && (
          <div className="p-4 bg-emerald-50 border-b border-emerald-100 shrink-0 space-y-2">
            {bogoMessages.filter(m => m.type === 'success').map((msg, idx) => (
              <div key={`succ-${idx}`} className="text-sm font-bold flex items-center gap-2 text-emerald-700">
                <Gift size={16} /> {msg.text}
              </div>
            ))}
          </div>
        )}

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
              const uniqueId = `${item.id}-${item.selectedVariation || 'default'}-${item.selectedSize || 'default'}`;

              let currentPrice = item.price;

              if (item.selectedSize && item.sizePrices && item.sizes) {
                const idx = item.sizes.findIndex(s => s.toLowerCase().trim() === (item.selectedSize || '').toLowerCase().trim());
                if (idx !== -1 && item.sizePrices[idx]) {
                  currentPrice = item.sizePrices[idx];
                }
              }

              if (item.discountPrice && item.discountPrice > 0 && item.discountPrice < currentPrice) {
                currentPrice = item.discountPrice;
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
                    <div className={`w-full h-full flex items-center justify-center text-slate-300 ${realImage ? 'hidden' : ''}`}>
                      <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <circle cx="8.5" cy="8.5" r="1.5" />
                        <polyline points="21 15 16 10 5 21" />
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
                          disabled={isSingleUnitProduct(item) && item.quantity >= 1}
                          title={isSingleUnitProduct(item) ? 'Limite de 1 unidade por pedido' : undefined}
                          className="w-6 h-6 flex items-center justify-center rounded-full text-slate-600 hover:bg-white hover:shadow-sm disabled:opacity-30 disabled:cursor-not-allowed transition-all"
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
              <span className="text-slate-500 font-semibold text-sm">Subtotal:</span>
              <span className="text-lg font-bold text-slate-800">
                R$ {cartSubtotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            </div>

            {bogoDiscount > 0 && (
              <div className="flex items-center justify-between text-emerald-600">
                <span className="font-semibold text-sm">Desconto Promocional:</span>
                <span className="text-lg font-bold">
                  - R$ {bogoDiscount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-200 pt-3 mt-1">
              <span className="text-slate-800 font-black text-lg">Total:</span>
              <span className="text-3xl font-black text-slate-900">
                R$ {cartTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div className="space-y-2">
              {/* Botão Compartilhar Carrinho */}
              <div className="pt-1">
                {!isShareOpen ? (
                  <button
                    onClick={() => setIsShareOpen(true)}
                    className="w-full py-2.5 px-4 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-full font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2"
                  >
                    <Share2 size={15} />
                    Compartilhar Carrinho (WhatsApp / Link)
                  </button>
                ) : (
                  <div className="bg-white border border-emerald-300 rounded-2xl p-3 shadow-sm space-y-2.5 animate-fadeIn">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700 pb-1 border-b border-slate-100">
                      <span className="flex items-center gap-1.5 text-emerald-700">
                        <Share2 size={14} /> Compartilhar com Cliente ou Amigo
                      </span>
                      <button
                        onClick={() => setIsShareOpen(false)}
                        className="text-slate-400 hover:text-slate-600 p-0.5"
                      >
                        <X size={14} />
                      </button>
                    </div>

                    {affiliateCode && (
                      <p className="text-[11px] text-emerald-700 bg-emerald-50 px-2 py-1 rounded font-medium">
                        ✓ Sua indicação de consultor/afiliado ({affiliateCode}) já está vinculada!
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {/* WhatsApp */}
                      <a
                        href={`https://api.whatsapp.com/send?text=${generateWhatsAppCartMessage(cart, generateCartShareUrl(cart, affiliateCode))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2.5 px-3 bg-[#25D366] hover:bg-[#20ba59] text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all text-center"
                      >
                        <span>WhatsApp</span>
                      </a>

                      {/* Copiar Link */}
                      <button
                        onClick={() => {
                          const url = generateCartShareUrl(cart, affiliateCode);
                          if (!url) return;
                          navigator.clipboard.writeText(url).then(() => {
                            setCopied(true);
                            setTimeout(() => setCopied(false), 2500);
                          }).catch(err => {
                            console.error('Falha ao copiar:', err);
                          });
                        }}
                        className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border transition-all ${copied
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                          }`}
                      >
                        {copied ? <Check size={14} /> : <Copy size={14} />}
                        <span>{copied ? 'Copiado!' : 'Copiar Link'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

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
