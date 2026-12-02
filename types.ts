export enum UserRole {
  CUSTOMER = 'CUSTOMER',
  AFFILIATE = 'AFFILIATE',
  MANAGER = 'MANAGER',
  ADMIN = 'ADMIN',
  SUPER_ADMIN = 'SUPER_ADMIN'
}

export const ROLE_LABELS: Record<string, string> = {
  [UserRole.CUSTOMER]: 'Cliente',
  [UserRole.AFFILIATE]: 'Afiliado',
  [UserRole.MANAGER]: 'Gestor',
  [UserRole.ADMIN]: 'Administrador',
  [UserRole.SUPER_ADMIN]: 'Super Admin',
};

export type TenantStatus = 'ACTIVE' | 'TRIAL' | 'SUSPENDED' | 'CANCELLED';

export type TenantBillingModel = 'PERCENT_SALES' | 'COMMISSION_RETENTION' | 'HYBRID';

export interface TenantModules {
  affiliates: boolean;
  bling: boolean;
  whatsapp: boolean;
  mercadopago: boolean;
  superfrete: boolean;
  campaigns: boolean;
  contracts: boolean;
}

export interface Tenant {
  id: string;
  name: string;
  legal_name?: string | null;
  cnpj?: string | null;
  slug: string;
  custom_domain?: string | null;
  logo_url?: string | null;
  owner_name?: string | null;
  owner_email?: string | null;
  owner_phone?: string | null;
  status: TenantStatus;
  platform_fee_percent?: number;
  billing_model?: TenantBillingModel;
  monthly_commission_fee_amount?: number;
  database_cost_amount?: number;
  billing_cycle_day?: number;
  next_due_date?: string | null;
  notes?: string | null;
  enabled_modules: TenantModules;
  is_default: boolean;
  created_at?: string;
}

export interface TenantOverview extends Tenant {
  platform_fee_percent: number;
  billing_model: TenantBillingModel;
  monthly_commission_fee_amount: number;
  database_cost_amount: number;
  users_count: number;
  products_count: number;
  orders_count: number;
  paid_orders_count: number;
  gmv_total: number;
  platform_fee_due: number;
  platform_fee_pending: number;
  platform_fee_available: number;
  platform_retention_due: number;
  platform_retention_pending: number;
  platform_retention_available: number;
  retained_partners_count: number;
  total_platform_due: number;
  next_billing_available_total: number;
  open_billing_withdrawals_count: number;
  open_billing_withdrawals_total: number;
}

export const getRoleDisplayName = (role?: UserRole | string | null): string => {
  if (!role) return 'Cliente';
  return ROLE_LABELS[role] || role;
};

export enum OrderStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  LABEL_GENERATED = 'LABEL_GENERATED',
  PRINT_LABEL = 'PRINT_LABEL',
  IN_TRANSIT = 'IN_TRANSIT',
  DELIVERED = 'DELIVERED',
  CANCELLED = 'CANCELLED',
  REFUNDED = 'REFUNDED'
}

export enum PaymentMethod {
  PIX = 'PIX',
  CARD = 'CARD',
  BOLETO = 'BOLETO',
  MERCADO_PAGO = 'MERCADO_PAGO',
  COMMISSION_BALANCE = 'COMMISSION_BALANCE',
  CARD_PIX = 'CARD_PIX',
  CARD_CARD = 'CARD_CARD'
}

export interface LogisticsConfig {
  superFreteToken: string;
  originZipCode: string;
  enabled: boolean;
  isSandbox?: boolean;
}

export interface PaymentConfig {
  mercadopagoAccessToken: string;
  mercadopagoPublicKey: string;
  mercadopagoWebhookSecret?: string;
  mercadopagoEnabled: boolean;
  directPixKey?: string;
}

export interface BlingConfig {
  clientId: string;
  clientSecret: string;
  accessToken?: string;
  refreshToken?: string;
  expiresIn?: number;
  tokenUpdatedAt?: string;
  enabled: boolean;
  paymentMapping?: {
    pixId?: number;
    cardId?: number;
    boletoId?: number;
  };
  stockLastSyncedAt?: string;
  stockSyncSummary?: {
    skusChecked: number;
    productsUpdated: number;
    unchanged: number;
    notFoundInBling: number;
  };
}

export interface BlingOrderQueue {
  id: string;
  orderId: string;
  status: 'pending' | 'success' | 'error';
  blingOrderId?: string;
  attempts: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryVideo {
  id: string;
  url: string;
  title: string;
  description?: string;
}

export interface SubCategory {
  id: string;
  name: string;
  order?: number;
  affiliateDiscountPercentage?: number;
}

export interface Category {
  id: string;
  name: string;
  iconName: string;
  description?: string;
  bannerUrl?: string;
  bannerUrlMobile?: string;
  infoImageUrl?: string;
  infoImageUrlMobile?: string;
  subCategories?: SubCategory[];
  videos?: CategoryVideo[];
  affiliateDiscountPercentage?: number;
  isFeatured?: boolean;
  featuredOrder?: number;
  is_enabled?: boolean;
}

export type ProductType = 'SIMPLE' | 'VARIABLE' | 'KIT' | 'DIGITAL' | 'SERVICE';

export interface ProductAttribute {
  key: string;
  value: string;
}

export interface WholesaleTier {
  minQty: number;
  price: number;
}

export interface KitItem {
  productId: string;
  quantity: number;
}

export interface Product {
  id: string;
  productType?: ProductType;
  brand?: string;
  gtinEan?: string;
  shortDescription?: string;
  tags?: string[];
  variationLabels?: string[];
  attributes?: ProductAttribute[];
  customBadge?: string;
  compareAtPrice?: number;
  costPrice?: number;
  commissionable?: boolean;
  customCommissionPercent?: number;
  cest?: string;
  originCode?: number;
  unitOfMeasure?: string;
  minOrderQty?: number;
  maxOrderQty?: number;
  wholesaleTiers?: WholesaleTier[];
  trackStock?: boolean;
  allowBackorder?: boolean;
  minStockAlert?: number;
  handlingDays?: number;
  requiresShipping?: boolean;
  freeShipping?: boolean;
  digitalFileUrl?: string;
  kitItems?: KitItem[];
  videoUrl?: string;
  slug?: string;
  seoTitle?: string;
  seoDescription?: string;
  isFeatured?: boolean;
  displayOrder?: number;
  sku?: string;
  ncm?: string;
  cfop?: string;
  cstCsosn?: string;
  name: string;
  description: string;
  price: number;
  images: string[];
  categoryId: string;
  discountPrice?: number;
  originalPrice?: number;
  originalSizePrices?: number[];
  subCategoryId?: string;
  stock: number;
  variations?: string[];
  sizes?: string[];
  sizePrices?: number[];
  weight?: number; // em kg
  width?: number;  // em cm
  height?: number; // em cm
  length?: number; // em cm
  variationDimensions?: {
    [key: string]: {
      weight: number;
      height: number;
      width: number;
      length: number;
    }
  };
  variationSkus?: {
    [key: string]: string;
  };
  usageInstructions?: string;
  importantInfo?: string;
  includedItems?: string;
  variationImages?: {
    [key: string]: string;
  };
  variationStock?: {
    [key: string]: number;
  };
  fragranceIcon?: string;
  is_enabled?: boolean;
  showFragrance?: boolean;
  isMarketingKit?: boolean;
  isOneTimePurchase?: boolean;
  isAdhesionKit?: boolean;
}

export interface UserAddress {
  street: string;
  number: string;
  complement?: string;
  zipCode: string;
  neighborhood: string;
  city: string;
  state: string;
}

export interface TrackingEvent {
  status: string;
  location: string;
  date: string;
  description: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  auth_id?: string;
  tenantId?: string;
  password?: string;
  mustResetPassword?: boolean;
  role: UserRole;
  managerId?: string;
  affiliateCode?: string;
  joinedAt: string;
  cpf?: string;
  rg?: string;
  gender?: string;
  birthDate?: string;
  phone?: string;
  address?: UserAddress;
  teamGoal?: number;
  bankAccount?: {
    bankName: string;
    agency: string;
    account: string;
    pixKey: string;
  };
  marketing_opt_in?: boolean;
  can_buy_marketing_kit?: boolean;
  deletedAt?: string;
}

export interface UserCard {
  id: string;
  userId: string;
  lastFour: string;
  brand: string;
  expiry?: string;
  holderName: string;
  cardNumber: string;
  createdAt: string;
}

export interface AffiliateRequest {
  id: string;
  managerId: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'PENDING_PAYMENT';
  data: Partial<User>;
  createdAt: string;
}

export interface PlatformBillingBreakdown {
  referenceMonth?: string;
  dueDate?: string;
  salesFeeAvailable?: number;
  salesFeePendingSnapshot?: number;
  retentionFeeAvailable?: number;
  databaseCost?: number;
  ordersCount?: number;
  retentionsCount?: number;
  beneficiaryName?: string;
  agency?: string;
  account?: string;
}

export interface WithdrawalRequest {
  id: string;
  userId: string;
  amount: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  pixKey: string;
  bankName?: string;
  createdAt: string;
  processedAt?: string;
  paymentId?: string;
  declarationCommissions: boolean;
  declarationTaxes: boolean;
  declarationNoEmployment: boolean;
  rejectReason?: string;
  invoiceUrl?: string;
  isPlatformBilling?: boolean;
  platformBillingId?: string;
  billingDueDate?: string;
  billingBreakdown?: PlatformBillingBreakdown;
}

export interface Order {
  id: string;
  customerId: string;
  items: Array<{
    productId: string;
    quantity: number;
    price: number;
    selectedVariation?: string;
    selectedSize?: string;
  }>;
  total: number;
  shippingCost?: number;
  discountApplied?: number;
  couponCode?: string;
  earnedGift?: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  affiliateId?: string;
  managerId?: string;
  createdAt: string;
  commissionCalculated?: boolean;
  trackingCode?: string;
  carrier?: string;
  estimatedDelivery?: string;
  campaignId?: string;
  shippingAddress?: UserAddress;
  shippingLabelUrl?: string;
  labelId?: string; // ID da etiqueta no Super Frete
  shippingLabels?: Array<{ labelId: string; labelUrl?: string; trackingCode?: string; carrier?: string; volumeIndex?: number; totalVolumes?: number; weight?: number; }>;
  shippingServiceId?: number; // ID do serviÃ§o de frete no Super Frete
  trackingHistory?: TrackingEvent[];
  paymentId?: string;
  paymentStatus?: string;
  paymentStatusDetail?: string;
  customerEmail?: string;
  customerName?: string;
  invoiceUrl?: string;
  invoiceXmlUrl?: string;
  invoiceNumber?: string;
  invoiceSeries?: string;
  invoiceKey?: string;
  invoiceBlingId?: string;
  invoiceIssuedAt?: string;
  installments?: number;
  payment_data?: any;
  platform_commission?: number;
}

export interface Coupon {
  id: string;
  code: string;
  type: 'PERCENT' | 'FIXED';
  value: number;
  minOrderValue?: number;
  expiryDate?: string;
  usageCount: number;
  isFreeShipping?: boolean;
  startDate?: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  isSingleUse?: boolean;
  isActive?: boolean;
  applicableProducts?: string[];
  applicableCategories?: string[];
  applicableSubcategories?: string[];
  maxUses?: number;
}

export interface CommissionTier {
  id: string;
  name: string;
  minSales: number;
  managerBonusPercentage: number; // Agora representa o bÃ´nus adicional para o gestor
}

export interface Commission {
  id: string;
  orderId: string;
  userId: string;
  amount: number;
  grossAmount?: number;
  platformFeeRetained?: number;
  type: 'DIRECT' | 'INDIRECT';
  status: 'PENDING' | 'RELEASED' | 'BLOCKED';
  releaseDate: string;
  paymentDate?: string;
}

export interface PlatformFeeProgressEntry {
  id: string;
  orderId: string;
  commissionType: 'DIRECT' | 'INDIRECT';
  grossAmount: number;
  retainedAmount: number;
  netAmount: number;
  createdAt: string;
}

export interface PlatformFeeProgress {
  enabled: boolean;
  billingModel?: TenantBillingModel;
  referenceMonth?: string;
  monthlyCap?: number;
  retainedThisMonth?: number;
  remainingThisMonth?: number;
  isCompleted?: boolean;
  entries?: PlatformFeeProgressEntry[];
}

export interface CartItem extends Product {
  quantity: number;
  selectedVariation?: string;
  selectedSize?: string;
  selected?: boolean;
}

export interface SiteCustomization {
  logo: string;
  banners: string[];
  primaryColor: string;
  secondaryColor: string;
  footerImageUrl?: string;
}

export interface Testimonial {
  id: string;
  name: string;
  role: string;
  content: string;
  rating: number;
  avatar?: string;
  status?: 'PENDING' | 'APPROVED' | 'REJECTED';
  userId?: string;
  productId?: string;
}

export interface PaymentResponse {
  success: boolean;
  status: 'approved' | 'pending' | 'rejected' | 'in_process';
  status_detail: string;
  payment_id: string;
  order_status: string;
  error?: string;
  details?: any;
}

// ==========================================
// Analytics & Events
// ==========================================
export type SiteEventType = 'product_click' | 'add_to_cart' | 'checkout_start' | 'payment_success';

export interface SiteEvent {
  id: string;
  eventType: SiteEventType;
  productId?: string;
  sessionId?: string;
  userId?: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface FunnelMetrics {
  period: string;
  productClicks: number;
  addToCart: number;
  checkoutStart: number;
  paymentSuccess: number;
  conversionClickToCart: number;    // %
  conversionCartToCheckout: number; // %
  conversionCheckoutToPayment: number; // %
  conversionTotal: number;          // %
}

// ==========================================
// Campaigns
// ==========================================
export type CampaignStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ENDED';

export interface CampaignPrize {
  position: number;
  description: string;
}

export interface CampaignValueTier {
  minValue: number;
  message: string;
  giftDescription: string;
}

export interface Campaign {
  id: string;
  name: string;
  objective: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  status: CampaignStatus;
  campaignType?: 'DEFAULT' | 'VALUE_TIERS' | 'BOGO';
  valueTiers?: CampaignValueTier[];
  buyQuantity?: number;
  getQuantity?: number;
  productIds: string[];
  couponId?: string;
  prizeDescription?: string;
  prizes?: CampaignPrize[];
  salesGoal?: number;
  revenueGoal?: number;
  salesAchieved: number;
  revenueAchieved: number;
  createdAt: string;
  updatedAt: string;
  discountPercentage?: number;
  targetDiscounts?: Record<string, number>;
  targetType?: 'CATEGORY' | 'SUBCATEGORY' | 'PRODUCT' | 'ALL';
  targetIds?: string[];
}

