
import React, { useState } from 'react';
import { User, Order, OrderStatus, Product, TrackingEvent, LogisticsConfig, PaymentConfig, UserCard } from '../types';
import { Package, Truck, CheckCircle, Clock, ShoppingBag, MapPin, ChevronRight, User as UserIcon, Mail, Fingerprint, Map as MapIcon, Calendar, ExternalLink, Box, Save, Edit, X, Receipt, Globe, CreditCard, QrCode, Zap, ChevronDown, Check, Copy, Lock, Star } from 'lucide-react';
import { syncTrackingInfo } from '../src/services/superfrete';
import { createMercadoPagoPreference } from '../src/services/mercadopago';
import { generatePixData, getSavedCards, saveCard } from '../src/services/payment';
import { PaymentMethod, CartItem } from '../types';

interface CustomerDashboardViewProps {
  user: User;
  orders: Order[];
  products: Product[];
  onUpdateProfile: (id: string, updates: Partial<User>) => void;
  onGoToStore: () => void;
  onUpdateOrder: (id: string, updates: Partial<Order>) => void;
  logisticsConfig: LogisticsConfig;
  paymentConfig: PaymentConfig;
  onSubmitTestimonial: (t: any) => Promise<void>;
}

const CustomerDashboardView: React.FC<CustomerDashboardViewProps> = ({
  user, orders, products, onUpdateProfile, onGoToStore, onUpdateOrder, logisticsConfig, paymentConfig, onSubmitTestimonial
}) => {
  const [activeTab, setActiveTab] = useState<'pedidos' | 'dados'>('pedidos');
  const [isSyncing, setIsSyncing] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState<string | null>(null);
  const [showPaymentSelector, setShowPaymentSelector] = useState<string | null>(null);
  const [tempPaymentMethod, setTempPaymentMethod] = useState<PaymentMethod | null>(null);

  const [savedCards, setSavedCards] = useState<UserCard[]>([]);
  const [selectedCardId, setSelectedCardId] = useState<string>('new');
  const [cardData, setCardData] = useState({ number: '', name: user.name || '', expiry: '', cvv: '' });
  const [shouldSaveCard, setShouldSaveCard] = useState(false);
  const [pixData, setPixData] = useState<{ payload: string; qrCodeUrl: string } | null>(null);

  // Estados para Avaliação de Depoimento
  const [reviewOrder, setReviewOrder] = useState<Order | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [rating, setRating] = useState(5);
  const [content, setContent] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const processingRef = React.useRef(false);

  const releaseLock = () => {
    (window as any).__onbio_checkout_lock = false;
    processingRef.current = false;
    setIsPaying(null);
  };

  React.useEffect(() => {
    getSavedCards(user.id).then(setSavedCards);
  }, [user.id]);

  // Helper function to identify payment method from card BIN
  const getPaymentMethodId = async (bin: string, mp?: any): Promise<string> => {
    if (mp) {
      try {
        const paymentMethods = await mp.getPaymentMethods({ bin });
        if (paymentMethods?.results?.[0]) {
          return paymentMethods.results[0].id;
        }
      } catch (err) {
        console.warn('[MP Dashboard] Failed SDK detection:', err);
      }
    }
    if (bin.startsWith('4')) return 'visa';
    if (bin.startsWith('5')) return 'master';
    if (bin.startsWith('37') || bin.startsWith('34')) return 'amex';
    if (bin.startsWith('6')) return 'elo';
    if (bin.startsWith('38') || bin.startsWith('36')) return 'diners';
    return 'visa'; // default fallback
  };

  const handlePayOrder = async (order: Order, newMethod?: PaymentMethod) => {
    if (isPaying || processingRef.current || (window as any).__onbio_checkout_lock) {
      console.warn('[MP Dashboard] Blocked - already processing');
      return;
    }

    const finalMethod = newMethod || order.paymentMethod;
    processingRef.current = true;
    (window as any).__onbio_checkout_lock = true;
    setIsPaying(order.id);

    try {
      if (finalMethod === PaymentMethod.PIX) {
        const { processDirectPayment } = await import('../src/services/mercadopago');

        // Split name
        const nameParts = (user.name || 'Cliente Onbio').trim().split(' ');
        const firstName = nameParts[0];
        const lastName = nameParts.slice(1).join(' ') || ' ';

        const paymentResult = await processDirectPayment(
          null,
          'pix',
          user.email,
          order.total,
          `Pagamento Pedido #${order.id}`,
          1,
          'CPF',
          user.cpf || '',
          order.id,
          firstName,
          lastName
        );

        if (paymentResult?.point_of_interaction?.transaction_data) {
          const { qr_code, qr_code_base64 } = paymentResult.point_of_interaction.transaction_data;
          setPixData({
            payload: qr_code,
            qrCodeUrl: `data:image/png;base64,${qr_code_base64}`
          });
        } else {
          throw new Error("Não foi possível gerar o QR Code do Pix.");
        }
        releaseLock();
        return;
      }

      if (finalMethod === PaymentMethod.MERCADO_PAGO) {
        if (!cardData.number || !cardData.expiry || !cardData.cvv) {
          throw new Error("Dados do cartão incompletos.");
        }

        const { processDirectPayment } = await import('../src/services/mercadopago');

        // Ensure SDK is ready
        if (!(window as any).MercadoPago) {
          throw new Error("SDK do Mercado Pago não carregado. Tente novamente em instantes.");
        }

        const mp = new (window as any).MercadoPago(paymentConfig.mercadopagoPublicKey);

        // EXTRA DEFENSIVE: Check sessionStorage lock
        const sessionLock = sessionStorage.getItem(`onbio_pay_lock_${order.id}`);
        if (sessionLock && Date.now() - Number(sessionLock) < 30000) { // 30s lock
          console.warn('[MP Dashboard] Session storage lock active for order', order.id);
          throw new Error("Já existe um processamento em curso para este pedido. Aguarde 30 segundos.");
        }
        sessionStorage.setItem(`onbio_pay_lock_${order.id}`, Date.now().toString());

        let cardNumber = cardData.number.replace(/\s/g, '');
        // ... (rest of card numbering logic)
        if (selectedCardId !== 'new') {
          const savedCard = savedCards.find(c => c.id === selectedCardId);
          if (savedCard) {
            cardNumber = savedCard.cardNumber;
          }
        }

        // Parse expiry with better robustness
        let [expMonth, expYear] = cardData.expiry.split('/').map(s => s.trim());
        if (!expMonth || !expYear) throw new Error("Validade do cartão inválida. Use MM/AA.");

        // Correct year if 2 digits
        if (expYear.length === 2) expYear = `20${expYear}`;

        const tokenData = {
          cardNumber: cardNumber,
          cardholderName: cardData.name,
          cardExpirationMonth: expMonth,
          cardExpirationYear: expYear,
          securityCode: cardData.cvv,
          identification: { type: 'CPF', number: user.cpf || '' }
        };

        if (!user.cpf) {
          throw new Error("Seu CPF não está preenchido no perfil. O Mercado Pago exige CPF para pagamentos com cartão.");
        }

        console.log('[MP Dashboard] Tokenizing for order:', order.id);

        try {
          const cardTokenResponse = await mp.createCardToken(tokenData);
          if (!cardTokenResponse?.id) {
            console.error('[MP Dashboard] No token ID in response:', cardTokenResponse);
            throw new Error('Erro ao gerar token do cartão.');
          }

          console.log('[MP Dashboard] Token created:', cardTokenResponse.id);
          const paymentMethodId = await getPaymentMethodId(cardNumber.substring(0, 6), mp);

          // Split name
          const nameParts = cardData.name.trim().split(' ');
          const firstName = nameParts[0];
          const lastName = nameParts.slice(1).join(' ') || ' ';

          // Small delay to ensure MP Sandbox settles token
          await new Promise(resolve => setTimeout(resolve, 1000));

          // Generation of a unique attemptId for this specific click
          const attemptId = `att_${Date.now()}_${Math.random().toString(36).substring(7)}`;

          const paymentResult = await processDirectPayment(
            cardTokenResponse.id,
            paymentMethodId,
            user.email,
            order.total,
            `Pagamento Pedido #${order.id}`,
            1,
            'CPF',
            user.cpf || '',
            order.id,
            firstName,
            lastName,
            attemptId
          );

          if (paymentResult.status === 'approved') {
            if (shouldSaveCard && selectedCardId === 'new') {
              try {
                const lastFour = cardNumber.slice(-4);
                await saveCard({
                  userId: user.id,
                  lastFour,
                  brand: paymentMethodId,
                  holderName: cardData.name,
                  cardNumber: cardNumber
                });
              } catch (saveErr) {
                console.error('Error saving card:', saveErr);
              }
            }
            // The server-side Edge Function (process-payment) already updated the DB status to APPROVED.
            // We don't try to update it from the client side to avoid RLS security errors.
            alert("Pagamento aprovado com sucesso! Atualize a página se o status não mudar em instantes.");
            releaseLock();
          } else {
            alert(`Pagamento recusado: ${paymentResult.status_detail || paymentResult.status}`);
            releaseLock();
          }
        } catch (mpErr: any) {
          console.error('[MP Dashboard] Detailed error caught:', mpErr);

          let errorDetail = "";
          if (Array.isArray(mpErr)) {
            errorDetail = mpErr.map((e: any) => e.message || e.description || e.code || JSON.stringify(e)).join(', ');
          } else if (mpErr && typeof mpErr === 'object') {
            // Check for array-like or nested errors
            const nested = mpErr.cause || mpErr.errors || (mpErr.length ? Array.from(mpErr) : null);
            if (Array.isArray(nested)) {
              errorDetail = nested.map((e: any) => e.message || e.description || e.code || JSON.stringify(e)).join(', ');
            } else {
              errorDetail = mpErr.message || JSON.stringify(mpErr);
            }
          } else {
            errorDetail = String(mpErr);
          }

          throw new Error(`Mercado Pago: ${errorDetail}`);
        }
        return;
      }

      // Outros métodos (fallback)
      if (newMethod && newMethod !== order.paymentMethod) {
        await onUpdateOrder(order.id, { paymentMethod: newMethod });
      }
    } catch (err: any) {
      console.error("Erro final no processamento:", err);
      const finalMsg = err instanceof Error ? err.message : (typeof err === 'string' ? err : JSON.stringify(err));
      alert(finalMsg || "Erro ao processar pagamento.");
      sessionStorage.removeItem(`onbio_pay_lock_${order.id}`);
      releaseLock();
    } finally {
      setShowPaymentSelector(null);
    }
  };

  const handleSyncTracking = async (order: Order) => {
    if (!order.labelId) return;

    try {
      setIsSyncing(order.id);
      const result = await syncTrackingInfo(order.labelId, logisticsConfig.superFreteToken);

      const updates: Partial<Order> = {
        trackingHistory: result.history.length > 0 ? result.history : order.trackingHistory,
        trackingCode: result.tracking || order.trackingCode
      };

      onUpdateOrder(order.id, updates);
      alert('Informações de entrega atualizadas!');
    } catch (err: any) {
      console.error("Erro ao sincronizar rastreio:", err);
      alert(`Erro ao atualizar rastreio: ${err.message || 'Verifique sua conexão.'}`);
    } finally {
      setIsSyncing(null);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewOrder || !selectedProductId || !content.trim()) return;

    setIsSubmittingReview(true);
    try {
      const product = products.find(p => p.id === selectedProductId);
      await onSubmitTestimonial({
        id: `t_${Date.now()}`,
        name: user.name,
        role: 'Cliente Onbio',
        content: content,
        rating: rating,
        avatar: '',
        status: 'PENDING',
        userId: user.id,
        productId: selectedProductId
      });
      alert('Obrigado pelo seu depoimento! Ele será analisado pelo administrador antes de ser publicado.');
      setReviewOrder(null);
      setContent('');
      setRating(5);
    } catch (err) {
      console.error('Erro ao enviar depoimento:', err);
      alert('Erro ao enviar depoimento.');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  // Estados de edição
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<User>(user);

  const formatCurrency = (value: number) => {
    return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const handleSaveProfile = () => {
    onUpdateProfile(user.id, editForm);
    setIsEditing(false);
    alert('Informações atualizadas!');
  };

  const getStatusInfo = (status: OrderStatus) => {
    switch (status) {
      case OrderStatus.APPROVED: return { label: 'Aprovado', icon: <CheckCircle className="text-green-500" size={18} />, color: 'text-green-600' };
      case OrderStatus.PENDING: return { label: 'Pendente', icon: <Clock className="text-orange-500" size={18} />, color: 'text-orange-600' };
      case OrderStatus.CANCELLED: return { label: 'Cancelado', icon: <ShoppingBag className="text-red-500" size={18} />, color: 'text-red-600' };
      default: return { label: 'Processando', icon: <Clock className="text-blue-500" size={18} />, color: 'text-blue-600' };
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-10 pb-20 animate-in fade-in duration-500">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-4xl font-black text-slate-900 tracking-tighter italic uppercase">Meu Portal Onbio</h1>
          <p className="text-slate-500 font-medium">Acompanhe suas compras e dados de entrega.</p>
        </div>
        <div className="flex bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm">
          <button onClick={() => setActiveTab('pedidos')} className={`flex items-center gap-2 px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${activeTab === 'pedidos' ? 'bg-[#002b5c] text-white shadow-lg' : 'text-slate-400 hover:bg-slate-50'}`}><Package size={16} /> Meus Pedidos</button>
          <button onClick={() => setActiveTab('dados')} className={`flex items-center gap-2 px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${activeTab === 'dados' ? 'bg-[#002b5c] text-white shadow-lg' : 'text-slate-400 hover:bg-slate-50'}`}><UserIcon size={16} /> Meus Dados</button>
        </div>
      </header>

      {activeTab === 'pedidos' ? (
        <div className="grid grid-cols-1 gap-6">
          {orders.length === 0 ? (
            <div className="bg-white py-16 rounded-[2rem] border border-slate-200 text-center space-y-4 shadow-sm">
              <ShoppingBag size={40} className="mx-auto text-slate-200" strokeWidth={1.5} />
              <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">Nenhum pedido encontrado</p>
              <button onClick={onGoToStore} className="bg-[#002b5c] text-white px-8 py-3 rounded-xl font-bold uppercase text-[10px] tracking-widest shadow-lg hover:bg-opacity-90 transition-all">Começar a Comprar</button>
            </div>
          ) : (
            orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map((order) => {
              const statusInfo = getStatusInfo(order.status);
              return (
                <div key={order.id} className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-md hover:border-slate-300 transition-all group">
                  <div className="p-6 md:p-8">
                    {/* Compact Header */}
                    <div className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-6 border-b border-slate-50">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center text-[#002b5c] shrink-0 border border-slate-100">
                          <Package size={20} />
                        </div>
                        <div className="space-y-0.5">
                          <h3 className="text-lg font-black text-slate-900 tracking-tight leading-none">#{order.id.slice(-6).toUpperCase()}</h3>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{new Date(order.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className={`flex items-center gap-2 px-4 py-1.5 rounded-full border border-slate-100 ${statusInfo.color.replace('text-', 'bg-').replace('600', '50/30')}`}>
                          {statusInfo.icon}
                          <span className={`text-[10px] font-black uppercase tracking-widest ${statusInfo.color}`}>{statusInfo.label}</span>
                        </div>
                        <div className="text-right">
                          <p className="text-[9px] font-black text-slate-300 uppercase leading-none">Total</p>
                          <p className="text-lg font-black text-[#002b5c] tracking-tighter">R$ {formatCurrency(order.total)}</p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                      {/* Left Side: Items and Tracking */}
                      <div className="lg:col-span-8 space-y-6">
                        {/* Compact Items List */}
                        <div className="flex flex-wrap gap-2">
                          {order.items.map((item, idx) => {
                            const p = products.find(prod => prod.id === item.productId);
                            return (
                              <div key={idx} className="flex items-center gap-3 bg-slate-50/50 pr-4 rounded-2xl border border-slate-100/50 group/item hover:bg-white hover:shadow-sm transition-all">
                                <img src={p?.images[0]} className="w-10 h-10 bg-white rounded-xl object-contain p-1 border border-slate-100" />
                                <div className="min-w-0">
                                  <p className="text-[10px] font-black text-slate-800 truncate mb-0.5">{p?.name}</p>
                                  <p className="text-[8px] font-bold text-slate-400 uppercase tracking-tighter">
                                    {item.quantity}x {item.selectedSize || 'Standard'}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Integrated Tracking */}
                        {(order.trackingCode || order.labelId) && (
                          <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 space-y-4">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 text-[#002b5c]">
                                <Truck size={14} />
                                <span className="text-[10px] font-black uppercase tracking-widest">Entrega</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] font-bold text-slate-500 bg-white px-3 py-1 rounded-lg border border-slate-100">
                                  {order.trackingCode || 'Processando Rastreio'}
                                </span>
                                {order.labelId && (
                                  <button
                                    onClick={(e) => { e.stopPropagation(); handleSyncTracking(order); }}
                                    disabled={isSyncing === order.id}
                                    className="p-1.5 bg-white border border-slate-200 text-slate-400 rounded-lg hover:text-[#5c56e9] hover:border-[#5c56e9]/30 transition-all"
                                    title="Atualizar Status"
                                  >
                                    {isSyncing === order.id ? <Clock className="animate-spin" size={12} /> : <Globe size={12} />}
                                  </button>
                                )}
                              </div>
                            </div>

                            {order.trackingHistory ? (
                              <div className="space-y-3 pl-2">
                                {order.trackingHistory.slice(0, 2).map((event, idx) => (
                                  <div key={idx} className="flex gap-3 relative">
                                    {idx < 1 && <div className="absolute left-1.5 top-4 w-px h-full bg-slate-200" />}
                                    <div className={`w-3 h-3 rounded-full mt-1 shrink-0 border-2 border-white ${idx === 0 ? 'bg-indigo-500 shadow-sm shadow-indigo-100' : 'bg-slate-300'}`} />
                                    <div className="min-w-0">
                                      <p className={`text-[10px] font-bold uppercase tracking-tight leading-none mb-0.5 ${idx === 0 ? 'text-indigo-600' : 'text-slate-500'}`}>{event.status}</p>
                                      <p className="text-[9px] text-slate-400 truncate tracking-tight">{event.description}</p>
                                    </div>
                                  </div>
                                ))}
                                {order.trackingHistory.length > 2 && (
                                  <p className="text-[8px] font-bold text-slate-300 uppercase tracking-widest pt-1 px-1">+ {order.trackingHistory.length - 2} atualizações anteriores</p>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center gap-3 py-1 opacity-40">
                                <div className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Aguardando postagem</p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Right Side: Details and Recap */}
                      <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-50 pt-6 lg:pt-0 lg:pl-8 flex flex-col justify-between">
                        <div className="space-y-4">
                          <div className="space-y-1">
                            <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest flex items-center gap-2"><MapPin size={12} /> Destinatário</p>
                            {order.shippingAddress ? (
                              <div className="text-[11px] font-bold text-slate-600 leading-tight">
                                <p className="truncate">{order.shippingAddress.street}, {order.shippingAddress.number}</p>
                                <p className="text-slate-400">{order.shippingAddress.zipCode} • {order.shippingAddress.city}</p>
                              </div>
                            ) : (
                              <p className="text-[10px] italic text-slate-400 uppercase">Não informado</p>
                            )}
                          </div>

                          <div className="bg-slate-50/80 p-4 rounded-2xl flex justify-between items-center">
                            <div className="space-y-1">
                              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none">Pagamento</p>
                              <p className="text-[11px] font-bold text-[#002b5c] uppercase">{order.paymentMethod}</p>
                            </div>
                            <div className="text-right space-y-1">
                              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none">Frete</p>
                              <p className="text-[11px] font-bold text-[#002b5c]">R$ {formatCurrency(order.shippingCost || 0)}</p>
                            </div>
                          </div>

                          {order.status === OrderStatus.PENDING && (
                            <div className="space-y-3 mt-4">
                              {/* Pix QR Code Display */}
                              {pixData && showPaymentSelector === order.id && tempPaymentMethod === PaymentMethod.PIX && (
                                <div className="bg-slate-50 border border-slate-200 p-6 rounded-2xl flex flex-col items-center gap-4 animate-in zoom-in-95">
                                  <img src={pixData.qrCodeUrl} alt="QR Pix" className="w-40 h-40 rounded-xl shadow-sm border border-slate-200 p-2 bg-white" />
                                  <button
                                    onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(pixData.payload); alert("Código copiado!"); }}
                                    className="flex items-center gap-2 text-[10px] font-black text-[#002b5c] uppercase tracking-widest hover:brightness-125 transition-all"
                                  >
                                    <Copy size={14} /> Copiar Código Pix
                                  </button>
                                </div>
                              )}

                              {/* Card Selection UI */}
                              {showPaymentSelector === order.id && tempPaymentMethod === PaymentMethod.MERCADO_PAGO && (
                                <div className="bg-slate-50 border border-slate-200 p-6 rounded-2xl space-y-4 animate-in slide-in-from-top-2">
                                  <div className="space-y-2">
                                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Cartão Salvo</label>
                                    <select
                                      value={selectedCardId}
                                      onChange={e => setSelectedCardId(e.target.value)}
                                      className="w-full bg-white border border-slate-200 px-4 py-3 rounded-xl font-bold text-xs outline-none"
                                    >
                                      <option value="new">Usar novo cartão</option>
                                      {savedCards.map(c => (
                                        <option key={c.id} value={c.id}>{c.brand} final {c.lastFour}</option>
                                      ))}
                                    </select>
                                  </div>

                                  <div className="space-y-3">
                                    {selectedCardId === 'new' && (
                                      <input
                                        placeholder="Número do Cartão"
                                        value={cardData.number}
                                        onChange={e => setCardData({ ...cardData, number: e.target.value.replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ') })}
                                        className="w-full bg-white border border-slate-200 px-3 py-2 rounded-lg font-bold text-[11px] outline-none h-9"
                                      />
                                    )}

                                    <input
                                      placeholder="Nome no Cartão"
                                      value={cardData.name}
                                      onChange={e => setCardData({ ...cardData, name: e.target.value.toUpperCase() })}
                                      className="w-full bg-white border border-slate-200 px-3 py-2 rounded-lg font-bold text-[11px] outline-none h-9"
                                    />

                                    <div className="grid grid-cols-2 gap-2">
                                      <input
                                        placeholder="MM/AA"
                                        value={cardData.expiry}
                                        onChange={e => setCardData({ ...cardData, expiry: e.target.value })}
                                        className="w-full bg-white border border-slate-200 px-3 py-2 rounded-lg font-bold text-[11px] outline-none h-9"
                                      />
                                      <input
                                        placeholder="CVV"
                                        value={cardData.cvv}
                                        maxLength={3}
                                        onChange={e => setCardData({ ...cardData, cvv: e.target.value })}
                                        className="w-full bg-white border border-slate-200 px-3 py-2 rounded-lg font-bold text-[11px] outline-none h-9"
                                      />
                                    </div>

                                    {selectedCardId === 'new' && (
                                      <div className="flex items-center gap-2">
                                        <input type="checkbox" id="saveCardDash" checked={shouldSaveCard} onChange={e => setShouldSaveCard(e.target.checked)} />
                                        <label htmlFor="saveCardDash" className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Salvar cartão</label>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}

                              {!showPaymentSelector || showPaymentSelector !== order.id ? (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setShowPaymentSelector(order.id);
                                    setTempPaymentMethod(order.paymentMethod);
                                  }}
                                  className="w-full bg-[#009ee3] text-white py-4 rounded-xl font-black uppercase text-[10px] tracking-widest shadow-xl shadow-blue-100 hover:brightness-110 transition-all flex items-center justify-center gap-2"
                                >
                                  <CreditCard size={14} />
                                  Opções de Pagamento
                                </button>
                              ) : (
                                <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl space-y-3 animate-in fade-in zoom-in-95 duration-200">
                                  <div className="flex items-center justify-between mb-2">
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Escolha como pagar</p>
                                    <button onClick={() => { setShowPaymentSelector(null); setPixData(null); }} className="text-slate-300 hover:text-slate-500"><X size={14} /></button>
                                  </div>

                                  <div className="grid grid-cols-1 gap-2">
                                    {[
                                      { type: PaymentMethod.MERCADO_PAGO, icon: <CreditCard size={16} />, label: 'Cartão de Crédito', sub: 'Pagamento Direto' },
                                      { type: PaymentMethod.PIX, icon: <Zap size={16} />, label: 'Pix', sub: 'Liberação Imediata' },
                                    ].map((m) => (
                                      <button
                                        key={m.type}
                                        onClick={() => { setTempPaymentMethod(m.type); setPixData(null); }}
                                        className={`flex items-center justify-between p-3 rounded-xl border-2 transition-all ${tempPaymentMethod === m.type ? 'border-[#002b5c] bg-white shadow-sm' : 'border-transparent bg-slate-100 hover:bg-slate-200/50 text-slate-400'}`}
                                      >
                                        <div className="flex items-center gap-3">
                                          <div className={`${tempPaymentMethod === m.type ? 'text-[#002b5c]' : 'text-slate-300'}`}>{m.icon}</div>
                                          <div className="text-left">
                                            <p className={`text-[10px] font-black uppercase tracking-tight ${tempPaymentMethod === m.type ? 'text-slate-900' : 'text-slate-500'}`}>{m.label}</p>
                                            <p className="text-[8px] font-bold opacity-60">{m.sub}</p>
                                          </div>
                                        </div>
                                        {tempPaymentMethod === m.type && <Check size={14} className="text-[#002b5c]" />}
                                      </button>
                                    ))}
                                  </div>

                                  <button
                                    onClick={(e) => { e.stopPropagation(); handlePayOrder(order, tempPaymentMethod || undefined); }}
                                    disabled={isPaying === order.id || !tempPaymentMethod}
                                    className="w-full bg-[#002b5c] text-white py-4 rounded-xl font-black uppercase text-[10px] tracking-widest shadow-lg hover:brightness-110 transition-all flex items-center justify-center gap-2 mt-2 disabled:opacity-50"
                                  >
                                    {isPaying === order.id ? <Clock className="animate-spin" size={14} /> : <ChevronRight size={14} />}
                                    {tempPaymentMethod === PaymentMethod.PIX ? 'Gerar QR Pix' : 'Confirmar e Pagar'}
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                          {order.status === OrderStatus.APPROVED && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setReviewOrder(order);
                                setSelectedProductId(order.items[0]?.productId || '');
                              }}
                              className="w-full flex items-center justify-center gap-3 px-6 py-4 bg-amber-50 text-amber-600 rounded-2xl font-black uppercase text-[10px] tracking-widest hover:bg-amber-600 hover:text-white transition-all group mt-2"
                            >
                              <Star className="w-5 h-5 group-hover:scale-110 transition-transform" />
                              Avaliar Produto
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 animate-in slide-in-from-bottom-4 duration-500">
          <div className="bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-sm text-center">
            <div className="w-24 h-24 bg-blue-50 text-[#002b5c] rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-inner"><UserIcon size={48} /></div>
            {isEditing ? (
              <div className="space-y-3 mb-4">
                <input value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} placeholder="Seu Nome" className="w-full bg-slate-50 border border-slate-200 p-4 rounded-2xl font-bold" />
                <input value={editForm.cpf || ''} onChange={e => setEditForm({ ...editForm, cpf: e.target.value })} placeholder="CPF" className="w-full bg-slate-50 border border-slate-200 p-4 rounded-2xl font-bold" />
              </div>
            ) : (
              <>
                <h3 className="text-2xl font-black text-slate-900 leading-tight uppercase italic">{user.name}</h3>
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mt-2">CPF: {user.cpf || 'Não informado'}</p>
              </>
            )}
            <div className="mt-8 pt-8 border-t border-slate-100 text-left space-y-4 font-bold text-slate-500 text-sm">
              <div className="flex items-center gap-3"><Mail size={16} className="text-[#002b5c]" /><span className="truncate">{user.email}</span></div>
              <div className="flex items-center gap-3"><Calendar size={16} className="text-[#002b5c]" /><span>Membro desde 2024</span></div>
            </div>
            <div className="mt-8">{isEditing ? <div className="flex flex-col gap-2"><button onClick={handleSaveProfile} className="bg-emerald-600 text-white w-full py-5 rounded-2xl font-black uppercase text-xs tracking-widest flex items-center justify-center gap-2 shadow-xl shadow-emerald-100"><Save size={16} /> Salvar Dados</button><button onClick={() => { setIsEditing(false); setEditForm(user); }} className="text-slate-400 font-black uppercase text-[10px] tracking-widest mt-2">Cancelar</button></div> : <button onClick={() => setIsEditing(true)} className="bg-[#002b5c] text-white w-full py-5 rounded-2xl font-black uppercase text-xs tracking-widest flex items-center justify-center gap-2 shadow-xl shadow-blue-900/10"><Edit size={16} /> Editar Perfil</button>}</div>
          </div>
          <div className="md:col-span-2 bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-10">
            <div className="flex items-center gap-3 border-b border-slate-50 pb-6 mb-8 text-[#002b5c]"><MapPin size={22} /><h4 className="text-sm font-black uppercase tracking-widest">Endereço de Entrega Principal</h4></div>
            {isEditing ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-8">
                <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-2">Rua / Av</label><input value={editForm.address?.street || ''} onChange={e => setEditForm({ ...editForm, address: { ...editForm.address!, street: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 p-4 rounded-2xl font-bold" /></div>
                <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-2">Nº</label><input value={editForm.address?.number || ''} onChange={e => setEditForm({ ...editForm, address: { ...editForm.address!, number: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 p-4 rounded-2xl font-bold" /></div>
                <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-2">Bairro</label><input value={editForm.address?.neighborhood || ''} onChange={e => setEditForm({ ...editForm, address: { ...editForm.address!, neighborhood: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 p-4 rounded-2xl font-bold" /></div>
                <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-2">CEP</label><input value={editForm.address?.zipCode || ''} onChange={e => setEditForm({ ...editForm, address: { ...editForm.address!, zipCode: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 p-4 rounded-2xl font-bold" /></div>
                <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-2">Cidade</label><input value={editForm.address?.city || ''} onChange={e => setEditForm({ ...editForm, address: { ...editForm.address!, city: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 p-4 rounded-2xl font-bold" /></div>
                <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-2">UF</label><input value={editForm.address?.state || ''} onChange={e => setEditForm({ ...editForm, address: { ...editForm.address!, state: e.target.value.toUpperCase() } })} maxLength={2} className="w-full bg-slate-50 border border-slate-100 p-4 rounded-2xl font-bold uppercase" /></div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-10">
                <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-2">Logradouro / Nº</label><p className="text-xl font-black text-slate-900 tracking-tight italic">{user.address?.street}, {user.address?.number}</p></div>
                <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-2">Bairro</label><p className="text-xl font-black text-slate-900 tracking-tight italic">{user.address?.neighborhood}</p></div>
                <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-2">CEP</label><p className="text-xl font-black text-slate-900 tracking-tight italic">{user.address?.zipCode}</p></div>
                <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-2">Cidade / UF</label><p className="text-xl font-black text-slate-900 tracking-tight italic">{user.address?.city} - {user.address?.state}</p></div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal de Avaliação */}
      {reviewOrder && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-lg rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
            <div className="p-8 space-y-8">
              <div className="flex justify-between items-start">
                <div className="space-y-1">
                  <h3 className="text-2xl font-black text-slate-900 tracking-tighter uppercase italic leading-none">Avaliar Produto</h3>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Sua opinião é muito importante para nós!</p>
                </div>
                <button onClick={() => setReviewOrder(null)} className="p-2 hover:bg-slate-50 rounded-xl transition-colors"><X size={20} className="text-slate-400" /></button>
              </div>

              <form onSubmit={handleReviewSubmit} className="space-y-8 text-left">
                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Selecione o Produto</label>
                  <select
                    value={selectedProductId}
                    onChange={e => setSelectedProductId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-100 p-4 rounded-2xl font-bold outline-none appearance-none cursor-pointer"
                  >
                    {reviewOrder.items.map(item => {
                      const p = products.find(prod => prod.id === item.productId);
                      return <option key={item.productId} value={item.productId}>{p?.name}</option>;
                    })}
                  </select>
                </div>

                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Sua Nota</label>
                  <div className="flex gap-4 items-center bg-slate-50 p-6 rounded-2xl border border-slate-100">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        type="button"
                        key={s}
                        onClick={() => setRating(s)}
                        className="transition-transform active:scale-90"
                      >
                        <Star size={32} className={s <= rating ? 'text-amber-400' : 'text-slate-200'} fill={s <= rating ? 'currentColor' : 'none'} strokeWidth={1.5} />
                      </button>
                    ))}
                    <span className="ml-auto text-sm font-black text-[#002b5c]">{rating}/5</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Seu Comentário</label>
                  <textarea
                    required
                    value={content}
                    onChange={e => setContent(e.target.value)}
                    placeholder="O que você achou deste produto?"
                    className="w-full bg-slate-50 border border-slate-100 p-6 rounded-2xl font-bold outline-none min-h-[120px] resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingReview}
                  className="w-full bg-[#002b5c] text-white py-6 rounded-2xl font-black uppercase text-xs tracking-widest flex items-center justify-center gap-3 shadow-xl shadow-blue-900/10 hover:brightness-110 transition-all disabled:opacity-50"
                >
                  {isSubmittingReview ? <Clock className="animate-spin" size={18} /> : (
                    <>
                      <CheckCircle size={18} />
                      Enviar Avaliação
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomerDashboardView;
