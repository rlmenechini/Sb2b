
import React, { useState, useEffect } from 'react';
import { User, UserRole, Product, CartItem, Order, OrderStatus, Commission, Category, CommissionTier, SiteCustomization, Coupon, Testimonial, AffiliateRequest, WithdrawalRequest, LogisticsConfig, PaymentConfig } from './types';
import { PRODUCTS, MOCK_USERS, MOCK_ORDERS, COMMISSION_RULES, CATEGORIES, INITIAL_TIERS, MOCK_TESTIMONIALS } from './constants';
import StoreView from './views/StoreView';
import DashboardView from './views/DashboardView';
import AdminView from './views/AdminView';
import CheckoutView from './views/CheckoutView';
import ProductDetailView from './views/ProductDetailView';
import CustomerDashboardView from './views/CustomerDashboardView';
import LoginView from './views/LoginView';
import AboutView from './views/AboutView';
import SecurityView from './views/SecurityView';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import SupabaseConnectionTest from './src/SupabaseConnectionTest';
import { supabase } from './src/lib/supabase';
import { hashPassword } from './src/lib/auth';
import { sendOrderConfirmationEmail } from './src/services/email';

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>(MOCK_USERS);

  // Cart com persistência em localStorage
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const savedCart = localStorage.getItem('onbio_cart');
      return savedCart ? JSON.parse(savedCart) : [];
    } catch {
      return [];
    }
  });
  const [view, setView] = useState<'store' | 'checkout' | 'dashboard' | 'admin' | 'product-detail' | 'customer-dashboard' | 'login' | 'about' | 'security'>('store');
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [activeAffiliate, setActiveAffiliate] = useState<User | null>(null);
  const [orders, setOrders] = useState<Order[]>(MOCK_ORDERS);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [categories, setCategories] = useState<Category[]>(CATEGORIES);
  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [rules, setRules] = useState(COMMISSION_RULES);
  const [tiers, setTiers] = useState<CommissionTier[]>(INITIAL_TIERS);
  const [globalPaymentDays, setGlobalPaymentDays] = useState<number>(7);
  const [testimonials, setTestimonials] = useState<Testimonial[]>(MOCK_TESTIMONIALS);
  const [affiliateRequests, setAffiliateRequests] = useState<AffiliateRequest[]>([]);
  const [withdrawalRequests, setWithdrawalRequests] = useState<WithdrawalRequest[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([
    { id: 'c1', code: 'BEMVINDO', type: 'PERCENT', value: 0.10, usageCount: 0, minOrderValue: 50 },
    { id: 'c2', code: 'ONBIO20', type: 'FIXED', value: 20, usageCount: 0, minOrderValue: 100 }
  ]);

  const [logisticsConfig, setLogisticsConfig] = useState<LogisticsConfig>({
    superFreteToken: '',
    originZipCode: '07033191',
    enabled: false
  });

  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig>({
    mercadopagoAccessToken: '',
    mercadopagoPublicKey: '',
    mercadopagoEnabled: false,
    directPixKey: ''
  });

  const [selectedStoreCategory, setSelectedStoreCategory] = useState<string | null>(null);
  const [redirectAfterLogin, setRedirectAfterLogin] = useState<'checkout' | null>(null);

  const [customization, setCustomization] = useState<SiteCustomization>({
    logo: 'https://storage.googleapis.com/a1aa/image/onbio_logo_placeholder.png',
    banners: [
      'https://images.unsplash.com/photo-1581578731522-7b6349a276fc?auto=format&fit=crop&q=80&w=2000',
      'https://images.unsplash.com/photo-1527515637462-cff94eecc1ac?auto=format&fit=crop&q=80&w=2000'
    ],
    primaryColor: '#002b5c',
    secondaryColor: '#004a99'
  });

  const adminUser = users.find(u => u.role === UserRole.ADMIN);

  // Load data from Supabase on mount
  useEffect(() => {
    const loadData = async () => {
      try {
        // Load orders from Supabase
        const { data: ordersData, error: ordersError } = await supabase
          .from('orders')
          .select(`
            *,
            order_items (*)
          `)
          .order('created_at', { ascending: false });

        if (ordersError) throw ordersError;

        if (ordersData) {
          const formattedOrders = ordersData.map((o: any) => ({
            id: o.id,
            customerId: o.customer_id,
            items: o.order_items.map((item: any) => ({
              productId: item.product_id,
              quantity: item.quantity,
              price: parseFloat(item.price),
              selectedVariation: item.selected_variation,
              selectedSize: item.selected_size
            })),
            total: parseFloat(o.total),
            shippingCost: o.shipping_cost ? parseFloat(o.shipping_cost) : undefined,
            discountApplied: o.discount_applied ? parseFloat(o.discount_applied) : undefined,
            couponCode: o.coupon_code,
            status: o.status,
            paymentMethod: o.payment_method,
            affiliateId: o.affiliate_id,
            managerId: o.manager_id,
            createdAt: o.created_at,
            commissionCalculated: o.commission_calculated,
            trackingCode: o.tracking_code,
            carrier: o.carrier,
            estimatedDelivery: o.estimated_delivery,
            shippingAddress: o.shipping_address,
            shippingLabelUrl: o.shipping_label_url,
            labelId: o.superfrete_label_id,
            trackingHistory: o.tracking_history
          }));

          setOrders(formattedOrders);
        }

        // Load Products
        const { data: prodData } = await supabase.from('products').select('*');
        if (prodData && prodData.length > 0) {
          setProducts(prodData.map((p: any) => ({
            id: p.id,
            name: p.name,
            description: p.description,
            price: parseFloat(p.price),
            images: p.images,
            categoryId: p.category_id,
            subCategoryId: p.sub_category_id,
            stock: p.stock,
            variations: p.variations,
            sizes: p.sizes,
            sizePrices: p.size_prices ? p.size_prices.map((sp: string) => parseFloat(sp)) : undefined,
            weight: p.weight ? parseFloat(p.weight) : undefined,
            width: p.width ? parseFloat(p.width) : undefined,
            height: p.height ? parseFloat(p.height) : undefined,
            length: p.length ? parseFloat(p.length) : undefined,
            sku: p.sku,
            ncm: p.ncm,
            cfop: p.cfop,
            cstCsosn: p.cst_csosn
          })));
        }

        // Load Customization
        const { data: custData } = await supabase.from('site_customization').select('*').limit(1).single();
        if (custData) {
          setCustomization({
            logo: custData.logo,
            banners: custData.banners,
            primaryColor: custData.primary_color,
            secondaryColor: custData.secondary_color
          });
        }

        // Commissions moved to handleAdminLoad

        // Load Categories
        const { data: catData } = await supabase.from('categories').select('*');
        if (catData && catData.length > 0) {
          setCategories(catData.map((c: any) => ({
            id: c.id,
            name: c.name,
            description: c.description,
            iconName: c.icon_name || 'Droplets'
          })));
        }

        // Load Coupons
        const { data: couponData } = await supabase.from('coupons').select('*');
        if (couponData && couponData.length > 0) {
          setCoupons(couponData.map((c: any) => ({
            id: c.id,
            code: c.code,
            type: c.type,
            value: parseFloat(c.value),
            minOrderValue: parseFloat(c.min_order_value),
            usageCount: c.usage_count
          })));
        }

        // Load Testimonials
        const { data: testData } = await supabase.from('testimonials').select('*');
        if (testData && testData.length > 0) {
          setTestimonials(testData.map((t: any) => ({
            id: t.id,
            name: t.name,
            role: t.role,
            content: t.content,
            rating: t.rating,
            avatar: t.avatar,
            status: t.status,
            userId: t.user_id,
            productId: t.product_id
          })));
        }

        // Load Logistics Config Safely
        const { data: logConfig } = await supabase.rpc('get_logistics_config_safely');
        if (logConfig && logConfig.length > 0) {
          const cfg = logConfig[0];
          setLogisticsConfig({
            enabled: cfg.enabled,
            superFreteToken: cfg.super_frete_token,
            originZipCode: cfg.origin_zip_code
          });
        }

        // Load Payment Config Safely
        const { data: payConfigData } = await supabase.rpc('get_payment_config_safely');
        if (payConfigData && payConfigData.length > 0) {
          const cfg = payConfigData[0];
          setPaymentConfig({
            mercadopagoEnabled: cfg.mercadopago_enabled,
            mercadopagoAccessToken: cfg.mercadopago_access_token || '',
            mercadopagoPublicKey: cfg.mercadopago_public_key || '',
            directPixKey: cfg.direct_pix_key || ''
          });
        }

        // Load App Settings (Rules & Global Payment Days)
        const { data: settings } = await supabase.from('app_settings').select('rules, global_payment_days').maybeSingle();
        if (settings) {
          if (settings.rules) setRules(settings.rules);
          if (settings.global_payment_days) setGlobalPaymentDays(settings.global_payment_days);
        }

        // Load Tiers
        const { data: tierData } = await supabase.from('commission_tiers').select('*');
        if (tierData && tierData.length > 0) {
          setTiers(tierData.map((t: any) => ({
            id: t.id,
            name: t.name,
            minSales: parseFloat(t.min_sales),
            managerBonusPercentage: parseFloat(t.manager_bonus_percentage)
          })).sort((a: any, b: any) => a.minSales - b.minSales));
        }

        // Load Affiliate Requests
        const { data: affData } = await supabase.from('affiliate_requests').select('*');
        if (affData && affData.length > 0) {
          setAffiliateRequests(affData.map((r: any) => ({
            id: r.id,
            managerId: r.manager_id,
            status: r.status,
            data: r.data,
            createdAt: r.created_at
          })));
        }

        // Withdrawal Requests moved to handleAdminLoad

        // Load Users (REMOVIDO por segurança: não carregamos todos os usuários no front-end)
        let allUsers: User[] = [];

        // Recuperar Sessão do LocalStorage
        const savedSession = localStorage.getItem('onbio_user_session');
        const savedView = localStorage.getItem('onbio_current_view');

        console.log('[Auth] Verificando sessão salva:', savedSession);

        if (savedSession) {
          try {
            const { id } = JSON.parse(savedSession);
            console.log('[Auth] Tentando restaurar ID:', id);

            // Busca específica do usuário da sessão no Supabase
            const { data: userData, error: userError } = await supabase
              .from('users')
              .select('*')
              .eq('id', id)
              .single();

            if (userData && !userError) {
              const u: User = {
                id: userData.id,
                name: userData.name,
                email: userData.email,
                role: userData.role,
                cpf: userData.cpf,
                rg: userData.rg,
                gender: userData.gender,
                birthDate: userData.birth_date,
                phone: userData.phone,
                affiliateCode: userData.affiliate_code,
                managerId: userData.manager_id,
                address: userData.address,
                bankAccount: userData.bank_account,
                password: userData.password,
                mustResetPassword: userData.must_reset_password,
                joinedAt: userData.joined_at
              };
              setCurrentUser(u);
              console.log('[Auth] Sessão restaurada com sucesso para:', u.email);

              if (savedView) {
                console.log('[Auth] Restaurando visualização:', savedView);
                setView(savedView as any);
              }
            }
          } catch (e) {
            console.error('[Auth] Erro ao processar sessão:', e);
            localStorage.removeItem('onbio_user_session');
          }
        }

        setIsLoadingAuth(false);
        console.log('Dados carregados do Supabase com sucesso');
      } catch (error) {
        console.error('Erro ao carregar dados do Supabase:', error);
        setIsLoadingAuth(false);
      }
    };

    loadData();
  }, []);

  // Persistir View sempre que mudar
  useEffect(() => {
    if (!isLoadingAuth) {
      localStorage.setItem('onbio_current_view', view);
    }
  }, [view, isLoadingAuth]);

  // Persistir carrinho sempre que mudar
  useEffect(() => {
    localStorage.setItem('onbio_cart', JSON.stringify(cart));
  }, [cart]);

  // Realtime subscription for orders
  useEffect(() => {
    const channel = supabase
      .channel('schema-db-changes')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'orders'
        },
        (payload) => {
          const updatedOrder = payload.new as any;
          setOrders(prev => prev.map(o => {
            if (o.id === updatedOrder.id) {
              return {
                ...o,
                status: updatedOrder.status,
                trackingCode: updatedOrder.tracking_code,
                carrier: updatedOrder.carrier,
                estimatedDelivery: updatedOrder.estimated_delivery,
                shippingAddress: updatedOrder.shipping_address,
                shippingLabelUrl: updatedOrder.shipping_label_url,
                labelId: updatedOrder.superfrete_label_id,
                trackingHistory: updatedOrder.tracking_history,
                commissionCalculated: updatedOrder.commission_calculated
              };
            }
            return o;
          }));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    const handleTracking = () => {
      const searchParams = new URLSearchParams(window.location.search);
      let refCode = searchParams.get('ref');

      if (!refCode) {
        const hash = window.location.hash;
        if (hash.includes('ref=')) {
          const hashParams = new URLSearchParams(hash.split('?')[1] || hash.replace('#', '').replace('?', ''));
          refCode = hashParams.get('ref');
        }
      }

      if (refCode) {
        const affiliate = users.find(u => u.affiliateCode?.toUpperCase() === refCode?.toUpperCase());
        if (affiliate) {
          setActiveAffiliate(affiliate);
          localStorage.setItem('onbio_active_affiliate_id', affiliate.id);
        }
      } else {
        const savedId = localStorage.getItem('onbio_active_affiliate_id');
        if (savedId && !activeAffiliate) {
          const affiliate = users.find(u => u.id === savedId);
          if (affiliate) setActiveAffiliate(affiliate);
        }
      }
    };

    handleTracking();
    window.addEventListener('hashchange', handleTracking);
    return () => window.removeEventListener('hashchange', handleTracking);
  }, [users, activeAffiliate]);

  const handleUpdateOrder = async (id: string, updates: Partial<Order>) => {
    try {
      const dbUpdates: any = {};
      if (updates.trackingCode !== undefined) dbUpdates.tracking_code = updates.trackingCode;
      if (updates.carrier !== undefined) dbUpdates.carrier = updates.carrier;
      if (updates.trackingHistory !== undefined) dbUpdates.tracking_history = updates.trackingHistory;
      if (updates.shippingLabelUrl !== undefined) dbUpdates.shipping_label_url = updates.shippingLabelUrl;
      if (updates.labelId !== undefined) dbUpdates.superfrete_label_id = updates.labelId;
      // Status já é tratado em handleUpdateOrderStatus, mas se vier aqui, atualiza tbm
      if (updates.status !== undefined) dbUpdates.status = updates.status;
      if (updates.paymentMethod !== undefined) dbUpdates.payment_method = updates.paymentMethod;

      if (Object.keys(dbUpdates).length > 0) {
        const { error } = await supabase.from('orders').update(dbUpdates).eq('id', id);
        if (error) throw error;
      }

      setOrders(prev => prev.map(o => o.id === id ? { ...o, ...updates } : o));
    } catch (e) { console.error('Error updating order', e); }
  };

  const handleAddUser = async (user: User) => {
    try {
      const sanitize = (s: string) => s.replace(/\D/g, '');
      const sanitizedCpf = sanitize(user.cpf || '');
      if (sanitizedCpf && users.some(u => sanitize(u.cpf || '') === sanitizedCpf)) {
        alert('Este CPF já está cadastrado!');
        return;
      }

      const hashedPassword = user.password ? hashPassword(user.password) : undefined;
      const { error } = await supabase.from('users').insert({
        id: user.id || `u_${Date.now()}`,
        name: user.name,
        email: user.email,
        role: user.role,
        cpf: user.cpf,
        rg: user.rg,
        gender: user.gender,
        birth_date: user.birthDate,
        phone: user.phone,
        affiliate_code: user.affiliateCode,
        manager_id: user.managerId,
        address: user.address,
        bank_account: user.bankAccount,
        password: hashedPassword,
        must_reset_password: user.mustResetPassword,
        joined_at: user.joinedAt || new Date().toISOString()
      });
      if (error) throw error;
      setUsers(prev => [...prev, user]);
      alert('Usuário cadastrado com sucesso!');
    } catch (e) {
      console.error('Error adding user', e);
      alert('Erro ao cadastrar usuário');
    }
  };

  const handleUpdateUser = async (id: string, updates: Partial<User>) => {
    try {
      const dbUpdates: any = {};
      if (updates.name !== undefined) dbUpdates.name = updates.name;
      if (updates.email !== undefined) dbUpdates.email = updates.email;
      if (updates.role !== undefined) {
        dbUpdates.role = updates.role;
        // Se for promovido a Gestor, remove o manager_id para parar de subir comissão pro antigo gestor
        if (updates.role === UserRole.MANAGER) {
          dbUpdates.manager_id = null;
        }
      }
      if (updates.cpf !== undefined) dbUpdates.cpf = updates.cpf;
      if (updates.rg !== undefined) dbUpdates.rg = updates.rg;
      if (updates.gender !== undefined) dbUpdates.gender = updates.gender;
      if (updates.birthDate !== undefined) dbUpdates.birth_date = updates.birthDate;
      if (updates.phone !== undefined) dbUpdates.phone = updates.phone;
      if (updates.affiliateCode !== undefined) dbUpdates.affiliate_code = updates.affiliateCode;
      if (updates.managerId !== undefined && updates.role !== UserRole.MANAGER) dbUpdates.manager_id = updates.managerId;
      if (updates.password !== undefined) dbUpdates.password = hashPassword(updates.password);
      if (updates.mustResetPassword !== undefined) dbUpdates.must_reset_password = updates.mustResetPassword;
      if (updates.address !== undefined) dbUpdates.address = updates.address;
      if (updates.bankAccount !== undefined) dbUpdates.bank_account = updates.bankAccount;
      if (updates.joinedAt !== undefined) dbUpdates.joined_at = updates.joinedAt;

      const { error } = await supabase.from('users').update(dbUpdates).eq('id', id);

      if (error) throw error;
      setUsers(prev => prev.map(u => u.id === id ? { ...u, ...updates } : u));

      if (currentUser && currentUser.id === id) {
        setCurrentUser(prev => prev ? { ...prev, ...updates } : null);
      }

      alert('Usuário atualizado!');
    } catch (e) {
      console.error('Error updating user', e);
      alert('Erro ao atualizar usuário');
    }
  };

  const handleRequestAffiliate = async (request: AffiliateRequest) => {
    try {
      const { error } = await supabase.from('affiliate_requests').insert({
        id: request.id,
        manager_id: request.managerId,
        data: request.data,
        status: 'PENDING',
        created_at: request.createdAt,
        updated_at: new Date().toISOString()
      });
      if (error) throw error;
      setAffiliateRequests(prev => [...prev, request]);
      alert('Solicitação de afiliação enviada com sucesso!');
    } catch (e) {
      console.error('Erro ao solicitar afiliação:', e);
      alert('Erro ao solicitar afiliação. Tente novamente.');
    }
  };

  const handleApproveAffiliate = async (requestId: string) => {
    const request = affiliateRequests.find(r => r.id === requestId);
    if (request) {
      const registrationNumber = Date.now().toString().slice(-6);
      const newUser: User = {
        ...request.data as User,
        id: `u_aff_${registrationNumber}`,
        role: UserRole.AFFILIATE,
        password: 'Onbio123',
        mustResetPassword: true,
        managerId: request.managerId,
        affiliateCode: registrationNumber,
        joinedAt: new Date().toISOString()
      };

      try {
        // 1. Criar Usuário (Insert na tabela users)
        const { error: userError } = await supabase.from('users').insert({
          id: newUser.id,
          name: newUser.name,
          email: newUser.email,
          role: newUser.role,
          cpf: newUser.cpf,
          rg: newUser.rg,
          gender: newUser.gender,
          birth_date: newUser.birthDate,
          phone: newUser.phone,
          affiliate_code: newUser.affiliateCode,
          manager_id: newUser.managerId,
          address: newUser.address,
          bank_account: newUser.bankAccount,
          password: hashPassword(newUser.password!),
          must_reset_password: newUser.mustResetPassword,
          joined_at: newUser.joinedAt
        });

        if (userError) throw userError;

        // 2. Remover Request
        await supabase.from('affiliate_requests').delete().eq('id', requestId);

        setUsers(prev => [...prev, newUser]);
        setAffiliateRequests(prev => prev.filter(r => r.id !== requestId));
        alert(`Afiliação aprovada! O número de registro do novo usuário é ${registrationNumber}. Senha inicial: Onbio123`);
      } catch (e) {
        console.error('Erro ao aprovar afiliação:', e);
        alert('Erro ao aprovar afiliação.');
      }
    }
  };

  const handleRejectAffiliate = async (requestId: string) => {
    try {
      await supabase.from('affiliate_requests').delete().eq('id', requestId);
      setAffiliateRequests(prev => prev.filter(r => r.id !== requestId));
      alert('Solicitação de afiliação rejeitada.');
    } catch (e) {
      console.error('Erro ao rejeitar:', e);
      alert('Erro ao rejeitar afiliação.');
    }
  };

  const handleManualAffiliate = (code: string) => {
    const affiliate = users.find(u => u.affiliateCode?.toUpperCase() === code.toUpperCase());
    if (affiliate) {
      setActiveAffiliate(affiliate);
      localStorage.setItem('onbio_active_affiliate_id', affiliate.id);
      alert(`Referência Ativa: Você está comprando com indicação de ${affiliate.name}`);
    } else {
      alert('Código de afiliado não encontrado. Verifique se o código está correto.');
    }
  };

  const getManagerActiveTier = (managerId: string, currentOrders: Order[]) => {
    const teamMembers = users.filter(u => u.managerId === managerId);
    const teamMemberIds = new Set(teamMembers.map(m => m.id));
    const teamOrders = currentOrders.filter(o => o.status === OrderStatus.APPROVED && o.affiliateId && teamMemberIds.has(o.affiliateId));
    const teamTotalSales = teamOrders.reduce((acc, o) => acc + (o.total - (o.shippingCost || 0)), 0);
    const sortedTiers = [...tiers].sort((a, b) => b.minSales - a.minSales);
    return sortedTiers.find(t => teamTotalSales >= t.minSales) || tiers[0];
  };

  const handlePlaceOrder = async (order: Order) => {
    const finalAffiliateId = activeAffiliate?.id || localStorage.getItem('onbio_active_affiliate_id') || undefined;
    const orderWithAffiliate = {
      ...order,
      affiliateId: finalAffiliateId,
      customerId: currentUser?.id || 'guest_' + Date.now(),
      status: OrderStatus.PENDING,
      commissionCalculated: false
    };

    try {
      // Save order to Supabase
      const { data: orderData, error: orderError } = await supabase
        .from('orders')
        .insert({
          id: orderWithAffiliate.id,
          customer_id: orderWithAffiliate.customerId,
          total: orderWithAffiliate.total,
          shipping_cost: orderWithAffiliate.shippingCost,
          discount_applied: orderWithAffiliate.discountApplied,
          coupon_code: orderWithAffiliate.couponCode,
          status: orderWithAffiliate.status,
          payment_method: orderWithAffiliate.paymentMethod,
          affiliate_id: orderWithAffiliate.affiliateId,
          manager_id: orderWithAffiliate.managerId,
          commission_calculated: orderWithAffiliate.commissionCalculated,
          shipping_address: orderWithAffiliate.shippingAddress
        })
        .select()
        .single();

      if (orderError) throw orderError;

      // Save order items
      if (orderWithAffiliate.items && orderWithAffiliate.items.length > 0) {
        const { error: itemsError } = await supabase
          .from('order_items')
          .insert(
            orderWithAffiliate.items.map(item => ({
              order_id: orderWithAffiliate.id,
              product_id: item.productId,
              quantity: item.quantity,
              price: item.price,
              selected_variation: item.selectedVariation,
              selected_size: item.selectedSize
            }))
          );

        if (itemsError) throw itemsError;
      }

      // Update local state
      setOrders(prev => [...prev, orderWithAffiliate]);

      // Update coupon usage if applicable
      if (order.couponCode) {
        const coupon = coupons.find(c => c.code === order.couponCode);
        if (coupon) {
          await supabase
            .from('coupons')
            .update({ usage_count: coupon.usageCount + 1 })
            .eq('code', order.couponCode);

          setCoupons(prev => prev.map(c => c.code === order.couponCode ? { ...c, usageCount: c.usageCount + 1 } : c));
        }
      }

      setCart([]);
      setView(currentUser ? 'customer-dashboard' : 'store');

      // Enviar E-mail de Confirmação (Async, não bloqueia o UI)
      if (currentUser) {
        sendOrderConfirmationEmail(orderWithAffiliate, currentUser, products);
      }

      alert(`Pedido registrado com sucesso via ${order.paymentMethod}!`);
    } catch (error) {
      console.error('Erro ao salvar pedido:', error);
      alert('Erro ao processar pedido. Por favor, tente novamente.');
    }
  };

  const saveCommissionsAndMarkOrder = async (orderId: string, newCommissions: Commission[]) => {
    try {
      const { error } = await supabase.from('commissions').insert(newCommissions.map(c => ({
        id: c.id,
        order_id: c.orderId,
        user_id: c.userId,
        amount: c.amount,
        type: c.type,
        status: c.status,
        release_date: c.releaseDate,
        payment_date: c.paymentDate
      })));

      if (error) throw error;
      await supabase.from('orders').update({ commission_calculated: true }).eq('id', orderId);
    } catch (err) {
      console.error('Erro ao salvar comissões:', err);
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    try {
      // 1. Encontrar o pedido atual
      const order = orders.find(o => o.id === orderId);
      if (!order) return;

      // 2. Atualizar no banco de dados
      const { error } = await supabase.from('orders').update({ status }).eq('id', orderId);
      if (error) throw error;

      // 3. Lógica de Comissão (Apenas se aprovado e não calculado)
      let newCommissions: Commission[] = [];
      let updatedOrder = { ...order, status };

      if (status === OrderStatus.APPROVED && order.affiliateId && !order.commissionCalculated) {
        updatedOrder.commissionCalculated = true;

        const releaseDate = new Date();
        releaseDate.setDate(releaseDate.getDate() + rules.RELEASE_DAYS);
        const paymentDateObj = new Date();
        paymentDateObj.setDate(paymentDateObj.getDate() + globalPaymentDays);
        const formattedPaymentDate = paymentDateObj.toISOString().split('T')[0];

        const baseAmountForCommission = order.total - (order.shippingCost || 0);
        const affiliateCommissionAmount = baseAmountForCommission * rules.AFFILIATE_FIXED_PERCENTAGE;

        newCommissions.push({
          id: `com_d_${Math.random().toString(36).substr(2, 9)}`,
          orderId: order.id,
          userId: order.affiliateId,
          amount: affiliateCommissionAmount,
          type: 'DIRECT',
          status: 'PENDING',
          releaseDate: releaseDate.toISOString(),
          paymentDate: formattedPaymentDate
        });

        const affiliateUser = users.find(u => u.id === order.affiliateId);
        // Só sobe comissão indireta se o vendedor for um AFILIADO (Gestores não sobem comissão para seus antigos gestores)
        if (affiliateUser?.managerId && affiliateUser.role !== UserRole.MANAGER) {
          const managerTier = getManagerActiveTier(affiliateUser.managerId, orders.map(o => o.id === orderId ? updatedOrder : o));
          const totalManagerRate = rules.MANAGER_BASE_PERCENTAGE + managerTier.managerBonusPercentage;
          const managerCommissionAmount = baseAmountForCommission * totalManagerRate;
          newCommissions.push({
            id: `com_i_${Math.random().toString(36).substr(2, 9)}`,
            orderId: order.id,
            userId: affiliateUser.managerId,
            amount: managerCommissionAmount,
            type: 'INDIRECT',
            status: 'PENDING',
            releaseDate: releaseDate.toISOString(),
            paymentDate: formattedPaymentDate
          });
        }

        // Salvar comissões no banco
        await saveCommissionsAndMarkOrder(orderId, newCommissions);
      }

      // 4. Lógica de Cancelamento
      if (status === OrderStatus.CANCELLED) {
        await supabase.from('commissions').update({ status: 'BLOCKED' }).eq('order_id', orderId);
      }

      // 5. Atualizar Estados Locais UMA ÚNICA VEZ
      setOrders(prev => prev.map(o => o.id === orderId ? updatedOrder : o));

      if (newCommissions.length > 0) {
        setCommissions(prev => [...prev, ...newCommissions]);
      }

      if (status === OrderStatus.CANCELLED) {
        setCommissions(prev => prev.map(c => c.orderId === orderId ? { ...c, status: 'BLOCKED' } : c));
      }

    } catch (e: any) {
      console.error('Erro update status', e);
      alert(`Erro ao atualizar status: ${e.message}`);
    }
  };

  const handleWithdrawalRequest = async (req: WithdrawalRequest) => {
    try {
      const { error } = await supabase.from('withdrawal_requests').insert({
        id: req.id,
        user_id: req.userId,
        amount: req.amount,
        status: req.status, // PENDING
        pix_key: req.pixKey,
        bank_name: req.bankName,
        created_at: req.createdAt
      });
      if (error) throw error;
      setWithdrawalRequests(prev => [...prev, req]);
      alert('Solicitação de saque enviada!');
    } catch (e) {
      console.error('Erro ao solicitar saque:', e);
      alert('Erro ao solicitar saque.');
    }
  };

  const handleApproveWithdrawal = async (id: string) => {
    const req = withdrawalRequests.find(r => r.id === id);
    if (!req) return;

    try {
      const { error: wError } = await supabase.from('withdrawal_requests')
        .update({ status: 'APPROVED', processed_at: new Date().toISOString() })
        .eq('id', id);
      if (wError) throw wError;

      const today = new Date();
      const commissionsToUpdate = commissions.filter(c =>
        c.userId === req.userId && c.status === 'PENDING' && new Date(c.releaseDate) <= today
      );

      if (commissionsToUpdate.length > 0) {
        const { error: cError } = await supabase.from('commissions')
          .update({ status: 'RELEASED' })
          .in('id', commissionsToUpdate.map(c => c.id));
        if (cError) console.error('Erro ao liberar comissões', cError);
      }

      setWithdrawalRequests(prev => prev.map(r => r.id === id ? { ...r, status: 'APPROVED', processedAt: new Date().toISOString() } : r));
      setCommissions(prev => prev.map(c => {
        if (c.userId === req.userId && c.status === 'PENDING' && new Date(c.releaseDate) <= today) {
          return { ...c, status: 'RELEASED' };
        }
        return c;
      }));

      alert('Saque aprovado e processado com sucesso!');
    } catch (e) {
      console.error('Erro ao aprovar saque:', e);
      alert('Erro ao processar saque.');
    }
  };

  const handleRejectWithdrawal = async (id: string) => {
    try {
      const { error } = await supabase.from('withdrawal_requests')
        .update({ status: 'REJECTED', processed_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;

      setWithdrawalRequests(prev => prev.map(r => r.id === id ? { ...r, status: 'REJECTED', processedAt: new Date().toISOString() } : r));
      alert('Solicitação de saque rejeitada.');
    } catch (e) {
      console.error('Erro ao rejeitar saque:', e);
      alert('Erro ao rejeitar saque.');
    }
  };

  const handleAddToCart = (product: Product, quantity: number = 1, variation?: string, size?: string) => {
    let itemPrice = product.price;
    if (size && product.sizes && product.sizePrices) {
      const sizeIndex = product.sizes.indexOf(size);
      if (sizeIndex !== -1 && product.sizePrices[sizeIndex] !== undefined) {
        itemPrice = product.sizePrices[sizeIndex];
      }
    }

    setCart(prev => {
      const existing = prev.find(item =>
        item.id === product.id &&
        item.selectedVariation === variation &&
        item.selectedSize === size
      );
      if (existing) {
        return prev.map(item =>
          (item.id === product.id && item.selectedVariation === variation && item.selectedSize === size)
            ? { ...item, quantity: item.quantity + quantity, price: itemPrice }
            : item
        );
      }
      return [...prev, { ...product, price: itemPrice, quantity, selectedVariation: variation, selectedSize: size }];
    });
  };

  const handleOpenProduct = (product: Product) => {
    setSelectedProduct(product);
    setView('product-detail');
    window.scrollTo(0, 0);
  };

  const handleNavbarLogin = (role: UserRole) => {
    setRedirectAfterLogin(null);
    setView('login');
  };

  const handleSelectCategory = (id: string | null) => {
    setSelectedStoreCategory(id);
    setView('store');
  };

  const handleLoginProcess = async (u: User) => {
    console.log('[Auth] handleLoginProcess iniciada para:', u.email, 'Role:', u.role);

    // Se houver uma nova senha (após reset), ela já vem hasheada do LoginView.
    // Agora persistimos essa alteração no Supabase para evitar o loop de reset.
    try {
      if (u.id) {
        const { error } = await supabase
          .from('users')
          .update({
            password: u.password,
            must_reset_password: u.mustResetPassword
          })
          .eq('id', u.id);

        if (error) {
          console.error('[Auth] Erro ao persistir atualização de senha:', error);
        } else {
          console.log('[Auth] Usuário persistido com sucesso no banco.');
        }
      }
    } catch (err) {
      console.error('[Auth] Exceção ao persistir usuário:', err);
    }

    if (u.password) {
      setUsers(prev => prev.map(usr => usr.id === u.id ? u : usr));
    }

    setCurrentUser(u);
    localStorage.setItem('onbio_user_session', JSON.stringify({ id: u.id, role: u.role }));

    const targetView = u.role === UserRole.ADMIN ? 'admin' : (u.role === UserRole.CUSTOMER ? 'store' : 'dashboard');
    console.log('[Auth] Redirecionando para visualização:', targetView);

    if (redirectAfterLogin) {
      setView(redirectAfterLogin);
      setRedirectAfterLogin(null);
    } else {
      setView(targetView);
    }
  };

  // --- PERSISTENCE HANDLERS ---

  const handleUpdateCustomization = async (newCustomization: SiteCustomization) => {
    try {
      const { data: existing } = await supabase.from('site_customization').select('id').limit(1).single();

      let error;
      if (existing) {
        const result = await supabase.from('site_customization').update({
          logo: newCustomization.logo,
          banners: newCustomization.banners,
          primary_color: newCustomization.primaryColor,
          secondary_color: newCustomization.secondaryColor
        }).eq('id', existing.id);
        error = result.error;
      } else {
        const result = await supabase.from('site_customization').insert({
          logo: newCustomization.logo,
          banners: newCustomization.banners,
          primary_color: newCustomization.primaryColor,
          secondary_color: newCustomization.secondaryColor
        });
        error = result.error;
      }

      if (error) throw error;
      setCustomization(newCustomization);
      alert('Customização salva com sucesso!');
    } catch (error) {
      console.error('Erro ao salvar customização:', error);
      alert('Erro ao salvar customização.');
    }
  };

  const handleUpdateCommission = async (id: string, updates: Partial<Commission>) => {
    try {
      const dbUpdates: any = {};
      if (updates.status) dbUpdates.status = updates.status;
      if (updates.paymentDate) dbUpdates.payment_date = updates.paymentDate;

      const { error } = await supabase.from('commissions').update(dbUpdates).eq('id', id);
      if (error) throw error;

      setCommissions(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
    } catch (err) {
      console.error('Erro ao atualizar comissão:', err);
      alert('Erro ao atualizar comissão');
    }
  };

  const handleUpdateCategories = async (newCategories: Category[]) => {
    try {
      const currentIds = categories.map(c => c.id);
      const newIds = newCategories.map(c => c.id);
      const toDelete = currentIds.filter(id => !newIds.includes(id));

      if (toDelete.length > 0) {
        await supabase.from('categories').delete().in('id', toDelete);
      }

      const { error } = await supabase.from('categories').upsert(newCategories.map(c => ({
        id: c.id,
        name: c.name,
        description: c.description,
        icon_name: c.iconName
      })));

      if (error) throw error;
      setCategories(newCategories);
      alert('Categorias atualizadas com sucesso!');
    } catch (err) {
      console.error('Erro ao salvar categorias:', err);
      alert('Erro ao salvar categorias.');
    }
  };

  const handleUpdateCoupons = async (newCoupons: Coupon[]) => {
    try {
      const currentIds = coupons.map(c => c.id);
      const newIds = newCoupons.map(c => c.id);
      const toDelete = currentIds.filter(id => !newIds.includes(id));

      if (toDelete.length > 0) {
        await supabase.from('coupons').delete().in('id', toDelete);
      }

      const { error } = await supabase.from('coupons').upsert(newCoupons.map(c => ({
        id: c.id,
        code: c.code,
        type: c.type,
        value: c.value,
        min_order_value: c.minOrderValue,
        usage_count: c.usageCount
      })));

      if (error) throw error;
      setCoupons(newCoupons);
      alert('Cupons atualizados com sucesso!');
    } catch (err) {
      console.error('Erro ao salvar cupons:', err);
      alert('Erro ao salvar cupons.');
    }
  };

  const handleUpdateTestimonials = async (newTestimonials: Testimonial[]) => {
    try {
      const currentIds = testimonials.map(t => t.id);
      const newIds = newTestimonials.map(t => t.id);
      const toDelete = currentIds.filter(id => !newIds.includes(id));

      if (toDelete.length > 0) {
        await supabase.from('testimonials').delete().in('id', toDelete);
      }

      const { error } = await supabase.from('testimonials').upsert(newTestimonials.map(t => ({
        id: t.id,
        name: t.name,
        role: t.role,
        content: t.content,
        rating: t.rating,
        avatar: t.avatar,
        status: t.status,
        user_id: t.userId,
        product_id: t.productId
      })));

      if (error) throw error;
      setTestimonials(newTestimonials);
      alert('Depoimentos atualizados com sucesso!');
    } catch (err) {
      console.error('Erro ao salvar depoimentos:', err);
      alert('Erro ao salvar depoimentos.');
    }
  };

  const handleAddTestimonial = async (testimonial: Testimonial) => {
    try {
      const { error } = await supabase.from('testimonials').insert({
        id: testimonial.id,
        name: testimonial.name,
        role: testimonial.role,
        content: testimonial.content,
        rating: testimonial.rating,
        avatar: testimonial.avatar,
        status: testimonial.status || 'PENDING',
        user_id: testimonial.userId,
        product_id: testimonial.productId
      });

      if (error) throw error;
      setTestimonials(prev => [...prev, testimonial]);
    } catch (err) {
      console.error('Erro ao adicionar depoimento:', err);
      throw err;
    }
  };

  const handleUpdateTestimonialStatus = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    try {
      const { error } = await supabase.from('testimonials').update({ status }).eq('id', id);
      if (error) throw error;

      setTestimonials(prev => prev.map(t => t.id === id ? { ...t, status } : t));
      alert(`Depoimento ${status === 'APPROVED' ? 'aprovado' : 'rejeitado'}!`);
    } catch (err) {
      console.error('Erro ao moderar depoimento:', err);
      alert('Erro ao processar moderação.');
    }
  };

  const handleUpdateTiers = async (newTiers: CommissionTier[]) => {
    try {
      const currentIds = tiers.map(t => t.id);
      const newIds = newTiers.map(t => t.id);
      const toDelete = currentIds.filter(id => !newIds.includes(id));

      if (toDelete.length > 0) {
        await supabase.from('commission_tiers').delete().in('id', toDelete);
      }

      const { error } = await supabase.from('commission_tiers').upsert(newTiers.map(t => ({
        id: t.id,
        name: t.name,
        min_sales: t.minSales,
        manager_bonus_percentage: t.managerBonusPercentage
      })));

      if (error) throw error;
      setTiers(newTiers);
      alert('Níveis de comissão atualizados!');
    } catch (e) {
      console.error('Erro ao salvar tiers:', e);
      alert('Erro ao salvar níveis de comissão.');
    }
  };

  const handleUpdateRules = async (newRules: any) => {
    try {
      const { error } = await supabase.from('app_settings').upsert({ id: 'default', rules: newRules });
      if (error) throw error;
      setRules(newRules);
      alert('Regras de comissão atualizadas!');
    } catch (e) {
      console.error('Erro rules', e);
      alert('Erro ao salvar regras.');
    }
  };

  const handleUpdateGlobalPaymentDays = async (days: number) => {
    try {
      const { error } = await supabase.from('app_settings').upsert({ id: 'default', global_payment_days: days });
      if (error) throw error;
      setGlobalPaymentDays(days);
      alert('Configuração de pagamento salva!');
    } catch (e) { console.error(e); }
  };

  const handleUpdateLogisticsConfig = async (newConfig: LogisticsConfig) => {
    try {
      const { data: existing } = await supabase.from('logistics_config').select('id').limit(1).maybeSingle();

      if (existing) {
        await supabase.from('logistics_config').update({
          enabled: newConfig.enabled,
          super_frete_token: newConfig.superFreteToken,
          origin_zip_code: newConfig.originZipCode
        }).eq('id', existing.id);
      } else {
        await supabase.from('logistics_config').insert({
          enabled: newConfig.enabled,
          super_frete_token: newConfig.superFreteToken,
          origin_zip_code: newConfig.originZipCode
        });
      }

      setLogisticsConfig(newConfig);
      alert('Configurações de logística salvas!');
    } catch (e) {
      console.error('Erro logistics', e);
      alert('Erro ao salvar logística.');
    }
  };

  const handleUpdatePaymentConfig = async (newConfig: PaymentConfig) => {
    try {
      const { data: existing } = await supabase.from('payment_config').select('id').limit(1).maybeSingle();

      if (existing) {
        const { error } = await supabase.from('payment_config').update({
          mercadopago_enabled: newConfig.mercadopagoEnabled,
          mercadopago_access_token: newConfig.mercadopagoAccessToken,
          mercadopago_public_key: newConfig.mercadopagoPublicKey,
          direct_pix_key: newConfig.directPixKey,
          updated_at: new Date().toISOString()
        }).eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('payment_config').insert({
          mercadopago_enabled: newConfig.mercadopagoEnabled,
          mercadopago_access_token: newConfig.mercadopagoAccessToken,
          mercadopago_public_key: newConfig.mercadopagoPublicKey,
          direct_pix_key: newConfig.directPixKey
        });
        if (error) throw error;
      }

      setPaymentConfig(newConfig);
      alert('Configurações de pagamento salvas com sucesso!');
    } catch (e) {
      console.error('Erro ao salvar configuração de pagamento:', e);
      alert('Erro ao salvar configurações de pagamento.');
    }
  };

  const handleAddProduct = async (product: Product) => {
    try {
      const { error } = await supabase.from('products').insert({
        id: product.id,
        name: product.name,
        description: product.description,
        price: product.price,
        images: product.images,
        category_id: product.categoryId,
        sub_category_id: product.subCategoryId,
        stock: product.stock,
        variations: product.variations,
        sizes: product.sizes,
        size_prices: product.sizePrices,
        weight: product.weight,
        width: product.width,
        height: product.height,
        length: product.length,
        sku: product.sku,
        ncm: product.ncm,
        cfop: product.cfop,
        cst_csosn: product.cstCsosn
      });

      if (error) throw error;
      setProducts(prev => [...prev, product]);
      alert('Produto adicionado com sucesso!');
    } catch (err) {
      console.error('Erro ao adicionar produto:', err);
      alert('Erro ao adicionar produto');
    }
  };

  const handleUpdateProduct = async (updatedProduct: Product) => {
    try {
      const { error } = await supabase.from('products').update({
        name: updatedProduct.name,
        description: updatedProduct.description,
        price: updatedProduct.price,
        images: updatedProduct.images,
        category_id: updatedProduct.categoryId,
        sub_category_id: updatedProduct.subCategoryId,
        stock: updatedProduct.stock,
        variations: updatedProduct.variations,
        sizes: updatedProduct.sizes,
        size_prices: updatedProduct.sizePrices,
        weight: updatedProduct.weight,
        width: updatedProduct.width,
        height: updatedProduct.height,
        length: updatedProduct.length,
        sku: updatedProduct.sku,
        ncm: updatedProduct.ncm,
        cfop: updatedProduct.cfop,
        cst_csosn: updatedProduct.cstCsosn
      }).eq('id', updatedProduct.id);

      if (error) throw error;
      setProducts(prev => prev.map(p => p.id === updatedProduct.id ? updatedProduct : p));
      alert('Produto atualizado com sucesso!');
    } catch (err) {
      console.error('Erro ao atualizar produto:', err);
      alert('Erro ao atualizar produto');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!window.confirm('Tem certeza que deseja excluir este produto?')) return;
    try {
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (error) throw error;
      setProducts(prev => prev.filter(p => p.id !== id));
      alert('Produto removido com sucesso!');
    } catch (err) {
      console.error('Erro ao remover produto:', err);
      alert('Erro ao remover produto');
    }
  };

  // Carregar dados sensíveis apenas quando necessário (Admin)
  const handleAdminLoad = async () => {
    if (currentUser?.role !== UserRole.ADMIN) return;

    console.log('[Auth] Carregando dados administrativos seguros...');

    // Carregar usuários via RPC de Admin
    const { data: adminUsers } = await supabase.rpc('get_all_users_for_admin');
    if (adminUsers) {
      setUsers(adminUsers.map((u: any) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        cpf: u.cpf,
        rg: u.rg,
        gender: u.gender,
        birthDate: u.birth_date,
        phone: u.phone,
        affiliateCode: u.affiliate_code,
        managerId: u.manager_id,
        address: u.address,
        bankAccount: u.bank_account,
        password: u.password,
        mustResetPassword: u.must_reset_password,
        joinedAt: u.joined_at
      })));
    }

    // Carregar comissões via RPC (agora protegido por RLS)
    const { data: commData } = await supabase.from('commissions').select('*');
    if (commData) {
      setCommissions(commData.map((c: any) => ({
        id: c.id,
        orderId: c.order_id,
        userId: c.user_id,
        amount: parseFloat(c.amount),
        type: c.type,
        status: c.status,
        releaseDate: c.release_date,
        paymentDate: c.payment_date
      })));
    }

    // Carregar solicitações de saque via RPC
    const { data: withData } = await supabase.rpc('get_all_withdrawals');
    if (withData) {
      setWithdrawalRequests(withData.map((w: any) => ({
        id: w.id,
        userId: w.user_id,
        amount: parseFloat(w.amount),
        status: w.status,
        pixKey: w.pix_key,
        bankName: w.bank_name,
        createdAt: w.created_at,
        processedAt: w.processed_at
      })));
    }
  };

  // Trigger Admin Load
  useEffect(() => {
    if (currentUser?.role === UserRole.ADMIN) {
      handleAdminLoad();
    }
  }, [currentUser]);

  const handleLogout = () => {
    setCurrentUser(null);
    setUsers([]); // Limpa lista sensível
    setCommissions([]);
    setWithdrawalRequests([]);
    localStorage.removeItem('onbio_user_session');
    localStorage.removeItem('onbio_current_view');
    setView('store');
    window.scrollTo(0, 0);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <style>
        {`
          :root {
            --primary-color: ${customization.primaryColor};
            --secondary-color: ${customization.secondaryColor};
          }
          .bg-brand-primary { background-color: var(--primary-color); }
          .text-brand-primary { color: var(--primary-color); }
          .border-brand-primary { border-color: var(--primary-color); }
          .bg-brand-secondary { background-color: var(--secondary-color); }
          .text-brand-secondary { color: var(--secondary-color); }
        `}
      </style>

      <Navbar
        currentUser={currentUser}
        activeAffiliate={activeAffiliate}
        cartCount={cart.reduce((acc, i) => acc + i.quantity, 0)}
        onViewChange={(v) => { setRedirectAfterLogin(null); setView(v); window.scrollTo(0, 0); }}
        onLogin={handleNavbarLogin}
        onLogout={handleLogout}
        onSimulateAffiliate={handleManualAffiliate}
        logo={customization.logo}
        categories={categories}
        onSelectCategory={handleSelectCategory}
      />

      {isLoadingAuth ? (
        <div className="flex-grow flex flex-col items-center justify-center bg-white animate-pulse">
          <img src={customization.logo} alt="Loading..." className="h-20 w-auto mb-6 opacity-30 grayscale" />
          <div className="w-12 h-12 border-4 border-slate-100 border-t-[#002b5c] rounded-full animate-spin"></div>
        </div>
      ) : (
        <main className={`${view === 'store' ? 'w-full' : 'container mx-auto px-4'} py-8 transition-all duration-300 flex-grow`}>
          {view === 'login' && (
            <LoginView
              onLogin={handleLoginProcess}
              onLookupUser={async (email) => {
                const { data, error } = await supabase.rpc('get_user_by_email', { email_input: email });
                if (error || !data || data.length === 0) return null;
                const userData = data[0];
                return {
                  id: userData.id,
                  name: userData.name,
                  email: userData.email,
                  role: userData.role,
                  cpf: userData.cpf,
                  rg: userData.rg,
                  gender: userData.gender,
                  birthDate: userData.birth_date,
                  phone: userData.phone,
                  affiliateCode: userData.affiliate_code,
                  managerId: userData.manager_id,
                  address: userData.address,
                  bankAccount: userData.bank_account,
                  password: userData.password,
                  mustResetPassword: userData.must_reset_password,
                  joinedAt: userData.joined_at
                };
              }}
              onRegister={async (u) => {
                try {
                  // Persistir no Banco de Dados
                  const hashedPassword = u.password ? hashPassword(u.password) : undefined;
                  const { error } = await supabase.from('users').insert({
                    id: u.id,
                    name: u.name,
                    email: u.email,
                    role: u.role,
                    cpf: u.cpf,
                    rg: u.rg,
                    gender: u.gender,
                    birth_date: u.birthDate,
                    phone: u.phone,
                    affiliate_code: u.affiliateCode,
                    address: u.address,
                    bank_account: u.bankAccount,
                    password: hashedPassword,
                    must_reset_password: u.mustResetPassword,
                    joined_at: u.joinedAt
                  });

                  if (error) {
                    if (error.code === '23505') {
                      alert('Este E-mail ou CPF já está cadastrado!');
                    } else {
                      throw error;
                    }
                    return;
                  }

                  setCurrentUser(u);
                  localStorage.setItem('onbio_user_session', JSON.stringify({ id: u.id, role: u.role }));

                  if (redirectAfterLogin) {
                    setView(redirectAfterLogin);
                    setRedirectAfterLogin(null);
                  } else {
                    setView('store');
                  }
                } catch (err) {
                  console.error('Erro ao registrar usuário:', err);
                  alert('Erro ao salvar seus dados. Por favor, tente novamente.');
                }
              }}
            />
          )}

          {view === 'store' && (
            <StoreView
              products={products}
              categories={categories}
              testimonials={testimonials}
              onAddToCart={(p) => handleAddToCart(p, 1)}
              onProductClick={handleOpenProduct}
              onCheckout={() => { setView('checkout'); window.scrollTo(0, 0); }}
              banners={customization.banners}
              selectedCategoryId={selectedStoreCategory}
              onSelectCategory={setSelectedStoreCategory}
            />
          )}

          {view === 'about' && (
            <AboutView onBack={() => { setView('store'); window.scrollTo(0, 0); }} />
          )}

          {view === 'security' && (
            <SecurityView onBack={() => { setView('store'); window.scrollTo(0, 0); }} />
          )}

          {view === 'product-detail' && selectedProduct && (
            <ProductDetailView
              product={selectedProduct}
              onAddToCart={handleAddToCart}
              onBack={() => { setView('store'); window.scrollTo(0, 0); }}
            />
          )}

          {view === 'checkout' && (
            <CheckoutView
              cart={cart}
              coupons={coupons}
              currentUser={currentUser}
              onRemove={(id) => setCart(prev => prev.filter(i => i.id !== id))}
              onUpdateQty={(id, delta) => setCart(prev => prev.map(i => i.id === id ? { ...i, quantity: Math.max(1, i.quantity + delta) } : i))}
              activeAffiliate={activeAffiliate}
              onPlaceOrder={handlePlaceOrder}
              onRequireLogin={() => {
                setRedirectAfterLogin('checkout');
                setView('login');
              }}
              onBack={() => { setView('store'); window.scrollTo(0, 0); }}
              originAddress={users.find(u => u.role === UserRole.ADMIN)?.address}
              superFreteToken={logisticsConfig.superFreteToken}
              paymentConfig={paymentConfig}
            />
          )}

          {view === 'customer-dashboard' && currentUser && (
            <CustomerDashboardView
              user={currentUser}
              orders={orders.filter(o => o.customerId === currentUser.id)}
              products={products}
              onUpdateProfile={handleUpdateUser}
              onGoToStore={() => { setView('store'); window.scrollTo(0, 0); }}
              onUpdateOrder={handleUpdateOrder}
              logisticsConfig={logisticsConfig}
              paymentConfig={paymentConfig}
              onSubmitTestimonial={handleAddTestimonial}
            />
          )}

          {view === 'dashboard' && currentUser && (
            <DashboardView
              user={currentUser}
              orders={orders}
              commissions={commissions}
              allUsers={users}
              onUpdateProfile={handleUpdateUser}
              onRequestAffiliate={handleRequestAffiliate}
              onWithdrawalRequest={handleWithdrawalRequest}
              withdrawalRequests={withdrawalRequests}
              team={users.filter(u => u.managerId === currentUser.id)}
              tiers={tiers}
              rules={rules}
            />
          )}

          {view === 'admin' && currentUser?.role === UserRole.ADMIN && (
            <AdminView
              users={users}
              onAddUser={handleAddUser}
              onUpdateUser={handleUpdateUser}
              orders={orders}
              commissions={commissions}
              onUpdateCommission={handleUpdateCommission}
              categories={categories}
              products={products}
              coupons={coupons}
              onUpdateCoupons={handleUpdateCoupons}
              testimonials={testimonials}
              onUpdateTestimonials={handleUpdateTestimonials}
              onUpdateTestimonialStatus={handleUpdateTestimonialStatus}
              onAddProduct={handleAddProduct}
              onDeleteProduct={handleDeleteProduct}
              onUpdateProduct={handleUpdateProduct}
              onUpdateCategories={handleUpdateCategories}
              rules={rules}
              onUpdateRules={handleUpdateRules}
              onUpdateOrderStatus={handleUpdateOrderStatus}
              tiers={tiers}
              onUpdateTiers={handleUpdateTiers}
              globalPaymentDays={globalPaymentDays}
              onUpdateGlobalPaymentDays={handleUpdateGlobalPaymentDays}
              customization={customization}
              onUpdateCustomization={handleUpdateCustomization}
              affiliateRequests={affiliateRequests}
              onApproveAffiliate={handleApproveAffiliate}
              onRejectAffiliate={handleRejectAffiliate}
              withdrawalRequests={withdrawalRequests}
              onApproveWithdrawal={handleApproveWithdrawal}
              onRejectWithdrawal={handleRejectWithdrawal}
              logisticsConfig={logisticsConfig}
              onUpdateLogistics={handleUpdateLogisticsConfig}
              paymentConfig={paymentConfig}
              onUpdatePaymentConfig={handleUpdatePaymentConfig}
              onUpdateOrder={handleUpdateOrder}
            />
          )}
        </main>
      )}

      <Footer
        onViewChange={(v) => { setView(v); window.scrollTo(0, 0); }}
        logo={customization.logo}
      />
    </div>
  );
};

export default App;
