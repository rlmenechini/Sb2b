import React, { useState, useMemo, useEffect, Suspense, lazy } from 'react';
import { Search, Package, MapPin, Truck, ChevronDown, CheckCircle, Clock, User as UserIcon, Tag, CreditCard, ExternalLink, X, RotateCcw, AlertTriangle, Filter, Settings, FileText, Upload, Calendar, RefreshCcw, RefreshCw, Copy, Check, Info, Share2, Layers, DollarSign, Wallet, Shield, Mail, Phone, ExternalLink as ExternalLinkIcon, Link as LinkIcon, Download, DownloadCloud, Box, Hash, MoreVertical, Archive, ArchiveRestore, HelpCircle, TrendingUp, Zap, Printer, Receipt, ArrowRight, ArrowLeft, Ban } from 'lucide-react';
import { supabase } from '../../src/lib/supabase';
import { Order, OrderStatus, Product, User, LogisticsConfig, CommissionTier, BlingConfig, UserRole, Campaign, Commission } from '../../types';
import { calculateFreight, emitShippingLabel, syncTrackingInfo } from '../../src/services/superfrete';

// Import necessary lucide icons that might be used
import { Box as BoxIcon } from 'lucide-react';
import { OrderCampaignBadge } from '../../components/OrderCampaignBadge';

const formatCurrency = (value: number) => {
  return Number(value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const formatDate = (date: Date) => {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(date);
};

const getDisplayTrackingHistory = (order: Order) => {
  if (order.trackingHistory && order.trackingHistory.length > 0) {
    return order.trackingHistory;
  }
  return [];
};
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


interface AdminOrdersProps {
  orders: Order[];
  products: Product[];
  users: User[];
  logisticsConfig: LogisticsConfig;
  affiliateRequests: any[];
  customization: any;
  campaigns: Campaign[];
  commissions: Commission[];
  onUpdateOrder: (id: string, updates: Partial<Order>) => void;
  onUpdateOrderStatus: (id: string, newStatus: OrderStatus) => void;
  onLoadUsers?: () => void;
  setErrorMessage: (msg: string | null) => void;
  setSuccessMessage: (msg: string | null) => void;
}

const AdminOrders: React.FC<AdminOrdersProps> = ({
  orders, products, users, logisticsConfig, affiliateRequests, customization, campaigns, commissions, onUpdateOrder, onUpdateOrderStatus, onLoadUsers, setErrorMessage, setSuccessMessage
}) => {
  const [orderSearchTerm, setOrderSearchTerm] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'ALL'>('ALL');
  const [orderCampaignFilter, setOrderCampaignFilter] = useState<string>('ALL');

  // Filtro de Afiliações
  const [affiliateFilter, setAffiliateFilter] = useState<'ALL' | 'PENDING_PAYMENT' | 'PENDING'>('ALL');
  const [orderDateStart, setOrderDateStart] = useState('');
  const [orderDateEnd, setOrderDateEnd] = useState('');
  const [orderMonthFilter, setOrderMonthFilter] = useState('');
  const [selectedOrderForView, setSelectedOrderForView] = useState<Order | null>(null);
  const [orderViewTab, setOrderViewTab] = useState<'logistics' | 'items' | 'buyer' | 'payment'>('logistics');
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
  const [isBulkGeneratingLabels, setIsBulkGeneratingLabels] = useState(false);
  // Stores the orderId currently being generated to disable only that row's button
  const [generatingLabelOrderId, setGeneratingLabelOrderId] = useState<string | null>(null);
  // Keep legacy alias for backward compat with detail modal
  const isGeneratingLabel = generatingLabelOrderId !== null;

  // Background sync tracking states
  const syncedOrdersRef = React.useRef<Set<string>>(new Set());
  const [backgroundSyncCount, setBackgroundSyncCount] = useState(0);
  const [isBackgroundSyncing, setIsBackgroundSyncing] = useState(false);

  // Estados para Usuários
  const [showUserForm, setShowUserForm] = useState(false);
  const [showOrderFilters, setShowOrderFilters] = useState(false);
  const [showUserFilters, setShowUserFilters] = useState(false);
  const [showProductFilters, setShowProductFilters] = useState(false);
  const [showCommissionFilters, setShowCommissionFilters] = useState(false);
  const [orderAffiliateFilter, setOrderAffiliateFilter] = useState('ALL');
  const [orderManagerFilter, setOrderManagerFilter] = useState('ALL');


  const ITEMS_PER_PAGE = 10;

  const [ordersPage, setOrdersPage] = useState(1);

  const [isSyncingTracking, setIsSyncingTracking] = useState(false);

  const handleGenerateLabel = async (orderId: string) => {
    // 1. Check local state first
    const order = orders.find(o => o.id === orderId);
    if (!order) return;

    if (order.shippingLabelUrl || order.labelId) {
      alert("Este pedido já possui uma etiqueta gerada.");
      return;
    }

    if (!logisticsConfig.enabled || !logisticsConfig.superFreteToken) {
      alert("A integração com o Super Frete não está ativa. Configure o Token primeiro nas Configurações.");
      return;
    }

    let admin = users.find(u => u.email === 'contato@onbio.eco.br');
    if (!admin || !admin.address) {
      admin = users.find(u => u.role === UserRole.ADMIN && u.address);
    }

    if (!admin || !admin.address) {
      alert("Configure o endereço do usuário contato@onbio.eco.br ou de um Administrador para ser usado como Remetente.");
      return;
    }

    setGeneratingLabelOrderId(orderId);

    try {
      // 2. REDUNDANT DATABASE CHECK: Verify if another admin generated it in the last seconds
      const { data: latestOrder, error: checkError } = await supabase
        .from('orders')
        .select('shipping_label_url, superfrete_label_id')
        .eq('id', orderId)
        .single();

      if (checkError) {
        console.error('[AdminView] Erro ao verificar duplicidade no banco:', checkError);
      } else if (latestOrder?.shipping_label_url || latestOrder?.superfrete_label_id) {
        alert("Atenção: Uma etiqueta já foi gerada para este pedido em outro acesso. A página será atualizada.");
        if (onLoadUsers) onLoadUsers(); // Refresca os dados
        setGeneratingLabelOrderId(null);
        return;
      }

      // Mapear serviço (Priorizar o ID exato salvo no checkout)
      let serviceId = Number(order.shippingServiceId);

      // Fallback para pedidos antigos sem o ID salvo
      if (!serviceId || isNaN(serviceId)) {
        serviceId = 1; // PAC default
        if (order.carrier?.toUpperCase().includes('SEDEX') || order.carrier?.toUpperCase().includes('EXPRESSO')) {
          serviceId = 2;
        } else if (order.carrier?.toUpperCase().includes('MINI')) {
          serviceId = 17;
        }
      }

      // Preparar produtos e volume
      const mappedProducts = order.items.map(item => {
        const product = products.find(p => p.id === item.productId);
        if (product) {
          // BUGFIX: Case-insensitive and space-robust size matching
          const searchSize = (item.selectedSize || '').toLowerCase().trim();
          let vDim = null;

          if (product.variationDimensions) {
            const foundKey = Object.keys(product.variationDimensions).find(k => k.toLowerCase().trim() === searchSize);
            if (foundKey) {
              vDim = product.variationDimensions[foundKey];
            }
          }

          // BUGFIX: Use the PRICE PAID in the order (item.price) for insurance calculation
          // This ensures the insurance value during label emission matches the value during checkout
          const insuranceUnitPrice = Number(item.price) || Number(product.price) || 1;

          // SKU LOGIC: Pick variation SKU or main product SKU
          let itemSKU = product.sku || '';
          if (item.selectedSize && product.variationSkus) {
            const foundSkuKey = Object.keys(product.variationSkus).find(k => k.toLowerCase().trim() === searchSize);
            if (foundSkuKey && product.variationSkus[foundSkuKey]) {
              itemSKU = product.variationSkus[foundSkuKey];
            }
          }

          const displayName = itemSKU ? `${product.name} [SKU: ${itemSKU}]` : product.name;

          return {
            name: displayName,
            quantity: Number(item.quantity) || 1,
            unitary_value: Number(insuranceUnitPrice.toFixed(2)),
            weight: Math.max(0.1, Number(vDim?.weight || product.weight || 0.1)),
            height: Math.ceil(Math.max(2, Number(vDim?.height || product.height || 2))),
            width: Math.ceil(Math.max(11, Number(vDim?.width || product.width || 11))),
            length: Math.ceil(Math.max(16, Number(vDim?.length || product.length || 16)))
          };
        }
        return null;
      }).filter((p): p is any => p !== null);

      // Tentar achar o cliente por ID e por e-mail caso o ID não exista ou retorne nulo
      let customer = users.find(u => u.id === order.customerId);
      if (!customer && order.customerEmail) {
        customer = users.find(u => u.email?.toLowerCase() === order.customerEmail.toLowerCase());
      }

      let customerCpf = customer?.cpf || '';
      let customerPhone = customer?.phone || '';
      let customerName = customer?.name || order.customerName || 'Cliente Final';
      let customerEmail = customer?.email || order.customerEmail || 'cliente@email.com';

      // Se o CPF ainda estiver vazio, tentar buscar nas solicitações de afiliação pendentes
      if (!customerCpf) {
        const reqId = order.paymentData?.affiliate_request_id;
        const req = affiliateRequests?.find(r =>
          (reqId && r.id === reqId) ||
          (order.customerEmail && (r.data as any)?.email?.toLowerCase() === order.customerEmail.toLowerCase())
        );
        if (req && (req.data as any)?.cpf) {
          customerCpf = (req.data as any).cpf;
          if (!customerPhone || customerPhone === '11999999999') {
            customerPhone = (req.data as any).phone || customerPhone;
          }
          if (!customerName || customerName === 'Cliente Final') {
            customerName = (req.data as any).name || customerName;
          }
        }
      }

      // Sanitizar CPF e telefone
      customerCpf = customerCpf.replace(/\D/g, '');
      customerPhone = customerPhone.replace(/\D/g, '') || '11999999999';

      if (!customerCpf) {
        customerCpf = '00000000000';
      }

      // BUGFIX: SuperFrete truncates (floor) the float sum of products to 2 decimal places.
      // JS .toFixed(2) rounds up, SuperFrete floors → mismatch (e.g. 155.32999... → 155.33 vs 155.32)
      // Solution: use Math.floor on the raw float sum to match SuperFrete's behavior.
      const rawFloatSum = mappedProducts.reduce((sum, p) => sum + (p.unitary_value * p.quantity), 0);
      let exactProductsSubtotal = Math.floor(rawFloatSum * 100) / 100;

      // SuperFrete requirement: Minimum insurance/declared value is R$ 25.63
      if (exactProductsSubtotal > 0 && exactProductsSubtotal < 25.63 && mappedProducts.length > 0) {
        console.log(`[SuperFrete] Ajustando subtotal de R$ ${exactProductsSubtotal} para o mínimo de R$ 25.63`);
        const diffCents = Math.round(25.63 * 100) - Math.round(exactProductsSubtotal * 100);
        // Adiciona a diferença ao valor unitário do primeiro item (em centavos)
        mappedProducts[0].unitary_value = Number(((Math.round(mappedProducts[0].unitary_value * 100) + Math.ceil(diffCents / mappedProducts[0].quantity)) / 100).toFixed(2));
        // Recalcula usando floor para manter consistência com SuperFrete
        exactProductsSubtotal = Math.floor(mappedProducts.reduce((sum, p) => sum + (p.unitary_value * p.quantity), 0) * 100) / 100;
      }

      let totalWeight = 0;
      let totalVolume = 0;
      let maxHeight = 2;
      let maxWidth = 11;
      let maxLength = 16;

      mappedProducts.forEach(p => {
        const qty = Number(p.quantity) || 1;
        totalWeight += p.weight * qty;
        totalVolume += (p.height * p.width * p.length) * qty;
        maxHeight = Math.max(maxHeight, p.height);
        maxWidth = Math.max(maxWidth, p.width);
        maxLength = Math.max(maxLength, p.length);
      });

      // Cálculo de dimensões otimizado para evitar pacotes "infinitos" verticalmente
      // Prioriza manter a altura dos produtos (ex: garrafas 30cm) e expandir largura/comprimento
      let finalHeight = maxHeight;
      let requiredArea = totalVolume / finalHeight;
      let side = Math.sqrt(requiredArea);

      let finalWidth = Math.max(maxWidth, Math.ceil(side));
      let finalLength = Math.max(maxLength, Math.ceil(side));

      // Ajuste de segurança: Se a soma H+W+L ou alguma dimensão exceder limites típicos (100cm / 200cm total)
      if (finalHeight > 94 || finalWidth > 94 || finalLength > 94 || (finalHeight + finalWidth + finalLength) > 195) {
        const cubicSide = Math.ceil(Math.pow(totalVolume, 1 / 3));
        finalHeight = Math.max(maxHeight, cubicSide);
        finalWidth = Math.max(maxWidth, cubicSide);
        finalLength = Math.max(maxLength, cubicSide);
      }

      const orderData: any = {
        from: {
          name: customization.logo ? "Onbio Oficial" : (admin.name.trim().includes(' ') ? admin.name : `Loja ${admin.name}`),
          document: admin.cpf || '00000000000',
          email: admin.email || 'contato@onbio.eco.br',
          phone: (admin.phone || '11999999999').replace(/\D/g, ''),
          address: admin.address.street,
          number: (admin.address.number || '0').toString().substring(0, 10),
          district: admin.address.neighborhood || 'Centro',
          city: admin.address.city,
          state_abbr: (admin.address.state || 'SP').substring(0, 2).toUpperCase(),
          postal_code: (admin.address.zipCode || logisticsConfig.originZipCode || '').replace(/\D/g, '')
        },
        to: {
          name: customerName,
          document: customerCpf,
          email: customerEmail,
          phone: customerPhone,
          // SuperFrete limita a 50 caracteres
          address: (order.shippingAddress?.street || '').substring(0, 50),
          // Limitando a 10 caracteres e apenas números para evitar erro na Super Frete. Se vazio, envia '0'.
          number: ((order.shippingAddress?.number || '0').toString().replace(/\D/g, '') || '0').substring(0, 10),
          district: (order.shippingAddress?.neighborhood || 'Bairro').substring(0, 50),
          city: order.shippingAddress?.city || '',
          state_abbr: (order.shippingAddress?.state || 'SP').substring(0, 2).toUpperCase(),
          postal_code: (order.shippingAddress?.zipCode || '').replace(/\D/g, '') || ''
        },
        service: serviceId,
        // Pacote calculado para respeitar limites de transportadora
        volumes: [
          {
            height: Math.ceil(Math.max(2, finalHeight)),
            width: Math.ceil(Math.max(11, finalWidth)),
            length: Math.ceil(Math.max(16, finalLength)),
            weight: Math.max(0.1, Number(totalWeight.toFixed(3)))
          }
        ],
        // BUGFIX: SuperFrete v0 API requires products at the root to properly display the content declaration names and values
        products: mappedProducts,
        options: {
          use_insurance_value: true,
          insurance_value: exactProductsSubtotal, // Garantia de paridade centesimal com mappedProducts
          receipt: false,
          own_hand: false,
          non_commercial: true
        }
      };

      if (admin.address.complement) orderData.from.complemento = admin.address.complement;
      if (order.shippingAddress?.complement) orderData.to.complemento = order.shippingAddress.complement;

      // Garantia final: usar Math.floor na soma float bruta para replicar o comportamento
      // de truncamento do SuperFrete (evita 155.32999... ser arredondado para 155.33).
      if (orderData.options && orderData.options.use_insurance_value && Array.isArray(orderData.products)) {
        const rawSum = orderData.products.reduce((acc: number, p: any) => acc + Number(p.unitary_value) * Number(p.quantity), 0);
        orderData.options.insurance_value = Math.floor(rawSum * 100) / 100;
      }

      console.log("=== [ADMIN] Gerando Etiqueta ===");
      console.log("OrderData completo:", JSON.stringify(orderData, null, 2));

      // Fallback chain: tenta o serviço original e, em caso de "no_result", testa alternativas
      const FALLBACK_SERVICES: Array<{ id: number; name: string }> = [
        { id: 31, name: 'loggi (LOGGI)' },
        { id: 3, name: 'Jadlog (PACKAGE)' },
        { id: 4, name: 'Jadlog (COM)' },
        { id: 1, name: 'Correios (PAC)' },
        { id: 2, name: 'Correios (SEDEX)' },
        { id: 17, name: 'Correios (MINI ENVIOS)' },
      ];

      const getCarrierNameById = (id: number) => {
        if (id === 1 || id === 2 || id === 17) return 'Correios';
        if (id === 3 || id === 4) return 'Jadlog';
        if (id === 31) return 'Loggi';
        return 'SuperFrete';
      };

      let result: Awaited<ReturnType<typeof emitShippingLabel>>;
      let usedServiceId = serviceId;
      let usedCarrierName = getCarrierNameById(serviceId);

      const isNoResultError = (err: any) => {
        const msg: string = (err?.message || '').toLowerCase();
        return msg.includes('no_result') ||
          msg.includes('nenhum frete válido') ||
          msg.includes('não encontrado') ||
          msg.includes('erro no carrinho') ||
          msg.includes('service) é inválido') ||
          msg.includes('(service) is invalid') ||
          msg.includes('"service"') ||
          msg.includes('invalid') && msg.includes('service');
      };

      try {
        result = await emitShippingLabel({ ...orderData, service: serviceId }, logisticsConfig.superFreteToken, logisticsConfig.isSandbox);
      } catch (primaryErr: any) {
        if (!isNoResultError(primaryErr)) throw primaryErr;

        console.warn(`[AdminView] Serviço ${serviceId} falhou. Buscando alternativa mais barata...`);

        // Recotiza para o CEP do pedido e ordena pelo mais barato
        let cheapestServices: Array<{ id: number; name: string; price: number }> = [];
        try {
          const quotes = await calculateFreight(
            mappedProducts,
            (admin.address.zipCode || logisticsConfig.originZipCode || '').replace(/\D/g, ''),
            (order.shippingAddress?.zipCode || '').replace(/\D/g, ''),
            logisticsConfig.superFreteToken,
            logisticsConfig.isSandbox,
            exactProductsSubtotal
          );

          cheapestServices = quotes
            .filter(q => !q.error && !q.has_error && q.id !== serviceId)
            .map(q => ({
              id: q.id,
              name: `${q.company?.name || ''} (${q.name})`,
              price: Number(q.custom_price || q.price || 9999)
            }))
            .sort((a, b) => a.price - b.price);

          console.log(`[AdminView] Serviços disponíveis ordenados por preço:`, cheapestServices.map(s => `${s.name}: R$${s.price}`));
        } catch (quoteErr) {
          console.warn('[AdminView] Falha ao recotizar. Usando ordem padrão de fallback.');
          // Ordem padrão se a cotação falhar
          cheapestServices = [
            { id: 31, name: 'Loggi', price: 0 },
            { id: 3, name: 'Jadlog (PACKAGE)', price: 1 },
            { id: 4, name: 'Jadlog (COM)', price: 2 },
            { id: 1, name: 'Correios (PAC)', price: 3 },
            { id: 2, name: 'Correios (SEDEX)', price: 4 },
            { id: 17, name: 'Correios (MINI ENVIOS)', price: 5 },
          ].filter(s => s.id !== serviceId);
        }

        let fallbackResult: typeof result | null = null;
        for (const fallback of cheapestServices) {
          try {
            console.log(`[AdminView] Tentando ${fallback.name} (ID ${fallback.id}) — R$${fallback.price}`);
            fallbackResult = await emitShippingLabel({ ...orderData, service: fallback.id }, logisticsConfig.superFreteToken, logisticsConfig.isSandbox);
            usedServiceId = fallback.id;
            usedCarrierName = fallback.name;
            console.log(`[AdminView] ✅ Sucesso com ${fallback.name} (R$${fallback.price})`);
            break;
          } catch (fallbackErr: any) {
            if (!isNoResultError(fallbackErr)) throw fallbackErr;
            console.warn(`[AdminView] ${fallback.name} também falhou.`);
          }
        }

        if (!fallbackResult) {
          throw new Error(`Nenhuma transportadora disponível para o CEP ${order.shippingAddress?.zipCode}. Verifique a configuração da Super Frete.`);
        }
        result = fallbackResult;
      }

      const updates: Partial<Order> = {
        status: OrderStatus.LABEL_GENERATED,
        shippingLabelUrl: result.labelUrl,
        trackingCode: result.tracking,
        labelId: result.labelId,
        carrier: usedCarrierName,
        trackingHistory: [
          {
            status: "ETIQUETA GERADA",
            location: "Onbio - Guarulhos/SP",
            date: new Date().toLocaleString('pt-BR'),
            description: `Etiqueta emitida via Super Frete (${usedCarrierName}).`
          }
        ]
      };

      // Persiste diretamente no banco (salva labelId, URL e código de rastreio)
      const { error: dbError } = await supabase
        .from('orders')
        .update({
          shipping_label_url: result.labelUrl || null,
          superfrete_label_id: result.labelId || null,
          tracking_code: result.tracking || null,
          carrier: usedCarrierName,
          shipping_service_id: usedServiceId,
          status: OrderStatus.LABEL_GENERATED
        })
        .eq('id', orderId);

      if (dbError) {
        console.error('[AdminView] Erro ao persistir etiqueta no banco:', dbError);
        // Tenta salvar apenas a URL e o ID como fallback se o status falhar
        const { error: fallbackError } = await supabase
          .from('orders')
          .update({
            shipping_label_url: result.labelUrl || null,
            superfrete_label_id: result.labelId || null,
            tracking_code: result.tracking || null
          })
          .eq('id', orderId);

        if (fallbackError) {
          alert(`ERRO CRÍTICO: Etiqueta gerada mas não salva: ${fallbackError.message}\nURL: ${result.labelUrl}`);
        } else {
          alert(`Etiqueta salva, mas o status não pôde ser alterado. Recarregando...`);
        }
      }

      // Atualiza o estado local via App.tsx
      onUpdateOrder(orderId, updates);
      if (selectedOrderForView?.id === orderId) {
        setSelectedOrderForView({ ...selectedOrderForView, ...updates });
      }

      setSuccessMessage(`Etiqueta gerada com sucesso! (${usedCarrierName})`);

      // Delay to ensure Supabase consistency before refresh
      setTimeout(() => {
        setSuccessMessage(null);
        if (onLoadUsers) onLoadUsers();
      }, 2000);

      if (result.labelUrl) {
        window.open(result.labelUrl, '_blank');
      }

      // A SuperFrete demora alguns segundos para atribuir o código de rastreio real.
      // Disparamos um sync silencioso após 6s para buscar o código correto automaticamente.
      const orderAfterLabel: Order = {
        ...orders.find(o => o.id === orderId)!,
        ...updates,
        labelId: result.labelId
      };
      if (orderAfterLabel.labelId) {
        setTimeout(() => {
          handleSyncTracking(orderAfterLabel, true).catch(console.error);
        }, 6000);
      }

      if (result.tracking) {
        console.log(`[AdminView] Etiqueta gerada: ${result.tracking}`);
      }
    } catch (err: any) {
      console.error("Erro ao gerar etiqueta:", err);
      alert(`Erro na Super Frete: ${err.message}`);
    } finally {
      setGeneratingLabelOrderId(null);
    }
  };


  const handleSyncTracking = async (order: Order, silent = false) => {
    if (!order.labelId) {
      if (!silent) alert("Este pedido não possui uma etiqueta emitida pelo sistema.");
      return;
    }

    try {
      setIsSyncingTracking(true);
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

      // Também verifica o status direto do pacote (útil com a nova API da SuperFrete)
      if (result.status && typeof result.status === 'string') {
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
        status: newOrderStatus,
        ...(result.labelUrl ? { shippingLabelUrl: result.labelUrl } : {})
      };

      const dbPayload: any = {
        tracking_history: updates.trackingHistory,
        tracking_code: updates.trackingCode,
        status: updates.status === OrderStatus.IN_TRANSIT ? 'SHIPPED' : updates.status
      };
      if (result.labelUrl) dbPayload.shipping_label_url = result.labelUrl;

      const { error: dbError } = await supabase
        .from('orders')
        .update(dbPayload)
        .eq('id', order.id);

      if (dbError) {
        console.error('[AdminView] Erro ao persistir rastreio no banco:', dbError);
      }

      onUpdateOrder(order.id, updates);
      if (selectedOrderForView?.id === order.id) {
        setSelectedOrderForView({ ...selectedOrderForView, ...updates });
      }
      if (!silent) alert('Rastreio sincronizado com sucesso!');
    } catch (err: any) {
      console.error(err);
      if (!silent) alert(`Erro ao sincronizar rastreio: ${err.message}`);
    } finally {
      setIsSyncingTracking(false);
    }
  };

  // Auto-sync silencioso quando o admin abre o modal de um pedido ativo
  React.useEffect(() => {
    if (selectedOrderForView?.labelId) {
      const order = selectedOrderForView;
      if (!order.trackingHistory || order.trackingHistory.length === 0 || !order.trackingHistory.some(h => h.status.toLowerCase().includes('entregue'))) {
        if (!(window as any)[`__admin_synced_${order.id}`]) {
          (window as any)[`__admin_synced_${order.id}`] = true;
          handleSyncTracking(order, true).catch(console.error);
        }
      }
    }
  }, [selectedOrderForView?.id]);

  // Sincronização automática em segundo plano para todos os pedidos ativos com rastreio
  React.useEffect(() => {
    if (!orders || orders.length === 0 || !logisticsConfig?.superFreteToken) return;

    // Statuses finais: sem necessidade de consultar a API (pedido encerrado)
    const SKIP_SYNC_STATUSES: string[] = [
      OrderStatus.DELIVERED,
      OrderStatus.CANCELLED,
      OrderStatus.REFUNDED,
    ];

    // Filtra os pedidos elegíveis que ainda não foram sincronizados nesta sessão
    const activeOrdersToSync = orders.filter(o =>
      o.labelId &&
      !SKIP_SYNC_STATUSES.includes(o.status as string) &&
      !syncedOrdersRef.current.has(o.id)
    );

    if (activeOrdersToSync.length === 0 || isBackgroundSyncing) return;

    let isSubscribed = true;

    const runBackgroundSync = async () => {
      setIsBackgroundSyncing(true);
      setBackgroundSyncCount(activeOrdersToSync.length);
      console.log(`[Background Sync] Iniciando sincronização para ${activeOrdersToSync.length} pedidos...`);

      for (let i = 0; i < activeOrdersToSync.length; i++) {
        if (!isSubscribed) break;
        const order = activeOrdersToSync[i];

        // Marca como sincronizado para evitar execuções redundantes
        syncedOrdersRef.current.add(order.id);
        setBackgroundSyncCount(activeOrdersToSync.length - i);

        try {
          console.log(`[Background Sync] Sincronizando pedido ${order.id} (Label ID: ${order.labelId})...`);
          await handleSyncTracking(order, true);
        } catch (err) {
          console.error(`[Background Sync] Falha ao sincronizar pedido ${order.id}:`, err);
        }

        // Delay de 1200ms entre as requisições para evitar rate limit na API
        if (i < activeOrdersToSync.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 1200));
        }
      }

      if (isSubscribed) {
        setIsBackgroundSyncing(false);
        setBackgroundSyncCount(0);
        console.log(`[Background Sync] Sincronização automática concluída.`);
      }
    };

    runBackgroundSync();

    return () => {
      isSubscribed = false;
    };
  }, [orders, logisticsConfig?.superFreteToken]);

  const filteredOrders = useMemo(() => {
    const userMap = new Map<string, string>(users.map(u => [u.id, u.name]));
    const searchStr = orderSearchTerm.toLowerCase();

    return orders.filter(o => {
      const customerName = userMap.get(o.customerId) || '';
      const matchesSearch = (o.id || '').toLowerCase().includes(searchStr) || (customerName || '').toLowerCase().includes(searchStr);

      const matchesStatus = orderStatusFilter === 'ALL' ||
        (orderStatusFilter === OrderStatus.PENDING && o.status === OrderStatus.PENDING) ||
        (orderStatusFilter === OrderStatus.APPROVED && o.status === OrderStatus.APPROVED && (!o.shippingLabelUrl || o.shippingLabelUrl === '')) ||
        (orderStatusFilter === OrderStatus.LABEL_GENERATED && (o.status === OrderStatus.LABEL_GENERATED || o.status === OrderStatus.PRINT_LABEL || (o.status === OrderStatus.APPROVED && o.shippingLabelUrl && o.shippingLabelUrl !== ''))) ||
        (orderStatusFilter === OrderStatus.PRINT_LABEL && o.status === OrderStatus.PRINT_LABEL) ||
        (orderStatusFilter === OrderStatus.IN_TRANSIT && (o.status === OrderStatus.IN_TRANSIT || (o.status as string) === 'SHIPPED')) ||
        (orderStatusFilter === OrderStatus.DELIVERED && o.status === OrderStatus.DELIVERED) ||
        (orderStatusFilter === OrderStatus.CANCELLED && o.status === OrderStatus.CANCELLED) ||
        (orderStatusFilter === OrderStatus.REFUNDED && o.status === OrderStatus.REFUNDED);

      const orderDate = new Date(o.createdAt);
      const start = orderDateStart ? new Date(orderDateStart + 'T00:00:00') : null;
      const end = orderDateEnd ? new Date(orderDateEnd + 'T23:59:59') : null;

      const matchesStart = !start || orderDate >= start;
      const matchesEnd = !end || orderDate <= end;

      // Filtro por Mês (YYYY-MM)
      let matchesMonth = true;
      if (orderMonthFilter) {
        const orderMonthStr = o.createdAt.substring(0, 7); // YYYY-MM
        matchesMonth = orderMonthStr === orderMonthFilter;
      }

      const matchesAffiliate = orderAffiliateFilter === 'ALL' || o.affiliateId === orderAffiliateFilter;
      const matchesManager = orderManagerFilter === 'ALL' || o.managerId === orderManagerFilter;
      const matchesCampaign = orderCampaignFilter === 'ALL' || o.campaignId === orderCampaignFilter;

      return matchesSearch && matchesStatus && matchesStart && matchesEnd && matchesMonth && matchesAffiliate && matchesManager && matchesCampaign;
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders, users, orderSearchTerm, orderStatusFilter, orderDateStart, orderDateEnd, orderMonthFilter, orderAffiliateFilter, orderManagerFilter, orderCampaignFilter]);

  const toggleOrderSelection = (id: string) => {
    setSelectedOrderIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkGenerateLabels = async () => {
    const ids = Array.from(selectedOrderIds);
    if (ids.length === 0) return;

    if (!window.confirm(`Deseja gerar etiquetas para ${ids.length} pedidos selecionados?`)) return;

    setIsBulkGeneratingLabels(true);
    let successCount = 0;
    let errorCount = 0;

    for (const id of ids) {
      try {
        const order = orders.find(o => o.id === id);
        // Robust check: ensure it's approved AND doesn't have a label yet
        if (order && !order.shippingLabelUrl && !order.labelId && order.status === OrderStatus.APPROVED) {
          await handleGenerateLabel(id as string);
          successCount++;
        } else {
          console.log(`[AdminView] Ignorando pedido ${id} na geração em massa: já possui etiqueta ou não está aprovado.`);
        }
      } catch (err) {
        console.error(`Erro ao gerar etiqueta para pedido ${id}:`, err);
        errorCount++;
      }
    }

    setIsBulkGeneratingLabels(false);
    setSelectedOrderIds(new Set());

    if (successCount > 0) {
      setSuccessMessage(`${successCount} etiquetas geradas com sucesso!`);
      setTimeout(() => setSuccessMessage(null), 5000);
    }
    if (errorCount > 0) {
      setErrorMessage(`Erro ao gerar ${errorCount} etiquetas. Verifique o console.`);
      setTimeout(() => setErrorMessage(null), 5000);
    }
  };

  const filteredTotalSales = useMemo(() => filteredOrders.filter(o => o.status !== OrderStatus.CANCELLED && o.status !== OrderStatus.REFUNDED).reduce((acc, o) => acc + o.total, 0), [filteredOrders]);
  const filteredTotalShipping = useMemo(() => filteredOrders.filter(o => o.status !== OrderStatus.CANCELLED && o.status !== OrderStatus.REFUNDED).reduce((acc, o) => acc + (o.shippingCost || 0), 0), [filteredOrders]);
  const filteredTotalNet = useMemo(() => filteredOrders.filter(o => o.status !== OrderStatus.CANCELLED && o.status !== OrderStatus.REFUNDED).reduce((acc, o) => acc + (o.total - (o.shippingCost || 0)), 0), [filteredOrders]);
  const filteredTotalPlatform = useMemo(() => filteredOrders.filter(o => o.status !== OrderStatus.CANCELLED && o.status !== OrderStatus.REFUNDED).reduce((acc, o) => acc + (o.platform_commission || 0), 0), [filteredOrders]);

  const filteredTotalCommissions = useMemo(() => {
    const orderIds = new Set(filteredOrders.filter(o => o.status !== OrderStatus.CANCELLED && o.status !== OrderStatus.REFUNDED).map(o => o.id));
    return commissions
      .filter(c => orderIds.has(c.orderId) && c.status !== 'BLOCKED')
      .reduce((acc, c) => acc + c.amount, 0);
  }, [filteredOrders, commissions]);


  return (
            <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-500">
              {/* Cabeçalho do Módulo */}
              <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
                <div>
                  <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Controle de Pedidos</h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Acompanhamento e logística de vendas</p>
                </div>
                <button
                  onClick={() => setShowOrderFilters(!showOrderFilters)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${showOrderFilters ? 'bg-[#002b5c] text-white shadow-md' : 'bg-slate-50 text-slate-500 border border-slate-100 hover:bg-slate-100'}`}
                >
                  <Filter size={14} />
                  Filtrar
                </button>
              </div>

              {/* Filtros */}
              {showOrderFilters && (
                <div className="bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm space-y-3 animate-in slide-in-from-top-2 duration-200">
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center ml-1">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Pesquisar Pedido</label>
                      {isBackgroundSyncing && (
                        <span className="text-[8px] text-indigo-600 font-black uppercase tracking-widest flex items-center gap-1 animate-pulse">
                          <RefreshCw size={10} className="animate-spin" />
                          Atualizando Rastreios ({backgroundSyncCount} restando)
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
                      <input
                        type="text"
                        placeholder="Busque por ID ou nome do cliente..."
                        value={orderSearchTerm}
                        onChange={e => setOrderSearchTerm(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-100 pl-10 pr-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Status do Pedido</label>
                    <div className="relative">
                      <select
                        value={orderStatusFilter}
                        onChange={e => setOrderStatusFilter(e.target.value as any)}
                        className="w-full bg-slate-50 border border-slate-100 px-4 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
                      >
                        <option value="ALL">Todos os Status</option>
                        <option value={OrderStatus.PENDING}>⏳ Aguardando Pagamento</option>
                        <option value={OrderStatus.APPROVED}>✅ Pagamento Aprovado (s/ etiqueta)</option>
                        <option value={OrderStatus.LABEL_GENERATED}>📦 Preparando Envio (etiqueta gerada)</option>
                        <option value={OrderStatus.PRINT_LABEL}>🖨️ Imprimir Etiqueta</option>
                        <option value={OrderStatus.IN_TRANSIT}>🚚 Em Trânsito / Postado</option>
                        <option value={OrderStatus.DELIVERED}>✔️ Entregue</option>
                        <option value={OrderStatus.CANCELLED}>❌ Cancelado</option>
                        <option value={OrderStatus.REFUNDED}>↩️ Estornado</option>
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Filtrar por Mês</label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
                      <input type="month" value={orderMonthFilter} onChange={e => setOrderMonthFilter(e.target.value)} className="w-full bg-slate-50 border border-slate-100 pl-10 pr-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Campanha</label>
                    <div className="relative">
                      <select
                        value={orderCampaignFilter}
                        onChange={e => setOrderCampaignFilter(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-100 px-4 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
                      >
                        <option value="ALL">Todas as Campanhas</option>
                        {campaigns?.map(c => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col md:flex-row gap-3 items-end pt-3 border-t border-slate-50">
                  <div className="flex-1 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Data Início</label>
                      <input type="date" value={orderDateStart} onChange={e => setOrderDateStart(e.target.value)} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Data Fim</label>
                      <input type="date" value={orderDateEnd} onChange={e => setOrderDateEnd(e.target.value)} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Filtrar por Afiliado</label>
                      <div className="relative">
                        <select
                          value={orderAffiliateFilter}
                          onChange={e => setOrderAffiliateFilter(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-100 px-4 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
                        >
                          <option value="ALL">Todos os Afiliados / Parceiros</option>
                          {users.filter(u => 
                            [UserRole.AFFILIATE].includes(u.role) ||
                            orders.some(o => o.affiliateId === u.id)
                          ).sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(a => (
                            <option key={a.id} value={a.id}>{a.name}</option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Filtrar por Gestor</label>
                      <div className="relative">
                        <select
                          value={orderManagerFilter}
                          onChange={e => setOrderManagerFilter(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-100 px-4 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
                        >
                          <option value="ALL">Todos os Gestores</option>
                          {users.filter(u => 
                            [UserRole.MANAGER, UserRole.SUPERVISORA, UserRole.EMBAIXADORA, UserRole.DIRETORA_EXECUTIVA].includes(u.role) ||
                            orders.some(o => o.managerId === u.id)
                          ).sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(m => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                      </div>
                    </div>
                  </div>

                  {(orderSearchTerm || orderStatusFilter !== 'ALL' || orderDateStart || orderDateEnd || orderMonthFilter || orderAffiliateFilter !== 'ALL' || orderManagerFilter !== 'ALL') && (
                    <button
                      onClick={() => {
                        setOrderSearchTerm('');
                        setOrderStatusFilter('ALL');
                        setOrderDateStart('');
                        setOrderDateEnd('');
                        setOrderMonthFilter('');
                        setOrderAffiliateFilter('ALL');
                        setOrderManagerFilter('ALL');
                      }}
                      className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all border border-transparent hover:border-red-100 group mb-0.5"
                      title="Limpar Filtros"
                    >
                      <X size={18} className="group-hover:rotate-90 transition-transform" />
                    </button>
                  )}
                </div>
              </div>
              )}

              {/* Cards de KPI Filtrados */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                <div className="bg-gradient-to-br from-white to-slate-50/50 p-3.5 rounded-2xl border border-slate-100 hover:border-teal-100/50 shadow-sm hover:shadow-md flex items-center gap-3.5 group transition-all">
                  <div className="w-9 h-9 bg-teal-50 text-teal-600 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                    <Hash size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] xl:text-[8px] 2xl:text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1 truncate">Qtde de Pedidos</p>
                    <p className="text-lg xl:text-base 2xl:text-xl font-black text-teal-600 tracking-tighter leading-none truncate">{filteredOrders.length}</p>
                  </div>
                </div>

                <div className="bg-gradient-to-br from-white to-slate-50/50 p-3.5 rounded-2xl border border-slate-100 hover:border-slate-200/80 shadow-sm hover:shadow-md flex items-center gap-3.5 group transition-all">
                  <div className="w-9 h-9 bg-blue-50 text-[#002b5c] rounded-xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                    <TrendingUp size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] xl:text-[8px] 2xl:text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1 truncate">Total Bruto</p>
                    <p className="text-lg xl:text-base 2xl:text-xl font-black text-slate-900 tracking-tighter leading-none truncate">R$ {formatCurrency(filteredTotalSales)}</p>
                  </div>
                </div>

                <div className="bg-gradient-to-br from-white to-slate-50/50 p-3.5 rounded-2xl border border-slate-100 hover:border-indigo-100/50 shadow-sm hover:shadow-md flex items-center gap-3.5 group transition-all">
                  <div className="w-9 h-9 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                    <Zap size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] xl:text-[8px] 2xl:text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1 truncate">Liquido s/Frete</p>
                    <p className="text-lg xl:text-base 2xl:text-xl font-black text-indigo-600 tracking-tighter leading-none truncate">R$ {formatCurrency(filteredTotalNet)}</p>
                  </div>
                </div>

                <div className="bg-gradient-to-br from-white to-slate-50/50 p-3.5 rounded-2xl border border-slate-100 hover:border-slate-200/80 shadow-sm hover:shadow-md flex items-center gap-3.5 group transition-all">
                  <div className="w-9 h-9 bg-slate-50 text-slate-500 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                    <Truck size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] xl:text-[8px] 2xl:text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1 truncate">Total do frete</p>
                    <p className="text-lg xl:text-base 2xl:text-xl font-black text-slate-500 tracking-tighter leading-none truncate">R$ {formatCurrency(filteredTotalShipping)}</p>
                  </div>
                </div>

                <div className="bg-gradient-to-br from-white to-slate-50/50 p-3.5 rounded-2xl border border-slate-100 hover:border-green-100/50 shadow-sm hover:shadow-md flex items-center gap-3.5 group transition-all">
                  <div className="w-9 h-9 bg-green-50 text-green-600 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                    <DollarSign size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] xl:text-[8px] 2xl:text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1 truncate">Comissões</p>
                    <p className="text-lg xl:text-base 2xl:text-xl font-black text-green-600 tracking-tighter leading-none truncate">R$ {formatCurrency(filteredTotalCommissions)}</p>
                  </div>
                </div>

                <div className="bg-gradient-to-br from-white to-slate-50/50 p-3.5 rounded-2xl border border-slate-100 hover:border-amber-100/50 shadow-sm hover:shadow-md flex items-center gap-3.5 group transition-all">
                  <div className="w-9 h-9 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                    <Zap size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] xl:text-[8px] 2xl:text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1 truncate">Plataforma</p>
                    <p className="text-lg xl:text-base 2xl:text-xl font-black text-amber-600 tracking-tighter leading-none truncate">R$ {formatCurrency(filteredTotalPlatform)}</p>
                  </div>
                </div>
              </div>

              {/* Barra de Ações em Massa */}
              {selectedOrderIds.size > 0 && (
                <div className="bg-[#002b5c] text-white p-4 rounded-xl shadow-xl flex items-center justify-between sticky top-6 z-50 animate-in slide-in-from-top-4 duration-300">
                  <div className="flex items-center gap-4">
                    <div className="w-9 h-9 bg-white/10 rounded-xl flex items-center justify-center">
                      <Layers size={18} className="text-white" />
                    </div>
                    <div>
                      <p className="text-xs font-black tracking-tight">{selectedOrderIds.size} {selectedOrderIds.size === 1 ? 'pedido selecionado' : 'pedidos selecionados'}</p>
                      <button onClick={() => setSelectedOrderIds(new Set())} className="text-[9px] font-bold text-slate-300 hover:text-white uppercase tracking-widest transition-colors">Desmarcar todos</button>
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <button
                      onClick={() => {
                        orders
                          .filter(o => selectedOrderIds.has(o.id) && o.shippingLabelUrl)
                          .forEach(o => window.open(o.shippingLabelUrl, '_blank'));
                      }}
                      disabled={!Array.from(selectedOrderIds).some(id => orders.find(o => o.id === id)?.shippingLabelUrl)}
                      className="px-6 py-3 bg-indigo-500 text-white rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-indigo-600 transition-all flex items-center gap-2 disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <Printer size={14} />
                      Imprimir Selecionados
                    </button>
                    <button
                      onClick={handleBulkGenerateLabels}
                      disabled={isBulkGeneratingLabels}
                      className="px-6 py-3 bg-white text-[#002b5c] rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-100 transition-all flex items-center gap-2 disabled:opacity-50"
                    >
                      {isBulkGeneratingLabels ? (
                        <RefreshCw size={14} className="animate-spin" />
                      ) : (
                        <Receipt size={14} />
                      )}
                      Gerar Etiquetas em Massa
                    </button>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
                {(() => {
                  const paginated = filteredOrders.slice((ordersPage - 1) * ITEMS_PER_PAGE, ordersPage * ITEMS_PER_PAGE);
                  const totalPages = Math.ceil(filteredOrders.length / ITEMS_PER_PAGE);

                  return (
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase font-black tracking-widest border-b border-slate-100">
                        <tr>
                          <th className="px-4 py-2.5 w-10">
                            <div className="flex items-center justify-center">
                              <input
                                type="checkbox"
                                className="w-4 h-4 rounded border-slate-200 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                checked={paginated.length > 0 && paginated.every(o => selectedOrderIds.has(o.id))}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  const next = new Set(selectedOrderIds);
                                  paginated.forEach(o => {
                                    if (checked) next.add(o.id);
                                    else next.delete(o.id);
                                  });
                                  setSelectedOrderIds(next);
                                }}
                              />
                            </div>
                          </th>
                          <th className="px-4 py-2.5">Código / Data</th>
                          <th className="px-4 py-2.5">Cliente</th>
                          <th className="px-4 py-2.5">Gestor/Afiliado</th>
                          <th className="px-4 py-2.5">Pagamento</th>
                          <th className="px-4 py-2.5 text-right">Preço</th>
                          <th className="px-4 py-2.5 text-center">Status</th>
                          <th className="px-4 py-2.5 text-right">Logística</th>
                          <th className="px-4 py-2.5 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {paginated.map(o => {
                          // NORMALIZAÇÃO DE SEGURANÇA: Se o banco mandar SHIPPED, força para IN_TRANSIT
                          if ((o.status as string) === 'SHIPPED' || (o.status && String(o.status).trim().toUpperCase() === 'SHIPPED')) {
                            o.status = OrderStatus.IN_TRANSIT;
                          }
                          const customer = users.find(u => u.id === o.customerId);
                          const needsLabel = o.status === OrderStatus.APPROVED && !o.shippingLabelUrl && !o.labelId;
                          return (
                            <tr key={o.id} onClick={() => setSelectedOrderForView(o)} className={`transition-colors cursor-pointer group border-l-4 ${selectedOrderIds.has(o.id) ? 'bg-indigo-50/30 border-l-indigo-300' : needsLabel ? 'bg-amber-50/50 hover:bg-amber-50 border-l-amber-400' : 'hover:bg-slate-50 border-l-transparent'}`}>
                              <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-center">
                                  <input
                                    type="checkbox"
                                    className="w-4 h-4 rounded border-slate-200 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                    checked={selectedOrderIds.has(o.id)}
                                    onChange={() => toggleOrderSelection(o.id)}
                                  />
                                </div>
                              </td>
                              <td className="px-4 py-2.5">
                                <p className={`font-mono text-xs italic ${(o.status === OrderStatus.PENDING || (o.status === OrderStatus.APPROVED && !o.shippingLabelUrl)) ? 'font-black text-[#002b5c]' : 'font-medium text-slate-900'} group-hover:text-[#002b5c]`}>#{o.id.slice(-8).toUpperCase()}</p>
                                <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">{new Date(o.createdAt).toLocaleDateString('pt-BR')} às {new Date(o.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
                              </td>
                              <td className="px-4 py-2.5">
                                <p className={`${(o.status === OrderStatus.PENDING || (o.status === OrderStatus.APPROVED && !o.shippingLabelUrl)) ? 'font-black text-[#002b5c]' : 'font-bold text-slate-900'} group-hover:text-[#002b5c] transition-colors`}>{customer?.name || o.customerName || 'Visitante'}</p>
                                <p className="text-[9px] text-slate-400 font-bold uppercase truncate max-w-[150px]">{customer?.email || o.customerEmail || '---'}</p>
                              </td>
                              <td className="px-4 py-2.5">
                                {(() => {
                                  const manager = users.find(u => u.id === o.managerId);
                                  const affiliate = users.find(u => u.id === o.affiliateId);
                                  if (!manager && !affiliate) return <span className="text-[9px] font-bold text-slate-300 uppercase italic">Venda Direta</span>;
                                  return (
                                    <div className="space-y-1">
                                      {manager && (
                                        <div className="flex items-center gap-1">
                                          <span className="text-[8px] font-black bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded uppercase tracking-tighter">Líder Direto</span>
                                          <span className="text-[10px] font-bold text-slate-700 truncate max-w-[100px]" title={manager.name}>{manager.name}</span>
                                        </div>
                                      )}
                                      {affiliate && (
                                        <div className="flex items-center gap-1">
                                          <span className="text-[8px] font-black bg-emerald-50 text-emerald-600 px-1.5 py-0.5 rounded uppercase tracking-tighter">Afiliado</span>
                                          <span className="text-[10px] font-bold text-slate-700 truncate max-w-[100px]" title={affiliate.name}>{affiliate.name}</span>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })()}
                              </td>
                              <td className="px-4 py-2.5">
                                {(() => {
                                  const rawMethod = String(o.paymentMethod || (o as any).payment_method || '').toUpperCase();
                                  const balanceUsed = o.payment_data?.commissionBalanceUsed;
                                  const isBalance = rawMethod === 'COMMISSION_BALANCE' || rawMethod === 'SALDO' || (balanceUsed && balanceUsed > 0 && (!o.paymentMethod || (o.paymentMethod === 'MERCADO_PAGO' && (!o.paymentId || o.total === 0))));
                                  const hasPartBalance = balanceUsed && balanceUsed > 0;
                                  
                                  let label = o.paymentMethod === 'PIX' ? 'PIX' :
                                              (o.paymentMethod === 'MERCADO_PAGO' || o.paymentMethod === 'CARD') ? 'Cartão' :
                                              o.paymentMethod === 'BOLETO' ? 'Boleto' :
                                              isBalance ? 'Saldo' : o.paymentMethod || '---';

                                  return (
                                    <div className="space-y-0.5">
                                      <span className={`inline-flex items-center gap-1 text-[9px] font-black uppercase px-2 py-0.5 rounded ${
                                        isBalance ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-sm' : 'bg-slate-50 text-slate-700 border border-slate-200/60'
                                      }`}>
                                        {isBalance && <Wallet size={10} />}
                                        {label}
                                      </span>
                                      {hasPartBalance && !isBalance && (
                                        <div className="text-[8px] font-black text-emerald-600 uppercase tracking-tighter">
                                          + R$ {formatCurrency(balanceUsed)} Saldo
                                        </div>
                                      )}
                                    </div>
                                  );
                                })()}
                              </td>
                              <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                <div className="space-y-0.5">
                                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">Sub: R$ {formatCurrency(o.total - (o.shippingCost || 0))}</p>
                                  <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-tighter">Frete: R$ {formatCurrency(o.shippingCost || 0)}</p>
                                  <p className="font-black text-[#002b5c] text-base">R$ {formatCurrency(o.total)}</p>
                                </div>
                                {o.invoiceUrl && (
                                  <div className="mt-1">
                                    <a
                                      href={o.invoiceUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-[9px] font-black text-emerald-600 hover:text-emerald-700 uppercase tracking-widest flex items-center gap-1 justify-end"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <Receipt size={10} />
                                      NF-e Disponível
                                    </a>
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-center font-black uppercase text-[9px] tracking-widest" onClick={(e) => e.stopPropagation()}>
                                {(o.status === OrderStatus.LABEL_GENERATED || o.status === OrderStatus.PRINT_LABEL) ? (
                                  // Badge estático para pedidos com etiqueta gerada (não editável diretamente)
                                  <span className="px-3 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest bg-blue-50 text-blue-700">
                                    Preparando Envio
                                  </span>
                                ) : (
                                  // Dropdown interativo para demais status
                                  <select
                                    value={o.status}
                                    onChange={async (e) => {
                                      const newStatus = e.target.value as OrderStatus;
                                      const statusText =
                                        newStatus === OrderStatus.PENDING ? 'Aguardando Pagamento' :
                                          newStatus === OrderStatus.APPROVED ? 'Pagamento Aprovado' :
                                            newStatus === OrderStatus.IN_TRANSIT ? 'Postado / Em Trânsito' :
                                              newStatus === OrderStatus.DELIVERED ? 'Entregue' :
                                                newStatus === OrderStatus.CANCELLED ? 'Cancelado' : 'Estornado';
                                      if (confirm(`Deseja alterar o status do pedido #${o.id.slice(-6).toUpperCase()} para "${statusText}"?`)) {
                                        onUpdateOrderStatus(o.id, newStatus);
                                      }
                                    }}
                                    className={`px-3 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest border-0 cursor-pointer focus:ring-2 focus:ring-indigo-500/20 outline-none appearance-none text-center ${(o.status === OrderStatus.APPROVED && !o.shippingLabelUrl) ? 'bg-[#5c56e9]/10 text-[#5c56e9]' :
                                      o.status === OrderStatus.APPROVED ? 'bg-blue-50 text-blue-700' :
                                        o.status === OrderStatus.PENDING ? 'bg-orange-50 text-orange-700' :
                                          o.status === OrderStatus.IN_TRANSIT ? 'bg-cyan-50 text-cyan-700' :
                                            o.status === OrderStatus.DELIVERED ? 'bg-emerald-50 text-emerald-700' :
                                              'bg-red-50 text-red-700'
                                      }`}
                                    style={{ textAlignLast: 'center' }}
                                  >
                                    <option value={OrderStatus.PENDING} className="bg-white text-orange-700 font-bold">Aguardando Pagamento</option>
                                    <option value={OrderStatus.APPROVED} className="bg-white text-blue-700 font-bold">Pagamento Aprovado</option>
                                    <option value={OrderStatus.IN_TRANSIT} className="bg-white text-cyan-700 font-bold">Postado / Em Trânsito</option>
                                    <option value={OrderStatus.DELIVERED} className="bg-white text-emerald-700 font-bold">Entregue</option>
                                    <option value={OrderStatus.CANCELLED} className="bg-white text-red-700 font-bold">Cancelado</option>
                                    <option value={OrderStatus.REFUNDED} className="bg-white text-slate-700 font-bold">Estornado</option>
                                  </select>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                {o.trackingCode ? (
                                  <div className="inline-flex flex-col items-end gap-1">
                                    <div className="inline-flex items-center gap-1.5 bg-indigo-50 text-indigo-600 px-3 py-1 rounded-lg">
                                      <Truck size={10} />
                                      <span className="text-[9px] font-black uppercase tracking-tighter">{o.trackingCode}</span>
                                    </div>
                                    {logisticsConfig.isSandbox && (
                                      <span className="text-[7px] font-black uppercase tracking-widest text-amber-600 bg-amber-50 px-1 py-0.5 rounded border border-amber-200">
                                        Test
                                      </span>
                                    )}
                                    {o.shippingLabelUrl && (
                                      <a href={o.shippingLabelUrl} target="_blank" rel="noopener noreferrer" className="text-[8px] font-black text-indigo-400 hover:text-indigo-600 uppercase tracking-widest flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                        <Printer size={10} /> Imprimir
                                      </a>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-[9px] font-bold text-slate-300 uppercase tracking-widest italic">Aguardando</span>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                                <div className="flex justify-end gap-2">
                                  {/* Print button — expanded and green when label url exists */}
                                  {(o.shippingLabelUrl || o.labelId) && (
                                    <a
                                      href={o.shippingLabelUrl || '#'}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-600 hover:text-white transition-all shadow-sm flex items-center justify-center gap-2 px-4"
                                      title="Imprimir Etiqueta (Já Gerada)"
                                      onClick={(e) => {
                                        if (!o.shippingLabelUrl) {
                                          e.preventDefault();
                                          handleSyncTracking(o);
                                        }
                                      }}
                                    >
                                      <Printer size={18} />
                                      <span className="text-[10px] font-black uppercase tracking-tighter">Gerada</span>
                                    </a>
                                  )}
                                  {/* Generate button — per-order loading state prevents duplicate clicks */}
                                  {!o.shippingLabelUrl && !o.labelId && o.status === OrderStatus.APPROVED && (
                                    <button
                                      onClick={() => handleGenerateLabel(o.id)}
                                      disabled={generatingLabelOrderId !== null}
                                      className={`p-2.5 rounded-xl transition-all shadow-sm flex items-center justify-center ${generatingLabelOrderId === o.id
                                        ? 'bg-indigo-600 text-white cursor-not-allowed opacity-80'
                                        : generatingLabelOrderId !== null
                                          ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                          : 'bg-amber-100 text-amber-700 hover:bg-amber-500 hover:text-white'
                                        }`}
                                      title={generatingLabelOrderId === o.id ? 'Gerando etiqueta...' : 'Gerar Etiqueta'}
                                    >
                                      {generatingLabelOrderId === o.id
                                        ? <RefreshCw size={18} className="animate-spin" />
                                        : <Receipt size={18} />}
                                    </button>
                                  )}
                                  <button
                                    onClick={() => setSelectedOrderForView(o)}
                                    className="p-2.5 text-slate-400 hover:text-[#002b5c] hover:bg-slate-100 rounded-xl transition-all"
                                    title="Ver Detalhes"
                                  >
                                    <ArrowRight size={20} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        {totalPages > 1 && (
                          <tr>
                            <td colSpan={7} className="px-4 py-2.5 bg-slate-50 border-t border-slate-100">
                              <div className="flex items-center justify-between">
                                <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Página {ordersPage} de {totalPages}</p>
                                <div className="flex gap-2">
                                  <button disabled={ordersPage === 1} onClick={(e) => { e.stopPropagation(); setOrdersPage(p => p - 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowLeft size={16} /></button>
                                  <button disabled={ordersPage === totalPages} onClick={(e) => { e.stopPropagation(); setOrdersPage(p => p + 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowRight size={16} /></button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  );
                })()}
              </div>

              {selectedOrderForView && (
                <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-md animate-in fade-in duration-300">
                  <div className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col max-h-[90vh]">
                    {/* Cabeçalho do Modal */}
                    <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-[#002b5c] text-white rounded-xl flex items-center justify-center shadow-lg"><Receipt size={18} /></div>
                        <div>
                          <h3 className="text-base font-black text-[#002b5c] italic tracking-tight">Pedido #{selectedOrderForView.id.slice(-8).toUpperCase()}</h3>
                          <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">Registrado em {new Date(selectedOrderForView.createdAt).toLocaleString('pt-BR')}</p>
                          <OrderCampaignBadge order={selectedOrderForView} products={products} />
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${(selectedOrderForView.status === OrderStatus.APPROVED && !selectedOrderForView.shippingLabelUrl) ? 'bg-[#5c56e9]/10 text-[#5c56e9]' :
                          (selectedOrderForView.status === OrderStatus.APPROVED || selectedOrderForView.status === OrderStatus.LABEL_GENERATED || selectedOrderForView.status === OrderStatus.PRINT_LABEL) ? 'bg-blue-50 text-blue-700' :
                            selectedOrderForView.status === OrderStatus.PENDING ? 'bg-orange-50 text-orange-700' :
                              selectedOrderForView.status === OrderStatus.IN_TRANSIT ? 'bg-cyan-50 text-cyan-700' :
                                selectedOrderForView.status === OrderStatus.DELIVERED ? 'bg-emerald-50 text-emerald-700' :
                                  'bg-red-50 text-red-700'
                          }`}>
                          {selectedOrderForView.status === OrderStatus.APPROVED ? (
                            (Date.now() - new Date(selectedOrderForView.createdAt).getTime()) / 1000 < 15 ? 'Pagamento em processamento' :
                              (selectedOrderForView.shippingLabelUrl ? 'Preparando Envio' : 'Pagamento Aprovado')
                          ) :
                            selectedOrderForView.status === OrderStatus.PENDING ? (selectedOrderForView.paymentStatus === 'approved' || selectedOrderForView.paymentStatus === 'in_process' || selectedOrderForView.paymentStatus === 'processing' || selectedOrderForView.paymentStatus === 'pending' ? 'Pagamento em processamento' : 'Aguardando Pagamento') :
                              (selectedOrderForView.status === OrderStatus.LABEL_GENERATED || selectedOrderForView.status === OrderStatus.PRINT_LABEL) ? 'Preparando Envio' :
                                selectedOrderForView.status === OrderStatus.IN_TRANSIT ? 'Postado' :
                                  selectedOrderForView.status === OrderStatus.DELIVERED ? 'Entregue' :
                                    selectedOrderForView.status === OrderStatus.CANCELLED ? 'Cancelado' : 'Estornado'}
                        </span>
                        <button onClick={() => { setSelectedOrderForView(null); setOrderViewTab('logistics'); }} className="p-1.5 bg-white border border-slate-200 text-slate-400 hover:text-red-500 rounded-lg transition-all hover:rotate-90"><X size={14} /></button>
                      </div>
                    </div>

                    {/* Navegação por Abas */}
                    <div className="px-4 py-2 bg-white border-b border-slate-100 flex gap-2 overflow-x-auto scrollbar-hide">
                      {[
                        { id: 'logistics', label: 'Logística & Envio', icon: <Truck size={12} /> },
                        { id: 'items', label: 'Produtos', icon: <BoxIcon size={12} /> },
                        { id: 'buyer', label: 'Cliente & Rede', icon: <UserIcon size={12} /> },
                        { id: 'payment', label: 'Pagamento', icon: <CreditCard size={12} /> },
                        { id: 'actions', label: 'Ações Administrativas', icon: <Settings size={12} /> }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setOrderViewTab(tab.id as any)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${orderViewTab === tab.id ? 'bg-blue-50 text-[#002b5c] border border-blue-100/50 shadow-sm' : 'text-slate-400 hover:bg-slate-50'}`}
                        >
                          {tab.icon} {tab.label}
                        </button>
                      ))}
                    </div>

                    {/* Conteúdo da Aba Ativa */}
                    <div className="flex-1 overflow-y-auto p-4 bg-slate-50/30">
                      {orderViewTab === 'logistics' && (
                        <div className="space-y-4">
                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                  <Truck size={12} className="text-[#002b5c]" />
                                </div>
                                <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Logística & Envio — Super Frete</p>
                              </div>
                              {(selectedOrderForView.shippingLabelUrl || selectedOrderForView.labelId) && (
                                <div className="flex items-center gap-2">
                                  <span className="text-[8px] font-black text-white bg-emerald-500/80 px-2 py-0.5 rounded-lg uppercase tracking-widest flex items-center gap-1">
                                    <Check size={8} /> {selectedOrderForView.shippingLabelUrl ? 'Etiqueta Pronta' : 'Emitida'}
                                  </span>
                                  {selectedOrderForView.shippingLabelUrl ? (
                                    <a
                                      href={selectedOrderForView.shippingLabelUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 text-slate-500 border border-slate-200 text-[8px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg transition-all"
                                    >
                                      <Printer size={9} /> Imprimir
                                    </a>
                                  ) : selectedOrderForView.labelId ? (
                                    <button
                                      onClick={() => handleSyncTracking(selectedOrderForView)}
                                      disabled={isSyncingTracking}
                                      className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 text-slate-500 border border-slate-200 text-[8px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg transition-all"
                                    >
                                      {isSyncingTracking ? <RefreshCw size={9} className="animate-spin" /> : <RefreshCw size={9} />}
                                      Recuperar
                                    </button>
                                  ) : null}
                                </div>
                              )}
                            </div>
                            <div className="p-4">

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Emissão de Etiqueta</p>
                                  <div className="space-y-2">
                                  <button
                                    disabled={isGeneratingLabel || !!(selectedOrderForView.shippingLabelUrl || selectedOrderForView.labelId) || selectedOrderForView.status !== OrderStatus.APPROVED}
                                    onClick={() => handleGenerateLabel(selectedOrderForView.id)}
                                    className={`w-full py-2.5 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all flex items-center justify-center gap-2 shadow-sm ${(selectedOrderForView.shippingLabelUrl || selectedOrderForView.labelId)
                                      ? "bg-emerald-50 text-emerald-600 border border-emerald-100 cursor-not-allowed"
                                      : "bg-teal-50 border border-teal-200 text-teal-700 hover:bg-teal-100"
                                      }`}
                                  >
                                    {isGeneratingLabel ? <Clock className="animate-spin" size={14} /> : (selectedOrderForView.shippingLabelUrl || selectedOrderForView.labelId) ? <Check size={14} strokeWidth={3} /> : <Receipt size={14} />}
                                    {isGeneratingLabel ? "Processando API..." : (selectedOrderForView.shippingLabelUrl || selectedOrderForView.labelId) ? "Etiqueta já Emitida" : "Gerar Etiqueta Super Frete"}
                                  </button>

                                  {(selectedOrderForView.shippingLabelUrl || selectedOrderForView.labelId) && (
                                    <div className="bg-teal-50 p-3 rounded-xl border border-teal-100 flex items-center gap-3">
                                      <div className="w-8 h-8 bg-teal-600 text-white rounded-xl flex items-center justify-center flex-shrink-0"><Check size={14} strokeWidth={3} /></div>
                                      <div className="flex-1 min-w-0">
                                        <p className="text-[8px] font-black text-teal-500 uppercase tracking-widest mb-0.5">Código de Rastreio — {selectedOrderForView.carrier || 'SuperFrete'}</p>
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          {selectedOrderForView.trackingCode ? (
                                            <span className="text-sm font-black text-slate-900 tracking-widest font-mono">{selectedOrderForView.trackingCode}</span>
                                          ) : (
                                            <span className="text-[10px] text-teal-400 font-bold uppercase tracking-widest">Aguardando emissão</span>
                                          )}
                                          {selectedOrderForView.trackingCode && getTrackingUrl(selectedOrderForView.trackingCode, selectedOrderForView.carrier, selectedOrderForView.shippingServiceId) && (
                                            <a
                                              href={getTrackingUrl(selectedOrderForView.trackingCode, selectedOrderForView.carrier, selectedOrderForView.shippingServiceId)!}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-teal-700 hover:text-teal-800 bg-white border border-teal-200 px-2 py-0.5 rounded-lg transition-all"
                                            >
                                              Rastrear <ExternalLink size={8} strokeWidth={3} />
                                            </a>
                                          )}
                                          {logisticsConfig.isSandbox && (
                                            <span className="text-[9px] text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 uppercase tracking-widest font-black">Homologação</span>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                  </div>
                                </div>

                                <div className="space-y-2">
                                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Histórico de Movimentação</p>
                                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 min-h-[110px] max-h-40 overflow-y-auto space-y-3">
                                    {getDisplayTrackingHistory(selectedOrderForView).length > 0 ? (
                                      getDisplayTrackingHistory(selectedOrderForView).map((event, idx) => {
                                        const isDelivered = event.status.toLowerCase().includes('entregue') || event.status.toLowerCase() === 'delivered';
                                        const isCancelled = event.status.toLowerCase().includes('cancelado') || event.status.toLowerCase().includes('cancelada') || event.status.toLowerCase() === 'cancelled' || event.status.toLowerCase() === 'canceled';
                                        return (
                                          <div key={idx} className="flex gap-2.5 relative">
                                            {idx < getDisplayTrackingHistory(selectedOrderForView).length - 1 && <div className="absolute left-1.5 top-5 w-px h-full bg-teal-100" />}
                                            <div className={`w-3 h-3 rounded-full mt-0.5 shrink-0 ${idx === 0
                                              ? isDelivered ? 'bg-emerald-500' : isCancelled ? 'bg-rose-500' : 'bg-teal-600'
                                              : 'bg-teal-200'
                                              }`} />
                                            <div className="space-y-0.5">
                                              <p className={`text-[9px] font-black uppercase leading-none ${idx === 0
                                                ? isDelivered ? 'text-emerald-600' : isCancelled ? 'text-rose-600' : 'text-teal-600'
                                                : 'text-slate-400'
                                                }`}>{event.status}</p>
                                              <p className="text-xs font-bold text-slate-700 leading-tight">{event.description}</p>
                                              <p className="text-[9px] text-slate-400 font-medium">{event.date} • {event.location}</p>
                                            </div>
                                          </div>
                                        );
                                      })
                                    ) : (
                                      <div className="flex flex-col items-center justify-center h-full text-slate-300 italic py-6 gap-1">
                                        <Truck size={22} />
                                        <p className="text-[9px] uppercase font-black">Aguardando Postagem</p>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </section>
                        </div>
                      )}

                      {orderViewTab === 'items' && (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                          {/* Itens */}
                          <div className="lg:col-span-8">
                            <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                              <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                    <BoxIcon size={12} className="text-[#002b5c]" />
                                  </div>
                                  <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Itens Comprados</p>
                                </div>
                                {selectedOrderForView.campaignId && campaigns && campaigns.find(c => c.id === selectedOrderForView.campaignId) && (
                                  <span className="bg-purple-50 text-purple-700 px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border border-purple-100 flex items-center gap-1.5 shadow-sm">
                                    <Tag size={10} /> Campanha: {campaigns.find(c => c.id === selectedOrderForView.campaignId)?.name}
                                  </span>
                                )}
                              </div>
                              <div className="p-4 space-y-2.5">
                                {selectedOrderForView.items.map((item, idx) => {
                                  const prod = products.find(p => p.id === item.productId);
                                  return (
                                    <div key={idx} className="flex items-center gap-3 bg-slate-50 p-3 rounded-xl border border-slate-100 hover:bg-white hover:shadow-md transition-all">
                                      <img src={prod?.images[0]} className="w-11 h-11 bg-white rounded-xl object-contain border border-slate-100 p-1 flex-shrink-0" />
                                      <div className="flex-1 min-w-0">
                                        <h4 className="font-black text-xs text-slate-900 tracking-tight italic truncate">{prod?.name}</h4>
                                        <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">REF: {item.productId.slice(0, 12).toUpperCase()} {item.selectedSize && `• TAM: ${item.selectedSize}`}</p>
                                      </div>
                                      <div className="text-right flex-shrink-0">
                                        <p className="text-[8px] font-bold text-slate-400 uppercase">{item.quantity}× R$ {formatCurrency(item.price)}</p>
                                        <p className="text-sm font-black text-[#002b5c]">R$ {formatCurrency(item.price * item.quantity)}</p>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </section>
                          </div>

                          {/* Resumo */}
                          <div className="lg:col-span-4">
                            <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                              <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                  <Wallet size={12} className="text-[#002b5c]" />
                                </div>
                                <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Resumo de Valores</p>
                              </div>
                              <div className="p-4 space-y-2">
                                {(() => {
                                  const balanceUsed = Number(selectedOrderForView.payment_data?.commissionBalanceUsed || 0);
                                  let gatewayAmount = 0;
                                  if (selectedOrderForView.payment_data?.transaction_amount != null) {
                                    gatewayAmount = Number(selectedOrderForView.payment_data.transaction_amount);
                                  } else if (balanceUsed > 0 && Number(selectedOrderForView.total || 0) >= balanceUsed) {
                                    gatewayAmount = Number(selectedOrderForView.total) - balanceUsed;
                                  } else {
                                    gatewayAmount = Number(selectedOrderForView.total || 0);
                                  }

                                  let grossTotal = Number(selectedOrderForView.total || 0);
                                  if (grossTotal === 0 || (gatewayAmount > 0 && grossTotal === gatewayAmount && balanceUsed > 0)) {
                                    grossTotal = gatewayAmount + balanceUsed;
                                  } else if (grossTotal < balanceUsed) {
                                    grossTotal = gatewayAmount + balanceUsed;
                                  }

                                  const shippingCost = Number(selectedOrderForView.shippingCost || 0);
                                  const itemsSum = (selectedOrderForView.items || []).reduce((acc: number, it: any) => acc + ((it.price || 0) * (it.quantity || 1)), 0);
                                  const discount = Number(selectedOrderForView.discountApplied || 0);
                                  const productsSubtotal = itemsSum > 0 ? itemsSum : Math.max(0, grossTotal - shippingCost + discount);

                                  const rawMethod = String(selectedOrderForView.paymentMethod || (selectedOrderForView as any).payment_method || '').toUpperCase();
                                  const isFullBalance = rawMethod === 'COMMISSION_BALANCE' || rawMethod === 'SALDO' || (balanceUsed > 0 && gatewayAmount === 0);
                                  const isSplit = balanceUsed > 0 && gatewayAmount > 0;

                                  let gatewayLabel = selectedOrderForView.paymentMethod === 'PIX' ? 'PIX' :
                                                     (selectedOrderForView.paymentMethod === 'MERCADO_PAGO' || selectedOrderForView.paymentMethod === 'CARD') ? 'Cartão de Crédito' :
                                                     selectedOrderForView.paymentMethod === 'BOLETO' ? 'Boleto Bancário' :
                                                     isFullBalance ? 'Saldo de Comissões' : selectedOrderForView.paymentMethod || 'Outro';

                                  return (
                                    <>
                                      <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100 flex justify-between items-center">
                                        <span className="text-[9px] font-black text-slate-400 uppercase">Subtotal Produtos</span>
                                        <span className="text-xs font-black text-slate-700">R$ {formatCurrency(productsSubtotal)}</span>
                                      </div>
                                      <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100 flex justify-between items-center">
                                        <span className="text-[9px] font-black text-slate-400 uppercase">Frete Real</span>
                                        <span className="text-xs font-black text-slate-700">R$ {formatCurrency(shippingCost)}</span>
                                      </div>
                                      {discount > 0 && (
                                        <div className="bg-rose-50 rounded-xl px-3 py-2 border border-rose-100 flex justify-between items-center">
                                          <span className="text-[9px] font-black text-rose-500 uppercase">Descontos</span>
                                          <span className="text-xs font-black text-rose-600">- R$ {formatCurrency(discount)}</span>
                                        </div>
                                      )}
                                      <div className="bg-[#002b5c] rounded-xl px-3 py-3 flex justify-between items-center mt-1">
                                        <span className="text-[9px] font-black text-blue-200 uppercase">Total Geral do Pedido</span>
                                        <span className="text-xl font-black text-white tracking-tighter leading-none">R$ {formatCurrency(grossTotal)}</span>
                                      </div>

                                      {/* Detalhamento das Formas de Pagamento no Resumo */}
                                      <div className="pt-2 border-t border-slate-100 space-y-1.5 mt-2">
                                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest px-1">Composição do Pagamento</p>
                                        
                                        {isFullBalance ? (
                                          <div className="bg-emerald-50 rounded-xl px-3 py-2 border border-emerald-200 flex justify-between items-center">
                                            <span className="text-[9px] font-black text-emerald-700 uppercase flex items-center gap-1">
                                              <Wallet size={10} /> Saldo de Comissões (100%)
                                            </span>
                                            <span className="text-xs font-black text-emerald-800">R$ {formatCurrency(balanceUsed || grossTotal)}</span>
                                          </div>
                                        ) : isSplit ? (
                                          <div className="space-y-1.5">
                                            <div className="bg-emerald-50 rounded-xl px-3 py-2 border border-emerald-200 flex justify-between items-center shadow-sm">
                                              <span className="text-[9px] font-black text-emerald-700 uppercase flex items-center gap-1">
                                                <Wallet size={10} /> Saldo de Comissões
                                              </span>
                                              <span className="text-xs font-black text-emerald-800">R$ {formatCurrency(balanceUsed)}</span>
                                            </div>
                                            <div className="bg-blue-50 rounded-xl px-3 py-2 border border-blue-200 flex justify-between items-center shadow-sm">
                                              <span className="text-[9px] font-black text-[#002b5c] uppercase flex items-center gap-1">
                                                <CreditCard size={10} /> {gatewayLabel}
                                              </span>
                                              <span className="text-xs font-black text-[#002b5c]">R$ {formatCurrency(gatewayAmount)}</span>
                                            </div>
                                          </div>
                                        ) : (
                                          <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-200 flex justify-between items-center">
                                            <span className="text-[9px] font-black text-slate-600 uppercase flex items-center gap-1">
                                              <CreditCard size={10} /> {gatewayLabel} (100%)
                                            </span>
                                            <span className="text-xs font-black text-slate-900">R$ {formatCurrency(gatewayAmount || grossTotal)}</span>
                                          </div>
                                        )}
                                      </div>
                                    </>
                                  );
                                })()}
                              </div>
                            </section>
                          </div>
                        </div>
                      )}

                      {orderViewTab === 'buyer' && (
                        <div className="space-y-4">
                          {/* Row 1: Origin + Buyer side-by-side */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                            {/* INFORMAÇÕES DE ORIGEM */}
                            {(() => {
                              const manager = users.find(u => u.id === selectedOrderForView.managerId);
                              const affiliate = users.find(u => u.id === selectedOrderForView.affiliateId);
                              return (
                                <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                                  <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                                    <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                      <Layers size={14} className="text-[#002b5c]" />
                                    </div>
                                    <p className="text-xs font-black uppercase text-slate-800 tracking-wider">Rede de Indicação</p>
                                  </div>
                                  <div className="p-3.5 space-y-2">
                                    {!manager && !affiliate ? (
                                      <div className="flex flex-col items-center justify-center py-4 gap-2">
                                        <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center">
                                          <Layers size={16} className="text-slate-300" />
                                        </div>
                                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest text-center">Venda Direta<br/>Sem Indicação</p>
                                      </div>
                                    ) : (
                                      <div className="space-y-2">
                                        {manager && (
                                          <div className="flex items-center gap-3 p-3 bg-slate-50/60 rounded-2xl border border-slate-100/80">
                                            <div className="w-10 h-10 rounded-full bg-[#001f3f] flex items-center justify-center flex-shrink-0 shadow-sm">
                                              <span className="text-xs font-black text-white">{manager.name?.charAt(0).toUpperCase()}</span>
                                            </div>
                                            <div className="min-w-0 flex-1 leading-tight">
                                              <p className="text-[8px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Líder Direto</p>
                                              <p className="font-extrabold text-[11px] text-slate-800 uppercase truncate leading-none mb-0.5">{manager.name}</p>
                                              <p className="text-[8px] text-slate-400 font-medium truncate">{manager.email}</p>
                                            </div>
                                          </div>
                                        )}
                                        {affiliate && (
                                          <div className="flex items-center gap-3 p-3 bg-[#f0f6ff]/70 rounded-2xl border border-blue-100/60">
                                            <div className="w-10 h-10 rounded-full bg-[#2563eb] flex items-center justify-center flex-shrink-0 shadow-sm">
                                              <span className="text-xs font-black text-white">{affiliate.name?.charAt(0).toUpperCase()}</span>
                                            </div>
                                            <div className="min-w-0 flex-1 leading-tight">
                                              <p className="text-[8px] font-bold text-[#3b82f6] uppercase tracking-wider mb-0.5">Afiliado Responsável</p>
                                              <p className="font-extrabold text-[11px] text-slate-800 uppercase truncate leading-none mb-0.5">{affiliate.name}</p>
                                              <p className="text-[8px] text-slate-400 font-medium truncate">{affiliate.email}</p>
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </section>
                              );
                            })()}

                            {/* DADOS DO COMPRADOR */}
                            {(() => {
                              let c = users.find(u => u.id === selectedOrderForView.customerId);
                              if (!c && selectedOrderForView.customerEmail) {
                                c = users.find(u => u.email?.toLowerCase() === selectedOrderForView.customerEmail.toLowerCase());
                              }
                              let customerCpf = c?.cpf || '';
                              let customerPhone = c?.phone || '';
                              let customerName = c?.name || selectedOrderForView.customerName || 'Visitante';
                              let customerEmail = c?.email || selectedOrderForView.customerEmail || '---';
                              if (!customerCpf) {
                                const reqId = selectedOrderForView.paymentData?.affiliate_request_id;
                                const req = affiliateRequests?.find(r =>
                                  (reqId && r.id === reqId) ||
                                  (selectedOrderForView.customerEmail && (r.data as any)?.email?.toLowerCase() === selectedOrderForView.customerEmail.toLowerCase())
                                );
                                if (req && (req.data as any)?.cpf) {
                                  customerCpf = (req.data as any).cpf;
                                  if (!customerPhone) customerPhone = (req.data as any).phone || '';
                                  if (customerName === 'Visitante') customerName = (req.data as any).name || customerName;
                                }
                              }
                              const initials = customerName.split(' ').map((n: string) => n[0]).slice(0, 2).join('').toUpperCase();
                              return (
                                <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                                  <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                                    <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                      <UserIcon size={12} className="text-[#002b5c]" />
                                    </div>
                                    <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Dados do Comprador</p>
                                  </div>
                                  <div className="p-4">
                                    {/* Avatar + name */}
                                    <div className="flex items-center gap-3 mb-4">
                                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#002b5c] to-blue-500 flex items-center justify-center flex-shrink-0 shadow">
                                        <span className="text-sm font-black text-white">{initials}</span>
                                      </div>
                                      <div>
                                        <p className="font-black text-sm text-slate-900 uppercase leading-tight">{customerName}</p>
                                        <p className="text-[9px] text-slate-400 font-medium">Comprador</p>
                                      </div>
                                    </div>
                                    {/* Info grid */}
                                    <div className="grid grid-cols-2 gap-2">
                                      <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">E-mail</p>
                                        <p className="font-bold text-[10px] text-slate-700 break-all">{customerEmail}</p>
                                      </div>
                                      <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Telefone</p>
                                        <p className="font-bold text-[10px] text-slate-700">{customerPhone || '---'}</p>
                                      </div>
                                      <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100 col-span-2">
                                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">CPF / CNPJ</p>
                                        <p className="font-bold text-[10px] text-slate-700 font-mono">{customerCpf || '---'}</p>
                                      </div>
                                    </div>
                                  </div>
                                </section>
                              );
                            })()}
                          </div>

                          {/* Row 2: Shipping Address (full width) */}
                          {selectedOrderForView.shippingAddress && (() => {
                            const addr = selectedOrderForView.shippingAddress;
                            return (
                              <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                                <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                      <MapPin size={12} className="text-[#002b5c]" />
                                    </div>
                                    <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Endereço de Entrega</p>
                                  </div>
                                  <button
                                    onClick={() => {
                                      const text = `${addr.street}, ${addr.number}${addr.complement ? ' - ' + addr.complement : ''}\n${addr.neighborhood}\n${addr.city} - ${addr.state}\nCEP: ${addr.zipCode}`;
                                      navigator.clipboard.writeText(text);
                                      setSuccessMessage('Endereço copiado!');
                                      setTimeout(() => setSuccessMessage(null), 3000);
                                    }}
                                    className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 text-slate-500 border border-slate-200 text-[8px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg transition-all"
                                  >
                                    <Copy size={9} /> Copiar
                                  </button>
                                </div>
                                <div className="p-4">
                                  <div className="flex flex-wrap items-start gap-3">
                                    <div className="flex-1 min-w-[160px]">
                                      <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">Logradouro</p>
                                      <p className="font-black text-sm text-slate-900 uppercase leading-tight">{addr.street}, {addr.number}{addr.complement && ` - ${addr.complement}`}</p>
                                    </div>
                                    <div>
                                      <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">Bairro</p>
                                      <p className="font-bold text-[11px] text-slate-700 uppercase">{addr.neighborhood}</p>
                                    </div>
                                    <div>
                                      <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">Cidade / Estado</p>
                                      <p className="font-bold text-[11px] text-slate-700 uppercase">{addr.city} / {addr.state}</p>
                                    </div>
                                    <div>
                                      <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">CEP</p>
                                      <p className="font-mono font-black text-[11px] text-slate-900 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-lg">{addr.zipCode}</p>
                                    </div>
                                  </div>
                                </div>
                              </section>
                            );
                          })()}
                          {/* Row 3: Comissões Geradas da Venda */}
                          {(() => {
                            const orderComms = commissions.filter(c => c.orderId === selectedOrderForView.id);
                            const manager = users.find(u => u.id === selectedOrderForView.managerId);
                            const affiliate = users.find(u => u.id === selectedOrderForView.affiliateId);
                            const hasAffiliate = !!(affiliate || manager);
                            const netSales = Math.max(0, selectedOrderForView.total - (selectedOrderForView.shippingCost || 0));

                            return (
                              <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                                <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <div className="w-6 h-6 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center">
                                      <DollarSign size={12} className="text-emerald-600" />
                                    </div>
                                    <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Cálculo de Comissões da Venda</p>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-[9px] font-bold text-slate-400">Base Líquida: R$ {formatCurrency(netSales)}</span>
                                    <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase ${
                                      orderComms.length > 0 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500'
                                    }`}>
                                      {orderComms.length} {orderComms.length === 1 ? 'comissão' : 'comissões'}
                                    </span>
                                  </div>
                                </div>
                                <div className="p-4 space-y-3">
                                  {orderComms.length > 0 ? (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                      {orderComms.map((comm) => {
                                        const commUser = users.find(u => u.id === comm.userId);
                                        const isDirect = comm.type === 'DIRECT';
                                        const commPercent = netSales > 0 ? Math.round(((comm.amount / netSales) * 100) * 10) / 10 : 0;
                                        const percentFormatted = commPercent.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 1 }) + '%';
                                        return (
                                          <div key={comm.id} className="p-3 bg-slate-50/70 rounded-xl border border-slate-100 flex items-center justify-between gap-3">
                                            <div className="min-w-0 flex-1">
                                              <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                                                <span className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded ${
                                                  isDirect ? 'bg-blue-50 text-blue-700 border border-blue-100' : 'bg-indigo-50 text-indigo-700 border border-indigo-100'
                                                }`}>
                                                  {isDirect ? 'Comissão Direta' : 'Comissão de Equipe'}
                                                </span>
                                                <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                  {percentFormatted}
                                                </span>
                                                <span className={`text-[8px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                                  comm.status === 'RELEASED' ? 'bg-emerald-50 text-emerald-700' :
                                                  comm.status === 'BLOCKED' ? 'bg-rose-50 text-rose-700' :
                                                  'bg-amber-50 text-amber-700'
                                                }`}>
                                                  {comm.status === 'RELEASED' ? 'Liberado' : comm.status === 'BLOCKED' ? 'Bloqueado' : 'Pendente'}
                                                </span>
                                              </div>
                                              <p className="font-extrabold text-xs text-slate-900 uppercase truncate leading-tight">
                                                {commUser?.name || 'Afiliado'}
                                              </p>
                                              <p className="text-[8px] text-slate-400 font-medium truncate">{commUser?.email}</p>
                                              {comm.releaseDate && (
                                                <p className="text-[8px] text-slate-400 font-medium mt-0.5">
                                                  Liberação: {new Date(comm.releaseDate).toLocaleDateString('pt-BR')}
                                                </p>
                                              )}
                                            </div>
                                            <div className="text-right flex-shrink-0">
                                              <p className="text-[8px] font-bold text-slate-400 uppercase">Valor ({percentFormatted})</p>
                                              <p className="text-base font-black text-emerald-600">R$ {formatCurrency(comm.amount)}</p>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  ) : hasAffiliate ? (
                                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 bg-amber-50/50 rounded-xl border border-amber-200/60">
                                      <div className="space-y-0.5 text-center sm:text-left">
                                        <p className="text-xs font-black text-amber-900 uppercase">Comissões aguardando processamento</p>
                                        <p className="text-[10px] text-amber-700">Este pedido possui indicação, mas as comissões ainda não constam no banco de dados.</p>
                                      </div>
                                      <button
                                        onClick={() => {
                                          if (confirm('Deseja disparar o recálculo de comissões para este pedido agora?')) {
                                            onUpdateOrderStatus(selectedOrderForView.id, selectedOrderForView.status);
                                            setSuccessMessage('Comando de recálculo disparado!');
                                            setTimeout(() => setSuccessMessage(null), 5000);
                                          }
                                        }}
                                        className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[9px] font-black uppercase tracking-wider transition-all whitespace-nowrap shadow-sm"
                                      >
                                        Processar Comissões
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="text-center py-3 text-slate-400">
                                      <p className="text-[10px] font-bold uppercase tracking-wider">Venda direta sem afiliado vinculado (sem comissões geradas).</p>
                                    </div>
                                  )}
                                </div>
                              </section>
                            );
                          })()}
                        </div>
                      )}

                      {orderViewTab === 'payment' && (
                        <div className="max-w-lg mx-auto space-y-4">
                          {(() => {
                            const balanceUsed = Number(selectedOrderForView.payment_data?.commissionBalanceUsed || 0);
                            let gatewayAmount = 0;
                            if (selectedOrderForView.payment_data?.transaction_amount != null) {
                              gatewayAmount = Number(selectedOrderForView.payment_data.transaction_amount);
                            } else if (balanceUsed > 0 && Number(selectedOrderForView.total || 0) >= balanceUsed) {
                              gatewayAmount = Number(selectedOrderForView.total) - balanceUsed;
                            } else {
                              gatewayAmount = Number(selectedOrderForView.total || 0);
                            }

                            let grossTotal = Number(selectedOrderForView.total || 0);
                            if (grossTotal === 0 || (gatewayAmount > 0 && grossTotal === gatewayAmount && balanceUsed > 0)) {
                              grossTotal = gatewayAmount + balanceUsed;
                            } else if (grossTotal < balanceUsed) {
                              grossTotal = gatewayAmount + balanceUsed;
                            }

                            const rawMethod = String(selectedOrderForView.paymentMethod || (selectedOrderForView as any).payment_method || '').toUpperCase();
                            const isFullBalance = rawMethod === 'COMMISSION_BALANCE' || rawMethod === 'SALDO' || (balanceUsed > 0 && gatewayAmount === 0);
                            const isSplit = balanceUsed > 0 && gatewayAmount > 0;
                            const hasBalance = isFullBalance || balanceUsed > 0;
                            const hasGateway = gatewayAmount > 0 || !!selectedOrderForView.paymentId || !isFullBalance;

                            let gatewayLabel = selectedOrderForView.paymentMethod === 'PIX' ? 'PIX' :
                                               (selectedOrderForView.paymentMethod === 'MERCADO_PAGO' || selectedOrderForView.paymentMethod === 'CARD') ? 'Cartão de Crédito' :
                                               selectedOrderForView.paymentMethod === 'BOLETO' ? 'Boleto Bancário' :
                                               isFullBalance ? 'Saldo de Comissões' : selectedOrderForView.paymentMethod || 'Gateway';

                            const isApproved = selectedOrderForView.status === OrderStatus.APPROVED ||
                                               selectedOrderForView.status === OrderStatus.LABEL_GENERATED ||
                                               selectedOrderForView.status === OrderStatus.PRINT_LABEL ||
                                               selectedOrderForView.status === OrderStatus.IN_TRANSIT ||
                                               selectedOrderForView.status === OrderStatus.DELIVERED;
                            const isCancelled = selectedOrderForView.status === OrderStatus.CANCELLED;
                            const isRefunded = selectedOrderForView.status === OrderStatus.REFUNDED;

                            const effectiveStatusText = isRefunded ? 'Estornado' :
                                                        isCancelled ? 'Cancelado' :
                                                        (isApproved || selectedOrderForView.paymentStatus === 'approved') ? 'Aprovado' :
                                                        (selectedOrderForView.paymentStatus === 'in_process' || selectedOrderForView.paymentStatus === 'processing') ? 'Em Processamento' :
                                                        'Pendente';

                            const effectiveStatusColor = isRefunded ? 'bg-slate-100 text-slate-700 border-slate-200' :
                                                         isCancelled ? 'bg-rose-50 text-rose-700 border-rose-200' :
                                                         (isApproved || selectedOrderForView.paymentStatus === 'approved') ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                                                         'bg-amber-50 text-amber-700 border-amber-200';

                            return (
                              <>
                                {/* Card Principal: Composição do Pagamento */}
                                <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                                  <div className="bg-[#002b5c] px-4 py-3 text-white flex justify-between items-center">
                                    <div className="flex items-center gap-2">
                                      <Wallet size={16} className="text-blue-200" />
                                      <p className="text-[10px] font-black uppercase tracking-widest text-white">Composição do Pagamento</p>
                                    </div>
                                    <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-white/20 text-white tracking-widest">
                                      {isSplit ? 'Pagamento Dividido (Split)' : isFullBalance ? '100% Saldo' : '100% ' + gatewayLabel}
                                    </span>
                                  </div>

                                  <div className="p-4 space-y-3">
                                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 flex justify-between items-center">
                                      <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider">Total Geral do Pedido</span>
                                      <span className="text-xl font-black text-[#002b5c] tracking-tight">R$ {formatCurrency(grossTotal)}</span>
                                    </div>

                                    {/* Grid de divisão de valores */}
                                    <div className={`grid gap-2.5 ${isSplit ? 'grid-cols-2' : 'grid-cols-1'}`}>
                                      {hasBalance && (
                                        <div className="bg-emerald-50/90 border border-emerald-200 rounded-xl p-3 flex flex-col justify-between">
                                          <div className="flex items-center justify-between mb-1">
                                            <span className="text-[8px] font-black uppercase tracking-widest text-emerald-700 flex items-center gap-1">
                                              <Wallet size={10} /> Saldo de Comissões
                                            </span>
                                            <span className="text-[8px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 uppercase">
                                              {isSplit ? `${Math.round((balanceUsed / grossTotal) * 100)}%` : '100%'}
                                            </span>
                                          </div>
                                          <p className="text-lg font-black text-emerald-800">R$ {formatCurrency(balanceUsed || grossTotal)}</p>
                                          <p className="text-[8px] text-emerald-600 mt-1">Débito interno na carteira</p>
                                        </div>
                                      )}

                                      {hasGateway && (
                                        <div className="bg-blue-50/90 border border-blue-200 rounded-xl p-3 flex flex-col justify-between">
                                          <div className="flex items-center justify-between mb-1">
                                            <span className="text-[8px] font-black uppercase tracking-widest text-[#002b5c] flex items-center gap-1">
                                              <CreditCard size={10} /> {gatewayLabel}
                                            </span>
                                            <span className="text-[8px] font-bold px-1.5 py-0.2 rounded bg-blue-100 text-[#002b5c] uppercase">
                                              {isSplit ? `${Math.round((gatewayAmount / grossTotal) * 100)}%` : '100%'}
                                            </span>
                                          </div>
                                          <p className="text-lg font-black text-[#002b5c]">R$ {formatCurrency(gatewayAmount)}</p>
                                          <p className="text-[8px] text-blue-600 mt-1">Mercado Pago {selectedOrderForView.installments && selectedOrderForView.installments > 1 ? `(${selectedOrderForView.installments}x)` : ''}</p>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </section>

                                {/* Bloco Detalhado: Saldo de Comissões */}
                                {hasBalance && (
                                  <section className="bg-white border border-emerald-200 rounded-2xl shadow-sm overflow-hidden">
                                    <div className="bg-emerald-50/80 border-b border-emerald-100 px-4 py-3 flex items-center justify-between">
                                      <div className="flex items-center gap-2">
                                        <div className="w-6 h-6 rounded-lg bg-emerald-100 border border-emerald-200 flex items-center justify-center">
                                          <Wallet size={12} className="text-emerald-700" />
                                        </div>
                                        <p className="text-[9px] font-black uppercase text-emerald-900 tracking-widest">
                                          {isSplit ? '1. Pagamento com Saldo de Comissões' : 'Pagamento com Saldo de Comissões'}
                                        </p>
                                      </div>
                                      <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase px-2 py-0.5 rounded border bg-emerald-100 text-emerald-800 border-emerald-200">
                                        <CheckCircle size={10} /> Debitado
                                      </span>
                                    </div>
                                    <div className="p-4 space-y-2">
                                      <div className="grid grid-cols-2 gap-2">
                                        <div className="bg-emerald-50/50 rounded-xl px-3 py-2 border border-emerald-100">
                                          <p className="text-[8px] font-black text-emerald-600 uppercase tracking-widest mb-0.5">Valor Pago com Saldo</p>
                                          <p className="font-black text-base text-emerald-800">R$ {formatCurrency(balanceUsed || grossTotal)}</p>
                                        </div>
                                        <div className="bg-emerald-50/50 rounded-xl px-3 py-2 border border-emerald-100">
                                          <p className="text-[8px] font-black text-emerald-600 uppercase tracking-widest mb-0.5">Status do Débito</p>
                                          <p className="font-black text-xs uppercase tracking-widest text-emerald-700">Aprovado / Deduzido</p>
                                        </div>
                                      </div>
                                      <div className="bg-slate-50 rounded-xl px-3 py-2.5 border border-slate-100 space-y-1">
                                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Registro Interno de Débito (PIX Key)</p>
                                        <p className="font-mono text-xs font-bold text-slate-700 break-all">PAGAMENTO_PEDIDO_{selectedOrderForView.id}</p>
                                        <p className="text-[9px] text-slate-500">Este valor foi debitado diretamente da carteira digital do comprador.</p>
                                      </div>
                                    </div>
                                  </section>
                                )}

                                {/* Bloco Detalhado: Gateway Mercado Pago (PIX / Cartão) */}
                                {hasGateway && (
                                  <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                                    <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between">
                                      <div className="flex items-center gap-2">
                                        <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                          <CreditCard size={12} className="text-[#002b5c]" />
                                        </div>
                                        <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">
                                          {isSplit ? `2. Pagamento via ${gatewayLabel}` : `Dados do Pagamento via ${gatewayLabel}`}
                                        </p>
                                      </div>
                                      <span className={`inline-flex items-center gap-1 text-[9px] font-black uppercase px-2 py-0.5 rounded border ${effectiveStatusColor}`}>
                                        {effectiveStatusText === 'Aprovado' && <CheckCircle size={10} />}
                                        {effectiveStatusText}
                                      </span>
                                    </div>
                                    <div className="p-4 space-y-2">
                                      <div className="grid grid-cols-2 gap-2">
                                        <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                                          <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Valor Pago via {gatewayLabel}</p>
                                          <p className="font-black text-base text-[#002b5c]">R$ {formatCurrency(gatewayAmount)}</p>
                                        </div>
                                        <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                                          <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Forma / Parcelas</p>
                                          <p className="font-black text-xs text-slate-800 uppercase">
                                            {gatewayLabel} {selectedOrderForView.installments && selectedOrderForView.installments > 1 ? `• ${selectedOrderForView.installments}x` : '• À vista'}
                                          </p>
                                        </div>
                                      </div>

                                      {selectedOrderForView.paymentId ? (
                                        <div className="bg-[#002b5c] rounded-xl px-3 py-2.5 text-white">
                                          <p className="text-[8px] font-black text-blue-200 uppercase tracking-widest mb-0.5">ID Transação Mercado Pago</p>
                                          <p className="font-mono text-xs font-black break-all">{selectedOrderForView.paymentId}</p>
                                        </div>
                                      ) : null}

                                      <div className="grid grid-cols-2 gap-2">
                                        <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                                          <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Status Gateway</p>
                                          <p className="font-black text-xs uppercase tracking-widest text-slate-900">{effectiveStatusText}</p>
                                        </div>
                                        <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                                          <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Detalhes do Gateway</p>
                                          <p className="font-bold text-[9px] uppercase text-slate-700 truncate">
                                            {selectedOrderForView.paymentStatusDetail?.replace(/_/g, ' ') || 'Processado via Mercado Pago'}
                                          </p>
                                        </div>
                                      </div>
                                    </div>
                                  </section>
                                )}
                              </>
                            );
                          })()}
                        </div>
                      )}

                      {orderViewTab === 'actions' && (
                        <div className="max-w-lg mx-auto">
                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                <Settings size={12} className="text-[#002b5c]" />
                              </div>
                              <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Ações Administrativas</p>
                            </div>
                            <div className="p-4">
                            <div className="grid grid-cols-1 gap-2">
                                {selectedOrderForView.status !== OrderStatus.APPROVED && (
                                  <button
                                    onClick={() => {
                                      onUpdateOrderStatus(selectedOrderForView.id, OrderStatus.APPROVED);
                                      setSelectedOrderForView(prev => {
                                        if (!prev) return prev;
                                        const updated = { ...prev, status: OrderStatus.APPROVED };
                                        if (prev.status === OrderStatus.CANCELLED) {
                                          updated.labelId = undefined;
                                          updated.trackingCode = undefined;
                                          updated.trackingHistory = [];
                                          updated.shippingLabelUrl = undefined;
                                        }
                                        return updated;
                                      });
                                    }}
                                    className="w-full bg-green-600 text-white py-2 rounded-lg font-black text-[9px] uppercase tracking-widest flex items-center justify-center gap-1.5 hover:bg-green-700 transition-all shadow-md"
                                  >
                                    <CheckCircle size={14} /> Aprovar Pedido
                                  </button>
                                )}
                                {selectedOrderForView.status !== OrderStatus.CANCELLED && (
                                  <button
                                    onClick={() => {
                                      if (confirm("Deseja realmente cancelar este pedido?")) {
                                        onUpdateOrderStatus(selectedOrderForView.id, OrderStatus.CANCELLED);
                                        setSelectedOrderForView({ ...selectedOrderForView, status: OrderStatus.CANCELLED });
                                      }
                                    }}
                                    className="w-full bg-white border border-red-200 text-red-600 py-2 rounded-lg font-black text-[9px] uppercase tracking-widest flex items-center justify-center gap-1.5 hover:bg-red-50 transition-all"
                                  >
                                    <Ban size={14} /> Cancelar Pedido
                                  </button>
                                )}
                                {selectedOrderForView.status === OrderStatus.APPROVED && (
                                  <button
                                    onClick={() => {
                                      if (confirm("Deseja realizar o estorno deste pedido?")) {
                                        onUpdateOrderStatus(selectedOrderForView.id, OrderStatus.REFUNDED);
                                        setSelectedOrderForView({ ...selectedOrderForView, status: OrderStatus.REFUNDED });
                                      }
                                    }}
                                    className="w-full bg-white border border-slate-200 text-slate-600 py-2 rounded-lg font-black text-[9px] uppercase tracking-widest flex items-center justify-center gap-1.5 hover:bg-slate-50 transition-all"
                                  >
                                    <ArrowRight size={14} className="rotate-180" /> Estornar Pedido
                                  </button>
                                )}
                                {selectedOrderForView.status === OrderStatus.APPROVED && !selectedOrderForView.commissionCalculated && selectedOrderForView.affiliateId && (
                                  <button
                                    onClick={() => {
                                      if (confirm("Deseja processar as comissões deste pedido agora?")) {
                                        onUpdateOrderStatus(selectedOrderForView.id, OrderStatus.APPROVED);
                                        setSuccessMessage("Processamento de comissões disparado!");
                                        setTimeout(() => setSuccessMessage(null), 5000);
                                      }
                                    }}
                                    className="w-full bg-blue-600 text-white py-2 rounded-lg font-black text-[9px] uppercase tracking-widest flex items-center justify-center gap-1.5 hover:bg-blue-700 transition-all shadow-md"
                                  >
                                    <Wallet size={14} /> Processar Comissões
                                  </button>
                                )}
                              </div>
                            </div>
                          </section>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

  );
};

export default AdminOrders;
