
import React, { useState, useMemo, useEffect } from 'react';
import { CartItem, Order, OrderStatus, PaymentMethod, Coupon, UserAddress, User, PaymentConfig, UserCard } from '../types';
import { calculateFreight } from '../src/services/superfrete';
import {
  Trash2, Plus, Minus, ArrowLeft, CreditCard, ShieldCheck,
  ShoppingBag, Ticket, CheckCircle, AlertCircle, MapPin, Truck,
  QrCode, Receipt, Loader2, ArrowRight, ReceiptText, Banknote,
  UserCheck, User as UserIcon, Calendar as CalendarIcon, Lock, Package,
  Zap, Clock, Info, ShieldAlert, CreditCard as CardIcon, FileText, AlertTriangle,
  X, Warehouse, Ruler, Scale, Copy
} from 'lucide-react';
import { generatePixData, getSavedCards, saveCard } from '../src/services/payment';

interface ShippingOption {
  id: string;
  company: string;
  name: string;
  price: number;
  days: number;
  type: 'ECONOMICO' | 'EXPRESSO';
  logo?: string;
}

interface CheckoutViewProps {
  cart: CartItem[];
  coupons: Coupon[];
  currentUser: User | null;
  onRemove: (id: string) => void;
  onUpdateQty: (id: string, delta: number) => void;
  activeAffiliate: User | null;
  onPlaceOrder: (order: Order) => Promise<void>;
  onRequireLogin: () => void;
  onBack: () => void;
  originAddress?: UserAddress;
  superFreteToken?: string;
  paymentConfig: PaymentConfig;
}

const CheckoutView: React.FC<CheckoutViewProps> = ({
  cart, coupons, currentUser, onRemove, onUpdateQty, activeAffiliate, onPlaceOrder, onRequireLogin, onBack, originAddress, superFreteToken, paymentConfig
}) => {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.MERCADO_PAGO);
  const [couponInput, setCouponInput] = useState('');
  const [cpf, setCpf] = useState(currentUser?.cpf || '');
  const [payerEmail, setPayerEmail] = useState(currentUser?.email || '');

  /* Removed debug use effect */
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  const [isCustomAddress, setIsCustomAddress] = useState(!currentUser?.address?.zipCode);
  const [address, setAddress] = useState<UserAddress>(currentUser?.address || {
    street: '', number: '', zipCode: '', neighborhood: '', city: '', state: ''
  });

  const [cardData, setCardData] = useState({
    number: '',
    name: currentUser?.name || '',
    expiry: '',
    cvv: ''
  });

  const [isSearching, setIsSearching] = useState(false);
  const [shippingOptions, setShippingOptions] = useState<ShippingOption[]>([]);
  const [selectedShipping, setSelectedShipping] = useState<ShippingOption | null>(null);
  const [showValidationAlert, setShowValidationAlert] = useState(false);

  const [savedCards, setSavedCards] = useState<UserCard[]>([]);
  const [selectedCardId, setSelectedCardId] = useState<string>('new');
  const [shouldSaveCard, setShouldSaveCard] = useState(false);
  const [pixData, setPixData] = useState<{ payload: string; qrCodeUrl: string } | null>(null);
  const [installments, setInstallments] = useState(1);
  const [mercadoPago, setMercadoPago] = useState<any>(null);

  useEffect(() => {
    if (currentUser) {
      if (currentUser.cpf) setCpf(currentUser.cpf);
      if (currentUser.email) setPayerEmail(currentUser.email);
      setCardData(prev => ({ ...prev, name: currentUser.name || '' }));
    }
  }, [currentUser]);

  useEffect(() => {
    if (currentUser) {
      getSavedCards(currentUser.id).then(setSavedCards);
    }
  }, [currentUser]);

  // Initialize Mercado Pago SDK
  useEffect(() => {
    console.log('[MP SDK] Checking initialization conditions:', {
      hasPublicKey: !!paymentConfig.mercadopagoPublicKey,
      publicKey: paymentConfig.mercadopagoPublicKey,
      isWindow: typeof window !== 'undefined',
      hasMercadoPago: typeof window !== 'undefined' && !!(window as any).MercadoPago
    });

    if (paymentConfig.mercadopagoPublicKey && typeof window !== 'undefined' && (window as any).MercadoPago) {
      try {
        const mp = new (window as any).MercadoPago(paymentConfig.mercadopagoPublicKey);
        setMercadoPago(mp);
        console.log('[MP SDK] ✅ Initialized successfully with public key:', paymentConfig.mercadopagoPublicKey);
      } catch (error) {
        console.error('[MP SDK] ❌ Failed to initialize:', error);
      }
    } else {
      console.warn('[MP SDK] ⚠️ Not initialized. Missing:', {
        publicKey: !paymentConfig.mercadopagoPublicKey,
        window: typeof window === 'undefined',
        sdk: !(window as any).MercadoPago
      });
    }
  }, [paymentConfig.mercadopagoPublicKey]);

  // Configuração da API do Super Frete (Estrutura de dados)
  const ORIGIN_ZIP = originAddress?.zipCode || '07033191';
  const ORIGIN_CITY = originAddress ? `${originAddress.city} - ${originAddress.state}` : 'Guarulhos - SP';

  const formatCurrency = (value: number) => {
    return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const subtotal = useMemo(() => cart.reduce((acc, i) => acc + i.price * i.quantity, 0), [cart]);

  // Cálculos físicos da carga
  const physicalStats = useMemo(() => {
    const weight = cart.reduce((acc, item) => acc + (item.weight || 0) * item.quantity, 0);
    // Cubagem aproximada (em cm³)
    const volume = cart.reduce((acc, item) => acc + ((item.width || 0) * (item.height || 0) * (item.length || 0) * item.quantity), 0);
    return { weight, volume };
  }, [cart]);

  const discountAmount = useMemo(() => {
    if (!appliedCoupon) return 0;
    if (appliedCoupon.type === 'PERCENT') return subtotal * appliedCoupon.value;
    return Math.min(appliedCoupon.value, subtotal);
  }, [appliedCoupon, subtotal]);

  const total = subtotal + (selectedShipping?.price || 0) - discountAmount;

  useEffect(() => {
    if (paymentMethod === PaymentMethod.PIX && paymentConfig.directPixKey) {
      const data = generatePixData(paymentConfig.directPixKey, total, `Pedido Onbio`);
      setPixData(data);
    } else {
      setPixData(null);
    }
  }, [paymentMethod, total, paymentConfig.directPixKey]);

  const handleCalculateShipping = async () => {
    const cleanZip = address.zipCode.replace(/\D/g, '');
    if (cleanZip.length !== 8) {
      alert("Informe um CEP válido com 8 dígitos para calcular.");
      return;
    }

    setIsSearching(true);
    setShippingOptions([]);
    setSelectedShipping(null);

    try {
      // Simulação da chamada Super Frete
      // Em produção, aqui você faria o POST para a API do Super Frete enviando:
      // from_zip_code: ORIGIN_ZIP
      // to_zip_code: cleanZip
      // products: cart.map(...)

      const viaCepRes = await fetch(`https://viacep.com.br/ws/${cleanZip}/json/`);
      const viaCepData = await viaCepRes.json();

      if (viaCepData.erro) {
        alert("CEP não encontrado.");
        setIsSearching(false);
        return;
      }

      // Atualiza campos de endereço se for personalizado
      if (isCustomAddress || !currentUser) {
        setAddress(prev => ({
          ...prev,
          street: viaCepData.logradouro || prev.street,
          neighborhood: viaCepData.bairro || prev.neighborhood,
          city: viaCepData.localidade || prev.city,
          state: viaCepData.uf || prev.state
        }));
      }

      if (!superFreteToken) {
        // Fallback para simulação se não tiver token (mantendo comportamento anterior para evitar travamento total)
        console.warn("Token SuperFrete não configurado. Usando simulação.");
        // ... lógica de simulação anterior ou alerta ...
        // Para esta task, vamos tentar usar o serviço se tiver token, senão simulação.
        const destinationRegion = parseInt(cleanZip[0]);
        const originRegion = parseInt(ORIGIN_ZIP[0]);
        let distanceMultiplier = 1.0;
        if (destinationRegion === originRegion) distanceMultiplier = 1.0;
        else if (Math.abs(destinationRegion - originRegion) <= 2) distanceMultiplier = 1.5;
        else distanceMultiplier = 2.2;
        const weightCost = physicalStats.weight * 4.5;
        const baseFee = 12.0;

        const options: ShippingOption[] = ([
          {
            id: 'sf_pac', company: 'SuperFrete (Correios)', name: 'PAC (Simulado)',
            price: (baseFee * distanceMultiplier) + weightCost,
            days: destinationRegion === originRegion ? 4 : 8, type: 'ECONOMICO'
          },
          {
            id: 'sf_sedex', company: 'SuperFrete (Correios)', name: 'SEDEX (Simulado)',
            price: (baseFee * 2 * distanceMultiplier) + (weightCost * 1.2),
            days: destinationRegion === originRegion ? 1 : 3, type: 'EXPRESSO'
          }
        ] as ShippingOption[]).sort((a, b) => a.price - b.price);

        setShippingOptions(options);
        setSelectedShipping(options[0]);
        setIsSearching(false);
        return;
      }

      // Chamada oficial API SuperFrete
      // IMPORTANTE: Usar a mesma lógica de empilhamento da Edge Function para evitar divergência de valores
      const itemsForFreight = cart.map(item => ({
        weight: item.weight || 0.1,
        height: item.height || 1,
        width: item.width || 1,
        length: item.length || 1,
        quantity: item.quantity
      }));

      const quotes = await calculateFreight(itemsForFreight, ORIGIN_ZIP, cleanZip, superFreteToken, subtotal);

      if (!quotes || quotes.length === 0) {
        throw new Error('Nenhuma opção de frete disponível.');
      }

      const options: ShippingOption[] = quotes.map((q: any) => ({
        id: `sf_${q.id}`,
        company: q.company?.name || 'SuperFrete',
        name: q.name,
        price: parseFloat(q.custom_price || q.price),
        days: q.delivery_time,
        type: (q.name.toLowerCase().includes('sedex') ? 'EXPRESSO' : 'ECONOMICO') as 'ECONOMICO' | 'EXPRESSO',
        logo: q.company?.picture
      })).sort((a, b) => a.price - b.price);

      setShippingOptions(options);
      setSelectedShipping(options[0]);
      setIsSearching(false);

    } catch (error) {
      console.error("Erro no cálculo logístico:", error);
      setIsSearching(false);
      alert(error instanceof Error ? error.message : "Houve um erro ao conectar com o serviço de frete. Tente novamente.");
    }
  };

  const validationErrors = useMemo(() => {
    const errs: string[] = [];
    if (!selectedShipping) errs.push("Cálculo de frete pendente.");
    if (isCustomAddress && (!address.street || !address.number || !address.zipCode || !address.city || !address.state)) {
      errs.push("Endereço de entrega incompleto.");
    }
    if (paymentMethod === PaymentMethod.CARD && selectedCardId === 'new') {
      if (!cardData.number || !cardData.name || !cardData.expiry || !cardData.cvv) {
        errs.push("Dados do novo cartão de crédito incompletos.");
      }
    }

    if (paymentMethod === PaymentMethod.MERCADO_PAGO) {
      if (!cpf || cpf.length < 11) {
        errs.push("CPF do cadastro é obrigatório para pagamento.");
      }
      if (!payerEmail || !payerEmail.includes('@')) {
        errs.push("E-mail do cadastro é obrigatório.");
      }
      if (!cardData.number || !cardData.name || !cardData.expiry || !cardData.cvv) {
        errs.push("Dados do cartão incompletos.");
      }
    }
    return errs;
  }, [selectedShipping, isCustomAddress, address, paymentMethod, cardData, selectedCardId, savedCards, cpf]);

  const handleCheckout = () => {
    if (cart.length === 0) return;
    if (!currentUser) { onRequireLogin(); return; }

    if (validationErrors.length > 0) {
      setShowValidationAlert(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setIsProcessing(true);

    const orderData: Order = {
      id: `ord_${Math.random().toString(36).substr(2, 9)}`,
      customerId: currentUser.id,
      items: cart.map(i => ({ productId: i.id, quantity: i.quantity, price: i.price, selectedSize: i.selectedSize })),
      total,
      shippingCost: selectedShipping?.price,
      status: OrderStatus.PENDING,
      paymentMethod,
      createdAt: new Date().toISOString(),
      carrier: `${selectedShipping?.company} (${selectedShipping?.name})`,
      estimatedDelivery: `${selectedShipping?.days} dias úteis`,
      shippingAddress: address
    };

    if (paymentMethod === PaymentMethod.MERCADO_PAGO) {
      console.log('[MP] Starting Mercado Pago payment flow');
      console.log('[MP] Current state:', {
        hasMercadoPago: !!mercadoPago,
        hasCardData: !!cardData,
        cardNumber: cardData?.number ? 'present' : 'missing',
        cardName: cardData?.name ? 'present' : 'missing',
        cardExpiry: cardData?.expiry ? 'present' : 'missing',
        cardCvv: cardData?.cvv ? 'present' : 'missing',
        installments,
        userEmail: currentUser?.email,
        total
      });

      import('../src/services/mercadopago').then(async ({ processDirectPayment }) => {
        try {
          console.log('[MP] Module imported successfully');

          if (!mercadoPago) {
            throw new Error('SDK do Mercado Pago não carregado');
          }
          console.log('[MP] SDK check passed');

          // Tokenize card
          console.log('[MP] Creating card token...');
          let cardNumber = cardData.number.replace(/\s/g, '');

          if (selectedCardId !== 'new') {
            const savedCard = savedCards.find(c => c.id === selectedCardId);
            if (savedCard) {
              cardNumber = savedCard.cardNumber;
            }
          }

          const [expMonth, expYear] = cardData.expiry.split('/');

          const tokenData = {
            cardNumber: cardNumber,
            cardholderName: cardData.name,
            cardExpirationMonth: expMonth,
            cardExpirationYear: `20${expYear}`,
            securityCode: cardData.cvv,
            identification: {
              type: 'CPF',
              number: cpf
            }
          };

          console.log('[MP] Tokenizing with data:', {
            ...tokenData,
            cardNumber: '***',
            securityCode: '***'
          });

          const cardTokenResponse = await mercadoPago.createCardToken(tokenData);

          if (!cardTokenResponse || !cardTokenResponse.id) {
            throw new Error('Erro ao tokenizar cartão');
          }

          console.log('[MP] Card token created:', cardTokenResponse.id);

          // Get payment method ID from card number
          const paymentMethodId = await getPaymentMethodId(cardNumber.substring(0, 6));

          // Save order first
          await onPlaceOrder(orderData);

          const orderId = `ord_${Date.now()}`;
          const paymentResult = await processDirectPayment(
            cardTokenResponse.id,
            paymentMethodId,
            payerEmail || currentUser?.email || 'email@teste.com',
            total,
            `Pedido Onbio #${orderData.id}`,
            installments,
            'CPF',
            cpf,
            orderId
          );

          console.log('[MP] Payment result:', paymentResult);

          if (paymentResult.status === 'approved') {
            if (shouldSaveCard && currentUser && selectedCardId === 'new') {
              try {
                const lastFour = cardNumber.slice(-4);
                await saveCard({
                  userId: currentUser.id,
                  lastFour,
                  brand: paymentMethodId,
                  holderName: cardData.name,
                  cardNumber: cardNumber
                });
                console.log('[MP] Card saved successfully');
              } catch (saveErr) {
                console.error('[MP] Error saving card:', saveErr);
              }
            }
            setIsProcessing(false);
            setPaymentSuccess(true);
            // Optional: Redirect after a few seconds or let user click button
            setTimeout(() => {
              window.location.href = '/dashboard?payment=success';
            }, 3000);
          } else if (paymentResult.status === 'pending' || paymentResult.status === 'in_process') {
            alert('⏳ Pagamento em análise. Você será notificado quando for aprovado.');
            window.location.href = '/dashboard?payment=pending';
          } else {
            alert(`❌ Pagamento recusado: ${paymentResult.status_detail}`);
            setIsProcessing(false);
          }
        } catch (err: any) {
          console.error('[MP] Payment error:', err);
          console.error('[MP] Error details:', {
            message: err.message,
            stack: err.stack,
            name: err.name,
            cause: err.cause
          });
          alert(err.message || 'Erro ao processar pagamento.');
          setIsProcessing(false);
        }
      });
      return;
    }

    // Fluxo padrão para PIX/CARD direto
    setTimeout(async () => {
      await onPlaceOrder(orderData);
      setIsProcessing(false);
    }, 2000);
  };

  const isCardPayment = paymentMethod === PaymentMethod.CARD || paymentMethod === PaymentMethod.MERCADO_PAGO;

  // Helper function to identify payment method from card BIN
  const getPaymentMethodId = async (bin: string): Promise<string> => {
    // Common card BIN ranges
    if (bin.startsWith('4')) return 'visa';
    if (bin.startsWith('5')) return 'master';
    if (bin.startsWith('37') || bin.startsWith('34')) return 'amex';
    if (bin.startsWith('6')) return 'elo';
    if (bin.startsWith('38') || bin.startsWith('36')) return 'diners';
    return 'visa'; // default fallback
  };

  return (
    <div className="max-w-7xl mx-auto pb-20 animate-in fade-in">
      {isProcessing && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center">
          <div className="bg-white p-12 rounded-[3rem] shadow-2xl flex flex-col items-center gap-6 animate-in zoom-in-95">
            <Loader2 className="animate-spin text-[#002b5c]" size={40} />
            <div className="text-center">
              <h3 className="text-2xl font-black text-[#002b5c] italic tracking-tight uppercase">Processando Pedido</h3>
              <p className="text-slate-500 font-medium">Validando transação segura...</p>
            </div>
          </div>
        </div>
      )}

      {paymentSuccess && (
        <div className="fixed inset-0 bg-green-900/40 backdrop-blur-sm z-[100] flex items-center justify-center">
          <div className="bg-white p-12 rounded-[3rem] shadow-2xl flex flex-col items-center gap-6 animate-in zoom-in-95">
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center">
              <CheckCircle className="text-green-600" size={40} />
            </div>
            <div className="text-center space-y-2">
              <h3 className="text-3xl font-black text-green-600 italic tracking-tight uppercase">Pagamento Aprovado!</h3>
              <p className="text-slate-500 font-medium">Seu pedido foi confirmado com sucesso.</p>
              <p className="text-xs text-slate-400">Redirecionando para seus pedidos...</p>
            </div>
            <button
              onClick={() => window.location.href = '/dashboard?payment=success'}
              className="bg-green-600 text-white px-8 py-3 rounded-2xl font-black uppercase tracking-widest hover:bg-green-700 transition-all shadow-lg shadow-green-200 mt-4"
            >
              Ver Meus Pedidos
            </button>
          </div>
        </div>
      )}

      {showValidationAlert && validationErrors.length > 0 && (
        <div className="mb-8 bg-red-50 border-2 border-red-100 p-8 rounded-[2rem] flex items-start gap-6 animate-in slide-in-from-top-4">
          <div className="w-12 h-12 bg-red-500 text-white rounded-2xl flex items-center justify-center shrink-0 shadow-lg shadow-red-200">
            <AlertTriangle size={24} />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-black text-red-700 uppercase tracking-tight italic">Informações Faltantes</h3>
            <p className="text-sm text-red-500 font-medium mt-1">Por favor, complete os seguintes campos para finalizar sua compra:</p>
            <ul className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2">
              {validationErrors.map((err, i) => (
                <li key={i} className="flex items-center gap-2 text-xs font-black text-red-600 uppercase tracking-widest bg-white/50 px-4 py-2 rounded-xl">
                  <div className="w-1.5 h-1.5 bg-red-500 rounded-full" /> {err}
                </li>
              ))}
            </ul>
          </div>
          <button onClick={() => setShowValidationAlert(false)} className="text-red-300 hover:text-red-500"><X size={20} /></button>
        </div>
      )}

      <button onClick={onBack} className="flex items-center gap-2 text-slate-400 hover:text-[#002b5c] font-black uppercase text-[10px] tracking-widest mb-10 group">
        <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" /> VOLTAR PARA A LOJA
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-8 space-y-8">

          <div className="bg-white rounded-[2.5rem] border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-8 pb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <ShoppingBag className="text-[#002b5c]" size={22} />
                <h3 className="text-xl font-black text-[#002b5c] italic">Sua Sacola</h3>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 px-4 py-2 bg-slate-50 rounded-xl border border-slate-100">
                  <Scale size={14} className="text-blue-600" />
                  <span className="text-[10px] font-black uppercase text-slate-500">{physicalStats.weight.toFixed(2)} kg</span>
                </div>
                <div className="flex items-center gap-2 px-4 py-2 bg-slate-50 rounded-xl border border-slate-100">
                  <Ruler size={14} className="text-blue-600" />
                  <span className="text-[10px] font-black uppercase text-slate-500">{(physicalStats.volume / 1000).toFixed(1)} L (Cub.)</span>
                </div>
              </div>
            </div>
            <div className="p-8 pt-0 space-y-4">
              {cart.map((item, idx) => (
                <div key={idx} className="flex items-center gap-6 py-4 border-b border-slate-50 last:border-0">
                  <div className="w-16 h-16 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center p-2">
                    <img src={item.images[0]} className="w-full h-full object-contain" />
                  </div>
                  <div className="flex-1">
                    <h4 className="font-black text-slate-900 text-sm mb-1">{item.name}</h4>
                    <div className="flex items-center gap-4">
                      <p className="text-[10px] font-bold text-slate-400 uppercase">{item.selectedSize || 'Unico'} • {item.weight}kg</p>
                      <div className="flex items-center gap-2 bg-slate-50 rounded-lg border border-slate-100 px-2 py-1">
                        <button
                          onClick={() => onUpdateQty(item.id, -1)}
                          className="p-1 hover:bg-slate-200 rounded-md transition-colors text-slate-500"
                        >
                          <Minus size={12} />
                        </button>
                        <span className="text-[10px] font-black text-[#002b5c] w-4 text-center">{item.quantity}</span>
                        <button
                          onClick={() => onUpdateQty(item.id, 1)}
                          className="p-1 hover:bg-slate-200 rounded-md transition-colors text-slate-500"
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-black text-slate-900 italic">R$ {formatCurrency(item.price * item.quantity)}</p>
                  </div>
                  <button onClick={() => onRemove(item.id)} className="p-2 text-slate-300 hover:text-red-500 transition-colors"><Trash2 size={18} /></button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-[2.5rem] border border-slate-200 p-10 shadow-sm space-y-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-[#002b5c]">
                <MapPin size={24} />
                <h3 className="text-xl font-black italic">Endereço de Entrega</h3>
              </div>
              {currentUser && (
                <button
                  onClick={() => setIsCustomAddress(!isCustomAddress)}
                  className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-blue-600 hover:text-blue-800 transition-colors bg-blue-50 px-4 py-2 rounded-xl"
                >
                  {isCustomAddress ? <UserIcon size={14} /> : <Plus size={14} />}
                  {isCustomAddress ? 'Usar meu endereço padrão' : 'Entregar em outro endereço'}
                </button>
              )}
            </div>

            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between ml-1">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">CEP de Destino</label>
                  </div>
                  <div className="flex gap-2">
                    <input
                      placeholder="00000-000"
                      value={address.zipCode}
                      onChange={e => setAddress({ ...address, zipCode: e.target.value.replace(/\D/g, '').slice(0, 8) })}
                      className="flex-1 bg-slate-50 border border-slate-100 px-6 py-4 font-black text-slate-900 rounded-2xl outline-none focus:border-[#002b5c] transition-all"
                    />
                    <button
                      onClick={handleCalculateShipping}
                      disabled={isSearching || cart.length === 0}
                      className="bg-[#002b5c] text-white px-8 rounded-2xl font-black text-[11px] uppercase tracking-widest hover:brightness-110 transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-900/10 min-w-[140px] disabled:opacity-50"
                    >
                      {isSearching ? <Loader2 className="animate-spin" size={16} /> : 'CALCULAR'}
                    </button>
                  </div>
                </div>
              </div>

              {(isCustomAddress || !currentUser) && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 animate-in slide-in-from-top-2">
                  <div className="md:col-span-9 space-y-2">
                    <label className="text-[9px] font-black uppercase text-slate-400 ml-1">Rua / Logradouro</label>
                    <input value={address.street} onChange={e => setAddress({ ...address, street: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-5 py-3.5 rounded-xl font-bold" />
                  </div>
                  <div className="md:col-span-3 space-y-2">
                    <label className="text-[9px] font-black uppercase text-slate-400 ml-1">Número</label>
                    <input value={address.number} onChange={e => setAddress({ ...address, number: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-5 py-3.5 rounded-xl font-bold" />
                  </div>
                  <div className="md:col-span-5 space-y-2">
                    <label className="text-[9px] font-black uppercase text-slate-400 ml-1">Bairro</label>
                    <input value={address.neighborhood} onChange={e => setAddress({ ...address, neighborhood: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-5 py-3.5 rounded-xl font-bold" />
                  </div>
                  <div className="md:col-span-5 space-y-2">
                    <label className="text-[9px] font-black uppercase text-slate-400 ml-1">Cidade</label>
                    <input value={address.city} onChange={e => setAddress({ ...address, city: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-5 py-3.5 rounded-xl font-bold" />
                  </div>
                  <div className="md:col-span-2 space-y-2">
                    <label className="text-[9px] font-black uppercase text-slate-400 ml-1">UF</label>
                    <input maxLength={2} value={address.state} onChange={e => setAddress({ ...address, state: e.target.value.toUpperCase() })} className="w-full bg-slate-50 border border-slate-100 px-5 py-3.5 rounded-xl font-black text-center" />
                  </div>
                </div>
              )}

              {/* CPF e Email automatizados do cadastro */}

              {shippingOptions.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 animate-in fade-in">
                  {shippingOptions.map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => setSelectedShipping(opt)}
                      className={`flex items-center justify-between p-6 rounded-[2rem] border-2 transition-all group ${selectedShipping?.id === opt.id ? 'border-[#002b5c] bg-blue-50/30' : 'border-slate-100 bg-white hover:border-slate-200'}`}
                    >
                      <div className="text-left">
                        <p className="text-[11px] font-black text-slate-900 uppercase tracking-widest">{opt.company} {opt.name}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <Clock size={10} className="text-slate-400" />
                          <p className="text-[10px] font-bold text-slate-400 italic">Chega em {opt.days} dias úteis</p>
                        </div>
                      </div>
                      <span className="text-lg font-black text-[#002b5c] italic">R$ {formatCurrency(opt.price)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-[2.5rem] border border-slate-200 p-10 shadow-sm space-y-8">
            <div className="flex items-center gap-3 text-[#002b5c]">
              <ShieldCheck size={24} />
              <h3 className="text-xl font-black italic">Forma de Pagamento</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { type: PaymentMethod.MERCADO_PAGO, icon: <CreditCard size={24} />, label: 'Cartão de Crédito', sub: 'Pagamento Direto' },
                { type: PaymentMethod.PIX, icon: <Zap size={24} />, label: 'Pix', sub: 'Liberação Imediata' },
              ].map((m) => (
                <button
                  key={m.type}
                  onClick={() => {
                    setPaymentMethod(m.type as any);
                    if (showValidationAlert) setShowValidationAlert(false);
                  }}
                  className={`flex flex-col gap-3 p-6 rounded-3xl border-2 transition-all text-left group ${paymentMethod === m.type ? 'border-[#002b5c] bg-blue-50/30' : 'border-slate-100 bg-white hover:border-slate-200'}`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${paymentMethod === m.type ? 'bg-[#002b5c] text-white shadow-lg' : 'bg-slate-50 text-slate-400'}`}>{m.icon}</div>
                  <div>
                    <p className="font-black text-[11px] text-slate-900 uppercase tracking-tight">{m.label}</p>
                    <p className="text-[10px] font-bold text-slate-400 mt-1">{m.sub}</p>
                  </div>
                </button>
              ))}
            </div>

            {isCardPayment && (
              <div className="bg-slate-50/50 border border-slate-100 p-10 rounded-[2.5rem] space-y-8 animate-in zoom-in-95">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                  <CardIcon className="text-[#002b5c]" size={20} />
                  <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Informações do Cartão</p>
                </div>
                <div className="md:col-span-2 space-y-4">
                  <div className="flex flex-col gap-2">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Cartão para Pagamento</label>
                    <select
                      value={selectedCardId}
                      onChange={e => {
                        setSelectedCardId(e.target.value);
                        if (e.target.value !== 'new') {
                          const card = savedCards.find(c => c.id === e.target.value);
                          if (card) {
                            setCardData({
                              number: '**** **** **** ' + card.lastFour,
                              name: card.holderName,
                              expiry: card.expiry,
                              cvv: ''
                            });
                          }
                        } else {
                          setCardData({ number: '', name: '', expiry: '', cvv: '' });
                        }
                      }}
                      className="w-full bg-white border border-slate-200 px-6 py-4 rounded-2xl font-black text-[#002b5c] outline-none focus:border-[#002b5c] transition-all"
                    >
                      <option value="new">Digite um novo cartão</option>
                      {savedCards.map(c => (
                        <option key={c.id} value={c.id}>{c.brand} final {c.lastFour}</option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8 animate-in slide-in-from-top-2">
                    {selectedCardId === 'new' && (
                      <div className="md:col-span-2 space-y-2">
                        <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Número do Cartão</label>
                        <input
                          placeholder="0000 0000 0000 0000"
                          value={cardData.number}
                          onChange={e => setCardData({ ...cardData, number: e.target.value.replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ') })}
                          className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl font-black text-[#002b5c] tracking-widest outline-none focus:border-[#002b5c] transition-all text-sm"
                        />
                      </div>
                    )}

                    <div className="md:col-span-2 space-y-2">
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Nome no Cartão</label>
                      <input
                        placeholder="Como impresso no cartão"
                        value={cardData.name}
                        onChange={e => setCardData({ ...cardData, name: e.target.value.toUpperCase() })}
                        className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl font-black text-[#002b5c] outline-none focus:border-[#002b5c] transition-all text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Validade</label>
                        <input
                          placeholder="MM/AA"
                          value={cardData.expiry}
                          onChange={e => setCardData({ ...cardData, expiry: e.target.value })}
                          className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl font-black text-center outline-none focus:border-[#002b5c] transition-all text-sm"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">CVV</label>
                        <input
                          placeholder="000"
                          value={cardData.cvv}
                          maxLength={3}
                          onChange={e => setCardData({ ...cardData, cvv: e.target.value.replace(/\D/g, '') })}
                          className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl font-black text-center outline-none focus:border-[#002b5c] transition-all text-sm"
                        />
                      </div>
                    </div>

                    <div className="md:col-span-2 space-y-2">
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Parcelas</label>
                      <select
                        value={installments}
                        onChange={e => setInstallments(Number(e.target.value))}
                        className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl font-black text-[#002b5c] outline-none focus:border-[#002b5c] transition-all text-sm"
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(i => (
                          <option key={i} value={i}>
                            {i}x de R$ {formatCurrency(total / i)} {i === 1 ? '(à vista)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedCardId === 'new' && currentUser && (
                      <div className="md:col-span-2 flex items-center gap-2 px-2">
                        <input
                          type="checkbox"
                          id="saveCard"
                          checked={shouldSaveCard}
                          onChange={e => setShouldSaveCard(e.target.checked)}
                          className="w-4 h-4 rounded text-[#002b5c]"
                        />
                        <label htmlFor="saveCard" className="text-[10px] font-black text-slate-400 uppercase tracking-widest cursor-pointer">Salvar este cartão para a próxima compra</label>
                      </div>
                    )}
                  </div>

                  {selectedCardId !== 'new' && (
                    <div className="p-6 bg-[#002b5c]/5 rounded-2xl border border-[#002b5c]/10 flex items-center gap-4">
                      <Lock className="text-[#002b5c]" size={20} />
                      <div>
                        <p className="text-[11px] font-black text-[#002b5c] uppercase">Pagamento Seguro</p>
                        <p className="text-[10px] text-slate-500 font-medium">Usando seu cartão final {savedCards.find(c => c.id === selectedCardId)?.lastFour}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {paymentMethod === PaymentMethod.PIX && pixData && (
              <div className="bg-slate-50/50 border border-slate-100 p-10 rounded-[2.5rem] space-y-8 animate-in zoom-in-95">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                  <Zap className="text-[#002b5c]" size={20} />
                  <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Pagar com Pix</p>
                </div>
                <div className="flex flex-col items-center justify-center gap-6">
                  <img src={pixData.qrCodeUrl} alt="QR Code Pix" className="w-48 h-48 border border-slate-200 rounded-xl p-2" />
                  <p className="text-sm font-black text-slate-700 text-center">Escaneie o QR Code acima com o aplicativo do seu banco.</p>
                  <button
                    onClick={() => navigator.clipboard.writeText(pixData.payload)}
                    className="flex items-center gap-2 bg-[#002b5c] text-white px-6 py-3 rounded-xl font-black text-[11px] uppercase tracking-widest hover:brightness-110 transition-all"
                  >
                    <Copy size={16} /> COPIAR CÓDIGO PIX
                  </button>
                  <p className="text-xs text-slate-500 text-center">O pedido será confirmado após a identificação do pagamento.</p>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-4">
          <div className="bg-[#050b1d] rounded-[3rem] p-10 text-white shadow-2xl space-y-8 sticky top-24 border border-white/5">
            <div className="flex items-center gap-3">
              <ReceiptText className="text-blue-400" />
              <h3 className="text-2xl font-black italic tracking-tighter">Resumo Final</h3>
            </div>
            <div className="space-y-4 text-[11px] font-black uppercase tracking-widest text-slate-500">
              <div className="flex justify-between items-center"><span>Itens ({cart.length})</span><span className="text-white text-sm">R$ {formatCurrency(subtotal)}</span></div>
              <div className="flex justify-between items-center">
                <span>Entrega (Super Frete)</span>
                <span className={`text-sm ${selectedShipping ? 'text-white' : 'text-orange-400 animate-pulse'}`}>
                  {selectedShipping ? `R$ ${formatCurrency(selectedShipping.price)}` : 'A calcular'}
                </span>
              </div>
              {appliedCoupon && (
                <div className="flex justify-between items-center text-emerald-400">
                  <span>Desconto ({appliedCoupon.code})</span>
                  <span className="text-sm">- R$ {formatCurrency(discountAmount)}</span>
                </div>
              )}
            </div>
            <div className="border-t border-white/10 pt-6">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Total a Pagar</p>
              <p className="text-5xl font-black tracking-tighter italic text-white">R$ {formatCurrency(total)}</p>
            </div>
            <button
              disabled={isProcessing || cart.length === 0}
              onClick={handleCheckout}
              className={`w-full py-6 rounded-[2rem] font-black text-[12px] uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-3 shadow-2xl ${validationErrors.length > 0 && !isProcessing
                ? 'bg-slate-800 text-slate-400 cursor-not-allowed'
                : 'bg-[#002b5c] hover:bg-blue-600 text-white shadow-blue-900/40 active:scale-95'
                }`}
            >
              {isProcessing ? 'PROCESSANDO...' : 'FECHAR PEDIDO'} <ArrowRight size={18} />
            </button>

            <button
              onClick={onBack}
              disabled={isProcessing}
              className="w-full py-4 rounded-2xl flex items-center justify-center gap-2 border border-blue-400/20 text-blue-400/80 hover:bg-blue-400/5 transition-all text-[10px] font-black uppercase tracking-widest"
            >
              <ShoppingBag size={14} /> continuar comprando
            </button>
            <div className="flex flex-col items-center gap-4 opacity-40">
              <div className="h-px w-full bg-white/10" />
              <div className="flex items-center gap-4">
                <img src="https://logodownload.org/wp-content/uploads/2019/06/mercado-pago-logo-0.png" className="h-4 object-contain invert" alt="Mercado Pago" />
                <ShieldCheck size={16} />
              </div>
            </div>
          </div>
        </div>
      </div >
    </div >
  );
};

export default CheckoutView;
