
import React, { useState, useEffect, useMemo, useRef, lazy, Suspense, useCallback } from 'react';
import { User, UserRole, Product, CartItem, Order, OrderStatus, PaymentMethod, Commission, Category, CommissionTier, SiteCustomization, Coupon, Testimonial, AffiliateRequest, WithdrawalRequest, LogisticsConfig, PaymentConfig, BlingConfig, BlingOrderQueue, Campaign } from './types';
// Mock data imports removed

const StoreView = lazy(() => import('./views/StoreView'));
// OTIMIZAÇÃO: Lazy loading de views pesadas (code splitting)
const DashboardView = lazy(() => import('./views/DashboardView'));
const AdminView = lazy(() => import('./views/AdminView'));
const SuperAdminTenantsView = lazy(() => import('./views/SuperAdminTenantsView'));
const CustomerDashboardView = lazy(() => import('./views/CustomerDashboardView'));
const DeactivatedDashboardView = lazy(() => import('./views/DeactivatedDashboardView'));
const HomeComercialView = lazy(() => import('./views/HomeComercialView'));
const ProductDetailView = lazy(() => import('./views/ProductDetailView'));
const CheckoutView = lazy(() => import('./views/CheckoutView'));

const LoginView = lazy(() => import('./views/LoginView'));
const AboutView = lazy(() => import('./views/AboutView'));
const ContactView = lazy(() => import('./views/ContactView'));
const SecurityView = lazy(() => import('./views/SecurityView'));
const PaymentView = lazy(() => import('./views/PaymentView'));
const ShippingView = lazy(() => import('./views/ShippingView'));
const ReturnsView = lazy(() => import('./views/ReturnsView'));
const PreCadastroView = lazy(() => import('./views/PreCadastroView'));
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import { CookieBanner } from './components/LGPDConsent';
import { Alert } from './components/Alert';
import { CartDrawer } from './components/CartDrawer';
import { getCampaigns } from './src/services/analytics';
import SupabaseConnectionTest from './src/SupabaseConnectionTest';
import { createClient } from '@supabase/supabase-js';
import { supabase } from './src/lib/supabase';
import { hashPassword } from './src/lib/auth';
import { trackEvent } from './src/services/analytics';
import { sendOrderConfirmationEmail, sendAdminOrderNotification, sendCommissionNotification, sendOrderNotification } from './src/services/email';
import { ContractModal } from './components/ContractModal';
import { contractService, Contract } from './src/services/contractService';
import { ShieldCheck } from 'lucide-react';
import { getVariationStock } from './src/utils/stock';
import { updatePageSEO } from './src/utils/seo';
import { parseCartShareParam } from './src/utils/cartShare';
import { isSingleUnitProduct } from './src/utils/singleUnitRule';
import { useTenant } from './src/contexts/TenantContext';

const isAdminRole = (role?: UserRole | string | null): boolean =>
  role === UserRole.ADMIN || role === UserRole.SUPER_ADMIN;

// Helper centralizado para pré-carregamento assíncrono de imagens críticas com Timeout de segurança
const preloadImages = async (urls: string[], timeoutMs = 1500) => {
  const validUrls = urls.filter(url => url && typeof url === 'string' && url.trim() !== '');
  if (validUrls.length === 0) return;
  
  // Guardamos a referência globalmente para evitar que o Garbage Collector cancele o download
  (window as any).__preloaded_images = (window as any).__preloaded_images || [];
  
  const preloadPromise = Promise.allSettled(
    validUrls.map(url => new Promise((resolve) => {
      const img = new Image();
      img.src = url;
      img.onload = () => resolve(url);
      img.onerror = () => resolve(url); // Liberamos mesmo se falhar para não travar a tela
      (window as any).__preloaded_images.push(img);
    }))
  );

  // Adicionamos uma corrida (race) contra um timer. 
  // Isso garante que NUNCA vamos segurar a tela de loading por mais de X milissegundos
  const timeoutPromise = new Promise(resolve => setTimeout(resolve, timeoutMs));

  await Promise.race([preloadPromise, timeoutPromise]);
};

// Helper centralizado para geração de códigos de parceiro únicos
const generateAffiliateCode = () => {
  // Gera um número de 6 dígitos baseado no timestamp + aleatório para evitar colisões
  const part1 = Date.now().toString().slice(-4);
  const part2 = Math.floor(Math.random() * 100).toString().padStart(2, '0');
  return `${part1}${part2}`;
};

// Helper para formatar dados do usuário vindos do banco para o estado da UI
const formatUserData = (userData: any): User => {
  return {
    id: userData.id,
    name: userData.name,
    email: userData.email,
    role: userData.role,
    cpf: userData.cpf,
    gender: userData.gender,
    birthDate: userData.birth_date,
    phone: userData.phone,
    affiliateCode: userData.affiliate_code,
    managerId: userData.manager_id,
    address: userData.address,
    bankAccount: userData.bank_account,
    password: userData.password,
    mustResetPassword: userData.must_reset_password,
    joinedAt: userData.joined_at,
    auth_id: userData.auth_id,
    tenantId: userData.tenant_id,
    teamGoal: userData.team_goal ? parseFloat(userData.team_goal) : undefined,
    marketing_opt_in: userData.marketing_opt_in,
    can_buy_marketing_kit: userData.can_buy_marketing_kit !== undefined ? userData.can_buy_marketing_kit : true,
    deletedAt: userData.deleted_at
  };
};

const App: React.FC = () => {
  const { tenant, tenantId, isSuspended, isModuleEnabled } = useTenant();

  useEffect(() => {
    console.log('[App] v1.1.2 - Inicializando');

    // Detectar link de recuperação tradicional (gerado via action_link do Supabase)
    if (window.location.hash.includes('type=recovery') && window.location.hash.includes('access_token=')) {
      console.log('[App] Link de recuperação detectado na URL hash clássica');
      setForcePasswordReset(true);
      setView('login');
    }

    // Detectar link de recuperação direto (bypassing supabase.co domain) usando token_hash
    const checkDirectRecovery = async () => {
      const qs = new URLSearchParams(window.location.search);
      const tokenHash = qs.get('token_hash');
      const authType = qs.get('type');
      
      if (tokenHash && authType === 'recovery') {
        console.log('[App] Solicitando verificação de token_hash direto...');
        
        // Remove os parâmetros da URL para ficar limpo
        window.history.replaceState({}, document.title, window.location.pathname);
        
        // Sinaliza ANTES do verifyOtp para que o onAuthStateChange (SIGNED_IN)
        // saiba que este login é parte de um fluxo de recuperação de senha.
        pendingRecoveryRef.current = true;

        const { error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: 'recovery'
        });
        
        if (error) {
          pendingRecoveryRef.current = false;
          console.error('[App] Erro ao validar token_hash:', error);
          alert('Link de recuperação inválido ou expirado. Solicite novamente.');
        }
        // Se não houver erro, o onAuthStateChange vai receber SIGNED_IN
        // e detectar o pendingRecoveryRef para abrir a tela de reset.
      }
    };
    checkDirectRecovery();
    
    // Safety timeout to clear loading screen if something hangs
    // Reduzido para 4s para melhor experiência em mobile 4G
    const timer = setTimeout(() => {
      setIsLoadingAuth(prev => {
        if (prev) {
          console.warn('[App] Timeout de carregamento atingido! Forçando renderização.');
          return false;
        }
        return prev;
      });
    }, 4000);

    // Detectar preview da Home Comercial
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('view') === 'home-comercial') {
      console.log('[App] Rota de preview Home Comercial detectada');
      setView('home-comercial');
    }

    return () => clearTimeout(timer);
  }, []);

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);

  // Estados de Notificação Global
  const [globalAlert, setGlobalAlert] = useState<{ type: 'success' | 'error' | 'info' | 'warning', message: string } | null>(null);

  const showGlobalAlert = (type: 'success' | 'error' | 'info' | 'warning', message: string) => {
    setGlobalAlert({ type, message });
    setTimeout(() => setGlobalAlert(null), 5000);
  };

  // Cart com persistência em localStorage
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const savedCart = localStorage.getItem('sb2b_cart');
      return savedCart ? JSON.parse(savedCart) : [];
    } catch {
      return [];
    }
  });
  const [view, setView] = useState<'store' | 'checkout' | 'dashboard' | 'admin' | 'super-admin' | 'customer-dashboard' | 'deactivated-dashboard' | 'login' | 'about' | 'security' | 'contact' | 'pre-cadastro' | 'home-comercial'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const v = params.get('view');
      const validViews = ['store', 'checkout', 'dashboard', 'admin', 'super-admin', 'customer-dashboard', 'deactivated-dashboard', 'login', 'about', 'security', 'contact', 'pre-cadastro', 'home-comercial'];
      if (v && validViews.includes(v)) {
        return v as any;
      }
    }
    return 'home-comercial';
  });
  const [homeComercialConfig, setHomeComercialConfig] = useState<any>(null);
  const [dashboardInitialTab, setDashboardInitialTab] = useState<'pedidos' | 'dados' | 'seguranca'>('pedidos');
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);
  const [isSyncingBling, setIsSyncingBling] = useState(false);
  const [isCartLoading, setIsCartLoading] = useState(false);
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);

  // Buscar configuração ativa da Home Comercial se estiver na visualização dela
  useEffect(() => {
    if (view === 'home-comercial') {
      const fetchHomeConfig = async () => {
        try {
          const { data, error } = await supabase
            .from('home_comercial_versions')
            .select('config')
            .eq('is_active', true)
            .maybeSingle();
          if (error) {
            console.warn('[HomeComercial] Falha ao consultar banco, usando fallback local:', error.message);
            setHomeComercialConfig("default");
            return;
          }
          if (data && data.config) {
            console.log('[HomeComercial] Configuração ativa carregada com sucesso do banco.');
            
            const cleanConfig = (cfg: any) => {
              if (cfg?.benefits?.items) {
                cfg.benefits.items = cfg.benefits.items.filter((item: any) => item.id !== "5" && item.title !== "Rende até 200 litros");
              }
              return cfg;
            };

            const configData = cleanConfig(data.config);

            // Pré-carregamento de imagens críticas para evitar "flashes" ou blocos cinzas após a tela de loading global
            try {
              const imageUrls: string[] = [];
              const isMobile = window.innerWidth <= 768;
              if (configData.hero?.banners) {
                configData.hero.banners.forEach((b: any) => {
                  if (isMobile && b.imageUrlMobile) {
                    imageUrls.push(b.imageUrlMobile);
                  } else if (b.imageUrlDesktop) {
                    imageUrls.push(b.imageUrlDesktop);
                  } else if (b.imageUrlMobile) {
                    imageUrls.push(b.imageUrlMobile);
                  }
                });
              }
              if (configData.lines) {
                configData.lines.forEach((l: any) => {
                  if (l.imageUrl) imageUrls.push(l.imageUrl);
                });
              }
              
              await preloadImages(imageUrls, isMobile ? 800 : 2500);
            } catch (e) {
              console.warn('[HomeComercial] Erro no preload das imagens:', e);
            }

            setHomeComercialConfig(configData);
          } else {
            setHomeComercialConfig("default");
          }
        } catch (err) {
          console.warn('[HomeComercial] Não foi possível obter configuração do banco:', err);
          setHomeComercialConfig("default");
        }
      };
      fetchHomeConfig();
    }
  }, [view]);

  // Pre-cadastro States
  const [referredManager, setReferredManager] = useState<User | null>(null);
  const [isValidManagerLink, setIsValidManagerLink] = useState<boolean | null>(null);
  const [isValidatingManager, setIsValidatingManager] = useState(false);
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [inviteTokenError, setInviteTokenError] = useState<'USED' | 'INVALID' | null>(null);
  const [usedByEmail, setUsedByEmail] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [initialProductSize, setInitialProductSize] = useState<string | undefined>(undefined);
  const [mustAcceptContract, setMustAcceptContract] = useState(false);
  const [activeContract, setActiveContract] = useState<Contract | null>(null);
  const [activeAffiliate, setActiveAffiliate] = useState<User | null>(null);
  const lastClearedRef = useRef<number>(0);
  const currentUserRef = useRef<User | null>(null);

  useEffect(() => {
    currentUserRef.current = currentUser;
    try {
      if (currentUser) {
        localStorage.setItem('sb2b_role', currentUser.role);
      } else {
        localStorage.removeItem('sb2b_role');
      }
    } catch (e) {
      console.warn('[App] LocalStorage erro ao salvar role', e);
    }
  }, [currentUser]);

  // Validação de link de convite (token) para Pré-Cadastro
  useEffect(() => {
    const checkInviteToken = async () => {
      const searchParams = new URLSearchParams(window.location.search);
      const token = searchParams.get('token');
      
      if (token) {
        console.log('[Invite Token] Token detectado na URL:', token);
        setIsValidatingManager(true);
        setView('pre-cadastro'); // Transiciona para a tela de pré-cadastro imediatamente

        try {
          // 1. Buscar token na tabela invitation_links
          const { data: linkData, error: linkError } = await supabase
            .from('invitation_links')
            .select('*')
            .eq('code', token)
            .maybeSingle();

          if (linkError) throw linkError;

          if (!linkData) {
            console.warn('[Invite Token] Token inválido ou inexistente.');
            setIsValidManagerLink(false);
            setInviteTokenError('INVALID');
            return;
          }

          if (linkData.used) {
            console.warn('[Invite Token] Token já utilizado por:', linkData.used_by_email);
            
            if (linkData.used_by_email) {
              const { data: reqData } = await supabase
                .from('affiliate_requests')
                .select('id, status')
                .eq('status', 'PENDING_PAYMENT')
                .ilike('data->>email', linkData.used_by_email.trim())
                .maybeSingle();

              if (reqData) {
                console.log('[Invite Token] Token usado mas possui pré-cadastro pendente de pagamento. Permitindo acesso.');
                setInviteToken(token);
                setIsValidManagerLink(true);
                setInviteTokenError(null);

                if (linkData.manager_id) {
                  const { data: managerData } = await supabase
                    .from('users')
                    .select('*')
                    .eq('id', linkData.manager_id)
                    .maybeSingle();
                  if (managerData) setReferredManager(formatUserData(managerData));
                }
                return;
              }
            }

            setIsValidManagerLink(false);
            setInviteTokenError('USED');
            setUsedByEmail(linkData.used_by_email);
            return;
          }

          // 2. Buscar informações do Gestor (manager_id)
          if (linkData.manager_id) {
            const { data: managerData, error: managerError } = await supabase
              .from('users')
              .select('*')
              .eq('id', linkData.manager_id)
              .maybeSingle();

            if (managerError) {
              console.error('[Invite Token] Erro ao buscar gestor:', managerError);
            } else if (managerData) {
              setReferredManager(formatUserData(managerData));
            }
          }

          // Token válido!
          setInviteToken(token);
          setIsValidManagerLink(true);
          setInviteTokenError(null);
          console.log('[Invite Token] Token validado com sucesso.');
        } catch (err) {
          console.error('[Invite Token] Erro crítico ao validar token:', err);
          setIsValidManagerLink(false);
          setInviteTokenError('INVALID');
        } finally {
          setIsValidatingManager(false);
        }
      }
    };

    checkInviteToken();
  }, []);

  const [isCheckingContract, setIsCheckingContract] = useState(false);

  const checkContractAcceptance = useCallback(async (userId?: string) => {
    try {
      if (!userId) {
        setIsCheckingContract(false);
        return;
      }
      setIsCheckingContract(true);
      console.log('[Contract] Verificando contrato para:', userId);
      
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      
      const status = await contractService.getStatus(userId, token || undefined);
      console.log('[Contract] Status recebido:', status);

      if (status && status.error) {
        throw new Error(status.error);
      }
      
      if (!status.hasAccepted && status.contract) {
        setActiveContract(status.contract);
        setMustAcceptContract(true);
      } else {
        setMustAcceptContract(false);
        setActiveContract(null);
      }
    } catch (err: any) {
      console.error('[Contract] Erro ao verificar aceite:', err);
      // DEBUG: alert the user to understand if it's failing silently
      alert(`Erro ao verificar termos de uso: ${err?.message || 'Falha na conexão'}. Por favor, verifique sua internet e tente novamente.`);
    } finally {
      setIsCheckingContract(false);
    }
  }, []);

  const handleAcceptContract = async () => {
    if (!currentUser || !activeContract) return;
    
    try {
      console.log('[Contract] Registrando aceite para:', currentUser.id, 'Versão:', activeContract.version);

      const result = await contractService.acceptContract(
        currentUser.id, 
        activeContract.id,
        activeContract.version,
        activeContract.content_hash
      );
      
      if (!result.success) {
        throw new Error('Falha confirmada pela API de contrato.');
      }

      setMustAcceptContract(false);
      setActiveContract(null);
      showGlobalAlert('success', 'Contrato aceito com sucesso! Bem-vindo à nova versão.');
    } catch (err: any) {
      console.error('[Contract Error] Falha crítica ao aceitar contrato:', err);
      
      const errorMessage = err?.message || 'Erro de conexão ou permissão.';
      window.alert(`ERRO AO SALVAR ACEITE: ${errorMessage}\n\nPor favor, tente novamente ou entre em contato com o suporte se o erro persistir.`);
      
      showGlobalAlert('error', 'Não foi possível processar o aceite do contrato no momento.');
    }
  };

  // Gatilho de Verificação de Contrato (Afiliados e Gestores apenas)
  useEffect(() => {
    console.log('[Contract Debug] currentUser:', currentUser?.role, 'isLoadingAuth:', isLoadingAuth);
    if (currentUser && ([UserRole.AFFILIATE, UserRole.MANAGER].includes(currentUser.role as UserRole))) {
      if (!isLoadingAuth) {
        checkContractAcceptance(currentUser.id);
      }
    }
  }, [currentUser, isLoadingAuth, checkContractAcceptance]);
  const [lastActivity, setLastActivity] = useState<number>(Date.now());
  const [orders, setOrders] = useState<Order[]>([]);
  const [totalOrdersCount, setTotalOrdersCount] = useState<number>(0);
  const [isLoadingOrdersPage, setIsLoadingOrdersPage] = useState<boolean>(false);
  const allOrdersLoadedRef = useRef<boolean>(false);
  const orderPageIdsRef = useRef<Map<number, string[]>>(new Map());
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [rules, setRules] = useState({
    TYPE: 'PERCENT' as 'PERCENT' | 'FIXED',
    AFFILIATE_FIXED_PERCENTAGE: 0.15,
    MANAGER_BASE_PERCENTAGE: 0.05,
    SUPERVISOR_PERCENTAGE: 0.025,
    AMBASSADOR_PERCENTAGE: 0.02,
    EXECUTIVE_DIRECTOR_PERCENTAGE: 0.01,
    PLATFORM_COMMISSION_PERCENTAGE: 0.03,
    RELEASE_DAYS: 7,
    ADDITIONAL_SHIPPING_DAYS: 2,
    MIN_WITHDRAWAL_AMOUNT: 100.00,
    WITHDRAWAL_LIMIT: 3000.00,
    // Novos campos de Ciclo de Pagamento
    CYCLE_1_START: 29,
    CYCLE_1_END: 13,
    PAYMENT_DAY_1: 15,
    CYCLE_2_START: 14,
    CYCLE_2_END: 28,
    PAYMENT_DAY_2: 0, // 0 ou 30 para último dia
    // Metas de desempenho por cargo (R$ sem frete)
    GOAL_MONTHS_TO_CHECK: 1,
    GOAL_AFFILIATE: 0,
    GOAL_MANAGER_PERSONAL: 0,
    GOAL_MANAGER_TEAM: 0,
    GOAL_SUPERVISOR_PERSONAL: 0,
    GOAL_SUPERVISOR_TEAM: 0,
    GOAL_AMBASSADOR_PERSONAL: 0,
    GOAL_AMBASSADOR_TEAM: 0,
    GOAL_EXECUTIVE_PERSONAL: 0,
    GOAL_EXECUTIVE_TEAM: 0,
  });
  const [tiers, setTiers] = useState<CommissionTier[]>([]);
  const [globalPaymentDays, setGlobalPaymentDays] = useState<number>(7);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [affiliateRequests, setAffiliateRequests] = useState<AffiliateRequest[]>([]);
  const [withdrawalRequests, setWithdrawalRequests] = useState<WithdrawalRequest[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);

  const [logisticsConfig, setLogisticsConfig] = useState<LogisticsConfig>({
    superFreteToken: '',
    originZipCode: '',
    enabled: false,
    isSandbox: false
  });

  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig>({
    mercadopagoAccessToken: '',
    mercadopagoPublicKey: '',
    mercadopagoWebhookSecret: '',
    mercadopagoEnabled: false,
    directPixKey: ''
  });

  const [blingConfig, setBlingConfig] = useState<BlingConfig>({
    clientId: '',
    clientSecret: '',
    enabled: false
  });
  const [blingQueue, setBlingQueue] = useState<BlingOrderQueue[]>([]);

  const [selectedStoreCategory, setSelectedStoreCategory] = useState<string | null>(null);
  const [redirectAfterLogin, setRedirectAfterLogin] = useState<string | null>(null);
  const [forcePasswordReset, setForcePasswordReset] = useState(false);

  // Helper para limpar cache de dados (Produtos/Categorias)
  const clearDataCache = () => {
    localStorage.removeItem('sb2b_products_cache');
    localStorage.removeItem('sb2b_categories_cache');
    localStorage.removeItem('sb2b_cache_timestamp');
    console.log('[Cache] Cache de dados invalidado manualmente.');
  };

  const isMountedRef = useRef(true);
  // Ref para bloquear o guard de segurança e handleUserLoad durante o fluxo de reset de senha,
  // evitando a race condition entre supabase.auth.updateUser e a releitura do DB.
  const isResettingPasswordRef = useRef(false);
  const hasLoadedDeferredRef = useRef(false);
  const loadIdRef = useRef(0);
  // Sinaliza que o próximo SIGNED_IN event veio de um verifyOtp (token_hash recovery)
  // e deve ser tratado como PASSWORD_RECOVERY em vez de login normal.
  const pendingRecoveryRef = useRef(false);
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  const [customization, setCustomization] = useState<SiteCustomization>({
    logo: tenant?.logo_url || '',
    banners: [
      '',
      ''
    ],
    primaryColor: '#002b5c',
    secondaryColor: '#004a99'
  });

  // Cálculo de Descontos por Categoria/Subcategoria (Afiliado/Gerente e demais funções não-cliente)
  // Regra: Desconto da Categoria tem prioridade. Se for 0, usa o desconto da Subcategoria do produto.
  const productsWithDiscounts = React.useMemo(() => {
    const NON_CUSTOMER_ROLES = ['AFFILIATE', 'MANAGER', 'ADMIN'];
    const affiliate = (activeAffiliate && !activeAffiliate.deletedAt) ? activeAffiliate : (NON_CUSTOMER_ROLES.includes(currentUser?.role || '') && !currentUser?.deletedAt ? currentUser : null);

    // Regra de Negócio: descontos de campanha só podem ser aplicados com código de afiliado ativo
    // (via link/código de indicação ou próprio afiliado/gestor logado com código de afiliado)
    const PARTNER_ROLES = ['AFFILIATE', 'MANAGER', 'SUPERVISORA', 'EMBAIXADORA', 'DIRETORA_EXECUTIVA'];
    const hasAffiliateCodeForCampaign = Boolean(
      (activeAffiliate && !activeAffiliate.deletedAt) ||
      (PARTNER_ROLES.includes(currentUser?.role || '') && !currentUser?.deletedAt && Boolean(currentUser?.affiliateCode))
    );

    // Buscar campanhas ativas para aplicar desconto (somente quando há código de afiliado)
    const now = new Date();
    const activeCampaigns = hasAffiliateCodeForCampaign
      ? campaigns.filter(c => {
          if (c.status !== 'ACTIVE') return false;
          const start = new Date(c.startDate);
          const end = new Date(c.endDate);
          const hasPerTargetDiscount = Boolean(c.targetDiscounts && Object.values(c.targetDiscounts).some(v => Number(v) > 0));
          return now >= start && now <= end && ((c.discountPercentage !== undefined && c.discountPercentage > 0) || hasPerTargetDiscount);
        })
      : [];

    if (!affiliate && activeCampaigns.length === 0) return products;

    return products.map(product => {
      // Regra de Campanha: desconto da Campanha assume no lugar da categoria/subcategoria
      const matchingCampaign = activeCampaigns.find(c => {
        if (c.targetType === 'PRODUCT') {
          if (c.targetIds?.includes(product.id)) return true;
          if (c.targetIds?.some(tid => tid.startsWith(`${product.id}:::`))) return true;
        }
        if (c.targetType === 'CATEGORY' && c.targetIds?.includes(product.categoryId)) return true;
        if (c.targetType === 'SUBCATEGORY' && product.subCategoryId && c.targetIds?.includes(product.subCategoryId)) return true;
        if (c.targetType === 'ALL') return true;
        return false;
      });

      const category = categories.find(c => String(c.id) === String(product.categoryId));
      const categoryDiscount = category?.affiliateDiscountPercentage || 0;
      const subCategory = category?.subCategories?.find(sc => String(sc.id) === String(product.subCategoryId));
      const subCategoryDiscount = subCategory?.affiliateDiscountPercentage || 0;
      const fallbackDiscount = affiliate ? (categoryDiscount > 0 ? categoryDiscount : subCategoryDiscount) : 0;

      // Produto com tamanhos/variações
      if (product.sizes && product.sizePrices) {
        // Não acumula desconto sobre produto que já tem preço promocional cadastrado pelo admin
        if ((product as any).originalPrice && !(product as any).originalSizePrices) return product;

        const originalSizes = product.originalSizePrices || [...product.sizePrices];
        const appliedCampaignBySize: Record<string, string> = {};
        const newSizePrices = product.sizes.map((sizeName, idx) => {
          const origPrice = originalSizes[idx];
          
          let effectiveDiscount = fallbackDiscount;
          let appliedByCampaign = false;
          if (matchingCampaign) {
            const td = matchingCampaign.targetDiscounts || {};
            const varDisc = td[`${product.id}:::${sizeName}`];
            const prodDisc = td[product.id];
            const catDisc = td[String(product.categoryId)];
            const subDisc = product.subCategoryId ? td[String(product.subCategoryId)] : undefined;

            if (matchingCampaign.targetType === 'PRODUCT') {
              const targetList = matchingCampaign.targetIds || [];
              const isVarTargeted = targetList.includes(`${product.id}:::${sizeName}`);
              const isProdTargeted = targetList.includes(product.id);
              if (varDisc !== undefined && varDisc > 0) { effectiveDiscount = varDisc; appliedByCampaign = true; }
              else if (prodDisc !== undefined && prodDisc > 0) { effectiveDiscount = prodDisc; appliedByCampaign = true; }
              else if ((isVarTargeted || isProdTargeted) && matchingCampaign.discountPercentage !== undefined && matchingCampaign.discountPercentage > 0) {
                effectiveDiscount = matchingCampaign.discountPercentage;
                appliedByCampaign = true;
              }
            } else if (matchingCampaign.targetType === 'CATEGORY') {
              if (catDisc !== undefined && catDisc > 0) { effectiveDiscount = catDisc; appliedByCampaign = true; }
              else if (matchingCampaign.discountPercentage !== undefined && matchingCampaign.discountPercentage > 0) { effectiveDiscount = matchingCampaign.discountPercentage; appliedByCampaign = true; }
            } else if (matchingCampaign.targetType === 'SUBCATEGORY') {
              if (subDisc !== undefined && subDisc > 0) { effectiveDiscount = subDisc; appliedByCampaign = true; }
              else if (matchingCampaign.discountPercentage !== undefined && matchingCampaign.discountPercentage > 0) { effectiveDiscount = matchingCampaign.discountPercentage; appliedByCampaign = true; }
            } else if (matchingCampaign.discountPercentage !== undefined && matchingCampaign.discountPercentage > 0) {
              effectiveDiscount = matchingCampaign.discountPercentage;
              appliedByCampaign = true;
            }
          }

          if (effectiveDiscount > 0) {
            if (appliedByCampaign && matchingCampaign) {
              appliedCampaignBySize[sizeName] = matchingCampaign.name;
            }
            return Number((origPrice * (1 - effectiveDiscount)).toFixed(2));
          }
          return origPrice;
        });

        const hasAnyDiscount = newSizePrices.some((p, i) => p < originalSizes[i]);
        if (hasAnyDiscount) {
          const firstOriginal = originalSizes[0] || 0;
          const firstNew = newSizePrices[0] || 0;
          return {
            ...product,
            originalSizePrices: originalSizes,
            sizePrices: newSizePrices,
            originalPrice: product.price > 0 ? product.price : (firstOriginal > 0 ? firstOriginal : undefined),
            discountPrice: firstNew < firstOriginal ? firstNew : (product.price > 0 && fallbackDiscount > 0 ? Number((product.price * (1 - fallbackDiscount)).toFixed(2)) : undefined),
            appliedCampaignBySize
          } as any;
        }
        return product;
      }

      // Produto simples (sem tamanhos)
      let simpleDiscount = fallbackDiscount;
      let simpleAppliedByCampaign = false;
      if (matchingCampaign) {
        const td = matchingCampaign.targetDiscounts || {};
        const prodDisc = td[product.id];
        const catDisc = td[String(product.categoryId)];
        const subDisc = product.subCategoryId ? td[String(product.subCategoryId)] : undefined;

        if (matchingCampaign.targetType === 'PRODUCT') {
          const targetList = matchingCampaign.targetIds || [];
          if (prodDisc !== undefined && prodDisc > 0) { simpleDiscount = prodDisc; simpleAppliedByCampaign = true; }
          else if (targetList.includes(product.id) && matchingCampaign.discountPercentage !== undefined && matchingCampaign.discountPercentage > 0) {
            simpleDiscount = matchingCampaign.discountPercentage;
            simpleAppliedByCampaign = true;
          }
        } else if (matchingCampaign.targetType === 'CATEGORY') {
          if (catDisc !== undefined && catDisc > 0) { simpleDiscount = catDisc; simpleAppliedByCampaign = true; }
          else if (matchingCampaign.discountPercentage !== undefined && matchingCampaign.discountPercentage > 0) { simpleDiscount = matchingCampaign.discountPercentage; simpleAppliedByCampaign = true; }
        } else if (matchingCampaign.targetType === 'SUBCATEGORY') {
          if (subDisc !== undefined && subDisc > 0) { simpleDiscount = subDisc; simpleAppliedByCampaign = true; }
          else if (matchingCampaign.discountPercentage !== undefined && matchingCampaign.discountPercentage > 0) { simpleDiscount = matchingCampaign.discountPercentage; simpleAppliedByCampaign = true; }
        } else if (matchingCampaign.discountPercentage !== undefined && matchingCampaign.discountPercentage > 0) {
          simpleDiscount = matchingCampaign.discountPercentage;
          simpleAppliedByCampaign = true;
        }
      }

      if (simpleDiscount > 0) {
        if ((product as any).originalPrice) return product;

        return {
          ...product,
          price: Number((product.price * (1 - simpleDiscount)).toFixed(2)),
          originalPrice: product.price,
          discountPrice: Number((product.price * (1 - simpleDiscount)).toFixed(2)),
          appliedCampaignName: simpleAppliedByCampaign && matchingCampaign ? matchingCampaign.name : undefined
        } as any;
      }

      return product;
    });
  }, [products, categories, activeAffiliate, currentUser, campaigns]);

  // Sempre sincroniza o produto em exibição na página de detalhes com a versão com descontos ativos
  const activeProductForDetail = React.useMemo(() => {
    if (!selectedProduct) return null;
    return productsWithDiscounts.find(p => p.id === selectedProduct.id) || selectedProduct;
  }, [selectedProduct, productsWithDiscounts]);

  // Detectar produto e variação especificados na URL (?p= e ?size=)
  useEffect(() => {
    if (products.length > 0) {
      const urlParams = new URLSearchParams(window.location.search);
      const prodId = urlParams.get('p');
      const sizeParam = urlParams.get('size');
      if (prodId) {
        const found = productsWithDiscounts.find(p => p.id === prodId) || products.find(p => p.id === prodId);
        if (found) {
          setSelectedProduct(found);
          setInitialProductSize(sizeParam || undefined);
          setView('product-detail');
          window.scrollTo(0, 0);
        }
      }
    }
  }, [products, productsWithDiscounts]);

  // Sincronização bidirecional entre a barra de endereço da URL e as views/produtos
  const isNavigatingFromPopState = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (isNavigatingFromPopState.current) {
      isNavigatingFromPopState.current = false;
      return;
    }

    const currentUrl = new URL(window.location.href);

    if (view === 'product-detail' && activeProductForDetail) {
      if (currentUrl.searchParams.get('p') !== activeProductForDetail.id) {
        currentUrl.searchParams.set('p', activeProductForDetail.id);
        currentUrl.searchParams.delete('view');
        window.history.pushState({ view: 'product-detail', p: activeProductForDetail.id }, '', currentUrl.toString());
      }
    } else {
      currentUrl.searchParams.delete('p');
      currentUrl.searchParams.delete('size');

      if (view === 'home-comercial') {
        if (currentUrl.searchParams.has('view')) {
          currentUrl.searchParams.delete('view');
          window.history.pushState({ view: 'home-comercial' }, '', currentUrl.toString());
        }
      } else {
        if (currentUrl.searchParams.get('view') !== view) {
          currentUrl.searchParams.set('view', view);
          window.history.pushState({ view }, '', currentUrl.toString());
        }
      }
    }
  }, [view, activeProductForDetail]);

  // Escuta o botão Voltar / Avançar do navegador
  useEffect(() => {
    const handlePopState = () => {
      isNavigatingFromPopState.current = true;
      const params = new URLSearchParams(window.location.search);
      const prodId = params.get('p');
      const viewParam = params.get('view');

      if (prodId && products.length > 0) {
        const found = productsWithDiscounts.find(p => p.id === prodId) || products.find(p => p.id === prodId);
        if (found) {
          setSelectedProduct(found);
          setView('product-detail');
          return;
        }
      }

      if (viewParam) {
        setView(viewParam as any);
        setSelectedProduct(null);
      } else {
        setView('home-comercial');
        setSelectedProduct(null);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [products, productsWithDiscounts]);

  const resolveCartItemPricing = (activeProd: Product, resolvedSize?: string, quantity: number = 1) => {
    let itemPrice = activeProd.price;
    let itemOriginalPrice = activeProd.originalPrice;
    let itemDiscountPrice = activeProd.discountPrice;

    if (resolvedSize && activeProd.sizes && activeProd.sizePrices) {
      const sizeIndex = activeProd.sizes.findIndex(
        (s: string) => s.toLowerCase().trim() === resolvedSize.toLowerCase().trim()
      );
      if (sizeIndex !== -1 && activeProd.sizePrices[sizeIndex] !== undefined) {
        itemPrice = activeProd.sizePrices[sizeIndex];

        if (activeProd.originalSizePrices && activeProd.originalSizePrices[sizeIndex] !== undefined) {
          itemOriginalPrice = activeProd.originalSizePrices[sizeIndex];
          itemDiscountPrice = itemPrice < itemOriginalPrice ? itemPrice : undefined;
        } else if (activeProd.originalPrice && activeProd.discountPrice && activeProd.originalPrice > 0) {
          const discountRatio = activeProd.discountPrice / activeProd.originalPrice;
          itemOriginalPrice = itemPrice;
          itemDiscountPrice = Number((itemPrice * discountRatio).toFixed(2));
        } else {
          itemOriginalPrice = itemPrice;
          itemDiscountPrice = undefined;
        }
      }
    }

    if (itemOriginalPrice === undefined) {
      itemOriginalPrice = activeProd.originalPrice || activeProd.price;
    }

    if (itemDiscountPrice !== undefined && itemDiscountPrice > 0) {
      itemPrice = itemDiscountPrice;
    }

    // Atacado B2B progressivo (aplica se faixa por quantidade for mais vantajosa)
    if (activeProd.wholesaleTiers && activeProd.wholesaleTiers.length > 0 && quantity > 0) {
      const matchingTier = [...activeProd.wholesaleTiers]
        .filter(t => t.minQty > 0 && t.price > 0 && quantity >= t.minQty)
        .sort((a, b) => b.minQty - a.minQty)[0];
      if (matchingTier && matchingTier.price < itemPrice) {
        itemOriginalPrice = itemOriginalPrice || itemPrice;
        itemPrice = matchingTier.price;
        itemDiscountPrice = matchingTier.price;
      }
    }

    return { itemPrice, itemOriginalPrice, itemDiscountPrice };
  };

  // Detectar carrinho compartilhado na URL (?carrinho=...)
  useEffect(() => {
    if (products.length > 0) {
      const urlParams = new URLSearchParams(window.location.search);
      const sharedCartParam = urlParams.get('carrinho');
      const refParam = urlParams.get('ref');
      if (sharedCartParam) {
        // Se houver ?ref= na URL, aguarda activeAffiliate carregar para garantir preços com desconto do parceiro/campanha
        if (refParam && (!activeAffiliate || activeAffiliate.affiliateCode?.toUpperCase() !== refParam.toUpperCase())) {
          return;
        }

        const sharedItems = parseCartShareParam(sharedCartParam);
        if (sharedItems.length > 0) {
          const loadedCartItems: CartItem[] = [];

          sharedItems.forEach(item => {
            const product = productsWithDiscounts.find(p => p.id === item.id) || products.find(p => p.id === item.id);
            if (!product) return;

            const resolvedSize = item.size || product.selectedSize || product.sizes?.[0];
            const resolvedVariation = item.variation || product.selectedVariation;
            const { itemPrice, itemOriginalPrice, itemDiscountPrice } = resolveCartItemPricing(product, resolvedSize, item.qty || 1);

            loadedCartItems.push({
              ...product,
              price: itemPrice,
              originalPrice: itemOriginalPrice,
              discountPrice: itemDiscountPrice,
              quantity: item.qty || 1,
              selectedSize: resolvedSize,
              selectedVariation: resolvedVariation,
              selected: true
            });
          });

          if (loadedCartItems.length > 0) {
            setCart(prev => {
              const existingMap = new Map(prev.map(i => [`${i.id}_${i.selectedSize || ''}_${i.selectedVariation || ''}`, i]));
              loadedCartItems.forEach(item => {
                const key = `${item.id}_${item.selectedSize || ''}_${item.selectedVariation || ''}`;
                existingMap.set(key, item);
              });
              const newCart = Array.from(existingMap.values());
              try {
                localStorage.setItem('sb2b_cart', JSON.stringify(newCart));
              } catch (e) {
                console.warn('Erro ao salvar carrinho compartilhado no localStorage:', e);
              }
              return newCart;
            });

            setIsCartDrawerOpen(true);
            showGlobalAlert('success', 'Itens do carrinho compartilhado adicionados com sucesso!');

            // Remove o parâmetro carrinho da URL mantendo eventuais parâmetros adicionais (como ref)
            const cleanUrl = new URL(window.location.href);
            cleanUrl.searchParams.delete('carrinho');
            window.history.replaceState({}, document.title, cleanUrl.toString());
          }
        }
      }
    }
  }, [products, productsWithDiscounts, activeAffiliate]);

  // SEO Dinâmico: Atualiza Title, Meta Description, Open Graph e Schema.org conforme a navegação
  useEffect(() => {
    switch (view) {
      case 'home-comercial':
        updatePageSEO({
          title: 'SB2B | Loja Oficial',
          description: 'Loja oficial e plataforma comercial de produtos, catálogo e programa de parceiros.',
          image: customization.logo || '',
          url: '/'
        });
        break;
      case 'store':
        updatePageSEO({
          title: 'Loja Oficial | Catálogo Completo',
          description: 'Explore nosso catálogo completo de produtos, ofertas e lançamentos.',
          image: customization.logo || '',
          url: '/?view=store'
        });
        break;
      case 'product-detail':
        if (activeProductForDetail) {
          const categoryObj = categories.find(c => c.id === activeProductForDetail.categoryId);
          const firstImg = activeProductForDetail.images?.[0] || customization.logo || '';
          updatePageSEO({
            title: `${activeProductForDetail.name} | Loja Oficial`,
            description: activeProductForDetail.description
              ? `${activeProductForDetail.description.slice(0, 155)}... Compre online.`
              : `Compre ${activeProductForDetail.name} em nossa loja oficial.`,
            image: firstImg,
            url: `/?p=${activeProductForDetail.id}`,
            type: 'product',
            product: {
              name: activeProductForDetail.name,
              description: activeProductForDetail.description,
              image: firstImg,
              price: activeProductForDetail.price || 0,
              category: categoryObj?.name || 'Catálogo',
              sku: activeProductForDetail.id
            }
          });
        }
        break;
      case 'about':
        updatePageSEO({
          title: 'Sobre Nós | Nossa História e Propósito',
          description: 'Conheça nossa história, missão e compromisso com clientes e parceiros.',
          url: '/?view=about'
        });
        break;
      case 'contact':
        updatePageSEO({
          title: 'Fale Conosco | Central de Atendimento',
          description: 'Tire dúvidas sobre seus pedidos, fretes ou produtos. Nossa equipe está pronta para atender você.',
          url: '/?view=contact'
        });
        break;
      case 'pre-cadastro':
        updatePageSEO({
          title: 'Seja um Afiliado ou Consultor',
          description: 'Cadastre-se e participe do nosso programa de parceiros e afiliados.',
          url: '/?view=pre-cadastro'
        });
        break;
      case 'security':
        updatePageSEO({
          title: 'Segurança, Privacidade e Termos',
          description: 'Confira nossas políticas de privacidade, segurança de dados e termos de uso.',
          url: '/?view=security'
        });
        break;
      case 'checkout':
      case 'dashboard':
      case 'customer-dashboard':
      case 'admin':
      case 'login':
        updatePageSEO({
          title: 'Área Segura',
          noIndex: true
        });
        break;
      default:
        break;
    }
  }, [view, activeProductForDetail, categories]);

  const adminUser =
    users.find(u => isAdminRole(u.role) && u.address?.street) ||
    users.find(u => isAdminRole(u.role));

  // --- 4. FUNÇÕES DE CARREGAMENTO DE DADOS ---

  // Refatorado: definida antes de loadDeferredData para evitar erro de inicialização
  const handleRefreshBlingQueue = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('bling_order_queue')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1000);

      if (error) throw error;
      if (data) {
        setBlingQueue(data.map((item: any) => ({
          id: item.id,
          orderId: item.order_id,
          status: item.status,
          blingOrderId: item.bling_order_id,
          attempts: item.attempts,
          lastError: item.last_error,
          createdAt: item.created_at,
          updatedAt: item.updated_at
        })));
      }
    } catch (err) {
      console.error('Erro ao buscar fila do Bling:', err);
    }
  }, []);

  const mapOrderRow = useCallback((o: any): Order => ({
    id: o.id, customerId: o.customer_id,
    items: (o.order_items || []).map((item: any) => ({
      productId: item.product_id, quantity: item.quantity, price: parseFloat(item.price),
      selectedVariation: item.selected_variation, selectedSize: item.selected_size
    })),
    total: parseFloat(o.total), status: (o.status && String(o.status).trim().toUpperCase() === 'SHIPPED') ? OrderStatus.IN_TRANSIT : o.status, paymentMethod: o.payment_method,
    affiliateId: o.affiliate_id, managerId: o.manager_id, createdAt: o.created_at,
    commissionCalculated: o.commission_calculated, trackingCode: o.tracking_code,
    carrier: o.carrier, shippingAddress: o.shipping_address, shippingLabelUrl: o.shipping_label_url,
    invoiceUrl: o.invoice_url,
    invoiceXmlUrl: o.invoice_xml_url,
    invoiceNumber: o.invoice_number,
    invoiceSeries: o.invoice_series,
    invoiceKey: o.invoice_key,
    invoiceBlingId: o.invoice_bling_id,
    invoiceIssuedAt: o.invoice_issued_at,
    platform_commission: o.platform_commission ? parseFloat(o.platform_commission) : 0,
    shippingCost: o.shipping_cost ? parseFloat(o.shipping_cost) : 0,
    customerName: o.customer_name, customerEmail: o.customer_email,
    couponCode: o.coupon_code,
    campaignId: o.campaign_id,
    labelId: o.superfrete_label_id,
    shippingLabels: o.shipping_labels || o.payment_data?.shipping_labels,
    trackingHistory: o.tracking_history,
    shippingServiceId: o.shipping_service_id,
    payment_data: o.payment_data,
    paymentId: o.payment_id,
    paymentStatus: o.payment_status,
    paymentStatusDetail: o.payment_status_detail,
    installments: o.installments
  }), []);

  const mergeOrdersIntoState = useCallback((mapped: Order[]) => {
    setOrders(prev => {
      const byId = new Map(prev.map(o => [o.id, o]));
      mapped.forEach(o => byId.set(o.id, o));
      return Array.from(byId.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    });
  }, []);

  const loadOrdersPage = useCallback(async (page: number, pageSize = 10): Promise<string[]> => {
    const cached = orderPageIdsRef.current.get(page);
    if (cached && cached.length > 0) {
      return cached;
    }
    if (allOrdersLoadedRef.current) {
      return [];
    }

    setIsLoadingOrdersPage(true);
    try {
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      const { data, error, count } = await supabase
        .from('orders')
        .select('*, order_items (*)', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(from, to);

      if (error) throw error;
      if (!isMountedRef.current) return [];

      const mapped = (data || []).map(mapOrderRow);
      mergeOrdersIntoState(mapped);

      const ids = mapped.map(o => o.id);
      orderPageIdsRef.current.set(page, ids);

      if (typeof count === 'number') {
        setTotalOrdersCount(count);
        if (count <= pageSize && page === 1) {
          allOrdersLoadedRef.current = true;
        }
      }
      return ids;
    } catch (err) {
      console.warn('[OrdersPagination] Erro ao carregar página de pedidos:', err);
      return [];
    } finally {
      if (isMountedRef.current) setIsLoadingOrdersPage(false);
    }
  }, [mapOrderRow, mergeOrdersIntoState]);

  const loadAllOrders = useCallback(async () => {
    if (allOrdersLoadedRef.current) return;
    setIsLoadingOrdersPage(true);
    try {
      const { data, error, count } = await supabase
        .from('orders')
        .select('*, order_items (*)', { count: 'exact' })
        .order('created_at', { ascending: false })
        .limit(5000);

      if (error) throw error;
      if (!isMountedRef.current) return;

      const mapped = (data || []).map(mapOrderRow);
      mergeOrdersIntoState(mapped);
      setTotalOrdersCount(typeof count === 'number' ? count : mapped.length);
      allOrdersLoadedRef.current = true;
    } catch (err) {
      console.warn('[OrdersPagination] Erro ao carregar todos os pedidos:', err);
    } finally {
      if (isMountedRef.current) setIsLoadingOrdersPage(false);
    }
  }, [mapOrderRow, mergeOrdersIntoState]);

  // Refatorado: definida antes de loadData
  const loadDeferredData = useCallback(async () => {
    if (hasLoadedDeferredRef.current) {
      console.log('[DeferredLoad] Dados já carregados nesta sessão. Pulando...');
      return;
    }
    const currentLoadId = ++loadIdRef.current;
    console.log(`[DeferredLoad] Iniciando carga de dados secundários (ID: ${currentLoadId})...`);
    
    // Carregar cada conjunto de dados independentemente para evitar que um erro bloqueie todos
    const runFetch = async (name: string, query: Promise<any>, setter: (data: any, count?: number | null) => void) => {
      try {
        const res = await query;
        if (!isMountedRef.current || currentLoadId !== loadIdRef.current) return;
        if (res.error) throw res.error;
        if (res.data) setter(res.data, res.count);
      } catch (err) {
        console.warn(`[DeferredLoad] Erro ao carregar ${name}:`, err);
      }
    };

    // Carrega inicialmente apenas os pedidos da página 1 (10 mais recentes); outras páginas são carregadas sob demanda
    runFetch('orders', supabase.from('orders').select('*, order_items (*)', { count: 'exact' }).order('created_at', { ascending: false }).range(0, 9), (data, count) => {
      const mapped = data.map(mapOrderRow);
      mergeOrdersIntoState(mapped);
      orderPageIdsRef.current.set(1, mapped.map((o: Order) => o.id));
      if (typeof count === 'number') {
        setTotalOrdersCount(count);
        if (count <= 10) allOrdersLoadedRef.current = true;
      }
    });

    runFetch('coupons', supabase.from('coupons').select('*').limit(1000), (data) => {
      setCoupons(data.map((c: any) => ({
        id: c.id, code: c.code, type: c.type, value: parseFloat(c.value),
        usageCount: c.usage_count, expiryDate: c.expiry_date, isFreeShipping: c.is_free_shipping || false,
        startDate: c.start_date || '',
        endDate: c.end_date || '',
        startTime: c.start_time || '',
        endTime: c.end_time || '',
        isSingleUse: c.is_single_use || false,
        isActive: c.is_active !== false,
        applicableProducts: c.applicable_products || [],
        applicableCategories: c.applicable_categories || [],
        applicableSubcategories: c.applicable_subcategories || [],
        maxUses: c.max_uses != null ? parseInt(c.max_uses) : undefined,
        minOrderValue: c.min_order_value ? parseFloat(c.min_order_value) : 0
      })));
    });

    runFetch('affiliate_requests', supabase.from('affiliate_requests').select('*').neq('id', '00000000-0000-0000-0000-000000000000'), (data) => {
      console.log(`[DeferredLoad] Affiliate Requests: ${data.length} registros.`);
      const uniqueRequests = Array.from(new Map(data.map((item: any) => [item.id, item])).values());
      setAffiliateRequests(uniqueRequests.map((r: any) => ({
        id: r.id, managerId: r.manager_id, status: r.status, data: r.data, createdAt: r.created_at
      })));
    });

    runFetch('commissions', supabase.from('commissions').select('id, amount, gross_amount, platform_fee_retained, status, release_date, payment_date, user_id, order_id, type').order('created_at', { ascending: false }).limit(5000), (data) => {
      setCommissions(data.map((c: any) => ({
        id: c.id, orderId: c.order_id, userId: c.user_id, amount: parseFloat(c.amount),
        grossAmount: c.gross_amount != null ? parseFloat(c.gross_amount) : undefined,
        platformFeeRetained: c.platform_fee_retained != null ? parseFloat(c.platform_fee_retained) : 0,
        type: c.type, status: c.status, releaseDate: c.release_date, paymentDate: c.payment_date
      })));
    });

    runFetch('withdrawals', supabase.from('withdrawal_requests').select('id, amount, status, created_at, processed_at, user_id, pix_key, bank_name, payment_id, declaration_commissions, declaration_taxes, declaration_no_employment, reject_reason, invoice_url, is_platform_billing, platform_billing_id, billing_due_date, billing_breakdown'), (data) => {
      setWithdrawalRequests(data.map((w: any) => ({
        id: w.id, userId: w.user_id, amount: parseFloat(w.amount), status: w.status,
        pixKey: w.pix_key, bankName: w.bank_name, createdAt: w.created_at,
        processedAt: w.processed_at, paymentId: w.payment_id, invoiceUrl: w.invoice_url,
        rejectReason: w.reject_reason,
        declarationCommissions: w.declaration_commissions,
        declarationTaxes: w.declaration_taxes,
        declarationNoEmployment: w.declaration_no_employment,
        isPlatformBilling: Boolean(w.is_platform_billing),
        platformBillingId: w.platform_billing_id || undefined,
        billingDueDate: w.billing_due_date || undefined,
        billingBreakdown: w.billing_breakdown || undefined
      })));
    });

    const fetchUsersWithFallback = async () => {
      let res = await supabase.from('users').select('id, name, email, role, cpf, gender, birth_date, phone, affiliate_code, manager_id, address, bank_account, password, must_reset_password, joined_at, auth_id, team_goal, marketing_opt_in, can_buy_marketing_kit, deleted_at');
      if (res.error && (res.error.message?.includes('can_buy_marketing_kit') || res.error.code === 'PGRST100')) {
        res = await supabase.from('users').select('id, name, email, role, cpf, gender, birth_date, phone, affiliate_code, manager_id, address, bank_account, password, must_reset_password, joined_at, auth_id, team_goal, marketing_opt_in, deleted_at');
      }
      return res;
    };

    runFetch('users', fetchUsersWithFallback(), (data) => {
      setUsers(data.map((u: any) => formatUserData(u)));
    });



    handleRefreshBlingQueue();
    hasLoadedDeferredRef.current = true;
  }, [handleRefreshBlingQueue]);

  // Invalidar cache de produtos e categorias no mount se houver parâmetro ref na URL
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const refCode = searchParams.get('ref') || (window.location.hash.includes('ref=') ? new URLSearchParams(window.location.hash.split('?')[1] || window.location.hash.replace('#', '')).get('ref') : null);
    if (refCode) {
      console.log('[Cache] Link de parceiro detectado na inicialização. Invalidando caches de dados para garantir descontos corretos.');
      localStorage.removeItem('sb2b_products_cache');
      localStorage.removeItem('sb2b_categories_cache');
      localStorage.removeItem('sb2b_cache_timestamp');
    }
  }, []);

  const loadData = useCallback(async () => {
    const startTime = performance.now();
    console.log('[ParallelLoad] Iniciando carregamento crítico...');

    const getProxiedUrl = (url: string | null | undefined) => {
      if (!url || typeof url !== 'string') return url;
      const supabaseOrigin = (import.meta.env.VITE_SUPABASE_URL?.trim() || 'https://ppnjfawmeayynawqodkv.supabase.co').replace(/\/$/, '');
      const isVercel = typeof window !== 'undefined' && window.location.hostname.includes('vercel.app');
      // Usa o proxy PHP apenas em produção fora da Vercel, respeitando dinamicamente o domínio atual
      if (import.meta.env.PROD && !isVercel && typeof window !== 'undefined' && url.includes(supabaseOrigin)) {
        return url.replace(supabaseOrigin, `${window.location.origin}/supabase-proxy.php`);
      }
      return url;
    };

    try {
      const CACHE_TTL = 60 * 60 * 1000;
      const CACHE_VERSION = 'v4';
      const cachedProducts = localStorage.getItem('sb2b_products_cache');
      const cachedCategories = localStorage.getItem('sb2b_categories_cache');
      const cacheTimestamp = localStorage.getItem('sb2b_cache_timestamp');
      const cacheVersion = localStorage.getItem('sb2b_cache_version');
      const isCacheValid = cacheTimestamp && (Date.now() - parseInt(cacheTimestamp)) < CACHE_TTL && cacheVersion === CACHE_VERSION;

      let productsPromise: any, categoriesPromise: any;
      if (isCacheValid && cachedProducts && cachedCategories) {
        try {
          const parsedProducts = JSON.parse(cachedProducts);
          const parsedCategories = JSON.parse(cachedCategories);
          if (Array.isArray(parsedProducts) && Array.isArray(parsedCategories) && parsedProducts.length > 0) {
            productsPromise = Promise.resolve({ data: parsedProducts, error: null });
            categoriesPromise = Promise.resolve({ data: parsedCategories, error: null });
          } else { throw new Error('Cache invalido'); }
        } catch {
          productsPromise = supabase.from('products').select('*');
          categoriesPromise = supabase.from('categories').select('*');
        }
      } else {
        productsPromise = supabase.from('products').select('*');
        categoriesPromise = supabase.from('categories').select('*');
      }

      const mapProduct = (p: any) => ({
        ...p,
        images: Array.isArray(p.images) ? p.images.map(getProxiedUrl) : [],
        price: parseFloat(p.price),
        discountPrice: p.discount_price ? parseFloat(p.discount_price) : (p.discountPrice ? parseFloat(p.discountPrice) : undefined),
        originalPrice: p.original_price ? parseFloat(p.original_price) : (p.originalPrice ? parseFloat(p.originalPrice) : undefined),
        categoryId: p.category_id || p.categoryId,
        subCategoryId: p.sub_category_id || p.subCategoryId,
        variationSkus: p.variation_skus || p.variationSkus,
        variationDimensions: p.variation_dimensions || p.variationDimensions,
        variationImages: p.variation_images || p.variationImages,
        variationStock: p.variation_stock || p.variationStock,
        fragranceIcon: p.fragrance_icon || p.fragranceIcon,
        sizePrices: p.size_prices || p.sizePrices,
        originalSizePrices: p.original_size_prices || p.originalSizePrices,
        usageInstructions: p.usage_instructions || p.usageInstructions,
        importantInfo: p.important_info || p.importantInfo,
        includedItems: p.included_items || p.includedItems,
        cstCsosn: p.cst_csosn || p.cstCsosn,
        weight: p.weight ? parseFloat(p.weight) : undefined,
        width: p.width ? parseFloat(p.width) : undefined,
        height: p.height ? parseFloat(p.height) : undefined,
        length: p.length ? parseFloat(p.length) : undefined,
        is_enabled: p.is_enabled ?? true,
        showFragrance: p.show_fragrance ?? true,
        isMarketingKit: p.is_marketing_kit || p.isMarketingKit || false,
        isOneTimePurchase: p.is_one_time_purchase, isAdhesionKit: p.is_adhesion_kit ?? false,
        // Multi-niche product fields
        productType: p.product_type || p.productType || 'SIMPLE',
        brand: p.brand || undefined,
        gtinEan: p.gtin_ean || p.gtinEan || undefined,
        shortDescription: p.short_description || p.shortDescription || undefined,
        tags: Array.isArray(p.tags) ? p.tags : [],
        variationLabels: Array.isArray(p.variation_labels || p.variationLabels) ? (p.variation_labels || p.variationLabels) : [],
        attributes: Array.isArray(p.attributes) ? p.attributes : [],
        customBadge: p.custom_badge || p.customBadge || undefined,
        compareAtPrice: (p.compare_at_price ?? p.compareAtPrice) ? parseFloat(p.compare_at_price ?? p.compareAtPrice) : undefined,
        costPrice: (p.cost_price ?? p.costPrice) ? parseFloat(p.cost_price ?? p.costPrice) : undefined,
        commissionable: p.commissionable ?? true,
        customCommissionPercent: (p.custom_commission_percent ?? p.customCommissionPercent) !== null && (p.custom_commission_percent ?? p.customCommissionPercent) !== undefined ? parseFloat(p.custom_commission_percent ?? p.customCommissionPercent) : undefined,
        cest: p.cest || undefined,
        originCode: p.origin_code !== undefined ? Number(p.origin_code) : (p.originCode !== undefined ? Number(p.originCode) : 0),
        unitOfMeasure: p.unit_of_measure || p.unitOfMeasure || 'UN',
        minOrderQty: Number(p.min_order_qty ?? p.minOrderQty ?? 1) || 1,
        maxOrderQty: (p.max_order_qty ?? p.maxOrderQty) ? Number(p.max_order_qty ?? p.maxOrderQty) : undefined,
        wholesaleTiers: Array.isArray(p.wholesale_tiers || p.wholesaleTiers) ? (p.wholesale_tiers || p.wholesaleTiers) : [],
        trackStock: p.track_stock ?? p.trackStock ?? true,
        allowBackorder: p.allow_backorder ?? p.allowBackorder ?? false,
        minStockAlert: Number(p.min_stock_alert ?? p.minStockAlert ?? 5),
        handlingDays: Number(p.handling_days ?? p.handlingDays ?? 0),
        requiresShipping: p.requires_shipping ?? p.requiresShipping ?? true,
        freeShipping: p.free_shipping ?? p.freeShipping ?? false,
        digitalFileUrl: p.digital_file_url || p.digitalFileUrl || undefined,
        kitItems: Array.isArray(p.kit_items || p.kitItems) ? (p.kit_items || p.kitItems) : [],
        videoUrl: p.video_url || p.videoUrl || undefined,
        slug: p.slug || undefined,
        seoTitle: p.seo_title || p.seoTitle || undefined,
        seoDescription: p.seo_description || p.seoDescription || undefined,
        isFeatured: p.is_featured ?? p.isFeatured ?? false,
        displayOrder: Number(p.display_order ?? p.displayOrder ?? 0),
      });

      // Timeout de 8s para queries em rede móvel lenta
      const withTimeout = (promise: any, ms = 8000) =>
        Promise.race([
          promise,
          new Promise<{ data: null; error: string }>((resolve) =>
            setTimeout(() => resolve({ data: null, error: 'timeout' }), ms)
          ),
        ]);

      // Produtos e categorias carregam em PARALELO e de forma INDEPENDENTE.
      // Cada um tem timeout próprio — nenhum bloqueia o outro.
      const productsWithTimeout = withTimeout(productsPromise);
      const categoriesWithTimeout = withTimeout(categoriesPromise);

      // Busca de depoimentos (pública, não bloqueia o render inicial)
      supabase.from('testimonials').select('*').then(({ data, error }) => {
        if (!error && data && isMountedRef.current) {
          setTestimonials(data.map((t: any) => ({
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
      });

      productsWithTimeout.then((productsRes: any) => {
        if (!isMountedRef.current) return;
        if (productsRes.data && productsRes.data.length > 0) {
          const mapped = productsRes.data.map(mapProduct);
          setProducts(mapped);
          if (!isCacheValid) {
            try {
              localStorage.setItem('sb2b_products_cache', JSON.stringify(mapped));
              localStorage.setItem('sb2b_cache_timestamp', Date.now().toString());
              localStorage.setItem('sb2b_cache_version', CACHE_VERSION);
            } catch { /* localStorage cheio — ignora */ }
          }
        }
        setIsLoadingAuth(false);
        console.log('[ParallelLoad] Produtos carregados. Loja liberada.');
      }).catch(() => setIsLoadingAuth(false));

      categoriesWithTimeout.then((categoriesRes: any) => {
        if (!isMountedRef.current || !categoriesRes.data) return;
        const sorted = categoriesRes.data.map((c: any) => ({
          ...c,
          iconName: c.icon_name,
          bannerUrl: c.banner_url,
          bannerUrlMobile: c.banner_url_mobile,
          infoImageUrl: c.info_image_url,
          infoImageUrlMobile: c.info_image_url_mobile,
          subCategories: Array.isArray(c.sub_categories) ? c.sub_categories.map((sc: any) => ({
            id: sc.id,
            name: sc.name,
            order: sc.order,
            affiliateDiscountPercentage: sc.affiliateDiscountPercentage ?? parseFloat(sc.affiliate_discount_percentage || 0)
          })) : undefined,
          videos: Array.isArray(c.videos) ? c.videos : [],
          affiliateDiscountPercentage: parseFloat(c.affiliate_discount_percentage || 0),
          isFeatured: c.is_featured,
          featuredOrder: c.featured_order !== undefined ? parseInt(c.featured_order) : 0,
          is_enabled: c.is_enabled ?? true
        })).sort((a: any, b: any) => (a.featuredOrder || 0) - (b.featuredOrder || 0));
        setCategories(sorted);
        if (!isCacheValid) {
          try { localStorage.setItem('sb2b_categories_cache', JSON.stringify(sorted)); } catch { /* ignora */ }
        }
      }).catch(() => { /* categorias opcionais - ignora falha */ });

      Promise.allSettled([productsWithTimeout, categoriesWithTimeout]).then(async (results) => {
        if (!isMountedRef.current) return;
        
        try {
          // Extrair imagens críticas do catálogo para preload (limitado para não travar muito o TTI)
          const imageUrls: string[] = [];
          const isMobile = window.innerWidth <= 768;
          
          // Imagens de categorias (banners e infos)
          const catRes = results[1] as any;
          if (catRes.status === 'fulfilled' && catRes.value?.data) {
            catRes.value.data.forEach((c: any) => {
              if (isMobile && c.banner_url_mobile) imageUrls.push(c.banner_url_mobile);
              else if (c.banner_url) imageUrls.push(c.banner_url);
              else if (c.banner_url_mobile) imageUrls.push(c.banner_url_mobile);

              if (isMobile && c.info_image_url_mobile) imageUrls.push(c.info_image_url_mobile);
              else if (c.info_image_url) imageUrls.push(c.info_image_url);
              else if (c.info_image_url_mobile) imageUrls.push(c.info_image_url_mobile);
            });
          }

          // Imagem principal dos primeiros produtos
          const preloadCount = isMobile ? 6 : 15;
          const prodRes = results[0] as any;
          if (prodRes.status === 'fulfilled' && prodRes.value?.data) {
            prodRes.value.data.slice(0, preloadCount).forEach((p: any) => {
              if (Array.isArray(p.images) && p.images.length > 0) {
                imageUrls.push(p.images[0]);
              }
            });
          }

          await preloadImages(imageUrls, isMobile ? 800 : 2500);
        } catch (err) {
          console.warn('[ParallelLoad] Falha no preload do catálogo:', err);
        }

        if (isMountedRef.current) setIsCatalogLoading(false);
      });

      // Customização em background (não crítica)
      supabase.from('site_customization').select('*').limit(1).maybeSingle().then((customizationRes: any) => {
        if (customizationRes.data) {
          setCustomization({
            logo: getProxiedUrl(customizationRes.data.logo),
            banners: Array.isArray(customizationRes.data.banners) 
              ? customizationRes.data.banners.map(getProxiedUrl)
              : [],
            primaryColor: customizationRes.data.primary_color,
            secondaryColor: customizationRes.data.secondary_color,
            footerImageUrl: customizationRes.data.footer_image_url || undefined
          });
        }
      }).catch(() => { /* customização opcional - ignora */ });

      // Carregar Campanhas para desconto
      getCampaigns().then(async (data) => {
        if (isMountedRef.current) {
          const now = new Date();
          const processed = await Promise.all(data.map(async (camp) => {
            if (camp.status === 'ACTIVE' && now > new Date(camp.endDate)) {
              try {
                const { updateCampaign } = await import('./src/services/analytics');
                await updateCampaign(camp.id, { status: 'ENDED' });
                return { ...camp, status: 'ENDED' as const };
              } catch (e) {
                console.error("Failed to auto-expire campaign in App:", e);
              }
            }
            return camp;
          }));
          setCampaigns(processed);
        }
      }).catch(err => console.error("Error loading campaigns in App:", err));

      // FASE 1.5: Configurações essenciais (Logística/Pagamento) - Carrega para todos (público)
      supabase.rpc('get_logistics_config_safely').then((logRes: any) => {
        if (!isMountedRef.current) return;
        if (logRes.data && logRes.data.length > 0) {
          const cfg = logRes.data[0];
          setLogisticsConfig({
            enabled: cfg.enabled,
            superFreteToken: cfg.super_frete_token,
            originZipCode: cfg.origin_zip_code,
            isSandbox: cfg.is_sandbox || false
          });
        }
      }).catch(() => { /* ignora erro de config pública */ });

      supabase.rpc('get_payment_config_safely').then((payRes: any) => {
        if (!isMountedRef.current) return;
        if (payRes.data && payRes.data.length > 0) {
          const cfg = payRes.data[0];
          setPaymentConfig(prev => ({
            mercadopagoEnabled: cfg.mercadopago_enabled ?? prev.mercadopagoEnabled,
            mercadopagoAccessToken: cfg.mercadopago_access_token || prev.mercadopagoAccessToken,
            mercadopagoPublicKey: cfg.mercadopago_public_key || prev.mercadopagoPublicKey,
            mercadopagoWebhookSecret: cfg.mercadopago_webhook_secret || prev.mercadopagoWebhookSecret,
            directPixKey: cfg.direct_pix_key || prev.directPixKey || ''
          }));
        }
      }).catch(() => { /* ignora erro de config pública */ });

      supabase.from('app_settings').select('rules').maybeSingle().then((pubSettings: any) => {
        if (!isMountedRef.current) return;
        if (pubSettings?.data?.rules) {
          setRules(prev => ({ ...prev, ...pubSettings.data.rules }));
        }
      }).catch(() => { /* ignora se RLS bloquear visitante */ });

      console.log(`[ParallelLoad] Fase 1 disparada em ${(performance.now() - startTime).toFixed(0)}ms`);

      // FASE 2: Configurações administrativas e dados do usuário — só quando há sessão ativa
      const { data: { session: currentSession } } = await supabase.auth.getSession();

      if (currentSession?.user) {
        console.log('[ParallelLoad] Sessão ativa detectada. Carregando configs admin...');

        const [settingsRes, tiersRes, blingRes] = await Promise.all([
          supabase.from('app_settings').select('rules, global_payment_days').limit(1).maybeSingle(),
          supabase.from('commission_tiers').select('*'),
          supabase.from('bling_config').select('*').limit(1).maybeSingle()
        ]);

        if (!isMountedRef.current) return;

        if (settingsRes.data) {
          if (settingsRes.data.rules) setRules(settingsRes.data.rules);
          if (settingsRes.data.global_payment_days) setGlobalPaymentDays(settingsRes.data.global_payment_days);
        }

        if (tiersRes.data) {
          setTiers(tiersRes.data.map((t: any) => ({
            id: t.id, name: t.name, minSales: parseFloat(t.min_sales),
            managerBonusPercentage: parseFloat(t.manager_bonus_percentage)
          })).sort((a: any, b: any) => a.minSales - b.minSales));
        }

        if (blingRes.data) {
          const cfg = blingRes.data;
          setBlingConfig({
            clientId: cfg.client_id || '',
            clientSecret: cfg.client_secret || '',
            accessToken: cfg.access_token,
            refreshToken: cfg.refresh_token,
            expiresIn: cfg.expires_in,
            tokenUpdatedAt: cfg.token_updated_at,
            enabled: cfg.enabled || false,
            paymentMapping: cfg.payment_mapping,
            stockLastSyncedAt: cfg.stock_last_synced_at,
            stockSyncSummary: cfg.stock_sync_summary
          });
        }

        const urlParams = new URLSearchParams(window.location.search);
        const blingCode = urlParams.get('code');
        const blingState = urlParams.get('state');

        if (blingCode && blingState === 'bling_auth') {
          const newUrl = window.location.pathname;
          window.history.replaceState({}, document.title, newUrl);
          supabase.functions.invoke('bling-auth', { body: { action: 'handle_callback', code: blingCode } }).then(({ error }) => {
            if (!error) loadData();
          });
        }

        loadDeferredData();
        console.log(`[ParallelLoad] Fase 2 (admin) concluída em ${(performance.now() - startTime).toFixed(0)}ms`);
      }

    } catch (error: any) {
      if (error?.name === 'AbortError') return;
      console.error('Erro crítico no carregamento paralelo:', error);
      setIsLoadingAuth(false);
    }
  }, [loadDeferredData]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    // Check active session immediately on mount
    const checkSession = async () => {
      try {
        // Timeout de 3s para evitar travamento em redes lentas (4G) onde supabase.co pode ser lento
        const sessionPromise = supabase.auth.getSession();
        const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000));
        
        const result = await Promise.race([sessionPromise, timeoutPromise]);
        
        if (!result) {
          // Timeout: trata como sem sessão para liberar a tela
          console.warn('[Auth] getSession() timeout. Liberando tela sem sessão.');
          setIsLoadingAuth(false);
          return;
        }

        const { data: { session } } = result;
        if (session?.user) {
          console.log('[Auth] Sessão existente encontrada no start:', session.user.email);
          handleUserLoad(session);
        } else {
          console.log('[Auth] Nenhuma sessão ativa no start.');
          setIsLoadingAuth(false);
        }
      } catch {
        console.warn('[Auth] Erro ao verificar sessão. Liberando tela.');
        setIsLoadingAuth(false);
      }
    };

    // Extracted user loading logic to be reusable
    const handleUserLoad = async (session: any) => {
      if (session?.user) {
        console.log('[Auth] Session User ID:', session.user.id);
        try {
          console.log('[Auth] Query Iniciando (v1.0.3): buscando perfil...');

          // --- PASSO 1: FAST PATH (MEMÓRIA) ---
          // Tenta encontrar o usuário na lista já carregada no estado 'users'
          const userInMemory = users.find(u =>
            u.auth_id === session.user.id || u.email === session.user.email
          );

          if (userInMemory) {
            console.log('[Auth] Perfil encontrado em MEMÓRIA (Cache):', userInMemory.role);
            setCurrentUser(userInMemory);
            // Don't return here! We must continue to verify must_reset_password from the DB.
          }

          // --- PASSO 2: QUERY DB (PRIMARY) ---
          // OTIMIZAÇÃO: Usar maybeSingle() ao invés de limit(1) + timeout race
          console.log('[Auth] Perfil não estava em memória. Consultando DB...');
          const { data: dbUser, error: fetchError } = await supabase
            .from('users')
            .select('*')
            .eq('auth_id', session.user.id)
            .maybeSingle();

          if (dbUser) {
            console.log('[Auth] Perfil carregado do DB via auth_id:', dbUser.role);
            const formattedUser = formatUserData(dbUser);
            localStorage.setItem('sb2b_role', formattedUser.role);
            setCurrentUser(formattedUser);
            
            // Check for mandatory password reset
            if (formattedUser.mustResetPassword) {
              console.log('[Auth] Usuário logado via DB deve resetar senha.');
              setForcePasswordReset(true);
              setView('login');
            }
          } else if (fetchError) {
            console.error('[Auth] Erro ao buscar perfil por auth_id:', fetchError);
            // --- PASSO 3: FALLBACK (DIRECT EMAIL) ---
            console.log('[Auth] Tentando fallback direto por email:', session.user.email);
            const { data: emailUser, error: emailError } = await supabase
              .from('users')
              .select('*')
              .ilike('email', (session.user.email || '').trim().toLowerCase())
              .maybeSingle();

            if (emailUser) {
              console.log('[Auth] Perfil encontrado via Email Fallback.');
              const formattedUser = formatUserData(emailUser);
              localStorage.setItem('sb2b_role', formattedUser.role);
              setCurrentUser(formattedUser);
              
              // Check for mandatory password reset
              if (formattedUser.mustResetPassword) {
                console.log('[Auth] Usuário logado via fallback deve resetar senha.');
                setForcePasswordReset(true);
                setView('login');
              }
            } else {
              console.error('[Auth] Nenhum perfil encontrado (auth_id ou email).');
            }
          } else {
            console.warn('[Auth] Usuário não encontrado na tabela users.');
          }
        } catch (err) {
          console.error('[Auth] Erro inesperado no fluxo de autenticação:', err);
        } finally {
          setIsLoadingAuth(false);
        }
      }
    };

    checkSession();

    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.log('[Auth] Event change:', event, session?.user?.email);

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
        // OTIMIZAÇÃO: Se for apenas um refresh de token para o MESMO usuário, evitamos recarregar tudo
        if (event === 'TOKEN_REFRESHED' && currentUserRef.current?.auth_id === session?.user?.id) {
          console.log('[Auth] Token atualizado em segundo plano. Mantendo estado atual.');
          return;
        }

        // Detectar se este SIGNED_IN veio de um verifyOtp de recuperação de senha (token_hash flow)
        if (pendingRecoveryRef.current) {
          console.log('[Auth] SIGNED_IN detectado como fluxo de recovery (token_hash). Redirecionando para reset de senha.');
          pendingRecoveryRef.current = false;
          setForcePasswordReset(true);
          setView('login');
          setIsLoadingAuth(false);
          return;
        }

        // Bloquear recarga do usuário durante o fluxo de reset de senha para evitar race condition
        if (isResettingPasswordRef.current) {
          console.log('[Auth] Ignorando handleUserLoad durante reset de senha ativo.');
          return;
        }
        handleUserLoad(session);
        hasLoadedDeferredRef.current = false; // Reset flag to allow reloading private data (affiliate requests, etc.)
        loadData();
        // loadDeferredData só roda aqui (via loadData que verifica sessão) para não duplicar
      } else if (event === 'PASSWORD_RECOVERY') {
        console.log('[Auth] Usuário solicitou recuperação de senha. Redirecionando para LoginView com forceReset...');
        // Limpar a sessão antiga por precaução? O Supabase já lida com isso.
        // O Supabase iniciará uma sessão automaticamente com o link de recovery
        setForcePasswordReset(true);
        setView('login');
      } else if (event === 'SIGNED_OUT') {
        console.log('[Auth] Usuário deslogado.');

        // Só limpamos o carrinho se o usuário estava realmente logado
        // Isso evita limpar o carrinho de um visitante se houver um evento SIGNED_OUT inesperado
        if (currentUser) {
          setCart([]);
          localStorage.removeItem('sb2b_cart');
          hasLoadedDeferredRef.current = false; // Permite recarga de dados para um novo login
        }

        setCurrentUser(null);
        // Limpar flags do sessionStorage para permitir recarga no próximo login
        Object.keys(sessionStorage).forEach(key => {
          if (key.startsWith('cart_loaded_')) sessionStorage.removeItem(key);
        });
        setView('home-comercial');
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);


  // Persistir View sempre que mudar
  useEffect(() => {
    if (!isLoadingAuth) {
      localStorage.setItem('sb2b_current_view', view);
    }
  }, [view, isLoadingAuth]);

  // VALIDAÇÃO REATIVA DE PERMISSÕES: Garante que o usuário assuma as permissões do novo perfil imediatamente
  useEffect(() => {
    if (isLoadingAuth || !currentUser) return;

    // Se o usuário estiver desativado, não pode acessar 'dashboard' nem 'admin'
    if (currentUser.deletedAt) {
      const restrictedViews = ['dashboard', 'admin'];
      if (restrictedViews.includes(view)) {
        console.warn('[Security] Usuário desativado tentou acessar view restrita. Redirecionando.');
        setView('deactivated-dashboard');
        window.scrollTo(0, 0);
        return;
      }
    }

    // Se estiver na view de super-admin mas não for SUPER_ADMIN, volta para loja
    if (view === 'super-admin' && currentUser.role !== UserRole.SUPER_ADMIN) {
      console.warn('[Security] Acesso negado à Gestão de Clientes.');
      setView('store');
      window.scrollTo(0, 0);
      return;
    }

    // Se estiver na view de admin mas não for admin/super-admin, volta para loja
    if (view === 'admin' && !isAdminRole(currentUser.role)) {
      console.warn('[Security] Perfil alterado ou acesso negado. Saindo da visão Admin.');
      setView('store');
      window.scrollTo(0, 0);
    }

    // Se estiver no dashboard (Afiliado/Gestor) mas agora for apenas Cliente, redireciona
    if (view === 'dashboard' && currentUser.role === UserRole.CUSTOMER) {
      console.warn('[Security] Perfil alterado para Cliente. Redirecionando para Dashboard de Cliente.');
      setView('customer-dashboard');
      window.scrollTo(0, 0);
    }

    // Se for Admin, ele tem acesso a tudo, então não precisa de restrição no 'dashboard' ou 'customer-dashboard'
  }, [currentUser?.role, currentUser?.deletedAt, view, isLoadingAuth]);

  // GUARDA DE SEGURANÇA: Bloqueio Total para Reset de Senha Obrigatório
  useEffect(() => {
    // Não redirecionar durante o fluxo ativo de reset de senha (evita race condition)
    if (isResettingPasswordRef.current) return;
    if (!isLoadingAuth && currentUser?.mustResetPassword && view !== 'login') {
      console.log('[Security] Redirecionamento forçado para reset de senha. View atual:', view);
      setForcePasswordReset(true);
      setView('login');
    }
  }, [currentUser, view, isLoadingAuth]);

  // Persistir carrinho sempre que mudar
  useEffect(() => {
    localStorage.setItem('sb2b_cart', JSON.stringify(cart));

    // Sincronizar com Supabase se logado e não estiver em processo de carga
    if (currentUser && !isLoadingAuth && !isCartLoading) {
      // Debounce unificado de 1.5s — evita bloquear o click handler em qualquer caso
      const syncTimeout = setTimeout(() => {
        syncCartToSupabase(currentUser.id, cart);
      }, 1500);
      return () => clearTimeout(syncTimeout);
    }
  }, [cart, currentUser, isLoadingAuth, isCartLoading]);

  // Ref para evitar múltiplas sincronizações simultâneas que causam race conditions
  const isSyncingRef = useRef(false);

  const syncCartToSupabase = async (userId: string, currentCart: CartItem[]) => {
    if (isCartLoading || !userId || isSyncingRef.current) return;

    try {
      isSyncingRef.current = true;
      console.log('[CartSync] Sincronizando carrinho com o banco...');
      
      // 1. Deletar itens antigos (Limpeza para sincronização total)
      const { error: deleteError } = await supabase.from('cart_items').delete().eq('user_id', userId);
      if (deleteError) throw deleteError;

      // 2. Inserir novos (Deduplicados por segurança antes do envio)
      if (currentCart.length > 0) {
        const uniqueItems = currentCart.reduce((acc: CartItem[], item) => {
          const key = `${item.id}-${item.selectedVariation || ''}-${item.selectedSize || ''}`;
          if (!acc.some(i => `${i.id}-${i.selectedVariation || ''}-${i.selectedSize || ''}` === key)) {
            acc.push(item);
          }
          return acc;
        }, []);

        const { error: insertError } = await supabase.from('cart_items').insert(
          uniqueItems.map(item => ({
            user_id: userId,
            product_id: item.id,
            quantity: item.quantity,
            selected_variation: item.selectedVariation || '',
            selected_size: item.selected_size || item.selectedSize || '',
            selected: item.selected !== false
          }))
        );
        if (insertError) throw insertError;
      }
      console.log('[CartSync] Sincronização concluída.');
    } catch (err) {
      console.error('[CartSync] Erro ao sincronizar carrinho:', err);
    } finally {
      isSyncingRef.current = false;
    }
  };

  const loadCartFromSupabase = async (userId: string) => {
    if (!userId || isCartLoading) return;
    setIsCartLoading(true);

    try {
      console.log('[CartLoad] Buscando itens do Supabase para:', userId);
      const { data, error } = await supabase
        .from('cart_items')
        .select('*')
        .eq('user_id', userId);

      if (error) throw error;

      if (data && data.length > 0) {
        // Se o carrinho foi limpo recentemente (nos últimos 3s), não re-adicionamos do banco
        // Isso evita que itens fantasmas voltem se a sincronização de limpeza ainda estiver pendente
        if (Date.now() - lastClearedRef.current < 3000) {
          console.log('[CartLoad] Abortando carga: carrinho limpo recentemente.');
          return;
        }

        // Precisamos dos produtos carregados para remontar o CartItem
        setCart(prevLocalCart => {
          const merged = [...prevLocalCart];

          data.forEach(dbItem => {
            const product = products.find(p => p.id === dbItem.product_id);
            if (!product) return;

            const existingIndex = merged.findIndex(m =>
              m.id === dbItem.product_id &&
              m.selectedSize === dbItem.selected_size &&
              m.selectedVariation === dbItem.selected_variation
            );

            if (existingIndex === -1) {
              // Resolver preço correto considerando a variação/tamanho selecionado
              let resolvedPrice = product.price;
              if (dbItem.selected_size && product.sizes && product.sizePrices) {
                const sizeIdx = product.sizes.findIndex(
                  (s: string) => s.toLowerCase() === (dbItem.selected_size || '').toLowerCase()
                );
                if (sizeIdx !== -1 && Number(product.sizePrices[sizeIdx]) > 0) {
                  resolvedPrice = Number(product.sizePrices[sizeIdx]);
                }
              }

              merged.push({
                ...product,
                price: resolvedPrice,
                quantity: dbItem.quantity,
                selectedVariation: dbItem.selected_variation,
                selectedSize: dbItem.selected_size,
                selected: dbItem.selected
              });
            }
            // Se já existe no carrinho local (carregado via localStorage), não somamos a quantidade
            // para evitar o loop de duplicação a cada refresh. O localStorage é considerado a fonte
            // mais atualizada para a sessão ativa.
          });
          return merged;
        });
        console.log(`[CartLoad] ${data.length} itens mesclados do banco.`);
      }
    } catch (err) {
      console.error('[CartLoad] Erro ao carregar carrinho:', err);
    } finally {
      setIsCartLoading(false);
    }
  };

  // Carregar dados específicos do usuário sempre que ele logar ou mudar (Reseta após logout/login)
  useEffect(() => {
    if (currentUser && currentUser.role !== UserRole.CUSTOMER) {
      const loadUserSpecificData = async () => {
        console.log('[App] Carregando dados específicos para:', currentUser.email, `(${currentUser.role})`);

        try {
          // 1. Carregar Comissões e Saques (Sempre necessário para Afiliados e Gestores)
          const [commRes, withRes] = await Promise.all([
            supabase.from('commissions').select('id, amount, gross_amount, platform_fee_retained, status, release_date, payment_date, user_id, order_id, type'),
            supabase.from('withdrawal_requests').select('id, amount, status, created_at, processed_at, user_id, pix_key, bank_name, payment_id, declaration_commissions, declaration_taxes, declaration_no_employment, reject_reason, invoice_url, is_platform_billing, platform_billing_id, billing_due_date, billing_breakdown')
          ]);

          if (commRes.data) {
            setCommissions(commRes.data.map((c: any) => ({
              id: c.id,
              orderId: c.order_id,
              userId: c.user_id,
              amount: parseFloat(c.amount),
              grossAmount: c.gross_amount != null ? parseFloat(c.gross_amount) : undefined,
              platformFeeRetained: c.platform_fee_retained != null ? parseFloat(c.platform_fee_retained) : 0,
              type: c.type,
              status: c.status,
              releaseDate: c.release_date,
              paymentDate: c.payment_date
            })));
          }

          if (withRes.data) {
            const formatted = withRes.data.map((w: any) => ({
              id: w.id,
              userId: w.user_id,
              amount: parseFloat(w.amount),
              status: w.status,
              pixKey: w.pix_key,
              bankName: w.bank_name,
              createdAt: w.created_at,
              processedAt: w.processed_at,
              invoiceUrl: w.invoice_url,
              rejectReason: w.reject_reason,
              declarationCommissions: w.declaration_commissions,
              declarationTaxes: w.declaration_taxes,
              declarationNoEmployment: w.declaration_no_employment,
              isPlatformBilling: Boolean(w.is_platform_billing),
              platformBillingId: w.platform_billing_id || undefined,
              billingDueDate: w.billing_due_date || undefined,
              billingBreakdown: w.billing_breakdown || undefined
            }));

            setWithdrawalRequests(prev => {
              const existingIds = new Set(prev.map(w => w.id));
              const news = formatted.filter((w: any) => !existingIds.has(w.id));
              return news.length > 0 ? [...prev, ...news] : prev;
            });
          }

          // 2. Lógica para Gestores e Afiliados (Carregamento de Equipe, Pedidos e Clientes)
          let userIdsToLoad = new Set<string>([currentUser.id]);
          let affiliateIdsQuery = [currentUser.id];

          if ([UserRole.MANAGER].includes(currentUser.role as UserRole)) {
            const { data: teamMembers } = await supabase
              .from('users')
              .select('*')
              .eq('manager_id', currentUser.id);

            if (teamMembers) {
              const formattedTeam = teamMembers.map(formatUserData);
              formattedTeam.forEach(u => userIdsToLoad.add(u.id));
              affiliateIdsQuery = [...affiliateIdsQuery, ...formattedTeam.map(u => u.id)];
            }
          }

          // Carregar todos os pedidos onde o usuário (ou sua equipe) é o afiliado
          const { data: relatedOrders } = await supabase
            .from('orders')
            .select('*, order_items (*)')
            .in('affiliate_id', affiliateIdsQuery)
            .order('created_at', { ascending: false });

          if (relatedOrders) {
            const formattedOrders = relatedOrders.map((o: any) => ({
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
              shippingCost: o.shipping_cost ? parseFloat(o.shipping_cost) : 0,
              platform_commission: o.platform_commission ? parseFloat(o.platform_commission) : 0,
              discountApplied: o.discount_applied ? parseFloat(o.discount_applied) : undefined,
              couponCode: o.coupon_code,
              status: (o.status && String(o.status).trim().toUpperCase() === 'SHIPPED') ? OrderStatus.IN_TRANSIT : o.status,
              paymentMethod: o.payment_method,
              affiliateId: o.affiliate_id,
              managerId: o.manager_id,
              createdAt: o.created_at,
              campaignId: o.campaign_id,
              commissionCalculated: o.commission_calculated,
              trackingCode: o.tracking_code,
              carrier: o.carrier,
              estimatedDelivery: o.estimated_delivery,
              shippingAddress: o.shipping_address,
              shippingLabelUrl: o.shipping_label_url,
              labelId: o.superfrete_label_id,
              trackingHistory: o.tracking_history,
              paymentId: o.payment_id,
              paymentStatus: o.payment_status,
              paymentStatusDetail: o.payment_status_detail,
              customerName: o.customer_name,
              customerEmail: o.customer_email,
              payment_data: o.payment_data,
              installments: o.installments
            }));

            // Adicionar IDs dos clientes vinculados aos pedidos para carregar o nome deles
            formattedOrders.forEach((o: any) => {
              if (o.customerId) userIdsToLoad.add(o.customerId);
            });

            setOrders(prev => {
              const existingIds = new Set(prev.map(o => o.id));
              const newOrders = formattedOrders.filter((o: any) => !existingIds.has(o.id));
              return newOrders.length > 0 ? [...prev, ...newOrders] : prev;
            });
          }

          // Carregar os dados de todos os usuários envolvidos (Membros, Clientes e Próprio User)
          if (userIdsToLoad.size > 0) {
            const { data: usersToLoad } = await supabase
              .from('users')
              .select('*')
              .in('id', Array.from(userIdsToLoad));

            if (usersToLoad) {
              const formattedUsers = usersToLoad.map(formatUserData);
              setUsers(prev => {
                const existingIds = new Set(prev.map(u => u.id));
                const newUsers = formattedUsers.filter(u => !existingIds.has(u.id));
                return newUsers.length > 0 ? [...prev, ...newUsers] : prev;
              });
            }
          }
        } catch (err) {
          console.error('[App] Erro ao carregar dados pós-login:', err);
        }
      };
      loadUserSpecificData();
    } else if (currentUser) {
      // Garante que clientes (CUSTOMER) sempre carreguem todos os seus próprios pedidos,
      // independentemente da paginação inicial da tela de pedidos.
      const loadCustomerOrders = async () => {
        try {
          const { data: customerOrders, error } = await supabase
            .from('orders')
            .select('*, order_items (*)')
            .eq('customer_id', currentUser.id)
            .order('created_at', { ascending: false });

          if (error) throw error;
          if (customerOrders && customerOrders.length > 0) {
            mergeOrdersIntoState(customerOrders.map(mapOrderRow));
          }
        } catch (err) {
          console.error('[App] Erro ao carregar pedidos do cliente:', err);
        }
      };
      loadCustomerOrders();
    }
  }, [currentUser, mapOrderRow, mergeOrdersIntoState]);

  // Re-hidratar preços do carrinho quando os produtos forem carregados
  // Usa productsWithDiscounts para preservar o desconto do afiliado ativo
  useEffect(() => {
    if (productsWithDiscounts.length === 0) return;

    setCart(prevCart => {
      let changed = false;
      const updated = prevCart.map(item => {
        const product = productsWithDiscounts.find(p => p.id === item.id || p.id === (item as any).productId);
        if (!product) return item;

        const {
          itemPrice: correctPrice,
          itemOriginalPrice: correctOriginalPrice,
          itemDiscountPrice: correctDiscountPrice
        } = resolveCartItemPricing(product, item.selectedSize, item.quantity);

        if (
          correctPrice !== item.price ||
          correctOriginalPrice !== item.originalPrice ||
          correctDiscountPrice !== item.discountPrice ||
          JSON.stringify(item.sizePrices) !== JSON.stringify(product.sizePrices) ||
          JSON.stringify(item.originalSizePrices) !== JSON.stringify((product as any).originalSizePrices)
        ) {
          changed = true;
          return {
            ...item,
            price: correctPrice,
            originalPrice: correctOriginalPrice,
            discountPrice: correctDiscountPrice,
            sizePrices: product.sizePrices,
            originalSizePrices: (product as any).originalSizePrices
          };
        }
        return item;
      });

      return changed ? updated : prevCart;
    });
  }, [productsWithDiscounts, cart.length]); // Monitoramos cart.length para disparar quando itens forem carregados do DB

  // Carregar carrinho do banco após o login e carregamento de produtos

  useEffect(() => {
    if (currentUser && products.length > 0 && !isCartLoading) {
      // Usamos o ID do usuário como chave para carregar apenas uma vez por login nesta aba
      const loadedKey = `cart_loaded_${currentUser.id}`;
      if (!sessionStorage.getItem(loadedKey)) {
        loadCartFromSupabase(currentUser.id);
        sessionStorage.setItem(loadedKey, 'true');
      }
    }
  }, [currentUser, products.length, isCartLoading]);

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
                commissionCalculated: updatedOrder.commission_calculated,
                paymentId: updatedOrder.payment_id,
                paymentStatus: updatedOrder.payment_status,
                paymentStatusDetail: updatedOrder.payment_status_detail,
                payment_data: updatedOrder.payment_data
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


  // Refs para evitar loops infinitos em useEffects que dependem desses valores
  const activeAffiliateRef = useRef<User | null>(null);
  useEffect(() => {
    activeAffiliateRef.current = activeAffiliate;
  }, [activeAffiliate]);

  const usersRef = useRef<User[]>([]);
  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  useEffect(() => {
    const handleTracking = async () => {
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
        // Primeiro tenta encontrar na memória
        let affiliate = usersRef.current.find(u => u.affiliateCode?.toUpperCase() === refCode?.toUpperCase() && !u.deletedAt);

        // Se não encontrar na memória, busca direto no banco
        if (!affiliate) {
          console.log('[Tracking] Ref encontrado na URL mas não em memória. Buscando no DB:', refCode);
          try {
            // Busca o afiliado, incluindo os desativados para checar
            const { data } = await supabase
              .from('users')
              .select('*')
              .ilike('affiliate_code', refCode)
              .maybeSingle();

            if (data) {
              if (data.deleted_at) {
                console.log('[Tracking] Afiliado encontrado mas está desativado:', data.name);
                alert(`O link de afiliado "${data.name}" não está mais ativo. O desconto não será aplicado.`);
                // Remove the ref parameter from the URL to prevent confusion
                const newUrl = window.location.href.replace(new RegExp(`([?&])ref=${refCode}(&|$)`, 'i'), '$1').replace(/[?&]$/, '');
                window.history.replaceState({}, document.title, newUrl);
              } else {
                affiliate = formatUserData(data);
                console.log('[Tracking] Afiliado encontrado no DB:', affiliate.name);
              }
            }
          } catch (err) {
            console.error('[Tracking] Erro ao buscar afiliado por código:', err);
          }
        }

        if (affiliate && affiliate.id !== activeAffiliateRef.current?.id) {
          setActiveAffiliate(affiliate);
          // Persiste o objeto completo atomicamente — evita dessincronia entre affiliate_id e manager_id
          localStorage.setItem('sb2b_affiliate_session', JSON.stringify({
            id: affiliate.id,
            name: affiliate.name,
            managerId: affiliate.managerId || null,
          }));
          localStorage.setItem('sb2b_last_activity', Date.now().toString());
        } else if (!affiliate) {
          handleClearAffiliate();
        }
      } else {
        // Se NÃO há parâmetro ref na URL atual, verifica se há sessão ativa e válida em localStorage
        const sessionStr = localStorage.getItem('sb2b_affiliate_session');
        const lastActivity = localStorage.getItem('sb2b_last_activity');
        const INACTIVITY_LIMIT = 60 * 60 * 1000;
        const isSessionActive = sessionStr && lastActivity && (Date.now() - parseInt(lastActivity)) < INACTIVITY_LIMIT;

        if (!isSessionActive && !activeAffiliateRef.current) {
          handleClearAffiliate();
        }
      }
    };

    let isMounted = true;
    handleTracking();
    window.addEventListener('hashchange', handleTracking);
    return () => {
      isMounted = false;
      window.removeEventListener('hashchange', handleTracking);
    };
  }, []); // Removido dependencies que causavam loop

  // Segundo passe: quando a lista de users carrega e o afiliado da URL ainda não foi resolvido.
  // Garante que o banner apareça imediatamente sem precisar aguardar o fallback assíncrono do DB.
  useEffect(() => {
    if (users.length === 0) return;
    if (activeAffiliate) return; // já resolvido no primeiro passe

    const searchParams = new URLSearchParams(window.location.search);
    let refCode = searchParams.get('ref');

    if (!refCode) {
      const hash = window.location.hash;
      if (hash.includes('ref=')) {
        const hashParams = new URLSearchParams(hash.split('?')[1] || hash.replace('#', '').replace('?', ''));
        refCode = hashParams.get('ref');
      }
    }

    if (!refCode) {
      // Tentar restaurar da sessão ativa em localStorage se não expirou
      const sessionStr = localStorage.getItem('sb2b_affiliate_session');
      const lastActivity = localStorage.getItem('sb2b_last_activity');
      const INACTIVITY_LIMIT = 60 * 60 * 1000;
      if (sessionStr && lastActivity && (Date.now() - parseInt(lastActivity)) < INACTIVITY_LIMIT) {
        try {
          const session = JSON.parse(sessionStr);
          if (session?.id) {
            const affiliate = users.find(u => u.id === session.id && !u.deletedAt);
            if (affiliate) {
              console.log('[App] Restaurando sessão ativa do parceiro da memória:', affiliate.name);
              setActiveAffiliate(affiliate);
              return;
            }
          }
        } catch { /* ignora erro de parse */ }
      }
      return;
    }

    // Filtrar afiliados desativados ao resolver o link
    const affiliate = users.find(u => u.affiliateCode?.toUpperCase() === refCode!.toUpperCase() && !u.deletedAt);
    if (affiliate) {
      setActiveAffiliate(affiliate);
      localStorage.setItem('sb2b_affiliate_session', JSON.stringify({
        id: affiliate.id,
        name: affiliate.name,
        managerId: affiliate.managerId || null,
      }));
      localStorage.setItem('sb2b_last_activity', Date.now().toString());
    }
  }, [users]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClearAffiliate = () => {
    console.log('[App] Clearing affiliate indication.');
    setActiveAffiliate(null);
    // Remove sessão atômica e chaves legadas
    localStorage.removeItem('sb2b_affiliate_session');
    localStorage.removeItem('sb2b_active_affiliate_id');
    localStorage.removeItem('sb2b_active_affiliate_manager_id');
    localStorage.removeItem('sb2b_last_activity');
  };
  
  // Sincronização automática de Afiliados/Gestores logados
  useEffect(() => {
    // Apenas auto-atribui se NÃO houver parâmetro ref na URL que explicitamente indique outro afiliado
    const searchParams = new URLSearchParams(window.location.search);
    const refCode = searchParams.get('ref') || (window.location.hash.includes('ref=') ? new URLSearchParams(window.location.hash.split('?')[1] || window.location.hash.replace('#', '')).get('ref') : null);
    
    if (currentUser && !currentUser.deletedAt && (currentUser.role === 'AFFILIATE' || currentUser.role === 'MANAGER')) {
      // Se não há parâmetro de afiliado na URL nem afiliado ativo, define o próprio usuário logado
      if (!refCode && !activeAffiliate) {
        console.log('[App] Iniciando auto-atribuição para usuário logado:', currentUser.name);
        setActiveAffiliate(currentUser);
        localStorage.setItem('sb2b_affiliate_session', JSON.stringify({
          id: currentUser.id,
          name: currentUser.name,
          managerId: currentUser.managerId || null,
        }));
      }
    }
  }, [currentUser, activeAffiliate]);

  // Segurança extra: se o activeAffiliate atual estiver desativado, limpa-o
  useEffect(() => {
    if (activeAffiliate && activeAffiliate.deletedAt) {
      console.warn('[App] activeAffiliate detectado como desativado. Removendo indicação.');
      handleClearAffiliate();
    }
  }, [activeAffiliate]);

  // Inactivity Timeout for Affiliate Indication
  useEffect(() => {
    if (!activeAffiliate) return;

    const INACTIVITY_LIMIT = 60 * 60 * 1000; // 60 minutes

    const checkInactivity = () => {
      const last = localStorage.getItem('sb2b_last_activity');
      if (last) {
        const timeSinceLastActivity = Date.now() - parseInt(last);
        if (timeSinceLastActivity > INACTIVITY_LIMIT) {
          // Só limpa se o carrinho não tiver itens com desconto de afiliado
          const hasDiscountedItems = cart.some(item => item.discountPrice && item.discountPrice < item.price);
          
          if (!hasDiscountedItems) {
            console.log('[Inactivity] Affiliate session expired.');
            handleClearAffiliate();
          } else {
            // Se tem itens com desconto, renovamos o timestamp para não ficar tentando limpar toda hora
            localStorage.setItem('sb2b_last_activity', Date.now().toString());
            console.log('[Inactivity] Affiliate session timeout reached but cart has discounted items. Keeping session.');
          }
        }
      } else {
        // Se não tem timestamp, inicia agora
        localStorage.setItem('sb2b_last_activity', Date.now().toString());
      }
    };

    const updateActivity = () => {
      localStorage.setItem('sb2b_last_activity', Date.now().toString());
    };

    // Initial check
    checkInactivity();

    // Listeners for activity
    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach(event => window.addEventListener(event, updateActivity));

    // Interval check every 1 minute
    const interval = setInterval(checkInactivity, 60000);

    return () => {
      events.forEach(event => window.removeEventListener(event, updateActivity));
      clearInterval(interval);
    };
  }, [activeAffiliate]);

  // Global Inactivity Timeout for Authenticated User
  useEffect(() => {
    if (!currentUser) return;

    const USER_INACTIVITY_LIMIT = 30 * 60 * 1000; // 30 minutos

    const checkUserInactivity = async () => {
      const last = localStorage.getItem('sb2b_session_last_activity');
      if (last) {
        const timeSinceLastActivity = Date.now() - parseInt(last);
        if (timeSinceLastActivity > USER_INACTIVITY_LIMIT) {
          console.log('[Inactivity] User session expired after 30 minutes.');

          await supabase.auth.signOut();
          setCurrentUser(null);
          setCart([]);
          localStorage.removeItem('sb2b_session_last_activity');
          localStorage.removeItem('sb2b_active_affiliate_id');
          localStorage.removeItem('sb2b_last_activity');

          alert('Sua sessão expirou por inatividade. Faça login novamente.');
          window.location.href = '/'; // Opcional: Redireciona para o login
        }
      } else {
        localStorage.setItem('sb2b_session_last_activity', Date.now().toString());
      }
    };

    const updateUserActivity = () => {
      localStorage.setItem('sb2b_session_last_activity', Date.now().toString());
    };

    // Checagem inicial
    checkUserInactivity();

    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach(event => window.addEventListener(event, updateUserActivity));

    // Checagem de tempo a cada 1 minuto
    const interval = setInterval(checkUserInactivity, 60000);

    return () => {
      events.forEach(event => window.removeEventListener(event, updateUserActivity));
      clearInterval(interval);
    };
  }, [currentUser]);

  const handleUpdateOrder = async (id: string, updates: Partial<Order>) => {
    try {
      const dbUpdates: any = {};
      if (updates.trackingCode !== undefined) dbUpdates.tracking_code = updates.trackingCode;
      if (updates.carrier !== undefined) dbUpdates.carrier = updates.carrier;
      if (updates.trackingHistory !== undefined) dbUpdates.tracking_history = updates.trackingHistory;
      if (updates.shippingLabelUrl !== undefined) dbUpdates.shipping_label_url = updates.shippingLabelUrl;
      if (updates.labelId !== undefined) dbUpdates.superfrete_label_id = updates.labelId;
      if (updates.shippingServiceId !== undefined) dbUpdates.shipping_service_id = updates.shippingServiceId;
      // Status já é tratado em handleUpdateOrderStatus, mas se vier aqui, atualiza tbm
      if (updates.status !== undefined) dbUpdates.status = updates.status === OrderStatus.IN_TRANSIT ? 'SHIPPED' : updates.status;
      if (updates.paymentMethod !== undefined) dbUpdates.payment_method = updates.paymentMethod;

      if (Object.keys(dbUpdates).length > 0) {
        // Calculate platform commission if status is changing to APPROVED and not already set
        if (dbUpdates.status === OrderStatus.APPROVED) {
          const currentOrder = orders.find(o => o.id === id);
          if (currentOrder && !currentOrder.platform_commission) {
            const platformPercentage = rules.PLATFORM_COMMISSION_PERCENTAGE || 0.03;
            const total = currentOrder.total || 0;
            const shipping = currentOrder.shippingCost || 0;
            dbUpdates.platform_commission = (total - shipping) * platformPercentage;
            updates.platform_commission = dbUpdates.platform_commission;
          }
        }

        
        const { data, error } = await supabase.from('orders').update(dbUpdates).eq('id', id).select();
        if (error) throw error;
        if (data && data.length > 0) {
          console.log('[handleUpdateOrder] Persistence successful:', data);
        } else {
          // Expected for payment updates due to RLS security - handled server-side
          console.log('[handleUpdateOrder] Update handled (server-side persistence expected)');
        }
      }

      setOrders(prev => prev.map(o => o.id === id ? { ...o, ...updates } : o));
    } catch (e) { console.error('Error updating order', e); }
  };

  // --- PERSISTENCE UTILS ---
  /**
   * Limpa um objeto para envio ao Supabase:
   * 1. Converte strings vazias ("") para null (evita erro em campos Date/UUID/JSONB)
   * 2. Remove campos undefined
   */
  const sanitizeForSupabase = (obj: any): any => {
    if (!obj || typeof obj !== 'object') return obj;
    const sanitized: any = {};
    Object.keys(obj).forEach(key => {
      const value = obj[key];
      if (value === undefined) return;
      if (typeof value === 'string' && value.trim() === '') {
        sanitized[key] = null;
      } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        sanitized[key] = sanitizeForSupabase(value);
      } else {
        sanitized[key] = value;
      }
    });
    return sanitized;
  };

  // OTIMIZAÇÃO: Carregar users sob demanda (quando admin acessar)
  const loadUsers = async () => {
    if (users.length > 1) {
      console.log('[LoadUsers] Users já carregados, pulando...');
      return;
    }

    console.log('[LoadUsers] Carregando usuários ativos sob demanda...');
    try {
      let data: any[] | null = null;
      try {
        const { data: rpcUsers, error: rpcErr } = await supabase.rpc('get_all_users_for_admin');
        if (!rpcErr && rpcUsers && rpcUsers.length > 0) {
          data = rpcUsers;
        }
      } catch { /* rpc fallback */ }

      if (!data) {
        let res = await supabase.from('users').select('id, name, email, role, cpf, gender, birth_date, phone, affiliate_code, manager_id, address, bank_account, password, must_reset_password, joined_at, auth_id, team_goal, marketing_opt_in, can_buy_marketing_kit, deleted_at');
        if (res.error && (res.error.message?.includes('can_buy_marketing_kit') || res.error.code === 'PGRST100')) {
          res = await supabase.from('users').select('id, name, email, role, cpf, gender, birth_date, phone, affiliate_code, manager_id, address, bank_account, password, must_reset_password, joined_at, auth_id, team_goal, marketing_opt_in, deleted_at');
        }
        if (res.error) throw res.error;
        data = res.data;
      }

      if (data) {
        setUsers(data.map((u: any) => formatUserData(u)));
        console.log('[LoadUsers] Usuários carregados:', data.length);
      }
    } catch (err) {
      console.error('[LoadUsers] Erro ao carregar usuários:', err);
    }
  };

  const handleAddUser = async (user: User) => {
    try {
      const cleanEmail = (user.email || '').trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        alert('Por favor, informe um e-mail válido!');
        return;
      }

      // Validação case-insensitive de e-mail na lista em memória
      const existingByEmail = users.find(u => (u.email || '').trim().toLowerCase() === cleanEmail);
      if (existingByEmail) {
        alert(`Este e-mail já está cadastrado para o usuário: ${existingByEmail.name} (${existingByEmail.email})`);
        return;
      }

      // Validação case-insensitive de e-mail direto no banco de dados
      const { data: dbUserCheck } = await supabase
        .from('users')
        .select('id, name, email')
        .ilike('email', cleanEmail)
        .maybeSingle();

      if (dbUserCheck) {
        alert(`Este e-mail já está cadastrado no sistema para o usuário: ${dbUserCheck.name} (${dbUserCheck.email})`);
        return;
      }

      const sanitize = (s: string) => s.replace(/\D/g, '');
      const sanitizedCpf = sanitize(user.cpf || '');
      if (sanitizedCpf && users.some(u => sanitize(u.cpf || '') === sanitizedCpf)) {
        alert('Este CPF já está cadastrado!');
        return;
      }

      // 1. Criar Usuário no Supabase Auth (usando cliente temporário)
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      const tempClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
          storage: {
            getItem: () => null,
            setItem: () => {},
            removeItem: () => {}
          }
        }
      });

      const { data: authData, error: authError } = await tempClient.auth.signUp({
        email: cleanEmail,
        password: 'Mudar@123',
        options: {
          data: {
            name: user.name, // Nome completo no metadata
            role: user.role  // Role no metadata (útil para triggers/RLS futuro)
          }
        }
      });

      let authId = authData.user?.id;

      if (authError) {
        console.error("Erro ao criar Auth User:", authError);
        // Se usuário já existe no Auth, NÃO podemos prosseguir cegamente criando na public.users
        // pois não teremos o ID correto (a menos que usássemos a Service Key, que não temos aqui).
        if (authError.message.includes('already registered')) {
          alert('ERRO: Este e-mail já possui uma conta de autenticação (Auth) no sistema.\n\n' +
            'Não foi possível vincular automaticamente. Verifique se o usuário já existe na lista ou contate o suporte.\n\n' +
            'Dica: Se o usuário existe no Auth mas não no banco, ele precisará ser importado manualmente.');
          return;
        }
        throw authError;
      }

      if (!authId) {
        throw new Error("Falha crítica: Usuário criado no Auth mas ID não retornado.");
      }

      // 2. AGUARDAR o trigger criar o registro básico (pequeno delay)
      await new Promise(resolve => setTimeout(resolve, 500));

      // 3. Buscar o registro criado pelo trigger
      const { data: existingUser } = await supabase
        .from('users')
        .select('id')
        .eq('auth_id', authId)
        .single();

      // 4. Preparar payload completo para ATUALIZAR o registro do trigger
      const hashedPassword = user.password ? hashPassword(user.password) : hashPassword('Mudar@123');

      // Geração automática de código se for parceiro e não tiver um
      let finalAffiliateCode = user.affiliateCode;
      const rolesWithCode = [UserRole.AFFILIATE, UserRole.MANAGER];
      if (rolesWithCode.includes(user.role as UserRole) && !finalAffiliateCode) {
        finalAffiliateCode = generateAffiliateCode();
      }

      const payload = sanitizeForSupabase({
        name: user.name,
        email: cleanEmail,
        role: user.role,
        cpf: user.cpf,
        gender: user.gender,
        birth_date: user.birthDate,
        phone: user.phone,
        affiliate_code: finalAffiliateCode,
        manager_id: user.managerId,
        address: user.address,
        bank_account: user.bankAccount,
        password: hashedPassword,
        must_reset_password: true,
        marketing_opt_in: user.marketing_opt_in,
        deleted_at: user.deletedAt,
        joined_at: user.joinedAt || new Date().toISOString()
      });

      if (existingUser) {
        // Trigger criou o usuário, vamos ATUALIZAR com dados completos
        const { error } = await supabase
          .from('users')
          .update(payload)
          .eq('id', existingUser.id);

        if (error) {
          console.error("Erro ao atualizar em public.users:", error);
          alert(`Erro ao salvar dados do usuário no banco: ${error.message}`);
          throw error;
        }

        // Update local state
        setUsers(prev => [...prev, { ...user, email: cleanEmail, id: existingUser.id, auth_id: authId, affiliateCode: finalAffiliateCode }]);
        
        // Enviar email de boas-vindas (assíncrono)
        import('./src/services/email').then(({ sendWelcomeEmail }) => {
          sendWelcomeEmail({ email: cleanEmail, name: user.name! } as any);
        }).catch(err => console.error('Erro ao enviar email de boas-vindas:', err));

        alert(`Usuário cadastrado com sucesso! \n\nLogin: ${cleanEmail}\nSenha: Mudar@123 \n(Será solicitado a troca no primeiro acesso)`);
      } else {
        // Fallback: Se o trigger não criou (improvável), criar manualmente
        console.warn("Trigger não criou o usuário, criando manualmente...");
        const manualPayload = sanitizeForSupabase({
          id: user.id || `u_${Date.now()}`,
          auth_id: authId,
          ...payload
        });

        const { error } = await supabase.from('users').insert(manualPayload);
        if (error) {
          console.error("Erro ao inserir em public.users:", error);
          alert(`Erro ao salvar dados do usuário no banco: ${error.message}`);
          throw error;
        }

        setUsers(prev => [...prev, { ...user, email: cleanEmail, id: manualPayload.id, auth_id: authId, affiliateCode: finalAffiliateCode }]);
        alert(`Usuário cadastrado com sucesso! \n\nLogin: ${cleanEmail}\nSenha: Mudar@123 \n(Será solicitado a troca no primeiro acesso)`);
      }
    } catch (e: any) {
      console.error('Error adding user', e);
      alert(`Erro ao cadastrar usuário: ${e.message || e.details || JSON.stringify(e)}`);
    }
  };

  const handleUpdateUser = async (rawId: string, updates: Partial<User>) => {
    const id = rawId.trim();
    try {
      console.log('[handleUpdateUser] Iniciando atualização:', { id, updates });

      const dbUpdates: any = {};
      if (updates.name !== undefined) {
        dbUpdates.name = updates.name.trim();
      }
      if (updates.email !== undefined) {
        const cleanEmail = updates.email.trim().toLowerCase();
        if (!cleanEmail || !cleanEmail.includes('@')) {
          alert('Por favor, informe um e-mail válido!');
          return;
        }
        const duplicate = users.find(u => u.id !== id && (u.email || '').trim().toLowerCase() === cleanEmail);
        if (duplicate) {
          alert(`Este e-mail já está cadastrado para o usuário: ${duplicate.name} (${duplicate.email})`);
          return;
        }
        const { data: dbDup } = await supabase
          .from('users')
          .select('id, name, email')
          .neq('id', id)
          .ilike('email', cleanEmail)
          .maybeSingle();
        if (dbDup) {
          alert(`Este e-mail já está cadastrado para outro usuário: ${dbDup.name} (${dbDup.email})`);
          return;
        }
        dbUpdates.email = cleanEmail;
      }

      // Geração de código se for parceiro e não tiver um (Self-healing)
      let autoAffiliateCode: string | undefined = undefined;
      const currentUserData = users.find(u => u.id === id) || (currentUser?.id === id ? currentUser : null);
      const targetRole = updates.role || currentUserData?.role;
      const rolesWithCode = [UserRole.AFFILIATE, UserRole.MANAGER];

      if (targetRole && rolesWithCode.includes(targetRole as UserRole) &&
        !currentUserData?.affiliateCode && !updates.affiliateCode) {
        autoAffiliateCode = generateAffiliateCode();
        dbUpdates.affiliate_code = autoAffiliateCode;
      }

      if (updates.role !== undefined) {
        dbUpdates.role = updates.role;
        if (updates.role === UserRole.DIRETORA_EXECUTIVA) {
          dbUpdates.manager_id = null;
        }
      }

      if (updates.cpf !== undefined) dbUpdates.cpf = updates.cpf;
      if (updates.gender !== undefined) dbUpdates.gender = updates.gender;
      if (updates.birthDate !== undefined) dbUpdates.birth_date = updates.birthDate;
      if (updates.phone !== undefined) dbUpdates.phone = updates.phone;
      if (updates.affiliateCode !== undefined && !currentUserData?.affiliateCode) {
        dbUpdates.affiliate_code = updates.affiliateCode;
      }
      if (updates.managerId !== undefined && updates.role !== UserRole.DIRETORA_EXECUTIVA) {
        dbUpdates.manager_id = updates.managerId || null;
      }

      if (updates.password !== undefined && updates.password !== null) {
        const isAlreadyHashed = typeof updates.password === 'string' && (updates.password.startsWith('$2a$') || updates.password.startsWith('$2b$'));
        if (!isAlreadyHashed) {
          if (typeof updates.password === 'string') {
            dbUpdates.password = hashPassword(updates.password);
          }
        }
      }
      if (updates.mustResetPassword !== undefined) dbUpdates.must_reset_password = updates.mustResetPassword;
      if (updates.marketing_opt_in !== undefined) dbUpdates.marketing_opt_in = updates.marketing_opt_in;
      if (updates.can_buy_marketing_kit !== undefined) dbUpdates.can_buy_marketing_kit = updates.can_buy_marketing_kit;
      if (updates.deletedAt !== undefined) dbUpdates.deleted_at = updates.deletedAt;

      if (updates.address !== undefined) {
        dbUpdates.address = {
          ...(currentUserData?.address || {}),
          ...updates.address
        };
      }

      if (updates.bankAccount !== undefined) {
        dbUpdates.bank_account = {
          ...(currentUserData?.bankAccount || {}),
          ...updates.bankAccount
        };
      }

      if (updates.joinedAt !== undefined) dbUpdates.joined_at = updates.joinedAt;
      if (updates.teamGoal !== undefined) dbUpdates.team_goal = updates.teamGoal;

      // Saneamento final antes de enviar
      const finalPayload = sanitizeForSupabase(dbUpdates);

      if (Object.keys(finalPayload).length === 0) {
        console.log('[handleUpdateUser] Nenhum dado para atualizar, pulando chamada de rede.');
        return;
      }

      console.log('[handleUpdateUser] Payload final sanitizado:', finalPayload);

      const { data, error } = await supabase.from('users').update(finalPayload).eq('id', id).select();

      if (error) {
        console.error('[handleUpdateUser] ERRO Supabase:', error);
        throw error;
      }

      if (!data || data.length === 0) {
        // Tenta buscar por auth_id como fallback se o ID falhar (raro, mas possível em transições)
        const { data: retryData, error: retryError } = await supabase.from('users').update(finalPayload).eq('auth_id', id).select();
        if (retryError || !retryData || retryData.length === 0) {
          console.error('[handleUpdateUser] Nenhuma linha atualizada (mesmo com fallback). Verifique ID e RLS.');
          throw new Error('Falha ao persistir alterações. O registro não foi encontrado ou você não tem permissão.');
        }
      }

      setUsers(prev => prev.map(u => u.id === id ? {
        ...u,
        ...updates,
        role: updates.role || u.role, // Garante que o role seja atualizado no estado local
        affiliateCode: autoAffiliateCode || updates.affiliateCode || u.affiliateCode
      } : u));
      if (currentUser && currentUser.id === id) {
        setCurrentUser(prev => prev ? {
          ...prev,
          ...updates,
          affiliateCode: autoAffiliateCode || updates.affiliateCode || prev.affiliateCode
        } : null);
      }

      console.log('[handleUpdateUser] Salvo com sucesso!');
    } catch (e: any) {
      console.error('[handleUpdateUser] Erro fatal:', e);
      alert('Erro ao salvar informações: ' + (e.message || e.details || JSON.stringify(e)));
      throw e;
    }
  };

  const handleRequestAffiliate = async (request: AffiliateRequest) => {
    try {
      const payload = sanitizeForSupabase({
        id: request.id,
        manager_id: request.managerId,
        data: request.data,
        status: 'PENDING',
        created_at: request.createdAt,
        updated_at: new Date().toISOString()
      });

      const { error } = await supabase.from('affiliate_requests').insert(payload);
      if (error) throw error;

      setAffiliateRequests(prev => {
        if (prev.some(r => r.id === request.id)) return prev;
        return [...prev, request];
      });
      alert('Solicitação de afiliação enviada com sucesso!');
    } catch (e) {
      console.error('Erro ao solicitar afiliação:', e);
      alert('Erro ao solicitar afiliação. Tente novamente.');
    }
  };

  const handleApproveAffiliate = async (requestId: string) => {
    const request = affiliateRequests.find(r => r.id === requestId);
    if (request) {
      const registrationNumber = generateAffiliateCode();
      const newUser: User = {
        ...request.data as User,
        id: `u_aff_${registrationNumber}`,
        role: UserRole.AFFILIATE,
        password: 'Mudar@123', // Senha inicial padrão
        mustResetPassword: true,
        managerId: request.managerId,
        affiliateCode: registrationNumber,
        joinedAt: new Date().toISOString()
      };

      try {
        const emailLower = newUser.email?.trim().toLowerCase();

        // 1. Verificar se o usuário já existe na tabela de users (pelo email)
        let dbUser = users.find(u => u.email?.trim().toLowerCase() === emailLower);
        if (!dbUser) {
          const { data: foundUser } = await supabase
            .from('users')
            .select('*')
            .ilike('email', emailLower)
            .maybeSingle();
          if (foundUser) {
            dbUser = formatUserData(foundUser);
          }
        }

        if (dbUser) {
          console.log('[ApproveAffiliate] Usuário existente encontrado, convertendo para afiliado:', dbUser.email);
          const finalAffiliateCode = dbUser.affiliateCode || registrationNumber;

          const payload = sanitizeForSupabase({
            role: UserRole.AFFILIATE,
            affiliate_code: finalAffiliateCode,
            manager_id: request.managerId,
            updated_at: new Date().toISOString()
          });

          const { error: updateError } = await supabase
            .from('users')
            .update(payload)
            .eq('id', dbUser.id);

          if (updateError) {
            console.error("Erro ao atualizar usuário existente para afiliado:", updateError);
            alert(`Erro ao atualizar perfil do usuário: ${updateError.message}`);
            throw updateError;
          }

          // Vincular pedidos anteriores (como o kit de adesão) a este ID de usuário
          if (dbUser.email) {
            const { error: linkError } = await supabase
              .from('orders')
              .update({ customer_id: dbUser.id })
              .ilike('customer_email', emailLower);
            if (linkError) {
              console.warn('[ApproveAffiliate] Erro ao vincular pedidos antigos:', linkError);
            }
          }

          // Remover Request
          await supabase.from('affiliate_requests').delete().eq('id', requestId);

          // Atualizar estado local
          setUsers(prev => {
            const exists = prev.some(u => u.id === dbUser.id);
            if (exists) {
              return prev.map(u => u.id === dbUser.id ? {
                ...u,
                role: UserRole.AFFILIATE,
                affiliateCode: finalAffiliateCode,
                managerId: request.managerId
              } : u);
            } else {
              return [...prev, {
                ...dbUser,
                role: UserRole.AFFILIATE,
                affiliateCode: finalAffiliateCode,
                managerId: request.managerId
              }];
            }
          });
          setAffiliateRequests(prev => prev.filter(r => r.id !== requestId));

          // Enviar email de boas-vindas (assíncrono)
          import('./src/services/email').then(({ sendWelcomeEmail }) => {
            sendWelcomeEmail({ email: dbUser.email!, name: dbUser.name! } as any);
          }).catch(err => console.error('Erro ao enviar email de boas-vindas:', err));

          alert(`Usuário existente convertido para Afiliado com sucesso!\n\nLogin: ${dbUser.email}`);
          return;
        }

        // 2. Criar Usuário no Supabase Auth (usando cliente temporário para não deslogar o admin)
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
        const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

        // CRITICAL FIX: Disable session persistence to keep Admin logged in
        const tempClient = createClient(supabaseUrl, supabaseAnonKey, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false
          }
        });

        console.log('[ApproveAffiliate] Criando usuário Auth (sessão isolada):', newUser.email);

        const { data: authData, error: authError } = await tempClient.auth.signUp({
          email: newUser.email,
          password: 'Mudar@123',
          options: {
            data: {
              name: newUser.name,
              role: newUser.role
            }
          }
        });

        if (authError) {
          console.error("Erro ao criar Auth User:", authError);
          if (authError.message.includes('already registered')) {
            alert('ERRO CRÍTICO: Este e-mail já possui conta no Supabase Auth.\n\n' +
              'A aprovação foi cancelada para evitar inconsistências.\n' +
              'Verifique se o usuário já existe ou remova a conta antiga no painel do Supabase.');
            return;
          }
          throw authError;
        }

        const authId = authData.user?.id;
        if (!authId) throw new Error("Auth ID não retornado após criação.");

        // 3. AGUARDAR o trigger criar o registro básico (pequeno delay)
        await new Promise(resolve => setTimeout(resolve, 1000));

        // 4. Buscar o registro criado pelo trigger
        const { data: existingUser } = await supabase
          .from('users')
          .select('id')
          .eq('auth_id', authId)
          .single();

        // 5. Preparar payload completo para ATUALIZAR o registro do trigger
        const payload = sanitizeForSupabase({
          name: newUser.name,
          email: newUser.email,
          role: newUser.role,
          cpf: newUser.cpf,
          gender: newUser.gender,
          birth_date: newUser.birthDate,
          phone: newUser.phone,
          affiliate_code: newUser.affiliateCode,
          manager_id: newUser.managerId,
          address: newUser.address,
          bank_account: newUser.bankAccount,
          password: hashPassword('Mudar@123'), // Hash para registro visual no banco
          must_reset_password: true,
          joined_at: newUser.joinedAt
        });

        if (existingUser) {
          // Trigger criou o usuário, vamos ATUALIZAR com dados completos
          const { error: userError } = await supabase
            .from('users')
            .update(payload)
            .eq('id', existingUser.id);

          if (userError) {
            console.error("Erro ao atualizar na tabela users:", userError);
            alert(`Erro ao criar registro base no banco: ${userError.message}`);
            throw userError;
          }

          // Vincular pedidos anteriores (como o kit de adesão) a este novo ID de usuário
          if (newUser.email) {
            const { error: linkError } = await supabase
              .from('orders')
              .update({ customer_id: existingUser.id })
              .eq('customer_email', newUser.email.trim().toLowerCase());
            if (linkError) {
              console.warn('[ApproveAffiliate] Erro ao vincular pedidos antigos:', linkError);
            }
          }

          // Remover Request SOMENTE se tudo deu certo
          await supabase.from('affiliate_requests').delete().eq('id', requestId);

          setUsers(prev => [...prev, { ...newUser, id: existingUser.id, auth_id: authId }]);
          setAffiliateRequests(prev => prev.filter(r => r.id !== requestId));

          // Enviar email de boas-vindas (assíncrono)
          import('./src/services/email').then(({ sendWelcomeEmail }) => {
            sendWelcomeEmail({ email: newUser.email!, name: newUser.name! } as any);
          }).catch(err => console.error('Erro ao enviar email de boas-vindas:', err));

          alert(`Afiliação aprovada e conta criada com sucesso!\n\nLogin: ${newUser.email}\nSenha: Mudar@123`);
        } else {
          // Fallback: Se o trigger não criou (improvável), criar manualmente
          console.warn("Trigger não criou o usuário, criando manualmente...");
          const manualPayload = sanitizeForSupabase({
            id: newUser.id,
            auth_id: authId,
            ...payload
          });

          const { error: userError } = await supabase.from('users').insert(manualPayload);
          if (userError) {
            console.error("Erro ao inserir na tabela users:", userError);
            alert(`Erro ao criar registro base no banco: ${userError.message}`);
            throw userError;
          }

          // Vincular pedidos anteriores (como o kit de adesão) a este novo ID de usuário
          if (newUser.email) {
            const { error: linkError } = await supabase
              .from('orders')
              .update({ customer_id: newUser.id })
              .eq('customer_email', newUser.email.trim().toLowerCase());
            if (linkError) {
              console.warn('[ApproveAffiliate] Erro ao vincular pedidos antigos (manual):', linkError);
            }
          }

          await supabase.from('affiliate_requests').delete().eq('id', requestId);
          setUsers(prev => [...prev, { ...newUser, auth_id: authId }]);
          setAffiliateRequests(prev => prev.filter(r => r.id !== requestId));
          alert(`Afiliação aprovada e conta criada com sucesso!\n\nLogin: ${newUser.email}\nSenha: Mudar@123`);
        }
      } catch (e: any) {
        console.error('Erro ao aprovar afiliação:', e);
        alert(`Erro ao aprovar afiliação: ${e.message || 'Erro desconhecido'}`);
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
      localStorage.setItem('sb2b_affiliate_session', JSON.stringify({
        id: affiliate.id,
        name: affiliate.name,
        managerId: affiliate.managerId || null,
      }));
      alert(`Referência Ativa: Você está comprando com indicação de ${affiliate.name}`);
    } else {
      alert('Código de afiliado não encontrado. Verifique se o código está correto.');
    }
  };

  const getManagerActiveTier = (managerId: string, currentOrders: Order[]) => {
    const today = new Date();
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();

    const teamMembers = users.filter(u => u.managerId === managerId);
    const teamMemberIds = new Set(teamMembers.map(m => m.id));

    // Filtrar apenas pedidos APROVADOS do MÊS ATUAL para cálculo de nível de carreira
    const teamOrders = currentOrders.filter(o => {
      const orderDate = new Date(o.createdAt);
      return o.status === OrderStatus.APPROVED &&
        o.affiliateId &&
        teamMemberIds.has(o.affiliateId) &&
        orderDate.getMonth() === currentMonth &&
        orderDate.getFullYear() === currentYear;
    });

    const teamTotalSales = teamOrders.reduce((acc, o) => acc + (o.total - (o.shippingCost || 0)), 0);
    const sortedTiers = [...tiers].sort((a, b) => b.minSales - a.minSales);
    return sortedTiers.find(t => teamTotalSales >= t.minSales) || tiers[0];
  };

  const mapDatabasePaymentMethod = (method: string): string => {
    switch (method) {
      case 'Pix': return 'PIX';
      case 'Boleto': return 'BOLETO';
      case 'Cartão de Crédito': return 'CARD';
      case 'Mercado Pago': return 'MERCADO_PAGO';
      case 'COMMISSION_BALANCE':
      case 'Saldo':
      case 'SALDO':
      case 'Saldo de Comissões':
      case 'Saldo Comissões':
        return 'COMMISSION_BALANCE';
      default: 
        if (['PIX', 'CARD', 'BOLETO', 'MERCADO_PAGO', 'COMMISSION_BALANCE'].includes(method)) return method;
        return 'MERCADO_PAGO';
    }
  };

  const handlePlaceOrder = async (order: Order, options?: { silent?: boolean }) => {
    // Lê sessão do afiliado de forma atômica — garante que affiliate e manager sempre ficam juntos
    const sessionStr = localStorage.getItem('sb2b_affiliate_session');
    const storedSession = sessionStr ? JSON.parse(sessionStr) : null;

    // Fallback para chaves legadas (compatibilidade com browsers sem a sessão nova)
    const legacyAffiliateId = localStorage.getItem('sb2b_active_affiliate_id');
    const legacyManagerId = localStorage.getItem('sb2b_active_affiliate_manager_id');

    let finalAffiliateId = activeAffiliate?.id || storedSession?.id || legacyAffiliateId || undefined;
    
    // Auto-atribuição para todos os não-clientes comprando em sua própria conta
    // NÃO auto-atribuir se o usuário estiver desativado
    const NON_CUSTOMER_ROLES = ['AFFILIATE', 'MANAGER', 'ADMIN'];
    if (!finalAffiliateId && currentUser?.role && NON_CUSTOMER_ROLES.includes(currentUser.role) && !currentUser.deletedAt) {
      console.log('[Order] Auto-atribuição detectada para usuário logado:', currentUser.name, 'Role:', currentUser.role);
      finalAffiliateId = currentUser.id;
    }
    
    // managerId: estado React > sessão atômica > chave legada > lista de usuários em memória
    let finalManagerId = activeAffiliate?.managerId || storedSession?.managerId || legacyManagerId || undefined;
    
    // Se o afiliado foi auto-atribuído, pegamos o manager dele
    if (finalAffiliateId === currentUser?.id && !finalManagerId) {
      finalManagerId = currentUser?.managerId;
    }

    if (!finalManagerId && finalAffiliateId) {
      const affiliateUser = users.find(u => u.id === finalAffiliateId);
      finalManagerId = affiliateUser?.managerId;
      // Bloquear comissão se o afiliado estiver desativado
      if (affiliateUser?.deletedAt) {
        console.warn('[Order] Afiliado desativado detectado. Bloqueando atribuição de afiliado e gestor.');
        finalAffiliateId = undefined;
        finalManagerId = undefined;
      }
    }

    // Guarda de consistência: manager sem afiliado indica problema de sessão
    if (finalManagerId && !finalAffiliateId) {
      console.warn('[Order] WARN: manager_id definido mas affiliate_id ausente. Sessão inconsistente detectada.');
    }
    
    const orderWithAffiliate = {
      ...order,
      affiliateId: finalAffiliateId,
      managerId: finalManagerId,
      customerId: currentUser?.id || null,
      status: order.status || OrderStatus.PENDING,
      commissionCalculated: false
    };

    const isDirectlyApproved = (order.status || orderWithAffiliate.status) === OrderStatus.APPROVED;
    const initialDbStatus = isDirectlyApproved ? OrderStatus.PENDING : (order.status || OrderStatus.PENDING);

    try {
      // Save order to Supabase
      // Note: If the order enters as APPROVED (e.g. paid via commission balance or instant card),
      // we save initial status as PENDING first. After the order and items are committed,
      // we update status to APPROVED. This ensures PostgreSQL triggers on APPROVED find the
      // order already committed in the DB, preventing commissions_order_id_fkey violations.
      const { data: orderData, error: orderError } = await supabase
        .from('orders')
        .upsert({
          id: orderWithAffiliate.id,
          customer_id: orderWithAffiliate.customerId,
          total: orderWithAffiliate.total,
          shipping_cost: orderWithAffiliate.shippingCost,
          discount_applied: orderWithAffiliate.discountApplied,
          coupon_code: orderWithAffiliate.couponCode,
          earned_gift: orderWithAffiliate.earnedGift,
          campaign_id: orderWithAffiliate.campaignId,
          status: initialDbStatus,
          payment_method: mapDatabasePaymentMethod(orderWithAffiliate.paymentMethod),
          affiliate_id: orderWithAffiliate.affiliateId,
          manager_id: orderWithAffiliate.managerId,
          commission_calculated: false,
          carrier: orderWithAffiliate.carrier,
          estimated_delivery: orderWithAffiliate.estimatedDelivery,
          shipping_address: orderWithAffiliate.shippingAddress,
          shipping_service_id: orderWithAffiliate.shippingServiceId,
          customer_email: orderWithAffiliate.customerEmail,
          customer_name: orderWithAffiliate.customerName,
          payment_id: orderWithAffiliate.paymentId,
          payment_status: orderWithAffiliate.paymentStatus,
          payment_status_detail: orderWithAffiliate.paymentStatusDetail,
          payment_data: orderWithAffiliate.payment_data
        })
        .select()
        .single();

      if (orderError) {
        console.error('[Order] Error upserting order table:', orderError);
        throw orderError;
      }

      // Group items by unique key (product + variation + size) to prevent overwriting
      // when the same combination appears multiple times in the cart.
      if (orderWithAffiliate.items && orderWithAffiliate.items.length > 0) {
        const groupedItems = orderWithAffiliate.items.reduce((acc: any[], item) => {
          const key = `${item.productId}-${item.selectedVariation || ''}-${item.selectedSize || ''}`;
          const existingIndex = acc.findIndex(i => 
            `${i.productId}-${i.selectedVariation || ''}-${i.selectedSize || ''}` === key
          );
          
          if (existingIndex !== -1) {
            acc[existingIndex].quantity += item.quantity;
          } else {
            acc.push({ ...item });
          }
          return acc;
        }, []);

        // Use upsert with explicit conflict resolution to prevent 409 errors
        if (groupedItems.length > 0) {
          const { error: itemsError } = await supabase
            .from('order_items')
            .upsert(
              groupedItems.map(item => ({
                order_id: orderWithAffiliate.id,
                product_id: item.productId,
                quantity: item.quantity,
                price: item.price,
                selected_variation: item.selectedVariation || '',
                selected_size: item.selectedSize || ''
              })),
              { onConflict: 'order_id,product_id,selected_variation,selected_size' }
            );

          if (itemsError) {
            console.error('[Order] Error upserting order items:', itemsError);
            throw itemsError;
          }
        }
      }

      // Now that the order and its items are safely committed in the DB,
      // update status to APPROVED if it was originally approved.
      // The DB trigger trg_orders_calculate_commissions will execute cleanly with a valid order_id reference!
      if (isDirectlyApproved) {
        const { error: approveError } = await supabase
          .from('orders')
          .update({ status: OrderStatus.APPROVED })
          .eq('id', orderWithAffiliate.id);

        if (approveError) {
          console.error('[Order] Error approving order:', approveError);
          throw approveError;
        }
      }

      setOrders(prev => {
        const orderExists = prev.some(o => o.id === orderWithAffiliate.id);
        if (orderExists) {
          return prev.map(o => o.id === orderWithAffiliate.id ? orderWithAffiliate : o);
        }
        return [...prev, orderWithAffiliate];
      });

      // Débito automático do saldo de comissões (Carteira Digital)
      const commissionBalanceUsed = orderWithAffiliate.payment_data?.commissionBalanceUsed;
      if (commissionBalanceUsed && commissionBalanceUsed > 0 && orderWithAffiliate.customerId) {
        try {
          // Idempotency guard: check if a debit already exists for this order
          const debitPixKey = `PAGAMENTO_PEDIDO_${orderWithAffiliate.id}`;
          const { data: existingDebit } = await supabase
            .from('withdrawal_requests')
            .select('id')
            .eq('pix_key', debitPixKey)
            .maybeSingle();

          if (existingDebit) {
            console.log('[Order] Commission debit already exists for order', orderWithAffiliate.id, '— skipping duplicate.');
          } else {
            // Deterministic ID based on orderId to prevent duplicate inserts on retry
            const debitId = `wth_auto_${orderWithAffiliate.id}`;
            const debitPayload = {
              id: debitId,
              user_id: orderWithAffiliate.customerId,
              amount: commissionBalanceUsed,
              status: 'APPROVED',
              pix_key: debitPixKey,
              bank_name: 'Débito Interno - Saldo Aplicado ao Pedido',
              declaration_commissions: true,
              declaration_taxes: true,
              declaration_no_employment: true,
              created_at: new Date().toISOString(),
              processed_at: new Date().toISOString(),
            };
            const { data: debitData, error: debitError } = await supabase
              .from('withdrawal_requests')
              .insert(debitPayload)
              .select()
              .single();
            if (debitError) {
              console.error('[Order] Error creating commission debit:', debitError);
            } else if (debitData) {
              const newDebit: WithdrawalRequest = {
                id: debitData.id,
                userId: debitData.user_id,
                amount: debitData.amount,
                status: 'APPROVED',
                pixKey: debitData.pix_key,
                bankName: debitData.bank_name,
                createdAt: debitData.created_at,
                processedAt: debitData.processed_at,
                declarationCommissions: true,
                declarationTaxes: true,
                declarationNoEmployment: true,
              };
              setWithdrawalRequests(prev => {
                if (prev.some(w => w.id === newDebit.id || (w.pixKey && w.pixKey === newDebit.pixKey))) {
                  return prev;
                }
                return [...prev, newDebit];
              });
              console.log('[Order] Commission balance debited successfully:', commissionBalanceUsed);
            }
          }
        } catch (debitErr) {
          console.error('[Order] Commission debit failed:', debitErr);
        }
      }

      // Update coupon usage if applicable
      if (order.couponCode) {
        const coupon = coupons.find(c => c.code === order.couponCode);
        if (coupon) {
          const newUsageCount = coupon.usageCount + 1;
          const hitMaxLimit = coupon.maxUses != null && newUsageCount >= coupon.maxUses;
          const shouldDeactivate = coupon.isSingleUse || hitMaxLimit;
          
          await supabase
            .from('coupons')
            .update({ 
              usage_count: newUsageCount,
              ...(shouldDeactivate ? { is_active: false } : {})
            })
            .eq('code', order.couponCode);

          setCoupons(prev => prev.map(c => c.code === order.couponCode ? { 
            ...c, 
            usageCount: newUsageCount,
            ...(shouldDeactivate ? { isActive: false } : {})
          } : c));
        }
      }

      if (!options?.silent) {
        lastClearedRef.current = Date.now(); // Marca o momento da limpeza
        setCart([]);
        setView(currentUser ? 'customer-dashboard' : 'store');
        alert(`Pedido registrado com sucesso via ${order.paymentMethod}!`);
      }

      // Atualiza o estoque de produtos na memória e no cache local
      handleReloadProducts();

      // Comissões para pedidos que já entram APROVADOS (Saldo, PIX confirmado, etc.)
      // IMPORTANT: The DB trigger `trg_orders_calculate_commissions` fires automatically
      // when an order is saved with status=APPROVED. For COMMISSION_BALANCE orders the
      // trigger already inserts commissions — calling saveCommissionsAndMarkOrder here
      // too causes a race condition (FK violation if trigger tx not yet committed).
      const isAutoApprovedByBalance = orderWithAffiliate.paymentMethod === PaymentMethod.COMMISSION_BALANCE || String(orderWithAffiliate.paymentMethod) === 'COMMISSION_BALANCE';
      if (orderWithAffiliate.status === OrderStatus.APPROVED && orderWithAffiliate.affiliateId && !orderWithAffiliate.commissionCalculated && !isAutoApprovedByBalance) {
        try {
          const orderDate = new Date(orderWithAffiliate.createdAt);
          const orderDay = orderDate.getDate();
          let paymentDate = new Date(orderDate);
          const s1 = rules.CYCLE_1_START || 29;
          const e1 = rules.CYCLE_1_END || 13;
          const p1 = rules.PAYMENT_DAY_1 || 15;
          const isInCycle1 = s1 > e1 ? (orderDay >= s1 || orderDay <= e1) : (orderDay >= s1 && orderDay <= e1);
          if (isInCycle1) {
            if (orderDay >= s1) paymentDate.setMonth(paymentDate.getMonth() + 1);
            paymentDate.setDate(p1);
          } else {
            const p2 = rules.PAYMENT_DAY_2 || 0;
            paymentDate.setMonth(paymentDate.getMonth() + 1);
            if (p2 === 0) paymentDate.setDate(0);
            else paymentDate.setDate(p2);
          }
          const formattedPaymentDate = paymentDate.toISOString().split('T')[0];
          const releaseDate = new Date(orderWithAffiliate.createdAt);
          releaseDate.setDate(releaseDate.getDate() + (rules.RELEASE_DAYS || 7));

          // Filtrar produtos comissionáveis: Kits de Adesão e Lançamento / Kit NÃO geram comissão (100% plataforma)
          const commissionableItems = (orderWithAffiliate.items || []).filter(item => {
            const prod = products.find(p => p.id === item.productId);
            const name = (prod?.name || item.name || '').toLowerCase();
            const variation = (item.selectedVariation || '').toLowerCase();
            const isAdhesion = prod?.isAdhesionKit || item.productId === 'p_kit_adesao' || name.includes('adesão') || name.includes('adesao') || variation.includes('adesão') || variation.includes('adesao');
            const isLaunch = prod?.isMarketingKit || name.includes('lançamento') || name.includes('lancamento');
            return !isAdhesion && !isLaunch;
          });

          if (commissionableItems.length === 0 && (orderWithAffiliate.items || []).length > 0) {
            console.log('[Order] Pedido composto exclusivamente por kits não-comissionáveis (100% plataforma). Nenhuma comissão gerada.');
            await supabase.from('orders').update({ commission_calculated: true }).eq('id', orderWithAffiliate.id);
            return;
          }

          const totalItemsAmount = (orderWithAffiliate.items || []).reduce((acc, it) => acc + (it.price * it.quantity), 0);
          const commissionableAmount = commissionableItems.reduce((acc, it) => acc + (it.price * it.quantity), 0);
          const discountRatio = totalItemsAmount > 0 
            ? Math.min(1.0, Math.max(0, (orderWithAffiliate.total - (orderWithAffiliate.shippingCost || 0)) / totalItemsAmount))
            : 1.0;
          const baseAmount = commissionableItems.length > 0 
            ? (commissionableAmount * discountRatio) 
            : (orderWithAffiliate.total - (orderWithAffiliate.shippingCost || 0));

          if (baseAmount <= 0) {
            await supabase.from('orders').update({ commission_calculated: true }).eq('id', orderWithAffiliate.id);
            return;
          }

          const isSelfPurchase = orderWithAffiliate.affiliateId === orderWithAffiliate.customerId;
          const sellerUser = users.find(u => u.id === orderWithAffiliate.affiliateId);
          const sellerRole = sellerUser?.role;

          let directRate = rules.AFFILIATE_FIXED_PERCENTAGE ?? 0.15;
          let managerPaid = false;
          let supervisorPaid = false;
          let ambassadorPaid = false;
          let executivePaid = false;

          if (isSelfPurchase) {
            directRate = rules.SELF_PURCHASE_PERCENTAGE ?? 0.15;
          }

          const autoCommissions: Commission[] = [{
            id: `com_auto_${Math.random().toString(36).substr(2, 9)}`,
            orderId: orderWithAffiliate.id,
            userId: orderWithAffiliate.affiliateId,
            amount: baseAmount * directRate,
            type: 'DIRECT',
            status: 'PENDING',
            releaseDate: releaseDate.toISOString(),
            paymentDate: formattedPaymentDate
          }];

          // Upline indirect commissions
          const initialChainManagerId = sellerUser?.managerId || orderWithAffiliate.managerId;
          let chainUser = initialChainManagerId ? users.find(u => u.id === initialChainManagerId) : null;
          let safety = 0;

          while (chainUser && safety < 10) {
            safety++;
            let teamRate = 0;
            const currentRole = chainUser.role;

            // Clientes (CUSTOMER) não recebem comissão de equipe. Pula para o gestor acima.
            if (currentRole === UserRole.CUSTOMER) {
              chainUser = users.find(u => u.id === chainUser!.managerId);
              continue;
            }
            // Os percentuais não são acumulativos. Cada líder recebe estritamente a taxa correspondente.
            // 1. O primeiro líder na linha ascendente recebe a comissão base de Gestor/Equipe (5,0%) e nada mais.
            // 2. Os líderes superiores recebem exclusivamente a taxa do seu respectivo cargo (Supervisor 2,5%, Embaixador 2,0%, Diretor 1,0%), sem acumular faixas inferiores.
            if (!managerPaid) {
              teamRate += (rules.MANAGER_BASE_PERCENTAGE ?? 0.05);
              managerPaid = true;
            } else if (!supervisorPaid && currentRole === UserRole.MANAGER) {
              teamRate += (rules.SUPERVISOR_PERCENTAGE ?? 0.025);
              supervisorPaid = true;
            } else if (!ambassadorPaid && currentRole === UserRole.MANAGER) {
              teamRate += (rules.AMBASSADOR_PERCENTAGE ?? 0.02);
              ambassadorPaid = true;
            } else if (!executivePaid && currentRole === UserRole.MANAGER) {
              teamRate += (rules.EXECUTIVE_DIRECTOR_PERCENTAGE ?? 0.01);
              executivePaid = true;
            }

            if (teamRate > 0) {
              autoCommissions.push({
                id: `com_ai_${Math.random().toString(36).substr(2, 9)}`,
                orderId: orderWithAffiliate.id,
                userId: chainUser.id,
                amount: baseAmount * teamRate,
                type: 'INDIRECT',
                status: 'PENDING',
                releaseDate: releaseDate.toISOString(),
                paymentDate: formattedPaymentDate
              });
            }
            chainUser = users.find(u => u.id === chainUser!.managerId);
          }

          const savedComms = await saveCommissionsAndMarkOrder(orderWithAffiliate.id, autoCommissions);
          if (savedComms.length > 0) {
            setCommissions(prev => {
              const existingIds = new Set(prev.map(c => c.id));
              return [...prev, ...savedComms.filter(c => !existingIds.has(c.id))];
            });
          }
          console.log('[Order] Auto-comissões sincronizadas para pedido APROVADO:', savedComms.length);
        } catch (commErr) {
          console.error('[Order] Erro ao gerar comissões automáticas:', commErr);
        }
      } else if (isAutoApprovedByBalance) {
        // DB trigger handles commission generation. Sync local state after a short delay
        // to allow the trigger transaction to complete before we reload.
        console.log('[Balance] Comissões gerenciadas pelo trigger do banco. Sincronizando estado local...');
        setTimeout(async () => {
          try {
            const { data: freshCommissions } = await supabase
              .from('commissions')
              .select('id, order_id, user_id, amount, gross_amount, platform_fee_retained, type, status, release_date, payment_date')
              .eq('order_id', orderWithAffiliate.id);
            if (freshCommissions && freshCommissions.length > 0) {
              const mapped: Commission[] = freshCommissions.map((c: any) => ({
                id: c.id,
                orderId: c.order_id,
                userId: c.user_id,
                amount: parseFloat(c.amount),
                grossAmount: c.gross_amount != null ? parseFloat(c.gross_amount) : undefined,
                platformFeeRetained: c.platform_fee_retained != null ? parseFloat(c.platform_fee_retained) : 0,
                type: c.type,
                status: c.status,
                releaseDate: c.release_date,
                paymentDate: c.payment_date,
              }));
              setCommissions(prev => {
                const existing = new Set(prev.map(c => c.id));
                return [...prev, ...mapped.filter(c => !existing.has(c.id))];
              });
              console.log('[Balance] Comissões sincronizadas do banco:', mapped.length);
            }
          } catch (syncErr) {
            console.warn('[Balance] Falha ao sincronizar comissões (não crítico):', syncErr);
          }
        }, 1500);
      }

      // Notificações de Pedido (Apenas se já estiver APROVADO - ex: Cartão ou Pix com confirmação anterior)
      if (orderWithAffiliate.status === OrderStatus.APPROVED) {
        // Envia notificação tanto para usuários logados quanto para visitantes (guests)
        const notificationUser = currentUser || ({
          name: orderWithAffiliate.customerName || 'Cliente',
          email: orderWithAffiliate.customerEmail || 'visitante@sistema.local',
          id: orderWithAffiliate.customerId
        } as any);

        // 1. Confirmação para o Cliente (Apenas se tivermos um e-mail válido)
        if (notificationUser.email && !notificationUser.email.includes('visitante@sistema.local')) {
          sendOrderConfirmationEmail(orderWithAffiliate, notificationUser, products);
        }

        // 2. Notificação para Admin e Parceiros (Afiliado/Gestor)
        const recipients: string[] = users.filter(u => isAdminRole(u.role) && u.email).map(u => u.email);
        if (orderWithAffiliate.affiliateId) {
          const aff = users.find(u => u.id === orderWithAffiliate.affiliateId);
          if (aff?.email) recipients.push(aff.email);
        }
        if (orderWithAffiliate.managerId) {
          const mgr = users.find(u => u.id === orderWithAffiliate.managerId);
          if (mgr?.email) recipients.push(mgr.email);
        }

        sendOrderNotification(orderWithAffiliate, notificationUser, products, recipients);
      } else {
        console.log(`[Order] Notificações silenciadas para pedido ${orderWithAffiliate.status}. Aguardando aprovação.`);
      }
    } catch (error: any) {
      console.error('Erro crítico ao salvar pedido:', error.message || error);
      if (error.code === '42P10') {
        console.error('[Postgres Hint] O erro 42P10 indica que a especificação de conflito no upsert não bate com as restrições da tabela. Verifique se o ID é PK.');
      }
      if (!options?.silent) {
        alert(`Erro ao processar pedido: ${error.message || 'Verifique o console'}`);
      }
      throw error;
    }
  };

  const saveCommissionsAndMarkOrder = async (orderId: string, newCommissions: Commission[]): Promise<Commission[]> => {
    try {
      // GUARD: Verify the order actually exists in the DB before calculating/inserting commissions.
      const { data: existingOrder, error: checkError } = await supabase
        .from('orders')
        .select('id, commission_calculated')
        .eq('id', orderId)
        .maybeSingle();

      if (checkError) {
        console.error('[Commission] Erro ao verificar existência do pedido:', checkError);
        return [];
      }

      if (!existingOrder) {
        console.warn(`[Commission] Pedido ${orderId} não encontrado no banco. Comissões NÃO inseridas para evitar FK violation.`);
        return [];
      }

      // Always prefer the authoritative DB RPC (handles multi-tenant rules + monthly platform fee retention atomically)
      if (!existingOrder.commission_calculated) {
        const { error: rpcError } = await supabase.rpc('calculate_order_commissions_for_order', {
          p_order_id: orderId,
        });

        if (rpcError) {
          console.warn('[Commission] Fallback para inserção direta pois RPC falhou:', rpcError.message);
          if (newCommissions && newCommissions.length > 0) {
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
            return newCommissions;
          }
          return [];
        }
      }

      const { data: dbComms } = await supabase
        .from('commissions')
        .select('id, order_id, user_id, amount, gross_amount, platform_fee_retained, type, status, release_date, payment_date')
        .eq('order_id', orderId);

      return (dbComms || []).map((c: any) => ({
        id: c.id,
        orderId: c.order_id,
        userId: c.user_id,
        amount: parseFloat(c.amount),
        grossAmount: c.gross_amount != null ? parseFloat(c.gross_amount) : undefined,
        platformFeeRetained: c.platform_fee_retained != null ? parseFloat(c.platform_fee_retained) : 0,
        type: c.type,
        status: c.status,
        releaseDate: c.release_date,
        paymentDate: c.payment_date,
      }));
    } catch (err) {
      console.error('Erro ao salvar comissões:', err);
      return [];
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    try {
      // 1. Encontrar o pedido atual
      const order = orders.find(o => o.id === orderId);
      if (!order) return;

      // 2. Atualizar no banco de dados
      const platformPercentage = rules.PLATFORM_COMMISSION_PERCENTAGE || 0.03;
      const dbUpdates: any = { status: status === OrderStatus.IN_TRANSIT ? 'SHIPPED' : status };
      
      if (status === OrderStatus.APPROVED && !order.platform_commission) {
        const total = order.total || 0;
        const shipping = order.shippingCost || 0;
        dbUpdates.platform_commission = (total - shipping) * platformPercentage;
      }

      const { error } = await supabase.from('orders').update(dbUpdates).eq('id', orderId);
      if (error) throw error;
      
      if (dbUpdates.platform_commission) {
        order.platform_commission = dbUpdates.platform_commission;
      }

      // 2.1. Notificar Admin, Parceiros e Cliente sobre pedido APROVADO (Apenas se estiver mudando para APPROVED agora)
      if (status === OrderStatus.APPROVED && order.status !== OrderStatus.APPROVED) {
        const customer = users.find(u => u.id === order.customerId) || { name: 'Cliente', email: order.customerEmail || '' } as any;

        // 2.1.1. Lista de Destinatários (Admin + Parceiros)
        const recipients: string[] = users.filter(u => isAdminRole(u.role) && u.email).map(u => u.email);
        if (order.affiliateId) {
          const aff = users.find(u => u.id === order.affiliateId);
          if (aff?.email) recipients.push(aff.email);
        }
        if (order.managerId) {
          const mgr = users.find(u => u.id === order.managerId);
          if (mgr?.email) recipients.push(mgr.email);
        }

        // Enviar para Admin e Parceiros
        sendOrderNotification({ ...order, status }, customer, products, recipients);

        // Notificação para Cliente (Confirmação de Pagamento Aprovado)
        if (customer.email && !customer.email.includes('visitante@sistema.local')) {
          sendOrderConfirmationEmail({ ...order, status }, customer, products);
        }
      }

      // 3. Lógica de Comissão e Notificação
      let newCommissions: Commission[] = [];
      let updatedOrder = { ...order, status };

      if (status === OrderStatus.APPROVED && order.affiliateId) {
        // 3.1. Fallback: Se por algum motivo o banco de dados ainda não calculou, calculamos aqui
        if (!order.commissionCalculated) {
          updatedOrder.commissionCalculated = true;

          // --- NOVA LÓGICA DE DATA DE PAGAMENTO (15 OU ÚLTIMO DIA DO MÊS) ---
          const orderDate = new Date(order.createdAt);
          const orderDay = orderDate.getDate();
          let paymentDate = new Date(orderDate);

          const s1 = rules.CYCLE_1_START || 29;
          const e1 = rules.CYCLE_1_END || 13;
          const p1 = rules.PAYMENT_DAY_1 || 15;

          const isInCycle1 = s1 > e1 ? (orderDay >= s1 || orderDay <= e1) : (orderDay >= s1 && orderDay <= e1);

          if (isInCycle1) {
            if (orderDay >= s1) paymentDate.setMonth(paymentDate.getMonth() + 1);
            paymentDate.setDate(p1);
          } else {
            const p2 = rules.PAYMENT_DAY_2 || 0;
            paymentDate.setMonth(paymentDate.getMonth() + 1);
            if (p2 === 0) paymentDate.setDate(0);
            else paymentDate.setDate(p2);
          }

          const formattedPaymentDate = paymentDate.toISOString().split('T')[0];
          const releaseDate = new Date(order.createdAt);
          releaseDate.setDate(releaseDate.getDate() + (rules.RELEASE_DAYS || 7));

          // Filtrar produtos comissionáveis: Kits de Adesão e Lançamento / Kit NÃO geram comissão (100% plataforma)
          const commissionableItems = (order.items || []).filter(item => {
            const prod = products.find(p => p.id === item.productId);
            const name = (prod?.name || item.name || '').toLowerCase();
            const variation = (item.selectedVariation || '').toLowerCase();
            const isAdhesion = prod?.isAdhesionKit || item.productId === 'p_kit_adesao' || name.includes('adesão') || name.includes('adesao') || variation.includes('adesão') || variation.includes('adesao');
            const isLaunch = prod?.isMarketingKit || name.includes('lançamento') || name.includes('lancamento');
            return !isAdhesion && !isLaunch;
          });

          if (commissionableItems.length === 0 && (order.items || []).length > 0) {
            console.log('[OrderStatus] Pedido composto exclusivamente por kits não-comissionáveis (100% plataforma). Nenhuma comissão gerada.');
            await supabase.from('orders').update({ commission_calculated: true }).eq('id', order.id);
            return;
          }

          const totalItemsAmount = (order.items || []).reduce((acc, it) => acc + (it.price * it.quantity), 0);
          const commissionableAmount = commissionableItems.reduce((acc, it) => acc + (it.price * it.quantity), 0);
          const discountRatio = totalItemsAmount > 0 
            ? Math.min(1.0, Math.max(0, (order.total - (order.shippingCost || 0)) / totalItemsAmount))
            : 1.0;
          const baseAmountForCommission = commissionableItems.length > 0 
            ? (commissionableAmount * discountRatio) 
            : (order.total - (order.shippingCost || 0));

          if (baseAmountForCommission <= 0) {
            await supabase.from('orders').update({ commission_calculated: true }).eq('id', order.id);
            return;
          }

          // --- COMISSÃO DE AUTO-COMPRA (15%) ---
          // Se o comprador é o próprio afiliado (compra pessoal), paga 15% para ele mesmo
          const isSelfPurchase = order.affiliateId && order.customerId && order.affiliateId === order.customerId;
          const selfPurchaseRate = rules.SELF_PURCHASE_PERCENTAGE || 0.15;

          if (isSelfPurchase) {
            const selfCommissionAmount = baseAmountForCommission * selfPurchaseRate;
            newCommissions.push({
              id: `com_self_${Math.random().toString(36).substr(2, 9)}`,
              orderId: order.id,
              userId: order.affiliateId!,
              amount: selfCommissionAmount,
              type: 'DIRECT',
              status: 'PENDING',
              releaseDate: releaseDate.toISOString(),
              paymentDate: formattedPaymentDate
            });
          } else {
            // Comissão de venda direta de acordo com o cargo do vendedor
            const sellerUser = users.find(u => u.id === order.affiliateId);
            const sellerRole = sellerUser?.role;

            let directRate = rules.AFFILIATE_FIXED_PERCENTAGE ?? 0.15;
            var managerPaid = false;
            var supervisorPaid = false;
            var ambassadorPaid = false;
            var executivePaid = false;

            const affiliateCommissionAmount = baseAmountForCommission * directRate;

            newCommissions.push({
              id: `com_d_${Math.random().toString(36).substr(2, 9)}`,
              orderId: order.id,
              userId: order.affiliateId!,
              amount: affiliateCommissionAmount,
              type: 'DIRECT',
              status: 'PENDING',
              releaseDate: releaseDate.toISOString(),
              paymentDate: formattedPaymentDate
            });
          } // end isSelfPurchase else

          const sellerUser = users.find(u => u.id === order.affiliateId);
          const initialChainManagerId = sellerUser?.managerId || order.managerId;
          let currentUserInChain = initialChainManagerId ? users.find(u => u.id === initialChainManagerId) : null;
          let safetyCounter = 0;
          if (typeof managerPaid === 'undefined') {
            var managerPaid = false;
            var supervisorPaid = false;
            var ambassadorPaid = false;
            var executivePaid = false;
          }

          while (currentUserInChain && safetyCounter < 10) {
            safetyCounter++;
            const uplineUser = currentUserInChain;
            let teamRate = 0;
            const currentRole = uplineUser.role;

            // Clientes (CUSTOMER) não recebem comissão de equipe. Pula para o gestor acima.
            if (currentRole === UserRole.CUSTOMER) {
              currentUserInChain = users.find(u => u.id === uplineUser.managerId);
              continue;
            }

            if (!managerPaid) {
              let baseManager = rules.MANAGER_BASE_PERCENTAGE ?? 0.05;
              if (currentRole === UserRole.MANAGER) {
                const managerId = uplineUser.id;
                const today = new Date();
                const currentMonth = today.getMonth();
                const currentYear = today.getFullYear();
                const teamMembers = users.filter(u => u.managerId === managerId);
                const teamMemberIds = new Set(teamMembers.map(m => m.id));
                teamMemberIds.add(managerId);

                const teamOrders = orders.map(o => o.id === orderId ? updatedOrder : o).filter(o => {
                  const oDate = new Date(o.createdAt);
                  return o.status === OrderStatus.APPROVED &&
                    o.affiliateId &&
                    teamMemberIds.has(o.affiliateId) &&
                    oDate.getMonth() === currentMonth &&
                    oDate.getFullYear() === currentYear;
                });

                const teamTotalSales = teamOrders.reduce((acc, o) => acc + (o.total - (o.shippingCost || 0)), 0);
                let cumulativeBonusRate = 0;
                tiers.forEach(t => {
                  if (teamTotalSales >= t.minSales) cumulativeBonusRate += t.managerBonusPercentage;
                });
                baseManager += cumulativeBonusRate;
              }
              teamRate += baseManager;
              managerPaid = true;
            } else if (!supervisorPaid && currentRole === UserRole.MANAGER) {
              teamRate += (rules.SUPERVISOR_PERCENTAGE ?? 0.025);
              supervisorPaid = true;
            } else if (!ambassadorPaid && currentRole === UserRole.MANAGER) {
              teamRate += (rules.AMBASSADOR_PERCENTAGE ?? 0.02);
              ambassadorPaid = true;
            } else if (!executivePaid && currentRole === UserRole.MANAGER) {
              teamRate += (rules.EXECUTIVE_DIRECTOR_PERCENTAGE ?? 0.01);
              executivePaid = true;
            }

            if (teamRate > 0) {
              const uplineCommissionAmount = baseAmountForCommission * teamRate;
              newCommissions.push({
                id: `com_i_${Math.random().toString(36).substr(2, 9)}`,
                orderId: order.id,
                userId: uplineUser.id,
                amount: uplineCommissionAmount,
                type: 'INDIRECT',
                status: 'PENDING',
                releaseDate: releaseDate.toISOString(),
                paymentDate: formattedPaymentDate
              });
            }

            currentUserInChain = users.find(u => u.id === uplineUser.managerId);
          }

          // Salvar/sincronizar comissões no banco (com retenção mensal de custeio quando ativa)
          const savedFromDb = await saveCommissionsAndMarkOrder(orderId, newCommissions);
          newCommissions.splice(0, newCommissions.length, ...savedFromDb);
        }

        // 3.2. Notificar Parceiros (Buscando o que foi gerado pelo Trigger ou pelo Fallback)
        // Aguardamos um pouco para o trigger terminar se necessário
        setTimeout(async () => {
          const { data: dbCommissions } = await supabase
            .from('commissions')
            .select('*')
            .eq('order_id', orderId);

          if (dbCommissions && dbCommissions.length > 0) {
            dbCommissions.forEach(comm => {
              const partner = users.find(u => u.id === comm.user_id);
              if (partner) {
                sendCommissionNotification(partner, {
                  id: comm.id,
                  orderId: comm.order_id,
                  userId: comm.user_id,
                  amount: comm.amount,
                  type: comm.type,
                  status: comm.status,
                  releaseDate: comm.release_date,
                  paymentDate: comm.payment_date
                }, order.id);
              }
            });
          }
        }, 1000);
      }

      // 4. Lógica de Cancelamento ou Estorno
      if (status === OrderStatus.CANCELLED || status === OrderStatus.REFUNDED) {
        await supabase.from('commissions').update({ status: 'BLOCKED' }).eq('order_id', orderId);

        // Estorno automático do saldo de comissões (Carteira Digital) se o pedido utilizou saldo
        try {
          const debitPixKey = `PAGAMENTO_PEDIDO_${orderId}`;
          const debitId = `wth_auto_${orderId}`;

          const { error: refundDebitError } = await supabase
            .from('withdrawal_requests')
            .update({
              status: 'REJECTED',
              reject_reason: 'Pedido Cancelado / Saldo Estornado para a Carteira',
              processed_at: new Date().toISOString()
            })
            .or(`id.eq.${debitId},pix_key.eq.${debitPixKey}`)
            .eq('status', 'APPROVED');

          if (refundDebitError) {
            console.error('[Order Cancel] Erro ao estornar débito de saldo:', refundDebitError);
          } else {
            console.log('[Order Cancel] Saldo de comissão estornado para o pedido:', orderId);
            setWithdrawalRequests(prev => prev.map(w =>
              (w.id === debitId || w.pixKey === debitPixKey || (w.pixKey && w.pixKey.includes(orderId)))
                ? { ...w, status: 'REJECTED', rejectReason: 'Pedido Cancelado / Saldo Estornado para a Carteira', processedAt: new Date().toISOString() }
                : w
            ));
          }
        } catch (refundErr) {
          console.error('[Order Cancel] Exceção ao estornar saldo de comissão:', refundErr);
        }
      }

      // Reversão de cancelamento: se um pedido cancelado/estornado for reaberto como APPROVED
      if (status === OrderStatus.APPROVED && (order.status === OrderStatus.CANCELLED || order.status === OrderStatus.REFUNDED)) {
        try {
          const debitPixKey = `PAGAMENTO_PEDIDO_${orderId}`;
          const debitId = `wth_auto_${orderId}`;

          await supabase
            .from('withdrawal_requests')
            .update({
              status: 'APPROVED',
              reject_reason: null,
              processed_at: new Date().toISOString()
            })
            .or(`id.eq.${debitId},pix_key.eq.${debitPixKey}`)
            .eq('status', 'REJECTED');

          setWithdrawalRequests(prev => prev.map(w =>
            (w.id === debitId || w.pixKey === debitPixKey || (w.pixKey && w.pixKey.includes(orderId)))
              ? { ...w, status: 'APPROVED', rejectReason: undefined, processedAt: new Date().toISOString() }
              : w
          ));
        } catch (revertErr) {
          console.error('[Order Re-approve] Erro ao reverter estorno de saldo:', revertErr);
        }
      }

      // Se o pedido foi cancelado e possuía um cupom associado, precisamos reativar o cupom
      if (status === OrderStatus.CANCELLED && order.couponCode) {
        const coupon = coupons.find(c => c.code === order.couponCode);
        if (coupon) {
          const newUsageCount = Math.max(0, coupon.usageCount - 1);
          // O cupom deve ser reativado se for de uso único OU se estiver abaixo do limite máximo de usos
          const shouldReactivate = coupon.isSingleUse || (coupon.maxUses != null && newUsageCount < coupon.maxUses);
          
          await supabase
            .from('coupons')
            .update({ 
              usage_count: newUsageCount,
              ...(shouldReactivate ? { is_active: true } : {})
            })
            .eq('code', order.couponCode);

          setCoupons(prev => prev.map(c => c.code === order.couponCode ? { 
            ...c, 
            usageCount: newUsageCount,
            ...(shouldReactivate ? { isActive: true } : {})
          } : c));
        }
      }

      // 5. Atualizar Estados Locais UMA ÚNICA VEZ
      setOrders(prev => prev.map(o => o.id === orderId ? updatedOrder : o));

      if (newCommissions.length > 0) {
        setCommissions(prev => {
          const existingIds = new Set(prev.map(c => c.id));
          return [...prev, ...newCommissions.filter(c => !existingIds.has(c.id))];
        });
      }

      if (status === OrderStatus.CANCELLED || status === OrderStatus.REFUNDED) {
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
        created_at: req.createdAt,
        declaration_commissions: req.declarationCommissions,
        declaration_taxes: req.declarationTaxes,
        declaration_no_employment: req.declarationNoEmployment,
        invoice_url: req.invoiceUrl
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
      const processedAt = new Date().toISOString();
      const { error: wError } = await supabase.from('withdrawal_requests')
        .update({ status: 'APPROVED', processed_at: processedAt })
        .eq('id', id);
      if (wError) throw wError;

      if (!req.isPlatformBilling) {
        const today = new Date();
        const readyCommissions = commissions
          .filter(c => c.userId === req.userId && c.status === 'PENDING' && new Date(c.releaseDate) <= today)
          .sort((a, b) => new Date(a.releaseDate).getTime() - new Date(b.releaseDate).getTime());

        let amountToRelease = req.amount;
        const commissionsToUpdate: string[] = [];
        
        for (const comm of readyCommissions) {
          if (amountToRelease <= 0) break;
          commissionsToUpdate.push(comm.id);
          amountToRelease -= comm.amount;
        }

        if (commissionsToUpdate.length > 0) {
          const { error: cError } = await supabase.from('commissions')
            .update({ status: 'RELEASED' })
            .in('id', commissionsToUpdate);
          if (cError) console.error('Erro ao liberar comissões', cError);
          
          setCommissions(prev => prev.map(c => 
            commissionsToUpdate.includes(c.id) ? { ...c, status: 'RELEASED' } : c
          ));
        }
      }

      setWithdrawalRequests(prev => prev.map(r => r.id === id ? { ...r, status: 'APPROVED', processedAt } : r));

      alert(req.isPlatformBilling ? 'Cobrança da plataforma marcada como paga com sucesso!' : 'Saque aprovado e processado com sucesso!');
    } catch (e) {
      console.error('Erro ao aprovar saque:', e);
      alert('Erro ao processar saque.');
    }
  };


  const handleRejectWithdrawal = async (id: string, reason?: string) => {
    try {
      const processedAt = new Date().toISOString();
      const { error } = await supabase.from('withdrawal_requests')
        .update({ status: 'REJECTED', reject_reason: reason || null, processed_at: processedAt })
        .eq('id', id);
      if (error) throw error;

      setWithdrawalRequests(prev => prev.map(r => r.id === id ? { ...r, status: 'REJECTED', rejectReason: reason || undefined, processedAt } : r));
      alert('Solicitação de saque rejeitada.');
    } catch (e) {
      console.error('Erro ao rejeitar saque:', e);
      alert('Erro ao rejeitar saque.');
    }
  };

  const handleAddToCart = (product: Product, quantity: number = 1, variation?: string, size?: string) => {
    // Sincroniza com a versão mais atual do catálogo para garantir descontos de categoria/afiliado
    const activeProd = productsWithDiscounts.find(p => p.id === product.id) || product;
    const resolvedSize = size || product.selectedSize || (product as any).selected_size || activeProd.selectedSize || (activeProd as any).selected_size;
    const resolvedVariation = variation || product.selectedVariation || activeProd.selectedVariation;

    const availableStock = getVariationStock(activeProd, resolvedSize);
    if (availableStock !== undefined) {
      const inCart = cart
        .filter(item => item.id === activeProd.id && item.selectedSize === resolvedSize)
        .reduce((sum, item) => sum + item.quantity, 0);
      if (availableStock <= 0 || inCart + quantity > availableStock) {
        showGlobalAlert('error', availableStock <= 0
          ? `A variação "${resolvedSize}" está esgotada.`
          : `Apenas ${availableStock} unidade(s) disponível(is) de "${resolvedSize}".`);
        return;
      }
    }

    // Regra: Produtos de compra única (ex: KIT LANÇAMENTO ODORIZANTE, Kits de Adesão)
    if (isSingleUnitProduct(activeProd)) {
      if (currentUser && currentUser.can_buy_marketing_kit === false) {
        showGlobalAlert('error', `A oferta "${activeProd.name}" não está disponível ou já foi adquirida para seu usuário.`);
        return;
      }
      const alreadyInCart = cart.some(item => item.id === activeProd.id || item.productId === activeProd.id);
      if (alreadyInCart || quantity > 1) {
        showGlobalAlert('info', `O produto "${activeProd.name}" é de compra única promocional. Limite máximo de 1 unidade por pedido.`);
        setIsCartDrawerOpen(true);
        return;
      }
    }
    // Regras B2B de quantidade mínima e máxima por pedido
    const minOrderQty = Math.max(1, Number(activeProd.minOrderQty || 1));
    const maxOrderQty = activeProd.maxOrderQty ? Number(activeProd.maxOrderQty) : undefined;
    const existingItem = cart.find(item =>
      item.id === activeProd.id &&
      item.selectedVariation === resolvedVariation &&
      item.selectedSize === resolvedSize
    );
    const effectiveAddQty = existingItem ? quantity : Math.max(quantity, minOrderQty);
    const projectedQty = (existingItem?.quantity || 0) + effectiveAddQty;

    if (maxOrderQty !== undefined && maxOrderQty > 0 && projectedQty > maxOrderQty) {
      showGlobalAlert('info', `O produto "${activeProd.name}" tem limite máximo de ${maxOrderQty} unidade(s) por pedido.`);
      return;
    }

    const { itemPrice, itemOriginalPrice, itemDiscountPrice } = resolveCartItemPricing(activeProd, resolvedSize, projectedQty);

    setCart(prev => {
      const existing = prev.find(item =>
        item.id === activeProd.id &&
        item.selectedVariation === resolvedVariation &&
        item.selectedSize === resolvedSize
      );
      if (existing) {
        trackEvent('add_to_cart', activeProd.id, { quantity: effectiveAddQty });
        return prev.map(item =>
          (item.id === activeProd.id && item.selectedVariation === resolvedVariation && item.selectedSize === resolvedSize)
            ? {
                ...item,
                quantity: item.quantity + effectiveAddQty,
                price: itemPrice,
                originalPrice: itemOriginalPrice,
                discountPrice: itemDiscountPrice
              }
            : item
        );
      }
      
      trackEvent('add_to_cart', activeProd.id, { quantity: effectiveAddQty });
      return [...prev, {
        ...activeProd,
        price: itemPrice,
        originalPrice: itemOriginalPrice,
        discountPrice: itemDiscountPrice,
        quantity: effectiveAddQty,
        selectedVariation: resolvedVariation,
        selectedSize: resolvedSize,
        selected: true
      }];
    });
    setIsCartDrawerOpen(true);
  };

  const handleUpdateCartQty = (id: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.id !== id) return item;
      const activeProd = productsWithDiscounts.find(p => p.id === item.id) || item;
      if (delta > 0 && isSingleUnitProduct(item)) {
        showGlobalAlert('info', `O produto "${item.name}" é de compra única. Máximo de 1 unidade.`);
        return item;
      }
      const minQty = Math.max(1, Number(activeProd.minOrderQty || 1));
      const maxQty = activeProd.maxOrderQty ? Number(activeProd.maxOrderQty) : undefined;
      if (delta > 0 && maxQty !== undefined && maxQty > 0 && item.quantity + delta > maxQty) {
        showGlobalAlert('info', `Limite máximo de ${maxQty} unidade(s) por pedido para "${item.name}".`);
        return item;
      }
      if (delta > 0) {
        const sizeKey = item.selectedSize || item.selectedVariation;
        const availableStock = getVariationStock(activeProd, sizeKey);
        if (availableStock !== undefined && item.quantity + delta > availableStock) {
          showGlobalAlert('error', availableStock <= 0
            ? `A variação "${sizeKey || item.name}" está esgotada.`
            : `Apenas ${availableStock} unidade(s) disponível(is) de "${sizeKey || item.name}".`);
          return item;
        }
      }
      const nextQty = Math.max(minQty, item.quantity + delta);
      const { itemPrice, itemOriginalPrice, itemDiscountPrice } = resolveCartItemPricing(activeProd, item.selectedSize, nextQty);
      return {
        ...item,
        quantity: nextQty,
        price: itemPrice,
        originalPrice: itemOriginalPrice,
        discountPrice: itemDiscountPrice
      };
    }));
  };




  const handleNavbarLogin = (role: UserRole) => {
    if (view === 'store' || view === 'product-detail' || view === 'checkout' || view === 'home-comercial') {
      setRedirectAfterLogin(view);
    } else {
      setRedirectAfterLogin(null);
    }
    setView('login');
  };

  const handleToggleCartItemSelection = (id: string, size?: string, variation?: string) => {
    setCart(prev => prev.map(item =>
      (item.id === id && item.selectedSize === size && item.selectedVariation === variation)
        ? { ...item, selected: !item.selected }
        : item
    ));
  };

  const handleRemoveFromCart = (id: string, size?: string, variation?: string) => {
    setCart(prev => prev.filter(item =>
      !(item.id === id && item.selectedSize === size && item.selectedVariation === variation)
    ));
  };

  const handleSelectCategory = (id: string | null) => {
    setSelectedStoreCategory(id);
    setView('store');
  };

  const handleLoginProcess = async (u: User) => {
    console.log('[Auth] Recibo do LoginView:', u.email, 'Role:', u.role);
    
    // Garantia de destravamento: se o usuário logou, ele já não está mais no fluxo ativo de reset
    isResettingPasswordRef.current = false;

    if (u.deletedAt) {
      // Usuário desativado: permite login mas redireciona para tela restrita
      console.warn('[Auth] Usuário desativado fez login. Redirecionando para tela de conta desativada.');
      setCurrentUser(u);
      setView('deactivated-dashboard');
      return;
    }

    // Se houver uma nova senha (após reset), ela já vem hasheada do LoginView.
    // Agora persistimos essa alteração no Supabase para evitar o loop de reset.
    try {
      if (u.id) {
        console.log('[Auth] Verificando se perfil precisa de atualização persistente...');
        const { error } = await supabase
          .from('users')
          .update({
            password: u.password,
            must_reset_password: u.mustResetPassword
          })
          .eq('id', u.id);

        if (error) {
          console.warn('[Auth] Aviso: Falha ao persistir status de senha (não-crítico):', error.message);
        }
      }
    } catch (err) {
      console.error('[Auth] Exceção na persistência administrativa:', err);
    }

    setCurrentUser(u);
    localStorage.setItem('sb2b_user_session', JSON.stringify({ id: u.id, role: u.role }));

    // Se o usuário ainda precisa de reset (ex: admin mudou senha mas marcou flag), mantemos no login
    if (u.mustResetPassword) {
      console.log('[Auth] Usuário logado ainda precisa de reset. Mantendo na LoginView.');
      setForcePasswordReset(true);
      setView('login');
      return;
    }

    // Redirecionamento e liberação final do estado de reset
    isResettingPasswordRef.current = false;
    setForcePasswordReset(false);

    const targetView = u.deletedAt
      ? 'deactivated-dashboard'
      : (u.role === UserRole.SUPER_ADMIN
          ? 'super-admin'
          : (u.role === UserRole.ADMIN ? 'admin' : (u.role === UserRole.CUSTOMER ? 'home-comercial' : 'dashboard')));
    console.log('[Auth] Redirecionamento final após login:', targetView);

    if (redirectAfterLogin) {
      setView(redirectAfterLogin);
      setRedirectAfterLogin(null);
    } else {
      setView(targetView);
    }
  };

  // --- PERSISTENCE HANDLERS ---

  const handleUpdateCustomization = async (newCustomization: SiteCustomization) => {
    if (!isAdminRole(currentUser?.role)) {
      alert('Acesso negado: Apenas administradores podem alterar a customização.');
      return;
    }
    try {
      const { data: existing } = await supabase.from('site_customization').select('id').limit(1).maybeSingle();

      const payload = sanitizeForSupabase({
        tenant_id: tenantId,
        logo: newCustomization.logo,
        banners: newCustomization.banners,
        primary_color: newCustomization.primaryColor,
        secondary_color: newCustomization.secondaryColor,
        footer_image_url: newCustomization.footerImageUrl || null
      });

      let error;
      if (existing) {
        const result = await supabase.from('site_customization').update(payload).eq('id', existing.id);
        error = result.error;
      } else {
        const result = await supabase.from('site_customization').insert(payload);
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
    if (!isAdminRole(currentUser?.role)) {
      alert('Acesso negado: Apenas administradores podem atualizar categorias.');
      return;
    }
    try {
      const currentIds = categories.map(c => c.id);
      const newIds = newCategories.map(c => c.id);
      const toDelete = currentIds.filter(id => !newIds.includes(id));

      if (toDelete.length > 0) {
        await supabase.from('categories').delete().in('id', toDelete);
      }

      const payload = newCategories.map(c => sanitizeForSupabase({
        id: c.id,
        name: c.name,
        description: c.description,
        icon_name: c.iconName,
        banner_url: c.bannerUrl,
        banner_url_mobile: c.bannerUrlMobile,
        info_image_url: c.infoImageUrl,
        info_image_url_mobile: c.infoImageUrlMobile,
        affiliate_discount_percentage: c.affiliateDiscountPercentage,
        is_featured: c.isFeatured,
        featured_order: c.featuredOrder || 0,
        sub_categories: c.subCategories,
        videos: c.videos || [],
        is_enabled: c.is_enabled
      }));

      const { error } = await supabase.from('categories').upsert(payload);

      if (error) throw error;
      setCategories(newCategories);
      clearDataCache();
      alert('Categorias atualizadas com sucesso!');
    } catch (err) {
      console.error('Erro ao salvar categorias:', err);
      alert('Erro ao salvar categorias.');
    }
  };

  const handleUpdateCoupons = async (newCoupons: Coupon[]) => {
    if (!isAdminRole(currentUser?.role)) {
      alert('Acesso negado: Apenas administradores podem atualizar cupons.');
      return;
    }
    try {
      const currentIds = coupons.map(c => c.id);
      const newIds = newCoupons.map(c => c.id);
      const toDelete = currentIds.filter(id => !newIds.includes(id));

      if (toDelete.length > 0) {
        await supabase.from('coupons').delete().in('id', toDelete);
      }

      const payload = newCoupons.map(c => sanitizeForSupabase({
        id: c.id,
        code: c.code,
        type: c.type,
        value: c.value,
        min_order_value: c.minOrderValue,
        usage_count: c.usageCount,
        expiry_date: c.expiryDate,
        is_free_shipping: c.isFreeShipping || false,
        start_date: c.startDate || null,
        end_date: c.endDate || null,
        start_time: c.startTime || null,
        end_time: c.endTime || null,
        is_single_use: c.isSingleUse || false,
        is_active: c.isActive !== false,
        applicable_products: c.applicableProducts || [],
        applicable_categories: c.applicableCategories || [],
        applicable_subcategories: c.applicableSubcategories || [],
        max_uses: c.maxUses || null
      }));

      const { error } = await supabase.from('coupons').upsert(payload);

      if (error) throw error;
      setCoupons(newCoupons);
      alert('Cupons atualizados com sucesso!');
    } catch (err) {
      console.error('Erro ao salvar cupons:', err);
      alert('Erro ao salvar cupons.');
    }
  };

  const handleUpdateTestimonials = async (newTestimonials: Testimonial[]) => {
    if (!isAdminRole(currentUser?.role)) {
      alert('Acesso negado: Apenas administradores podem moderar depoimentos.');
      return;
    }
    try {
      const currentIds = testimonials.map(t => t.id);
      const newIds = newTestimonials.map(t => t.id);
      const toDelete = currentIds.filter(id => !newIds.includes(id));

      if (toDelete.length > 0) {
        await supabase.from('testimonials').delete().in('id', toDelete);
      }

      const payload = newTestimonials.map(t => sanitizeForSupabase({
        id: t.id,
        name: t.name,
        role: t.role,
        content: t.content,
        rating: t.rating,
        avatar: t.avatar,
        status: t.status,
        user_id: t.userId,
        product_id: t.productId
      }));

      const { error } = await supabase.from('testimonials').upsert(payload);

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

  const handleUpdateTestimonialStatus = async (id: string, status: 'PENDING' | 'APPROVED' | 'REJECTED') => {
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
    if (!isAdminRole(currentUser?.role)) {
      alert('Acesso negado: Apenas administradores podem alterar níveis de comissão.');
      return;
    }
    try {
      const currentIds = tiers.map(t => t.id);
      const newIds = newTiers.map(t => t.id);
      const toDelete = currentIds.filter(id => !newIds.includes(id));

      if (toDelete.length > 0) {
        await supabase.from('commission_tiers').delete().in('id', toDelete);
      }

      const payload = newTiers.map(t => sanitizeForSupabase({
        id: t.id,
        name: t.name,
        min_sales: t.minSales,
        manager_bonus_percentage: t.managerBonusPercentage
      }));

      const { error } = await supabase.from('commission_tiers').upsert(payload);

      if (error) throw error;
      setTiers(newTiers);
      alert('Níveis de comissão atualizados!');
    } catch (e) {
      console.error('Erro ao salvar tiers:', e);
      alert('Erro ao salvar níveis de comissão.');
    }
  };

  const handleUpdateRules = async (newRules: any) => {
    if (!isAdminRole(currentUser?.role)) {
      alert('Acesso negado: Apenas administradores podem alterar as regras.');
      return;
    }
    try {
      const payload = sanitizeForSupabase({ id: tenantId || 'default', tenant_id: tenantId, rules: newRules });
      const { error } = await supabase.from('app_settings').upsert(payload, { onConflict: 'tenant_id' });
      if (error) throw error;
      setRules(newRules);
      alert('Regras de comissão atualizadas!');
    } catch (e) {
      console.error('Erro rules', e);
      alert('Erro ao salvar regras.');
    }
  };

  const handleUpdateGlobalPaymentDays = async (days: number) => {
    if (!isAdminRole(currentUser?.role)) {
      alert('Acesso negado.');
      return;
    }
    try {
      const payload = sanitizeForSupabase({ id: tenantId || 'default', tenant_id: tenantId, global_payment_days: days });
      const { error } = await supabase.from('app_settings').upsert(payload, { onConflict: 'tenant_id' });
      if (error) throw error;
      setGlobalPaymentDays(days);
      alert('Configuração de pagamento salva!');
    } catch (e) { console.error(e); }
  };



  const handleUpdateLogisticsConfig = async (newConfig: LogisticsConfig) => {
    if (!isAdminRole(currentUser?.role)) {
      alert('Acesso negado: Apenas administradores podem alterar configurações de logística.');
      return;
    }
    try {
      const { error } = await supabase.rpc('update_logistics_config', {
        new_config: {
          superfrete_token: newConfig.superFreteToken,
          origin_zip_code: newConfig.originZipCode,
          enabled: newConfig.enabled,
          is_sandbox: newConfig.isSandbox
        }
      });
      if (error) throw error;
      setLogisticsConfig(newConfig);
      alert('Configurações de logística atualizadas!');
    } catch (e) {
      console.error('Erro ao atualizar logística:', e);
      alert('Erro ao atualizar logística.');
    }
  };

  const handleUpdateBlingConfig = async (config: BlingConfig) => {
    if (!isAdminRole(currentUser?.role)) {
      alert('Acesso negado: Apenas administradores podem alterar configurações do Bling.');
      return;
    }
    try {
      const { error } = await supabase
        .from('bling_config')
        .upsert({
          id: tenantId || 'default',
          tenant_id: tenantId,
          client_id: config.clientId,
          client_secret: config.clientSecret,
          enabled: config.enabled,
          access_token: config.accessToken,
          refresh_token: config.refreshToken,
          expires_in: config.expiresIn,
          token_updated_at: config.tokenUpdatedAt,
          payment_mapping: config.paymentMapping
        }, { onConflict: 'tenant_id' });

      if (error) throw error;
      setBlingConfig(config);
    } catch (err) {
      console.error('Erro ao atualizar config Bling:', err);
      alert('Erro ao atualizar configurações do Bling.');
    }
  };



  const handleReprocessBlingOrder = async (queueId: string) => {
    try {
      const { error } = await supabase
        .from('bling_order_queue')
        .update({
          status: 'pending',
          attempts: 0,
          last_error: null,
          updated_at: new Date().toISOString()
        })
        .eq('id', queueId);

      if (error) throw error;
      handleRefreshBlingQueue();
      alert('Pedido marcado para re-processamento!');
    } catch (err) {
      console.error('Erro ao reprocessar pedido Bling:', err);
      alert('Erro ao reprocessar pedido.');
    }
  };

  const handleForceSyncBling = async () => {
    setIsSyncingBling(true);
    try {
      console.log('[BlingSync] Iniciando sincronização manual...');
      
      const { data, error } = await supabase.functions.invoke('bling-sync-orders', {
        body: {}
      });
      
      if (error) {
        console.error('[BlingSync] Erro na sincronização:', error);
        alert(`Erro na sincronização manual: ${error.message}`);
        return;
      }

      console.log('[BlingSync] Resultado:', data);
      handleRefreshBlingQueue();

      if (data?.processed > 0) {
        alert(`Sincronização concluída! Processados: ${data.processed}.`);
      } else {
        alert('Nenhum pedido pendente na fila para sincronizar.');
      }
    } catch (err: any) {
      console.error('Erro na sincronização manual:', err);
      alert('Erro ao forçar sincronização.');
    } finally {
      setIsSyncingBling(false);
    }
  };

  const handleUpdatePaymentConfig = async (newConfig: PaymentConfig) => {
    if (!isAdminRole(currentUser?.role)) {
      showGlobalAlert('error', 'Acesso negado: Apenas administradores podem alterar as credenciais de pagamento.');
      return;
    }
    try {
      const { data: existing } = await supabase.from('payment_config').select('id').limit(1).maybeSingle();

      const payload = sanitizeForSupabase({
        mercadopago_enabled: newConfig.mercadopagoEnabled,
        mercadopago_access_token: newConfig.mercadopagoAccessToken,
        mercadopago_public_key: newConfig.mercadopagoPublicKey,
        mercadopago_webhook_secret: newConfig.mercadopagoWebhookSecret,
        direct_pix_key: newConfig.directPixKey,
        updated_at: new Date().toISOString()
      });

      if (existing) {
        const { error } = await supabase.from('payment_config').update(payload).eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('payment_config').insert(payload);
        if (error) throw error;
      }

      setPaymentConfig(newConfig);
      showGlobalAlert('success', 'Configurações de pagamento salvas!');
      return true;
    } catch (e) {
      console.error('Erro ao salvar configuração de pagamento:', e);
      showGlobalAlert('error', 'Erro ao salvar configurações de pagamento.');
      return false;
    }
  };

  const handleAddProduct = async (product: Product) => {
    if (!isAdminRole(currentUser?.role)) {
      showGlobalAlert('error', 'Acesso negado: Apenas administradores podem adicionar produtos.');
      return;
    }
    try {
      const payload = sanitizeForSupabase({
        id: product.id,
        name: product.name,
        description: product.description,
        price: product.price,
        discount_price: product.discountPrice,
        original_price: product.originalPrice,
        images: product.images,
        category_id: product.categoryId,
        sub_category_id: product.subCategoryId,
        variation_skus: product.variationSkus,
        stock: product.stock,
        variations: product.variations,
        sizes: product.sizes,
        size_prices: product.sizePrices,
        original_size_prices: product.originalSizePrices,
        weight: product.weight,
        width: product.width,
        height: product.height,
        length: product.length,
        sku: product.sku,
        ncm: product.ncm,
        cfop: product.cfop,
        cst_csosn: product.cstCsosn,
        variation_dimensions: product.variationDimensions,
        variation_images: product.variationImages,
        variation_stock: product.variationStock ?? {},
        fragrance_icon: product.fragranceIcon,
        usage_instructions: product.usageInstructions,
        important_info: product.importantInfo,
        included_items: product.includedItems,
        is_enabled: product.is_enabled,
        show_fragrance: product.showFragrance ?? true,
        is_marketing_kit: product.isMarketingKit ?? false,
        is_one_time_purchase: product.isOneTimePurchase ?? false, is_adhesion_kit: product.isAdhesionKit ?? false,
        product_type: product.productType || 'SIMPLE',
        brand: product.brand || null,
        gtin_ean: product.gtinEan || null,
        short_description: product.shortDescription || null,
        tags: product.tags || [],
        variation_labels: product.variationLabels || [],
        attributes: product.attributes || [],
        custom_badge: product.customBadge || null,
        compare_at_price: product.compareAtPrice ?? null,
        cost_price: product.costPrice ?? null,
        commissionable: product.commissionable ?? true,
        custom_commission_percent: product.customCommissionPercent ?? null,
        cest: product.cest || null,
        origin_code: product.originCode ?? 0,
        unit_of_measure: product.unitOfMeasure || 'UN',
        min_order_qty: product.minOrderQty ?? 1,
        max_order_qty: product.maxOrderQty ?? null,
        wholesale_tiers: product.wholesaleTiers || [],
        track_stock: product.trackStock ?? true,
        allow_backorder: product.allowBackorder ?? false,
        min_stock_alert: product.minStockAlert ?? 5,
        handling_days: product.handlingDays ?? 0,
        requires_shipping: product.requiresShipping ?? true,
        free_shipping: product.freeShipping ?? false,
        digital_file_url: product.digitalFileUrl || null,
        kit_items: product.kitItems || [],
        video_url: product.videoUrl || null,
        slug: product.slug || null,
        seo_title: product.seoTitle || null,
        seo_description: product.seoDescription || null,
        is_featured: product.isFeatured ?? false,
        display_order: product.displayOrder ?? 0
      });

      payload.description = payload.description ?? '';
      const { error } = await supabase.from('products').insert(payload);

      if (error) throw error;
      setProducts(prev => [...prev, product]);
      clearDataCache();
      showGlobalAlert('success', 'Produto adicionado com sucesso!');
    } catch (err) {
      console.error('Erro ao adicionar produto:', err);
      showGlobalAlert('error', 'Erro ao adicionar produto');
    }
  };

  const handleUpdateProduct = async (updatedProduct: Product) => {
    if (!isAdminRole(currentUser?.role)) {
      showGlobalAlert('error', 'Acesso negado.');
      return;
    }
    try {
      const payload = sanitizeForSupabase({
        name: updatedProduct.name,
        description: updatedProduct.description,
        price: updatedProduct.price,
        discount_price: updatedProduct.discountPrice,
        original_price: updatedProduct.originalPrice,
        images: updatedProduct.images,
        category_id: updatedProduct.categoryId,
        sub_category_id: updatedProduct.subCategoryId,
        variation_skus: updatedProduct.variationSkus,
        stock: updatedProduct.stock,
        variations: updatedProduct.variations,
        sizes: updatedProduct.sizes,
        size_prices: updatedProduct.sizePrices,
        original_size_prices: updatedProduct.originalSizePrices,
        weight: updatedProduct.weight,
        width: updatedProduct.width,
        height: updatedProduct.height,
        length: updatedProduct.length,
        sku: updatedProduct.sku,
        ncm: updatedProduct.ncm,
        cfop: updatedProduct.cfop,
        cst_csosn: updatedProduct.cstCsosn,
        variation_dimensions: updatedProduct.variationDimensions,
        variation_images: updatedProduct.variationImages,
        variation_stock: updatedProduct.variationStock ?? {},
        fragrance_icon: updatedProduct.fragranceIcon,
        usage_instructions: updatedProduct.usageInstructions,
        important_info: updatedProduct.importantInfo,
        included_items: updatedProduct.includedItems,
        is_enabled: updatedProduct.is_enabled,
        show_fragrance: updatedProduct.showFragrance ?? true,
        is_marketing_kit: updatedProduct.isMarketingKit ?? false,
        is_one_time_purchase: updatedProduct.isOneTimePurchase ?? false, is_adhesion_kit: updatedProduct.isAdhesionKit ?? false,
        product_type: updatedProduct.productType || 'SIMPLE',
        brand: updatedProduct.brand || null,
        gtin_ean: updatedProduct.gtinEan || null,
        short_description: updatedProduct.shortDescription || null,
        tags: updatedProduct.tags || [],
        variation_labels: updatedProduct.variationLabels || [],
        attributes: updatedProduct.attributes || [],
        custom_badge: updatedProduct.customBadge || null,
        compare_at_price: updatedProduct.compareAtPrice ?? null,
        cost_price: updatedProduct.costPrice ?? null,
        commissionable: updatedProduct.commissionable ?? true,
        custom_commission_percent: updatedProduct.customCommissionPercent ?? null,
        cest: updatedProduct.cest || null,
        origin_code: updatedProduct.originCode ?? 0,
        unit_of_measure: updatedProduct.unitOfMeasure || 'UN',
        min_order_qty: updatedProduct.minOrderQty ?? 1,
        max_order_qty: updatedProduct.maxOrderQty ?? null,
        wholesale_tiers: updatedProduct.wholesaleTiers || [],
        track_stock: updatedProduct.trackStock ?? true,
        allow_backorder: updatedProduct.allowBackorder ?? false,
        min_stock_alert: updatedProduct.minStockAlert ?? 5,
        handling_days: updatedProduct.handlingDays ?? 0,
        requires_shipping: updatedProduct.requiresShipping ?? true,
        free_shipping: updatedProduct.freeShipping ?? false,
        digital_file_url: updatedProduct.digitalFileUrl || null,
        kit_items: updatedProduct.kitItems || [],
        video_url: updatedProduct.videoUrl || null,
        slug: updatedProduct.slug || null,
        seo_title: updatedProduct.seoTitle || null,
        seo_description: updatedProduct.seoDescription || null,
        is_featured: updatedProduct.isFeatured ?? false,
        display_order: updatedProduct.displayOrder ?? 0
      });

      payload.description = payload.description ?? '';
      const { error } = await supabase.from('products').update(payload).eq('id', updatedProduct.id);

      if (error) throw error;
      setProducts(prev => prev.map(p => p.id === updatedProduct.id ? updatedProduct : p));
      clearDataCache();
      showGlobalAlert('success', 'Produto atualizado com sucesso!');
    } catch (err: any) {
      console.error('Erro ao atualizar produto:', err);
      showGlobalAlert('error', 'Erro ao atualizar produto: ' + (err.message || 'Erro desconhecido'));
    }
  };

  const handleDeleteUser = async (userId: string, skipConfirm = false) => {
    if (!skipConfirm && !window.confirm('Tem certeza que deseja desativar este usuário do sistema? (Os dados permanecerão no banco de dados)')) return;

    try {
      const now = new Date().toISOString();
      // Soft Delete: Atualiza o campo deleted_at em vez de deletar
      const { error } = await supabase
        .from('users')
        .update({ deleted_at: now })
        .eq('id', userId);

      if (error) throw error;

      // Se for o próprio usuário logado que desativou a própria conta
      if (currentUser && currentUser.id === userId) {
        setCurrentUser(prev => prev ? { ...prev, deletedAt: now } : null);
        setUsers(prev => prev.map(u => u.id === userId ? { ...u, deletedAt: now } : u));
        setView('deactivated-dashboard');
        showGlobalAlert('success', 'Seu acesso foi desativado com sucesso.');
        return;
      }

      // Se for um administrador desativando outro usuário, verificar se possui saldo disponível e gerar saque automático
      const targetUser = users.find(u => u.id === userId);
      if (targetUser) {
        const today = new Date();
        const userComms = commissions.filter(c => c.userId === userId);
        const pendingComms = userComms.filter(c => c.status === 'PENDING' && new Date(c.releaseDate) <= today);
        const rawAvail = pendingComms.reduce((acc, c) => acc + c.amount, 0);
        const userWithdrawals = withdrawalRequests.filter(w => w.userId === userId);
        const totalWithPending = userWithdrawals.filter(w => w.status === 'PENDING').reduce((acc, w) => acc + w.amount, 0);
        const totalDebited = userWithdrawals.filter(w => w.status === 'APPROVED' && w.bankName?.includes('Débito Interno')).reduce((acc, w) => acc + w.amount, 0);
        const userAvail = Math.max(0, rawAvail - totalWithPending - totalDebited);

        if (userAvail > 0) {
          const autoReq: WithdrawalRequest = {
            id: `wr_auto_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            userId: targetUser.id,
            amount: userAvail,
            status: 'PENDING',
            pixKey: targetUser.bankAccount?.pixKey || 'Chave PIX não cadastrada no perfil (Saque automático pós-desativação)',
            bankName: targetUser.bankAccount?.bankName || 'Saque Automático Rescisório',
            createdAt: now,
            declarationCommissions: true,
            declarationTaxes: true,
            declarationNoEmployment: true
          };
          await handleWithdrawalRequest(autoReq);
          const formattedAvail = userAvail.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
          showGlobalAlert('info', `Usuário possuía ${formattedAvail} de saldo. Uma solicitação de saque automático foi criada com sucesso!`);
        }
      }

      // Update local state: remove da lista ativa
      setUsers(prev => prev.filter(u => u.id !== userId));
      showGlobalAlert('success', 'Usuário desativado com sucesso.');
    } catch (error: any) {
      console.error('Erro ao desativar usuário:', error);
      showGlobalAlert('error', `Erro ao desativar usuário: ${error.message}`);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!window.confirm('Tem certeza que deseja excluir este produto?')) return;
    try {
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (error) throw error;
      setProducts(prev => prev.filter(p => p.id !== id));
      clearDataCache();
      showGlobalAlert('success', 'Produto removido com sucesso!');
    } catch (err) {
      console.error('Erro ao remover produto:', err);
      showGlobalAlert('error', 'Erro ao remover produto');
    }
  };

  const handleReloadProducts = async () => {
    try {
      const { data, error } = await supabase.from('products').select('*');
      if (error) throw error;
      if (data) {
        const mapped = data.map((p: any) => ({
          ...p,
          images: Array.isArray(p.images) ? p.images : [],
          price: parseFloat(p.price),
          discountPrice: p.discount_price ? parseFloat(p.discount_price) : undefined,
          originalPrice: p.original_price ? parseFloat(p.original_price) : undefined,
          categoryId: p.category_id || p.categoryId,
          subCategoryId: p.sub_category_id || p.subCategoryId,
          variationSkus: p.variation_skus || p.variationSkus,
          variationDimensions: p.variation_dimensions || p.variationDimensions,
          variationImages: p.variation_images || p.variationImages,
          variationStock: p.variation_stock || p.variationStock,
          fragranceIcon: p.fragrance_icon || p.fragranceIcon,
          sizePrices: p.size_prices || p.sizePrices,
          originalSizePrices: p.original_size_prices || p.originalSizePrices,
          usageInstructions: p.usage_instructions || p.usageInstructions,
          importantInfo: p.important_info || p.importantInfo,
          includedItems: p.included_items || p.includedItems,
          cstCsosn: p.cst_csosn || p.cstCsosn,
          weight: p.weight ? parseFloat(p.weight) : undefined,
          width: p.width ? parseFloat(p.width) : undefined,
          height: p.height ? parseFloat(p.height) : undefined,
          length: p.length ? parseFloat(p.length) : undefined,
          is_enabled: p.is_enabled ?? true,
          showFragrance: p.show_fragrance ?? true,
          isMarketingKit: p.is_marketing_kit || p.isMarketingKit || false,
          isOneTimePurchase: p.is_one_time_purchase,
          isAdhesionKit: p.is_adhesion_kit ?? false,
          productType: p.product_type || 'SIMPLE',
          brand: p.brand || undefined,
          gtinEan: p.gtin_ean || undefined,
          shortDescription: p.short_description || undefined,
          tags: Array.isArray(p.tags) ? p.tags : [],
          variationLabels: Array.isArray(p.variation_labels) ? p.variation_labels : [],
          attributes: Array.isArray(p.attributes) ? p.attributes : [],
          customBadge: p.custom_badge || undefined,
          compareAtPrice: p.compare_at_price ? parseFloat(p.compare_at_price) : undefined,
          costPrice: p.cost_price ? parseFloat(p.cost_price) : undefined,
          commissionable: p.commissionable ?? true,
          customCommissionPercent: p.custom_commission_percent !== null && p.custom_commission_percent !== undefined ? parseFloat(p.custom_commission_percent) : undefined,
          cest: p.cest || undefined,
          originCode: p.origin_code !== undefined ? Number(p.origin_code) : 0,
          unitOfMeasure: p.unit_of_measure || 'UN',
          minOrderQty: Number(p.min_order_qty ?? 1) || 1,
          maxOrderQty: p.max_order_qty ? Number(p.max_order_qty) : undefined,
          wholesaleTiers: Array.isArray(p.wholesale_tiers) ? p.wholesale_tiers : [],
          trackStock: p.track_stock ?? true,
          allowBackorder: p.allow_backorder ?? false,
          minStockAlert: Number(p.min_stock_alert ?? 5),
          handlingDays: Number(p.handling_days ?? 0),
          requiresShipping: p.requires_shipping ?? true,
          freeShipping: p.free_shipping ?? false,
          digitalFileUrl: p.digital_file_url || undefined,
          kitItems: Array.isArray(p.kit_items) ? p.kit_items : [],
          videoUrl: p.video_url || undefined,
          slug: p.slug || undefined,
          seoTitle: p.seo_title || undefined,
          seoDescription: p.seo_description || undefined,
          isFeatured: p.is_featured ?? false,
          displayOrder: Number(p.display_order ?? 0),
        }));
        setProducts(mapped);
        clearDataCache();
        try {
          localStorage.setItem('sb2b_products_cache', JSON.stringify(mapped));
          localStorage.setItem('sb2b_cache_timestamp', Date.now().toString());
          localStorage.setItem('sb2b_cache_version', 'v4');
        } catch { /* ignore */ }
      }
    } catch (e) {
      console.error('[ReloadProducts] Erro ao recarregar produtos:', e);
    }
  };

  // Carregar dados sensíveis apenas quando necessário (Admin)
  const handleAdminLoad = async () => {
    if (!isAdminRole(currentUser?.role)) return;

    console.log('[Auth] Carregando dados administrativos seguros...');
    handleReloadProducts();

    // Carregar usuários via RPC de Admin com fallback direto
    let adminUsersLoaded = false;
    try {
      const { data: adminUsers, error: rpcErr } = await supabase.rpc('get_all_users_for_admin');
      if (!rpcErr && adminUsers && adminUsers.length > 0) {
        setUsers(adminUsers.map((u: any) => formatUserData(u)));
        adminUsersLoaded = true;
      }
    } catch { /* ignore */ }

    if (!adminUsersLoaded) {
      try {
        let res = await supabase.from('users').select('id, name, email, role, cpf, gender, birth_date, phone, affiliate_code, manager_id, address, bank_account, password, must_reset_password, joined_at, auth_id, team_goal, marketing_opt_in, can_buy_marketing_kit, deleted_at');
        if (res.error && (res.error.message?.includes('can_buy_marketing_kit') || res.error.code === 'PGRST100')) {
          res = await supabase.from('users').select('id, name, email, role, cpf, gender, birth_date, phone, affiliate_code, manager_id, address, bank_account, password, must_reset_password, joined_at, auth_id, team_goal, marketing_opt_in, deleted_at');
        }
        if (res.data) {
          setUsers(res.data.map((u: any) => formatUserData(u)));
        }
      } catch (e) {
        console.error('[handleAdminLoad] Erro ao carregar usuários fallback:', e);
      }
    }

    // Carregar comissões via RPC (agora protegido por RLS)
    const { data: commData } = await supabase.from('commissions').select('id, amount, gross_amount, platform_fee_retained, status, release_date, payment_date, user_id, order_id, type');
    if (commData) {
      setCommissions(commData.map((c: any) => ({
        id: c.id,
        orderId: c.order_id,
        userId: c.user_id,
        amount: parseFloat(c.amount),
        grossAmount: c.gross_amount != null ? parseFloat(c.gross_amount) : undefined,
        platformFeeRetained: c.platform_fee_retained != null ? parseFloat(c.platform_fee_retained) : 0,
        type: c.type,
        status: c.status,
        releaseDate: c.release_date,
        paymentDate: c.payment_date
      })));
    }

    // Carregar solicitações de saque via RPC
    const { data: withData } = await supabase.rpc('get_all_withdrawals');
    if (withData) {
      const formatted = withData.map((w: any) => ({
        id: w.id,
        userId: w.user_id,
        amount: parseFloat(w.amount),
        status: w.status,
        pixKey: w.pix_key,
        bankName: w.bank_name,
        createdAt: w.created_at,
        processedAt: w.processed_at,
        invoiceUrl: w.invoice_url,
        rejectReason: w.reject_reason,
        declarationCommissions: w.declaration_commissions,
        declarationTaxes: w.declaration_taxes,
        declarationNoEmployment: w.declaration_no_employment,
        isPlatformBilling: Boolean(w.is_platform_billing),
        platformBillingId: w.platform_billing_id || undefined,
        billingDueDate: w.billing_due_date || undefined,
        billingBreakdown: w.billing_breakdown || undefined
      }));

      setWithdrawalRequests(prev => {
        const existingIds = new Set(prev.map(w => w.id));
        const news = formatted.filter((w: any) => !existingIds.has(w.id));
        return news.length > 0 ? [...prev, ...news] : prev;
      });
    }
  };

  // Recarrega dados de comissões e pedidos para afiliados/gestores após login autenticado
  const handleAffiliateLoad = async () => {
    if (!currentUser || isAdminRole(currentUser.role)) return;
    console.log('[AffiliateLoad] Recarregando comissões e pedidos para:', currentUser.role);

    try {
      const [commissionsRes, ordersRes, withdrawalsRes, rawUsersRes] = await Promise.all([
        supabase.from('commissions').select('id, amount, gross_amount, platform_fee_retained, status, release_date, payment_date, user_id, order_id, type'),
        supabase.from('orders').select('*, order_items (*)').order('created_at', { ascending: false }).limit(1000),
        supabase.from('withdrawal_requests').select('id, amount, status, created_at, processed_at, user_id, pix_key, bank_name, payment_id, declaration_commissions, declaration_taxes, declaration_no_employment, reject_reason, invoice_url').eq('user_id', currentUser.id),
        supabase.from('users').select('id, name, email, role, cpf, gender, birth_date, phone, affiliate_code, manager_id, address, bank_account, password, must_reset_password, joined_at, auth_id, team_goal, marketing_opt_in, can_buy_marketing_kit, deleted_at')
      ]);

      let usersRes = rawUsersRes;
      if (usersRes.error && (usersRes.error.message?.includes('can_buy_marketing_kit') || usersRes.error.code === 'PGRST100')) {
        usersRes = await supabase.from('users').select('id, name, email, role, cpf, gender, birth_date, phone, affiliate_code, manager_id, address, bank_account, password, must_reset_password, joined_at, auth_id, team_goal, marketing_opt_in, deleted_at');
      }

      if (commissionsRes.data) {
        console.log(`[AffiliateLoad] ${commissionsRes.data.length} comissões carregadas para ${currentUser.role}.`);
        setCommissions(commissionsRes.data.map((c: any) => ({
          id: c.id,
          orderId: c.order_id,
          userId: c.user_id,
          amount: parseFloat(c.amount),
          grossAmount: c.gross_amount != null ? parseFloat(c.gross_amount) : undefined,
          platformFeeRetained: c.platform_fee_retained != null ? parseFloat(c.platform_fee_retained) : 0,
          type: c.type,
          status: c.status,
          releaseDate: c.release_date,
          paymentDate: c.payment_date
        })));
      }

      if (ordersRes.data) {
        setOrders(ordersRes.data.map((o: any) => ({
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
          shippingCost: o.shipping_cost ? parseFloat(o.shipping_cost) : 0,
          platform_commission: o.platform_commission ? parseFloat(o.platform_commission) : 0,
          discountApplied: o.discount_applied ? parseFloat(o.discount_applied) : undefined,
          couponCode: o.coupon_code,
          status: o.status === 'SHIPPED' ? OrderStatus.IN_TRANSIT : o.status,
          paymentMethod: o.payment_method,
          affiliateId: o.affiliate_id,
          managerId: o.manager_id,
          createdAt: o.created_at,
          campaignId: o.campaign_id,
          commissionCalculated: o.commission_calculated,
          trackingCode: o.tracking_code,
          carrier: o.carrier,
          estimatedDelivery: o.estimated_delivery,
          shippingAddress: o.shipping_address,
          shippingLabelUrl: o.shipping_label_url,
          labelId: o.superfrete_label_id,
          trackingHistory: o.tracking_history,
          paymentId: o.payment_id,
          paymentStatus: o.payment_status,
          paymentStatusDetail: o.payment_status_detail,
          customerName: o.customer_name,
          customerEmail: o.customer_email,
          payment_data: o.payment_data,
          installments: o.installments
        })));
      }

      if (withdrawalsRes.data) {
        setWithdrawalRequests(withdrawalsRes.data.map((w: any) => ({
          id: w.id,
          userId: w.user_id,
          amount: parseFloat(w.amount),
          status: w.status,
          pixKey: w.pix_key,
          bankName: w.bank_name,
          createdAt: w.created_at,
          processedAt: w.processed_at,
          invoiceUrl: w.invoice_url,
          declarationCommissions: w.declaration_commissions,
          declarationTaxes: w.declaration_taxes,
          declarationNoEmployment: w.declaration_no_employment
        })));
      }

      if (usersRes?.data) {
        const formattedUsers = usersRes.data.map((u: any) => formatUserData(u));
        setUsers(formattedUsers);
        if (currentUser) {
          const myFresh = formattedUsers.find((u: any) => u.id === currentUser.id);
          if (myFresh) {
            setCurrentUser(prev => prev ? { ...prev, ...myFresh } : myFresh);
          }
        }
      }
    } catch (err) {
      console.error('[AffiliateLoad] Erro ao recarregar dados:', err);
    }
  };

  // Trigger Admin Load
  useEffect(() => {
    if (isAdminRole(currentUser?.role)) {
      handleAdminLoad();
    } else if ([UserRole.AFFILIATE, UserRole.MANAGER].includes(currentUser?.role as UserRole)) {
      handleAffiliateLoad();
    }
  }, [currentUser?.id]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    // State clearing is handled by onAuthStateChange listener partially, 
    // but we can clear specific data here too to be safe/instant
    setUsers([]);
    setCommissions([]);
    setWithdrawalRequests([]);
    setCart([]);
    localStorage.removeItem('sb2b_cart');
    localStorage.removeItem('sb2b_user_session');
    localStorage.removeItem('sb2b_current_view');
    // Limpar flag de carregamento do carrinho para permitir recarga no próximo login
    Object.keys(sessionStorage).forEach(key => {
      if (key.startsWith('cart_loaded_')) sessionStorage.removeItem(key);
    });
    hasLoadedDeferredRef.current = false;
    setView('home-comercial');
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
        onClearAffiliate={handleClearAffiliate}
        logo={customization.logo || tenant?.logo_url || ''}
        brandName={tenant?.name}
        categories={categories}
        onSelectCategory={handleSelectCategory}
        currentView={view}
        onOpenCart={() => setIsCartDrawerOpen(true)}
      />

      {currentUser?.role === UserRole.SUPER_ADMIN && view !== 'super-admin' && tenant && (
        <div className="bg-[#0f172a] text-slate-200 px-4 py-1.5 text-xs border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" />
            <span className="font-bold text-slate-400">Super Admin — Tenant ativo:</span>
            <strong className="text-white">{tenant.name}</strong>
            <code className="text-[11px] bg-white/10 px-1.5 py-0.5 rounded text-emerald-300">{tenant.slug}</code>
          </div>
          <button
            onClick={() => { setView('super-admin'); window.scrollTo(0, 0); }}
            className="text-[11px] font-black uppercase tracking-wider text-emerald-400 hover:text-emerald-300 underline"
          >
            Voltar para Gestão de Clientes
          </button>
        </div>
      )}

      <CartDrawer
        isOpen={isCartDrawerOpen}
        onClose={() => setIsCartDrawerOpen(false)}
        cart={cart}
        onUpdateQty={handleUpdateCartQty}
        onRemove={handleRemoveFromCart}
        onCheckout={() => {
          trackEvent('checkout_start');
          setIsCartDrawerOpen(false);
          setView('checkout');
          window.scrollTo(0, 0);
        }}
        affiliateCode={activeAffiliate?.affiliateCode || currentUser?.affiliateCode}
      />

      {globalAlert && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-[1000] w-full max-w-md px-4 pointer-events-none">
          <div className="pointer-events-auto shadow-2xl rounded-2xl">
            <Alert type={globalAlert.type} message={globalAlert.message} />
          </div>
        </div>
      )}

      {isSuspended && currentUser?.role !== UserRole.SUPER_ADMIN && view !== 'login' ? (
        <main className="flex-grow flex items-center justify-center bg-slate-50 px-4 py-20">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 text-red-600 flex items-center justify-center">
              <ShieldCheck size={28} />
            </div>
            <h1 className="text-xl font-black text-slate-900">Conta Temporariamente Suspensa</h1>
            <p className="text-sm text-slate-500">
              O acesso ao ambiente <strong>{tenant?.name}</strong> está suspenso no momento. Entre em contato com o suporte da plataforma para regularização.
            </p>
            <button
              onClick={() => setView('login')}
              className="text-xs font-bold text-slate-400 hover:text-slate-700 underline pt-2"
            >
              Acesso Administrativo
            </button>
          </div>
        </main>
      ) : isLoadingAuth ? (
        <div className="flex-grow flex flex-col items-center justify-center bg-white animate-pulse">
          {customization.logo && !customization.logo.includes('placeholder') && (
            <img src={customization.logo} alt="Carregando..." className="h-20 w-auto mb-6 opacity-30 grayscale" />
          )}
          <div className="w-12 h-12 border-4 border-slate-100 border-t-[#002b5c] rounded-full animate-spin"></div>
        </div>
      ) : (
        <main className={`${(view === 'store' || view === 'admin' || view === 'home-comercial' || view === 'about') ? 'w-full' : 'container mx-auto px-4'} ${view === 'admin' ? 'pt-1' : 'pt-8'} ${(view === 'store' || view === 'home-comercial') ? 'pb-0' : 'pb-8'} transition-all duration-300 flex-grow relative`}>
          {/* Só mostramos o spinner de bloqueio total se NÃO tivermos um usuário carregado ou se for o primeiro carregamento */}
          {isCheckingContract && !currentUser ? (
            <div className="flex flex-col items-center justify-center min-h-[60vh]">
              <div className="w-12 h-12 border-4 border-slate-100 border-t-blue-600 rounded-full animate-spin"></div>
              <p className="mt-4 text-slate-500 font-medium">Autenticando segurança...</p>
            </div>
          ) : mustAcceptContract && activeContract ? (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-10">
              <div className="w-20 h-20 bg-blue-50 text-blue-600 rounded-3xl flex items-center justify-center mb-6 animate-bounce">
                <ShieldCheck size={40} />
              </div>
              <h2 className="text-2xl font-black text-slate-900 mb-2 uppercase tracking-tight">Assinatura Obrigatória</h2>
              <p className="text-slate-500 max-w-md mx-auto font-medium leading-relaxed">
                Detectamos uma atualização nos termos de parceria. Para sua segurança e conformidade, é necessário ler e aceitar o novo contrato antes de prosseguir.
              </p>
            </div>
          ) : (
            <Suspense fallback={<div className="flex flex-col items-center justify-center min-h-[60vh]"><div className="w-12 h-12 border-4 border-slate-100 border-t-blue-600 rounded-full animate-spin"></div><p className="mt-4 text-slate-500 font-medium">Carregando tela...</p></div>}>
            <>
              {view === 'login' && (
            <LoginView
              forceReset={forcePasswordReset}
              onResetStart={() => { isResettingPasswordRef.current = true; }}
              onResetComplete={() => {
                isResettingPasswordRef.current = false;
                setForcePasswordReset(false);
              }}
              onLogin={handleLoginProcess}
              onLookupUser={async (email) => {
                const cleanEmail = (email || '').trim().toLowerCase();
                console.log('[Auth] onLookupUser executando para:', cleanEmail);
                try {
                  let { data, error } = await supabase
                    .from('users')
                    .select('id, name, email, role, cpf, gender, birth_date, phone, affiliate_code, manager_id, address, bank_account, password, must_reset_password, joined_at, auth_id, team_goal, marketing_opt_in, can_buy_marketing_kit, deleted_at')
                    .ilike('email', cleanEmail)
                    .limit(1);

                  if (error && (error.message?.includes('can_buy_marketing_kit') || error.code === 'PGRST100' || error.details?.includes('can_buy_marketing_kit'))) {
                    console.warn('[Auth] Coluna can_buy_marketing_kit não encontrada. Executando fallback...');
                    const fallback = await supabase
                      .from('users')
                      .select('id, name, email, role, cpf, gender, birth_date, phone, affiliate_code, manager_id, address, bank_account, password, must_reset_password, joined_at, auth_id, team_goal, marketing_opt_in, deleted_at')
                      .ilike('email', cleanEmail)
                      .limit(1);
                    data = fallback.data;
                    error = fallback.error;
                  }

                  if (error) {
                    console.error('[Auth] Erro no onLookupUser query:', error.message);
                    return null;
                  }
                  if (data && data.length > 0) {
                    console.log('[Auth] Usuário encontrado via email query direto.');
                    return formatUserData(data[0]);
                  }
                  console.warn('[Auth] Nenhum usuário encontrado para este email.');
                  return null;
                } catch (e) {
                  console.error('[Auth] Exceção no onLookupUser:', e);
                  return null;
                }
              }}
              onRegister={async (u) => {
                const cleanEmail = (u.email || '').trim().toLowerCase();
                console.log('[App] Recebido comando onRegister para:', cleanEmail);
                console.log('[App] Debug Payload -> CPF:', u.cpf, 'Phone:', u.phone);
                try {
                  console.log('[App] Executando sincronização de perfil no Supabase...');

                  let finalUserId = u.id;
                  // 1. Verificar se o registro já foi criado pelo trigger do Supabase
                  const { data: existingUser } = await supabase
                    .from('users')
                    .select('id')
                    .eq('auth_id', u.auth_id)
                    .maybeSingle();

                  if (existingUser) {
                    finalUserId = existingUser.id;
                    console.log('[App] Perfil já criado pelo trigger. Atualizando ID:', finalUserId);
                    const { error: updateError } = await supabase
                      .from('users')
                      .update({
                        name: u.name,
                        email: cleanEmail,
                        role: u.role,
                        cpf: u.cpf || null,
                        rg: u.rg || null,
                        gender: u.gender || null,
                        birth_date: u.birthDate || null,
                        phone: u.phone || null,
                        affiliate_code: u.affiliateCode || null,
                        address: u.address,
                        bank_account: u.bankAccount,
                        must_reset_password: u.mustResetPassword,
                        marketing_opt_in: u.marketing_opt_in
                      })
                      .eq('id', existingUser.id);

                    if (updateError) {
                      console.warn('[App] Aviso ao atualizar dados complementares:', updateError.message);
                    }
                  } else {
                    // 2. Se o trigger não criou, fazer upsert
                    const { error } = await supabase.from('users').upsert({
                      id: u.id,
                      auth_id: u.auth_id,
                      tenant_id: tenantId,
                      name: u.name,
                      email: cleanEmail,
                      role: u.role,
                      cpf: u.cpf || null,
                      rg: u.rg || null,
                      gender: u.gender || null,
                      birth_date: u.birthDate || null,
                      phone: u.phone || null,
                      affiliate_code: u.affiliateCode || null,
                      address: u.address,
                      bank_account: u.bankAccount,
                      must_reset_password: u.mustResetPassword,
                      marketing_opt_in: u.marketing_opt_in,
                      joined_at: u.joinedAt
                    }, { onConflict: 'tenant_id,email' });

                    if (error) {
                      console.error('[App] Erro no INSERT/UPSERT:', error);
                      if (error.code === '23505') {
                        const isCpf = error.message.includes('users_cpf_key') || error.message.includes('cpf');
                        showGlobalAlert('error', isCpf ? 'Este CPF já está cadastrado!' : 'Este E-mail já está cadastrado!');
                        return;
                      }
                    }
                  }

                  const userToSet = { ...u, id: finalUserId, email: cleanEmail };
                  setCurrentUser(userToSet);
                  localStorage.setItem('sb2b_user_session', JSON.stringify({ id: finalUserId, role: u.role }));

                  if (redirectAfterLogin) {
                    setView(redirectAfterLogin);
                    setRedirectAfterLogin(null);
                  } else {
                    setView('store');
                  }
                } catch (err) {
                  console.error('Erro ao registrar usuário:', err);
                  showGlobalAlert('error', 'Erro ao salvar seus dados. Tente novamente.');
                }
              }}
            />
          )}

          {view === 'store' && (
            isCatalogLoading ? (
              <div className="flex-grow flex flex-col items-center justify-center py-20 bg-white min-h-[60vh]">
                <div className="w-12 h-12 border-4 border-slate-100 border-t-blue-600 rounded-full animate-spin"></div>
                <p className="mt-4 text-slate-500 font-medium">Carregando catálogo...</p>
              </div>
            ) : (
              <StoreView
                products={productsWithDiscounts}
                categories={categories}
                testimonials={testimonials}
                onAddToCart={(p) => handleAddToCart(p, 1, (p as any).selectedVariation, (p as any).selectedSize)}
                onCheckout={() => { 
                  if (!currentUser) {
                    setRedirectAfterLogin('checkout');
                    setView('login');
                  } else {
                    setView('checkout'); 
                  }
                  window.scrollTo(0, 0); 
                }}
                banners={customization.banners}
                selectedCategoryId={selectedStoreCategory}
                onSelectCategory={setSelectedStoreCategory}
                footerImageUrl={customization.footerImageUrl}
                onProductClick={(p) => {
                  setSelectedProduct(p);
                  setInitialProductSize(undefined); // Reset size when clicking from store
                  setView('product-detail');
                  window.scrollTo(0, 0);
                }}
              />
            )
          )}

          {view === 'product-detail' && activeProductForDetail && (
            <Suspense fallback={
              <div className="flex-grow flex flex-col items-center justify-center py-20 bg-white">
                <div className="w-12 h-12 border-4 border-slate-100 border-t-[#002b5c] rounded-full animate-spin"></div>
                <p className="mt-4 text-xs font-black uppercase text-slate-400 tracking-widest">Carregando Detalhes...</p>
              </div>
            }>
              <div className="bg-white min-h-[80vh] py-6 rounded-3xl border border-slate-100 shadow-sm px-6">
                <ProductDetailView
                  product={activeProductForDetail}
                  categoryName={categories.find(c => c.id === activeProductForDetail.categoryId)?.name}
                  onAddToCart={handleAddToCart}
                  onBack={() => {
                    setView('store');
                    window.scrollTo(0, 0);
                  }}
                  currentUser={currentUser}
                  testimonials={testimonials}
                  onAddTestimonial={handleAddTestimonial}
                  initialSize={initialProductSize}
                />
              </div>
            </Suspense>
          )}

          {view === 'home-comercial' && (
            <Suspense fallback={
              <div className="flex-grow flex flex-col items-center justify-center py-20 bg-white min-h-[60vh]">
                <div className="w-12 h-12 border-4 border-slate-100 border-t-blue-600 rounded-full animate-spin"></div>
                <p className="mt-4 text-slate-500 font-medium">Carregando conteúdo...</p>
              </div>
            }>
              {homeComercialConfig === null ? (
                <div className="flex-grow flex flex-col items-center justify-center py-20 bg-white min-h-[60vh]">
                  <div className="w-12 h-12 border-4 border-slate-100 border-t-blue-600 rounded-full animate-spin"></div>
                  <p className="mt-4 text-slate-500 font-medium">Carregando conteúdo...</p>
                </div>
              ) : (
                <HomeComercialView
                  products={productsWithDiscounts}
                  categories={categories}
                  testimonials={testimonials}
                  onAddToCart={(p) => handleAddToCart(p, 1, (p as any).selectedVariation, (p as any).selectedSize)}
                  onCheckout={() => { 
                    if (!currentUser) {
                      setRedirectAfterLogin('checkout');
                      setView('login');
                    } else {
                      setView('checkout'); 
                    }
                    window.scrollTo(0, 0); 
                  }}
                  onNavigate={(v, categoryId?) => {
                    if (v === 'store' && categoryId) {
                      setSelectedStoreCategory(categoryId);
                    } else if (v === 'store') {
                      setSelectedStoreCategory(null);
                    }
                    setView(v);
                    window.scrollTo(0, 0);
                  }}
                  config={homeComercialConfig === "default" ? undefined : homeComercialConfig}
                />
              )}
            </Suspense>
          )}

          {view === 'about' && (
            <AboutView onBack={() => { setView('store'); window.scrollTo(0, 0); }} />
          )}

          {view === 'contact' && (
            <ContactView onBack={() => { setView('store'); window.scrollTo(0, 0); }} />
          )}

          {view === 'security' && (
            <SecurityView onBack={() => { setView('store'); window.scrollTo(0, 0); }} />
          )}

          {view === 'payment' && (
            <PaymentView onBack={() => { setView('store'); window.scrollTo(0, 0); }} />
          )}

          {view === 'shipping' && (
            <ShippingView onBack={() => { setView('store'); window.scrollTo(0, 0); }} />
          )}

          {view === 'returns' && (
            <ReturnsView onBack={() => { setView('store'); window.scrollTo(0, 0); }} />
          )}

          {view === 'pre-cadastro' && (
            <PreCadastroView
              referredManager={referredManager}
              isValidLink={isValidManagerLink}
              isLoadingValidation={isValidatingManager}
              inviteToken={inviteToken}
              inviteTokenError={inviteTokenError}
              usedByEmail={usedByEmail}
              onBack={() => { setView('store'); window.scrollTo(0, 0); }}
              logisticsConfig={logisticsConfig}
              paymentConfig={paymentConfig}
              additionalShippingDays={rules.ADDITIONAL_SHIPPING_DAYS ?? 2}
            />
          )}



          {view === 'checkout' && (
            <CheckoutView
              cart={cart}
              coupons={coupons}
              currentUser={currentUser}
              onRemove={handleRemoveFromCart}
              onUpdateQty={handleUpdateCartQty}
              onToggleSelect={handleToggleCartItemSelection}
              onToggleSelectAll={(selected) => setCart(prev => prev.map(i => ({ ...i, selected })))}
              activeAffiliate={activeAffiliate}
              onPlaceOrder={handlePlaceOrder}
              onCheckoutSuccess={(shouldRedirect = true, tab?: string) => {
                trackEvent('payment_success');
                setCart(prev => prev.filter(i => i.selected === false));
                if (shouldRedirect) {
                  if (tab === 'orders') {
                    setDashboardInitialTab('pedidos');
                  }
                  setView(currentUser ? 'customer-dashboard' : 'store');
                  window.scrollTo(0, 0);
                }
              }}
              onRequireLogin={() => {
                setRedirectAfterLogin('checkout');
                setView('login');
              }}
              onBack={() => { setView('store'); window.scrollTo(0, 0); }}
              originAddress={{ zipCode: logisticsConfig.originZipCode } as any}
              superFreteToken={logisticsConfig.superFreteToken}
              isSandbox={logisticsConfig.isSandbox}
              paymentConfig={paymentConfig}
              products={products}
              commissions={commissions}
              withdrawalRequests={withdrawalRequests}
              additionalShippingDays={rules.ADDITIONAL_SHIPPING_DAYS ?? 2}
            />
          )}

          {view === 'customer-dashboard' && currentUser && (
            <Suspense fallback={<div className="flex items-center justify-center min-h-screen"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div></div>}>
              <CustomerDashboardView
                user={currentUser}
                orders={orders.filter(o => o.customerId === currentUser.id)}
                products={productsWithDiscounts}
                onUpdateProfile={handleUpdateUser}
                onGoToStore={() => { setView('store'); window.scrollTo(0, 0); }}
                onUpdateOrder={handleUpdateOrder}
                logisticsConfig={logisticsConfig}
                paymentConfig={paymentConfig}
                onSubmitTestimonial={handleAddTestimonial}
                initialTab={dashboardInitialTab}
              />
            </Suspense>
          )}

          {view === 'deactivated-dashboard' && currentUser && (
            <Suspense fallback={<div className="flex items-center justify-center min-h-screen"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div></div>}>
              <DeactivatedDashboardView
                user={currentUser}
                commissions={commissions}
                withdrawalRequests={withdrawalRequests}
                onWithdrawalRequest={handleWithdrawalRequest}
                onLogout={async () => { await supabase.auth.signOut(); setCurrentUser(null); setView('home-comercial'); }}
                rules={rules}
              />
            </Suspense>
          )}

          {view === 'dashboard' && currentUser && ([UserRole.AFFILIATE, UserRole.MANAGER].includes(currentUser.role as UserRole) || currentUser.role === UserRole.ADMIN) && (() => {
            // --- CAMADA 1 DE SEGURANÇA: filtrar dados antes de expor ao painel do afiliado/gestor ---

            // Função auxiliar de hierarquia (downline check)
            const isInDownline = (affiliateId: string | undefined, leaderId: string): boolean => {
              if (!affiliateId) return false;
              if (affiliateId === leaderId) return true;
              const node = users.find(u => u.id === affiliateId);
              if (!node || !node.managerId) return false;
              return isInDownline(node.managerId, leaderId);
            };

            // Pedidos visíveis: próprios (como cliente) + sua rede (como afiliado/gestor) + sem dados sensíveis de clientes
            const dashboardOrders = currentUser.role === UserRole.ADMIN
              ? orders
              : orders.filter(o =>
                  o.customerId === currentUser.id ||           // compras pessoais
                  o.affiliateId === currentUser.id ||          // suas vendas diretas
                  isInDownline(o.affiliateId, currentUser.id)  // vendas da equipe
                ).map(o => ({
                  ...o,
                  // Remover dados sensíveis de clientes de outros usuários
                  customerEmail: o.customerId === currentUser.id ? o.customerEmail : undefined,
                  shippingAddress: o.customerId === currentUser.id ? o.shippingAddress : undefined,
                }));

            // Comissões visíveis: apenas as próprias
            const dashboardCommissions = currentUser.role === UserRole.ADMIN
              ? commissions
              : commissions.filter(c => c.userId === currentUser.id);

            // Saques visíveis: apenas os próprios
            const dashboardWithdrawals = currentUser.role === UserRole.ADMIN
              ? withdrawalRequests
              : withdrawalRequests.filter(w => w.userId === currentUser.id);

            // allUsers: apenas campos de navegação hierárquica (sem dados pessoais sensíveis)
            const dashboardUsers = currentUser.role === UserRole.ADMIN
              ? users
              : users.map(u => ({
                  id: u.id,
                  name: u.name,
                  role: u.role,
                  managerId: u.managerId,
                  affiliateCode: u.affiliateCode,
                  teamGoal: u.teamGoal,
                  deletedAt: u.deletedAt,
                  createdAt: u.createdAt,
                  // Dados pessoais só do próprio usuário
                  cpf: u.id === currentUser.id ? u.cpf : undefined,
                  phone: u.id === currentUser.id ? u.phone : undefined,
                  email: u.id === currentUser.id ? u.email : undefined,
                  address: u.id === currentUser.id ? u.address : undefined,
                  bankAccount: u.id === currentUser.id ? u.bankAccount : undefined,
                } as any));

            // Retorna toda a rede descendente recursivamente limitando até a 4ª geração
            const getFullDownline = (uid: string, visited = new Set<string>(), depth: number = 1): User[] => {
              if (visited.has(uid) || depth > 4) return []; // proteção contra referência circular e limite de nível
              visited.add(uid);
              const direct = users.filter(u => u.managerId === uid && !u.deletedAt);
              return direct.flatMap(u => [u, ...getFullDownline(u.id, visited, depth + 1)]);
            };
            const fullTeam = getFullDownline(currentUser.id);

            return (
              <Suspense fallback={<div className="flex items-center justify-center min-h-screen"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div></div>}>
                <DashboardView
                  user={currentUser}
                  orders={dashboardOrders}
                  commissions={dashboardCommissions}
                  allUsers={dashboardUsers}
                  onUpdateProfile={handleUpdateUser}
                  onRequestAffiliate={handleRequestAffiliate}
                  onWithdrawalRequest={handleWithdrawalRequest}
                  withdrawalRequests={dashboardWithdrawals}
                  team={fullTeam}
                  tiers={tiers}
                  rules={rules}
                  onDeleteUser={handleDeleteUser}
                  products={productsWithDiscounts}
                  categories={categories}
                  onUpdateOrder={handleUpdateOrder}
                  logisticsConfig={logisticsConfig}
                  paymentConfig={paymentConfig}
                  onSubmitTestimonial={handleAddTestimonial}
                  onAddToCart={handleAddToCart}

                  onGoToStore={() => { setView('store'); window.scrollTo(0, 0); }}
                />
              </Suspense>
            );
          })()}

          {view === 'super-admin' && currentUser?.role === UserRole.SUPER_ADMIN && (
            <Suspense fallback={<div className="flex items-center justify-center min-h-screen"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#002b5c]"></div></div>}>
              <SuperAdminTenantsView />
            </Suspense>
          )}

          {view === 'admin' && isAdminRole(currentUser?.role) && (
            <Suspense fallback={<div className="flex items-center justify-center min-h-screen"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div></div>}>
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
                campaigns={campaigns}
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
                onOrderAffiliateAssigned={(orderId, affiliateId, managerId, newComms) => {
                  setOrders(prev =>
                    prev.map(o =>
                      o.id === orderId
                        ? { ...o, affiliateId, managerId, commissionCalculated: Boolean(newComms && newComms.length > 0) }
                        : o
                    )
                  );
                  if (newComms && newComms.length > 0) {
                    setCommissions(prev => {
                      const existingIds = new Set(prev.map(c => c.id));
                      const merged = [...prev, ...newComms.filter(c => !existingIds.has(c.id))];
                      return merged;
                    });
                  }
                }}
                totalOrdersCount={totalOrdersCount}
                isLoadingOrdersPage={isLoadingOrdersPage}
                onLoadOrdersPage={loadOrdersPage}
                onLoadAllOrders={loadAllOrders}
                onLoadUsers={loadUsers}
                onDeleteUser={handleDeleteUser}
                blingConfig={blingConfig}
                onUpdateBlingConfig={handleUpdateBlingConfig}
                blingQueue={blingQueue}
                onRefreshBlingQueue={handleRefreshBlingQueue}
                onReprocessBlingOrder={handleReprocessBlingOrder}
                onForceSyncBling={handleForceSyncBling}
                currentUser={currentUser}
                onWithdrawalRequest={handleWithdrawalRequest}
                onRefreshProducts={handleReloadProducts}
              />
            </Suspense>
          )}
            </>
            </Suspense>
          )}
        </main>
      )}

      <Footer
        onViewChange={(v) => { setView(v); window.scrollTo(0, 0); }}
        logo={customization.logo || tenant?.logo_url || ''}
        brandName={tenant?.name}
      />

      <CookieBanner
        onAccept={() => console.log('Cookies accepted')}
        onViewPrivacy={() => { setView('security'); window.scrollTo(0, 0); }}
      />

      {mustAcceptContract && activeContract && (
        <ContractModal
          contract={activeContract}
          onAccept={handleAcceptContract}
          isMandatory={true}
        />
      )}
    </div>
  );
};

export default App;



