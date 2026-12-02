import React, { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '../src/lib/supabase';
import { BankSelect } from '../components/BankSelect';
import { formatPersonName } from '../src/utils/formatName';
import { calculateFreight, ShippingQuoteResponse } from '../src/services/superfrete';
import {
  User as UserIcon, MapPin, CreditCard, Landmark, Check, AlertCircle, Copy,
  ChevronRight, ArrowLeft, Loader2, Sparkles, Building2, Truck, HelpCircle,
  Mail, Calendar, Phone, Heart, ShieldAlert
} from 'lucide-react';

interface PreCadastroViewProps {
  referredManager: any;
  isValidLink: boolean | null;
  isLoadingValidation: boolean;
  onBack: () => void;
  logisticsConfig: {
    superFreteToken: string;
    originZipCode: string;
    enabled: boolean;
    isSandbox: boolean;
  };
  paymentConfig: {
    mercadopagoAccessToken: string;
    mercadopagoPublicKey: string;
    mercadopagoWebhookSecret: string;
    mercadopagoEnabled: boolean;
    directPixKey: string;
  };
  inviteToken?: string | null;
  inviteTokenError?: 'USED' | 'INVALID' | null;
  usedByEmail?: string | null;
  additionalShippingDays?: number;
}

type Step = 'ident' | 'address' | 'bank' | 'payment';

export default function PreCadastroView({
  referredManager,
  isValidLink,
  isLoadingValidation,
  inviteToken,
  inviteTokenError,
  usedByEmail,
  onBack,
  logisticsConfig,
  paymentConfig,
  additionalShippingDays = 2
}: PreCadastroViewProps) {
  const [currentStep, setCurrentStep] = useState<Step>('ident');
  const [isLoading, setIsLoading] = useState(false);
  const [isCalculatingFreight, setIsCalculatingFreight] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [showRecoveryModal, setShowRecoveryModal] = useState(false);
  const [kitProducts, setKitProducts] = useState<any[]>([]);
  const [selectedKitId, setSelectedKitId] = useState<string | null>(null);
  const kitProduct = useMemo(() => kitProducts.find(k => k.id === selectedKitId) || kitProducts[0] || null, [kitProducts, selectedKitId]);
  const [isRecovered, setIsRecovered] = useState(false);

  // Form Fields
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    cpf: '',
    rg: '',
    gender: 'M',
    birthDate: '',
    phone: '',
    address: {
      street: '',
      number: '',
      complement: '',
      neighborhood: '',
      city: '',
      state: '',
      zipCode: ''
    },
    bankAccount: {
      bankName: '',
      agency: '',
      account: '',
      pixKey: ''
    }
  });

  // Shipping & Checkout
  const [shippingOptions, setShippingOptions] = useState<ShippingQuoteResponse[]>([]);
  const [selectedShipping, setSelectedShipping] = useState<ShippingQuoteResponse | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'card'>('pix');
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const processingRef = useRef(false);

  // PIX State
  const [pixData, setPixData] = useState<{ payload: string; qrCodeUrl: string; orderId: string } | null>(null);

  // Card Form State
  const [cardData, setCardData] = useState({
    number: '',
    name: '',
    expiry: '',
    cvv: '',
    installments: 1
  });
  const [installmentOptions, setInstallmentOptions] = useState<any[]>([]);
  const [isFetchingInstallments, setIsFetchingInstallments] = useState(false);
  const [mercadoPago, setMercadoPago] = useState<any>(null);

  // IDs
  const [requestId, setRequestId] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);

  // CPF and other masks
  const maskCPF = (v: string) => {
    v = v.replace(/\D/g, "");
    if (v.length <= 11) {
      v = v.replace(/(\d{3})(\d)/, "$1.$2");
      v = v.replace(/(\d{3})(\d)/, "$1.$2");
      v = v.replace(/(\d{3})(\d{1,2})$/, "$1-$2");
    }
    return v;
  };

  const maskCEP = (v: string) => {
    v = v.replace(/\D/g, "");
    return v.replace(/(\d{5})(\d{3})/, "$1-$2");
  };

  const maskPhone = (v: string) => {
    v = v.replace(/\D/g, "");
    if (v.length <= 10) {
      return v.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3");
    }
    return v.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
  };

  // Helper validation
  const isValidCPF = (cpf: string) => {
    const clean = cpf.replace(/\D/g, '');
    if (clean.length !== 11) return false;
    if (/^(\d)\1+$/.test(clean)) return false;
    let sum = 0;
    for (let i = 0; i < 9; i++) sum += parseInt(clean.charAt(i)) * (10 - i);
    let rev = 11 - (sum % 11);
    if (rev === 10 || rev === 11) rev = 0;
    if (rev !== parseInt(clean.charAt(9))) return false;
    sum = 0;
    for (let i = 0; i < 10; i++) sum += parseInt(clean.charAt(i)) * (11 - i);
    rev = 11 - (sum % 11);
    if (rev === 10 || rev === 11) rev = 0;
    if (rev !== parseInt(clean.charAt(10))) return false;
    return true;
  };

  // Get dynamic Kit details from DB
  useEffect(() => {
    const fetchKit = async () => {
      try {
        const { data, error } = await supabase
          .from('products')
          .select('*')
          .or('id.eq.p_kit_adesao,is_adhesion_kit.eq.true')
          .order('price', { ascending: true });
        if (error) throw error;
        if (data && data.length > 0) {
          setKitProducts(data);
          setSelectedKitId(prev => prev ?? data[0].id);
        }
      } catch (err) {
        console.error('[PreCadastro] Error fetching kit product:', err);
      }
    };
    fetchKit();
  }, []);

  // Auto-recovery if the email is passed and link is validated (token used but has PENDING_PAYMENT)
  useEffect(() => {
    const autoRecover = async () => {
      if (isValidLink && usedByEmail) {
        console.log('[PreCadastro Auto-Recovery] Iniciando recuperação automática para:', usedByEmail);
        setIsLoading(true);
        setErrorMessage(null);
        try {
          const { data: request, error } = await supabase
            .from('affiliate_requests')
            .select('*')
            .eq('status', 'PENDING_PAYMENT')
            .ilike('data->>email', usedByEmail.trim())
            .maybeSingle();

          if (error) throw error;

          if (request) {
            // Restaura dados do pré-cadastro
            const savedData = request.data as typeof formData;
            setFormData(savedData);
            setRequestId(request.id);
            setOrderId(`ord_kit_${request.id}`);

            // Forçar recalcular frete se houver CEP
            if (savedData.address?.zipCode) {
              const clean = savedData.address.zipCode.replace(/\D/g, '');
              if (clean.length === 8) {
                setIsCalculatingFreight(true);
                try {
                  const originZip = logisticsConfig.originZipCode || '07033191';
                  const superFreteToken = logisticsConfig.superFreteToken || '';

                  let varDim: any = null;
                  const kitProd = kitProduct;

                  if (kitProd?.variation_dimensions && typeof kitProd.variation_dimensions === 'object') {
                    const keys = Object.keys(kitProd.variation_dimensions);
                    if (keys.length > 0) {
                      varDim = kitProd.variation_dimensions[keys[0]];
                    }
                  }

                  const shippingItem = {
                    weight: varDim?.weight !== undefined ? Number(varDim.weight) : (kitProd?.weight ? Number(kitProd.weight) : 0.5),
                    height: varDim?.height !== undefined ? Number(varDim.height) : (kitProd?.height ? Number(kitProd.height) : 10),
                    width: varDim?.width !== undefined ? Number(varDim.width) : (kitProd?.width ? Number(kitProd.width) : 20),
                    length: varDim?.length !== undefined ? Number(varDim.length) : (kitProd?.length ? Number(kitProd.length) : 20),
                    quantity: 1
                  };

                  const kitPrice = kitProd?.price !== undefined ? Number(kitProd.price) : 80;

                  const quotes = await calculateFreight(
                    [shippingItem],
                    originZip,
                    clean,
                    superFreteToken,
                    logisticsConfig.isSandbox,
                    kitPrice,
                    additionalShippingDays
                  );

                  if (quotes && quotes.length > 0) {
                    const validQuotes = quotes.filter(q => !q.error && !q.has_error);
                    setShippingOptions(validQuotes);
                    setSelectedShipping(validQuotes[0] || null);
                  }
                } catch (err) {
                  console.error('[PreCadastro Auto-Recovery Freight] Error:', err);
                } finally {
                  setIsCalculatingFreight(false);
                }
              }
            }

            setIsRecovered(true);
            setCurrentStep('payment');
            setSuccessMessage('Pré-cadastro recuperado automaticamente! Prossiga com o pagamento.');
          }
        } catch (err: any) {
          console.error('[PreCadastro Auto-Recovery] Error:', err);
        } finally {
          setIsLoading(false);
        }
      }
    };
    autoRecover();
  }, [isValidLink, usedByEmail, logisticsConfig, kitProduct]);


  // Setup Mercado Pago SDK
  useEffect(() => {
    if (paymentConfig.mercadopagoPublicKey && typeof window !== 'undefined' && (window as any).MercadoPago) {
      try {
        const mp = new (window as any).MercadoPago(paymentConfig.mercadopagoPublicKey, {
          locale: 'pt-BR'
        });
        setMercadoPago(mp);
        console.log('[PreCadastro MP] SDK Inicializado');

        if (!document.getElementById('mp-security-script')) {
          const script = document.createElement('script');
          script.id = 'mp-security-script';
          script.src = `https://www.mercadopago.com/v2/security.js?public_key=${paymentConfig.mercadopagoPublicKey}`;
          script.setAttribute('view', 'checkout');
          document.head.appendChild(script);
        }
      } catch (error) {
        console.error('[PreCadastro MP] Falha ao inicializar SDK:', error);
      }
    }
  }, [paymentConfig.mercadopagoPublicKey]);

  // Installments fetch
  useEffect(() => {
    if (!mercadoPago || cardData.number.replace(/\s/g, '').length < 6 || !selectedShipping) return;

    const fetchInstallments = async () => {
      const bin = cardData.number.replace(/\s/g, '').substring(0, 6);
      setIsFetchingInstallments(true);
      try {
        const kitPrice = kitProduct?.price !== undefined ? Number(kitProduct.price) : 80;
        const totalAmount = kitPrice + Number(selectedShipping.custom_price || selectedShipping.price);
        const results = await mercadoPago.getInstallments({
          amount: totalAmount.toString(),
          bin: bin,
          paymentTypeId: 'credit_card'
        });

        if (results && results.length > 0 && results[0].payer_costs) {
          setInstallmentOptions(results[0].payer_costs);
        } else {
          setInstallmentOptions([]);
        }
      } catch (err) {
        console.error('[PreCadastro MP] Error fetching installments:', err);
        setInstallmentOptions([]);
      } finally {
        setIsFetchingInstallments(false);
      }
    };

    fetchInstallments();
  }, [mercadoPago, cardData.number, selectedShipping, kitProduct]);

  // Cep autofill and Freight Calculation Trigger
  const handleCEPChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const masked = maskCEP(raw);
    setFormData(prev => ({
      ...prev,
      address: { ...prev.address, zipCode: masked }
    }));

    const clean = raw.replace(/\D/g, '');
    if (clean.length === 8) {
      setIsCalculatingFreight(true);
      setErrorMessage(null);
      try {
        // Autofill address via ViaCEP
        const viaCepRes = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
        const viaCepData = await viaCepRes.json();

        if (viaCepData.erro) {
          throw new Error('CEP não encontrado');
        }

        const addressUpdates = {
          street: viaCepData.logradouro || '',
          neighborhood: viaCepData.bairro || '',
          city: viaCepData.localidade || '',
          state: viaCepData.uf || '',
          zipCode: masked
        };

        setFormData(prev => ({
          ...prev,
          address: { ...prev.address, ...addressUpdates }
        }));

        // Freight Calculation calling SuperFrete
        const originZip = logisticsConfig.originZipCode || '07033191';
        const superFreteToken = logisticsConfig.superFreteToken || '';

        if (!logisticsConfig.enabled || !superFreteToken) {
          console.warn('[PreCadastro Freight] SuperFrete inativo ou token ausente. Usando cotações fallback.');
          setShippingOptions([
            {
              id: 1,
              name: 'PAC Correios (Fixo)',
              price: '18.50',
              custom_price: '18.50',
              discount: '0.00',
              currency: 'BRL',
              delivery_time: 7,
              delivery_range: { min: 5, max: 8 },
              custom_delivery_time: 7,
              custom_delivery_range: { min: 5, max: 8 },
              packages: [],
              additional_services: { receipt: false, own_hand: false, collect: false },
              company: { id: 1, name: 'Correios', picture: '/assets/correios.png' }
            },
            {
              id: 2,
              name: 'SEDEX Correios (Fixo)',
              price: '28.90',
              custom_price: '28.90',
              discount: '0.00',
              currency: 'BRL',
              delivery_time: 3,
              delivery_range: { min: 2, max: 4 },
              custom_delivery_time: 3,
              custom_delivery_range: { min: 2, max: 4 },
              packages: [],
              additional_services: { receipt: false, own_hand: false, collect: false },
              company: { id: 1, name: 'Correios', picture: '/assets/correios.png' }
            }
          ]);
          return;
        }

        // Tenta obter as dimensões da primeira variação se existir em variation_dimensions
        let varDim: any = null;
        if (kitProduct?.variation_dimensions && typeof kitProduct.variation_dimensions === 'object') {
          const keys = Object.keys(kitProduct.variation_dimensions);
          if (keys.length > 0) {
            varDim = kitProduct.variation_dimensions[keys[0]];
            console.log('[PreCadastro Freight] Usando dimensões da variação do Kit:', keys[0], varDim);
          }
        }

        const shippingItem = {
          weight: varDim?.weight !== undefined ? Number(varDim.weight) : (kitProduct?.weight ? Number(kitProduct.weight) : 0.5),
          height: varDim?.height !== undefined ? Number(varDim.height) : (kitProduct?.height ? Number(kitProduct.height) : 10),
          width: varDim?.width !== undefined ? Number(varDim.width) : (kitProduct?.width ? Number(kitProduct.width) : 20),
          length: varDim?.length !== undefined ? Number(varDim.length) : (kitProduct?.length ? Number(kitProduct.length) : 20),
          quantity: 1
        };

        const kitPrice = kitProduct?.price !== undefined ? Number(kitProduct.price) : 80;

        console.log('[PreCadastro Freight] Enviando requisição SuperFrete:', shippingItem, 'dest:', clean);
        const quotes = await calculateFreight(
          [shippingItem],
          originZip,
          clean,
          superFreteToken,
          logisticsConfig.isSandbox,
          kitPrice,
          additionalShippingDays
        );

        if (quotes && quotes.length > 0) {
          const validQuotes = quotes.filter(q => !q.error && !q.has_error);
          setShippingOptions(validQuotes);
          setSelectedShipping(validQuotes[0] || null);
        } else {
          throw new Error('Nenhuma opção de frete disponível para esta região');
        }

      } catch (err: any) {
        console.error('[PreCadastro Freight] Erro:', err);
        setErrorMessage(err.message || 'Erro ao carregar endereço e frete. Verifique o CEP.');
      } finally {
        setIsCalculatingFreight(false);
      }
    }
  };

  // Realtime update listener on approval/payment completion
  useEffect(() => {
    if (!orderId) return;

    const channel = supabase
      .channel(`precadastro-order-${orderId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'orders',
          filter: `id=eq.${orderId}`
        },
        (payload) => {
          console.log('[PreCadastro Realtime] Order Update:', payload.new);
          if (payload.new.payment_status === 'approved' || payload.new.status === 'APPROVED') {
            setPixData(null);
            setPaymentSuccess(true);
            setSuccessMessage('🎉 Pagamento confirmado com sucesso!');
          }
        }
      )
      .subscribe();

    // Polling fallback
    const interval = setInterval(async () => {
      try {
        const { data } = await supabase
          .from('orders')
          .select('payment_status, status')
          .eq('id', orderId)
          .single();
        if (data && (data.payment_status === 'approved' || data.status === 'APPROVED')) {
          setPixData(null);
          setPaymentSuccess(true);
          setSuccessMessage('🎉 Pagamento confirmado com sucesso!');
          clearInterval(interval);
        }
      } catch (err) {
        console.warn('[PreCadastro Poll] Fallback error:', err);
      }
    }, 5000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [orderId]);

  // Opção A: Recuperar Cadastro
  const handleRecoverRegistration = async () => {
    if (!recoveryEmail.trim() || !recoveryEmail.includes('@')) {
      alert('Por favor, insira um e-mail válido.');
      return;
    }
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const { data: request, error } = await supabase
        .from('affiliate_requests')
        .select('*')
        .eq('status', 'PENDING_PAYMENT')
        .ilike('data->>email', recoveryEmail.trim())
        .maybeSingle();

      if (error) throw error;

      if (!request) {
        throw new Error('Nenhum pré-cadastro com pagamento pendente foi encontrado para este e-mail.');
      }

      // Restaura dados do pré-cadastro
      const savedData = request.data as typeof formData;
      setFormData(savedData);
      setRequestId(request.id);
      setOrderId(`ord_kit_${request.id}`);

      // Forçar recalcular frete se houver CEP
      if (savedData.address?.zipCode) {
        await handleCEPChange({ target: { value: savedData.address.zipCode } } as any);
      }

      setIsRecovered(true);
      setShowRecoveryModal(false);
      setCurrentStep('payment');
      setSuccessMessage('Pré-cadastro recuperado com sucesso! Prossiga com o pagamento.');
    } catch (err: any) {
      console.error('[PreCadastro Recovery] Error:', err);
      setErrorMessage(err.message || 'Erro ao buscar cadastro.');
    } finally {
      setIsLoading(false);
    }
  };

  // Submit / Next Step handler
  const handleNextStep = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);

    if (currentStep === 'ident') {
      if (!formData.name.trim()) return setErrorMessage('O nome é obrigatório.');
      if (!formData.email.trim() || !formData.email.includes('@')) return setErrorMessage('Insira um e-mail válido.');
      if (!isValidCPF(formData.cpf)) return setErrorMessage('CPF inválido.');
      if (!formData.phone.trim()) return setErrorMessage('Celular é obrigatório.');

      // Duplicacy checks
      setIsLoading(true);
      try {
        const cleanEmail = formData.email.trim().toLowerCase();
        const { data: existingUser } = await supabase
          .from('users')
          .select('id')
          .ilike('email', cleanEmail)
          .maybeSingle();
        if (existingUser) throw new Error('Este e-mail já está cadastrado no sistema.');

        const { data: existingCPF } = await supabase
          .from('users')
          .select('id')
          .eq('cpf', formData.cpf.replace(/\D/g, ''))
          .maybeSingle();
        if (existingCPF) throw new Error('Este CPF já está cadastrado no sistema.');

        // If no errors, advance
        setCurrentStep('address');
      } catch (err: any) {
        return setErrorMessage(err.message);
      } finally {
        setIsLoading(false);
      }
    }

    else if (currentStep === 'address') {
      const addr = formData.address;
      if (!addr.zipCode) return setErrorMessage('CEP é obrigatório.');
      if (!addr.street.trim()) return setErrorMessage('Logradouro é obrigatório.');
      if (!addr.number.trim()) return setErrorMessage('Número do endereço é obrigatório.');
      if (!addr.complement.trim()) return setErrorMessage('Complemento de endereço é obrigatório.');
      if (!addr.neighborhood.trim()) return setErrorMessage('Bairro é obrigatório.');
      if (!addr.city.trim()) return setErrorMessage('Cidade é obrigatória.');
      if (!addr.state.trim()) return setErrorMessage('UF é obrigatória.');
      if (!selectedShipping) return setErrorMessage('Selecione uma opção de entrega para o Kit.');

      setCurrentStep('bank');
    }

    else if (currentStep === 'bank') {
      const bank = formData.bankAccount;
      const hasPix = bank.pixKey.trim().length > 0;
      const hasBankDetails = bank.bankName.trim().length > 0 && bank.agency.trim().length > 0 && bank.account.trim().length > 0;
      if (!hasPix && !hasBankDetails) {
        return setErrorMessage('Informe sua Chave PIX ou os Dados Bancários completos (Banco, Agência e Conta).');
      }

      // Save Request in DB and jump to payment screen!
      setIsLoading(true);
      try {
        const generatedReqId = requestId || `req_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const generatedOrdId = orderId || `ord_kit_${generatedReqId}`;

        // Upsert affiliate request
        const requestPayload = {
          id: generatedReqId,
          manager_id: referredManager?.id || null,
          status: 'PENDING_PAYMENT',
          data: {
            ...formData,
            email: formData.email.trim().toLowerCase(),
            cpf: formData.cpf.replace(/\D/g, ''),
            phone: formData.phone.replace(/\D/g, '')
          }
        };

        const { error: reqError } = await supabase
          .from('affiliate_requests')
          .upsert(requestPayload);

        if (reqError) throw reqError;

        if (inviteToken) {
          console.log('[PreCadastro] Queimando token de convite via RPC:', inviteToken);
          const { data: wasBurned, error: tokenError } = await supabase
            .rpc('burn_invitation_token', {
              token_code: inviteToken,
              email: formData.email.trim().toLowerCase()
            });

          if (tokenError || !wasBurned) {
            console.error('[PreCadastro] Erro ao queimar token:', tokenError || 'Token já utilizado ou inválido.');
          }
        }

        setRequestId(generatedReqId);
        setOrderId(generatedOrdId);
        setCurrentStep('payment');
      } catch (err: any) {
        console.error('[PreCadastro Save] Error:', err);
        setErrorMessage(err.message || 'Erro ao salvar pré-cadastro.');
      } finally {
        setIsLoading(false);
      }
    }
  };

  // Mercado Pago Payment Processing Flow
  const handleProcessPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isProcessingPayment || processingRef.current) return;

    setErrorMessage(null);
    setSuccessMessage(null);

    if (!orderId || !requestId || !selectedShipping) return;

    processingRef.current = true;
    setIsProcessingPayment(true);
    try {
      const kitPrice = kitProduct?.price !== undefined ? Number(kitProduct.price) : 80;
      const shippingCost = Number(selectedShipping.custom_price || selectedShipping.price);
      const totalAmount = kitPrice + shippingCost;

      const cleanEmail = formData.email.trim().toLowerCase();
      const cleanCPF = formData.cpf.replace(/\D/g, '');
      const cleanPhone = formData.phone.replace(/\D/g, '');

      // Step 1: Insert skeleton order in database to support MPC triggers
      const orderPayload = {
        id: orderId,
        customer_id: null,
        customer_name: formData.name,
        customer_email: cleanEmail,
        total: totalAmount,
        shipping_cost: shippingCost,
        status: 'PENDING',
        payment_method: paymentMethod === 'pix' ? 'PIX' : 'CARD',
        shipping_address: formData.address,
        payment_status: 'pending',
        manager_id: referredManager?.id || null,
        affiliate_id: null,
        estimated_delivery: `${selectedShipping.custom_delivery_time || selectedShipping.delivery_time} dias úteis`,
        shipping_service_id: selectedShipping.id,
        payment_data: { affiliate_request_id: requestId }
      };

      // Add order items details: 'p_kit_adesao'
      const orderItemPayload = {
        order_id: orderId,
        product_id: kitProduct?.id || 'p_kit_adesao',
        quantity: 1,
        price: kitPrice,
        selected_variation: 'Kit Adesão ',
        selected_size: 'Kit Adesão '
      };

      const { error: ordError } = await supabase.from('orders').insert(orderPayload);
      // Em caso de retentativa de pagamento no Pré-Cadastro, o pedido já existe (23505) ou o upsert anônimo sofre RLS (42501).
      // A Edge Function process-payment (com SERVICE_ROLE_KEY) reabre e atualiza o pedido com segurança.
      if (ordError && ordError.code !== '23505' && ordError.code !== '42501') {
        throw ordError;
      }

      // Use upsert to handle retries without duplicate items or RLS delete failures
      const { error: itemError } = await supabase
        .from('order_items')
        .upsert(orderItemPayload, { onConflict: 'order_id,product_id,selected_variation,selected_size' });
      if (itemError && itemError.code !== '23505' && itemError.code !== '42501') {
        throw itemError;
      }

      // Step 2: Trigger Mercado Pago
      const { processDirectPayment } = await import('../src/services/mercadopago');

      if (paymentMethod === 'pix') {
        const paymentResult = await processDirectPayment(
          null,
          'pix',
          cleanEmail,
          totalAmount,
          'Kit de Adesão Parceiro de Rede',
          1,
          'CPF',
          cleanCPF,
          orderId,
          formData.name.split(' ')[0],
          formData.name.split(' ').slice(1).join(' ') || 'Silva',
          `att_precad_${Date.now()}`,
          (window as any).MP_DEVICE_SESSION_ID || '',
          [{ id: kitProduct?.id || 'p_kit_adesao', title: kitProduct?.name || 'Kit de Adesão', quantity: 1, unit_price: kitPrice }],
          formData.address,
          cleanPhone
        );

        if (paymentResult?.qrCode || paymentResult?.point_of_interaction?.transaction_data?.qr_code) {
          const qrCode = paymentResult.qrCode || paymentResult.point_of_interaction?.transaction_data?.qr_code;
          const qrCodeUrl = paymentResult.qrCodeUrl || paymentResult.point_of_interaction?.transaction_data?.qr_code_base64;

          setPixData({
            payload: qrCode,
            qrCodeUrl: qrCodeUrl.startsWith('data:') ? qrCodeUrl : `data:image/png;base64,${qrCodeUrl}`,
            orderId: orderId
          });
          setSuccessMessage('PIX Gerado! Escaneie o QR Code abaixo ou copie a chave para pagar.');
        } else {
          throw new Error('Não foi possível gerar a transação PIX. Tente novamente.');
        }
      }

      else if (paymentMethod === 'card') {
        // Validate credit card inputs
        if (!cardData.number || !cardData.name || !cardData.expiry || !cardData.cvv) {
          throw new Error('Preencha todos os dados do cartão de crédito.');
        }

        if (!mercadoPago) {
          throw new Error('SDK de pagamento não carregado. Recarregue a página.');
        }

        const expiryParts = cardData.expiry.split('/');
        const expirationMonth = expiryParts[0]?.padStart(2, '0') || '';
        const expirationYear = expiryParts[1] ? `20${expiryParts[1]}` : '';

        // Tokenize Card
        let cardTokenResponse;
        try {
          cardTokenResponse = await mercadoPago.createCardToken({
            cardNumber: cardData.number.replace(/\s/g, ''),
            cardholderName: cardData.name,
            cardExpirationMonth: expirationMonth,
            cardExpirationYear: expirationYear,
            securityCode: cardData.cvv,
            identificationType: 'CPF',
            identificationNumber: cleanCPF
          });
        } catch (mpErr: any) {
          const firstError = Array.isArray(mpErr) ? mpErr[0] : mpErr;
          throw new Error(`Validação do Cartão: ${firstError.message || 'Dados incorretos'}`);
        }

        if (!cardTokenResponse?.id) {
          throw new Error('Não foi possível gerar a autorização do cartão. Revise os dados.');
        }

        // Get card brand (MP SDK v2 returns { results: [{ id }] })
        const bin = cardData.number.replace(/\s/g, '').substring(0, 6);
        let paymentMethodId = '';
        try {
          const methodResult = await mercadoPago.getPaymentMethods({ bin });
          if (methodResult?.results?.length > 0) {
            paymentMethodId = methodResult.results[0].id;
          } else if (Array.isArray(methodResult) && methodResult.length > 0) {
            paymentMethodId = methodResult[0].id;
          }
        } catch (err) {
          console.warn('[PreCadastro MP] Card Brand Detection failed, using BIN fallback', err);
        }
        if (!paymentMethodId) {
          if (bin.startsWith('4')) paymentMethodId = 'visa';
          else if (bin.startsWith('5') || bin.startsWith('2')) paymentMethodId = 'master';
          else if (bin.startsWith('37') || bin.startsWith('34')) paymentMethodId = 'amex';
          else if (bin.startsWith('606282') || bin.startsWith('3841')) paymentMethodId = 'hipercard';
          else if (bin.startsWith('6') || bin.startsWith('50')) paymentMethodId = 'elo';
          else if (bin.startsWith('38') || bin.startsWith('36')) paymentMethodId = 'diners';
          else paymentMethodId = 'visa';
        }

        // Process Card Direct Payment
        const paymentResult = await processDirectPayment(
          cardTokenResponse.id,
          paymentMethodId,
          cleanEmail,
          totalAmount,
          'Kit de Adesão Parceiro de Rede',
          Number(cardData.installments),
          'CPF',
          cleanCPF,
          orderId,
          formData.name.split(' ')[0],
          formData.name.split(' ').slice(1).join(' ') || 'Silva',
          `att_precad_${Date.now()}`,
          (window as any).MP_DEVICE_SESSION_ID || '',
          [{ id: kitProduct?.id || 'p_kit_adesao', title: kitProduct?.name || 'Kit de Adesão', quantity: 1, unit_price: kitPrice }],
          formData.address,
          cleanPhone
        );

        if (paymentResult?.status === 'approved' || paymentResult?.status === 'authorized') {
          // Success!
          setPaymentSuccess(true);
          setSuccessMessage('🎉 Pagamento Aprovado! Seu cadastro foi recebido.');
        } else {
          const detail = paymentResult?.status_detail || 'Pagamento recusado pela operadora do cartão.';
          throw new Error(`Transação Não Aprovada: ${detail}`);
        }
      }

    } catch (err: any) {
      console.error('[PreCadastro Payment] Error:', err);
      setErrorMessage(err.message || 'Erro ao processar pagamento. Tente novamente.');
    } finally {
      processingRef.current = false;
      setIsProcessingPayment(false);
    }
  };

  const currentTotal = useMemo(() => {
    const shipping = selectedShipping ? Number(selectedShipping.custom_price || selectedShipping.price) : 0;
    const kitPrice = kitProduct?.price !== undefined ? Number(kitProduct.price) : 80;
    return kitPrice + shipping;
  }, [selectedShipping, kitProduct]);

  // Premium Referral validation rendering
  if (isLoadingValidation) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-[2.5rem] p-10 md:p-14 text-center max-w-md w-full shadow-2xl border border-slate-100 space-y-6">
          <Loader2 className="w-12 h-12 text-[#002b5c] animate-spin mx-auto" />
          <h3 className="text-lg font-black text-[#002b5c] tracking-tight uppercase">Validando convite de indicação...</h3>
          <p className="text-slate-400 text-xs font-semibold">Estamos autenticando a credencial do Gestor de Rede que o convidou. Aguarde um instante.</p>
        </div>
      </div>
    );
  }

  if (isValidLink === false && !isRecovered) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-[2.5rem] p-10 md:p-14 text-center max-w-md w-full shadow-2xl border border-slate-100 space-y-6">
          <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-2xl flex items-center justify-center mx-auto shadow-inner animate-bounce">
            <ShieldAlert className="w-8 h-8" />
          </div>

          {inviteTokenError === 'USED' ? (
            <>
              <h3 className="text-lg font-black text-[#002b5c] tracking-tight uppercase">CONVITE JÁ UTILIZADO</h3>
              <p className="text-slate-500 text-xs font-medium leading-relaxed">
                Este link de convite é de <strong>uso único</strong> e já foi utilizado por outra pessoa.
              </p>
              {usedByEmail && (
                <div className="bg-rose-50 border border-rose-100 p-4.5 rounded-2xl text-left">
                  <p className="text-rose-900 text-[10px] font-black uppercase tracking-widest leading-none mb-1">Registrado com o e-mail:</p>
                  <p className="text-xs font-bold text-rose-900 truncate">
                    {usedByEmail.replace(/(.{2})(.*)(@.*)/, '$1***$3')}
                  </p>
                </div>
              )}
            </>
          ) : inviteTokenError === 'INVALID' ? (
            <>
              <h3 className="text-lg font-black text-[#002b5c] tracking-tight uppercase">CONVITE INVÁLIDO</h3>
              <p className="text-slate-500 text-xs font-medium leading-relaxed">
                O token de convite fornecido é **inválido**, inexistente ou expirou.
              </p>
            </>
          ) : (
            <>
              <h3 className="text-lg font-black text-[#002b5c] tracking-tight uppercase">ACESSO EXCLUSIVO</h3>
              <p className="text-slate-500 text-xs font-medium leading-relaxed">
                Esta página de pré-cadastro é de <strong>acesso restrito</strong> para novos Parceiros de Rede convidados por Gestores autorizados.
              </p>
            </>
          )}

          {/* Seção de Recuperação de Cadastro */}
          <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100 text-left space-y-3">
            <p className="text-slate-700 text-[11px] font-black uppercase tracking-wider">
              🚀 JÁ PREENCHEU O CADASTRO ANTES?
            </p>
            <p className="text-slate-500 text-[10px] leading-relaxed">
              Se você já enviou os seus dados e só precisa efetuar o pagamento do Kit, digite seu e-mail cadastrado abaixo para continuar de onde parou:
            </p>
            <div className="space-y-2">
              <input
                type="email"
                placeholder="Seu e-mail cadastrado"
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl font-bold text-xs text-slate-800 outline-none focus:border-[#002b5c]/20 transition-all"
              />
              <button
                type="button"
                onClick={handleRecoverRegistration}
                disabled={isLoading}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" /> Buscando cadastro...
                  </>
                ) : (
                  "Recuperar e Pagar Kit"
                )}
              </button>
            </div>
            {errorMessage && (
              <p className="text-rose-600 text-[10px] font-bold text-center mt-1">
                ⚠️ {errorMessage}
              </p>
            )}
          </div>

          <button
            onClick={onBack}
            className="w-full bg-[#002b5c] text-white py-4 rounded-xl font-black text-xs uppercase tracking-widest hover:brightness-110 active:scale-95 transition-all shadow-lg shadow-[#002b5c]/25"
          >
            VOLTAR PARA A LOJA
          </button>
        </div>
      </div>
    );
  }

  // Success Screen Component
  if (paymentSuccess) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 relative overflow-hidden">
        {/* Decorative particles */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-10 left-10 w-72 h-72 bg-[#002b5c]/5 rounded-full filter blur-3xl animate-pulse" />
          <div className="absolute bottom-10 right-10 w-96 h-96 bg-emerald-500/5 rounded-full filter blur-3xl animate-pulse delay-700" />
        </div>

        <div className="bg-white rounded-[2.5rem] shadow-2xl border border-slate-100 max-w-xl w-full p-10 md:p-14 text-center z-10 animate-in zoom-in-95 duration-500">
          <div className="w-24 h-24 bg-emerald-50 rounded-full flex items-center justify-center mx-auto mb-8 shadow-inner shadow-emerald-100">
            <Sparkles className="text-emerald-500 w-12 h-12" />
          </div>

          <h2 className="text-3xl font-black text-[#002b5c] tracking-tight mb-4">
            PRÉ-CADASTRO RECEBIDO!
          </h2>

          <div className="bg-emerald-50/50 rounded-3xl p-6 border border-emerald-100 text-left mb-8">
            <p className="text-emerald-800 text-sm font-bold leading-relaxed mb-3">
              Olá, {formData.name.split(' ')[0]}! Seu pagamento do Kit de Adesão foi confirmado!
            </p>
            <p className="text-slate-600 text-xs leading-relaxed">
              O seu pré-cadastro foi enviado com sucesso para o **Painel do Administrador** com o status **Aguardando Aprovação**. Assim que o administrador validar o seu perfil, você receberá um e-mail com suas credenciais oficiais de acesso à Oficina Virtual!
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex items-center gap-4 bg-slate-50 border border-slate-100 p-4 rounded-2xl">
              <Mail className="text-[#002b5c]/60 w-5 h-5 flex-shrink-0" />
              <div className="text-left">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">E-mail Cadastrado</p>
                <p className="text-xs font-bold text-[#002b5c] truncate">{formData.email}</p>
              </div>
            </div>

            <div className="flex items-center gap-4 bg-slate-50 border border-slate-100 p-4 rounded-2xl">
              <MapPin className="text-[#002b5c]/60 w-5 h-5 flex-shrink-0" />
              <div className="text-left">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">Endereço de Entrega do Kit</p>
                <p className="text-xs font-bold text-[#002b5c] truncate">
                  {formData.address.street}, {formData.address.number} - {formData.address.city}/{formData.address.state}
                </p>
              </div>
            </div>
          </div>

          <hr className="my-8 border-slate-100" />

          <button
            onClick={onBack}
            className="w-full bg-[#002b5c] text-white py-5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-[#002b5c]/25 hover:brightness-110 active:scale-95 transition-all"
          >
            VOLTAR PARA A LOJA
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-12 px-6 md:px-12 relative overflow-hidden flex flex-col justify-between">
      {/* Background decoration */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#002b5c]/5 rounded-full filter blur-3xl animate-pulse" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-emerald-500/5 rounded-full filter blur-3xl animate-pulse delay-700" />
      </div>

      {/* Main card */}
      <div className="max-w-4xl w-full mx-auto bg-white rounded-[2.5rem] shadow-2xl border border-slate-100 overflow-hidden flex flex-col md:flex-row z-10 animate-in fade-in-50 duration-300">

        {/* Left Side: Brand presentation */}
        <div className="w-full md:w-2/5 bg-[#002b5c] p-10 md:p-12 text-white flex flex-col justify-between relative overflow-hidden">
          {/* Subtle nature SVG pattern */}
          <div className="absolute inset-0 opacity-10 pointer-events-none">
            <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none">
              <path d="M0,50 Q25,20 50,50 T100,50 L100,100 L0,100 Z" fill="rgba(16, 185, 129, 0.5)"></path>
            </svg>
          </div>

          <div className="z-10">
            <h1 className="text-3xl font-black tracking-tighter italic leading-none mb-6">
              SB2B<span className="text-emerald-400">.</span>
            </h1>

            {referredManager && (
              <div className="bg-white/10 backdrop-blur-md border border-white/15 p-5 rounded-2xl mb-8 flex items-center gap-4">
                <div className="w-10 h-10 bg-emerald-500 rounded-full flex items-center justify-center text-xs font-black">
                  {referredManager.name?.charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="text-[9px] font-black uppercase text-emerald-400 tracking-widest leading-none mb-1">Convidado por</p>
                  <p className="text-xs font-bold truncate max-w-[150px]">{referredManager.name}</p>
                </div>
              </div>
            )}

            <div className="space-y-6">
              <h2 className="text-xl font-bold tracking-tight leading-snug">
                Sua jornada de parceria começa aqui.
              </h2>
              <p className="text-xs text-white/70 leading-relaxed">
                Preencha seus dados para solicitar sua afiliação e receba o exclusivo **Kit de Adesão** para iniciar suas vendas.
              </p>
            </div>
          </div>
        </div>

        {/* Right Side: Multi-step Form */}
        <div className="w-full md:w-3/5 p-10 md:p-12 flex flex-col justify-between">

          {/* Header & Steps Indicator */}
          <div>
            <div className="flex justify-between items-center mb-8">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-ping" />
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Pré-Cadastro Parceiro</span>
              </div>
              <button
                onClick={() => setShowRecoveryModal(true)}
                className="text-[10px] font-black text-[#002b5c] uppercase tracking-widest hover:underline flex items-center gap-1.5"
              >
                <HelpCircle className="w-3.5 h-3.5" /> Recuperar Cadastro
              </button>
            </div>

            {/* Step badges */}
            <div className="grid grid-cols-4 gap-2 mb-10">
              {(['ident', 'address', 'bank', 'payment'] as Step[]).map((s, idx) => {
                const stepNames = { ident: 'Dados', address: 'Entrega', bank: 'Banco', payment: 'Pago' };
                const isCompleted = ['ident', 'address', 'bank', 'payment'].indexOf(currentStep) > idx;
                const isActive = currentStep === s;

                return (
                  <div key={s} className="space-y-1.5">
                    <div className={`h-1.5 rounded-full transition-all duration-300 ${isCompleted ? 'bg-emerald-500' : isActive ? 'bg-[#002b5c]' : 'bg-slate-100'
                      }`} />
                    <span className={`text-[9px] font-black uppercase tracking-wider block text-center ${isActive ? 'text-[#002b5c]' : 'text-slate-400'
                      }`}>{stepNames[s]}</span>
                  </div>
                );
              })}
            </div>

            {/* Error alerts */}
            {errorMessage && (
              <div className="bg-rose-50 border border-rose-100 rounded-2xl p-4 flex gap-3 text-rose-800 text-xs font-bold items-center mb-8 animate-in slide-in-from-top-2 duration-300">
                <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-500" />
                <p>{errorMessage}</p>
              </div>
            )}

            {/* Form steps */}
            <div className="space-y-6">
              {currentStep === 'ident' && (
                <div className="space-y-5 animate-in fade-in-50 duration-300">
                  {kitProducts.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-sm font-black text-[#002b5c] uppercase tracking-wider">Escolha seu Kit de Adesão</h3>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {kitProducts.map(kit => {
                          const active = kitProduct?.id === kit.id;
                          const img = kit.image || kit.image_url || (Array.isArray(kit.images) ? kit.images[0] : null);
                          return (
                            <button
                              key={kit.id}
                              id={`kit-option-${kit.id}`}
                              type="button"
                              onClick={() => { setSelectedKitId(kit.id); setSelectedShipping(null); setShippingOptions([]); }}
                              className={`flex items-center gap-3 p-3 rounded-2xl border-2 text-left transition-all ${active ? 'border-emerald-500 bg-emerald-50 shadow-md' : 'border-slate-100 bg-slate-50 hover:border-slate-300'}`}
                            >
                              {img && <img src={img} alt={kit.name} className="w-12 h-12 rounded-xl object-cover" />}
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-black text-[#002b5c] truncate">{kit.name}</p>
                                <p className="text-sm font-black text-emerald-600">R$ {Number(kit.price || 0).toFixed(2).replace('.', ',')}</p>
                              </div>
                              <span className={`w-4 h-4 rounded-full border-2 ${active ? 'border-emerald-500 bg-emerald-500' : 'border-slate-300'}`} />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <h3 className="text-sm font-black text-[#002b5c] uppercase tracking-wider mb-2">1. Dados de Identificação</h3>

                  <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Nome Completo *</label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={e => setFormData({ ...formData, name: formatPersonName(e.target.value) })}
                      onBlur={e => setFormData({ ...formData, name: formatPersonName(e.target.value, true) })}
                      placeholder="Ex: João da Silva"
                      className="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">E-mail *</label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={e => setFormData({ ...formData, email: e.target.value })}
                      placeholder="Ex: joao@email.com"
                      className="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">CPF *</label>
                    <input
                      type="text"
                      value={formData.cpf}
                      onChange={e => setFormData({ ...formData, cpf: maskCPF(e.target.value) })}
                      placeholder="000.000.000-00"
                      maxLength={14}
                      className="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Celular *</label>
                      <input
                        type="text"
                        value={formData.phone}
                        onChange={e => setFormData({ ...formData, phone: maskPhone(e.target.value) })}
                        placeholder="(00) 00000-0000"
                        maxLength={15}
                        className="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Data Nascimento *</label>
                      <input
                        type="date"
                        value={formData.birthDate}
                        onChange={e => setFormData({ ...formData, birthDate: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                      />
                    </div>
                  </div>
                </div>
              )}

              {currentStep === 'address' && (
                <div className="space-y-5 animate-in fade-in-50 duration-300">
                  <h3 className="text-sm font-black text-[#002b5c] uppercase tracking-wider mb-2">{'3. Endereço e Cálculo do Frete'}</h3>

                  <div className="grid grid-cols-3 gap-4">
                    <div className="col-span-1 space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">CEP *</label>
                      <input
                        type="text"
                        value={formData.address.zipCode}
                        onChange={handleCEPChange}
                        maxLength={9}
                        placeholder="00000-000"
                        className="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                      />
                    </div>
                    <div className="col-span-2 space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Rua/Logradouro *</label>
                      <input
                        type="text"
                        value={formData.address.street}
                        onChange={e => setFormData({ ...formData, address: { ...formData.address, street: e.target.value } })}
                        placeholder="Logradouro"
                        className="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-1 col-span-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Número *</label>
                      <input
                        type="text"
                        value={formData.address.number}
                        onChange={e => setFormData({ ...formData, address: { ...formData.address, number: e.target.value } })}
                        placeholder="Nº"
                        className="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                      />
                    </div>
                    <div className="space-y-1 col-span-2">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Bairro *</label>
                      <input
                        type="text"
                        value={formData.address.neighborhood}
                        onChange={e => setFormData({ ...formData, address: { ...formData.address, neighborhood: e.target.value } })}
                        placeholder="Bairro"
                        className="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Complemento *</label>
                    <input
                      type="text"
                      required
                      value={formData.address.complement}
                      onChange={e => setFormData({ ...formData, address: { ...formData.address, complement: e.target.value } })}
                      placeholder="Ex: Apto 101, Bloco B, Casa"
                      className="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-1 col-span-2">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Cidade *</label>
                      <input
                        type="text"
                        value={formData.address.city}
                        onChange={e => setFormData({ ...formData, address: { ...formData.address, city: e.target.value } })}
                        placeholder="Cidade"
                        className="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                      />
                    </div>
                    <div className="space-y-1 col-span-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Estado (UF) *</label>
                      <input
                        type="text"
                        value={formData.address.state}
                        onChange={e => setFormData({ ...formData, address: { ...formData.address, state: e.target.value.toUpperCase() } })}
                        placeholder="UF"
                        maxLength={2}
                        className="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all text-center"
                      />
                    </div>
                  </div>

                  {/* Shipping Options list */}
                  {isCalculatingFreight ? (
                    <div className="p-8 border border-dashed border-slate-200 rounded-3xl text-center space-y-2">
                      <Loader2 className="w-6 h-6 animate-spin text-[#002b5c] mx-auto" />
                      <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Calculando frete com SuperFrete...</p>
                    </div>
                  ) : shippingOptions.length > 0 ? (
                    <div className="space-y-3">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1 flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5" /> Escolha o Frete para Envio do Kit
                      </label>
                      <div className="grid grid-cols-2 gap-4">
                        {shippingOptions.map(option => {
                          const isSelected = selectedShipping?.id === option.id;
                          return (
                            <button
                              type="button"
                              key={option.id}
                              onClick={() => setSelectedShipping(option)}
                              className={`p-5 rounded-3xl border-2 text-left transition-all ${isSelected
                                  ? 'border-[#002b5c] bg-[#002b5c]/5'
                                  : 'border-slate-100 hover:border-slate-200 bg-white'
                                }`}
                            >
                              <div className="flex justify-between items-start mb-2">
                                <span className="text-xs font-bold text-[#002b5c]">{option.name}</span>
                                <span className="text-sm font-black text-[#002b5c]">R$ {Number(option.custom_price || option.price).toFixed(2).replace('.', ',')}</span>
                              </div>
                              <p className="text-[10px] text-slate-400 font-bold leading-none">
                                Entrega estimada: {option.custom_delivery_time || option.delivery_time} dias úteis
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              )}

              {currentStep === 'bank' && (
                <div className="space-y-5 animate-in fade-in-50 duration-300">
                  <div className="bg-emerald-50/50 border border-emerald-100 p-5 rounded-3xl flex items-center gap-4 mb-2">
                    <Landmark className="text-emerald-600 w-6 h-6 flex-shrink-0" />
                    <div>
                      <h4 className="text-xs font-black text-emerald-800 uppercase tracking-wider mb-0.5">Dados Bancários ou PIX</h4>
                      <p className="text-[10px] text-emerald-700 font-medium">Cadastre sua chave PIX ou dados bancários para receber as comissões da plataforma.</p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Chave PIX (E-mail, Celular, CPF ou Aleatória)</label>
                    <input
                      type="text"
                      value={formData.bankAccount.pixKey}
                      onChange={e => setFormData({ ...formData, bankAccount: { ...formData.bankAccount, pixKey: e.target.value } })}
                      placeholder="Sua chave PIX"
                      className="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Banco</label>
                    <BankSelect
                      value={formData.bankAccount.bankName}
                      onChange={bankName => setFormData({ ...formData, bankAccount: { ...formData.bankAccount, bankName } })}
                      selectClassName="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Agência</label>
                      <input
                        type="text"
                        value={formData.bankAccount.agency}
                        onChange={e => setFormData({ ...formData, bankAccount: { ...formData.bankAccount, agency: e.target.value } })}
                        placeholder="Ex: 0001"
                        className="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Conta</label>
                      <input
                        type="text"
                        value={formData.bankAccount.account}
                        onChange={e => setFormData({ ...formData, bankAccount: { ...formData.bankAccount, account: e.target.value } })}
                        placeholder="Ex: 12345-6"
                        className="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                      />
                    </div>
                  </div>
                </div>
              )}

              {currentStep === 'payment' && (
                <form onSubmit={handleProcessPayment} className="space-y-6 animate-in fade-in-50 duration-300">
                  <h3 className="text-sm font-black text-[#002b5c] uppercase tracking-wider mb-2">4. Pagamento da Taxa de Adesão</h3>

                  {/* Summary Box */}
                  <div className="bg-slate-50 border border-slate-100 rounded-3xl p-5 space-y-3">
                    <div className="flex justify-between items-center text-xs font-bold text-slate-500">
                      <span>{kitProduct?.name || 'Kit de Adesão'}</span>
                      <span>R$ {Number(kitProduct?.price ?? 80).toFixed(2).replace('.', ',')}</span>
                    </div>
                    {selectedShipping && (
                      <div className="flex justify-between items-center text-xs font-bold text-slate-500">
                        <span>Frete ({selectedShipping.name})</span>
                        <span>R$ {Number(selectedShipping.custom_price || selectedShipping.price).toFixed(2).replace('.', ',')}</span>
                      </div>
                    )}
                    <hr className="border-slate-200" />
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-black text-[#002b5c] uppercase tracking-widest">Total a pagar:</span>
                      <span className="text-lg font-black text-[#002b5c] italic">R$ {currentTotal.toFixed(2).replace('.', ',')}</span>
                    </div>
                  </div>

                  {/* Payment Methods */}
                  <div className="grid grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => { setPaymentMethod('pix'); setPixData(null); }}
                      className={`p-5 rounded-3xl border-2 flex items-center justify-center gap-3 transition-all ${paymentMethod === 'pix'
                          ? 'border-[#002b5c] bg-[#002b5c]/5 text-[#002b5c]'
                          : 'border-slate-100 bg-white text-slate-400 hover:text-slate-600'
                        }`}
                    >
                      <Sparkles className="w-5 h-5" />
                      <span className="text-xs font-black uppercase tracking-wider">PIX Imediato</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('card')}
                      className={`p-5 rounded-3xl border-2 flex items-center justify-center gap-3 transition-all ${paymentMethod === 'card'
                          ? 'border-[#002b5c] bg-[#002b5c]/5 text-[#002b5c]'
                          : 'border-slate-100 bg-white text-slate-400 hover:text-slate-600'
                        }`}
                    >
                      <CreditCard className="w-5 h-5" />
                      <span className="text-xs font-black uppercase tracking-wider">Cartão de Crédito</span>
                    </button>
                  </div>

                  {/* PIX payload rendering */}
                  {paymentMethod === 'pix' && pixData && (
                    <div className="bg-emerald-50/50 border border-emerald-100 p-6 rounded-[2rem] text-center space-y-5 animate-in zoom-in-95 duration-300">
                      <p className="text-xs text-emerald-800 font-bold">Aponte a câmera para o QR Code ou copie o código Pix abaixo:</p>

                      <div className="bg-white p-4 rounded-3xl shadow-inner inline-block mx-auto">
                        <img src={pixData.qrCodeUrl} alt="QR Code PIX" className="w-48 h-48" />
                      </div>

                      <div className="space-y-2">
                        <input
                          readOnly
                          value={pixData.payload}
                          className="w-full bg-white border border-slate-200 px-5 py-4 rounded-2xl font-mono text-[10px] text-slate-500 outline-none text-center"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(pixData.payload);
                            alert('Código PIX copiado com sucesso!');
                          }}
                          className="bg-emerald-600 text-white px-6 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:brightness-110 flex items-center gap-2 mx-auto active:scale-95 transition-all shadow-md shadow-emerald-600/20"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copiar Código Pix
                        </button>
                      </div>

                      <div className="flex justify-center items-center gap-2 text-[10px] text-emerald-600 font-bold uppercase tracking-wider animate-pulse pt-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Aguardando aprovação pelo banco em tempo real...
                      </div>
                    </div>
                  )}

                  {/* Credit Card Inputs */}
                  {paymentMethod === 'card' && (
                    <div className="space-y-4 border border-slate-100 p-6 rounded-3xl bg-slate-50/50 animate-in fade-in-50 duration-300">

                      {/* Premium mock Card */}
                      <div className="bg-gradient-to-tr from-[#002b5c] to-emerald-950 p-6 rounded-3xl text-white shadow-xl flex flex-col justify-between h-44 mb-4 select-none relative overflow-hidden">
                        <div className="absolute right-0 top-0 w-32 h-32 bg-emerald-500/10 rounded-full filter blur-xl" />
                        <div className="flex justify-between items-start">
                          <Landmark className="w-7 h-7 text-emerald-400" />
                          <CreditCard className="w-8 h-8 text-white/40" />
                        </div>
                        <div>
                          <p className="font-mono text-lg tracking-widest text-emerald-300">
                            {cardData.number || '•••• •••• •••• ••••'}
                          </p>
                          <div className="flex justify-between items-end mt-4">
                            <div>
                              <p className="text-[8px] text-slate-400 font-bold uppercase leading-none mb-1">Titular</p>
                              <p className="text-xs font-bold truncate max-w-[180px] uppercase">{cardData.name || 'Nome do Titular'}</p>
                            </div>
                            <div>
                              <p className="text-[8px] text-slate-400 font-bold uppercase leading-none mb-1">Validade</p>
                              <p className="font-mono text-xs font-bold">{cardData.expiry || 'MM/AA'}</p>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Número do Cartão *</label>
                        <input
                          type="text"
                          value={cardData.number}
                          onChange={e => setCardData({ ...cardData, number: e.target.value.replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ') })}
                          maxLength={19}
                          placeholder="0000 0000 0000 0000"
                          className="w-full bg-white border border-slate-200 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Nome no Cartão *</label>
                        <input
                          type="text"
                          value={cardData.name}
                          onChange={e => setCardData({ ...cardData, name: e.target.value.toUpperCase() })}
                          placeholder="EX: JOAO DA SILVA"
                          className="w-full bg-white border border-slate-200 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Validade *</label>
                          <input
                            type="text"
                            value={cardData.expiry}
                            onChange={e => {
                              let val = e.target.value.replace(/\D/g, '');
                              if (val.length >= 2) {
                                val = val.substring(0, 2) + '/' + val.substring(2, 4);
                              }
                              setCardData({ ...cardData, expiry: val });
                            }}
                            maxLength={5}
                            placeholder="MM/AA"
                            className="w-full bg-white border border-slate-200 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all text-center"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">CVV *</label>
                          <input
                            type="text"
                            value={cardData.cvv}
                            onChange={e => setCardData({ ...cardData, cvv: e.target.value.replace(/\D/g, '') })}
                            maxLength={4}
                            placeholder="Código"
                            className="w-full bg-white border border-slate-200 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all text-center"
                          />
                        </div>
                      </div>

                      {/* Installments selector */}
                      <div className="space-y-1">
                        <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1 flex items-center gap-1.5">
                          Opções de Parcelamento * {isFetchingInstallments && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#002b5c]" />}
                        </label>
                        <select
                          value={cardData.installments}
                          onChange={e => setCardData({ ...cardData, installments: Number(e.target.value) })}
                          className="w-full bg-white border border-slate-200 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none"
                        >
                          {installmentOptions.length > 0 ? (
                            installmentOptions.map(opt => (
                              <option key={opt.installments} value={opt.installments}>
                                {opt.recommended_message}
                              </option>
                            ))
                          ) : (
                            <option value={1}>1x de R$ {currentTotal.toFixed(2).replace('.', ',')} (Sem juros)</option>
                          )}
                        </select>
                      </div>

                    </div>
                  )}

                  {/* Payment button */}
                  {(!pixData || paymentMethod !== 'pix') && (
                    <button
                      type="submit"
                      disabled={isProcessingPayment}
                      className="w-full bg-emerald-600 text-white py-5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-emerald-600/20 hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                    >
                      {isProcessingPayment ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" /> Processando Pagamento...
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" /> Efetuar Pagamento
                        </>
                      )}
                    </button>
                  )}
                </form>
              )}
            </div>
          </div>

          {/* Navigation Action Buttons */}
          {(!pixData || paymentMethod !== 'pix') && (
            <div className="pt-8 border-t border-slate-100 flex justify-between items-center mt-10">
              {currentStep !== 'ident' ? (
                <button
                  type="button"
                  onClick={() => {
                    if (currentStep === 'payment') setCurrentStep('bank');
                    else if (currentStep === 'bank') setCurrentStep('address');
                    else if (currentStep === 'address') setCurrentStep('ident');
                  }}
                  className="flex items-center gap-2 text-slate-400 hover:text-slate-600 text-xs font-black uppercase tracking-wider transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" /> Voltar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onBack}
                  className="flex items-center gap-2 text-slate-400 hover:text-slate-600 text-xs font-black uppercase tracking-wider transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" /> Voltar para a Loja
                </button>
              )}

              {currentStep !== 'payment' && (
                <button
                  type="button"
                  onClick={handleNextStep}
                  disabled={isLoading}
                  className="bg-[#002b5c] text-white px-8 py-4.5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-[#002b5c]/25 hover:brightness-115 transition-all flex items-center gap-2 active:scale-95 disabled:opacity-50"
                >
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      Próximo <ChevronRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              )}
            </div>
          )}

        </div>
      </div>

      {/* Recovery Modal */}
      {showRecoveryModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-6 z-50 animate-in fade-in-30">
          <div className="bg-white rounded-[2rem] shadow-2xl p-8 max-w-md w-full border border-slate-100 animate-in zoom-in-95 duration-300 relative">

            <h3 className="text-lg font-black text-[#002b5c] tracking-tight mb-2">Recuperar Pré-Cadastro</h3>
            <p className="text-slate-500 text-xs leading-relaxed mb-6">
              Se você já enviou seu pré-cadastro anteriormente mas o pagamento PIX expirou ou você deseja trocar a forma de pagamento, digite seu e-mail abaixo para recuperar o processo de onde parou.
            </p>

            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">E-mail Cadastrado *</label>
                <input
                  type="email"
                  value={recoveryEmail}
                  onChange={e => setRecoveryEmail(e.target.value)}
                  placeholder="Seu e-mail"
                  className="w-full bg-slate-50 border border-slate-100 focus:border-[#002b5c]/20 px-5 py-4 rounded-2xl font-bold text-slate-800 outline-none transition-all"
                />
              </div>

              <div className="flex gap-3 justify-end pt-4">
                <button
                  type="button"
                  onClick={() => setShowRecoveryModal(false)}
                  className="px-6 py-3.5 text-slate-400 font-black uppercase text-[10px] tracking-widest hover:text-slate-600 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleRecoverRegistration}
                  disabled={isLoading}
                  className="bg-[#002b5c] text-white px-6 py-3.5 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg shadow-[#002b5c]/20 hover:brightness-110 active:scale-95 transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Recuperar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}




