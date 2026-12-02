
import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { CartItem, Order, OrderStatus, PaymentMethod, Coupon, UserAddress, User, PaymentConfig, UserCard, Product, Commission, WithdrawalRequest, UserRole } from '../types';
import { calculateFreight } from '../src/services/superfrete';
import {
  Trash2, Plus, Minus, ArrowLeft, CreditCard, ShieldCheck,
  ShoppingBag, Ticket, CheckCircle, AlertCircle, MapPin, Truck,
  QrCode, Receipt, Loader2, ArrowRight, ReceiptText, Banknote,
  UserCheck, User as UserIcon, Calendar as CalendarIcon, Lock, Package,
  Zap, Clock, Info, ShieldAlert, CreditCard as CardIcon, FileText, AlertTriangle,
  X, Warehouse, Ruler, Scale, Copy, Sparkles, Edit, Wallet
} from 'lucide-react';
import { generatePixData, getSavedCards, saveCard } from '../src/services/payment';
import { ConsentCheckbox } from '../components/LGPDConsent';
import { Alert } from '../components/Alert';
import { PixTimer } from '../src/components/PixTimer';
import { supabase } from '../src/lib/supabase';
import { validateCartItemsStock } from '../src/utils/stock';


interface ShippingOption {
  id: string;
  company: string;
  name: string;
  price: number;
  days: number;
  type: 'ECONOMICO' | 'EXPRESSO';
  logo?: string;
  serviceId?: number; // Raw ID from Super Frete
}

interface CheckoutViewProps {
  cart: CartItem[];
  coupons: Coupon[];
  currentUser: User | null;
  onRemove: (id: string, size?: string, variation?: string) => void;
  onUpdateQty: (id: string, delta: number) => void;
  onToggleSelect: (id: string, size?: string, variation?: string) => void;
  onToggleSelectAll: (selected: boolean) => void;
  activeAffiliate: User | null;
  onPlaceOrder: (data: any, options?: { silent?: boolean }) => Promise<void>;
  onRequireLogin?: () => void;
  onBack: () => void;
  originAddress?: UserAddress;
  superFreteToken?: string;
  paymentConfig: PaymentConfig;
  onCheckoutSuccess?: (shouldRedirect?: boolean, tab?: string) => void;
  products?: Product[];
  isSandbox?: boolean;
  commissions?: Commission[];
  withdrawalRequests?: WithdrawalRequest[];
  additionalShippingDays?: number;
}

const CheckoutView: React.FC<CheckoutViewProps> = ({
  cart, coupons, currentUser, onRemove, onUpdateQty, onToggleSelect, onToggleSelectAll, activeAffiliate, onPlaceOrder, onRequireLogin, onBack, originAddress, superFreteToken, paymentConfig, onCheckoutSuccess, products, isSandbox, commissions, withdrawalRequests, additionalShippingDays = 2
}) => {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.MERCADO_PAGO);
  const [couponInput, setCouponInput] = useState('');
  const [cpf, setCpf] = useState(currentUser?.cpf || '');
  const [payerEmail, setPayerEmail] = useState(currentUser?.email || '');
  const [checkoutStep, setCheckoutStep] = useState<1 | 2>(1);

  /* Removed debug use effect */
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStage, setProcessingStage] = useState<string>('');
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  const [useCommissionBalance, setUseCommissionBalance] = useState(false);

  const availableBalance = useMemo(() => {
    if (!currentUser || currentUser.role === UserRole.CUSTOMER || !commissions || !withdrawalRequests) return 0;
    const today = new Date();
    const myCommissions = commissions.filter(c => c.userId === currentUser.id);
    const pendingCommissions = myCommissions.filter(c => c.status === 'PENDING');
    const availableCommissions = pendingCommissions.filter(c => new Date(c.releaseDate) <= today);
    const rawAvailableBalance = availableCommissions.reduce((acc, c) => acc + c.amount, 0);
    const myWithdrawals = withdrawalRequests.filter(w => w.userId === currentUser.id);
    const totalWithdrawalPending = myWithdrawals.filter(w => w.status === 'PENDING').reduce((acc, w) => acc + w.amount, 0);
    const totalAutoDebited = myWithdrawals
      .filter(w => w.status === 'APPROVED' && w.bankName?.includes('Débito Interno'))
      .reduce((acc, w) => acc + w.amount, 0);
    return Math.max(0, rawAvailableBalance - totalWithdrawalPending - totalAutoDebited);
  }, [currentUser, commissions, withdrawalRequests]);

  const [isCustomAddress, setIsCustomAddress] = useState(!currentUser?.address?.zipCode);
  const [address, setAddress] = useState<UserAddress>(currentUser?.address || {
    street: '', number: '', complement: '', zipCode: '', neighborhood: '', city: '', state: ''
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
  const [pixData, setPixData] = useState<{ payload: string; qrCodeUrl: string; orderId: string; createdAt?: string } | null>(null);
  const [installments, setInstallments] = useState(1);
  const [splitAmount1Str, setSplitAmount1Str] = useState('');
  const [card2Data, setCard2Data] = useState({
    number: '',
    name: currentUser?.name || '',
    expiry: '',
    cvv: ''
  });
  const [selectedCard2Id, setSelectedCard2Id] = useState<string>('new');
  const [shouldSaveCard2, setShouldSaveCard2] = useState(false);
  const [installments2, setInstallments2] = useState(1);
  const [installment2Options, setInstallment2Options] = useState<any[]>([]);
  const [isFetchingInstallments2, setIsFetchingInstallments2] = useState(false);
  const [splitCardApprovedAmount, setSplitCardApprovedAmount] = useState<number | null>(null);
  const [twoCardStep, setTwoCardStep] = useState<1 | 2>(1);

  const isSameTwoCards = useMemo(() => {
    if (paymentMethod !== PaymentMethod.CARD_CARD) return false;
    if (selectedCardId !== 'new' && selectedCardId === selectedCard2Id) return true;
    const raw1 = selectedCardId !== 'new'
      ? (savedCards.find(c => c.id === selectedCardId)?.cardNumber || '').replace(/\D/g, '')
      : cardData.number.replace(/\D/g, '');
    const raw2 = selectedCard2Id !== 'new'
      ? (savedCards.find(c => c.id === selectedCard2Id)?.cardNumber || '').replace(/\D/g, '')
      : card2Data.number.replace(/\D/g, '');
    return raw1.length >= 13 && raw2.length >= 13 && raw1 === raw2;
  }, [paymentMethod, selectedCardId, selectedCard2Id, cardData.number, card2Data.number, savedCards]);
  const [mercadoPago, setMercadoPago] = useState<any>(null);
  const [lgpdAccepted, setLgpdAccepted] = useState(false);
  const [marketingAccepted, setMarketingAccepted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // REALTIME PAYMENT DETECTION (PIX)
  useEffect(() => {
    if (!pixData?.orderId) return;

    console.log(`[Realtime] Subscribing to order updates for: ${pixData.orderId}`);

    const channel = supabase
      .channel(`payment-status-${pixData.orderId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'orders',
          filter: `id=eq.${pixData.orderId}`
        },
        (payload) => {
          console.log('[Realtime] Order update received:', payload.new);
          const newStatus = payload.new.status;

          if (newStatus === 'APPROVED' || newStatus === 'approved') {
            setPixData(null); // Close QR Code modal
            setSuccessMessage("✓ Pagamento realizado com sucesso!");

            // Auto-redirect to My Orders after a short celebration
            setTimeout(() => {
              if (onCheckoutSuccess) onCheckoutSuccess(true, 'orders');
            }, 2500);
          }
        }
      )
      .subscribe();

    return () => {
      console.log(`[Realtime] Unsubscribing from order updates for: ${pixData.orderId}`);
      supabase.removeChannel(channel);
    };
  }, [pixData?.orderId, onCheckoutSuccess]);
  const [valueCampaign, setValueCampaign] = useState<any>(null);
  const [bogoCampaigns, setBogoCampaigns] = useState<any[]>([]);
  useEffect(() => {
    const fetchCampaigns = async () => {
      const now = new Date().toISOString();
      const { data: vData } = await supabase.from('campaigns')
        .select('*')
        .eq('status', 'ACTIVE')
        .eq('campaign_type', 'VALUE_TIERS')
        .lte('start_date', now)
        .gte('end_date', now)
        .maybeSingle();
      if (vData) setValueCampaign(vData);

      const { data: bData } = await supabase.from('campaigns')
        .select('*')
        .eq('status', 'ACTIVE')
        .eq('campaign_type', 'BOGO')
        .lte('start_date', now)
        .gte('end_date', now);
      if (bData) setBogoCampaigns(bData);
    };
    fetchCampaigns();
  }, []);

  const [shippingError, setShippingError] = useState<string | null>(null);
  const [installmentOptions, setInstallmentOptions] = useState<any[]>([]);
  const [isFetchingInstallments, setIsFetchingInstallments] = useState(false);
  const [currentOrderId, setCurrentOrderId] = useState<string | null>(null);
  const processingRef = useRef(false);

  // Poll for PIX payment success
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (pixData?.orderId) {
      interval = setInterval(async () => {
        try {
          const { data, error } = await supabase
            .from('orders')
            .select('payment_status')
            .eq('id', pixData.orderId)
            .single();

          if (data && data.payment_status === 'approved') {
            clearInterval(interval);
            setPixData(null);
            setPaymentSuccess(true);
            setSuccessMessage("Pagamento confirmado automaticamente pelo banco!");
          }
        } catch (err) {
          console.error("[PIX Polling] Error fetching payment status", err);
        }
      }, 5000);
    }
    return () => clearInterval(interval);
  }, [pixData]);

  // AUTO-RELEASE LOCK SAFETY: If processing stuck for > 55s (above 45s queue poll), release it
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isProcessing) {
      timer = setTimeout(() => {
        if (isProcessing) {
          console.warn('[Checkout] Auto-releasing stuck lock after 55s');
          releaseLock();
        }
      }, 55000);
    }
    return () => clearTimeout(timer);
  }, [isProcessing]);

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

  const isValidCPF = (cpf: string) => {
    if (!cpf) return false;
    const cleanCPF = cpf.replace(/\D/g, '');
    if (cleanCPF.length !== 11 || /^(\d)\1+$/.test(cleanCPF)) return false;
    let sum = 0, rest;
    for (let i = 1; i <= 9; i++) sum += parseInt(cleanCPF.substring(i - 1, i)) * (11 - i);
    rest = (sum * 10) % 11;
    if (rest === 10 || rest === 11) rest = 0;
    if (rest !== parseInt(cleanCPF.substring(9, 10))) return false;
    sum = 0;
    for (let i = 1; i <= 10; i++) sum += parseInt(cleanCPF.substring(i - 1, i)) * (12 - i);
    rest = (sum * 10) % 11;
    if (rest === 10 || rest === 11) rest = 0;
    if (rest !== parseInt(cleanCPF.substring(10, 11))) return false;
    return true;
  };

  const isValidCNPJ = (cnpj: string) => {
    if (!cnpj) return false;
    const cleanCNPJ = cnpj.replace(/\D/g, '');
    if (cleanCNPJ.length !== 14 || /^(\d)\1+$/.test(cleanCNPJ)) return false;
    let size = cleanCNPJ.length - 2;
    let numbers = cleanCNPJ.substring(0, size);
    const digits = cleanCNPJ.substring(size);
    let sum = 0;
    let pos = size - 7;
    for (let i = size; i >= 1; i--) {
      sum += parseInt(numbers.charAt(size - i)) * pos--;
      if (pos < 2) pos = 9;
    }
    let result = sum % 11 < 2 ? 0 : 11 - (sum % 11);
    if (result !== parseInt(digits.charAt(0))) return false;
    size = size + 1;
    numbers = cleanCNPJ.substring(0, size);
    sum = 0;
    pos = size - 7;
    for (let i = size; i >= 1; i--) {
      sum += parseInt(numbers.charAt(size - i)) * pos--;
      if (pos < 2) pos = 9;
    }
    result = sum % 11 < 2 ? 0 : 11 - (sum % 11);
    if (result !== parseInt(digits.charAt(1))) return false;
    return true;
  };

  const ORIGIN_ZIP = (originAddress?.zipCode && originAddress.zipCode.replace(/\D/g, '') !== '00000000')
    ? originAddress.zipCode.replace(/\D/g, '')
    : '07033191';
  const ORIGIN_CITY = originAddress ? `${originAddress.city} - ${originAddress.state}` : 'Guarulhos - SP';

  const safeNum = (val: any) => {
    const n = Number(val);
    return isNaN(n) || !isFinite(n) ? 0 : n;
  };

  const formatCurrency = (value: any) => {
    const num = safeNum(value);
    return num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const selectedItems = useMemo(() => cart.filter(i => i.selected !== false), [cart]);

  const subtotal = useMemo(() => selectedItems.reduce((acc, i) => acc + (i.discountPrice || i.price) * i.quantity, 0), [selectedItems]);

  const physicalStats = useMemo(() => {
    const weight = selectedItems.reduce((acc, item) => {
      const vDim = item.selectedSize && item.variationDimensions ? item.variationDimensions[item.selectedSize] : null;
      return acc + (vDim?.weight || item.weight || 0) * item.quantity;
    }, 0);
    const volume = selectedItems.reduce((acc, item) => {
      const vDim = item.selectedSize && item.variationDimensions ? item.variationDimensions[item.selectedSize] : null;
      const h = vDim?.height || item.height || 0;
      const w = vDim?.width || item.width || 0;
      const l = vDim?.length || item.length || 0;
      return acc + (h * w * l * item.quantity);
    }, 0);
    return { weight, volume };
  }, [selectedItems]);

  const realSubtotal = useMemo(() => selectedItems.reduce((acc, item) => {
    if (products) {
      const catalogProduct = products.find(p => p.id === item.productId || p.id === item.id);
      if (catalogProduct) {
        if (item.selectedSize && catalogProduct.sizes && catalogProduct.sizePrices) {
          const sizeIndex = catalogProduct.sizes.findIndex(
            s => s.toLowerCase() === (item.selectedSize || '').toLowerCase()
          );
          if (sizeIndex !== -1 && Number(catalogProduct.sizePrices![sizeIndex]) > 0) {
            return acc + Number(catalogProduct.sizePrices![sizeIndex]) * item.quantity;
          }
        }
        if (Number(catalogProduct.price) > 0) {
          return acc + Number(catalogProduct.price) * item.quantity;
        }
      }
    }
    return acc + (item.originalPrice || item.price) * item.quantity;
  }, 0), [selectedItems, products]);

  const affiliateSavings = useMemo(() => realSubtotal - subtotal, [realSubtotal, subtotal]);

  const eligibleSubtotal = useMemo(() => {
    if (!appliedCoupon) return subtotal;

    const hasProductRestriction = appliedCoupon.applicableProducts && appliedCoupon.applicableProducts.length > 0;
    const hasCategoryRestriction = appliedCoupon.applicableCategories && appliedCoupon.applicableCategories.length > 0;
    const hasSubcategoryRestriction = appliedCoupon.applicableSubcategories && appliedCoupon.applicableSubcategories.length > 0;
    const hasAnyRestriction = hasProductRestriction || hasCategoryRestriction || hasSubcategoryRestriction;

    if (!hasAnyRestriction) return subtotal;

    return selectedItems.reduce((acc, item) => {
      const matchesProduct = hasProductRestriction && appliedCoupon.applicableProducts?.includes(item.id);
      const matchesCategory = hasCategoryRestriction && appliedCoupon.applicableCategories?.includes(item.categoryId);
      const matchesSubcategory = hasSubcategoryRestriction && item.subCategoryId && appliedCoupon.applicableSubcategories?.includes(item.subCategoryId);

      if (matchesProduct || matchesCategory || matchesSubcategory) {
        let itemPrice = item.price;
        const catalogProduct = products.find(p => p.id === item.id);
        if (catalogProduct) {
          if (item.selectedSize && catalogProduct.sizes && catalogProduct.sizePrices) {
            const sizeIndex = catalogProduct.sizes.findIndex(
              s => s.toLowerCase().trim() === (item.selectedSize || '').toLowerCase().trim()
            );
            if (sizeIndex !== -1 && catalogProduct.sizePrices[sizeIndex] !== undefined) {
              itemPrice = catalogProduct.sizePrices[sizeIndex];
            }
          }
        }
        return acc + itemPrice * item.quantity;
      }
      return acc;
    }, 0);
  }, [appliedCoupon, selectedItems, subtotal, products]);

  const discountAmount = useMemo(() => {
    if (!appliedCoupon) return 0;
    const sub = safeNum(eligibleSubtotal);
    if (appliedCoupon.type === 'PERCENT') return sub * safeNum(appliedCoupon.value);
    return Math.min(safeNum(appliedCoupon.value), sub);
  }, [appliedCoupon, eligibleSubtotal]);

  // Regra de Negócio: descontos e benefícios de campanha só são aplicados com código de afiliado ativo
  const hasAffiliateCodeForCampaign = useMemo(() => {
    const PARTNER_ROLES = ['AFFILIATE', 'MANAGER', 'SUPERVISORA', 'EMBAIXADORA', 'DIRETORA_EXECUTIVA'];
    return Boolean(
      (activeAffiliate && !activeAffiliate.deletedAt) ||
      (PARTNER_ROLES.includes(currentUser?.role || '') && !currentUser?.deletedAt && Boolean(currentUser?.affiliateCode))
    );
  }, [activeAffiliate, currentUser]);

  const { bogoDiscountAmount, appliedBogoCampaignId } = useMemo(() => {
    if (!hasAffiliateCodeForCampaign) {
      return { bogoDiscountAmount: 0, appliedBogoCampaignId: undefined };
    }
    let discount = 0;
    let bestCampaignId: string | undefined = undefined;
    let maxSingleDiscount = 0;

    bogoCampaigns.forEach(campaign => {
      const targetIds = (campaign.target_ids && campaign.target_ids.length > 0)
        ? campaign.target_ids
        : (campaign.product_ids || []);
      const targetType = campaign.target_type || 'PRODUCT';

      let eligibleItems = [];
      if (targetType === 'ALL') {
        eligibleItems = selectedItems;
      } else {
        eligibleItems = selectedItems.filter(item => {
          if (targetType === 'CATEGORY') return targetIds.includes(String(item.categoryId));
          if (targetType === 'SUBCATEGORY') return item.subCategoryId && targetIds.includes(String(item.subCategoryId));
          const pId = item.id || (item as any).productId;
          if (targetIds.includes(pId)) return true;
          if (item.selectedSize && targetIds.includes(`${pId}:::${item.selectedSize}`)) return true;
          if (item.selectedVariation && targetIds.includes(`${pId}:::${item.selectedVariation}`)) return true;
          return false;
        });
      }

      const quantitiesByProduct: Record<string, { qty: number, price: number }> = {};
      eligibleItems.forEach(item => {
        let currentPrice = item.price;
        if (item.discountPrice && item.discountPrice < item.price) {
          currentPrice = item.discountPrice;
        }
        const pId = item.id || (item as any).productId;
        const itemKey = `${pId}${item.selectedSize ? `:::${item.selectedSize}` : (item.selectedVariation ? `:::${item.selectedVariation}` : '')}`;
        if (!quantitiesByProduct[itemKey]) {
          quantitiesByProduct[itemKey] = { qty: 0, price: currentPrice };
        }
        quantitiesByProduct[itemKey].qty += item.quantity;
      });

      const buyQty = campaign.buy_quantity || 1;
      const getQty = campaign.get_quantity || 1;

      let campDiscount = 0;
      Object.values(quantitiesByProduct).forEach(data => {
        const combos = Math.floor(data.qty / buyQty);
        const freeItems = combos * getQty;
        if (freeItems > 0) {
          campDiscount += (freeItems * data.price);
        }
      });

      if (campDiscount > 0) {
        discount += campDiscount;
        if (campDiscount > maxSingleDiscount) {
          maxSingleDiscount = campDiscount;
          bestCampaignId = campaign.id;
        }
      }
    });
    return { bogoDiscountAmount: discount, appliedBogoCampaignId: bestCampaignId };
  }, [bogoCampaigns, selectedItems, hasAffiliateCodeForCampaign]);

  const orderGrossTotal = useMemo(() => {
    const sub = safeNum(subtotal);
    const ship = safeNum(selectedShipping?.price);
    const disc = safeNum(discountAmount) + safeNum(bogoDiscountAmount);
    return safeNum(Math.max(0, sub + ship - disc).toFixed(2));
  }, [subtotal, selectedShipping, discountAmount, bogoDiscountAmount]);

  const { currentTier } = useMemo(() => {
    if (!hasAffiliateCodeForCampaign || !valueCampaign || !valueCampaign.value_tiers || valueCampaign.value_tiers.length === 0) {
      return { currentTier: null };
    }
    const sortedTiers = [...valueCampaign.value_tiers].sort((a: any, b: any) => a.minValue - b.minValue);

    // Calculate eligible subtotal based on campaign target
    let eligibleSubtotal = 0;
    const targetType = valueCampaign.target_type || 'ALL';
    const targetIds = (valueCampaign.target_ids && valueCampaign.target_ids.length > 0)
      ? valueCampaign.target_ids
      : (valueCampaign.product_ids || []);

    selectedItems.forEach(item => {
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
        eligibleSubtotal += (currentPrice * item.quantity);
      }
    });

    const sub = eligibleSubtotal;
    let reached = null;
    for (let i = 0; i < sortedTiers.length; i++) {
      if (sub >= sortedTiers[i].minValue) reached = sortedTiers[i];
      else break;
    }
    return { currentTier: reached };
  }, [valueCampaign, selectedItems, hasAffiliateCodeForCampaign]);

  const usedBalance = useMemo(() => {
    if (!useCommissionBalance || availableBalance <= 0) return 0;
    return Math.min(availableBalance, orderGrossTotal);
  }, [useCommissionBalance, availableBalance, orderGrossTotal]);

  const total = useMemo(() => {
    const sub = safeNum(subtotal);
    const ship = safeNum(selectedShipping?.price);
    const disc = safeNum(discountAmount) + safeNum(bogoDiscountAmount);
    return safeNum(Math.max(0, sub + ship - disc - usedBalance).toFixed(2));
  }, [subtotal, selectedShipping, discountAmount, bogoDiscountAmount, usedBalance]);

  const isSplitPayment = paymentMethod === PaymentMethod.CARD_PIX || paymentMethod === PaymentMethod.CARD_CARD;
  const isCardPayment = paymentMethod === PaymentMethod.CARD || paymentMethod === PaymentMethod.MERCADO_PAGO || isSplitPayment;

  const splitAmount1 = useMemo(() => {
    if (!isSplitPayment) return total;
    const parsed = parseFloat(splitAmount1Str.replace(/\./g, '').replace(',', '.'));
    if (isNaN(parsed) || parsed <= 0) return Number((total / 2).toFixed(2));
    return Number(Math.min(Math.max(0, parsed), total).toFixed(2));
  }, [isSplitPayment, splitAmount1Str, total]);

  const splitAmount2 = useMemo(() => {
    if (!isSplitPayment) return 0;
    return Number(Math.max(0, total - splitAmount1).toFixed(2));
  }, [isSplitPayment, total, splitAmount1]);

  useEffect(() => {
    if (isSplitPayment && total > 0 && total < 10) {
      setPaymentMethod(PaymentMethod.MERCADO_PAGO);
      setTwoCardStep(1);
      return;
    }
    if (isSplitPayment && total >= 10) {
      const parsed = parseFloat(splitAmount1Str.replace(/\./g, '').replace(',', '.'));
      if (!splitAmount1Str || isNaN(parsed) || parsed < 5 || (total - parsed) < 5) {
        setSplitAmount1Str((total / 2).toFixed(2).replace('.', ','));
      }
    }
  }, [isSplitPayment, total]);

  const totalWithInterest = useMemo(() => {
    if (paymentMethod === PaymentMethod.CARD_PIX) {
      const opt1 = installments > 1 ? installmentOptions.find(o => o.installments === installments) : null;
      const amt1WithInt = opt1?.total_amount ? safeNum(opt1.total_amount) : splitAmount1;
      return Number((amt1WithInt + splitAmount2).toFixed(2));
    }
    if (paymentMethod === PaymentMethod.CARD_CARD) {
      const opt1 = installments > 1 ? installmentOptions.find(o => o.installments === installments) : null;
      const opt2 = installments2 > 1 ? installment2Options.find(o => o.installments === installments2) : null;
      const amt1WithInt = opt1?.total_amount ? safeNum(opt1.total_amount) : splitAmount1;
      const amt2WithInt = opt2?.total_amount ? safeNum(opt2.total_amount) : splitAmount2;
      return Number((amt1WithInt + amt2WithInt).toFixed(2));
    }

    const isCard = paymentMethod === PaymentMethod.MERCADO_PAGO || paymentMethod === PaymentMethod.CARD;
    if (!isCard || installments <= 1) return total;

    const selectedOption = installmentOptions.find(opt => opt.installments === installments);
    if (selectedOption && selectedOption.total_amount) {
      return safeNum(selectedOption.total_amount);
    }
    return total;
  }, [total, installments, installmentOptions, installments2, installment2Options, paymentMethod, splitAmount1, splitAmount2]);

  // Effects
  useEffect(() => {
    if (currentUser) {
      if (currentUser.cpf) setCpf(currentUser.cpf);
      if (currentUser.email) setPayerEmail(currentUser.email);
      setCardData(prev => ({ ...prev, name: currentUser.name || '' }));
      setCard2Data(prev => ({ ...prev, name: currentUser.name || '' }));
      setLgpdAccepted(true);
      setMarketingAccepted(currentUser.marketing_opt_in ?? true);
    }
  }, [currentUser]);

  useEffect(() => {
    if (currentUser) {
      getSavedCards(currentUser.id).then(setSavedCards);
    }
  }, [currentUser]);

  const cartShippingSignature = useMemo(
    () => cart.map(i => `${i.id}:${i.selectedSize || ''}:${i.selectedVariation || ''}:${i.quantity}:${i.selected !== false}`).join('|'),
    [cart]
  );
  const prevCartShippingSignatureRef = useRef<string | null>(null);

  const allItemsDigitalOrNoShipping = useMemo(() => {
    return selectedItems.length > 0 && selectedItems.every(
      item => item.requiresShipping === false || item.productType === 'DIGITAL' || item.productType === 'SERVICE'
    );
  }, [selectedItems]);

  const allItemsFreeShipping = useMemo(() => {
    return selectedItems.length > 0 && selectedItems.every(item => item.freeShipping === true);
  }, [selectedItems]);

  const maxProductHandlingDays = useMemo(() => {
    return selectedItems.reduce((max, item) => Math.max(max, Math.max(0, Number(item.handlingDays || 0))), 0);
  }, [selectedItems]);

  const effectiveShippingDays = Math.max(0, Number(additionalShippingDays ?? 2)) + maxProductHandlingDays;

  useEffect(() => {
    if (pixData) return;
    if (allItemsDigitalOrNoShipping) {
      const digitalOpt: ShippingOption = {
        id: 'digital_delivery',
        company: 'Entrega Digital',
        name: 'Sem Frete (Digital / Serviço)',
        price: 0,
        days: 0,
        type: 'ECONOMICO',
        serviceId: 0
      };
      setShippingOptions([digitalOpt]);
      setSelectedShipping(digitalOpt);
      setShippingError(null);
    } else if (allItemsFreeShipping && !appliedCoupon?.isFreeShipping) {
      const freeOpt: ShippingOption = {
        id: 'product_free_shipping',
        company: 'Frete Grátis',
        name: 'Frete Grátis Promocional',
        price: 0,
        days: effectiveShippingDays + 5,
        type: 'ECONOMICO',
        serviceId: 0
      };
      setShippingOptions([freeOpt]);
      setSelectedShipping(freeOpt);
      setShippingError(null);
    }
  }, [allItemsDigitalOrNoShipping, allItemsFreeShipping, appliedCoupon?.isFreeShipping, effectiveShippingDays, pixData]);

  useEffect(() => {
    // Só reseta frete se não houver um PIX gerado (para não sumir a tela após sucesso)
    if (selectedItems.length === 0 && !pixData) {
      setSelectedShipping(null);
      setShippingOptions([]);
      setShippingError(null);
    }
  }, [selectedItems.length, pixData]);

  useEffect(() => {
    if (prevCartShippingSignatureRef.current === null) {
      prevCartShippingSignatureRef.current = cartShippingSignature;
      return;
    }
    if (prevCartShippingSignatureRef.current !== cartShippingSignature) {
      prevCartShippingSignatureRef.current = cartShippingSignature;
      if (!pixData && !appliedCoupon?.isFreeShipping && !allItemsDigitalOrNoShipping && !allItemsFreeShipping && (shippingOptions.length > 0 || selectedShipping !== null)) {
        setSelectedShipping(null);
        setShippingOptions([]);
        setShippingError('Quantidade alterada. Calcule o frete novamente.');
      }
    }
  }, [cartShippingSignature, pixData, appliedCoupon?.isFreeShipping, allItemsDigitalOrNoShipping, allItemsFreeShipping, shippingOptions.length, selectedShipping]);

  // Fetch available installments from Mercado Pago
  useEffect(() => {
    const fetchInstallments = async () => {
      const bin = cardData.number.replace(/\s/g, '').slice(0, 6);
      const savedCard = selectedCardId !== 'new' ? savedCards.find(c => c.id === selectedCardId) : null;
      const paymentMethodId = savedCard ? savedCard.brand : null;

      const targetAmount = isSplitPayment ? splitAmount1 : total;
      if (!mercadoPago || targetAmount <= 0 || !isCardPayment) {
        setInstallmentOptions([]);
        return;
      }

      if (bin.length < 6 && !paymentMethodId) {
        setInstallmentOptions([]);
        return;
      }

      setIsFetchingInstallments(true);
      try {
        const results = await mercadoPago.getInstallments({
          amount: targetAmount.toString(),
          bin: bin.length >= 6 ? bin : undefined,
          paymentMethodId: paymentMethodId,
          paymentTypeId: 'credit_card'
        });

        if (results && results.length > 0 && results[0].payer_costs) {
          setInstallmentOptions(results[0].payer_costs);
        } else {
          setInstallmentOptions([]);
        }
      } catch (err) {
        console.error('[MP SDK] Error fetching installments:', err);
        setInstallmentOptions([]);
      } finally {
        setIsFetchingInstallments(false);
      }
    };

    fetchInstallments();
  }, [mercadoPago, cardData.number, total, splitAmount1, isSplitPayment, isCardPayment, selectedCardId]);

  useEffect(() => {
    const fetchInstallments2 = async () => {
      const bin = card2Data.number.replace(/\s/g, '').slice(0, 6);
      const savedCard = selectedCard2Id !== 'new' ? savedCards.find(c => c.id === selectedCard2Id) : null;
      const paymentMethodId = savedCard ? savedCard.brand : null;

      if (!mercadoPago || splitAmount2 <= 0 || paymentMethod !== PaymentMethod.CARD_CARD) {
        setInstallment2Options([]);
        return;
      }

      if (bin.length < 6 && !paymentMethodId) {
        setInstallment2Options([]);
        return;
      }

      setIsFetchingInstallments2(true);
      try {
        const results = await mercadoPago.getInstallments({
          amount: splitAmount2.toString(),
          bin: bin.length >= 6 ? bin : undefined,
          paymentMethodId: paymentMethodId,
          paymentTypeId: 'credit_card'
        });

        if (results && results.length > 0 && results[0].payer_costs) {
          setInstallment2Options(results[0].payer_costs);
        } else {
          setInstallment2Options([]);
        }
      } catch (err) {
        console.error('[MP SDK] Error fetching installments for card 2:', err);
        setInstallment2Options([]);
      } finally {
        setIsFetchingInstallments2(false);
      }
    };

    fetchInstallments2();
  }, [mercadoPago, card2Data.number, splitAmount2, paymentMethod, selectedCard2Id]);

  // Initialize Mercado Pago SDK (for installments and tokenization)
  useEffect(() => {
    if (paymentConfig.mercadopagoPublicKey && typeof window !== 'undefined' && (window as any).MercadoPago) {
      try {
        if ((window as any).MercadoPago) {
          const mp = new (window as any).MercadoPago(paymentConfig.mercadopagoPublicKey, {
            locale: 'pt-BR'
          });
          setMercadoPago(mp);
          console.log('[MP SDK] ✅ Initialized with key:', paymentConfig.mercadopagoPublicKey.substring(0, 10) + '...');

          // V5.1: Load security.js dynamically with the SAME public key from DB
          if (!document.getElementById('mp-security-script')) {
            const script = document.createElement('script');
            script.id = 'mp-security-script';
            script.src = `https://www.mercadopago.com/v2/security.js?public_key=${paymentConfig.mercadopagoPublicKey}`;
            script.setAttribute('view', 'checkout');
            document.head.appendChild(script);
            console.log('[MP] Security script loading with DB key');
          }
        }
      } catch (error) {
        console.error('[MP SDK] ❌ Failed to initialize:', error);
      }
    }
  }, [paymentConfig.mercadopagoPublicKey]);

  // Polling for Pix Payment Approval
  useEffect(() => {
    let interval: number;
    if (pixData && currentOrderId) {
      console.log(`[Polling] Starting status check for order: ${currentOrderId}`);
      interval = window.setInterval(async () => {
        try {
          const { supabase } = await import('../src/lib/supabase');
          const { data, error } = await supabase
            .from('orders')
            .select('status')
            .eq('id', currentOrderId)
            .single();

          if (!error && data?.status === OrderStatus.APPROVED) {
            console.log('[Polling] Order APPROVED! Updating UI.');
            setPaymentSuccess(true);
            clearInterval(interval);
          }
        } catch (err) {
          console.error('[Polling] Error:', err);
        }
      }, 3000); // Poll every 3 seconds for near-instant feedback
    }
    return () => clearInterval(interval);
  }, [pixData, currentOrderId]);


  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;

    if (!currentUser) {
      setErrorMessage("Você precisa estar logado para aplicar um cupom.");
      return;
    }

    const coupon = coupons.find(c => c.code.toUpperCase() === couponInput.toUpperCase());

    if (!coupon) {
      setErrorMessage("Cupom não encontrado.");
      setAppliedCoupon(null);
      return;
    }

    // Validações
    if (coupon.isActive === false) {
      setErrorMessage("Este cupom está inativo.");
      return;
    }

    if (coupon.isSingleUse && coupon.usageCount >= 1) {
      setErrorMessage("Este cupom de uso único já foi utilizado.");
      return;
    }

    if (coupon.maxUses != null && coupon.usageCount >= coupon.maxUses) {
      setErrorMessage("Este cupom atingiu o limite máximo de utilizações.");
      return;
    }

    const now = new Date();

    // Validação da Data/Hora de Início (Fuso UTC-3)
    if (coupon.startDate) {
      const startStr = `${coupon.startDate}T${coupon.startTime || '00:00:00'}-03:00`;
      const start = new Date(startStr);
      if (now < start) {
        setErrorMessage("Este cupom ainda não está ativo.");
        return;
      }
    }

    // Validação da Data/Hora Limite (Fuso UTC-3)
    if (coupon.endDate) {
      const endStr = `${coupon.endDate}T${coupon.endTime || '23:59:59'}-03:00`;
      const end = new Date(endStr);
      if (now > end) {
        setErrorMessage("Este cupom está expirado.");
        return;
      }
    } else if (coupon.expiryDate) {
      const expiry = new Date(`${coupon.expiryDate}T23:59:59-03:00`);
      if (expiry < now) {
        setErrorMessage("Este cupom está expirado.");
        return;
      }
    }

    // Validação de aplicabilidade de produtos/categorias/subcategorias
    const hasProductRestriction = coupon.applicableProducts && coupon.applicableProducts.length > 0;
    const hasCategoryRestriction = coupon.applicableCategories && coupon.applicableCategories.length > 0;
    const hasSubcategoryRestriction = coupon.applicableSubcategories && coupon.applicableSubcategories.length > 0;
    const hasAnyRestriction = hasProductRestriction || hasCategoryRestriction || hasSubcategoryRestriction;

    if (hasAnyRestriction) {
      const eligibleItems = selectedItems.filter(item => {
        const matchesProduct = hasProductRestriction && coupon.applicableProducts?.includes(item.id);
        const matchesCategory = hasCategoryRestriction && coupon.applicableCategories?.includes(item.categoryId);
        const matchesSubcategory = hasSubcategoryRestriction && item.subCategoryId && coupon.applicableSubcategories?.includes(item.subCategoryId);
        return matchesProduct || matchesCategory || matchesSubcategory;
      });

      if (eligibleItems.length === 0) {
        setErrorMessage("Este cupom não é válido para nenhum dos produtos participantes no carrinho.");
        return;
      }
    }

    const minVal = parseFloat(coupon.minOrderValue || '0');
    if (subtotal < minVal) {
      setErrorMessage(`O valor mínimo para este cupom é R$ ${formatCurrency(minVal)}`);
      return;
    }

    // Verificação de uso único por cliente
    try {
      const { supabase } = await import('../src/lib/supabase');
      const { data: existingOrders, error: orderError } = await supabase
        .from('orders')
        .select('id')
        .eq('customerId', currentUser.id)
        .eq('couponCode', coupon.code)
        .neq('status', OrderStatus.CANCELLED)
        .limit(1);

      if (orderError) throw orderError;

      if (existingOrders && existingOrders.length > 0) {
        setErrorMessage("Você já utilizou este cupom em um pedido anterior.");
        return;
      }
    } catch (err) {
      console.error('Erro ao verificar uso do cupom:', err);
    }

    setAppliedCoupon(coupon);
    setErrorMessage(null);
    setSuccessMessage(`Cupom ${coupon.code} aplicado com sucesso!`);

    if (coupon.isFreeShipping) {
      const freeOpts = [{
        id: 'free_shipping',
        company: 'SB2B',
        name: 'Frete Grátis / Retirada',
        price: 0,
        days: 0,
        type: 'ECONOMICO',
        serviceName: 'Isento',
        serviceId: 0
      }];
      setShippingOptions(freeOpts);
      setSelectedShipping(freeOpts[0]);
      setIsSearching(false);
      setShippingError(null);
    } else if (shippingOptions.length > 0 && shippingOptions[0].id === 'free_shipping') {
      setShippingOptions([]);
      setSelectedShipping(null);
    }
  };


  // PIX QR Code é gerado apenas após confirmar o pedido via Mercado Pago
  // O pixData será populado pelo fluxo de handlePlaceOrder (PaymentMethod.PIX)

  const handleCalculateShipping = async () => {
    const cleanZip = address.zipCode.replace(/\D/g, '');
    if (cleanZip.length !== 8) {
      setShippingError("Informe um CEP válido com 8 dígitos.");
      return;
    }

    setIsSearching(true);
    setShippingOptions([]);
    setSelectedShipping(null);

    if (allItemsDigitalOrNoShipping) {
      const digitalOpt: ShippingOption = {
        id: 'digital_delivery',
        company: 'Entrega Digital',
        name: 'Sem Frete (Digital / Serviço)',
        price: 0,
        days: 0,
        type: 'ECONOMICO',
        serviceId: 0
      };
      setShippingOptions([digitalOpt]);
      setSelectedShipping(digitalOpt);
      setIsSearching(false);
      setShippingError(null);
      return;
    }

    if (appliedCoupon?.isFreeShipping || allItemsFreeShipping) {
      const freeOpts: ShippingOption[] = [{
        id: allItemsFreeShipping ? 'product_free_shipping' : 'free_shipping',
        company: allItemsFreeShipping ? 'Frete Grátis' : 'SB2B',
        name: allItemsFreeShipping ? 'Frete Grátis Promocional' : 'Frete Grátis / Retirada',
        price: 0,
        days: allItemsFreeShipping ? effectiveShippingDays + 5 : 0,
        type: 'ECONOMICO',
        serviceId: 0
      }];
      setShippingOptions(freeOpts);
      setSelectedShipping(freeOpts[0]);
      setIsSearching(false);
      setShippingError(null);
      return;
    }

    try {
      // Simulação da chamada Super Frete
      // Em produção, aqui você faria o POST para a API do Super Frete enviando:
      // from_zip_code: ORIGIN_ZIP
      // to_zip_code: cleanZip
      // products: cart.map(...)

      const viaCepRes = await fetch(`https://viacep.com.br/ws/${cleanZip}/json/`);
      const viaCepData = await viaCepRes.json();

      if (viaCepData.erro) {
        setShippingError("CEP não encontrado.");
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
        // Tentar buscar o token diretamente do banco como fallback (usuário anon)
        try {
          console.warn("[SuperFrete] Token não recebido via prop. Tentando buscar do banco...");
          const { data: logData } = await (await import('../src/lib/supabase')).supabase
            .from('logistics_config')
            .select('super_frete_token, origin_zip_code, enabled')
            .limit(1)
            .single();

          if (logData?.super_frete_token && logData.enabled) {
            console.info("[SuperFrete] Token recuperado do banco com sucesso. Calculando frete real.");
            const freshedToken = logData.super_frete_token;

            const itemsForFreight2 = cart.map(item => {
              // Busca de dimensões insensível a maiúsculas/minúsculas
              let vDim = null;
              if (item.selectedSize && item.variationDimensions) {
                const searchSize = item.selectedSize.toLowerCase();
                const foundKey = Object.keys(item.variationDimensions).find(k => k.toLowerCase() === searchSize);
                if (foundKey) {
                  vDim = item.variationDimensions[foundKey];
                }
              }

              return {
                name: item.name,
                selectedSize: item.selectedSize || '',
                weight: Math.max(0.1, Number(vDim?.weight || item.weight || 0.1)),
                height: Math.ceil(Math.max(2, Number(vDim?.height || item.height || 2))),
                width: Math.ceil(Math.max(11, Number(vDim?.width || item.width || 11))),
                length: Math.ceil(Math.max(16, Number(vDim?.length || item.length || 16))),
                quantity: item.quantity
              };
            });

            const originZip = logData.origin_zip_code || ORIGIN_ZIP;
            const quotes2 = await calculateFreight(itemsForFreight2, originZip, cleanZip, freshedToken, isSandbox, realSubtotal, effectiveShippingDays);

            if (quotes2 && quotes2.length > 0) {
              const options2: ShippingOption[] = quotes2.map((q: any) => {
                let parsedPrice = 0;
                const priceSource = q.custom_price || q.price;
                if (typeof priceSource === 'string') {
                  parsedPrice = parseFloat(priceSource.replace(/[^\d,.]/g, '').replace(',', '.'));
                } else {
                  parsedPrice = Number(priceSource) || 0;
                }
                return {
                  id: `sf_${q.id}`,
                  company: q.company?.name || 'SuperFrete',
                  name: q.name,
                  price: isNaN(parsedPrice) ? 0 : parsedPrice,
                  days: q.delivery_time || 0,
                  type: (q.name.toLowerCase().includes('sedex') ? 'EXPRESSO' : 'ECONOMICO') as 'ECONOMICO' | 'EXPRESSO',
                  logo: q.company?.picture,
                  // Improved mapping string for AdminView search logic
                  serviceName: q.name, // helper for selection
                  serviceId: q.id
                };
              })

              const filteredOptions2 = options2
                .filter(opt => {
                  const raw = quotes2.find((q: any) => `sf_${q.id}` === opt.id);
                  if (raw?.has_error) return false;
                  if (opt.price <= 0) return false;
                  return true;
                })
                .sort((a, b) => a.price - b.price);

              if (filteredOptions2.length > 0) {
                setShippingOptions(filteredOptions2);
                setSelectedShipping(filteredOptions2[0]);
                setIsSearching(false);
                return;
              }
            }
          }
        } catch (fallbackErr) {
          console.error("[SuperFrete] Falha no fallback de busca do token:", fallbackErr);
        }

        // Fallback para simulação se não tiver token (mantendo comportamento anterior para evitar travamento total)
        console.warn("Token SuperFrete não configurado. Usando simulação.");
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
            days: (destinationRegion === originRegion ? 4 : 8) + effectiveShippingDays, type: 'ECONOMICO'
          },
          {
            id: 'sf_sedex', company: 'SuperFrete (Correios)', name: 'SEDEX (Simulado)',
            price: (baseFee * 2 * distanceMultiplier) + (weightCost * 1.2),
            days: (destinationRegion === originRegion ? 1 : 3) + effectiveShippingDays, type: 'EXPRESSO'
          }
        ] as ShippingOption[])
          .filter(opt => opt.price > 0)
          .sort((a, b) => a.price - b.price);

        if (options.length === 0) {
          setShippingError("Nenhuma opção de frete válida encontrada (Preço zero).");
          setIsSearching(false);
          return;
        }

        setShippingOptions(options);
        setSelectedShipping(options[0]);
        setIsSearching(false);
        return;
      }

      // Chamada oficial API SuperFrete
      // IMPORTANTE: Usar a mesma lógica de empilhamento da Edge Function para evitar divergência de valores

      console.log("[DEBUG] Cart received in handleCalculateShipping:", JSON.stringify(cart, null, 2));

      const itemsForFreight = cart.map(item => {
        // Busca de dimensões insensível a maiúsculas/minúsculas e espaços
        // Prioridade: Dimensões da variação selecionada -> Dimensões globais do produto
        let vDim = null;
        if (item.selectedSize && item.variationDimensions) {
          const searchSize = item.selectedSize.toLowerCase().trim();
          const foundKey = Object.keys(item.variationDimensions).find(k => k.toLowerCase().trim() === searchSize);
          if (foundKey) {
            vDim = item.variationDimensions[foundKey];
          }
        }

        return {
          name: item.name,
          selectedSize: item.selectedSize || '',
          weight: Math.max(0.1, Number(vDim?.weight || item.weight || 0.1)),
          height: Math.ceil(Math.max(2, Number(vDim?.height || item.height || 2))),
          width: Math.ceil(Math.max(11, Number(vDim?.width || item.width || 11))),
          length: Math.ceil(Math.max(16, Number(vDim?.length || item.length || 16))),
          quantity: item.quantity
        };
      });

      console.log("[DEBUG] itemsForFreight mapped:", JSON.stringify(itemsForFreight, null, 2));

      const quotes = await calculateFreight(itemsForFreight, ORIGIN_ZIP, cleanZip, superFreteToken, isSandbox, realSubtotal, effectiveShippingDays);

      if (!quotes || quotes.length === 0) {
        throw new Error('Nenhuma opção de frete disponível.');
      }

      const options: ShippingOption[] = quotes.map((q: any) => {
        let parsedPrice = 0;
        if (typeof q.custom_price === 'string') {
          parsedPrice = parseFloat(q.custom_price.replace(/[^\d,.]/g, '').replace(',', '.'));
        } else if (typeof q.price === 'string') {
          parsedPrice = parseFloat(q.price.replace(/[^\d,.]/g, '').replace(',', '.'));
        } else {
          parsedPrice = Number(q.custom_price || q.price) || 0;
        }

        return {
          id: `sf_${q.id}`,
          company: q.company?.name || 'SuperFrete',
          name: q.name,
          price: isNaN(parsedPrice) ? 0 : parsedPrice,
          days: q.delivery_time || 0,
          type: (q.name.toLowerCase().includes('sedex') ? 'EXPRESSO' : 'ECONOMICO') as 'ECONOMICO' | 'EXPRESSO',
          logo: q.company?.picture,
          serviceName: q.name,
          serviceId: q.id
        };
      });

      console.log('[Frete] Todas as opções brutas da API:', options.map(o => `${o.name}: R$${o.price}`));

      const filteredOptions = options
        .filter(opt => {
          const raw = quotes.find((q: any) => `sf_${q.id}` === opt.id);
          if (raw?.has_error) {
            console.warn(`[Frete] Descartando ${opt.name}: has_error=true (${raw.error})`);
            return false;
          }
          if (opt.price <= 0) {
            console.warn(`[Frete] Descartando ${opt.name}: preço zero`);
            return false;
          }
          return true;
        })
        .sort((a, b) => a.price - b.price);

      console.log('[Frete] Opções válidas após filtro:', filteredOptions.map(o => `${o.name}: R$${o.price}`));

      if (filteredOptions.length === 0) {
        throw new Error('Cálculo de frete retornou valores zerados. Tente novamente mais tarde.');
      }

      setShippingOptions(filteredOptions);
      setSelectedShipping(filteredOptions[0]);
      setIsSearching(false);

    } catch (error) {
      console.error("Erro no cálculo logístico:", error);
      setIsSearching(false);
      setShippingError(error instanceof Error ? error.message : "Houve um erro ao conectar com o serviço de frete. Tente novamente.");
    }
  };

  // True when commission balance alone covers subtotal+shipping (total net to pay = 0)
  const isFullyCoveredByBalance = useMemo(() => {
    if (!useCommissionBalance || availableBalance <= 0) return false;
    return total === 0;
  }, [useCommissionBalance, availableBalance, total]);

  const validationErrors = useMemo(() => {
    const errs: string[] = [];
    if (!lgpdAccepted) errs.push("Você precisa aceitar os termos e política de privacidade.");
    // Shipping is still required even for balance payments (we need carrier/delivery data),
    // but skip this validation if the balance fully covers the order to avoid double blocking.
    if (!selectedShipping && !isFullyCoveredByBalance) errs.push("Cálculo de frete pendente.");
    if (!selectedShipping && isFullyCoveredByBalance) errs.push("Selecione uma opção de frete para calcular o custo de entrega antes de finalizar.");
    if (isCustomAddress && (!address.street || !address.number || !address.zipCode || !address.city || !address.state)) {
      errs.push("Endereço de entrega incompleto.");
    }

    // Se total === 0 (coberto inteiramente pelo saldo), pula validações de pagamento
    if (total > 0) {
      if (paymentMethod === PaymentMethod.CARD && selectedCardId === 'new') {
        if (!cardData.number || !cardData.name || !cardData.expiry || !cardData.cvv) {
          errs.push("Dados do novo cartão de crédito incompletos.");
        }
      }

      if (
        paymentMethod === PaymentMethod.MERCADO_PAGO ||
        paymentMethod === PaymentMethod.PIX ||
        paymentMethod === PaymentMethod.CARD_PIX ||
        paymentMethod === PaymentMethod.CARD_CARD
      ) {
        const docLen = cpf.replace(/\D/g, '').length;
        if (!cpf) {
          errs.push(`${docLen > 11 ? 'CNPJ' : 'CPF'} é obrigatório.`);
        } else if (docLen === 11) {
          if (!isValidCPF(cpf)) errs.push("CPF inválido. Verifique os números.");
        } else if (docLen === 14) {
          if (!isValidCNPJ(cpf)) errs.push("CNPJ inválido. Verifique os números.");
        } else {
          errs.push("Documento deve ter 11 (CPF) ou 14 (CNPJ) dígitos.");
        }

        if (!payerEmail || !payerEmail.includes('@')) {
          errs.push(`E-mail obrigatório para pagamento via ${paymentMethod === PaymentMethod.PIX ? 'Pix' : 'Mercado Pago'}.`);
        }
        if ((paymentMethod === PaymentMethod.MERCADO_PAGO || paymentMethod === PaymentMethod.CARD_PIX || paymentMethod === PaymentMethod.CARD_CARD) && selectedCardId === 'new') {
          if (!cardData.number || !cardData.name || !cardData.expiry || !cardData.cvv) {
            errs.push("Dados do cartão 1 incompletos.");
          }
        }
        if (paymentMethod === PaymentMethod.CARD_CARD && twoCardStep === 1) {
          errs.push("Preencha o Cartão 1 e clique em 'Continuar para o Cartão 2'.");
        }
        if (paymentMethod === PaymentMethod.CARD_CARD && twoCardStep === 2 && selectedCard2Id === 'new') {
          if (!card2Data.number || !card2Data.name || !card2Data.expiry || !card2Data.cvv) {
            errs.push("Dados do cartão 2 incompletos.");
          }
        }
        if (paymentMethod === PaymentMethod.CARD_CARD && twoCardStep === 2 && isSameTwoCards) {
          errs.push("O Cartão 2 não pode ter o mesmo número do Cartão 1. Informe outro cartão.");
        }
        if (isSplitPayment) {
          if (total < 10) {
            errs.push("O pagamento dividido exige valor mínimo total de R$ 10,00 (R$ 5,00 em cada forma).");
          } else if (splitAmount1 < 5 || splitAmount2 < 5 || Math.abs((splitAmount1 + splitAmount2) - total) > 0.05) {
            errs.push("Informe valores válidos (mínimo R$ 5,00 em cada forma) cuja soma seja igual ao total.");
          }
        }
      }
    }
    const stockErrs = validateCartItemsStock(selectedItems, products);
    errs.push(...stockErrs);
    return errs;
  }, [selectedItems, products, selectedShipping, isCustomAddress, address, paymentMethod, cardData, selectedCardId, card2Data, selectedCard2Id, twoCardStep, isSameTwoCards, savedCards, cpf, lgpdAccepted, payerEmail, total, useCommissionBalance, isFullyCoveredByBalance, isSplitPayment, splitAmount1, splitAmount2]);

  const getFriendlyErrorMessage = (statusDetail: string): string => {
    const messages: Record<string, string> = {
      'cc_rejected_bad_filled_card_number': 'Número do cartão inválido. Verifique e tente novamente.',
      'cc_rejected_bad_filled_date': 'Data de vencimento inválida. Verifique o mês e o ano.',
      'cc_rejected_bad_filled_other': 'Alguns dados do cartão estão incorretos. Verifique as informações.',
      'cc_rejected_bad_filled_security_code': 'Código de segurança (CVV) inválido.',
      'cc_rejected_blacklist': 'O cartão está na lista de bloqueio. Tente outro meio de pagamento.',
      'cc_rejected_call_for_authorize': 'O pagamento não foi autorizado. Entre em contato com seu banco.',
      'cc_rejected_card_disabled': 'O cartão está desativado. Entre em contato com seu banco.',
      'cc_rejected_card_error': 'Ocorreu um erro ao processar o cartão. Tente novamente mais tarde.',
      'cc_rejected_duplicated_payment': 'Pagamento duplicado. Verifique se a cobrança já foi feita.',
      'cc_rejected_high_risk': 'O pagamento foi recusado por medidas de segurança. Tente outro cartão ou Pix.',
      'cc_rejected_insufficient_amount': 'O cartão não possui saldo suficiente.',
      'cc_rejected_invalid_installments': 'O número de parcelas escolhido não é permitido para este cartão.',
      'cc_rejected_max_attempts': 'Muitas tentativas falhas. Tente outro cartão amanhã.',
      'cc_rejected_other_reason': 'O banco recusou a transação. Tente outro cartão ou use o Pix para garantir o pedido.',
    };

    return messages[statusDetail] || `Pagamento recusado: ${statusDetail}. Tente outro cartão ou Pix.`;
  };

  const releaseLock = () => {
    (window as any).__sb2b_checkout_lock = false;
    processingRef.current = false;
    setIsProcessing(false);
    setProcessingStage('');
  };

  const handleCheckout = async () => {
    // 1. Check all locks immediately
    if (isProcessing || processingRef.current || (window as any).__sb2b_checkout_lock) {
      console.warn('[Checkout] Blocked - already processing (Lock active)');
      return;
    }

    // 2. Validate basic prerequisites
    if (selectedItems.length === 0) {
      setErrorMessage("Selecione ao menos um item para comprar.");
      setShowValidationAlert(true);
      return;
    }
    if (!currentUser) { onRequireLogin(); return; }

    if (validationErrors.length > 0) {
      setShowValidationAlert(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Fresh stock check against Supabase before locking/charging
    try {
      const productIds = Array.from(new Set(selectedItems.map(i => i.id)));
      const { data: freshProducts } = await supabase
        .from('products')
        .select('id, name, variation_stock')
        .in('id', productIds);
      if (freshProducts && freshProducts.length > 0) {
        const liveCatalog = freshProducts.map((p: any) => ({
          id: p.id,
          name: p.name,
          variationStock: p.variation_stock || {}
        }));
        const liveStockErrors = validateCartItemsStock(selectedItems, liveCatalog);
        if (liveStockErrors.length > 0) {
          setErrorMessage(liveStockErrors[0]);
          setShowValidationAlert(true);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }
    } catch (stockCheckErr) {
      console.warn('[Checkout] Falha ao consultar estoque atualizado:', stockCheckErr);
    }

    // 3. ACTIVATE ALL LOCKS synchronously
    setIsProcessing(true);
    processingRef.current = true;
    (window as any).__sb2b_checkout_lock = true;

    // Maintain a stable orderId to prevent duplicates across multiple payment attempts for the same checkout session
    let orderId = currentOrderId;
    if (!orderId) {
      orderId = `ord_${Math.random().toString(36).substr(2, 9)}_${Date.now().toString().slice(-4)}`;
      setCurrentOrderId(orderId);
    }

    // EXTRA DEFENSIVE: Check sessionStorage lock
    const sessionLock = sessionStorage.getItem(`sb2b_pay_lock_global`);
    if (sessionLock && Date.now() - Number(sessionLock) < 30000) { // 30s lock
      console.warn('[Checkout] Session storage lock active');
      throw new Error("Já existe um processamento em curso. Aguarde alguns segundos.");
    }
    sessionStorage.setItem(`sb2b_pay_lock_global`, Date.now().toString());

    const orderData: Order = {
      id: orderId,
      customerId: currentUser.id,
      items: selectedItems.map(i => ({ productId: i.id, quantity: i.quantity, price: i.discountPrice || i.price, selectedSize: i.selectedSize, selectedVariation: i.selectedVariation })),
      total: orderGrossTotal,
      shippingCost: selectedShipping?.price,
      earnedGift: currentTier?.giftDescription,
      campaignId: appliedBogoCampaignId || (currentTier ? valueCampaign?.id : undefined),
      status: OrderStatus.PENDING,
      paymentMethod,
      createdAt: new Date().toISOString(),
      carrier: selectedShipping?.serviceName ? `${selectedShipping.company} (${selectedShipping.serviceName})` : `${selectedShipping?.company} (${selectedShipping?.name})`,
      estimatedDelivery: `${selectedShipping?.days} dias úteis`,
      shippingServiceId: selectedShipping?.serviceId,
      shippingAddress: address,
      customerEmail: payerEmail,
      customerName: cardData.name || currentUser?.name || 'Cliente',
      installments: (paymentMethod === PaymentMethod.PIX) ? 1 : installments,
      payment_data: usedBalance > 0 ? { commissionBalanceUsed: usedBalance } : undefined,
    };

    // Fluxo: Pedido pago INTEGRALMENTE com saldo de comissões (total === 0)
    if (useCommissionBalance && total === 0) {
      const fullBalanceOrder = {
        ...orderData,
        status: OrderStatus.APPROVED,
        paymentMethod: PaymentMethod.COMMISSION_BALANCE,
        payment_data: { commissionBalanceUsed: usedBalance, paymentStatus: 'approved' },
      };
      // Aguarda o pedido ser persistido no banco ANTES de inserir comissões,
      // evitando violação da FK commissions_order_id_fkey
      try {
        console.log('[Balance] Placing full-balance order:', fullBalanceOrder.id, 'Amount debited:', usedBalance);
        await onPlaceOrder(fullBalanceOrder, { silent: true });
        setPaymentSuccess(true);
        setSuccessMessage('✓ Pedido pago com seu saldo! Redirecionando...');
        sessionStorage.removeItem('sb2b_pay_lock_global');
        releaseLock();
        setTimeout(() => { if (onCheckoutSuccess) onCheckoutSuccess(true, 'orders'); }, 3000);
      } catch (err: any) {
        console.error('[Balance] Full-balance payment failed:', err);
        const msg = err?.message || err?.details || err?.hint || 'Erro ao finalizar pedido com saldo. Tente novamente.';
        setErrorMessage(msg);
        sessionStorage.removeItem('sb2b_pay_lock_global');
        releaseLock();
      }
      return;
    }

    if (paymentMethod === PaymentMethod.MERCADO_PAGO) {
      console.log('[MP] Starting Mercado Pago payment flow for order:', orderData.id);

      import('../src/services/mercadopago').then(async ({ processDirectPayment }) => {
        try {
          console.log('[MP] Module imported successfully');

          if (!mercadoPago) {
            throw new Error('SDK do Mercado Pago não carregado');
          }
          console.log('[MP] SDK check passed');

          // 0. Resolve card number
          let cardNumber = '';
          try {
            cardNumber = cardData.number.replace(/\s/g, '');
            if (selectedCardId !== 'new') {
              const savedCard = savedCards.find(c => c.id === selectedCardId);
              if (savedCard) {
                cardNumber = savedCard.cardNumber;
              }
            }
          } catch (err) {
            console.error('[MP] Error resolving card number:', err);
            releaseLock();
            return;
          }

          // 1. Pre-calculate payment method and split name
          const paymentMethodId = await getPaymentMethodId(cardNumber.substring(0, 6));
          const nameParts = cardData.name.trim().split(' ');
          const firstName = nameParts[0];
          const lastName = nameParts.slice(1).join(' ') || ' ';

          // 1.1 Capture Device ID for fraud prevention — poll up to 5s for security.js to populate it
          let deviceId = '';
          try {
            console.log('[MP] Waiting for Device ID (security fingerprint)...');

            // Active polling: check every 200ms for up to 5 seconds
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

            // Fallback: try SDK fingerprint if global var not set
            if (!deviceId && mercadoPago?.getDeviceFingerprint) {
              try {
                deviceId = (await mercadoPago.getDeviceFingerprint()) || '';
              } catch (e) {
                console.warn('[MP] SDK getDeviceFingerprint failed');
              }
            }

            console.log(`[MP] Device ID: ${deviceId ? deviceId.substring(0, 20) + '...' : 'NOT CAPTURED — payment may be declined'}`);

            // Sync with hidden form input if present
            const hiddenInput = document.getElementById('deviceId') as HTMLInputElement;
            if (hiddenInput) hiddenInput.value = deviceId;
          } catch (devErr) {
            console.warn('[MP] Could not capture Device ID:', devErr);
          }

          // 2. Persist order DEFERRED - we will only save at the end of successful payment (as requested)
          // console.log('[MP] Order persistence moved to success handler');
          // await onPlaceOrder(orderData, { silent: true });

          // 1.2 Validate Payer Data (CRITICAL for anti-fraud)
          const cleanCpf = cpf.replace(/\D/g, '');
          const cleanEmail = (payerEmail || currentUser?.email || '').trim().toLowerCase();
          const cleanPhone = (currentUser?.phone || address?.phone || '').replace(/\D/g, '');

          if (isCardPayment) {
            if (!cleanEmail || !cleanEmail.includes('@')) {
              throw new Error('Um e-mail válido é obrigatório para processar o pagamento com cartão.');
            }
            if (!isValidCPF(cleanCpf)) {
              throw new Error('Um CPF ou CNPJ válido é obrigatório para processar o pagamento com cartão.');
            }
          }

          // 2. Tokenize card via MP SDK createCardToken (custom checkout form method)
          console.log('[MP] Creating card token for order:', orderData.id);
          let cardTokenResponse;
          try {
            const expiryParts = cardData.expiry.split('/');
            const expirationMonth = expiryParts[0]?.padStart(2, '0') || '';
            const expirationYear = expiryParts[1] ? `20${expiryParts[1]}` : '';

            cardTokenResponse = await mercadoPago.createCardToken({
              cardNumber: cardNumber,
              cardholderName: cardData.name,
              cardExpirationMonth: expirationMonth,
              cardExpirationYear: expirationYear,
              securityCode: cardData.cvv,
              identificationType: cleanCpf.length > 11 ? 'CNPJ' : 'CPF',
              identificationNumber: cleanCpf
            });

            if (!cardTokenResponse || !cardTokenResponse.id) {
              console.error('[MP] No token ID in response:', cardTokenResponse);
              throw new Error('Não foi possível gerar a autorização do cartão. Verifique os dados e tente novamente.');
            }

            console.log('[MP] Card token created successfully:', cardTokenResponse.id);
            await new Promise(resolve => setTimeout(resolve, 500));
          } catch (mpErr: any) {
            console.error('[MP] SDK Token Error:', mpErr);
            const firstError = Array.isArray(mpErr) ? mpErr[0] : mpErr;
            const errorMsg = firstError.message || firstError.cause?.[0]?.description || firstError.code || 'Falha na validação do cartão';
            throw new Error(`Erro na validação do cartão: ${errorMsg}. Verifique os dados preenchidos.`);
          }

          // 3. Process payment with the Edge Function
          console.log('[MP] Initiating payment processing with token:', cardTokenResponse.id);

          // 1. Pre-save Skeleton Order (Silent)
          const attemptId = `att_${Date.now()}_${Math.random().toString(36).substring(7)}`;
          await onPlaceOrder(orderData, { silent: true });

          const paymentResult = await processDirectPayment(
            cardTokenResponse.id,
            paymentMethodId,
            cleanEmail,
            total,
            `Pagamento Pedido #${orderId}`,
            installments,
            cleanCpf.length > 11 ? 'CNPJ' : 'CPF',
            cleanCpf,
            orderId,
            firstName,
            lastName,
            attemptId,
            deviceId,
            selectedItems.map(item => ({
              id: item.id,
              title: item.name,
              quantity: item.quantity,
              unit_price: item.discountPrice || item.price,
              category_id: 'others',
              description: `${item.selectedVariation || ''} ${item.selectedSize || ''}`.trim() || item.name
            })),
            address,
            cleanPhone,
            setProcessingStage
          );

          console.log('[MP] Payment result:', paymentResult);

          if (paymentResult.status === 'approved') {
            console.log('[MP] Payment approved! Saving order now...');

            // Atomic Order Creation
            const finalOrder: Order = {
              ...orderData,
              status: OrderStatus.APPROVED,
              paymentId: String(paymentResult.id || ''),
              paymentStatus: paymentResult.status,
              paymentStatusDetail: paymentResult.status_detail
            };
            await onPlaceOrder(finalOrder, { silent: true });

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

            // 3. Finalize UI via prop (Clear and Navigate to My Orders)
            releaseLock();
            setSuccessMessage("✓ Pagamento aprovado! Redirecionando para seus pedidos...");

            if (onCheckoutSuccess) {
              setTimeout(() => {
                onCheckoutSuccess(true, 'orders');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }, 1500);
            }
          } else if (paymentResult.status === 'pending' || paymentResult.status === 'in_process') {
            console.log('[MP] Payment pending/in-process! The background worker will update the database status.');

            // We NO LONGER update the database here.
            // If we update here, we risk a race condition where we overwrite the worker's result (e.g., if it was immediately rejected).

            // Redirect to My Orders so user can track payment status
            releaseLock();
            setSuccessMessage("✓ Pagamento em processamento. Redirecionando para acompanhamento...");

            if (onCheckoutSuccess) {
              setTimeout(() => {
                onCheckoutSuccess(true, 'orders');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }, 1500);
            }
          } else {
            const friendlyMsg = getFriendlyErrorMessage(paymentResult.status_detail);
            setErrorMessage(`❌ ${friendlyMsg}. O pagamento foi recusado. Redirecionando para seus pedidos...`);
            setShowValidationAlert(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });

            // Redirect and clear cart on failure because order was already created at line 1002
            if (onCheckoutSuccess) {
              setTimeout(() => {
                onCheckoutSuccess(true, 'orders');
              }, 4000);
            }
            releaseLock();
          }
        } catch (err: any) {
          console.error('[MP] Major process error:', err);
          const msg = err.message || 'Erro inesperado ao processar pagamento.';
          setErrorMessage(`❌ ${msg}. Redirecionando para acompanhamento...`);
          setShowValidationAlert(true);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          sessionStorage.removeItem(`sb2b_pay_lock_global`);

          // Redirect on major error too if order was already created
          if (onCheckoutSuccess) {
            setTimeout(() => {
              onCheckoutSuccess(true, 'orders');
            }, 4000);
          }
          releaseLock();
        }
      });
      return;
    }
    if (paymentMethod === PaymentMethod.CARD_PIX || paymentMethod === PaymentMethod.CARD_CARD) {
      const splitMode = paymentMethod;
      console.log('[MP SPLIT] Starting split payment flow:', splitMode, { splitAmount1, splitAmount2 });

      import('../src/services/mercadopago').then(async ({ processSplitPayment }) => {
        try {
          if (!mercadoPago) {
            throw new Error('SDK do Mercado Pago não carregado');
          }

          const cleanCpf = cpf.replace(/\D/g, '');
          const cleanEmail = (payerEmail || currentUser?.email || '').trim().toLowerCase();
          const cleanPhone = (currentUser?.phone || address?.phone || '').replace(/\D/g, '');

          if (!cleanEmail || !cleanEmail.includes('@')) {
            throw new Error('Um e-mail válido é obrigatório para processar o pagamento.');
          }
          if (!isValidCPF(cleanCpf) && !isValidCNPJ(cleanCpf)) {
            throw new Error('Um CPF ou CNPJ válido é obrigatório para processar o pagamento.');
          }

          const resolveRawCardNumber = (cData: typeof cardData, cId: string) => {
            if (cId !== 'new') {
              const saved = savedCards.find(c => c.id === cId);
              if (saved) return saved.cardNumber;
            }
            return cData.number.replace(/\s/g, '');
          };

          const tokenizeCard = async (cData: typeof cardData, cId: string, label: string) => {
            const rawNum = resolveRawCardNumber(cData, cId);
            const pmId = await getPaymentMethodId(rawNum.substring(0, 6));
            const expiryParts = cData.expiry.split('/');
            const expirationMonth = expiryParts[0]?.padStart(2, '0') || '';
            const expirationYear = expiryParts[1] ? `20${expiryParts[1]}` : '';

            const tokenRes = await mercadoPago.createCardToken({
              cardNumber: rawNum,
              cardholderName: cData.name,
              cardExpirationMonth: expirationMonth,
              cardExpirationYear: expirationYear,
              securityCode: cData.cvv,
              identificationType: cleanCpf.length > 11 ? 'CNPJ' : 'CPF',
              identificationNumber: cleanCpf
            });

            if (!tokenRes || !tokenRes.id) {
              throw new Error(`Não foi possível autorizar o ${label}. Verifique os dados.`);
            }
            await new Promise(resolve => setTimeout(resolve, 500));
            return { token: tokenRes.id as string, paymentMethodId: pmId, rawNum };
          };

          let deviceId = '';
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
          if (!deviceId && mercadoPago?.getDeviceFingerprint) {
            try { deviceId = (await mercadoPago.getDeviceFingerprint()) || ''; } catch (_e) { }
          }
          const hiddenInput = document.getElementById('deviceId') as HTMLInputElement | null;
          if (hiddenInput) hiddenInput.value = deviceId;

          const card1Auth = await tokenizeCard(cardData, selectedCardId, 'Cartão 1');
          let card2Auth: { token: string; paymentMethodId: string; rawNum: string } | null = null;
          if (splitMode === PaymentMethod.CARD_CARD) {
            card2Auth = await tokenizeCard(card2Data, selectedCard2Id, 'Cartão 2');
          }

          const nameParts = (cardData.name || currentUser?.name || 'Cliente').trim().split(' ');
          const firstName = nameParts[0];
          const lastName = nameParts.slice(1).join(' ') || ' ';
          const attemptId = `att_${Date.now()}_${Math.random().toString(36).substring(7)}`;

          const splitOrderData: Order = {
            ...orderData,
            paymentMethod: splitMode,
            payment_data: {
              ...(orderData.payment_data || {}),
              splitMode
            }
          };
          await onPlaceOrder(splitOrderData, { silent: true });

          const mpItems = selectedItems.map(item => ({
            id: item.id,
            title: item.name,
            quantity: item.quantity,
            unit_price: item.discountPrice || item.price,
            category_id: 'others',
            description: `${item.selectedVariation || ''} ${item.selectedSize || ''}`.trim() || item.name
          }));

          const splitRes = await processSplitPayment({
            splitMode,
            payment1: {
              type: 'CARD',
              amount: splitAmount1,
              token: card1Auth.token,
              payment_method_id: card1Auth.paymentMethodId,
              installments
            },
            payment2: splitMode === PaymentMethod.CARD_PIX
              ? { type: 'PIX', amount: splitAmount2, payment_method_id: 'pix', installments: 1 }
              : {
                type: 'CARD',
                amount: splitAmount2,
                token: card2Auth!.token,
                payment_method_id: card2Auth!.paymentMethodId,
                installments: installments2
              },
            payerEmail: cleanEmail,
            description: `Pagamento Pedido #${orderId}`,
            identificationType: cleanCpf.length > 11 ? 'CNPJ' : 'CPF',
            identificationNumber: cleanCpf,
            orderId,
            firstName,
            lastName,
            attemptId,
            deviceId,
            items: mpItems,
            address,
            phone: cleanPhone,
            onProgress: setProcessingStage
          });

          if (shouldSaveCard && currentUser && selectedCardId === 'new') {
            try {
              await saveCard({
                userId: currentUser.id,
                lastFour: card1Auth.rawNum.slice(-4),
                brand: card1Auth.paymentMethodId,
                holderName: cardData.name,
                cardNumber: card1Auth.rawNum
              });
            } catch (_e) { }
          }

          if (splitMode === PaymentMethod.CARD_CARD && shouldSaveCard2 && currentUser && selectedCard2Id === 'new' && card2Auth) {
            try {
              await saveCard({
                userId: currentUser.id,
                lastFour: card2Auth.rawNum.slice(-4),
                brand: card2Auth.paymentMethodId,
                holderName: card2Data.name,
                cardNumber: card2Auth.rawNum
              });
            } catch (_e) { }
          }

          if (splitRes?.queuedInBackground) {
            releaseLock();
            sessionStorage.removeItem('sb2b_pay_lock_global');
            setSuccessMessage('✓ Pedido recebido na fila segura! Acompanhe a confirmação em Meus Pedidos.');
            if (onCheckoutSuccess) {
              setTimeout(() => {
                onCheckoutSuccess(true, 'orders');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }, 1800);
            }
            return;
          }

          if (splitMode === PaymentMethod.CARD_PIX) {
            const txData = splitRes.payment2?.point_of_interaction?.transaction_data;
            if (txData?.qr_code && txData?.qr_code_base64) {
              setSplitCardApprovedAmount(splitAmount1);
              setPixData({
                payload: txData.qr_code,
                qrCodeUrl: `data:image/png;base64,${txData.qr_code_base64}`,
                orderId,
                createdAt: new Date().toISOString()
              });
              if (onCheckoutSuccess) onCheckoutSuccess(false);
              releaseLock();
              return;
            }
            throw new Error('QR Code do Pix restante não gerado pelo Mercado Pago.');
          }

          // CARD_CARD
          releaseLock();
          sessionStorage.removeItem('sb2b_pay_lock_global');
          if (splitRes.bothApproved) {
            setPaymentSuccess(true);
            setSuccessMessage('✓ Pagamento nos 2 cartões aprovado! Redirecionando para seus pedidos...');
          } else {
            setSuccessMessage('✓ Pagamento nos 2 cartões em processamento. Redirecionando...');
          }
          if (onCheckoutSuccess) {
            setTimeout(() => {
              onCheckoutSuccess(true, 'orders');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }, 1500);
          }
        } catch (err: any) {
          console.error('[MP SPLIT] Error:', err);
          setErrorMessage(`❌ ${err.message || 'Erro ao processar pagamento dividido.'}`);
          setShowValidationAlert(true);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          sessionStorage.removeItem('sb2b_pay_lock_global');
          releaseLock();
        }
      });
      return;
    }

    if (paymentMethod === PaymentMethod.PIX) {
      console.log('[MP PIX] Starting automated PIX flow');
      import('../src/services/mercadopago').then(async ({ processDirectPayment }) => {
        try {
          // 1. Persist order DEFERRED
          // await onPlaceOrder(orderData, { silent: true });

          // Split name
          const nameParts = (currentUser?.name || 'Cliente').trim().split(' ');
          const firstName = nameParts[0];
          const lastName = nameParts.slice(1).join(' ') || ' ';

          // 1. Pre-save Skeleton Order (Silent)
          await onPlaceOrder(orderData, { silent: true });

          // 2. Process PIX
          const paymentResult = await processDirectPayment(
            null, // No token for PIX
            'pix',
            payerEmail || currentUser?.email || '',
            total,
            `Pedido #${orderData.id}`,
            1,
            cpf.replace(/\D/g, '').length > 11 ? 'CNPJ' : 'CPF',
            cpf,
            orderData.id,
            firstName,
            lastName,
            undefined, // no attemptId
            (window as any).MP_DEVICE_SESSION_ID || '',
            selectedItems.map(item => ({
              id: item.id,
              title: item.name,
              quantity: item.quantity,
              unit_price: item.discountPrice || item.price,
              category_id: 'others',
              description: `${item.selectedVariation || ''} ${item.selectedSize || ''}`.trim() || item.name
            })),
            address,
            (currentUser?.phone || '').replace(/\D/g, ''),
            setProcessingStage
          );

          console.log('[MP PIX] Result:', paymentResult);

          if (paymentResult?.queuedInBackground) {
            releaseLock();
            setSuccessMessage('✓ Pedido recebido na fila! Seu QR Code Pix aparecerá em instantes em Meus Pedidos.');
            if (onCheckoutSuccess) {
              setTimeout(() => {
                onCheckoutSuccess(true, 'orders');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }, 1800);
            }
            return;
          }

          if (paymentResult?.point_of_interaction?.transaction_data) {
            const { qr_code, qr_code_base64 } = paymentResult.point_of_interaction.transaction_data;

            // Atomic Order Creation (PIX)
            const finalOrder: Order = {
              ...orderData,
              status: OrderStatus.PENDING,
              paymentId: String(paymentResult.id || ''),
              paymentStatus: 'processing',
              paymentStatusDetail: 'pending_waiting_transfer',
              payment_data: {
                ...(orderData.payment_data || {}),
                qr_code,
                qr_code_base64,
                transaction_amount: total
              }
            };
            await onPlaceOrder(finalOrder, { silent: true });

            setPixData({
              payload: qr_code,
              qrCodeUrl: `data:image/png;base64,${qr_code_base64}`,
              orderId: finalOrder.id,
              createdAt: new Date().toISOString()
            });

            // CLEAR CART IMMEDIATELY (to prevent duplicates) but DO NOT redirect yet
            if (onCheckoutSuccess) {
              onCheckoutSuccess(false); // false = don't redirect
            }

            releaseLock();
          } else {
            throw new Error('QR Code não gerado pelo Mercado Pago');
          }
        } catch (err: any) {
          console.error('[MP PIX] Major process error:', err);
          setErrorMessage((err.message || 'Erro ao gerar Pix.') + ' Redirecionando para seus pedidos...');
          setShowValidationAlert(true);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          sessionStorage.removeItem(`sb2b_pay_lock_global`);

          if (onCheckoutSuccess) {
            setTimeout(() => {
              onCheckoutSuccess(true, 'orders');
            }, 4000);
          }

          releaseLock();
        }
      }).catch(err => {
        console.error('[MP PIX] Import error:', err);
        releaseLock();
      });
      return;
    }

    // Fluxo padrão (Outros)
    setTimeout(async () => {
      await onPlaceOrder(orderData);
      releaseLock();
    }, 2000);
  };


  // Helper function to identify payment method from card BIN
  const getPaymentMethodId = async (bin: string): Promise<string> => {
    // Try to use Mercado Pago SDK for dynamic detection
    if (mercadoPago) {
      try {
        const paymentMethods = await mercadoPago.getPaymentMethods({ bin });
        if (paymentMethods && paymentMethods.results && paymentMethods.results.length > 0) {
          const methodId = paymentMethods.results[0].id;
          console.log('[MP SDK] Detected payment method:', methodId);
          return methodId;
        }
      } catch (err) {
        console.warn('[MP SDK] Failed to get payment methods, falling back to manual mapping:', err);
      }
    }

    // Manual fallback for common card BIN ranges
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
              onClick={() => onCheckoutSuccess && onCheckoutSuccess()}
              className="bg-green-600 text-white px-8 py-3 rounded-2xl font-black uppercase tracking-widest hover:bg-green-700 transition-all shadow-lg shadow-green-200 mt-4"
            >
              Ver Meus Pedidos
            </button>
          </div>
        </div>
      )}

      {pixData && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white p-8 md:p-12 rounded-[3.5rem] shadow-2xl flex flex-col items-center gap-6 max-w-lg w-full animate-in zoom-in-95 my-auto">
            <div className="w-20 h-20 bg-blue-50 border border-blue-100 rounded-3xl flex items-center justify-center mb-2 shadow-sm">
              <QrCode className="text-blue-600" size={40} />
            </div>
            <div className="text-center space-y-2 w-full">
              <h3 className="text-3xl font-black text-[#002b5c] italic tracking-tight uppercase">Pagamento via Pix</h3>
              <p className="text-slate-500 font-medium text-sm">Abra o aplicativo do seu banco e escaneie o código abaixo para finalizar a compra de forma instantânea.</p>
            </div>

            <div className="bg-slate-50 p-6 rounded-[2rem] border-2 border-dashed border-slate-200 w-full flex flex-col justify-center items-center shadow-inner gap-2">
              <img src={pixData.qrCodeUrl} alt="QR Code Pix" className="w-56 h-56 object-contain" />
              <PixTimer createdAt={pixData.createdAt} />
            </div>

            <div className="w-full space-y-3">
              <p className="text-[10px] font-black uppercase text-slate-400 text-center tracking-widest">Ou copie o código Pix Copia e Cola:</p>
              <div className="flex bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden p-1 shadow-sm">
                <input
                  type="text"
                  readOnly
                  value={pixData.payload}
                  className="flex-1 bg-transparent px-4 text-xs font-mono font-medium text-slate-600 outline-none"
                />
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(pixData.payload);
                    setSuccessMessage("Código Pix copiado com sucesso!");
                  }}
                  className="bg-[#002b5c] text-white p-4 rounded-xl hover:bg-blue-800 transition-colors shadow-md active:scale-95"
                >
                  <Copy size={20} />
                </button>
              </div>
            </div>

            <div className="w-full pt-6 border-t border-slate-100 mt-4">
              <button
                onClick={() => onCheckoutSuccess && onCheckoutSuccess(true, 'orders')}
                className="w-full bg-green-500 text-white px-8 py-4 rounded-2xl font-black uppercase tracking-widest hover:bg-green-600 transition-all shadow-xl shadow-green-900/20 flex justify-center items-center gap-3 text-sm active:scale-95"
              >
                IR PARA MEUS PEDIDOS <ArrowRight size={20} />
              </button>
            </div>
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
      {(errorMessage || successMessage || shippingError) && (
        <div className="mb-8 space-y-3">
          {errorMessage && <Alert type="error" message={errorMessage} />}
          {successMessage && <Alert type="success" message={successMessage} />}
          {shippingError && <Alert type="warning" message={shippingError} />}
        </div>
      )}

      <button onClick={onBack} className="flex items-center gap-2 text-slate-500 hover:text-[#002b5c] font-bold text-sm mb-10 group">
        <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" /> Voltar para a loja
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-8 space-y-8">

          <div className="bg-white rounded-[1.5rem] border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-6 pb-2 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <input
                  type="checkbox"
                  checked={cart.length > 0 && cart.every(i => i.selected !== false)}
                  onChange={(e) => onToggleSelectAll(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#002b5c] focus:ring-[#002b5c]"
                />
                <div className="flex items-center gap-2">
                  <ShoppingBag className="text-[#002b5c]" size={18} />
                  <h3 className="text-lg font-bold text-[#002b5c]">Sua Sacola</h3>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-50 rounded-lg border border-slate-100">
                  <Scale size={12} className="text-blue-600" />
                  <span className="text-[10px] font-bold text-slate-500">{physicalStats.weight.toFixed(2)} kg</span>
                </div>
                <div className="flex items-center gap-1.5 px-2 py-0.5 bg-slate-50 rounded-lg border border-slate-100">
                  <Ruler size={10} className="text-blue-600" />
                  <span className="text-[9px] font-bold text-slate-500">{(physicalStats.volume / 1000).toFixed(1)} L</span>
                </div>
              </div>
            </div>
            <div className="p-4 pt-0 space-y-2">
              {cart.map((item, idx) => (
                <div key={idx} className={`flex items-center gap-4 py-3 border-b border-slate-50 last:border-0 ${item.selected === false ? 'opacity-50' : ''}`}>
                  <input
                    type="checkbox"
                    checked={item.selected !== false}
                    onChange={() => onToggleSelect(item.id, item.selectedSize, item.selectedVariation)}
                    className="w-4 h-4 rounded border-slate-300 text-[#002b5c] focus:ring-[#002b5c]"
                  />
                  <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center p-1.5">
                    <img src={item.images[0]} className="w-full h-full object-contain" />
                  </div>
                  <div className="flex-1">
                    <h4 className="font-bold text-slate-800 text-sm leading-tight pr-6">{item.name}</h4>
                    <div className="flex items-center gap-3">
                      <p className="text-[11px] font-medium text-slate-500">{item.selectedSize ? `Tam: ${item.selectedSize}` : 'Único'} • {item.weight}kg</p>
                      <div className="flex items-center gap-1.5 bg-slate-50 rounded-lg border border-slate-100 px-1.5 py-0.5">
                        <button
                          onClick={() => onUpdateQty(item.id, -1)}
                          className="p-0.5 hover:bg-slate-200 rounded transition-colors text-slate-500"
                        >
                          <Minus size={10} />
                        </button>
                        <span className="text-[9px] font-black text-[#002b5c] w-3 text-center">{item.quantity}</span>
                        <button
                          onClick={() => onUpdateQty(item.id, 1)}
                          className="p-0.5 hover:bg-slate-200 rounded transition-colors text-slate-500"
                        >
                          <Plus size={10} />
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="text-right flex flex-col items-end">
                    {item.discountPrice ? (
                      <>
                        <div className="flex items-center gap-1 justify-end">
                          <span className="text-[10px] font-medium text-slate-400">De:</span>
                          <p className="text-[10px] font-medium text-slate-400 line-through leading-none">R$ {formatCurrency((item.originalPrice || item.price) * item.quantity)}</p>
                        </div>
                        <div className="flex items-center gap-1 justify-end">
                          <span className="text-[10px] font-bold text-emerald-600">Por:</span>
                          <p className="text-sm font-bold text-emerald-600 flex items-center gap-1">
                            R$ {formatCurrency(item.discountPrice * item.quantity)}
                            <Sparkles size={10} className="animate-pulse" />
                          </p>
                        </div>
                      </>
                    ) : (
                      <p className="text-sm font-bold text-slate-900">R$ {formatCurrency(item.price * item.quantity)}</p>
                    )}
                  </div>
                  <button onClick={() => onRemove(item.id, item.selectedSize, item.selectedVariation)} className="p-1.5 text-slate-300 hover:text-red-500 transition-colors"><Trash2 size={16} /></button>
                </div>
              ))}
            </div>
          </div>

          {checkoutStep === 1 && (
            <>
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-2 text-[#002b5c]">
                    <MapPin size={20} />
                    <h3 className="text-base font-bold text-[#002b5c]">Endereço de Entrega</h3>
                  </div>
                  {currentUser && (
                    <button
                      onClick={() => setIsCustomAddress(!isCustomAddress)}
                      className="flex items-center gap-2 text-[9px] font-black uppercase tracking-widest text-blue-600 hover:text-blue-800 transition-colors bg-blue-50 px-3 py-1.5 rounded-lg"
                    >
                      {isCustomAddress ? <UserIcon size={12} /> : <Plus size={12} />}
                      {isCustomAddress ? 'Meu endereço padrão' : 'Outro endereço'}
                    </button>
                  )}
                </div>

                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between ml-1">
                        <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest">CEP de Destino</label>
                      </div>
                      <div className="flex gap-2">
                        <input
                          placeholder="00000-000"
                          value={address.zipCode}
                          onChange={e => setAddress({ ...address, zipCode: e.target.value.replace(/\D/g, '').slice(0, 8) })}
                          className="flex-1 bg-slate-50 border border-slate-100 px-3 py-1.5 font-black text-slate-900 rounded-lg outline-none focus:border-[#002b5c] transition-all text-xs"
                        />
                        <button
                          onClick={handleCalculateShipping}
                          disabled={isSearching || cart.length === 0}
                          className="bg-[#002b5c] text-white px-4 rounded-lg font-black text-[10px] uppercase tracking-widest hover:brightness-110 transition-all flex items-center justify-center gap-2 shadow-sm min-w-[100px] disabled:opacity-50 h-9"
                        >
                          {isSearching ? <Loader2 className="animate-spin" size={14} /> : 'CALCULAR'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {!isCustomAddress && currentUser && (
                    <div className="bg-slate-50/50 border border-slate-100 p-4 rounded-xl flex items-center justify-between group">
                      <div className="space-y-0.5">
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Endereço de Entrega</p>
                        <p className="text-xs font-bold text-slate-700">
                          {address.street}, {address.number} {address.complement ? ` - ${address.complement}` : ''}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {address.neighborhood} • {address.city}/{address.state} • {address.zipCode}
                        </p>
                      </div>
                      <button
                        onClick={() => setIsCustomAddress(true)}
                        className="p-2 text-[#002b5c] hover:bg-white rounded-lg transition-all shadow-sm flex items-center gap-1.5"
                      >
                        <Edit size={14} />
                        <span className="text-[9px] font-black uppercase tracking-widest">ALTERAR</span>
                      </button>
                    </div>
                  )}

                  {(isCustomAddress || !currentUser) && (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2 animate-in slide-in-from-top-2">
                      <div className="md:col-span-9 space-y-1">
                        <label className="text-[8px] font-black uppercase text-slate-400 ml-1">Rua / Logradouro</label>
                        <input value={address.street} onChange={e => setAddress({ ...address, street: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-1.5 rounded-lg font-bold text-xs" />
                      </div>
                      <div className="md:col-span-3 space-y-1">
                        <label className="text-[8px] font-black uppercase text-slate-400 ml-1">Número</label>
                        <input value={address.number} onChange={e => setAddress({ ...address, number: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-1.5 rounded-lg font-bold text-xs" />
                      </div>
                      <div className="md:col-span-12 space-y-1">
                        <label className="text-[8px] font-black uppercase text-slate-400 ml-1">Complemento (Opcional)</label>
                        <input value={address.complement} onChange={e => setAddress({ ...address, complement: e.target.value })} placeholder="Apto, Bloco, etc." className="w-full bg-slate-50 border border-slate-100 px-3 py-1.5 rounded-lg font-bold text-xs" />
                      </div>
                      <div className="md:col-span-12 grid grid-cols-1 md:grid-cols-12 gap-2">
                        <div className="md:col-span-5 space-y-1">
                          <label className="text-[8px] font-black uppercase text-slate-400 ml-1">Bairro</label>
                          <input value={address.neighborhood} onChange={e => setAddress({ ...address, neighborhood: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-1.5 rounded-lg font-bold text-xs" />
                        </div>
                        <div className="md:col-span-5 space-y-1">
                          <label className="text-[8px] font-black uppercase text-slate-400 ml-1">Cidade</label>
                          <input value={address.city} onChange={e => setAddress({ ...address, city: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-1.5 rounded-lg font-bold text-xs" />
                        </div>
                        <div className="md:col-span-2 space-y-1">
                          <label className="text-[8px] font-black uppercase text-slate-400 ml-1">UF</label>
                          <input maxLength={2} value={address.state} onChange={e => setAddress({ ...address, state: e.target.value.toUpperCase() })} className="w-full bg-slate-50 border border-slate-100 px-3 py-1.5 rounded-lg font-black text-center text-xs" />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* CPF e Email automatizados do cadastro */}

                  {shippingOptions.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-4 animate-in fade-in">
                      {shippingOptions.map((opt) => (
                        <button
                          key={opt.id}
                          onClick={() => setSelectedShipping(opt)}
                          className={`flex items-center justify-between p-3.5 rounded-xl border-2 transition-all group ${selectedShipping?.id === opt.id ? 'border-[#002b5c] bg-blue-50/30' : 'border-slate-100 bg-white hover:border-slate-200'}`}
                        >
                          <div className="text-left">
                            <p className="text-[10px] font-black text-slate-900 uppercase tracking-widest leading-tight">{opt.company} {opt.name}</p>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <Clock size={8} className="text-slate-400" />
                              <p className="text-[9px] font-bold text-slate-400 italic">Chega em {opt.days} dias úteis</p>
                            </div>
                          </div>
                          <span className="text-base font-black text-[#002b5c] italic">R$ {formatCurrency(opt.price)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {selectedShipping && (
                <div className="flex justify-end mt-4">
                  <button
                    onClick={() => { setCheckoutStep(2); window.scrollTo(0, 0); }}
                    className="bg-[#05a31a] hover:bg-[#048815] text-white px-8 py-4 rounded-full font-black text-sm uppercase tracking-wider transition-all shadow-lg hover:shadow-xl flex items-center justify-center gap-2"
                  >
                    Continuar para Pagamento <ArrowRight size={18} />
                  </button>
                </div>
              )}
            </>
          )}

          {checkoutStep === 2 && (
            <>
              <div className="flex items-center gap-2 mb-6 cursor-pointer" onClick={() => { setCheckoutStep(1); window.scrollTo(0, 0); }}>
                <ArrowLeft size={16} className="text-slate-400" />
                <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest hover:text-[#002b5c]">Voltar para Frete</span>
              </div>

              {selectedShipping || pixData ? (
                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4 animate-in fade-in slide-in-from-top-4">
                  <div className="flex items-center gap-2 text-[#002b5c]">
                    <ShieldCheck size={20} />
                    <h3 className="text-base font-bold text-[#002b5c]">Pagamento</h3>
                  </div>

                  {availableBalance > 0 && (
                    <div className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col gap-2 ${useCommissionBalance ? 'border-emerald-500 bg-emerald-50/30' : 'border-slate-100 bg-white hover:border-slate-200'}`} onClick={() => setUseCommissionBalance(!useCommissionBalance)}>
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-3">
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${useCommissionBalance ? 'bg-emerald-500 text-white shadow-md' : 'bg-slate-100 text-slate-400'}`}>
                            <Wallet size={18} />
                          </div>
                          <div>
                            <p className={`font-black text-[10px] uppercase tracking-tight leading-none ${useCommissionBalance ? 'text-emerald-700' : 'text-slate-700'}`}>Usar Saldo</p>
                            <p className="text-[9px] font-bold text-slate-400 mt-1 leading-none">Disponível: R$ {formatCurrency(availableBalance)}</p>
                          </div>
                        </div>
                        <div className={`w-10 h-5 rounded-full flex items-center px-1 transition-colors ${useCommissionBalance ? 'bg-emerald-500' : 'bg-slate-200'}`}>
                          <div className={`w-3 h-3 bg-white rounded-full shadow-sm transition-transform ${useCommissionBalance ? 'translate-x-5' : 'translate-x-0'}`} />
                        </div>
                      </div>
                      {useCommissionBalance && (
                        <p className="text-[10px] text-emerald-600 font-bold ml-11 leading-none">
                          (-) Abatimento de R$ {formatCurrency(usedBalance)} no pedido
                        </p>
                      )}
                    </div>
                  )}

                  {total > 0 && (
                    <>
                      {availableBalance > 0 && useCommissionBalance && (
                        <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest mt-2 ml-1">Completar o restante via:</p>
                      )}
                      <div className="grid grid-cols-2 gap-3">
                        {[
                          { type: PaymentMethod.MERCADO_PAGO, icon: <CreditCard size={18} />, label: 'Cartão', sub: 'Crédito', requiresMinSplit: false },
                          { type: PaymentMethod.PIX, icon: <Zap size={18} />, label: 'Pix', sub: 'Imediato', requiresMinSplit: false },
                          { type: PaymentMethod.CARD_PIX, icon: <CreditCard size={18} />, label: 'Cartão + Pix', sub: total < 10 ? 'Mín. R$ 10,00' : 'Dividido', requiresMinSplit: true },
                          { type: PaymentMethod.CARD_CARD, icon: <CreditCard size={18} />, label: '2 Cartões', sub: total < 10 ? 'Mín. R$ 10,00' : 'Dividido', requiresMinSplit: true },
                        ].map((m) => {
                          const isDisabled = Boolean(m.requiresMinSplit && total < 10);
                          return (
                          <button
                            key={m.type}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => {
                              if (isDisabled) return;
                              setPaymentMethod(m.type as any);
                              setTwoCardStep(1);
                              if (showValidationAlert) setShowValidationAlert(false);
                            }}
                            title={isDisabled ? 'Pedido mínimo de R$ 10,00 para dividir o pagamento (R$ 5,00 por forma).' : undefined}
                            className={`flex items-center gap-2.5 p-3 rounded-xl border-2 transition-all text-left ${
                              isDisabled
                                ? 'border-slate-100 bg-slate-50 opacity-50 cursor-not-allowed'
                                : paymentMethod === m.type
                                  ? 'border-[#002b5c] bg-blue-50/30'
                                  : 'border-slate-100 bg-white hover:border-slate-200'
                            }`}
                          >
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${paymentMethod === m.type && !isDisabled ? 'bg-[#002b5c] text-white shadow-md' : 'bg-slate-50 text-slate-400'}`}>{m.icon}</div>
                            <div className="min-w-0">
                              <p className="font-black text-[10px] text-slate-900 uppercase tracking-tight leading-none truncate">{m.label}</p>
                              <p className="text-[8px] font-bold text-slate-400 mt-1 leading-none truncate">{m.sub}</p>
                            </div>
                          </button>
                          );
                        })}
                      </div>

                      {isSplitPayment && !pixData && (
                        <div className="bg-blue-50/40 border border-blue-100 rounded-xl p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[10px] font-black uppercase text-[#002b5c] tracking-widest">
                              Divisão do Pagamento (Total: R$ {formatCurrency(total)})
                            </p>
                            <button
                              type="button"
                              onClick={() => setSplitAmount1Str((total / 2).toFixed(2).replace('.', ','))}
                              className="text-[9px] font-black uppercase tracking-wider text-blue-600 hover:text-blue-800 bg-white border border-blue-200 px-2.5 py-1 rounded-lg shrink-0"
                            >
                              Dividir 50% / 50%
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-[9px] font-black uppercase text-slate-500 tracking-widest ml-1">
                                Valor no Cartão 1 (mín. R$ 5,00)
                              </label>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={splitAmount1Str}
                                onChange={e => setSplitAmount1Str(e.target.value.replace(/[^0-9.,]/g, ''))}
                                placeholder="0,00"
                                className={`w-full bg-white border px-3.5 py-2 rounded-xl font-black text-sm outline-none ${
                                  splitAmount1 < 5 || splitAmount2 < 5
                                    ? 'border-red-400 text-red-600 focus:border-red-500'
                                    : 'border-slate-200 text-[#002b5c] focus:border-[#002b5c]'
                                }`}
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[9px] font-black uppercase text-slate-500 tracking-widest ml-1">
                                {paymentMethod === PaymentMethod.CARD_PIX ? 'Valor no Pix (mín. R$ 5,00)' : 'Valor no Cartão 2 (mín. R$ 5,00)'}
                              </label>
                              <div className={`w-full border px-3.5 py-2 rounded-xl font-black text-sm tabular-nums ${
                                splitAmount2 < 5 ? 'bg-red-50 border-red-300 text-red-600' : 'bg-slate-100 border-slate-200 text-slate-700'
                              }`}>
                                R$ {formatCurrency(splitAmount2)}
                              </div>
                            </div>
                          </div>
                          {(splitAmount1 < 5 || splitAmount2 < 5) && (
                            <p className="text-[11px] font-bold text-red-600 flex items-center gap-1.5">
                              <AlertCircle size={13} className="shrink-0" />
                              Cada forma de pagamento deve ter no mínimo R$ 5,00.
                            </p>
                          )}
                          {paymentMethod === PaymentMethod.CARD_PIX && (
                            <p className="text-[10px] font-semibold text-slate-500 leading-relaxed">
                              O Cartão 1 é autorizado primeiro e o QR Code do Pix é gerado em seguida. Caso o Pix não seja pago em até 60 minutos, o valor do Cartão 1 é estornado automaticamente.
                            </p>
                          )}
                        </div>
                      )}
                    </>
                  )}

                  {paymentMethod === PaymentMethod.CARD_CARD && total > 0 && twoCardStep === 2 && (
                    <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[9px] font-black uppercase text-emerald-700 tracking-widest">✓ Cartão 1 Preenchido</p>
                        <p className="text-xs font-bold text-slate-700 truncate">
                          {selectedCardId !== 'new'
                            ? `Final ${savedCards.find(c => c.id === selectedCardId)?.lastFour || '****'}`
                            : `Final ${cardData.number.replace(/\s/g, '').slice(-4) || '****'}`} • R$ {formatCurrency(splitAmount1)} • {installments}x
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTwoCardStep(1)}
                        className="text-[10px] font-black uppercase tracking-wider text-[#002b5c] bg-white border border-slate-200 hover:border-[#002b5c] px-3 py-1.5 rounded-lg shrink-0 transition-all"
                      >
                        Alterar
                      </button>
                    </div>
                  )}

                  {isCardPayment && total > 0 && !(paymentMethod === PaymentMethod.CARD_PIX && pixData) && (paymentMethod !== PaymentMethod.CARD_CARD || twoCardStep === 1) && (
                    <div className="bg-slate-50/50 border border-slate-100 p-5 rounded-xl space-y-4 animate-in zoom-in-95">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <div className="flex items-center gap-2">
                          <CardIcon className="text-[#002b5c]" size={16} />
                          <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest">
                            {isSplitPayment ? `Cartão 1 — R$ ${formatCurrency(splitAmount1)}` : 'Cartão'}
                          </p>
                        </div>
                      </div>
                      <div className="md:col-span-2 space-y-2">
                        <div className="flex flex-col gap-1">
                          <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-1">Cartão para Pagamento</label>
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
                            className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl font-black text-[#002b5c] outline-none focus:border-[#002b5c] transition-all text-xs"
                          >
                            <option value="new">Novo cartão</option>
                            {savedCards.map(c => (
                              <option key={c.id} value={c.id}>{c.brand} final {c.lastFour}</option>
                            ))}
                          </select>
                        </div>

                        {selectedCardId === 'new' && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 animate-in slide-in-from-top-2">
                            <div className="md:col-span-2 space-y-1">
                              <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-1">Número do Cartão</label>
                              <input
                                placeholder="0000 0000 0000 0000"
                                value={cardData.number}
                                onChange={e => {
                                  const raw = e.target.value.replace(/\D/g, '').slice(0, 16);
                                  const formatted = raw.replace(/(\d{4})(?=\d)/g, '$1 ');
                                  setCardData({ ...cardData, number: formatted });
                                }}
                                className="w-full bg-white border border-slate-200 px-4 py-2 rounded-lg font-black text-[#002b5c] outline-none focus:border-[#002b5c] transition-all text-xs tracking-widest"
                                inputMode="numeric"
                                maxLength={19}
                              />
                            </div>

                            <div className="md:col-span-2 space-y-1">
                              <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-1">Nome no Cartão</label>
                              <input
                                placeholder="Como impresso no cartão"
                                value={cardData.name}
                                onChange={e => setCardData({ ...cardData, name: e.target.value.toUpperCase() })}
                                className="w-full bg-white border border-slate-200 px-4 py-2 rounded-lg font-black text-[#002b5c] outline-none focus:border-[#002b5c] transition-all text-xs"
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-2 md:col-span-2">
                              <div className="space-y-1">
                                <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-1">Validade</label>
                                <input
                                  placeholder="MM/AA"
                                  value={cardData.expiry}
                                  onChange={e => {
                                    const raw = e.target.value.replace(/\D/g, '').slice(0, 4);
                                    const formatted = raw.length > 2 ? raw.slice(0, 2) + '/' + raw.slice(2) : raw;
                                    setCardData({ ...cardData, expiry: formatted });
                                  }}
                                  className="w-full bg-white border border-slate-200 px-4 py-2 rounded-lg font-black text-[#002b5c] outline-none focus:border-[#002b5c] transition-all text-xs"
                                  inputMode="numeric"
                                  maxLength={5}
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest ml-1">CVV</label>
                                <input
                                  placeholder="000"
                                  value={cardData.cvv}
                                  onChange={e => setCardData({ ...cardData, cvv: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                                  className="w-full bg-white border border-slate-200 px-4 py-2 rounded-lg font-black text-[#002b5c] outline-none focus:border-[#002b5c] transition-all text-xs"
                                  inputMode="numeric"
                                  maxLength={4}
                                  type="password"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="md:col-span-2 space-y-2">
                          <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Parcelas</label>
                          <select
                            value={installments}
                            onChange={e => setInstallments(Number(e.target.value))}
                            disabled={isFetchingInstallments}
                            className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl font-black text-[#002b5c] outline-none focus:border-[#002b5c] transition-all text-sm disabled:opacity-50"
                          >
                            {installmentOptions.length > 0 ? (
                              installmentOptions.map(opt => (
                                <option key={opt.installments} value={opt.installments}>
                                  {opt.recommended_message}
                                </option>
                              ))
                            ) : (
                              [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(i => (
                                <option key={i} value={i}>
                                  {i}x de R$ {formatCurrency((isSplitPayment ? splitAmount1 : total) / i)} {i === 1 ? '(à vista)' : ''}
                                </option>
                              ))
                            )}
                          </select>
                          {isFetchingInstallments && (
                            <div className="flex items-center gap-2 mt-1 ml-1">
                              <Loader2 size={10} className="animate-spin text-blue-500" />
                              <span className="text-[8px] font-bold text-slate-400 uppercase italic">Calculando taxas...</span>
                            </div>
                          )}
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

                      {paymentMethod === PaymentMethod.CARD_CARD && twoCardStep === 1 && (
                        <div className="pt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              if (splitAmount1 < 5 || splitAmount2 < 5) {
                                setErrorMessage('Cada cartão deve ter no mínimo R$ 5,00.');
                                setShowValidationAlert(true);
                                return;
                              }
                              const isCard1Ready =
                                selectedCardId !== 'new' ||
                                (cardData.number.replace(/\s/g, '').length >= 13 &&
                                  cardData.name.trim().length > 0 &&
                                  cardData.expiry.length === 5 &&
                                  cardData.cvv.length >= 3);
                              if (!isCard1Ready) {
                                setErrorMessage('Preencha todos os dados do Cartão 1 antes de continuar para o Cartão 2.');
                                setShowValidationAlert(true);
                                return;
                              }
                              setErrorMessage(null);
                              setShowValidationAlert(false);
                              setTwoCardStep(2);
                            }}
                            className="w-full sm:w-auto bg-[#002b5c] hover:brightness-110 text-white px-6 py-3 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm"
                          >
                            Continuar para o Cartão 2 <ArrowRight size={15} />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {paymentMethod === PaymentMethod.CARD_CARD && total > 0 && twoCardStep === 2 && (
                    <div className="bg-slate-50/50 border border-slate-100 p-5 rounded-xl space-y-4 animate-in zoom-in-95">
                      <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                        <CardIcon className="text-[#002b5c]" size={16} />
                        <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest">
                          Cartão 2 — R$ {formatCurrency(splitAmount2)}
                        </p>
                      </div>
                      <div className="space-y-2">
                        <div className="flex flex-col gap-1">
                          <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-1">Cartão 2 para Pagamento</label>
                          <select
                            value={selectedCard2Id}
                            onChange={e => {
                              setSelectedCard2Id(e.target.value);
                              if (e.target.value !== 'new') {
                                const card = savedCards.find(c => c.id === e.target.value);
                                if (card) {
                                  setCard2Data({
                                    number: '**** **** **** ' + card.lastFour,
                                    name: card.holderName,
                                    expiry: card.expiry,
                                    cvv: ''
                                  });
                                }
                              } else {
                                setCard2Data({ number: '', name: '', expiry: '', cvv: '' });
                              }
                            }}
                            className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl font-black text-[#002b5c] outline-none focus:border-[#002b5c] transition-all text-xs"
                          >
                            <option value="new">Novo cartão</option>
                            {savedCards.map(c => (
                              <option key={c.id} value={c.id}>{c.brand} final {c.lastFour}</option>
                            ))}
                          </select>
                        </div>

                        {selectedCard2Id === 'new' && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 animate-in slide-in-from-top-2">
                            <div className="md:col-span-2 space-y-1">
                              <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-1">Número do Cartão 2</label>
                              <input
                                placeholder="0000 0000 0000 0000"
                                value={card2Data.number}
                                onChange={e => {
                                  const raw = e.target.value.replace(/\D/g, '').slice(0, 16);
                                  const formatted = raw.replace(/(\d{4})(?=\d)/g, '$1 ');
                                  setCard2Data({ ...card2Data, number: formatted });
                                }}
                                className={`w-full bg-white border px-4 py-2 rounded-lg font-black outline-none transition-all text-xs tracking-widest ${isSameTwoCards ? 'border-red-400 text-red-600 focus:border-red-500' : 'border-slate-200 text-[#002b5c] focus:border-[#002b5c]'}`}
                                inputMode="numeric"
                                maxLength={19}
                              />
                            </div>

                            <div className="md:col-span-2 space-y-1">
                              <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-1">Nome no Cartão 2</label>
                              <input
                                placeholder="Como impresso no cartão"
                                value={card2Data.name}
                                onChange={e => setCard2Data({ ...card2Data, name: e.target.value.toUpperCase() })}
                                className="w-full bg-white border border-slate-200 px-4 py-2 rounded-lg font-black text-[#002b5c] outline-none focus:border-[#002b5c] transition-all text-xs"
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-2 md:col-span-2">
                              <div className="space-y-1">
                                <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-1">Validade</label>
                                <input
                                  placeholder="MM/AA"
                                  value={card2Data.expiry}
                                  onChange={e => {
                                    const raw = e.target.value.replace(/\D/g, '').slice(0, 4);
                                    const formatted = raw.length > 2 ? raw.slice(0, 2) + '/' + raw.slice(2) : raw;
                                    setCard2Data({ ...card2Data, expiry: formatted });
                                  }}
                                  className="w-full bg-white border border-slate-200 px-4 py-2 rounded-lg font-black text-[#002b5c] outline-none focus:border-[#002b5c] transition-all text-xs"
                                  inputMode="numeric"
                                  maxLength={5}
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest ml-1">CVV</label>
                                <input
                                  placeholder="000"
                                  value={card2Data.cvv}
                                  onChange={e => setCard2Data({ ...card2Data, cvv: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                                  className="w-full bg-white border border-slate-200 px-4 py-2 rounded-lg font-black text-[#002b5c] outline-none focus:border-[#002b5c] transition-all text-xs"
                                  inputMode="numeric"
                                  maxLength={4}
                                  type="password"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        {isSameTwoCards && (
                          <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-xs font-bold">
                            <AlertCircle size={15} className="shrink-0" />
                            <span>Você informou o mesmo cartão do Cartão 1. Utilize um segundo cartão diferente.</span>
                          </div>
                        )}

                        <div className="space-y-2">
                          <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Parcelas (Cartão 2)</label>
                          <select
                            value={installments2}
                            onChange={e => setInstallments2(Number(e.target.value))}
                            disabled={isFetchingInstallments2}
                            className="w-full bg-white border border-slate-200 px-4 py-2.5 rounded-xl font-black text-[#002b5c] outline-none focus:border-[#002b5c] transition-all text-sm disabled:opacity-50"
                          >
                            {installment2Options.length > 0 ? (
                              installment2Options.map(opt => (
                                <option key={opt.installments} value={opt.installments}>
                                  {opt.recommended_message}
                                </option>
                              ))
                            ) : (
                              [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(i => (
                                <option key={i} value={i}>
                                  {i}x de R$ {formatCurrency(splitAmount2 / i)} {i === 1 ? '(à vista)' : ''}
                                </option>
                              ))
                            )}
                          </select>
                        </div>

                        {selectedCard2Id === 'new' && currentUser && (
                          <div className="flex items-center gap-2 px-2">
                            <input
                              type="checkbox"
                              id="saveCard2"
                              checked={shouldSaveCard2}
                              onChange={e => setShouldSaveCard2(e.target.checked)}
                              className="w-4 h-4 rounded text-[#002b5c]"
                            />
                            <label htmlFor="saveCard2" className="text-[10px] font-black text-slate-400 uppercase tracking-widest cursor-pointer">Salvar este cartão para a próxima compra</label>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {(paymentMethod === PaymentMethod.PIX || paymentMethod === PaymentMethod.CARD_PIX) && (
                    <div className="bg-slate-50/50 border border-slate-100 p-10 rounded-[2.5rem] space-y-8 animate-in zoom-in-95">
                      <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                        <Zap className="text-[#002b5c]" size={20} />
                        <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">
                          {paymentMethod === PaymentMethod.CARD_PIX ? `Pix Restante — R$ ${formatCurrency(splitAmount2)}` : 'Pagar com Pix'}
                        </p>
                      </div>
                      {pixData ? (
                        <div className="flex flex-col items-center justify-center gap-4">
                          {splitCardApprovedAmount !== null && (
                            <div className="w-full max-w-md bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-2.5 text-xs font-bold text-center">
                              ✓ Cartão aprovado (R$ {formatCurrency(splitCardApprovedAmount)}). Pague o Pix restante de R$ {formatCurrency(splitAmount2)} abaixo para confirmar o pedido.
                            </div>
                          )}
                          <img src={pixData.qrCodeUrl} alt="QR Code Pix" className="w-48 h-48 border border-slate-200 rounded-xl p-2" />
                          <PixTimer createdAt={pixData.createdAt} />
                          <p className="text-sm font-black text-slate-700 text-center mt-2">Escaneie o QR Code acima com o aplicativo do seu banco.</p>
                          <button
                            onClick={() => { navigator.clipboard.writeText(pixData.payload); setSuccessMessage('Código Pix copiado!'); }}
                            className="flex items-center gap-2 bg-[#002b5c] text-white px-6 py-3 rounded-xl font-black text-[11px] uppercase tracking-widest hover:brightness-110 transition-all"
                          >
                            <Copy size={16} /> COPIAR CÓDIGO PIX
                          </button>
                          <p className="text-xs text-slate-500 text-center">O pedido será confirmado automaticamente após a identificação do pagamento.</p>
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-center mt-2">
                            Este código expira em 60 minutos{splitCardApprovedAmount !== null ? ' • Caso expire, o Cartão 1 é estornado automaticamente' : ''}
                          </p>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-4 py-6">
                          <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center text-[#002b5c] shadow-sm border border-slate-100">
                            <Zap size={32} />
                          </div>
                          <p className="text-sm font-black text-slate-700 text-center">Pagamento instantâneo via Pix</p>
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight text-center max-w-xs">Clique em "Confirmar Pedido" abaixo para gerar o QR Code de pagamento via Mercado Pago.</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-slate-50 border-2 border-dashed border-slate-200 p-12 rounded-[2rem] flex flex-col items-center justify-center text-center gap-4 group">
                  <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center text-slate-300 shadow-sm border border-slate-100 group-hover:text-blue-500 group-hover:border-blue-200 transition-all">
                    <Truck size={32} />
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-slate-400 uppercase tracking-widest">Aguardando Frete</h4>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight mt-1">Calcule e selecione uma opção de entrega para liberar as formas de pagamento.</p>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="lg:col-span-4">
          <div className="bg-[#050b1d] rounded-[1.5rem] p-6 text-white shadow-xl space-y-6 sticky top-24 border border-white/5">
            <div className="flex items-center gap-2">
              <ReceiptText className="text-blue-400" size={20} />
              <h3 className="text-lg font-bold text-white">Resumo</h3>
            </div>

            {currentTier && (
              <div className="bg-gradient-to-r from-emerald-500/20 to-teal-500/20 border border-emerald-500/30 p-4 rounded-xl -mx-2 my-4">
                <div className="flex items-center gap-2 mb-2">
                  <Sparkles className="text-emerald-400" size={16} />
                  <span className="text-emerald-400 font-bold text-sm">Parabéns!</span>
                </div>
                <p className="text-emerald-300 text-xs">{currentTier.message}</p>
                <div className="mt-3 text-[11px] bg-emerald-500/20 text-emerald-300 py-1.5 px-3 rounded-lg font-semibold inline-flex items-center gap-2 border border-emerald-500/20">
                  <span className="text-emerald-400">🎁 Brinde:</span>
                  {currentTier.giftDescription}
                </div>
              </div>
            )}

            <div className="space-y-4 text-[11px] font-bold tracking-wider text-slate-400">
              <div className="flex justify-between items-center">
                <span>Subtotal Real</span>
                <span className="text-white text-sm">R$ {formatCurrency(realSubtotal)}</span>
              </div>
              {affiliateSavings > 0 && (
                <div className="flex justify-between items-center text-emerald-400">
                  <div className="flex items-center gap-2">
                    <Sparkles size={12} />
                    <span>Desconto {currentUser?.role === 'MANAGER' ? 'Gestor' : 'Afiliado'}</span>
                  </div>
                  <span className="text-sm">- R$ {formatCurrency(affiliateSavings)}</span>
                </div>
              )}
              <div className="flex justify-between items-center">
                <span>Entrega (Super Frete)</span>
                <span className={`text-sm ${selectedShipping ? 'text-white' : 'text-orange-400 animate-pulse'}`}>
                  {selectedShipping ? `R$ ${formatCurrency(selectedShipping.price)}` : 'A calcular'}
                </span>
              </div>
              {appliedCoupon && (
                <div className="flex justify-between items-center text-blue-400">
                  <div className="flex items-center gap-2">
                    <span>Cupom ({appliedCoupon.code})</span>
                    <button onClick={() => setAppliedCoupon(null)} className="hover:text-red-400 transition-colors">
                      <X size={12} />
                    </button>
                  </div>
                  <span className="text-sm">- R$ {formatCurrency(discountAmount)}</span>
                </div>
              )}
              {usedBalance > 0 && (
                <div className="flex justify-between items-center text-emerald-400">
                  <div className="flex items-center gap-2">
                    <Wallet size={12} />
                    <span>Saldo Comissões</span>
                  </div>
                  <span className="text-sm">- R$ {formatCurrency(usedBalance)}</span>
                </div>
              )}
              {isSplitPayment && total >= 10 && (
                <div className="pt-2 border-t border-white/10 space-y-1.5 text-[10px]">
                  <p className="text-blue-300 font-black uppercase tracking-widest">
                    {paymentMethod === PaymentMethod.CARD_PIX ? 'Divisão: Cartão + Pix' : 'Divisão: 2 Cartões'}
                  </p>
                  <div className="flex justify-between items-center text-slate-300">
                    <span>Cartão 1 ({installments}x)</span>
                    <span className="font-bold text-white">R$ {formatCurrency(splitAmount1)}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-300">
                    <span>{paymentMethod === PaymentMethod.CARD_PIX ? 'Pix (à vista)' : `Cartão 2 (${installments2}x)`}</span>
                    <span className="font-bold text-white">R$ {formatCurrency(splitAmount2)}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3 pt-6 border-t border-white/10">
              <p className="text-[10px] font-bold text-slate-400 tracking-wider ml-1">Cupom de Desconto</p>
              <div className="flex gap-2">
                <input
                  placeholder="Insira seu cupom"
                  value={couponInput}
                  onChange={e => setCouponInput(e.target.value.toUpperCase())}
                  className="flex-1 bg-white/5 border border-white/10 px-4 py-3 rounded-xl font-semibold text-xs outline-none focus:border-blue-400 transition-all text-white placeholder:text-slate-600"
                />
                <button
                  onClick={handleApplyCoupon}
                  className="bg-blue-600 hover:bg-blue-500 text-white px-5 rounded-xl font-bold text-xs transition-all"
                >
                  Aplicar
                </button>
              </div>
            </div>
            <div className="border-t border-white/10 pt-4 flex justify-between items-end">
              <div>
                <p className="text-xs font-bold text-slate-400 mb-0.5">Total a Pagar</p>
                <p className="text-3xl font-bold tracking-tighter text-white leading-none">R$ {formatCurrency(totalWithInterest)}</p>
                {totalWithInterest > total && (
                  <p className="text-[10px] font-semibold text-blue-400 mt-1">Incluindo taxas de parcelamento</p>
                )}
              </div>
              {(affiliateSavings + discountAmount + usedBalance) > 0 && (
                <div className="text-right">
                  <p className="text-xs font-bold text-emerald-400 mb-0.5">Economia</p>
                  <p className="text-lg font-bold text-emerald-400 leading-none">R$ {formatCurrency(affiliateSavings + discountAmount + usedBalance)}</p>
                </div>
              )}
            </div>

            {!currentUser && (
              <div className="bg-orange-500/10 border border-orange-500/20 p-4 rounded-xl mb-4 text-center">
                <p className="text-orange-400 text-xs font-semibold mb-3">
                  Atenção: É necessário estar logado para realizar o pedido.
                </p>
                <button
                  onClick={onRequireLogin}
                  className="bg-orange-500 hover:bg-orange-600 text-white px-6 py-2.5 rounded-lg text-xs font-bold transition-all shadow-lg shadow-orange-900/40"
                >
                  Fazer Login / Cadastrar
                </button>
              </div>
            )}

            {currentUser ? (
              <button
                disabled={isProcessing || cart.length === 0 || !selectedShipping}
                onClick={handleCheckout}
                className={`w-full py-3 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-lg ${isProcessing
                  ? 'bg-slate-600 text-slate-300 cursor-not-allowed opacity-80'
                  : validationErrors.length > 0
                    ? 'bg-slate-800 text-slate-400 cursor-not-allowed'
                    : 'bg-[#002b5c] hover:bg-blue-600 text-white shadow-blue-900/40 active:scale-95'
                  }`}
              >
                {isProcessing ? (
                  <><Loader2 size={14} className="animate-spin" /> {processingStage || 'Processando...'}</>
                ) : (
                  <>Fechar Pedido <ArrowRight size={14} /></>
                )}
              </button>
            ) : (
              <button
                onClick={onRequireLogin}
                className="w-full py-3 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-lg bg-orange-600 hover:bg-orange-500 text-white shadow-orange-900/40 active:scale-95"
              >
                Faça login para finalizar <Lock size={14} />
              </button>
            )}

            <button
              onClick={onBack}
              disabled={isProcessing}
              className="w-full py-2.5 rounded-lg flex items-center justify-center gap-2 border border-blue-400/10 text-blue-400/60 hover:bg-blue-400/5 transition-all text-xs font-bold"
            >
              <ShoppingBag size={14} /> Continuar comprando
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
      {/* Hidden form for Mercado Pago security.js fingerprinting (DO NOT REMOVE) */}
      <form id="mercadopago-fraud-form" style={{ display: 'none' }}>
        <input type="hidden" name="deviceId" id="deviceId" value={(window as any).MP_DEVICE_SESSION_ID || ''} />
      </form>
    </div >
  );
};

export default CheckoutView;
