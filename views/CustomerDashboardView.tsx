
import React, { useState } from 'react';
import { supabase } from '../src/lib/supabase';
import { BankSelect } from '../components/BankSelect';
import { formatPersonName } from '../src/utils/formatName';
import { User, UserRole, Order, OrderStatus, Product, TrackingEvent, LogisticsConfig, PaymentConfig, UserCard } from '../types';
import { Package, Truck, CheckCircle, Clock, ShoppingBag, MapPin, ChevronRight, User as UserIcon, Mail, Fingerprint, Map as MapIcon, Calendar, ExternalLink, Box, Save, Edit, X, Receipt, Globe, CreditCard, QrCode, Zap, ChevronDown, Check, Copy, Lock, Star, Shield, ShieldAlert, FileText, Trash2, Link as LinkIcon, Users, RefreshCcw, Plus, Wallet } from 'lucide-react';
import { ConsentCheckbox } from '../components/LGPDConsent';
import { Alert } from '../components/Alert';
import { syncTrackingInfo } from '../src/services/superfrete';
import { createMercadoPagoPreference } from '../src/services/mercadopago';
import { generatePixData, getSavedCards, saveCard } from '../src/services/payment';
import { PaymentMethod, CartItem } from '../types';
import { PixTimer } from '../src/components/PixTimer';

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
  initialTab?: 'pedidos' | 'dados' | 'seguranca' | 'indicacoes';
}

const CustomerDashboardView: React.FC<CustomerDashboardViewProps> = ({
  user, orders, products, onUpdateProfile, onGoToStore, onUpdateOrder, logisticsConfig, paymentConfig, onSubmitTestimonial, initialTab
}) => {
  const [activeTab, setActiveTab] = useState<'pedidos' | 'dados' | 'seguranca' | 'indicacoes'>(initialTab || 'pedidos');
  const [isSyncing, setIsSyncing] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState<string | null>(null);
  const [showPaymentSelector, setShowPaymentSelector] = useState<string | null>(null);
  const [tempPaymentMethod, setTempPaymentMethod] = useState<PaymentMethod | null>(null);

  const [savedCards, setSavedCards] = useState<UserCard[]>([]);
  const [selectedCardId, setSelectedCardId] = useState<string>('new');
  const [cardData, setCardData] = useState({ number: '', name: user.name || '', expiry: '', cvv: '' });
  const [shouldSaveCard, setShouldSaveCard] = useState(false);
  const [pixData, setPixData] = useState<{ payload: string; qrCodeUrl: string; createdAt?: string } | null>(null);
  const [installments, setInstallments] = useState(1);
  const [installmentOptions, setInstallmentOptions] = useState<any[]>([]);
  const [isFetchingInstallments, setIsFetchingInstallments] = useState(false);

  // Estados para Avaliação de Depoimento
  const [reviewOrder, setReviewOrder] = useState<Order | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [rating, setRating] = useState(5);
  const [content, setContent] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [marketingAccepted, setMarketingAccepted] = useState(user.marketing_opt_in || false);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  const [invitationLinks, setInvitationLinks] = useState<any[]>([]);
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);

  React.useEffect(() => {
    let intervalId: any;

    if (user.role === 'MANAGER' && activeTab === 'indicacoes') {
      fetchInvitationLinks();

      // Poll every 10 seconds to keep the status updated automatically
      intervalId = setInterval(fetchInvitationLinks, 10000);

      // Also refresh on window focus for instant feedback when returning to this tab
      const handleFocus = () => {
        fetchInvitationLinks();
      };
      window.addEventListener('focus', handleFocus);

      return () => {
        clearInterval(intervalId);
        window.removeEventListener('focus', handleFocus);
      };
    }
  }, [user.role, activeTab]);

  const fetchInvitationLinks = async () => {
    try {
      const { data, error } = await supabase
        .from('invitation_links')
        .select('*')
        .eq('manager_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setInvitationLinks(data || []);
    } catch (err) {
      console.error('Error fetching invitation links:', err);
    }
  };

  const handleGenerateLink = async () => {
    setIsGeneratingLink(true);
    try {
      const token = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);

      const { data, error } = await supabase
        .from('invitation_links')
        .insert([{
          code: token,
          manager_id: user.id,
          used: false
        }])
        .select()
        .single();

      if (error) throw error;

      setInvitationLinks([data, ...invitationLinks]);
      setSuccessMessage('Novo convite gerado com sucesso!');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err) {
      console.error('Error generating link:', err);
      setErrorMessage('Erro ao gerar convite.');
      setTimeout(() => setErrorMessage(null), 3000);
    } finally {
      setIsGeneratingLink(false);
    }
  };

  React.useEffect(() => {
    const hasRecentOrders = orders.some(o => (Date.now() - new Date(o.createdAt).getTime()) < 20000);
    if (!hasRecentOrders) return;

    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [orders]);

  const getTrackingUrl = (code: string, carrier?: string, serviceId?: number) => {
    if (!code) return null;
    const cleanCode = code.trim();
    let c = carrier?.toLowerCase() || '';

    // Use service ID to determine carrier if carrier name is empty/generic
    if (!c && serviceId) {
      if (serviceId === 1 || serviceId === 2 || serviceId === 17) {
        c = 'correios';
      } else if (serviceId === 3 || serviceId === 4) {
        c = 'jadlog';
      } else if (serviceId === 31) {
        c = 'loggi';
      }
    }

    // Auto-detect carrier if empty
    if (!c) {
      if (/^[a-zA-Z]{2}\d{9}[a-zA-Z]{2}$/.test(cleanCode) || cleanCode.toUpperCase().endsWith('BR')) {
        c = 'correios';
      } else if (/^\d{9,14}$/.test(cleanCode)) {
        c = 'jadlog';
      } else if (cleanCode.toLowerCase().startsWith('lgi')) {
        c = 'loggi';
      }
    }

    if (c.includes('correios')) return `https://www.linkcorreios.com.br/${cleanCode}`;
    if (c.includes('loggi')) return `https://app.loggi.com/rastreador/${cleanCode}`;
    if (c.includes('jadlog')) return `https://www.jadlog.com.br/siteInstitucional/tracking.jad?cte=${cleanCode}`;
    return `https://www.google.com/search?q=rastreio+${cleanCode}`;
  };

  const getDisplayTrackingHistory = (order: Order): TrackingEvent[] => {
    if (!order) return [];

    const history = order.trackingHistory ? [...order.trackingHistory] : [];

    // Se o status principal for DELIVERED, mas não há evento de entrega no histórico:
    const hasDeliveredEvent = history.some(h =>
      h.status.toLowerCase().includes('entregue') ||
      h.status.toLowerCase().includes('delivered')
    );

    if (order.status === OrderStatus.DELIVERED && !hasDeliveredEvent) {
      history.unshift({
        status: 'DELIVERED',
        description: 'Objeto entregue ao destinatário.',
        date: new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
        location: order.shippingAddress ? `${order.shippingAddress.city}/${order.shippingAddress.state}` : 'Destino'
      });
    }

    // Se o status principal for CANCELLED, mas não há evento de cancelamento no histórico:
    const hasCancelledEvent = history.some(h =>
      h.status.toLowerCase().includes('cancelado') ||
      h.status.toLowerCase().includes('cancelled') ||
      h.status.toLowerCase().includes('canceled')
    );

    if (order.status === OrderStatus.CANCELLED && !hasCancelledEvent) {
      history.unshift({
        status: 'CANCELLED',
        description: 'Envio cancelado ou devolvido.',
        date: new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
        location: 'Logística'
      });
    }

    // Se o histórico estiver vazio mas temos um código de rastreio, criamos um evento de postagem como base
    if (history.length === 0 && order.trackingCode) {
      history.push({
        status: 'POSTED',
        description: 'Etiqueta de envio gerada e objeto postado.',
        date: new Date(order.createdAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
        location: order.shippingAddress ? `${order.shippingAddress.city}/${order.shippingAddress.state}` : 'Origem'
      });
    }

    return history;
  };

  const handleCopyCode = (code: string, orderId: string) => {
    navigator.clipboard.writeText(code);
    setCopyFeedback(orderId);
    setTimeout(() => setCopyFeedback(null), 2000);
  };
  const [showFullTracking, setShowFullTracking] = useState<string | null>(null);
  const processingRef = React.useRef(false);

  const maskCPF = (v: string) => {
    v = v.replace(/\D/g, "");
    if (v.length <= 11) {
      v = v.replace(/(\d{3})(\d)/, "$1.$2");
      v = v.replace(/(\d{3})(\d)/, "$1.$2");
      v = v.replace(/(\d{3})(\d{1,2})$/, "$1-$2");
      return v.slice(0, 14);
    } else {
      v = v.replace(/^(\d{2})(\d)/, "$1.$2");
      v = v.replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3");
      v = v.replace(/\.(\d{3})(\d)/, ".$1/$2");
      v = v.replace(/(\d{4})(\d)/, "$1-$2");
      return v.slice(0, 18);
    }
  };

  React.useEffect(() => {
    setMarketingAccepted(user.marketing_opt_in || false);
  }, [user.marketing_opt_in]);

  React.useEffect(() => {
    const syncActiveOrders = async () => {
      const ordersToSync = orders.filter(o =>
        o.labelId &&
        [OrderStatus.APPROVED, OrderStatus.LABEL_GENERATED, OrderStatus.PRINT_LABEL].includes(o.status)
      );

      for (const order of ordersToSync) {
        // Somente sincroniza se não houver erro crítico ou se o histórico estiver vazio
        // ou for necessário atualizar o status final
        await handleSyncTracking(order);
        await new Promise(r => setTimeout(r, 800)); // Pequeno delay entre requisições
      }
    };

    if (orders.length > 0) {
      syncActiveOrders();
    }
  }, []); // Executa apenas no mount inicial do dashboard

  React.useEffect(() => {
    const fetchInstallments = async () => {
      const order = orders.find(o => o.id === showPaymentSelector);
      if (!order || tempPaymentMethod !== PaymentMethod.MERCADO_PAGO) {
        setInstallmentOptions([]);
        return;
      }

      const bin = cardData.number.replace(/\s/g, '').slice(0, 6);
      if (bin.length < 6) {
        setInstallmentOptions([]);
        return;
      }

      if (!(window as any).MercadoPago || !paymentConfig.mercadopagoPublicKey) return;

      setIsFetchingInstallments(true);
      try {
        const mp = new (window as any).MercadoPago(paymentConfig.mercadopagoPublicKey);
        const results = await mp.getInstallments({
          amount: order.total.toString(),
          bin: bin,
          paymentTypeId: 'credit_card'
        });

        if (results && results.length > 0 && results[0].payer_costs) {
          setInstallmentOptions(results[0].payer_costs);
        } else {
          setInstallmentOptions([]);
        }
      } catch (err) {
        console.error('[MP SDK Dashboard] Error fetching installments:', err);
        setInstallmentOptions([]);
      } finally {
        setIsFetchingInstallments(false);
      }
    };

    fetchInstallments();
  }, [cardData.number, showPaymentSelector, tempPaymentMethod, paymentConfig.mercadopagoPublicKey]);

  const releaseLock = () => {
    (window as any).__sb2b_checkout_lock = false;
    processingRef.current = false;
    setIsPaying(null);
  };

  React.useEffect(() => {
    getSavedCards(user.id).then(setSavedCards);
  }, [user.id]);

  React.useEffect(() => {
    let interval: NodeJS.Timeout;

    if (pixData && showPaymentSelector) {
      interval = setInterval(async () => {
        try {
          const { supabase } = await import('../src/lib/supabase');
          const { data, error } = await supabase
            .from('orders')
            .select('status, payment_status')
            .eq('id', showPaymentSelector)
            .single();

          if (!error && data && data.status === 'APPROVED') {
            setSuccessMessage("Pagamento confirmado! O status do seu pedido foi atualizado.");
            onUpdateOrder(showPaymentSelector, {
              status: data.status,
              paymentStatus: data.payment_status
            });
            setShowPaymentSelector(null);
            setPixData(null);
            setIsPaying(null);
          }
        } catch (err) {
          console.error('[Polling] Error checking order status:', err);
        }
      }, 3000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [pixData, showPaymentSelector, onUpdateOrder]);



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
    if (isPaying || processingRef.current || (window as any).__sb2b_checkout_lock) {
      console.warn('[MP Dashboard] Blocked - already processing');
      return;
    }

    const finalMethod = newMethod || order.paymentMethod;
    let isPixGenerated = false;
    processingRef.current = true;
    (window as any).__sb2b_checkout_lock = true;
    setIsPaying(order.id);
    setErrorMessage(null);

    try {
      // 1. Sincronizar mudança de método com o banco de dados se necessário
      if (newMethod && newMethod !== order.paymentMethod) {
        console.log(`[MP Dashboard] Alterando método de ${order.paymentMethod} para ${newMethod}`);
        await onUpdateOrder(order.id, { paymentMethod: newMethod });
      }

      if (finalMethod === PaymentMethod.PIX) {
        const { processDirectPayment } = await import('../src/services/mercadopago');

        // Split name
        const nameParts = (user.name || 'Cliente').trim().split(' ');
        const firstName = nameParts[0];
        const lastName = nameParts.slice(1).join(' ') || ' ';

        const paymentResult = await processDirectPayment(
          null,
          'pix',
          user.email,
          order.total,
          `Pagamento Pedido #${order.id}`,
          1,
          (user.cpf?.replace(/\D/g, '').length || 0) > 11 ? 'CNPJ' : 'CPF',
          user.cpf || '',
          order.id,
          firstName,
          lastName,
          undefined,
          (window as any).MP_DEVICE_SESSION_ID || '',
          order.items?.map(item => ({
            id: item.productId,
            title: products?.find(p => p.id === item.productId)?.name || 'Produto',
            quantity: item.quantity,
            unit_price: item.price,
            category_id: 'others'
          })) || [],
          user.address || undefined,
          (user.phone || '').replace(/\D/g, '')
        );

        if (paymentResult?.point_of_interaction?.transaction_data) {
          const { qr_code, qr_code_base64 } = paymentResult.point_of_interaction.transaction_data;
          setPixData({
            payload: qr_code,
            qrCodeUrl: `data:image/png;base64,${qr_code_base64}`,
            createdAt: new Date().toISOString()
          });
          isPixGenerated = true;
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
        const sessionLock = sessionStorage.getItem(`sb2b_pay_lock_${order.id}`);
        if (sessionLock && Date.now() - Number(sessionLock) < 30000) { // 30s lock
          console.warn('[MP Dashboard] Session storage lock active for order', order.id);
          throw new Error("Já existe um processamento em curso para este pedido. Aguarde 30 segundos.");
        }
        sessionStorage.setItem(`sb2b_pay_lock_${order.id}`, Date.now().toString());

        // 1.1 Capture Device ID for fraud prevention
        let deviceId = '';
        try {
          console.log('[MP Dashboard] Waiting for Device ID (security fingerprint)...');
          const existingSecurityScript = document.querySelector('script[src*="security.js"]');
          if (!existingSecurityScript) {
            const script = document.createElement('script');
            script.src = `https://www.mercadopago.com/v2/security.js`;
            script.setAttribute('view', 'checkout');
            script.setAttribute('output', 'deviceId');
            document.body.appendChild(script);
          }

          const maxWait = 5000;
          const pollInterval = 200;
          let waited = 0;
          while (!deviceId && waited < maxWait) {
            deviceId = (window as any).MP_DEVICE_SESSION_ID || '';
            if (!deviceId) {
              await new Promise(resolve => setTimeout(resolve, pollInterval));
              waited += pollInterval;
            }
          }

          if (!deviceId && mp?.getDeviceFingerprint) {
            deviceId = (await mp.getDeviceFingerprint()) || '';
          }
          console.log(`[MP Dashboard] Device ID: ${deviceId ? deviceId.substring(0, 20) + '...' : 'NOT CAPTURED'}`);
        } catch (devErr) {
          console.warn('[MP Dashboard] Could not capture Device ID:', devErr);
        }


        let cardNumber = cardData.number.replace(/\s/g, '');
        // ... (rest of card numbering logic)
        if (selectedCardId !== 'new') {
          const savedCard = savedCards.find(c => c.id === selectedCardId);
          if (savedCard) {
            cardNumber = savedCard.cardNumber;
          }
        }

        // Parse expiry with better robustness
        const cleanExpiry = cardData.expiry.replace(/\D/g, '');
        let expMonth, expYear;
        if (cleanExpiry.length >= 4) {
          expMonth = cleanExpiry.substring(0, 2);
          expYear = cleanExpiry.substring(2, 4);
        } else {
          throw new Error("Validade do cartão inválida. Use MM/AA.");
        }

        // Correct year if 2 digits
        if (expYear.length === 2) expYear = `20${expYear}`;

        const tokenData = {
          cardNumber: cardNumber,
          cardholderName: cardData.name,
          cardExpirationMonth: expMonth,
          cardExpirationYear: expYear,
          securityCode: cardData.cvv,
          identification: {
            type: (user.cpf?.replace(/\D/g, '').length || 0) > 11 ? 'CNPJ' : 'CPF',
            number: user.cpf || ''
          }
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
          const nameParts = (cardData.name || 'Comprador').trim().split(' ');
          const firstName = nameParts[0];
          const lastName = nameParts.slice(1).join(' ') || 'Cliente';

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
            installments,
            (user.cpf?.replace(/\D/g, '').length || 0) > 11 ? 'CNPJ' : 'CPF',
            user.cpf || '',
            order.id,
            firstName,
            lastName,
            attemptId,
            deviceId,
            order.items.map(item => ({
              id: item.productId,
              title: products.find(p => p.id === item.productId)?.name || 'Produto',
              quantity: item.quantity,
              unit_price: item.price,
              category_id: 'others',
              description: `${item.selectedVariation || ''} ${item.selectedSize || ''}`.trim() || 'Produto'
            })),
            order.shippingAddress || undefined,
            user.phone ? user.phone.replace(/\D/g, '') : undefined
          );

          if (paymentResult.status === 'approved' || paymentResult.status === 'in_process' || paymentResult.status === 'pending') {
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

            if (paymentResult.status === 'approved') {
              setSuccessMessage("Pagamento aprovado com sucesso! Se o status não atualizar em instantes, recarregue a página.");
            } else {
              setSuccessMessage("Pagamento em processamento! Aguarde a confirmação em seus pedidos.");
            }
            setTimeout(() => setSuccessMessage(null), 5000);
            releaseLock();
          } else {
            setErrorMessage(`Pagamento recusado: ${paymentResult.status_detail || paymentResult.status}`);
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
      setErrorMessage(finalMsg || "Erro ao processar pagamento.");
      sessionStorage.removeItem(`sb2b_pay_lock_${order.id}`);
      releaseLock();
    } finally {
      // Se gerou um PIX, não fecha o seletor para que o QR apareça imediatamente
      // Usamos isPixGenerated pois pixData (estado) pode não ter atualizado ainda
      const isPixSuccess = (tempPaymentMethod === PaymentMethod.PIX && isPixGenerated) || (tempPaymentMethod === PaymentMethod.PIX && pixData);
      if (!isPixSuccess) {
        setShowPaymentSelector(null);
      }
    }
  };

  const handleSyncTracking = async (order: Order) => {
    if (!order.labelId) return;

    try {
      setIsSyncing(order.id);
      const result = await syncTrackingInfo(order.labelId, logisticsConfig.superFreteToken, logisticsConfig.isSandbox, order.createdAt);

      let newOrderStatus = order.status;

      // Verifica se o pacote foi entregue, postado ou cancelado baseado no histórico
      if (result.history && result.history.length > 0) {
        const hasDelivered = result.history.some(h => h.status.toLowerCase().includes('entregue') || h.status.toLowerCase() === 'delivered');
        const hasInTransit = result.history.some(h => h.status.toLowerCase().includes('postado') || h.status.toLowerCase().includes('trânsito') || h.status.toLowerCase() === 'posted' || h.status.toLowerCase().includes('transferência') || h.status.toLowerCase().includes('saiu para entrega'));
        const hasCanceled = result.history.some(h => h.status.toLowerCase().includes('cancelado') || h.status.toLowerCase().includes('cancelada') || h.status.toLowerCase() === 'canceled' || h.status.toLowerCase() === 'cancelled');

        if (hasCanceled && newOrderStatus !== OrderStatus.CANCELLED) {
          newOrderStatus = OrderStatus.CANCELLED;
        } else if (hasDelivered && newOrderStatus !== OrderStatus.DELIVERED && newOrderStatus !== OrderStatus.CANCELLED) {
          newOrderStatus = OrderStatus.DELIVERED;
        } else if (hasInTransit && newOrderStatus !== OrderStatus.IN_TRANSIT && newOrderStatus !== OrderStatus.DELIVERED && newOrderStatus !== OrderStatus.CANCELLED) {
          newOrderStatus = OrderStatus.IN_TRANSIT;
        }
      }

      // Também verifica o status direto do pacote
      if (result.status) {
        const rStatus = result.status.toLowerCase();
        if ((rStatus === 'canceled' || rStatus === 'cancelled' || rStatus.includes('cancelado') || rStatus.includes('cancelada')) && newOrderStatus !== OrderStatus.CANCELLED) {
          newOrderStatus = OrderStatus.CANCELLED;
        } else if ((rStatus === 'delivered' || rStatus.includes('entregue')) && newOrderStatus !== OrderStatus.DELIVERED && newOrderStatus !== OrderStatus.CANCELLED) {
          newOrderStatus = OrderStatus.DELIVERED;
        } else if ((rStatus === 'posted' || rStatus.includes('trânsito') || rStatus === 'in_transit') && newOrderStatus !== OrderStatus.IN_TRANSIT && newOrderStatus !== OrderStatus.DELIVERED && newOrderStatus !== OrderStatus.CANCELLED) {
          newOrderStatus = OrderStatus.IN_TRANSIT;
        }
      }

      const updates: Partial<Order> = {
        trackingHistory: result.history.length > 0 ? result.history : order.trackingHistory,
        trackingCode: result.tracking || order.trackingCode,
        status: newOrderStatus
      };

      onUpdateOrder(order.id, updates);
      setSuccessMessage('Informações de entrega atualizadas!');
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err: any) {
      // Erro silencioso — cliente não deve ver mensagens técnicas de rastreio
      console.error("[Tracking] Erro ao sincronizar rastreio:", err);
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
        role: 'Cliente',
        content: content,
        rating: rating,
        avatar: '',
        status: 'PENDING',
        userId: user.id,
        productId: selectedProductId
      });
      setSuccessMessage('Obrigado pelo seu depoimento! Ele será analisado pelo administrador antes de ser publicado.');
      setReviewOrder(null);
      setContent('');
      setRating(5);
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err) {
      console.error('Erro ao enviar depoimento:', err);
      setErrorMessage('Erro ao enviar depoimento.');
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

  const handleSaveProfile = async () => {
    try {
      await onUpdateProfile(user.id, editForm);
      setIsEditing(false);
      setSuccessMessage('Informações atualizadas com sucesso!');
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err) {
      setErrorMessage('Erro ao salvar informações.');
    }
  };

  const getStatusInfo = (order: Order) => {
    const { status, shippingLabelUrl, paymentStatus, createdAt } = order;

    // Profissionalismo: Forçar status de processamento por pelo menos 15 segundos para transição suave
    const secondsSinceCreation = (now - new Date(createdAt).getTime()) / 1000;
    const isUnderGracePeriod = secondsSinceCreation < 15;

    switch (status) {
      case OrderStatus.APPROVED:
        if (isUnderGracePeriod) {
          return { label: 'Pagamento em processamento', icon: <Clock className="text-orange-500" size={18} />, color: 'text-orange-600' };
        }
        return shippingLabelUrl
          ? { label: 'Preparando Envio', icon: <Package className="text-blue-500" size={18} />, color: 'text-blue-600' }
          : { label: 'Pagamento Aprovado', icon: <CheckCircle className="text-green-500" size={18} />, color: 'text-green-600' };
      case OrderStatus.PENDING:
        if (paymentStatus === 'rejected') {
          return { label: 'Pagamento Recusado', icon: <ShoppingBag className="text-red-500" size={18} />, color: 'text-red-600' };
        }
        if (paymentStatus === 'approved' || paymentStatus === 'in_process' || paymentStatus === 'processing' || paymentStatus === 'pending') {
          return { label: 'Pagamento em processamento', icon: <Clock className="text-orange-500" size={18} />, color: 'text-orange-600' };
        }
        return { label: 'Aguardando Pagamento', icon: <Clock className="text-orange-500" size={18} />, color: 'text-orange-600' };
      case OrderStatus.LABEL_GENERATED:
      case OrderStatus.PRINT_LABEL:
        return { label: 'Preparando Envio', icon: <Package className="text-blue-500" size={18} />, color: 'text-blue-600' };
      case OrderStatus.IN_TRANSIT:
        return { label: 'Postado', icon: <Truck className="text-cyan-500" size={18} />, color: 'text-cyan-600' };
      case OrderStatus.DELIVERED:
        return { label: 'Entregue', icon: <CheckCircle className="text-emerald-500" size={18} />, color: 'text-emerald-600' };
      case OrderStatus.CANCELLED:
        if (paymentStatus === 'rejected') {
          return { label: 'Pagamento Recusado', icon: <ShoppingBag className="text-red-500" size={18} />, color: 'text-red-600' };
        }
        return { label: 'Cancelado', icon: <ShoppingBag className="text-red-500" size={18} />, color: 'text-red-600' };
      default: return { label: 'Processando', icon: <Clock className="text-blue-500" size={18} />, color: 'text-blue-600' };
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-10 pb-20 animate-in fade-in duration-500">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex-1">
          <h1 className="text-4xl font-black text-slate-900 tracking-tighter italic uppercase">Meu Portal</h1>
          <p className="text-slate-500 font-medium">Acompanhe suas compras e dados de entrega.</p>
          {(successMessage || errorMessage) && (
            <div className="mt-4 max-w-md">
              {successMessage && <Alert type="success" message={successMessage} />}
              {errorMessage && <Alert type="error" message={errorMessage} />}
            </div>
          )}
        </div>
        <div className="flex bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm overflow-x-auto scrollbar-hide">
          <button onClick={() => setActiveTab('pedidos')} className={`flex items-center gap-2 px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all whitespace-nowrap ${activeTab === 'pedidos' ? 'bg-[#002b5c] text-white shadow-lg' : 'text-slate-400 hover:bg-slate-50'}`}><Package size={16} /> Meus Pedidos</button>
          <button onClick={() => setActiveTab('dados')} className={`flex items-center gap-2 px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all whitespace-nowrap ${activeTab === 'dados' ? 'bg-[#002b5c] text-white shadow-lg' : 'text-slate-400 hover:bg-slate-50'}`}><UserIcon size={16} /> Meus Dados</button>
          <button onClick={() => setActiveTab('seguranca')} className={`flex items-center gap-2 px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all whitespace-nowrap ${activeTab === 'seguranca' ? 'bg-emerald-600 text-white shadow-lg' : 'text-slate-400 hover:bg-slate-50'}`}><Shield size={16} /> Segurança</button>
          {user.role === 'MANAGER' && (
            <button onClick={() => setActiveTab('indicacoes')} className={`flex items-center gap-2 px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all whitespace-nowrap ${activeTab === 'indicacoes' ? 'bg-[#002b5c] text-white shadow-lg' : 'text-slate-400 hover:bg-slate-50'}`}><LinkIcon size={16} /> Meus Convites</button>
          )}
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
              const statusInfo = getStatusInfo(order);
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
                          <p className="text-lg font-black text-[#002b5c] tracking-tighter">
                            R$ {formatCurrency(Math.max(order.total, (order.total || 0) + Number(order.payment_data?.commissionBalanceUsed || 0)))}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                      {/* Left Side: Items and Tracking */}
                      <div className="lg:col-span-8 space-y-6">
                        {/* Compact Items List */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {order.items.map((item, idx) => {
                            const p = products.find(prod => prod.id === item.productId);
                            return (
                              <div key={idx} className="flex items-center gap-4 bg-slate-50/50 p-3 pr-4 rounded-2xl border border-slate-100/50 group/item hover:bg-white hover:shadow-sm transition-all w-full">
                                <img src={p?.images[0]} className="w-14 h-14 bg-white rounded-xl object-contain p-2 border border-slate-100 shrink-0" />
                                <div className="min-w-0 flex-1">
                                  <p className="text-[11px] font-black text-slate-800 line-clamp-2 leading-tight mb-1">{p?.name}</p>
                                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                                    {item.quantity}x {item.selectedSize || 'Standard'}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Integrated Tracking */}
                        {(order.trackingCode || order.labelId) ? (
                          <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 space-y-4">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 text-[#002b5c]">
                                <Truck size={14} />
                                <span className="text-[10px] font-black uppercase tracking-widest">Rastreamento</span>
                              </div>
                              <div className="flex items-center gap-2">
                                {logisticsConfig.isSandbox && (
                                  <span className="text-[10px] font-black uppercase tracking-widest text-amber-600 bg-amber-50 px-2 py-1 rounded-md border border-amber-200">
                                    Homologação
                                  </span>
                                )}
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

                            {/* Visual Progress Bar */}
                            <div className="relative pt-2 pb-4">
                              <div className="absolute top-[26px] left-0 w-full h-1 bg-slate-200 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-[#5c56e9] transition-all duration-1000"
                                  style={{
                                    width: order.status === OrderStatus.REFUNDED || order.status === OrderStatus.CANCELLED ? '0%' :
                                      order.status === OrderStatus.APPROVED ? '25%' :
                                        order.status === OrderStatus.LABEL_GENERATED || order.status === OrderStatus.PRINT_LABEL ? '50%' :
                                          getDisplayTrackingHistory(order).some(h => h.status.toLowerCase().includes('entregue') || h.status.toLowerCase() === 'delivered') ? '100%' : '75%'
                                  }}
                                />
                              </div>
                              <div className="relative flex justify-between">
                                {[
                                  { s: OrderStatus.APPROVED, label: 'Pago', icon: CheckCircle },
                                  { s: OrderStatus.LABEL_GENERATED, label: 'Preparado', icon: Package },
                                  { s: 'TRÂNSITO', label: 'Em Rota', icon: Truck },
                                  { s: 'ENTREGUE', label: 'Entregue', icon: ShoppingBag }
                                ].map((step, idx) => {
                                  const isCompleted =
                                    (idx === 0 && [OrderStatus.APPROVED, OrderStatus.LABEL_GENERATED, OrderStatus.PRINT_LABEL].includes(order.status)) ||
                                    (idx === 1 && [OrderStatus.LABEL_GENERATED, OrderStatus.PRINT_LABEL].includes(order.status)) ||
                                    (idx === 2 && getDisplayTrackingHistory(order).length > 0) ||
                                    (idx === 3 && getDisplayTrackingHistory(order).some(h => h.status.toLowerCase().includes('entregue') || h.status.toLowerCase() === 'delivered'));

                                  const Icon = step.icon;
                                  return (
                                    <div key={idx} className="flex flex-col items-center gap-2">
                                      <div className={`w-8 h-8 rounded-full flex items-center justify-center border-4 border-slate-50 transition-all ${isCompleted ? 'bg-[#5c56e9] text-white' : 'bg-white text-slate-300 border-slate-100'}`}>
                                        <Icon size={14} />
                                      </div>
                                      <span className={`text-[8px] font-black uppercase tracking-widest ${isCompleted ? 'text-[#002b5c]' : 'text-slate-400'}`}>
                                        {step.label}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            {order.trackingCode && (
                              <div className="flex items-center gap-2 p-3 bg-white rounded-xl border border-slate-100 shadow-sm">
                                <div className="flex-1 min-w-0">
                                  <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Código de Rastreio</p>
                                  <p className="text-xs font-mono font-bold text-[#002b5c] truncate">{order.trackingCode}</p>
                                </div>
                                <div className="flex gap-1">
                                  <button
                                    onClick={(e) => { e.stopPropagation(); handleCopyCode(order.trackingCode!, order.id); }}
                                    className="p-2 hover:bg-slate-50 rounded-lg text-slate-400 hover:text-[#5c56e9] transition-all"
                                    title="Copiar código"
                                  >
                                    {copyFeedback === order.id ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                                  </button>
                                  {getTrackingUrl(order.trackingCode, order.carrier, order.shippingServiceId) && (
                                    <a
                                      href={getTrackingUrl(order.trackingCode, order.carrier, order.shippingServiceId)!}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="p-2 hover:bg-slate-50 rounded-lg text-slate-400 hover:text-[#5c56e9] transition-all"
                                      title="Ver na transportadora"
                                    >
                                      <ExternalLink size={14} />
                                    </a>
                                  )}
                                </div>
                              </div>
                            )}

                            {getDisplayTrackingHistory(order).length > 0 ? (
                              <div className="space-y-3 pl-2">
                                {getDisplayTrackingHistory(order).map((event, idx) => {
                                  const isDelivered = event.status.toLowerCase().includes('entregue') || event.status.toLowerCase() === 'delivered';
                                  const isCancelled = event.status.toLowerCase().includes('cancelado') || event.status.toLowerCase().includes('cancelada') || event.status.toLowerCase() === 'cancelled' || event.status.toLowerCase() === 'canceled';
                                  return (
                                    <div key={idx} className="flex gap-3 relative">
                                      {(idx < getDisplayTrackingHistory(order).length - 1) && <div className="absolute left-1.5 top-4 w-px h-full bg-slate-200" />}
                                      <div className={`w-3 h-3 rounded-full mt-1 shrink-0 border-2 border-white ${idx === 0
                                          ? isDelivered
                                            ? 'bg-emerald-500 shadow-sm shadow-emerald-100'
                                            : isCancelled
                                              ? 'bg-rose-500 shadow-sm shadow-rose-100'
                                              : 'bg-indigo-500 shadow-sm shadow-indigo-100'
                                          : 'bg-slate-300'
                                        }`} />
                                      <div className="min-w-0">
                                        <p className={`text-[10px] font-bold uppercase tracking-tight leading-none mb-0.5 ${idx === 0
                                            ? isDelivered
                                              ? 'text-emerald-600'
                                              : isCancelled
                                                ? 'text-rose-600'
                                                : 'text-indigo-600'
                                            : 'text-slate-500'
                                          }`}>{event.status}</p>
                                        <div className="flex items-center gap-2">
                                          <p className="text-[9px] text-slate-400 tracking-tight">{event.description}</p>
                                          <span className="text-[8px] text-slate-300 font-mono flex-shrink-0">{event.date}</span>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="flex items-center gap-3 py-1 opacity-40">
                                <div className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Aguardando postagem</p>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="bg-slate-50/50 p-8 rounded-2xl border border-slate-100/80 border-dashed flex flex-col items-center justify-center gap-3 text-center">
                            <div className="w-10 h-10 rounded-full bg-slate-200/50 flex items-center justify-center text-slate-400">
                              <Package size={18} />
                            </div>
                            <div>
                              <p className="text-[11px] font-black uppercase tracking-widest text-slate-500 mb-1">Preparando Envio</p>
                              <p className="text-[10px] text-slate-400 max-w-[200px]">As informações de rastreio aparecerão aqui assim que o pedido for faturado e despachado.</p>
                            </div>
                          </div>
                        )}

                        {(order.invoiceUrl || order.invoiceXmlUrl || order.invoiceKey) && (
                          <div className="flex flex-wrap items-center gap-2">
                            {order.invoiceUrl && (
                              <a
                                href={order.invoiceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-emerald-600 hover:text-white transition-all shadow-sm group/nfe"
                              >
                                <Receipt size={14} className="group-hover/nfe:scale-110 transition-transform" />
                                Baixar NF-e {order.invoiceNumber ? `#${order.invoiceNumber}` : '(PDF)'}
                              </a>
                            )}
                            {order.invoiceXmlUrl && (
                              <a
                                href={order.invoiceXmlUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 text-[#002b5c] border border-slate-200 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-[#002b5c] hover:text-white transition-all"
                              >
                                XML
                              </a>
                            )}
                            {order.invoiceKey && (
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(order.invoiceKey || '');
                                  setSuccessMessage('Chave de acesso da NF-e copiada!');
                                  setTimeout(() => setSuccessMessage(null), 3000);
                                }}
                                className="flex items-center gap-1.5 px-3 py-2 bg-white text-slate-600 border border-slate-200 rounded-xl font-black text-[10px] uppercase tracking-widest hover:border-[#002b5c] hover:text-[#002b5c] transition-all"
                                title={order.invoiceKey}
                              >
                                <Copy size={12} /> Copiar Chave
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Right Side: Details and Recap */}
                      <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-50 pt-6 lg:pt-0 lg:pl-8 flex flex-col justify-between">
                        <div className="space-y-4">
                          {/* Dados de Endereço (Removido Seus Dados pois já é o perfil do cliente) */}
                          {order.shippingAddress && (
                            <div className="bg-white border border-slate-200 p-6 rounded-[2rem] shadow-sm mb-4">
                              <div className="flex items-center justify-between mb-4 pb-4 border-b border-slate-50">
                                <p className="text-[10px] font-black text-indigo-500 uppercase tracking-widest flex items-center gap-2"><MapPin size={14} /> Endereço de Entrega</p>
                              </div>
                              <div className="text-xs font-bold text-slate-600 leading-relaxed bg-slate-50 p-4 rounded-2xl border border-slate-100">
                                <p>{order.shippingAddress.street}, {order.shippingAddress.number}{order.shippingAddress.complement ? ` - ${order.shippingAddress.complement}` : ''}</p>
                                <p>{order.shippingAddress.neighborhood}</p>
                                <p>{order.shippingAddress.city} - {order.shippingAddress.state}</p>
                                <p className="text-slate-400 mt-1 font-mono tracking-wider">CEP: {order.shippingAddress.zipCode}</p>
                              </div>
                            </div>
                          )}

                          <div className="bg-slate-50/80 p-4 rounded-2xl space-y-2">
                            <div className="flex justify-between items-center">
                              <div className="space-y-1">
                                <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none">Pagamento</p>
                                <div className="text-[11px] font-bold text-[#002b5c]">
                                  {(() => {
                                    const rawMethod = String(order.paymentMethod || (order as any).payment_method || '').toUpperCase();
                                    const balanceUsed = order.payment_data?.commissionBalanceUsed;
                                    const isBalance = rawMethod === 'COMMISSION_BALANCE' || rawMethod === 'SALDO' || (balanceUsed && balanceUsed > 0 && (!order.paymentMethod || (order.paymentMethod === 'MERCADO_PAGO' && (!order.paymentId || order.total === 0))));
                                    const hasPartBalance = balanceUsed && balanceUsed > 0;

                                    let label = rawMethod === 'PIX' ? 'PIX' :
                                      rawMethod === 'CARD_PIX' ? 'Cartão + Pix' :
                                        rawMethod === 'CARD_CARD' ? '2 Cartões' :
                                          (rawMethod === 'MERCADO_PAGO' || rawMethod === 'CARD') ? 'Cartão de Crédito' :
                                            rawMethod === 'BOLETO' ? 'Boleto Bancário' :
                                              isBalance ? 'Saldo de Comissões' : order.paymentMethod || '---';

                                    if (isBalance) {
                                      return (
                                        <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg shadow-sm">
                                          <Wallet size={10} /> Saldo de Comissões
                                        </span>
                                      );
                                    }

                                    if (hasPartBalance) {
                                      return (
                                        <span className="inline-flex items-center gap-1">
                                          <span>{label}</span>
                                          <span className="px-1.5 py-0.2 text-[8px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                                            + Saldo
                                          </span>
                                        </span>
                                      );
                                    }
                                    return label;
                                  })()}
                                </div>
                              </div>
                              <div className="text-right space-y-1">
                                <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none">Frete</p>
                                <p className="text-[11px] font-bold text-[#002b5c]">R$ {formatCurrency(order.shippingCost || 0)}</p>
                              </div>
                            </div>
                            {order.payment_data?.commissionBalanceUsed && order.payment_data.commissionBalanceUsed > 0 && (
                              <div className="flex justify-between items-center text-emerald-700 font-bold bg-emerald-50/80 border border-emerald-100 px-3 py-1.5 rounded-xl">
                                <span className="text-[9px] uppercase flex items-center gap-1.5">
                                  <Wallet size={11} /> Saldo de Comissões
                                </span>
                                <span className="text-[10px] tracking-tighter">R$ {formatCurrency(order.payment_data.commissionBalanceUsed)}</span>
                              </div>
                            )}
                            {order.total > 0 && order.payment_data?.commissionBalanceUsed && order.payment_data.commissionBalanceUsed > 0 && (
                              <div className="flex justify-between items-center text-[#002b5c] font-bold bg-blue-50/80 border border-blue-100 px-3 py-1.5 rounded-xl">
                                <span className="text-[9px] uppercase flex items-center gap-1.5">
                                  <CreditCard size={11} /> Pago via {order.paymentMethod === 'PIX' ? 'PIX' : order.paymentMethod === 'CARD_PIX' ? 'Cartão + Pix' : order.paymentMethod === 'CARD_CARD' ? '2 Cartões' : 'Cartão'}
                                </span>
                                <span className="text-[10px] tracking-tighter">R$ {formatCurrency(order.total)}</span>
                              </div>
                            )}
                            {Array.isArray(order.payment_data?.splitPayments) && order.payment_data.splitPayments.length > 0 && (
                              <div className="space-y-1.5 pt-1">
                                {order.payment_data.splitPayments.map((sp: any, idx: number) => {
                                  const st = String(sp.status || 'pending').toLowerCase();
                                  const stLabel = st === 'approved' ? 'Aprovado' : st === 'refunded' ? 'Estornado' : (st === 'rejected' || st === 'cancelled') ? 'Cancelado' : 'Pendente';
                                  return (
                                    <div key={idx} className="flex justify-between items-center text-[#002b5c] font-bold bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-[9px]">
                                      <span className="uppercase">
                                        Parte {sp.index || idx + 1}: {sp.method === 'PIX' ? 'PIX' : `Cartão${sp.installments > 1 ? ` (${sp.installments}x)` : ''}`} • {stLabel}
                                      </span>
                                      <span className="font-black">R$ {formatCurrency(Number(sp.amount || 0))}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {order.status === OrderStatus.PENDING && (
                            <div className="space-y-3 mt-4">
                              {/* Pix QR Code Display (Persisted or Session) */}
                              {((pixData && showPaymentSelector === order.id && tempPaymentMethod === PaymentMethod.PIX) ||
                                (order.paymentMethod === PaymentMethod.PIX && order.payment_data?.qr_code)) && (
                                  <div className="bg-slate-50 border border-slate-200 p-6 rounded-2xl flex flex-col items-center gap-4 animate-in zoom-in-95">
                                    <img
                                      src={(showPaymentSelector === order.id && pixData?.qrCodeUrl) || `data:image/png;base64,${order.payment_data?.qr_code_base64}`}
                                      alt="QR Pix"
                                      className="w-40 h-40 rounded-xl shadow-sm border border-slate-200 p-2 bg-white"
                                    />
                                    <PixTimer createdAt={(showPaymentSelector === order.id && pixData?.createdAt) || order.createdAt} />
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const payload = (showPaymentSelector === order.id && pixData?.payload) || order.payment_data?.qr_code;
                                        if (payload) {
                                          navigator.clipboard.writeText(payload);
                                          setSuccessMessage("Código copiado!");
                                          setTimeout(() => setSuccessMessage(null), 3000);
                                        }
                                      }}
                                      className="flex items-center gap-2 text-[10px] font-black text-[#002b5c] uppercase tracking-widest hover:brightness-125 transition-all"
                                    >
                                      <Copy size={14} /> Copiar Código Pix
                                    </button>
                                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest text-center mt-2">Pague via PIX para aprovação imediata</p>
                                  </div>
                                )}


                              {!showPaymentSelector || showPaymentSelector !== order.id ? (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setShowPaymentSelector(order.id);
                                    setTempPaymentMethod(order.paymentMethod);
                                    setPixData(null); // Limpar dados de Pix anteriores ao abrir seletor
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

                                  {/* Card Selection UI */}
                                  {tempPaymentMethod === PaymentMethod.MERCADO_PAGO && (
                                    <div className="bg-slate-50 border border-slate-200 p-6 rounded-2xl space-y-4 animate-in slide-in-from-top-2 mt-2">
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

                                        {selectedCardId === 'new' && (
                                          <input
                                            placeholder="Nome no Cartão"
                                            value={cardData.name}
                                            onChange={e => setCardData({ ...cardData, name: e.target.value.toUpperCase() })}
                                            className="w-full bg-white border border-slate-200 px-3 py-2 rounded-lg font-bold text-[11px] outline-none h-9"
                                          />
                                        )}

                                        <div className="grid grid-cols-2 gap-2">
                                          {selectedCardId === 'new' && (
                                            <input
                                              placeholder="MM/AA"
                                              value={cardData.expiry}
                                              maxLength={5}
                                              onChange={e => {
                                                let val = e.target.value.replace(/\D/g, '');
                                                if (val.length > 2) val = val.substring(0, 2) + '/' + val.substring(2, 4);
                                                setCardData({ ...cardData, expiry: val });
                                              }}
                                              className="w-full bg-white border border-slate-200 px-3 py-2 rounded-lg font-bold text-[11px] outline-none h-9"
                                            />
                                          )}
                                          <input
                                            placeholder="CVV"
                                            value={cardData.cvv}
                                            maxLength={4}
                                            onChange={e => setCardData({ ...cardData, cvv: e.target.value.replace(/\D/g, '') })}
                                            className="w-full bg-white border border-slate-200 px-3 py-2 rounded-lg font-bold text-[11px] outline-none h-9"
                                          />
                                        </div>

                                        {selectedCardId === 'new' && (
                                          <div className="flex items-center gap-2">
                                            <input type="checkbox" id={`saveCardDash-${order.id}`} checked={shouldSaveCard} onChange={e => setShouldSaveCard(e.target.checked)} />
                                            <label htmlFor={`saveCardDash-${order.id}`} className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Salvar cartão</label>
                                          </div>
                                        )}

                                        {installmentOptions.length > 0 && (
                                          <div className="space-y-1">
                                            <label className="text-[8px] font-black uppercase text-slate-400 ml-1">Parcelas</label>
                                            <select
                                              value={installments}
                                              onChange={(e) => setInstallments(Number(e.target.value))}
                                              className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-lg font-bold text-xs"
                                            >
                                              {installmentOptions.map((opt) => (
                                                <option key={opt.installments} value={opt.installments}>
                                                  {opt.recommended_message}
                                                </option>
                                              ))}
                                            </select>
                                          </div>
                                        )}

                                        {isFetchingInstallments && (
                                          <div className="flex items-center gap-2 py-2">
                                            <div className="w-3 h-3 border-2 border-[#002b5c] border-t-transparent rounded-full animate-spin"></div>
                                            <span className="text-[8px] font-black uppercase text-slate-400">Buscando parcelas...</span>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  )}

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
      ) : activeTab === 'seguranca' ? (
        <div className="animate-in slide-in-from-bottom-4 duration-500 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-6">
              <div className="w-16 h-16 bg-blue-50 text-[#002b5c] rounded-2xl flex items-center justify-center shadow-inner mb-4">
                <FileText size={32} />
              </div>
              <h3 className="text-xl font-black text-slate-900 uppercase italic tracking-tight">Privacidade e Dados</h3>
              <p className="text-sm text-slate-500 font-medium leading-relaxed">
                Em conformidade com a LGPD, você tem o direito de acessar e exportar todos os seus dados armazenados em nossa plataforma a qualquer momento.
              </p>
              <button
                onClick={() => {
                  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify({ user, orders: orders.filter(o => o.customerId === user.id) }, null, 2));
                  const downloadAnchorNode = document.createElement('a');
                  downloadAnchorNode.setAttribute("href", dataStr);
                  downloadAnchorNode.setAttribute("download", `meus_dados_${user.name.replace(/\s+/g, '_').toLowerCase()}.json`);
                  document.body.appendChild(downloadAnchorNode);
                  downloadAnchorNode.click();
                  downloadAnchorNode.remove();
                }}
                className="flex items-center gap-3 px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-black uppercase text-[10px] tracking-widest text-slate-600 hover:bg-[#002b5c] hover:text-white hover:border-[#002b5c] transition-all group"
              >
                <ChevronRight size={16} className="group-hover:translate-x-1 transition-transform" /> Exportar Meus Dados (JSON)
              </button>
            </div>

            <div className="bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-6">
              <div className="w-16 h-16 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center shadow-inner mb-4">
                <ShieldAlert size={32} />
              </div>
              <h3 className="text-xl font-black text-slate-900 uppercase italic tracking-tight">Direito ao Esquecimento</h3>
              <p className="text-sm text-slate-500 font-medium leading-relaxed">
                Deseja excluir permanentemente sua conta e todos os seus dados? Esta ação é irreversível e removerá seu acesso ao portal.
              </p>
              <button
                onClick={() => {
                  if (confirm("TEM CERTEZA QUE DESEJA SOLICITAR A EXCLUSÃO PERMANENTE?\n\nEsta ação enviará uma requisição formal para nossos administradores processarem a deleção de sua conta em conformidade com a LGPD.")) {
                    onUpdateProfile(user.id, { deletedAt: new Date().toISOString() });
                    setSuccessMessage("Requisição de exclusão recebida. Sua conta será processada conforme os prazos legais.");
                    setTimeout(() => window.location.reload(), 3000);
                  }
                }}
                className="flex items-center gap-3 px-6 py-4 bg-red-50 border border-red-100 rounded-2xl font-black uppercase text-[10px] tracking-widest text-red-600 hover:bg-red-600 hover:text-white transition-all group"
              >
                <Trash2 size={16} /> Solicitar Exclusão de Conta
              </button>
            </div>
          </div>

          <div className="bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center gap-3 border-b border-slate-50 pb-6 mb-4 text-[#002b5c]">
              <Mail size={22} />
              <h4 className="text-sm font-black uppercase tracking-widest">Preferências de Comunicação</h4>
            </div>
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
              <ConsentCheckbox
                id="dashboard-marketing"
                checked={marketingAccepted}
                onChange={(checked) => {
                  setMarketingAccepted(checked);
                  onUpdateProfile(user.id, { marketing_opt_in: checked });
                }}
                label={
                  <span className="text-slate-600">
                    Desejo receber novidades, ofertas e promoções exclusivas via e-mail.
                  </span>
                }
              />
            </div>
            <p className="text-[10px] text-slate-400 font-medium italic">
              Você pode alterar sua preferência a qualquer momento. Suas informações nunca serão compartilhadas com terceiros.
            </p>
          </div>

          <div className="bg-[#050b1d] p-10 rounded-[2.5rem] text-white space-y-4">
            <h4 className="text-sm font-black uppercase tracking-widest text-blue-400">Política de Privacidade</h4>
            <p className="text-xs text-slate-400 leading-relaxed font-medium">
              Sua segurança é nossa prioridade. Para entender melhor como protegemos seu CPF, endereço e transações financeiras, acesse nossa política completa.
            </p>
            <button className="text-[10px] font-black uppercase tracking-widest bg-white/10 hover:bg-white/20 px-6 py-3 rounded-xl transition-all flex items-center gap-2">
              <Globe size={14} /> Ler Documentação Completa
            </button>
          </div>
        </div>
      ) : activeTab === 'indicacoes' ? (
        <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-500">
          <div className="bg-white p-8 md:p-10 rounded-[2.5rem] border border-slate-200 shadow-sm">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-10">
              <div>
                <h3 className="text-2xl font-black text-slate-900 tracking-tight uppercase italic flex items-center gap-3">
                  <LinkIcon className="text-[#002b5c]" size={28} /> Links de Convite
                </h3>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-2">
                  Gerencie o acesso à sua rede de parceiros
                </p>
              </div>
              <button
                onClick={handleGenerateLink}
                disabled={isGeneratingLink}
                className="bg-[#002b5c] text-white px-8 py-4 rounded-2xl font-black uppercase text-xs tracking-widest flex items-center justify-center gap-3 shadow-xl shadow-blue-900/10 hover:brightness-110 transition-all disabled:opacity-50 whitespace-nowrap w-full md:w-auto"
              >
                {isGeneratingLink ? <Clock className="animate-spin" size={18} /> : <Plus size={18} />}
                Gerar Novo Link Único
              </button>
            </div>

            <div className="space-y-4">
              {invitationLinks.length === 0 ? (
                <div className="py-16 text-center border-2 border-dashed border-slate-100 rounded-[2rem]">
                  <LinkIcon size={40} className="mx-auto text-slate-200 mb-4" />
                  <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">Nenhum convite gerado</p>
                  <p className="text-[10px] text-slate-400 mt-2">Clique no botão acima para criar o seu primeiro link de convite.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 text-[10px] font-black uppercase tracking-widest text-slate-400">
                        <th className="pb-4 pl-4">Status</th>
                        <th className="pb-4">Link Exclusivo</th>
                        <th className="pb-4">Data de Criação</th>
                        <th className="pb-4 pr-4">Utilizado por</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {invitationLinks.map((link) => {
                        const url = `${window.location.origin}?token=${link.code}`;
                        return (
                          <tr key={link.id} className={`hover:bg-slate-50/50 transition-colors ${link.used ? 'opacity-70' : ''}`}>
                            <td className="py-4 pl-4">
                              <div className={`inline-flex px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest items-center gap-1.5 ${link.used ? 'bg-slate-200 text-slate-500' : 'bg-emerald-100 text-emerald-700'}`}>
                                {link.used ? <CheckCircle size={12} /> : <Zap size={12} />}
                                {link.used ? 'Utilizado' : 'Disponível'}
                              </div>
                            </td>
                            <td className="py-4">
                              <div className="flex items-center gap-2 max-w-md bg-slate-50 p-2 pr-3 rounded-xl border border-slate-100/80">
                                <code className="text-xs font-mono font-bold text-[#002b5c] truncate flex-1 pl-2">{url}</code>
                                {!link.used && (
                                  <button
                                    onClick={() => {
                                      navigator.clipboard.writeText(url);
                                      setCopyFeedback(link.id);
                                      setTimeout(() => setCopyFeedback(null), 2000);
                                    }}
                                    className="p-1.5 bg-white rounded-lg border border-slate-200 text-slate-400 hover:text-[#5c56e9] transition-colors"
                                    title="Copiar Link"
                                  >
                                    {copyFeedback === link.id ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="py-4">
                              <span className="text-xs font-bold text-slate-500">
                                {new Date(link.created_at).toLocaleDateString('pt-BR')}
                              </span>
                            </td>
                            <td className="py-4 pr-4">
                              {link.used && link.used_by_email ? (
                                <div className="flex items-center gap-1.5">
                                  <Users size={12} className="text-slate-400" />
                                  <span className="text-xs font-bold text-slate-600">{link.used_by_email}</span>
                                </div>
                              ) : (
                                <span className="text-xs font-medium text-slate-300">-</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white p-8 md:p-12 animate-in slide-in-from-bottom-4 duration-500 max-w-4xl mx-auto rounded-[2.5rem] shadow-xl shadow-slate-100">
          <div className="flex flex-col">

            {/* Top Section: Profile */}
            <div className="flex flex-col items-start text-left mb-12">
              <div className="w-20 h-20 bg-gradient-to-tr from-blue-50 to-indigo-100 text-[#002b5c] rounded-[1.5rem] flex items-center justify-center mb-6 shadow-sm border border-white">
                <UserIcon size={32} strokeWidth={1.5} />
              </div>

              {isEditing ? (
                <div className="space-y-4 mb-6 w-full max-w-md">
                  <input value={editForm.name} onChange={e => setEditForm({ ...editForm, name: formatPersonName(e.target.value) })} onBlur={e => setEditForm({ ...editForm, name: formatPersonName(e.target.value, true) })} placeholder="Seu Nome" className="w-full bg-slate-50/50 focus:bg-white border border-slate-200 focus:border-[#002b5c] focus:ring-4 focus:ring-blue-900/5 transition-all p-3.5 rounded-xl font-bold outline-none text-sm" />
                  <input value={editForm.cpf || ''} onChange={e => setEditForm({ ...editForm, cpf: maskCPF(e.target.value) })} placeholder="CPF ou CNPJ" className="w-full bg-slate-50/50 focus:bg-white border border-slate-200 focus:border-[#002b5c] focus:ring-4 focus:ring-blue-900/5 transition-all p-3.5 rounded-xl font-bold outline-none text-sm" />
                </div>
              ) : (
                <div className="w-full mb-6">
                  <h3 className="text-2xl font-black text-slate-900 leading-tight uppercase italic tracking-tight">{user.name}</h3>
                  <div className="inline-flex items-center gap-2 mt-2 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-100">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">Doc: {user.cpf || 'Não informado'}</p>
                  </div>
                </div>
              )}

              <div className="w-full max-w-md space-y-3 font-bold text-slate-500 text-sm">
                <div className="flex items-center gap-3 bg-slate-50/50 p-3.5 rounded-xl"><Mail size={16} className="text-[#002b5c]" /><span className="truncate text-xs">{user.email}</span></div>
                <div className="flex items-center gap-3 bg-slate-50/50 p-3.5 rounded-xl"><Calendar size={16} className="text-[#002b5c]" /><span className="text-xs">Membro desde 2024</span></div>
              </div>
            </div>

            {/* Middle Section: Address */}
            <div className="flex flex-col justify-center mb-12">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-5 mb-8">
                <div className="w-12 h-12 bg-[#002b5c] text-white rounded-xl flex items-center justify-center shadow-md shadow-blue-900/20">
                  <MapPin size={20} />
                </div>
                <h4 className="text-sm font-black uppercase tracking-widest text-[#002b5c]">Endereço de Entrega Principal</h4>
              </div>

              {isEditing ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
                  <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">Rua / Av</label><input value={editForm.address?.street || ''} onChange={e => setEditForm({ ...editForm, address: { ...editForm.address!, street: e.target.value } })} className="w-full bg-slate-50/50 focus:bg-white border border-slate-200 focus:border-[#002b5c] focus:ring-4 focus:ring-blue-900/5 transition-all p-3.5 rounded-xl font-bold outline-none text-sm" /></div>
                  <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">Nº</label><input value={editForm.address?.number || ''} onChange={e => setEditForm({ ...editForm, address: { ...editForm.address!, number: e.target.value } })} className="w-full bg-slate-50/50 focus:bg-white border border-slate-200 focus:border-[#002b5c] focus:ring-4 focus:ring-blue-900/5 transition-all p-3.5 rounded-xl font-bold outline-none text-sm" /></div>
                  <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">Bairro</label><input value={editForm.address?.neighborhood || ''} onChange={e => setEditForm({ ...editForm, address: { ...editForm.address!, neighborhood: e.target.value } })} className="w-full bg-slate-50/50 focus:bg-white border border-slate-200 focus:border-[#002b5c] focus:ring-4 focus:ring-blue-900/5 transition-all p-3.5 rounded-xl font-bold outline-none text-sm" /></div>
                  <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">CEP</label><input value={editForm.address?.zipCode || ''} onChange={e => setEditForm({ ...editForm, address: { ...editForm.address!, zipCode: e.target.value } })} className="w-full bg-slate-50/50 focus:bg-white border border-slate-200 focus:border-[#002b5c] focus:ring-4 focus:ring-blue-900/5 transition-all p-3.5 rounded-xl font-bold outline-none text-sm" /></div>
                  <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">Cidade</label><input value={editForm.address?.city || ''} onChange={e => setEditForm({ ...editForm, address: { ...editForm.address!, city: e.target.value } })} className="w-full bg-slate-50/50 focus:bg-white border border-slate-200 focus:border-[#002b5c] focus:ring-4 focus:ring-blue-900/5 transition-all p-3.5 rounded-xl font-bold outline-none text-sm" /></div>
                  <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">UF</label><input value={editForm.address?.state || ''} onChange={e => setEditForm({ ...editForm, address: { ...editForm.address!, state: e.target.value.toUpperCase() } })} maxLength={2} className="w-full bg-slate-50/50 focus:bg-white border border-slate-200 focus:border-[#002b5c] focus:ring-4 focus:ring-blue-900/5 transition-all p-3.5 rounded-xl font-bold uppercase outline-none text-sm" /></div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-7">
                  <div className="group">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">Logradouro / Nº</label>
                    <p className="text-xl font-black text-slate-900 tracking-tight italic">{user.address?.street || '---'}, {user.address?.number || '---'}</p>
                  </div>
                  <div className="group">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">Bairro</label>
                    <p className="text-xl font-black text-slate-900 tracking-tight italic">{user.address?.neighborhood || '---'}</p>
                  </div>
                  <div className="group">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">CEP</label>
                    <p className="text-xl font-black text-slate-900 tracking-tight italic">{user.address?.zipCode || '---'}</p>
                  </div>
                  <div className="group">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">Cidade / UF</label>
                    <p className="text-xl font-black text-slate-900 tracking-tight italic">{user.address?.city || '---'} {user.address?.state ? `- ${user.address.state}` : ''}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Dados Bancários / PIX (apenas para perfis não-cliente) */}
            {user.role !== UserRole.CUSTOMER && (
            <div className="flex flex-col justify-center mb-12">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-5 mb-8">
                <div className="w-12 h-12 bg-emerald-600 text-white rounded-xl flex items-center justify-center shadow-md shadow-emerald-900/20">
                  <CreditCard size={20} />
                </div>
                <div>
                  <h4 className="text-sm font-black uppercase tracking-widest text-[#002b5c]">Dados Bancários ou PIX</h4>
                  <p className="text-[11px] font-medium text-slate-400">Para recebimento de comissões</p>
                </div>
              </div>

              {isEditing ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
                  <div className="sm:col-span-2"><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">Chave PIX</label><input placeholder="CPF, E-mail, Celular ou Chave Aleatória" value={editForm.bankAccount?.pixKey || ''} onChange={e => setEditForm({ ...editForm, bankAccount: { bankName: editForm.bankAccount?.bankName || '', agency: editForm.bankAccount?.agency || '', account: editForm.bankAccount?.account || '', pixKey: e.target.value } })} className="w-full bg-slate-50/50 focus:bg-white border border-slate-200 focus:border-[#002b5c] focus:ring-4 focus:ring-blue-900/5 transition-all p-3.5 rounded-xl font-bold outline-none text-sm" /></div>
                  <div className="sm:col-span-2">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">Banco</label>
                    <BankSelect
                      value={editForm.bankAccount?.bankName || ''}
                      onChange={bankName => setEditForm({ ...editForm, bankAccount: { bankName, agency: editForm.bankAccount?.agency || '', account: editForm.bankAccount?.account || '', pixKey: editForm.bankAccount?.pixKey || '' } })}
                      selectClassName="w-full bg-slate-50/50 focus:bg-white border border-slate-200 focus:border-[#002b5c] focus:ring-4 focus:ring-blue-900/5 transition-all p-3.5 rounded-xl font-bold outline-none text-sm"
                    />
                  </div>
                  <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">Agência</label><input placeholder="0001" value={editForm.bankAccount?.agency || ''} onChange={e => setEditForm({ ...editForm, bankAccount: { bankName: editForm.bankAccount?.bankName || '', agency: e.target.value, account: editForm.bankAccount?.account || '', pixKey: editForm.bankAccount?.pixKey || '' } })} className="w-full bg-slate-50/50 focus:bg-white border border-slate-200 focus:border-[#002b5c] focus:ring-4 focus:ring-blue-900/5 transition-all p-3.5 rounded-xl font-bold outline-none text-sm" /></div>
                  <div><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">Conta</label><input placeholder="12345-6" value={editForm.bankAccount?.account || ''} onChange={e => setEditForm({ ...editForm, bankAccount: { bankName: editForm.bankAccount?.bankName || '', agency: editForm.bankAccount?.agency || '', account: e.target.value, pixKey: editForm.bankAccount?.pixKey || '' } })} className="w-full bg-slate-50/50 focus:bg-white border border-slate-200 focus:border-[#002b5c] focus:ring-4 focus:ring-blue-900/5 transition-all p-3.5 rounded-xl font-bold outline-none text-sm" /></div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-7">
                  <div className="sm:col-span-2 group">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">Chave PIX</label>
                    <p className="text-xl font-black text-slate-900 tracking-tight italic">{user.bankAccount?.pixKey || '---'}</p>
                  </div>
                  <div className="group">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">Banco</label>
                    <p className="text-xl font-black text-slate-900 tracking-tight italic">{user.bankAccount?.bankName || '---'}</p>
                  </div>
                  <div className="group">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1.5">Agência / Conta</label>
                    <p className="text-xl font-black text-slate-900 tracking-tight italic">
                      {user.bankAccount?.agency || '---'} / {user.bankAccount?.account || '---'}
                    </p>
                  </div>
                </div>
              )}
            </div>
            )}

            {/* Bottom Section: Button */}
            <div className="w-full sm:w-64">
              {isEditing ? (
                <div className="flex flex-col gap-2">
                  <button onClick={handleSaveProfile} className="bg-emerald-600 text-white w-full py-4 rounded-xl font-black uppercase text-xs tracking-widest flex items-center justify-center gap-2 shadow-xl shadow-emerald-100 hover:brightness-110 transition-all"><Save size={16} /> Salvar</button>
                  <button onClick={() => { setIsEditing(false); setEditForm(user); }} className="text-slate-400 font-black uppercase text-[10px] tracking-widest mt-1 hover:text-slate-600 transition-colors">Cancelar</button>
                </div>
              ) : (
                <button onClick={() => setIsEditing(true)} className="bg-[#002b5c] text-white w-full py-4 rounded-xl font-black uppercase text-xs tracking-widest flex items-center justify-center gap-2 shadow-xl shadow-blue-900/20 hover:brightness-110 hover:-translate-y-0.5 transition-all"><Edit size={16} /> Editar Perfil</button>
              )}
            </div>

          </div>
        </div>
      )}

      {/* Modal de Avaliação */}
      {
        reviewOrder && (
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
        )
      }
    </div >
  );
};

export default CustomerDashboardView;
