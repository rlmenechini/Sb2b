-- ============================================================================
-- Full Clean Schema Migration (Structure Only - No Table Data)
-- Source (read-only): kvidtdqphevzxbpbkadq
-- Target:             ppnjfawmeayynawqodkv
-- Generated:          2026-12-01T03:40:08.925Z
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. EXTENSIONS
-- ----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "pg_cron" WITH SCHEMA "pg_catalog";
CREATE EXTENSION IF NOT EXISTS "pg_net" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";

-- ----------------------------------------------------------------------------
-- 2. CUSTOM TYPES / ENUMS
-- ----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public."commission_status" AS ENUM ('PENDING', 'RELEASED', 'BLOCKED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE public."commission_type" AS ENUM ('DIRECT', 'INDIRECT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE public."order_status" AS ENUM ('PENDING', 'APPROVED', 'CANCELLED', 'REFUNDED', 'LABEL_GENERATED', 'PRINT_LABEL', 'SHIPPED', 'DELIVERED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE public."payment_job_status" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE public."payment_method" AS ENUM ('PIX', 'CARD', 'BOLETO', 'MERCADO_PAGO', 'COMMISSION_BALANCE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE public."user_role" AS ENUM ('CUSTOMER', 'AFFILIATE', 'MANAGER', 'ADMIN', 'SUPERVISORA', 'EMBAIXADORA', 'DIRETORA_EXECUTIVA');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ----------------------------------------------------------------------------
-- 3. SEQUENCES
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public."home_comercial_versions_id_seq" AS bigint INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS public."logistics_config_id_seq" AS integer INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS public."order_items_id_seq" AS integer INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS public."site_customization_id_seq" AS integer INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1 NO CYCLE;

-- ----------------------------------------------------------------------------
-- 4. TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public."affiliate_requests" (
  "id" text NOT NULL,
  "manager_id" text NOT NULL,
  "status" text NOT NULL,
  "data" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public."app_settings" (
  "id" text DEFAULT 'default'::text NOT NULL,
  "rules" jsonb,
  "global_payment_days" integer
);

CREATE TABLE IF NOT EXISTS public."bling_config" (
  "id" text DEFAULT 'default'::text NOT NULL,
  "client_id" text,
  "client_secret" text,
  "access_token" text,
  "refresh_token" text,
  "expires_in" integer,
  "token_updated_at" timestamp with time zone,
  "enabled" boolean DEFAULT false,
  "updated_at" timestamp with time zone DEFAULT timezone('utc'::text, now()),
  "payment_mapping" jsonb
);

CREATE TABLE IF NOT EXISTS public."bling_order_queue" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "order_id" text NOT NULL,
  "status" text DEFAULT 'pending'::text NOT NULL,
  "bling_order_id" text,
  "attempts" integer DEFAULT 0,
  "last_error" text,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()),
  "updated_at" timestamp with time zone DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public."campaigns" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "objective" text,
  "start_date" timestamp with time zone NOT NULL,
  "end_date" timestamp with time zone NOT NULL,
  "status" text DEFAULT 'DRAFT'::text NOT NULL,
  "product_ids" text[] DEFAULT '{}'::text[],
  "coupon_id" uuid,
  "prize_description" text,
  "prizes" jsonb DEFAULT '[]'::jsonb,
  "campaign_type" text DEFAULT 'DEFAULT'::text,
  "value_tiers" jsonb DEFAULT '[]'::jsonb,
  "buy_quantity" integer DEFAULT 1,
  "get_quantity" integer DEFAULT 1,
  "sales_goal" numeric,
  "revenue_goal" numeric,
  "sales_achieved" numeric DEFAULT 0,
  "revenue_achieved" numeric DEFAULT 0,
  "discount_percentage" numeric,
  "target_type" text DEFAULT 'PRODUCT'::text,
  "target_ids" text[] DEFAULT '{}'::text[],
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now(),
  "target_discounts" jsonb DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS public."cart_items" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" text,
  "product_id" text,
  "quantity" integer DEFAULT 1 NOT NULL,
  "selected_variation" text,
  "selected_size" text,
  "selected" boolean DEFAULT true,
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public."categories" (
  "id" text NOT NULL,
  "name" text NOT NULL,
  "icon_name" text NOT NULL,
  "description" text,
  "sub_categories" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "affiliate_discount_percentage" numeric DEFAULT 0,
  "is_featured" boolean DEFAULT false,
  "featured_order" integer DEFAULT 0,
  "is_enabled" boolean DEFAULT true,
  "banner_url" text,
  "videos" jsonb,
  "info_image_url" text
);

CREATE TABLE IF NOT EXISTS public."commission_tiers" (
  "id" text NOT NULL,
  "name" text NOT NULL,
  "min_sales" numeric NOT NULL,
  "manager_bonus_percentage" numeric NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public."commissions" (
  "id" text NOT NULL,
  "order_id" text NOT NULL,
  "user_id" text NOT NULL,
  "amount" numeric NOT NULL,
  "type" commission_type NOT NULL,
  "status" commission_status DEFAULT 'PENDING'::commission_status NOT NULL,
  "release_date" timestamp with time zone NOT NULL,
  "payment_date" date,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public."contract_acceptances" (
  "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
  "user_id" text,
  "contract_id" uuid,
  "version" text NOT NULL,
  "content_hash" text NOT NULL,
  "accepted_at" timestamp with time zone DEFAULT now(),
  "ip_address" text,
  "user_agent" text,
  "metadata" jsonb DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS public."contracts" (
  "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
  "version" text NOT NULL,
  "content" text NOT NULL,
  "content_hash" text NOT NULL,
  "is_active" boolean DEFAULT false,
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now(),
  "target_role" user_role
);

CREATE TABLE IF NOT EXISTS public."coupons" (
  "id" text NOT NULL,
  "code" text NOT NULL,
  "type" text NOT NULL,
  "value" numeric NOT NULL,
  "min_order_value" numeric,
  "expiry_date" date,
  "usage_count" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "start_date" date,
  "end_date" date,
  "start_time" time without time zone,
  "end_time" time without time zone,
  "is_single_use" boolean DEFAULT false,
  "is_active" boolean DEFAULT true,
  "applicable_products" text[] DEFAULT '{}'::text[],
  "applicable_categories" text[] DEFAULT '{}'::text[],
  "applicable_subcategories" text[] DEFAULT '{}'::text[],
  "max_uses" integer,
  "is_free_shipping" boolean DEFAULT false
);
COMMENT ON TABLE public."coupons" IS 'Cupons de desconto para o sistema';
COMMENT ON COLUMN public."coupons"."start_date" IS 'Data de início em que o cupom passa a ser válido';
COMMENT ON COLUMN public."coupons"."end_date" IS 'Data limite em que o cupom expira';
COMMENT ON COLUMN public."coupons"."start_time" IS 'Hora do dia de início da vigência do cupom';
COMMENT ON COLUMN public."coupons"."end_time" IS 'Hora do dia do término da vigência do cupom';
COMMENT ON COLUMN public."coupons"."is_single_use" IS 'Define se o cupom deve ser inativado logo após o primeiro uso';
COMMENT ON COLUMN public."coupons"."is_active" IS 'Status atual do cupom (permitindo desativação manual ou automática)';
COMMENT ON COLUMN public."coupons"."applicable_products" IS 'Lista de IDs de produtos aos quais o cupom se aplica';
COMMENT ON COLUMN public."coupons"."applicable_categories" IS 'Lista de IDs de categorias às quais o cupom se aplica';
COMMENT ON COLUMN public."coupons"."applicable_subcategories" IS 'Lista de IDs de subcategorias às quais o cupom se aplica';
COMMENT ON COLUMN public."coupons"."max_uses" IS 'Quantidade máxima de utilizações permitidas para o cupom';

CREATE TABLE IF NOT EXISTS public."home_comercial_versions" (
  "id" bigint DEFAULT nextval('home_comercial_versions_id_seq'::regclass) NOT NULL,
  "name" character varying(255) NOT NULL,
  "config" jsonb NOT NULL,
  "is_active" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  "created_by" uuid
);

CREATE TABLE IF NOT EXISTS public."invitation_links" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "code" character varying(100) NOT NULL,
  "manager_id" text NOT NULL,
  "used" boolean DEFAULT false NOT NULL,
  "used_by_email" character varying(255),
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  "expires_at" timestamp with time zone
);

CREATE TABLE IF NOT EXISTS public."logistics_config" (
  "id" integer DEFAULT nextval('logistics_config_id_seq'::regclass) NOT NULL,
  "super_frete_token" text,
  "origin_zip_code" text NOT NULL,
  "enabled" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "super_frete_webhook_secret" text,
  "is_sandbox" boolean DEFAULT false,
  "tracking_webhook_enabled" boolean DEFAULT false
);

CREATE TABLE IF NOT EXISTS public."notification_rules" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "description" text DEFAULT ''::text,
  "enabled" boolean DEFAULT true,
  "trigger_type" text NOT NULL,
  "trigger_config" jsonb DEFAULT '{}'::jsonb,
  "target_roles" text[] DEFAULT ARRAY['AFILIADO'::text],
  "message_template" text DEFAULT ''::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public."order_items" (
  "id" integer DEFAULT nextval('order_items_id_seq'::regclass) NOT NULL,
  "order_id" text NOT NULL,
  "product_id" text NOT NULL,
  "quantity" integer NOT NULL,
  "price" numeric NOT NULL,
  "selected_variation" text,
  "selected_size" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public."orders" (
  "id" text NOT NULL,
  "customer_id" text,
  "total" numeric NOT NULL,
  "shipping_cost" numeric,
  "discount_applied" numeric,
  "coupon_code" text,
  "status" order_status DEFAULT 'PENDING'::order_status NOT NULL,
  "payment_method" payment_method NOT NULL,
  "affiliate_id" text,
  "manager_id" text,
  "commission_calculated" boolean DEFAULT false,
  "tracking_code" text,
  "carrier" text,
  "estimated_delivery" text,
  "shipping_address" jsonb,
  "shipping_label_url" text,
  "tracking_history" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "superfrete_label_id" text,
  "payment_id" text,
  "payment_status" text,
  "payment_status_detail" text,
  "customer_email" text,
  "customer_name" text,
  "shipping_service_id" integer,
  "invoice_url" text,
  "installments" integer DEFAULT 1,
  "payment_data" jsonb,
  "platform_commission" numeric DEFAULT 0,
  "campaign_id" uuid,
  "earned_gift" text,
  "stock_tracked" boolean DEFAULT true NOT NULL
);

CREATE TABLE IF NOT EXISTS public."payment_config" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "mercadopago_access_token" text,
  "mercadopago_public_key" text,
  "mercadopago_enabled" boolean DEFAULT false,
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now(),
  "direct_pix_key" text,
  "mercadopago_webhook_secret" text,
  "mercadopago_client_id" text,
  "mercadopago_client_secret" text
);

CREATE TABLE IF NOT EXISTS public."payment_queue" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "order_id" text NOT NULL,
  "idempotency_key" uuid DEFAULT gen_random_uuid() NOT NULL,
  "payload" jsonb NOT NULL,
  "status" payment_job_status DEFAULT 'PENDING'::payment_job_status,
  "retry_count" integer DEFAULT 0,
  "next_retry_at" timestamp with time zone DEFAULT now(),
  "error_log" text,
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public."performance_tracking" (
  "id" text DEFAULT ('pt_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  "user_id" text NOT NULL,
  "year" integer NOT NULL,
  "month" integer NOT NULL,
  "personal_sales" numeric DEFAULT 0,
  "personal_goal" numeric DEFAULT 0,
  "team_sales" numeric DEFAULT 0,
  "team_goal" numeric DEFAULT 0,
  "missed_personal" boolean DEFAULT false,
  "missed_team" boolean DEFAULT false,
  "consecutive_misses" integer DEFAULT 0,
  "flagged_at" timestamp with time zone,
  "resolved_at" timestamp with time zone,
  "resolved_by" text,
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public."products" (
  "id" text NOT NULL,
  "sku" text,
  "ncm" text,
  "cfop" text,
  "cst_csosn" text,
  "name" text NOT NULL,
  "description" text DEFAULT ''::text NOT NULL,
  "price" numeric NOT NULL,
  "images" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "category_id" text NOT NULL,
  "sub_category_id" text,
  "stock" integer DEFAULT 0 NOT NULL,
  "variations" jsonb,
  "sizes" jsonb,
  "size_prices" jsonb,
  "weight" numeric,
  "width" numeric,
  "height" numeric,
  "length" numeric,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "variation_dimensions" jsonb DEFAULT '{}'::jsonb,
  "variation_skus" jsonb,
  "usage_instructions" text,
  "important_info" text,
  "included_items" text,
  "is_enabled" boolean DEFAULT true,
  "variation_stock" jsonb DEFAULT '{}'::jsonb,
  "variation_images" jsonb,
  "fragrance_icon" text,
  "show_fragrance" boolean DEFAULT true,
  "is_marketing_kit" boolean DEFAULT false NOT NULL,
  "is_one_time_purchase" boolean DEFAULT false NOT NULL,
  "is_adhesion_kit" boolean DEFAULT false NOT NULL
);
COMMENT ON TABLE public."products" IS 'Store products';

CREATE TABLE IF NOT EXISTS public."site_customization" (
  "id" integer DEFAULT nextval('site_customization_id_seq'::regclass) NOT NULL,
  "logo" text NOT NULL,
  "banners" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "primary_color" text NOT NULL,
  "secondary_color" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "footer_image_url" text
);

CREATE TABLE IF NOT EXISTS public."site_events" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "event_type" text NOT NULL,
  "product_id" text,
  "session_id" text NOT NULL,
  "user_id" text,
  "metadata" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public."stock_movements" (
  "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "order_id" text NOT NULL,
  "product_id" text NOT NULL,
  "variation" text NOT NULL,
  "quantity" integer NOT NULL,
  "reason" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public."testimonials" (
  "id" text NOT NULL,
  "name" text NOT NULL,
  "role" text NOT NULL,
  "content" text NOT NULL,
  "rating" integer NOT NULL,
  "avatar" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "status" text DEFAULT 'PENDING'::text,
  "user_id" text,
  "product_id" text
);

CREATE TABLE IF NOT EXISTS public."user_cards" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" text,
  "last_four" text NOT NULL,
  "brand" text NOT NULL,
  "expiry" text NOT NULL,
  "holder_name" text NOT NULL,
  "card_number" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public."users" (
  "id" text DEFAULT ('u_tmp_'::text || encode(gen_random_bytes(6), 'hex'::text)) NOT NULL,
  "name" text NOT NULL,
  "email" text NOT NULL,
  "password" text,
  "must_reset_password" boolean DEFAULT false,
  "role" user_role DEFAULT 'CUSTOMER'::user_role NOT NULL,
  "manager_id" text,
  "affiliate_code" text,
  "joined_at" timestamp with time zone DEFAULT now() NOT NULL,
  "cpf" text,
  "rg" text,
  "gender" text,
  "birth_date" date,
  "phone" text,
  "address" jsonb,
  "team_goal" numeric,
  "bank_account" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "auth_id" uuid,
  "deleted_at" timestamp with time zone,
  "marketing_opt_in" boolean DEFAULT false,
  "can_buy_marketing_kit" boolean DEFAULT true NOT NULL
);

CREATE TABLE IF NOT EXISTS public."whatsapp_config" (
  "id" text DEFAULT 'default'::text NOT NULL,
  "enabled" boolean DEFAULT false,
  "phone_number_id" text DEFAULT ''::text,
  "access_token" text DEFAULT ''::text,
  "sender_number" text DEFAULT ''::text,
  "updated_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public."whatsapp_notification_log" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "rule_id" uuid,
  "rule_name" text,
  "user_id" uuid,
  "user_name" text,
  "phone" text NOT NULL,
  "message_sent" text,
  "period_ref" text,
  "sent_at" timestamp with time zone DEFAULT now(),
  "success" boolean DEFAULT true,
  "error_message" text
);

CREATE TABLE IF NOT EXISTS public."withdrawal_requests" (
  "id" text NOT NULL,
  "user_id" text NOT NULL,
  "amount" numeric NOT NULL,
  "status" text NOT NULL,
  "pix_key" text NOT NULL,
  "bank_name" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "processed_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "payment_id" text,
  "invoice_url" text,
  "declaration_commissions" boolean DEFAULT false,
  "declaration_taxes" boolean DEFAULT false,
  "declaration_no_employment" boolean DEFAULT false,
  "reject_reason" text
);

-- Sequence ownership
ALTER SEQUENCE public."home_comercial_versions_id_seq" OWNED BY public."home_comercial_versions"."id";
ALTER SEQUENCE public."logistics_config_id_seq" OWNED BY public."logistics_config"."id";
ALTER SEQUENCE public."order_items_id_seq" OWNED BY public."order_items"."id";
ALTER SEQUENCE public."site_customization_id_seq" OWNED BY public."site_customization"."id";

-- ----------------------------------------------------------------------------
-- 5. CONSTRAINTS (PK, UNIQUE, CHECK, FOREIGN KEY)
-- ----------------------------------------------------------------------------
ALTER TABLE public."affiliate_requests" ADD CONSTRAINT "affiliate_requests_pkey" PRIMARY KEY (id);
ALTER TABLE public."app_settings" ADD CONSTRAINT "app_settings_pkey" PRIMARY KEY (id);
ALTER TABLE public."bling_config" ADD CONSTRAINT "bling_config_pkey" PRIMARY KEY (id);
ALTER TABLE public."bling_order_queue" ADD CONSTRAINT "bling_order_queue_pkey" PRIMARY KEY (id);
ALTER TABLE public."campaigns" ADD CONSTRAINT "campaigns_pkey" PRIMARY KEY (id);
ALTER TABLE public."cart_items" ADD CONSTRAINT "cart_items_pkey" PRIMARY KEY (id);
ALTER TABLE public."categories" ADD CONSTRAINT "categories_pkey" PRIMARY KEY (id);
ALTER TABLE public."commission_tiers" ADD CONSTRAINT "commission_tiers_pkey" PRIMARY KEY (id);
ALTER TABLE public."commissions" ADD CONSTRAINT "commissions_pkey" PRIMARY KEY (id);
ALTER TABLE public."contract_acceptances" ADD CONSTRAINT "contract_acceptances_pkey" PRIMARY KEY (id);
ALTER TABLE public."contracts" ADD CONSTRAINT "contracts_pkey" PRIMARY KEY (id);
ALTER TABLE public."coupons" ADD CONSTRAINT "coupons_pkey" PRIMARY KEY (id);
ALTER TABLE public."home_comercial_versions" ADD CONSTRAINT "home_comercial_versions_pkey" PRIMARY KEY (id);
ALTER TABLE public."invitation_links" ADD CONSTRAINT "invitation_links_pkey" PRIMARY KEY (id);
ALTER TABLE public."logistics_config" ADD CONSTRAINT "logistics_config_pkey" PRIMARY KEY (id);
ALTER TABLE public."notification_rules" ADD CONSTRAINT "notification_rules_pkey" PRIMARY KEY (id);
ALTER TABLE public."order_items" ADD CONSTRAINT "order_items_pkey" PRIMARY KEY (id);
ALTER TABLE public."orders" ADD CONSTRAINT "orders_pkey" PRIMARY KEY (id);
ALTER TABLE public."payment_config" ADD CONSTRAINT "payment_config_pkey" PRIMARY KEY (id);
ALTER TABLE public."payment_queue" ADD CONSTRAINT "payment_queue_pkey" PRIMARY KEY (id);
ALTER TABLE public."performance_tracking" ADD CONSTRAINT "performance_tracking_pkey" PRIMARY KEY (id);
ALTER TABLE public."products" ADD CONSTRAINT "products_pkey" PRIMARY KEY (id);
ALTER TABLE public."site_customization" ADD CONSTRAINT "site_customization_pkey" PRIMARY KEY (id);
ALTER TABLE public."site_events" ADD CONSTRAINT "site_events_pkey" PRIMARY KEY (id);
ALTER TABLE public."stock_movements" ADD CONSTRAINT "stock_movements_pkey" PRIMARY KEY (id);
ALTER TABLE public."testimonials" ADD CONSTRAINT "testimonials_pkey" PRIMARY KEY (id);
ALTER TABLE public."user_cards" ADD CONSTRAINT "user_cards_pkey" PRIMARY KEY (id);
ALTER TABLE public."users" ADD CONSTRAINT "users_pkey" PRIMARY KEY (id);
ALTER TABLE public."whatsapp_config" ADD CONSTRAINT "whatsapp_config_pkey" PRIMARY KEY (id);
ALTER TABLE public."whatsapp_notification_log" ADD CONSTRAINT "whatsapp_notification_log_pkey" PRIMARY KEY (id);
ALTER TABLE public."withdrawal_requests" ADD CONSTRAINT "withdrawal_requests_pkey" PRIMARY KEY (id);
ALTER TABLE public."bling_order_queue" ADD CONSTRAINT "bling_order_queue_order_id_key" UNIQUE (order_id);
ALTER TABLE public."cart_items" ADD CONSTRAINT "cart_items_user_product_unique" UNIQUE (user_id, product_id, selected_variation, selected_size);
ALTER TABLE public."commissions" ADD CONSTRAINT "unique_order_user_type" UNIQUE (order_id, user_id, type);
ALTER TABLE public."commissions" ADD CONSTRAINT "uq_commissions_order_user_type" UNIQUE (order_id, user_id, type);
ALTER TABLE public."coupons" ADD CONSTRAINT "coupons_code_key" UNIQUE (code);
ALTER TABLE public."invitation_links" ADD CONSTRAINT "invitation_links_code_key" UNIQUE (code);
ALTER TABLE public."order_items" ADD CONSTRAINT "order_items_order_id_product_id_variation_size_key" UNIQUE NULLS NOT DISTINCT (order_id, product_id, selected_variation, selected_size);
ALTER TABLE public."performance_tracking" ADD CONSTRAINT "performance_tracking_user_id_year_month_key" UNIQUE (user_id, year, month);
ALTER TABLE public."users" ADD CONSTRAINT "users_affiliate_code_key" UNIQUE (affiliate_code);
ALTER TABLE public."users" ADD CONSTRAINT "users_cpf_key" UNIQUE (cpf);
ALTER TABLE public."users" ADD CONSTRAINT "users_email_key" UNIQUE (email);
ALTER TABLE public."affiliate_requests" ADD CONSTRAINT "affiliate_requests_status_check" CHECK (status = ANY (ARRAY['PENDING'::text, 'PENDING_PAYMENT'::text, 'APPROVED'::text, 'REJECTED'::text]));
ALTER TABLE public."campaigns" ADD CONSTRAINT "campaigns_status_check" CHECK (status = ANY (ARRAY['DRAFT'::text, 'ACTIVE'::text, 'PAUSED'::text, 'ENDED'::text]));
ALTER TABLE public."campaigns" ADD CONSTRAINT "campaigns_target_type_check" CHECK (target_type = ANY (ARRAY['CATEGORY'::text, 'SUBCATEGORY'::text, 'PRODUCT'::text, 'ALL'::text]));
ALTER TABLE public."coupons" ADD CONSTRAINT "coupons_type_check" CHECK (type = ANY (ARRAY['PERCENT'::text, 'FIXED'::text]));
ALTER TABLE public."notification_rules" ADD CONSTRAINT "notification_rules_trigger_type_check" CHECK (trigger_type = ANY (ARRAY['goal_miss'::text, 'no_sales'::text, 'monthly'::text, 'weekly'::text]));
ALTER TABLE public."performance_tracking" ADD CONSTRAINT "performance_tracking_month_check" CHECK (month >= 1 AND month <= 12);
ALTER TABLE public."testimonials" ADD CONSTRAINT "testimonials_rating_check" CHECK (rating >= 1 AND rating <= 5);
ALTER TABLE public."withdrawal_requests" ADD CONSTRAINT "withdrawal_requests_status_check" CHECK (status = ANY (ARRAY['PENDING'::text, 'APPROVED'::text, 'REJECTED'::text]));
ALTER TABLE public."affiliate_requests" ADD CONSTRAINT "affiliate_requests_manager_id_fkey" FOREIGN KEY (manager_id) REFERENCES users(id);
ALTER TABLE public."bling_order_queue" ADD CONSTRAINT "bling_order_queue_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
ALTER TABLE public."cart_items" ADD CONSTRAINT "cart_items_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
ALTER TABLE public."cart_items" ADD CONSTRAINT "cart_items_user_id_fkey" FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE public."commissions" ADD CONSTRAINT "commissions_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id);
ALTER TABLE public."commissions" ADD CONSTRAINT "commissions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES users(id);
ALTER TABLE public."contract_acceptances" ADD CONSTRAINT "contract_acceptances_contract_id_fkey" FOREIGN KEY (contract_id) REFERENCES contracts(id);
ALTER TABLE public."contract_acceptances" ADD CONSTRAINT "contract_acceptances_user_id_fkey" FOREIGN KEY (user_id) REFERENCES users(id);
ALTER TABLE public."home_comercial_versions" ADD CONSTRAINT "home_comercial_versions_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public."invitation_links" ADD CONSTRAINT "invitation_links_manager_id_fkey" FOREIGN KEY (manager_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE public."order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
ALTER TABLE public."order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id);
ALTER TABLE public."orders" ADD CONSTRAINT "orders_affiliate_id_fkey" FOREIGN KEY (affiliate_id) REFERENCES users(id);
ALTER TABLE public."orders" ADD CONSTRAINT "orders_campaign_id_fkey" FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE SET NULL;
ALTER TABLE public."orders" ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE public."orders" ADD CONSTRAINT "orders_manager_id_fkey" FOREIGN KEY (manager_id) REFERENCES users(id);
ALTER TABLE public."payment_queue" ADD CONSTRAINT "payment_queue_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id);
ALTER TABLE public."performance_tracking" ADD CONSTRAINT "performance_tracking_user_id_fkey" FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE public."products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY (category_id) REFERENCES categories(id);
ALTER TABLE public."user_cards" ADD CONSTRAINT "user_cards_user_id_fkey" FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE public."users" ADD CONSTRAINT "users_auth_id_fkey" FOREIGN KEY (auth_id) REFERENCES auth.users(id);
ALTER TABLE public."users" ADD CONSTRAINT "users_manager_id_fkey" FOREIGN KEY (manager_id) REFERENCES users(id);
ALTER TABLE public."whatsapp_notification_log" ADD CONSTRAINT "whatsapp_notification_log_rule_id_fkey" FOREIGN KEY (rule_id) REFERENCES notification_rules(id) ON DELETE SET NULL;
ALTER TABLE public."withdrawal_requests" ADD CONSTRAINT "withdrawal_requests_user_id_fkey" FOREIGN KEY (user_id) REFERENCES users(id);

-- ----------------------------------------------------------------------------
-- 6. INDEXES
-- ----------------------------------------------------------------------------
CREATE INDEX idx_affiliate_requests_manager_id ON public.affiliate_requests USING btree (manager_id);
CREATE INDEX idx_cart_items_user_id ON public.cart_items USING btree (user_id);
CREATE INDEX idx_commissions_order_id ON public.commissions USING btree (order_id);
CREATE INDEX idx_commissions_status ON public.commissions USING btree (status);
CREATE INDEX idx_commissions_user_id ON public.commissions USING btree (user_id);
CREATE INDEX idx_contract_acceptances_contract_id ON public.contract_acceptances USING btree (contract_id);
CREATE INDEX idx_contract_acceptances_user_id ON public.contract_acceptances USING btree (user_id);
CREATE UNIQUE INDEX contracts_version_null_role_idx ON public.contracts USING btree (version) WHERE (target_role IS NULL);
CREATE UNIQUE INDEX contracts_version_role_idx ON public.contracts USING btree (version, target_role) WHERE (target_role IS NOT NULL);
CREATE INDEX idx_coupons_code ON public.coupons USING btree (code);
CREATE INDEX idx_coupons_expiry ON public.coupons USING btree (expiry_date);
CREATE INDEX idx_home_comercial_versions_active ON public.home_comercial_versions USING btree (is_active) WHERE (is_active = true);
CREATE INDEX idx_order_items_order_id ON public.order_items USING btree (order_id);
CREATE INDEX idx_orders_affiliate_id ON public.orders USING btree (affiliate_id);
CREATE INDEX idx_orders_customer_created ON public.orders USING btree (customer_id, created_at DESC);
CREATE INDEX idx_orders_customer_id ON public.orders USING btree (customer_id);
CREATE INDEX idx_orders_status ON public.orders USING btree (status);
CREATE INDEX idx_payment_queue_pending ON public.payment_queue USING btree (status, next_retry_at) WHERE (status = 'PENDING'::payment_job_status);
CREATE INDEX idx_perf_flagged ON public.performance_tracking USING btree (flagged_at) WHERE (flagged_at IS NOT NULL);
CREATE INDEX idx_perf_user ON public.performance_tracking USING btree (user_id);
CREATE INDEX idx_perf_year_month ON public.performance_tracking USING btree (year, month);
CREATE INDEX idx_products_category_id ON public.products USING btree (category_id);
CREATE INDEX idx_products_is_adhesion_kit ON public.products USING btree (is_adhesion_kit) WHERE (is_adhesion_kit = true);
CREATE INDEX idx_products_sku ON public.products USING btree (sku);
CREATE INDEX idx_site_events_created_at ON public.site_events USING btree (created_at DESC);
CREATE INDEX idx_site_events_event_type ON public.site_events USING btree (event_type);
CREATE INDEX idx_site_events_session_id ON public.site_events USING btree (session_id);
CREATE INDEX idx_site_events_user_id ON public.site_events USING btree (user_id);
CREATE INDEX idx_stock_movements_order ON public.stock_movements USING btree (order_id);
CREATE INDEX idx_stock_movements_product ON public.stock_movements USING btree (product_id, variation);
CREATE INDEX idx_testimonials_status ON public.testimonials USING btree (status);
CREATE INDEX idx_users_affiliate_code ON public.users USING btree (affiliate_code);
CREATE INDEX idx_users_auth_id ON public.users USING btree (auth_id);
CREATE INDEX idx_users_email ON public.users USING btree (email);
CREATE INDEX idx_users_email_lower_search ON public.users USING btree (lower(TRIM(BOTH FROM email))) WHERE ((email IS NOT NULL) AND (deleted_at IS NULL));
CREATE INDEX idx_users_manager_id ON public.users USING btree (manager_id);
CREATE INDEX idx_users_role ON public.users USING btree (role);
CREATE UNIQUE INDEX users_cpf_active_key ON public.users USING btree (cpf) WHERE (deleted_at IS NULL);
CREATE UNIQUE INDEX idx_notif_log_dedup ON public.whatsapp_notification_log USING btree (rule_id, user_id, period_ref) WHERE ((rule_id IS NOT NULL) AND (user_id IS NOT NULL) AND (period_ref IS NOT NULL));
CREATE INDEX idx_notif_log_sent_at ON public.whatsapp_notification_log USING btree (sent_at DESC);
CREATE INDEX idx_withdrawal_requests_user_id ON public.withdrawal_requests USING btree (user_id);
CREATE UNIQUE INDEX uq_withdrawal_requests_order_debit ON public.withdrawal_requests USING btree (pix_key) WHERE (pix_key ~~ 'PAGAMENTO_PEDIDO_%'::text);

-- ----------------------------------------------------------------------------
-- 7. FUNCTIONS & PROCEDURES
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.accept_contract_v2(p_user_id text, p_contract_id uuid, p_version text, p_ip_address text, p_user_agent text)
 RETURNS json
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
    INSERT INTO contract_acceptances (
        user_id, 
        contract_id, 
        version, 
        ip_address, 
        user_agent
    ) VALUES (
        p_user_id, 
        p_contract_id, 
        p_version, 
        p_ip_address, 
        p_user_agent
    )
    RETURNING json_build_object('success', true, 'id', id);
$function$
;

CREATE OR REPLACE FUNCTION public.accept_contract_v2(p_user_id text, p_contract_id uuid, p_version text, p_ip_address text, p_user_agent text, p_content_hash text)
 RETURNS json
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
    INSERT INTO contract_acceptances (
        user_id, 
        contract_id, 
        version, 
        ip_address, 
        user_agent,
        content_hash  -- Gravando na tabela
    ) VALUES (
        p_user_id, 
        p_contract_id, 
        p_version, 
        p_ip_address, 
        p_user_agent,
        p_content_hash
    )
    RETURNING json_build_object('success', true, 'id', id);
$function$
;

CREATE OR REPLACE FUNCTION public.admin_update_user_email(old_email text, new_email text)
 RETURNS TABLE(tabela text, registros bigint, status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_auth_id     UUID;
  v_auth_count  BIGINT := 0;
  v_ident_count BIGINT := 0;
  v_pub_count   BIGINT := 0;
BEGIN
  -- Validações básicas
  IF old_email IS NULL OR old_email = '' THEN
    RAISE EXCEPTION 'O email antigo não pode estar vazio.';
  END IF;
  IF new_email IS NULL OR new_email = '' THEN
    RAISE EXCEPTION 'O email novo não pode estar vazio.';
  END IF;
  IF lower(old_email) = lower(new_email) THEN
    RAISE EXCEPTION 'O email novo é igual ao email antigo.';
  END IF;

  -- Verifica se o usuário existe
  SELECT id INTO v_auth_id
  FROM auth.users
  WHERE lower(email) = lower(old_email)
  LIMIT 1;

  IF v_auth_id IS NULL THEN
    RAISE EXCEPTION 'Nenhum usuário encontrado com o email: %', old_email;
  END IF;

  -- Verifica se o novo email já está em uso
  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = lower(new_email)) THEN
    RAISE EXCEPTION 'O email "%" já está em uso por outro usuário.', new_email;
  END IF;

  -- 1. Atualiza auth.users
  UPDATE auth.users
  SET email      = new_email,
      updated_at = NOW()
  WHERE id = v_auth_id;
  GET DIAGNOSTICS v_auth_count = ROW_COUNT;

  -- 2. Atualiza identity_data em auth.identities
  UPDATE auth.identities
  SET identity_data = jsonb_set(identity_data, '{email}', to_jsonb(new_email)),
      updated_at    = NOW()
  WHERE user_id = v_auth_id;
  GET DIAGNOSTICS v_ident_count = ROW_COUNT;

  -- 3. Atualiza public.users (suporta tanto UUID quanto id customizado como u_xxx)
  UPDATE public.users
  SET email = new_email
  WHERE lower(email) = lower(old_email);
  GET DIAGNOSTICS v_pub_count = ROW_COUNT;

  -- Retorna resultado de cada tabela
  RETURN QUERY VALUES
    ('auth.users',      v_auth_count,  CASE WHEN v_auth_count  > 0 THEN '✅ Atualizado' ELSE '⚠️ Não encontrado' END),
    ('auth.identities', v_ident_count, CASE WHEN v_ident_count > 0 THEN '✅ Atualizado' ELSE '⚠️ Não encontrado' END),
    ('public.users',    v_pub_count,   CASE WHEN v_pub_count   > 0 THEN '✅ Atualizado' ELSE '⚠️ Não encontrado' END);

END;
$function$
;

CREATE OR REPLACE FUNCTION public.auto_cancel_pending_orders()
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_order RECORD;
    v_item RECORD;
BEGIN
    FOR v_order IN 
        SELECT id 
        FROM public.orders 
        WHERE status = 'PENDING' 
        AND created_at < NOW() - INTERVAL '24 hours'
    LOOP
        -- Restore stock for each item in the order_items table
        FOR v_item IN 
            SELECT product_id, quantity 
            FROM public.order_items 
            WHERE order_id = v_order.id
        LOOP
            IF v_item.product_id IS NOT NULL AND v_item.quantity IS NOT NULL THEN
                UPDATE public.products
                SET stock = stock + v_item.quantity
                WHERE id::text = v_item.product_id;
            END IF;
        END LOOP;

        -- Update order status
        UPDATE public.orders
        SET status = 'CANCELLED'
        WHERE id = v_order.id;
    END LOOP;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.burn_invitation_token(token_code text, email text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  UPDATE public.invitation_links
  SET used = true,
      used_by_email = email
  WHERE code = token_code
    AND used = false;
    
  RETURN FOUND;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.calculate_order_commissions()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_rules jsonb;
    v_platform_rate numeric;
    v_base_amount numeric;
BEGIN
    IF (NEW.status IN ('CANCELLED', 'REFUNDED') AND (TG_OP = 'INSERT' OR OLD.status NOT IN ('CANCELLED', 'REFUNDED'))) THEN
        DELETE FROM public.commissions WHERE order_id = NEW.id;
        NEW.platform_commission := 0;
        NEW.commission_calculated := false;
        RETURN NEW;
    END IF;

    IF (NEW.status IN ('APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'SHIPPED', 'DELIVERED')) THEN
        SELECT rules INTO v_rules FROM public.app_settings WHERE id = 'default';
        v_platform_rate := COALESCE((v_rules->>'PLATFORM_COMMISSION_PERCENTAGE')::numeric, 0.03);
        v_base_amount := NEW.total - COALESCE(NEW.shipping_cost, 0);
        NEW.platform_commission := ROUND(v_base_amount * v_platform_rate, 2);
    END IF;

    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.calculate_order_commissions_for_order(p_order_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_order          record;
    v_rules          jsonb;
    v_affiliate_pct  numeric;
    v_net_sales      numeric;
    v_release_days   integer;

    v_current_user_id    text;
    v_current_role       text;
    v_current_manager_id text;

    v_team_rate      numeric;
    v_generation     integer := 0;   -- quantos níveis acima do vendedor
    v_is_first_node  boolean := true;
    v_safety_counter integer := 0;
    v_exists         boolean;
    v_paid_users     text[] := ARRAY[]::text[];

    v_total_items_sum          numeric := 0;
    v_commissionable_items_sum numeric := 0;
    v_has_order_items          boolean := false;
    v_discount_ratio           numeric := 1.0;

    v_order_day      integer;
    v_s1             integer;
    v_e1             integer;
    v_p1             integer;
    v_p2             integer;
    v_payment_date   date;
BEGIN
    -- -----------------------------------------------------------------------
    -- 1. Validações iniciais
    -- -----------------------------------------------------------------------
    SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
    IF NOT FOUND THEN RETURN false; END IF;

    IF v_order.affiliate_id IS NULL THEN RETURN false; END IF;
    IF v_order.status NOT IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
        THEN RETURN false;
    END IF;

    -- -----------------------------------------------------------------------
    -- 2. Pedidos de pré-cadastro de adesão (ord_kit_* ou affiliate_request_id)
    --    NÃO geram comissão (100% plataforma)
    -- -----------------------------------------------------------------------
    IF v_order.id LIKE 'ord_kit_%' 
       OR (v_order.payment_data IS NOT NULL AND v_order.payment_data->>'affiliate_request_id' IS NOT NULL) THEN
        UPDATE public.orders SET commission_calculated = true WHERE id = v_order.id;
        RETURN false;
    END IF;

    -- -----------------------------------------------------------------------
    -- 3. Calcular valor dos itens comissionáveis (excluindo Kit Adesão e Lançamento)
    -- -----------------------------------------------------------------------
    SELECT 
        COALESCE(SUM(oi.price * oi.quantity), 0),
        COALESCE(SUM(
            CASE 
                -- Excluir Kit Adesão
                WHEN oi.product_id = 'p_kit_adesao' THEN 0
                WHEN COALESCE(p.is_adhesion_kit, false) = true THEN 0
                -- Regex tolera a letra acentuada (1 ou 2 bytes) em qualquer collation/encoding
                WHEN COALESCE(p.name, '') ~* '(ades[^a-z]{1,2}o|adesao)' THEN 0
                WHEN COALESCE(oi.selected_variation, '') ~* '(ades[^a-z]{1,2}o|adesao)' THEN 0
                -- Excluir Lançamento / Kit
                WHEN COALESCE(p.is_marketing_kit, false) = true THEN 0
                WHEN COALESCE(p.name, '') ~* '(lan[^a-z]{1,2}amento|lancamento)' THEN 0
                -- Produto normal: comissionável
                ELSE (oi.price * oi.quantity)
            END
        ), 0),
        COUNT(*) > 0
    INTO 
        v_total_items_sum,
        v_commissionable_items_sum,
        v_has_order_items
    FROM public.order_items oi
    LEFT JOIN public.products p ON p.id = oi.product_id
    WHERE oi.order_id = v_order.id;

    -- Se o pedido possui itens e NENHUM item é comissionável (ex.: apenas Kit Adesão ou Kit Lançamento)
    IF v_has_order_items AND v_commissionable_items_sum <= 0 THEN
        UPDATE public.orders SET commission_calculated = true WHERE id = v_order.id;
        RETURN false;
    END IF;

    -- -----------------------------------------------------------------------
    -- 4. Definir a base líquida de cálculo (v_net_sales)
    -- -----------------------------------------------------------------------
    IF v_has_order_items THEN
        IF v_total_items_sum > 0 THEN
            v_discount_ratio := LEAST(1.0, GREATEST(0.0, (v_order.total - COALESCE(v_order.shipping_cost, 0)) / v_total_items_sum));
        END IF;
        v_net_sales := round((v_commissionable_items_sum * COALESCE(v_discount_ratio, 1.0))::numeric, 2);
    ELSE
        -- Fallback para pedidos antigos sem itens detalhados
        v_net_sales := v_order.total - COALESCE(v_order.shipping_cost, 0);
    END IF;

    IF v_net_sales <= 0 THEN 
        UPDATE public.orders SET commission_calculated = true WHERE id = v_order.id;
        RETURN false; 
    END IF;

    -- -----------------------------------------------------------------------
    -- 5. Buscar regras configuradas no app_settings
    -- -----------------------------------------------------------------------
    SELECT rules INTO v_rules FROM public.app_settings WHERE id = 'default';

    -- Comissão do vendedor direto (sempre 15% para qualquer cargo)
    v_affiliate_pct := COALESCE((v_rules->>'AFFILIATE_FIXED_PERCENTAGE')::numeric, 0.15);
    v_release_days  := COALESCE((v_rules->>'RELEASE_DAYS')::integer, 7);

    -- Data de pagamento conforme o ciclo configurado
    v_order_day := extract(day from v_order.created_at);
    v_s1 := COALESCE((v_rules->>'CYCLE_1_START')::integer, 29);
    v_e1 := COALESCE((v_rules->>'CYCLE_1_END')::integer, 13);
    v_p1 := COALESCE((v_rules->>'PAYMENT_DAY_1')::integer, 15);
    v_p2 := COALESCE((v_rules->>'PAYMENT_DAY_2')::integer, 0);

    IF (CASE WHEN v_s1 > v_e1 THEN (v_order_day >= v_s1 OR v_order_day <= v_e1)
             ELSE (v_order_day >= v_s1 AND v_order_day <= v_e1) END) THEN
        v_payment_date := date_trunc('month', v_order.created_at::timestamp);
        IF v_order_day >= v_s1 THEN
            v_payment_date := v_payment_date + interval '1 month';
        END IF;
        v_payment_date := (v_payment_date + ((v_p1 - 1) || ' days')::interval)::date;
    ELSE
        v_payment_date := date_trunc('month', v_order.created_at::timestamp) + interval '1 month';
        IF v_p2 = 0 THEN
            v_payment_date := (date_trunc('month', v_payment_date + interval '1 month') - interval '1 day')::date;
        ELSE
            v_payment_date := (v_payment_date + ((v_p2 - 1) || ' days')::interval)::date;
        END IF;
    END IF;

    -- -----------------------------------------------------------------------
    -- 6. Percorrer a cadeia de liderança (vendedor -> gestor -> gestor do gestor...)
    -- -----------------------------------------------------------------------
    v_current_user_id := v_order.affiliate_id;

    WHILE v_current_user_id IS NOT NULL AND v_safety_counter < 10 LOOP
        v_safety_counter := v_safety_counter + 1;

        SELECT role, manager_id
          INTO v_current_role, v_current_manager_id
          FROM public.users
         WHERE id = v_current_user_id;

        IF NOT FOUND THEN EXIT; END IF;

        -- Fallback: se o vendedor (1º nó) estiver sem manager_id em users, usa o manager_id do pedido
        IF v_is_first_node AND v_current_manager_id IS NULL AND v_order.manager_id IS NOT NULL THEN
            v_current_manager_id := v_order.manager_id;
        END IF;

        -- Proteção contra loops (referência circular na cadeia)
        IF v_current_user_id = ANY(v_paid_users) THEN EXIT; END IF;
        v_paid_users := array_append(v_paid_users, v_current_user_id);

        -- Proteção: Clientes comuns (CUSTOMER) nunca devem receber comissão de equipe/indireta.
        -- Se houver um CUSTOMER na cadeia, pula ele e continua subindo para achar o Gestor acima.
        IF NOT v_is_first_node AND v_current_role = 'CUSTOMER' THEN
            v_current_user_id := v_current_manager_id;
            CONTINUE;
        END IF;

        -- ===================================================================
        -- 1º NÓ: O próprio vendedor recebe comissão DIRETA (15%)
        -- ===================================================================
        IF v_is_first_node THEN
            -- Verifica se já existe comissão DIRECT para este vendedor neste pedido
            SELECT EXISTS (
                SELECT 1 FROM public.commissions
                WHERE order_id = v_order.id AND user_id = v_current_user_id AND type = 'DIRECT'
            ) INTO v_exists;

            IF NOT v_exists THEN
                INSERT INTO public.commissions
                    (id, order_id, user_id, amount, type, status, release_date, payment_date)
                VALUES (
                    'comm_' || replace(gen_random_uuid()::text, '-', ''),
                    v_order.id,
                    v_current_user_id,
                    round((v_net_sales * v_affiliate_pct)::numeric, 2),
                    'DIRECT',
                    'PENDING',
                    v_order.created_at::timestamptz + (v_release_days || ' days')::interval,
                    v_payment_date
                );
            END IF;

            v_is_first_node := false;

        -- ===================================================================
        -- NÓS SEGUINTES: Gestores acima do vendedor recebem comissão INDIRETA
        --   Geração 1 (gestor direto) -> MANAGER_BASE_PERCENTAGE   (5%)
        --   Geração 2                 -> SUPERVISOR_PERCENTAGE     (2,5%)
        --   Geração 3                 -> AMBASSADOR_PERCENTAGE     (2%)
        --   Geração 4                 -> EXECUTIVE_DIRECTOR_PERCENTAGE (1%)
        --   Geração 5+                -> 0% — encerra o loop
        -- ===================================================================
        ELSE
            v_generation := v_generation + 1;

            CASE v_generation
                WHEN 1 THEN
                    v_team_rate := COALESCE((v_rules->>'MANAGER_BASE_PERCENTAGE')::numeric, 0.05);
                WHEN 2 THEN
                    v_team_rate := COALESCE((v_rules->>'SUPERVISOR_PERCENTAGE')::numeric, 0.025);
                WHEN 3 THEN
                    v_team_rate := COALESCE((v_rules->>'AMBASSADOR_PERCENTAGE')::numeric, 0.02);
                WHEN 4 THEN
                    v_team_rate := COALESCE((v_rules->>'EXECUTIVE_DIRECTOR_PERCENTAGE')::numeric, 0.01);
                ELSE
                    v_team_rate := 0;
            END CASE;

            IF v_team_rate = 0 THEN EXIT; END IF;

            -- Verifica se já existe comissão INDIRECT para este gestor neste pedido
            SELECT EXISTS (
                SELECT 1 FROM public.commissions
                WHERE order_id = v_order.id AND user_id = v_current_user_id AND type = 'INDIRECT'
            ) INTO v_exists;

            IF NOT v_exists THEN
                INSERT INTO public.commissions
                    (id, order_id, user_id, amount, type, status, release_date, payment_date)
                VALUES (
                    'comm_' || replace(gen_random_uuid()::text, '-', ''),
                    v_order.id,
                    v_current_user_id,
                    round((v_net_sales * v_team_rate)::numeric, 2),
                    'INDIRECT',
                    'PENDING',
                    v_order.created_at::timestamptz + (v_release_days || ' days')::interval,
                    v_payment_date
                );
            END IF;
        END IF;

        -- Sobe um nível na cadeia
        v_current_user_id := v_current_manager_id;
    END LOOP;

    UPDATE public.orders SET commission_calculated = true WHERE id = v_order.id;
    RETURN true;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.check_contract_status(p_user_id text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_user_role user_role;
  v_active_contract record;
  v_has_accepted boolean;
  v_acceptance record;
BEGIN
  -- Obtém o cargo do usuário
  SELECT role INTO v_user_role FROM users WHERE id = p_user_id;
  
  -- Busca o contrato ativo para o cargo do usuário. Se não houver, busca um contrato ativo Geral (target_role IS NULL)
  SELECT * INTO v_active_contract 
  FROM contracts
  WHERE is_active = true 
    AND (target_role = v_user_role OR (target_role IS NULL))
  ORDER BY 
    CASE WHEN target_role = v_user_role THEN 1 ELSE 2 END,
    created_at DESC
  LIMIT 1;

  IF v_active_contract.id IS NULL THEN
    RETURN json_build_object(
      'hasAccepted', true,
      'contract', null,
      'userId', p_user_id
    );
  END IF;

  -- Verifica se o usuário já aceitou este contrato específico
  SELECT * INTO v_acceptance 
  FROM contract_acceptances
  WHERE user_id = p_user_id AND contract_id = v_active_contract.id;

  IF v_acceptance.id IS NOT NULL THEN
    v_has_accepted := true;
  ELSE
    v_has_accepted := false;
  END IF;

  RETURN json_build_object(
    'hasAccepted', v_has_accepted,
    'contract', json_build_object(
      'id', v_active_contract.id,
      'version', v_active_contract.version,
      'content', v_active_contract.content,
      'content_hash', v_active_contract.content_hash,
      'is_active', v_active_contract.is_active,
      'target_role', v_active_contract.target_role,
      'created_at', v_active_contract.created_at
    ),
    'userId', p_user_id,
    'acceptance', CASE WHEN v_acceptance.id IS NOT NULL THEN row_to_json(v_acceptance) ELSE null END
  );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.check_invitation_token(token_code text)
 RETURNS TABLE(id uuid, code text, manager_id text, used boolean, used_by_email text, created_at timestamp with time zone, manager_json jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_link public.invitation_links%ROWTYPE;
  v_manager_json jsonb;
BEGIN
  -- Buscar dados da tabela invitation_links
  SELECT * INTO v_link
  FROM public.invitation_links l
  WHERE l.code = token_code;
  
  IF v_link.id IS NULL THEN
    RETURN;
  END IF;
  
  -- Buscar dados do gestor correspondente
  SELECT to_jsonb(u.*) INTO v_manager_json
  FROM public.users u
  WHERE u.id = v_link.manager_id
    AND u.deleted_at IS NULL;
    
  RETURN QUERY
  SELECT 
    v_link.id,
    v_link.code::text,
    v_link.manager_id,
    v_link.used,
    v_link.used_by_email::text,
    v_link.created_at,
    v_manager_json;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.enqueue_bling_order()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
    -- Only enqueue if status is moving to APPROVED
    IF (TG_OP = 'INSERT' AND NEW.status = 'APPROVED') OR 
       (TG_OP = 'UPDATE' AND NEW.status = 'APPROVED' AND (OLD.status IS NULL OR OLD.status != 'APPROVED')) THEN
        
        -- Insert into queue if not already there (idempotency)
        INSERT INTO public.bling_order_queue (order_id)
        VALUES (NEW.id)
        ON CONFLICT (order_id) DO NOTHING;

        -- Auto-trigger the sync edge function via pg_net (point to PROD URL)
        PERFORM net.http_post(
          url := 'https://ppnjfawmeayynawqodkv.supabase.co/functions/v1/bling-sync-orders',
          headers := '{"Content-Type": "application/json"}'::jsonb,
          body := '{}'::jsonb
        );
        
    END IF;
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.fn_is_kit_item(p_product_id text, p_name text, p_variation text, p_adhesion boolean, p_marketing boolean)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
AS $function$
    SELECT
        p_product_id = 'p_kit_adesao'
        OR COALESCE(p_adhesion, false)
        OR COALESCE(p_marketing, false)
        OR COALESCE(p_name, '')      ~* '(ades[^a-z]{1,2}o|adesao)'
        OR COALESCE(p_variation, '') ~* '(ades[^a-z]{1,2}o|adesao)'
        OR COALESCE(p_name, '')      ~* '(lan[^a-z]{1,2}amento|lancamento)';
$function$
;

CREATE OR REPLACE FUNCTION public.format_person_name_ptbr(input_name text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
DECLARE
  cleaned TEXT;
  words TEXT[];
  w TEXT;
  idx INT;
  result_words TEXT[] := '{}';
BEGIN
  IF input_name IS NULL THEN
    RETURN NULL;
  END IF;

  cleaned := regexp_replace(btrim(lower(input_name)), '\s+', ' ', 'g');
  IF cleaned = '' THEN
    RETURN '';
  END IF;

  words := string_to_array(cleaned, ' ');
  FOR idx IN 1 .. array_length(words, 1) LOOP
    w := words[idx];
    IF idx > 1 AND w = ANY (ARRAY['da', 'de', 'do', 'das', 'dos', 'e']) THEN
      result_words := array_append(result_words, w);
    ELSE
      result_words := array_append(result_words, upper(left(w, 1)) || substr(w, 2));
    END IF;
  END LOOP;

  RETURN array_to_string(result_words, ' ');
END;
$function$
;

CREATE OR REPLACE FUNCTION public.get_all_users_for_admin()
 RETURNS SETOF users
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
    -- This is strictly for the admin panel. 
    -- In a real production app, this should be guarded by Supabase Auth roles.
    RETURN QUERY SELECT * FROM users;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.get_all_withdrawals()
 RETURNS SETOF withdrawal_requests
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY SELECT * FROM withdrawal_requests ORDER BY created_at DESC;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.get_logistics_config_safely()
 RETURNS SETOF logistics_config
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY SELECT * FROM logistics_config LIMIT 1;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.get_payment_config_safely()
 RETURNS TABLE(id uuid, mercadopago_enabled boolean, mercadopago_public_key text, mercadopago_access_token text, mercadopago_webhook_secret text, direct_pix_key text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    is_admin BOOLEAN := FALSE;
BEGIN
    -- Verifica se o usuário autenticado é ADMIN
    IF auth.uid() IS NOT NULL THEN
        SELECT (role = 'ADMIN') INTO is_admin
        FROM public.users
        WHERE auth_id = auth.uid()
        LIMIT 1;
    END IF;

    IF is_admin IS TRUE THEN
        -- Administrador logado pode ver as chaves completas
        RETURN QUERY
        SELECT 
            p.id,
            p.mercadopago_enabled,
            p.mercadopago_public_key,
            p.mercadopago_access_token,
            p.mercadopago_webhook_secret,
            p.direct_pix_key
        FROM public.payment_config p
        LIMIT 1;
    ELSE
        -- Usuário anônimo ou cliente comum: retorna apenas chaves públicas necessárias para o checkout/SDK
        RETURN QUERY
        SELECT 
            p.id,
            p.mercadopago_enabled,
            p.mercadopago_public_key,
            CAST(NULL AS TEXT) AS mercadopago_access_token,
            CAST(NULL AS TEXT) AS mercadopago_webhook_secret,
            p.direct_pix_key
        FROM public.payment_config p
        LIMIT 1;
    END IF;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.get_user_by_email(email_input text)
 RETURNS SETOF users
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY SELECT * FROM users WHERE email = email_input;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  -- Insert into public.users if not exists (by email OR auth_id)
  INSERT INTO public.users (
    id,
    auth_id,
    email,
    name,
    role,
    must_reset_password,
    joined_at
  )
  VALUES (
    'u_auth_' || substring(NEW.id::text, 1, 12),
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    COALESCE((NEW.raw_user_meta_data->>'role')::public.user_role, 'CUSTOMER'::public.user_role), -- FIX: Cast to user_role ENUM
    false,
    NOW()
  )
  ON CONFLICT (email) DO UPDATE 
    SET auth_id = EXCLUDED.auth_id,
        name = COALESCE(public.users.name, EXCLUDED.name)
  WHERE public.users.auth_id IS NULL; -- Only update if auth_id is missing
  
  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  INSERT INTO public.users (
    id, 
    auth_id, 
    name, 
    email, 
    role, 
    joined_at, 
    cpf, 
    rg, 
    gender, 
    birth_date, 
    phone, 
    address
  )
  VALUES (
    -- ID estável baseado no auth_id
    'u_' || substring(encode(extensions.digest(new.id::text, 'sha256'), 'hex') from 1 for 12),
    new.id,
    COALESCE(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.email,
    'CUSTOMER',
    now(),
    -- Novos campos vindos do metadata
    new.raw_user_meta_data->>'cpf',
    new.raw_user_meta_data->>'rg',
    new.raw_user_meta_data->>'gender',
    (new.raw_user_meta_data->>'birth_date')::date,
    new.raw_user_meta_data->>'phone',
    COALESCE((new.raw_user_meta_data->'address')::jsonb, null)
  )
  ON CONFLICT (email) DO UPDATE SET
    auth_id = EXCLUDED.auth_id,
    name = COALESCE(EXCLUDED.name, public.users.name),
    cpf = COALESCE(EXCLUDED.cpf, public.users.cpf),
    rg = COALESCE(EXCLUDED.rg, public.users.rg),
    phone = COALESCE(EXCLUDED.phone, public.users.phone),
    address = COALESCE(EXCLUDED.address, public.users.address);
  RETURN new;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.sync_affiliate_request_payment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_req_id TEXT;
BEGIN
    IF NEW.status = 'APPROVED' AND OLD.status != 'APPROVED' THEN
        -- Extract request id from payment_data if present
        v_req_id := NEW.payment_data->>'affiliate_request_id';
        
        -- Fallback: extract from order id if starts with 'ord_kit_req_'
        IF v_req_id IS NULL AND NEW.id LIKE 'ord_kit_req_%' THEN
            v_req_id := 'req_' || substring(NEW.id from 13);
        END IF;

        IF v_req_id IS NOT NULL THEN
            UPDATE public.affiliate_requests
            SET status = 'PENDING',
                updated_at = now()
            WHERE id = v_req_id AND status = 'PENDING_PAYMENT';
        END IF;
    END IF;
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.sync_order_stock(p_order_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_status   text;
    v_tracked  boolean;
    v_mode     text;
    v_reason   text;
    r          record;
BEGIN
    -- Trava o pedido para evitar execução concorrente
    SELECT status::text, stock_tracked
      INTO v_status, v_tracked
      FROM public.orders
     WHERE id = p_order_id
       FOR UPDATE;

    IF NOT FOUND OR NOT v_tracked THEN RETURN; END IF;

    IF v_status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED') THEN
        v_mode := 'DEBIT';
    ELSIF v_status IN ('CANCELLED','REFUNDED') THEN
        v_mode := 'RETURN';
    ELSE
        RETURN;
    END IF;

    FOR r IN
        WITH desired AS (
            -- Quanto o pedido deveria ter debitado por produto/variação controlada
            SELECT oi.product_id::text AS product_id,
                   k.key               AS variation,
                   SUM(oi.quantity)::int AS qty
              FROM public.order_items oi
              JOIN public.products p ON p.id = oi.product_id
              CROSS JOIN LATERAL (
                  SELECT key
                    FROM jsonb_object_keys(p.variation_stock) AS key
                   WHERE lower(trim(key)) = lower(trim(COALESCE(oi.selected_size, '')))
                      OR (
                          lower(trim(key)) = lower(trim(COALESCE(oi.selected_variation, '')))
                          AND COALESCE(trim(oi.selected_variation), '') <> ''
                      )
                   LIMIT 1
              ) k
             WHERE oi.order_id = p_order_id
               AND v_mode = 'DEBIT'
             GROUP BY oi.product_id, k.key
        ),
        applied AS (
            -- Quanto já foi debitado (positivo) segundo o livro-razão
            SELECT product_id, variation, -SUM(quantity)::int AS qty
              FROM public.stock_movements
             WHERE order_id = p_order_id
             GROUP BY product_id, variation
        )
        SELECT COALESCE(d.product_id, a.product_id) AS product_id,
               COALESCE(d.variation,  a.variation)  AS variation,
               COALESCE(d.qty, 0) - COALESCE(a.qty, 0) AS delta   -- >0 debitar | <0 devolver
          FROM desired d
          FULL OUTER JOIN applied a
            ON a.product_id = d.product_id AND a.variation = d.variation
    LOOP
        CONTINUE WHEN r.delta = 0;

        -- Atualiza o saldo da variação no JSONB do produto
        UPDATE public.products
           SET variation_stock = jsonb_set(
                   variation_stock,
                   ARRAY[r.variation],
                   to_jsonb(GREATEST(0, COALESCE((variation_stock ->> r.variation)::int, 0) - r.delta))
               )
         WHERE id = r.product_id
           AND variation_stock ? r.variation;

        v_reason := CASE
            WHEN v_mode = 'RETURN' THEN 'ORDER_CANCELLED'
            WHEN EXISTS (SELECT 1 FROM public.stock_movements WHERE order_id = p_order_id) THEN 'ORDER_ADJUSTED'
            ELSE 'ORDER_APPROVED'
        END;

        -- Registra no livro-razão (delta positivo gera débito negativo; delta negativo gera devolução positiva)
        INSERT INTO public.stock_movements (order_id, product_id, variation, quantity, reason)
        VALUES (p_order_id, r.product_id, r.variation, -r.delta, v_reason);
    END LOOP;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.trg_fn_calculate_order_commissions()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_has_marketing_kit boolean := false;
BEGIN
    IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;

    -- Identifica se o pedido contém Kit de Lançamento (produto ou variação)
    SELECT EXISTS (
        SELECT 1 
        FROM public.order_items oi
        LEFT JOIN public.products p ON p.id = oi.product_id
        WHERE oi.order_id = NEW.id
          AND (
            p.id = 'p_1791483783275'
            OR COALESCE(p.is_marketing_kit, false) = true
            OR COALESCE(p.is_one_time_purchase, false) = true
            OR COALESCE(p.name, '') ~* '(lan[^a-z]{1,2}amento|lancamento|odorizante.*tecido)'
            OR COALESCE(oi.selected_variation, '') ~* '(lan[^a-z]{1,2}amento|lancamento)'
          )
          AND p.id != 'p_kit_adesao'
          AND COALESCE(p.is_adhesion_kit, false) = false
          AND NOT (COALESCE(p.name, '') ~* '(ades[^a-z]{1,2}o|adesao)')
    ) INTO v_has_marketing_kit;

    -- =====================================================================
    -- 1. PEDIDO APROVADO / PAGO / EM TRANSPORTE / ENTREGUE
    -- =====================================================================
    IF NEW.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED') THEN
        
        -- A. Calcula a taxa da plataforma (3% sobre total - frete)
        UPDATE public.orders
           SET platform_commission = ROUND((NEW.total - COALESCE(NEW.shipping_cost, 0)) * 
               COALESCE(((SELECT rules->>'PLATFORM_COMMISSION_PERCENTAGE' FROM public.app_settings WHERE id = 'default')::numeric), 0.03), 2)
         WHERE id = NEW.id
           AND (platform_commission IS NULL OR platform_commission = 0);

        -- B. DESATIVA AUTOMATICAMENTE o Kit Lançamento para o comprador (Afiliado ou Gestor)
        IF v_has_marketing_kit THEN
            UPDATE public.users 
               SET can_buy_marketing_kit = false 
             WHERE id = NEW.customer_id
                OR (NEW.customer_email IS NOT NULL AND LOWER(TRIM(email)) = LOWER(TRIM(NEW.customer_email)));
        END IF;

        -- C. Calcula comissões de rede (se houver afiliado vinculado ao pedido)
        IF NEW.affiliate_id IS NOT NULL THEN
            PERFORM public.calculate_order_commissions_for_order(NEW.id);
        END IF;
    END IF;

    -- =====================================================================
    -- 2. PEDIDO CANCELADO OU REEMBOLSADO
    -- =====================================================================
    IF NEW.status IN ('CANCELLED', 'REFUNDED') THEN
        UPDATE public.orders SET platform_commission = 0 WHERE id = NEW.id;
        UPDATE public.commissions SET status = 'BLOCKED' WHERE order_id = NEW.id AND status = 'PENDING';

        -- Se o pedido cancelado continha Kit Lançamento e o usuário não possui outro pedido aprovado com o kit,
        -- reabilita o campo can_buy_marketing_kit = true
        IF v_has_marketing_kit THEN
            UPDATE public.users u
               SET can_buy_marketing_kit = true 
             WHERE (u.id = NEW.customer_id OR (NEW.customer_email IS NOT NULL AND LOWER(TRIM(u.email)) = LOWER(TRIM(NEW.customer_email))))
               AND NOT EXISTS (
                   SELECT 1 
                   FROM public.orders o2
                   JOIN public.order_items oi2 ON oi2.order_id = o2.id
                   LEFT JOIN public.products p2 ON p2.id = oi2.product_id
                   WHERE (o2.customer_id = u.id OR (o2.customer_email IS NOT NULL AND LOWER(TRIM(o2.customer_email)) = LOWER(TRIM(u.email))))
                     AND o2.id <> NEW.id
                     AND o2.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
                     AND (
                       p2.id = 'p_1791483783275'
                       OR COALESCE(p2.is_marketing_kit, false) = true
                       OR COALESCE(p2.is_one_time_purchase, false) = true
                       OR COALESCE(p2.name, '') ~* '(lan[^a-z]{1,2}amento|lancamento|odorizante.*tecido)'
                       OR COALESCE(oi2.selected_variation, '') ~* '(lan[^a-z]{1,2}amento|lancamento)'
                     )
                     AND p2.id != 'p_kit_adesao'
                     AND COALESCE(p2.is_adhesion_kit, false) = false
               );
        END IF;

        -- Estorna solicitações de saque automáticas relacionadas
        UPDATE public.withdrawal_requests
        SET status = 'REJECTED',
            reject_reason = 'Pedido Cancelado / Saldo Estornado para a Carteira',
            processed_at = NOW()
        WHERE (
            pix_key = 'PAGAMENTO_PEDIDO_' || NEW.id
            OR id = 'wth_auto_' || NEW.id
        )
        AND status = 'APPROVED';
    END IF;

    -- =====================================================================
    -- 3. REABERTURA DE PEDIDO ANTERIORMENTE CANCELADO
    -- =====================================================================
    IF NEW.status = 'APPROVED' AND OLD.status IN ('CANCELLED', 'REFUNDED') THEN
        IF v_has_marketing_kit THEN
            UPDATE public.users 
               SET can_buy_marketing_kit = false 
             WHERE id = NEW.customer_id
                OR (NEW.customer_email IS NOT NULL AND LOWER(TRIM(email)) = LOWER(TRIM(NEW.customer_email)));
        END IF;

        UPDATE public.withdrawal_requests
        SET status = 'APPROVED',
            reject_reason = NULL,
            processed_at = NOW()
        WHERE (
            pix_key = 'PAGAMENTO_PEDIDO_' || NEW.id
            OR id = 'wth_auto_' || NEW.id
        )
        AND status = 'REJECTED';
    END IF;

    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.trg_fn_enqueue_order_to_bling()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
    -- Impedir recursão indesejada
    IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;
    
    -- Ignorar pedidos de kit (adesão etc)
    IF NEW.id LIKE 'ord_kit_req_%' THEN RETURN NEW; END IF;
    
    -- Quando pedido é aprovado ou avança de status, coloca na fila se já não estiver
    IF NEW.status IN ('APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL') 
       AND (OLD.status IS NULL OR OLD.status NOT IN ('APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'SHIPPED', 'DELIVERED')) THEN
        
        INSERT INTO public.bling_order_queue (order_id, status, attempts, created_at, updated_at)
        SELECT
            NEW.id,
            'pending',
            0,
            now(),
            now()
        WHERE NOT EXISTS (
            SELECT 1 FROM public.bling_order_queue WHERE order_id = NEW.id
        );
    END IF;

    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.trg_fn_order_items_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    IF pg_trigger_depth() > 1 THEN 
        RETURN NULL; 
    END IF;

    PERFORM public.sync_order_stock(COALESCE(NEW.order_id, OLD.order_id)::text);
    RETURN NULL;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.trg_fn_order_stock_on_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    IF pg_trigger_depth() > 1 THEN 
        RETURN NEW; 
    END IF;

    IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
        PERFORM public.sync_order_stock(NEW.id);
    END IF;
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.trg_fn_trigger_bling_sync()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
    -- Dispara um HTTP POST assíncrono para processar a fila imediatamente
    PERFORM net.http_post(
        url := 'https://ppnjfawmeayynawqodkv.supabase.co/functions/v1/bling-sync-orders',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer sb_publishable_WwBEJgEAIdLna03VNofLkg_ppFnDl0N'
        ),
        body := '{}'::jsonb
    );
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.trg_normalize_user_name()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.name IS NOT NULL THEN
    NEW.name := public.format_person_name_ptbr(NEW.name);
  END IF;
  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.trg_users_normalize_email()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    IF NEW.email IS NOT NULL THEN
        NEW.email := LOWER(TRIM(NEW.email));
    END IF;
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.trigger_payment_worker()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  -- COLE SUA ANON_KEY ENTRE AS ASPAS SIMPLES ABAIXO
  anon_key text := 'sb_publishable_WwBEJgEAIdLna03VNofLkg_ppFnDl0N'; 
BEGIN
  IF NEW.status = 'PENDING' THEN
    PERFORM net.http_post(
      url := 'https://ppnjfawmeayynawqodkv.supabase.co/functions/v1/payment-worker',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || anon_key
      ),
      body := jsonb_build_object('record', row_to_json(NEW)::text)
    );
  END IF;
  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.update_campaign_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.update_logistics_config(new_config jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  INSERT INTO logistics_config (id, super_frete_token, origin_zip_code, enabled, is_sandbox, updated_at)
  VALUES (
    1,
    new_config->>'superfrete_token',
    new_config->>'origin_zip_code',
    COALESCE((new_config->>'enabled')::boolean, true),
    COALESCE((new_config->>'is_sandbox')::boolean, false),
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    super_frete_token = EXCLUDED.super_frete_token,
    origin_zip_code   = EXCLUDED.origin_zip_code,
    enabled           = EXCLUDED.enabled,
    is_sandbox       = EXCLUDED.is_sandbox,
    updated_at        = EXCLUDED.updated_at;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.update_notification_rules_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.update_stock_on_order_approved()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    item RECORD;
    prod RECORD;
    size_key TEXT;
    ordered_qty INT;
    new_qty INT;
    all_sold_out BOOLEAN;
    k TEXT;
BEGIN
    -- 1. DEBITAR ESTOQUE (Status muda para APPROVED e o anterior não era aprovado/enviado)
    IF NEW.status = 'APPROVED' AND (OLD.status IS NULL OR OLD.status NOT IN ('APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'SHIPPED', 'DELIVERED')) THEN
        FOR item IN SELECT * FROM order_items WHERE order_id = NEW.id LOOP
            -- Carrega dados atuais do produto
            SELECT * INTO prod FROM products WHERE id = item.product_id;

            IF FOUND THEN
                -- Usa selected_size ou selected_variation como chave
                size_key := COALESCE(item.selected_size, item.selected_variation);
                ordered_qty := COALESCE(item.quantity, 1);

                IF size_key IS NOT NULL AND size_key != ''
                   AND prod.variation_stock IS NOT NULL
                   AND prod.variation_stock ? size_key THEN
                    -- Produto com variação: desconta estoque da variação específica
                    new_qty := GREATEST(0, (prod.variation_stock->>size_key)::int - ordered_qty);

                    UPDATE products
                    SET variation_stock = jsonb_set(variation_stock, array[size_key], to_jsonb(new_qty)),
                        stock           = GREATEST(0, COALESCE(stock, 0) - ordered_qty)
                    WHERE id = item.product_id;

                    -- Recarrega produto atualizado para checar se todas as variações esgotaram
                    SELECT * INTO prod FROM products WHERE id = item.product_id;

                    -- Verifica se existe alguma variação ainda com estoque > 0
                    all_sold_out := TRUE;
                    FOR k IN SELECT jsonb_object_keys(prod.variation_stock) LOOP
                        IF (prod.variation_stock->>k)::int > 0 THEN
                            all_sold_out := FALSE;
                        END IF;
                    END LOOP;

                    -- Se todas as variações esgotaram, desativa o produto
                    IF all_sold_out THEN
                        UPDATE products SET is_enabled = FALSE WHERE id = item.product_id;
                    END IF;

                ELSE
                    -- Produto sem variação: desconta estoque global
                    new_qty := GREATEST(0, COALESCE(prod.stock, 0) - ordered_qty);
                    UPDATE products
                    SET stock      = new_qty,
                        is_enabled = CASE WHEN new_qty <= 0 THEN FALSE ELSE is_enabled END
                    WHERE id = item.product_id;
                END IF;
            END IF;
        END LOOP;

    -- 2. DEVOLVER ESTOQUE (Status muda para CANCELLED/REFUNDED e o anterior era aprovado/enviado)
    ELSIF NEW.status IN ('CANCELLED', 'REFUNDED') AND OLD.status IN ('APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'SHIPPED', 'DELIVERED') THEN
        FOR item IN SELECT * FROM order_items WHERE order_id = NEW.id LOOP
            -- Carrega dados atuais do produto
            SELECT * INTO prod FROM products WHERE id = item.product_id;

            IF FOUND THEN
                -- Usa selected_size ou selected_variation como chave
                size_key := COALESCE(item.selected_size, item.selected_variation);
                ordered_qty := COALESCE(item.quantity, 1);

                IF size_key IS NOT NULL AND size_key != ''
                   AND prod.variation_stock IS NOT NULL
                   AND prod.variation_stock ? size_key THEN
                    -- Devolve estoque para a variação correspondente
                    new_qty := COALESCE((prod.variation_stock->>size_key)::int, 0) + ordered_qty;

                    UPDATE products
                    SET variation_stock = jsonb_set(variation_stock, array[size_key], to_jsonb(new_qty)),
                        stock           = COALESCE(stock, 0) + ordered_qty,
                        is_enabled      = TRUE -- Reativa o produto se estava desativado
                    WHERE id = item.product_id;

                ELSE
                    -- Devolve estoque global
                    new_qty := COALESCE(prod.stock, 0) + ordered_qty;
                    UPDATE products
                    SET stock      = new_qty,
                        is_enabled = TRUE -- Reativa o produto se estava desativado
                    WHERE id = item.product_id;
                END IF;
            END IF;
        END LOOP;
    END IF;

    RETURN NEW;
END;
$function$
;

-- ----------------------------------------------------------------------------
-- 8. VIEWS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public."relatorio_afiliados_gestores" WITH (security_invoker=true) AS
 SELECT u.affiliate_code AS codigo,
    u.name AS afiliado,
    u.email AS email_afiliado,
    u.phone,
    u.role,
    u.created_at AS data_adesao,
        CASE
            WHEN u.role = 'AFFILIATE'::user_role THEN COALESCE((s.rules ->> 'GOAL_AFFILIATE'::text)::numeric, 50::numeric)
            WHEN u.role = 'MANAGER'::user_role THEN COALESCE((s.rules ->> 'GOAL_MANAGER_PERSONAL'::text)::numeric, 50::numeric)
            ELSE 0::numeric
        END AS meta_venda_afiliado,
    m1.name AS gestor_geracao_1,
    m1.role AS cargo_gestor_1,
        CASE
            WHEN m1.role = 'MANAGER'::user_role THEN COALESCE(NULLIF(m1.team_goal, 0::numeric), (s.rules ->> 'GOAL_MANAGER_TEAM'::text)::numeric, 5000::numeric)
            ELSE NULL::numeric
        END AS meta_equipe_gestor_1,
        CASE
            WHEN m1.role = 'MANAGER'::user_role THEN COALESCE((s.rules ->> 'GOAL_MANAGER_PERSONAL'::text)::numeric, 50::numeric)
            ELSE NULL::numeric
        END AS meta_pessoal_gestor_1,
    m2.name AS gestor_geracao_2,
    m2.role AS cargo_gestor_2,
    m3.name AS gestor_geracao_3,
    m3.role AS cargo_gestor_3,
    m4.name AS gestor_geracao_4,
    m4.role AS cargo_gestor_4
   FROM users u
     LEFT JOIN users m1 ON u.manager_id = m1.id
     LEFT JOIN users m2 ON m1.manager_id = m2.id
     LEFT JOIN users m3 ON m2.manager_id = m3.id
     LEFT JOIN users m4 ON m3.manager_id = m4.id
     LEFT JOIN ( SELECT app_settings.rules
           FROM app_settings
          WHERE app_settings.id = 'default'::text
         LIMIT 1) s ON true;;

CREATE OR REPLACE VIEW public."vw_campanhas" WITH (security_invoker=on) AS
 SELECT name,
    objective,
    start_date,
    created_at,
    end_date,
    target_type,
    discount_percentage
   FROM campaigns c;;

CREATE OR REPLACE VIEW public."vw_kit_commission_audit" AS
 SELECT o.id AS order_id,
    o.status AS order_status,
    o.created_at,
    count(oi.*) AS total_items,
    count(*) FILTER (WHERE fn_is_kit_item(oi.product_id, p.name, oi.selected_variation, p.is_adhesion_kit, p.is_marketing_kit)) AS kit_items,
    ( SELECT COALESCE(sum(c.amount), 0::numeric) AS "coalesce"
           FROM commissions c
          WHERE c.order_id = o.id) AS commission_total,
    ( SELECT COALESCE(sum(c.amount), 0::numeric) AS "coalesce"
           FROM commissions c
          WHERE c.order_id = o.id AND (c.status::text <> ALL (ARRAY['PENDING'::text, 'BLOCKED'::text]))) AS commission_protected
   FROM orders o
     JOIN order_items oi ON oi.order_id = o.id
     LEFT JOIN products p ON p.id = oi.product_id
  WHERE (EXISTS ( SELECT 1
           FROM commissions c
          WHERE c.order_id = o.id))
  GROUP BY o.id, o.status, o.created_at
 HAVING count(*) FILTER (WHERE fn_is_kit_item(oi.product_id, p.name, oi.selected_variation, p.is_adhesion_kit, p.is_marketing_kit)) > 0;;

CREATE OR REPLACE VIEW public."vw_powerbi_pedidos" WITH (security_invoker=on) AS
 WITH order_metrics AS (
         SELECT order_items.order_id,
            sum(order_items.price * order_items.quantity::numeric) AS items_sum
           FROM order_items
          GROUP BY order_items.order_id
        )
 SELECT o.id AS pedido_id,
    to_char((o.created_at AT TIME ZONE 'America/Sao_Paulo'::text), 'DD/MM/YYYY HH24:MI'::text) AS data_compra,
    date((o.created_at AT TIME ZONE 'America/Sao_Paulo'::text)) AS data_compra_date,
    EXTRACT(year FROM (o.created_at AT TIME ZONE 'America/Sao_Paulo'::text))::integer AS ano,
    EXTRACT(month FROM (o.created_at AT TIME ZONE 'America/Sao_Paulo'::text))::integer AS mes,
    COALESCE(cu.name, o.customer_name) AS cliente_nome,
    o.customer_email AS cliente_email,
    cu.phone AS cliente_telefone,
    COALESCE(cu.address ->> 'city'::text, ''::text) ||
        CASE
            WHEN (cu.address ->> 'state'::text) IS NOT NULL THEN ' - '::text || (cu.address ->> 'state'::text)
            ELSE ''::text
        END AS cliente_cidade_estado,
    cat.name AS produto_categoria,
    p.name AS produto_nome,
    COALESCE(p.variation_skus ->> oi.selected_size, p.variation_skus ->> oi.selected_variation, p.sku) AS produto_sku,
    NULLIF(oi.selected_size, ''::text) AS variacao_tamanho,
    NULLIF(oi.selected_variation, ''::text) AS variacao_cor_aroma,
    oi.quantity AS quantidade,
    round(calc_table.preco_tabela_unitario, 2) AS preco_tabela_unitario,
    round(oi.price *
        CASE
            WHEN om.items_sum > 0::numeric THEN (o.total - COALESCE(o.shipping_cost, 0::numeric)) / om.items_sum
            ELSE 1::numeric
        END, 2) AS preco_pago_unitario,
    round(oi.price * oi.quantity::numeric *
        CASE
            WHEN om.items_sum > 0::numeric THEN (o.total - COALESCE(o.shipping_cost, 0::numeric)) / om.items_sum
            ELSE 1::numeric
        END, 2) AS valor_total_item,
    round((calc_table.preco_tabela_unitario - oi.price *
        CASE
            WHEN om.items_sum > 0::numeric THEN (o.total - COALESCE(o.shipping_cost, 0::numeric)) / om.items_sum
            ELSE 1::numeric
        END) * oi.quantity::numeric, 2) AS desconto_item,
        CASE
            WHEN calc_table.preco_tabela_unitario > 0::numeric THEN round((calc_table.preco_tabela_unitario - oi.price *
            CASE
                WHEN om.items_sum > 0::numeric THEN (o.total - COALESCE(o.shipping_cost, 0::numeric)) / om.items_sum
                ELSE 1::numeric
            END) / calc_table.preco_tabela_unitario * 100::numeric, 1)
            ELSE 0::numeric
        END AS desconto_percentual,
    round(o.total, 2) AS total_pedido,
    round(COALESCE(o.shipping_cost, 0::numeric), 2) AS valor_frete,
    o.coupon_code AS cupom_utilizado,
    o.status AS status_pedido,
    o.payment_method AS forma_pagamento,
    COALESCE(o.installments, 1) AS parcelas,
    o.tracking_code AS codigo_rastreio,
    o.carrier AS transportadora,
    o.estimated_delivery AS previsao_entrega,
    ua.name AS afiliado_nome,
    ua.email AS afiliado_email,
    ua.affiliate_code AS afiliado_codigo,
    ua.role AS afiliado_cargo,
    o.commission_calculated AS comissao_calculada,
    round(COALESCE(comm_af.amount, 0::numeric), 2) AS comissao_afiliado,
    ug1.name AS g1_nome,
    round(COALESCE(comm_g1.amount, 0::numeric), 2) AS g1_comissao,
    ug2.name AS g2_nome,
    round(COALESCE(comm_g2.amount, 0::numeric), 2) AS g2_comissao,
    ug3.name AS g3_nome,
    round(COALESCE(comm_g3.amount, 0::numeric), 2) AS g3_comissao,
    ug4.name AS g4_nome,
    round(COALESCE(comm_g4.amount, 0::numeric), 2) AS g4_comissao,
    um.name AS gestor_nome,
    um.email AS gestor_email,
    round(COALESCE(comm_mg.amount, 0::numeric), 2) AS comissao_gestor
   FROM orders o
     JOIN order_items oi ON oi.order_id = o.id
     LEFT JOIN order_metrics om ON om.order_id = o.id
     LEFT JOIN products p ON p.id = oi.product_id
     LEFT JOIN categories cat ON cat.id = p.category_id
     LEFT JOIN users cu ON cu.id = o.customer_id
     LEFT JOIN users ua ON ua.id = o.affiliate_id
     LEFT JOIN users um ON um.id = o.manager_id
     LEFT JOIN users ug1 ON ug1.id = ua.manager_id
     LEFT JOIN users ug2 ON ug2.id = ug1.manager_id
     LEFT JOIN users ug3 ON ug3.id = ug2.manager_id
     LEFT JOIN users ug4 ON ug4.id = ug3.manager_id
     LEFT JOIN commissions comm_af ON comm_af.order_id = o.id AND comm_af.user_id = o.affiliate_id AND comm_af.type = 'DIRECT'::commission_type
     LEFT JOIN commissions comm_g1 ON comm_g1.order_id = o.id AND comm_g1.user_id = ug1.id AND comm_g1.type = 'INDIRECT'::commission_type
     LEFT JOIN commissions comm_g2 ON comm_g2.order_id = o.id AND comm_g2.user_id = ug2.id AND comm_g2.type = 'INDIRECT'::commission_type
     LEFT JOIN commissions comm_g3 ON comm_g3.order_id = o.id AND comm_g3.user_id = ug3.id AND comm_g3.type = 'INDIRECT'::commission_type
     LEFT JOIN commissions comm_g4 ON comm_g4.order_id = o.id AND comm_g4.user_id = ug4.id AND comm_g4.type = 'INDIRECT'::commission_type
     LEFT JOIN commissions comm_mg ON comm_mg.order_id = o.id AND comm_mg.user_id = o.manager_id AND comm_mg.type = 'INDIRECT'::commission_type
     CROSS JOIN LATERAL ( SELECT
                CASE
                    WHEN oi.price > p.price THEN COALESCE(( SELECT val.value::text::numeric AS value
                       FROM jsonb_array_elements(p.size_prices) val(value)
                      WHERE val.value::text::numeric >= oi.price
                      ORDER BY (val.value::text::numeric)
                     LIMIT 1), oi.price)
                    ELSE p.price
                END AS preco_tabela_unitario) calc_table
  WHERE o.status <> 'CANCELLED'::order_status;;

-- ----------------------------------------------------------------------------
-- 9. TRIGGERS (public, auth, storage)
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS "on_auth_user_created" ON "auth"."users";
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_auth_user();
DROP TRIGGER IF EXISTS "trg_bling_queue_insert" ON "public"."bling_order_queue";
CREATE TRIGGER trg_bling_queue_insert AFTER INSERT ON public.bling_order_queue FOR EACH ROW EXECUTE FUNCTION trg_fn_trigger_bling_sync();
DROP TRIGGER IF EXISTS "trg_campaigns_updated_at" ON "public"."campaigns";
CREATE TRIGGER trg_campaigns_updated_at BEFORE UPDATE ON public.campaigns FOR EACH ROW EXECUTE FUNCTION update_campaign_updated_at();
DROP TRIGGER IF EXISTS "trg_notification_rules_updated_at" ON "public"."notification_rules";
CREATE TRIGGER trg_notification_rules_updated_at BEFORE UPDATE ON public.notification_rules FOR EACH ROW EXECUTE FUNCTION update_notification_rules_updated_at();
DROP TRIGGER IF EXISTS "trg_order_items_stock_sync" ON "public"."order_items";
CREATE TRIGGER trg_order_items_stock_sync AFTER INSERT OR DELETE OR UPDATE OF quantity, selected_size, product_id ON public.order_items FOR EACH ROW EXECUTE FUNCTION trg_fn_order_items_stock();
DROP TRIGGER IF EXISTS "tr_enqueue_bling_order" ON "public"."orders";
CREATE TRIGGER tr_enqueue_bling_order AFTER INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION enqueue_bling_order();
DROP TRIGGER IF EXISTS "tr_sync_affiliate_request_payment" ON "public"."orders";
CREATE TRIGGER tr_sync_affiliate_request_payment AFTER UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION sync_affiliate_request_payment();
DROP TRIGGER IF EXISTS "trg_orders_calculate_commissions" ON "public"."orders";
CREATE TRIGGER trg_orders_calculate_commissions AFTER INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION trg_fn_calculate_order_commissions();
DROP TRIGGER IF EXISTS "trg_orders_enqueue_to_bling" ON "public"."orders";
CREATE TRIGGER trg_orders_enqueue_to_bling AFTER INSERT OR UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION trg_fn_enqueue_order_to_bling();
DROP TRIGGER IF EXISTS "trg_orders_stock_sync" ON "public"."orders";
CREATE TRIGGER trg_orders_stock_sync AFTER INSERT OR UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION trg_fn_order_stock_on_status();
DROP TRIGGER IF EXISTS "on_payment_queue_insert" ON "public"."payment_queue";
CREATE TRIGGER on_payment_queue_insert AFTER INSERT ON public.payment_queue FOR EACH ROW EXECUTE FUNCTION trigger_payment_worker();
DROP TRIGGER IF EXISTS "trg_users_normalize_email_trigger" ON "public"."users";
CREATE TRIGGER trg_users_normalize_email_trigger BEFORE INSERT OR UPDATE OF email ON public.users FOR EACH ROW EXECUTE FUNCTION trg_users_normalize_email();
ALTER TABLE "public"."users" DISABLE TRIGGER "trg_users_normalize_email_trigger";
DROP TRIGGER IF EXISTS "trg_users_normalize_name" ON "public"."users";
CREATE TRIGGER trg_users_normalize_name BEFORE INSERT OR UPDATE OF name ON public.users FOR EACH ROW EXECUTE FUNCTION trg_normalize_user_name();

-- ----------------------------------------------------------------------------
-- 10. ROW LEVEL SECURITY & POLICIES
-- ----------------------------------------------------------------------------
ALTER TABLE public."affiliate_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."app_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."bling_config" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."bling_order_queue" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."campaigns" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."cart_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."categories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."commission_tiers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."commissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."contract_acceptances" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."contracts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."coupons" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."home_comercial_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."invitation_links" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."logistics_config" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."notification_rules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."order_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."orders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."payment_config" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."payment_queue" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."performance_tracking" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."products" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."site_customization" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."site_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."stock_movements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."testimonials" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."user_cards" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."whatsapp_config" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."whatsapp_notification_log" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."withdrawal_requests" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin Delete Affiliate Requests" ON "public"."affiliate_requests";
CREATE POLICY "Admin Delete Affiliate Requests" ON "public"."affiliate_requests" AS PERMISSIVE FOR DELETE TO public USING ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role));
DROP POLICY IF EXISTS "Admin Modify Affiliate Requests" ON "public"."affiliate_requests";
CREATE POLICY "Admin Modify Affiliate Requests" ON "public"."affiliate_requests" AS PERMISSIVE FOR UPDATE TO public USING ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role));
DROP POLICY IF EXISTS "Insert Affiliate Requests" ON "public"."affiliate_requests";
CREATE POLICY "Insert Affiliate Requests" ON "public"."affiliate_requests" AS PERMISSIVE FOR INSERT TO public WITH CHECK (true);
DROP POLICY IF EXISTS "Public Read Own Affiliate Request" ON "public"."affiliate_requests";
CREATE POLICY "Public Read Own Affiliate Request" ON "public"."affiliate_requests" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Public can update pending_payment requests" ON "public"."affiliate_requests";
CREATE POLICY "Public can update pending_payment requests" ON "public"."affiliate_requests" AS PERMISSIVE FOR UPDATE TO public USING ((status = 'PENDING_PAYMENT'::text)) WITH CHECK ((status = 'PENDING_PAYMENT'::text));
DROP POLICY IF EXISTS "View Affiliate Requests" ON "public"."affiliate_requests";
CREATE POLICY "View Affiliate Requests" ON "public"."affiliate_requests" AS PERMISSIVE FOR SELECT TO public USING (((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role)))) OR (manager_id = ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid())))));
DROP POLICY IF EXISTS "affiliate_requests_anon_insert" ON "public"."affiliate_requests";
CREATE POLICY "affiliate_requests_anon_insert" ON "public"."affiliate_requests" AS PERMISSIVE FOR INSERT TO "anon" WITH CHECK (true);
DROP POLICY IF EXISTS "affiliate_requests_anon_select" ON "public"."affiliate_requests";
CREATE POLICY "affiliate_requests_anon_select" ON "public"."affiliate_requests" AS PERMISSIVE FOR SELECT TO "anon" USING (true);
DROP POLICY IF EXISTS "affiliate_requests_anon_update" ON "public"."affiliate_requests";
CREATE POLICY "affiliate_requests_anon_update" ON "public"."affiliate_requests" AS PERMISSIVE FOR UPDATE TO "anon" USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "affiliate_requests_auth_all" ON "public"."affiliate_requests";
CREATE POLICY "affiliate_requests_auth_all" ON "public"."affiliate_requests" AS PERMISSIVE FOR ALL TO "authenticated" USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public Read Settings" ON "public"."app_settings";
CREATE POLICY "Public Read Settings" ON "public"."app_settings" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Public can read app settings" ON "public"."app_settings";
CREATE POLICY "Public can read app settings" ON "public"."app_settings" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Staff Modify Settings" ON "public"."app_settings";
CREATE POLICY "Staff Modify Settings" ON "public"."app_settings" AS PERMISSIVE FOR ALL TO "authenticated" USING ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = ANY (ARRAY['ADMIN'::user_role, 'MANAGER'::user_role]))) WITH CHECK ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = ANY (ARRAY['ADMIN'::user_role, 'MANAGER'::user_role])));
DROP POLICY IF EXISTS "Staff full access to bling_config" ON "public"."bling_config";
CREATE POLICY "Staff full access to bling_config" ON "public"."bling_config" AS PERMISSIVE FOR ALL TO "authenticated" USING ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = ANY (ARRAY['ADMIN'::user_role, 'MANAGER'::user_role]))) WITH CHECK ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = ANY (ARRAY['ADMIN'::user_role, 'MANAGER'::user_role])));
DROP POLICY IF EXISTS "bling_config_admin_only" ON "public"."bling_config";
CREATE POLICY "bling_config_admin_only" ON "public"."bling_config" AS PERMISSIVE FOR ALL TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "Admin full access to bling_order_queue" ON "public"."bling_order_queue";
CREATE POLICY "Admin full access to bling_order_queue" ON "public"."bling_order_queue" AS PERMISSIVE FOR ALL TO public USING ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role));
DROP POLICY IF EXISTS "Public insert to bling_order_queue" ON "public"."bling_order_queue";
CREATE POLICY "Public insert to bling_order_queue" ON "public"."bling_order_queue" AS PERMISSIVE FOR INSERT TO public WITH CHECK (true);
DROP POLICY IF EXISTS "Admins controlam campanhas" ON "public"."campaigns";
CREATE POLICY "Admins controlam campanhas" ON "public"."campaigns" AS PERMISSIVE FOR ALL TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "Leitura publica de campanhas" ON "public"."campaigns";
CREATE POLICY "Leitura publica de campanhas" ON "public"."campaigns" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Users can manage their own cart" ON "public"."cart_items";
CREATE POLICY "Users can manage their own cart" ON "public"."cart_items" AS PERMISSIVE FOR ALL TO public USING ((user_id IN ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid()))));
DROP POLICY IF EXISTS "Admin Modify Categories" ON "public"."categories";
CREATE POLICY "Admin Modify Categories" ON "public"."categories" AS PERMISSIVE FOR ALL TO "authenticated" USING ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role)) WITH CHECK ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role));
DROP POLICY IF EXISTS "Public Read Categories" ON "public"."categories";
CREATE POLICY "Public Read Categories" ON "public"."categories" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Public can read categories" ON "public"."categories";
CREATE POLICY "Public can read categories" ON "public"."categories" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Public categories are readable by everyone" ON "public"."categories";
CREATE POLICY "Public categories are readable by everyone" ON "public"."categories" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Public Read Tiers" ON "public"."commission_tiers";
CREATE POLICY "Public Read Tiers" ON "public"."commission_tiers" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Staff Modify Tiers" ON "public"."commission_tiers";
CREATE POLICY "Staff Modify Tiers" ON "public"."commission_tiers" AS PERMISSIVE FOR ALL TO "authenticated" USING ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = ANY (ARRAY['ADMIN'::user_role, 'MANAGER'::user_role]))) WITH CHECK ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = ANY (ARRAY['ADMIN'::user_role, 'MANAGER'::user_role])));
DROP POLICY IF EXISTS "Admin Modify Commissions" ON "public"."commissions";
CREATE POLICY "Admin Modify Commissions" ON "public"."commissions" AS PERMISSIVE FOR ALL TO public USING ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role));
DROP POLICY IF EXISTS "Anyone can read commissions" ON "public"."commissions";
CREATE POLICY "Anyone can read commissions" ON "public"."commissions" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Users can view own commissions" ON "public"."commissions";
CREATE POLICY "Users can view own commissions" ON "public"."commissions" AS PERMISSIVE FOR SELECT TO public USING ((user_id = ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1)));
DROP POLICY IF EXISTS "View Commissions" ON "public"."commissions";
CREATE POLICY "View Commissions" ON "public"."commissions" AS PERMISSIVE FOR SELECT TO public USING (((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role) OR (user_id = ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid()))) OR (user_id IN ( SELECT users.id
   FROM users
  WHERE (users.manager_id = ( SELECT users_1.id
           FROM users users_1
          WHERE (users_1.auth_id = auth.uid())))))));
DROP POLICY IF EXISTS "commissions_select_own" ON "public"."commissions";
CREATE POLICY "commissions_select_own" ON "public"."commissions" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((user_id IN ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid()))));
DROP POLICY IF EXISTS "system_can_insert_commissions" ON "public"."commissions";
CREATE POLICY "system_can_insert_commissions" ON "public"."commissions" AS PERMISSIVE FOR INSERT TO public WITH CHECK (true);
DROP POLICY IF EXISTS "system_can_update_commissions" ON "public"."commissions";
CREATE POLICY "system_can_update_commissions" ON "public"."commissions" AS PERMISSIVE FOR UPDATE TO public USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow authenticated insert own acceptances" ON "public"."contract_acceptances";
CREATE POLICY "Allow authenticated insert own acceptances" ON "public"."contract_acceptances" AS PERMISSIVE FOR INSERT TO public WITH CHECK (((auth.uid())::text = user_id));
DROP POLICY IF EXISTS "Allow authenticated read own acceptances" ON "public"."contract_acceptances";
CREATE POLICY "Allow authenticated read own acceptances" ON "public"."contract_acceptances" AS PERMISSIVE FOR SELECT TO public USING ((((auth.uid())::text = user_id) OR (EXISTS ( SELECT 1
   FROM users
  WHERE ((users.id = (auth.uid())::text) AND (users.role = 'ADMIN'::user_role))))));
DROP POLICY IF EXISTS "Usuários podem ver seus próprios aceites" ON "public"."contract_acceptances";
CREATE POLICY "Usuários podem ver seus próprios aceites" ON "public"."contract_acceptances" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((auth.uid())::text = user_id));
DROP POLICY IF EXISTS "Admin_Access_Contracts_Final" ON "public"."contracts";
CREATE POLICY "Admin_Access_Contracts_Final" ON "public"."contracts" AS PERMISSIVE FOR ALL TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM users
  WHERE (((users.auth_id)::text = (auth.uid())::text) AND ((users.role)::text ~~* 'ADMIN%'::text))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM users
  WHERE (((users.auth_id)::text = (auth.uid())::text) AND ((users.role)::text ~~* 'ADMIN%'::text)))));
DROP POLICY IF EXISTS "Admins podem atualizar contratos" ON "public"."contracts";
CREATE POLICY "Admins podem atualizar contratos" ON "public"."contracts" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.id = (auth.uid())::text) AND (users.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "Admins podem deletar contratos" ON "public"."contracts";
CREATE POLICY "Admins podem deletar contratos" ON "public"."contracts" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.id = (auth.uid())::text) AND (users.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "Admins podem inserir contratos" ON "public"."contracts";
CREATE POLICY "Admins podem inserir contratos" ON "public"."contracts" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.id = (auth.uid())::text) AND (users.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "Allow admin full access contracts" ON "public"."contracts";
CREATE POLICY "Allow admin full access contracts" ON "public"."contracts" AS PERMISSIVE FOR ALL TO public USING ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.id = (auth.uid())::text) AND (users.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "Allow public read-active contract" ON "public"."contracts";
CREATE POLICY "Allow public read-active contract" ON "public"."contracts" AS PERMISSIVE FOR SELECT TO public USING ((is_active = true));
DROP POLICY IF EXISTS "Leitura pública de contratos" ON "public"."contracts";
CREATE POLICY "Leitura pública de contratos" ON "public"."contracts" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
DROP POLICY IF EXISTS "Permitir leitura de contratos para usuários autenticados" ON "public"."contracts";
CREATE POLICY "Permitir leitura de contratos para usuários autenticados" ON "public"."contracts" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
DROP POLICY IF EXISTS "Admin Modify Coupons" ON "public"."coupons";
CREATE POLICY "Admin Modify Coupons" ON "public"."coupons" AS PERMISSIVE FOR ALL TO "authenticated" USING ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role)) WITH CHECK ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role));
DROP POLICY IF EXISTS "Admins can delete coupons" ON "public"."coupons";
CREATE POLICY "Admins can delete coupons" ON "public"."coupons" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "Admins can insert coupons" ON "public"."coupons";
CREATE POLICY "Admins can insert coupons" ON "public"."coupons" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "Admins can update coupons" ON "public"."coupons";
CREATE POLICY "Admins can update coupons" ON "public"."coupons" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "Public Read Coupons" ON "public"."coupons";
CREATE POLICY "Public Read Coupons" ON "public"."coupons" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Permitir controle total para administradores" ON "public"."home_comercial_versions";
CREATE POLICY "Permitir controle total para administradores" ON "public"."home_comercial_versions" AS PERMISSIVE FOR ALL TO public USING ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "Permitir leitura pública da versão ativa" ON "public"."home_comercial_versions";
CREATE POLICY "Permitir leitura pública da versão ativa" ON "public"."home_comercial_versions" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Managers and admins can insert invitation links" ON "public"."invitation_links";
CREATE POLICY "Managers and admins can insert invitation links" ON "public"."invitation_links" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = ANY (ARRAY['MANAGER'::user_role, 'ADMIN'::user_role])));
DROP POLICY IF EXISTS "Managers can insert their own links" ON "public"."invitation_links";
CREATE POLICY "Managers can insert their own links" ON "public"."invitation_links" AS PERMISSIVE FOR INSERT TO public WITH CHECK ((manager_id IN ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid()))));
DROP POLICY IF EXISTS "Managers can manage their own invitation links" ON "public"."invitation_links";
CREATE POLICY "Managers can manage their own invitation links" ON "public"."invitation_links" AS PERMISSIVE FOR ALL TO "authenticated" USING (((manager_id = ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1)) OR (( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role)));
DROP POLICY IF EXISTS "Managers can view their own links" ON "public"."invitation_links";
CREATE POLICY "Managers can view their own links" ON "public"."invitation_links" AS PERMISSIVE FOR SELECT TO public USING ((manager_id IN ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid()))));
DROP POLICY IF EXISTS "Public can select invitation links" ON "public"."invitation_links";
CREATE POLICY "Public can select invitation links" ON "public"."invitation_links" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Public can update pending invitation links to used" ON "public"."invitation_links";
CREATE POLICY "Public can update pending invitation links to used" ON "public"."invitation_links" AS PERMISSIVE FOR UPDATE TO public USING ((used = false)) WITH CHECK ((used = true));
DROP POLICY IF EXISTS "Public can update used status" ON "public"."invitation_links";
CREATE POLICY "Public can update used status" ON "public"."invitation_links" AS PERMISSIVE FOR UPDATE TO public USING ((used = false)) WITH CHECK (true);
DROP POLICY IF EXISTS "Public can view unused links" ON "public"."invitation_links";
CREATE POLICY "Public can view unused links" ON "public"."invitation_links" AS PERMISSIVE FOR SELECT TO public USING ((used = false));
DROP POLICY IF EXISTS "Admin Modify Logistics Config" ON "public"."logistics_config";
CREATE POLICY "Admin Modify Logistics Config" ON "public"."logistics_config" AS PERMISSIVE FOR ALL TO "authenticated" USING ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role)) WITH CHECK ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role));
DROP POLICY IF EXISTS "Public Read Logistics Config" ON "public"."logistics_config";
CREATE POLICY "Public Read Logistics Config" ON "public"."logistics_config" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
DROP POLICY IF EXISTS "Public Read Logistics Config (Anon)" ON "public"."logistics_config";
CREATE POLICY "Public Read Logistics Config (Anon)" ON "public"."logistics_config" AS PERMISSIVE FOR SELECT TO "anon" USING (true);
DROP POLICY IF EXISTS "Admin full access notification_rules" ON "public"."notification_rules";
CREATE POLICY "Admin full access notification_rules" ON "public"."notification_rules" AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow update for users" ON "public"."order_items";
CREATE POLICY "Allow update for users" ON "public"."order_items" AS PERMISSIVE FOR UPDATE TO public USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public Insert Order Items" ON "public"."order_items";
CREATE POLICY "Public Insert Order Items" ON "public"."order_items" AS PERMISSIVE FOR INSERT TO public WITH CHECK (true);
DROP POLICY IF EXISTS "Public can insert order items" ON "public"."order_items";
CREATE POLICY "Public can insert order items" ON "public"."order_items" AS PERMISSIVE FOR INSERT TO public WITH CHECK (true);
DROP POLICY IF EXISTS "Public can view their own items via ID" ON "public"."order_items";
CREATE POLICY "Public can view their own items via ID" ON "public"."order_items" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "View Order Items" ON "public"."order_items";
CREATE POLICY "View Order Items" ON "public"."order_items" AS PERMISSIVE FOR SELECT TO public USING ((EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = order_items.order_id) AND ((( SELECT users.role
           FROM users
          WHERE (users.auth_id = auth.uid())
         LIMIT 1) = 'ADMIN'::user_role) OR (o.customer_id = ( SELECT users.id
           FROM users
          WHERE (users.auth_id = auth.uid()))) OR (o.affiliate_id = ( SELECT users.id
           FROM users
          WHERE (users.auth_id = auth.uid()))))))));
DROP POLICY IF EXISTS "Admin Update Orders" ON "public"."orders";
CREATE POLICY "Admin Update Orders" ON "public"."orders" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role)) WITH CHECK ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role));
DROP POLICY IF EXISTS "Customer Update Own Order Payment Method" ON "public"."orders";
CREATE POLICY "Customer Update Own Order Payment Method" ON "public"."orders" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((customer_id = ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid())))) WITH CHECK ((customer_id = ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid()))));
DROP POLICY IF EXISTS "Public Insert Orders" ON "public"."orders";
CREATE POLICY "Public Insert Orders" ON "public"."orders" AS PERMISSIVE FOR INSERT TO public WITH CHECK (true);
DROP POLICY IF EXISTS "Public can insert orders" ON "public"."orders";
CREATE POLICY "Public can insert orders" ON "public"."orders" AS PERMISSIVE FOR INSERT TO public WITH CHECK (true);
DROP POLICY IF EXISTS "Public can update pending guest orders" ON "public"."orders";
CREATE POLICY "Public can update pending guest orders" ON "public"."orders" AS PERMISSIVE FOR UPDATE TO public USING (((status = 'PENDING'::order_status) AND (customer_id IS NULL))) WITH CHECK (((status = 'PENDING'::order_status) AND (customer_id IS NULL)));
DROP POLICY IF EXISTS "Public can view their own orders via ID" ON "public"."orders";
CREATE POLICY "Public can view their own orders via ID" ON "public"."orders" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "View Orders" ON "public"."orders";
CREATE POLICY "View Orders" ON "public"."orders" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = ANY (ARRAY['ADMIN'::user_role, 'MANAGER'::user_role])) OR (customer_id = ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid()))) OR (affiliate_id = ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid()))) OR (manager_id = ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid())))));
DROP POLICY IF EXISTS "orders_select_own_or_affiliate" ON "public"."orders";
CREATE POLICY "orders_select_own_or_affiliate" ON "public"."orders" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((customer_id IN ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid()))) OR (affiliate_id IN ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid()))) OR (manager_id IN ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid())))));
DROP POLICY IF EXISTS "Admin Modify Payment Config" ON "public"."payment_config";
CREATE POLICY "Admin Modify Payment Config" ON "public"."payment_config" AS PERMISSIVE FOR ALL TO "authenticated" USING ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role)) WITH CHECK ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role));
DROP POLICY IF EXISTS "Allow anon select" ON "public"."payment_config";
CREATE POLICY "Allow anon select" ON "public"."payment_config" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (true);
DROP POLICY IF EXISTS "payment_config_admin_full" ON "public"."payment_config";
CREATE POLICY "payment_config_admin_full" ON "public"."payment_config" AS PERMISSIVE FOR ALL TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "Permitir insercao na fila" ON "public"."payment_queue";
CREATE POLICY "Permitir insercao na fila" ON "public"."payment_queue" AS PERMISSIVE FOR INSERT TO "anon", "authenticated" WITH CHECK (true);
DROP POLICY IF EXISTS "Permitir leitura da fila" ON "public"."payment_queue";
CREATE POLICY "Permitir leitura da fila" ON "public"."payment_queue" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (true);
DROP POLICY IF EXISTS "admin_all_perf" ON "public"."performance_tracking";
CREATE POLICY "admin_all_perf" ON "public"."performance_tracking" AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "perf_tracking_no_access" ON "public"."performance_tracking";
CREATE POLICY "perf_tracking_no_access" ON "public"."performance_tracking" AS PERMISSIVE FOR SELECT TO "authenticated" USING (false);
DROP POLICY IF EXISTS "Admin Modify Products" ON "public"."products";
CREATE POLICY "Admin Modify Products" ON "public"."products" AS PERMISSIVE FOR ALL TO "authenticated" USING ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role)) WITH CHECK ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role));
DROP POLICY IF EXISTS "Public Read Products" ON "public"."products";
CREATE POLICY "Public Read Products" ON "public"."products" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Public can read products" ON "public"."products";
CREATE POLICY "Public can read products" ON "public"."products" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Public products are readable by everyone" ON "public"."products";
CREATE POLICY "Public products are readable by everyone" ON "public"."products" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Admin Modify Customization" ON "public"."site_customization";
CREATE POLICY "Admin Modify Customization" ON "public"."site_customization" AS PERMISSIVE FOR ALL TO "authenticated" USING ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role)) WITH CHECK ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role));
DROP POLICY IF EXISTS "Public Read Customization" ON "public"."site_customization";
CREATE POLICY "Public Read Customization" ON "public"."site_customization" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Public can read customization" ON "public"."site_customization";
CREATE POLICY "Public can read customization" ON "public"."site_customization" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Site customization is readable by everyone" ON "public"."site_customization";
CREATE POLICY "Site customization is readable by everyone" ON "public"."site_customization" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "site_events_admin_select" ON "public"."site_events";
CREATE POLICY "site_events_admin_select" ON "public"."site_events" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "site_events_insert_all" ON "public"."site_events";
CREATE POLICY "site_events_insert_all" ON "public"."site_events" AS PERMISSIVE FOR INSERT TO public WITH CHECK (true);
DROP POLICY IF EXISTS "Approved testimonials are readable by everyone" ON "public"."testimonials";
CREATE POLICY "Approved testimonials are readable by everyone" ON "public"."testimonials" AS PERMISSIVE FOR SELECT TO public USING ((status = 'APPROVED'::text));
DROP POLICY IF EXISTS "Authenticated users can insert testimonials" ON "public"."testimonials";
CREATE POLICY "Authenticated users can insert testimonials" ON "public"."testimonials" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (true);
DROP POLICY IF EXISTS "Permitir inserção de depoimentos por clientes" ON "public"."testimonials";
CREATE POLICY "Permitir inserção de depoimentos por clientes" ON "public"."testimonials" AS PERMISSIVE FOR INSERT TO public WITH CHECK ((auth.role() = 'authenticated'::text));
DROP POLICY IF EXISTS "Permitir leitura de depoimentos" ON "public"."testimonials";
CREATE POLICY "Permitir leitura de depoimentos" ON "public"."testimonials" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Public Read Testimonials" ON "public"."testimonials";
CREATE POLICY "Public Read Testimonials" ON "public"."testimonials" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Public can read testimonials" ON "public"."testimonials";
CREATE POLICY "Public can read testimonials" ON "public"."testimonials" AS PERMISSIVE FOR SELECT TO public USING ((status = 'APPROVED'::text));
DROP POLICY IF EXISTS "Staff Modify Testimonials" ON "public"."testimonials";
CREATE POLICY "Staff Modify Testimonials" ON "public"."testimonials" AS PERMISSIVE FOR ALL TO "authenticated" USING ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = ANY (ARRAY['ADMIN'::user_role, 'MANAGER'::user_role]))) WITH CHECK ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = ANY (ARRAY['ADMIN'::user_role, 'MANAGER'::user_role])));
DROP POLICY IF EXISTS "Allow anon select on user_cards" ON "public"."user_cards";
CREATE POLICY "Allow anon select on user_cards" ON "public"."user_cards" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (true);
DROP POLICY IF EXISTS "Admin Delete Users" ON "public"."users";
CREATE POLICY "Admin Delete Users" ON "public"."users" AS PERMISSIVE FOR DELETE TO public USING ((EXISTS ( SELECT 1
   FROM users users_1
  WHERE ((users_1.auth_id = auth.uid()) AND (users_1.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "Admin Update Users" ON "public"."users";
CREATE POLICY "Admin Update Users" ON "public"."users" AS PERMISSIVE FOR UPDATE TO public USING ((EXISTS ( SELECT 1
   FROM users users_1
  WHERE ((users_1.auth_id = auth.uid()) AND (users_1.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "Public Insert Users" ON "public"."users";
CREATE POLICY "Public Insert Users" ON "public"."users" AS PERMISSIVE FOR INSERT TO public WITH CHECK (true);
DROP POLICY IF EXISTS "Public Read Users" ON "public"."users";
CREATE POLICY "Public Read Users" ON "public"."users" AS PERMISSIVE FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Self Update Users" ON "public"."users";
CREATE POLICY "Self Update Users" ON "public"."users" AS PERMISSIVE FOR UPDATE TO public USING ((auth_id = auth.uid())) WITH CHECK ((auth_id = auth.uid()));
DROP POLICY IF EXISTS "User_Self_Read_AuthID" ON "public"."users";
CREATE POLICY "User_Self_Read_AuthID" ON "public"."users" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((auth_id)::text = (auth.uid())::text));
DROP POLICY IF EXISTS "users_select_own" ON "public"."users";
CREATE POLICY "users_select_own" ON "public"."users" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((auth_id = auth.uid()));
DROP POLICY IF EXISTS "users_update_own" ON "public"."users";
CREATE POLICY "users_update_own" ON "public"."users" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((auth_id = auth.uid()));
DROP POLICY IF EXISTS "Admin full access whatsapp_config" ON "public"."whatsapp_config";
CREATE POLICY "Admin full access whatsapp_config" ON "public"."whatsapp_config" AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Admin full access whatsapp_log" ON "public"."whatsapp_notification_log";
CREATE POLICY "Admin full access whatsapp_log" ON "public"."whatsapp_notification_log" AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Admin Delete Withdrawal Requests" ON "public"."withdrawal_requests";
CREATE POLICY "Admin Delete Withdrawal Requests" ON "public"."withdrawal_requests" AS PERMISSIVE FOR DELETE TO public USING ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "Admin Update Withdrawal Requests" ON "public"."withdrawal_requests";
CREATE POLICY "Admin Update Withdrawal Requests" ON "public"."withdrawal_requests" AS PERMISSIVE FOR UPDATE TO public USING ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "Admin View Withdrawal Requests" ON "public"."withdrawal_requests";
CREATE POLICY "Admin View Withdrawal Requests" ON "public"."withdrawal_requests" AS PERMISSIVE FOR SELECT TO public USING (((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role)))) OR (user_id = ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid())))));
DROP POLICY IF EXISTS "Insert Withdrawal Requests" ON "public"."withdrawal_requests";
CREATE POLICY "Insert Withdrawal Requests" ON "public"."withdrawal_requests" AS PERMISSIVE FOR INSERT TO public WITH CHECK ((user_id = ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid()))));
DROP POLICY IF EXISTS "Staff Modify Withdrawal Requests" ON "public"."withdrawal_requests";
CREATE POLICY "Staff Modify Withdrawal Requests" ON "public"."withdrawal_requests" AS PERMISSIVE FOR ALL TO "authenticated" USING ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = ANY (ARRAY['ADMIN'::user_role, 'MANAGER'::user_role]))) WITH CHECK ((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = ANY (ARRAY['ADMIN'::user_role, 'MANAGER'::user_role])));
DROP POLICY IF EXISTS "Users can create own withdrawal requests" ON "public"."withdrawal_requests";
CREATE POLICY "Users can create own withdrawal requests" ON "public"."withdrawal_requests" AS PERMISSIVE FOR INSERT TO public WITH CHECK ((EXISTS ( SELECT 1
   FROM users u
  WHERE ((u.auth_id = auth.uid()) AND (u.id = withdrawal_requests.user_id)))));
DROP POLICY IF EXISTS "Users can view own withdrawal requests" ON "public"."withdrawal_requests";
CREATE POLICY "Users can view own withdrawal requests" ON "public"."withdrawal_requests" AS PERMISSIVE FOR SELECT TO public USING ((EXISTS ( SELECT 1
   FROM users u
  WHERE ((u.auth_id = auth.uid()) AND (u.id = withdrawal_requests.user_id)))));
DROP POLICY IF EXISTS "View Withdrawal Requests" ON "public"."withdrawal_requests";
CREATE POLICY "View Withdrawal Requests" ON "public"."withdrawal_requests" AS PERMISSIVE FOR SELECT TO public USING (((( SELECT users.role
   FROM users
  WHERE (users.auth_id = auth.uid())
 LIMIT 1) = 'ADMIN'::user_role) OR (user_id = ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid())))));
DROP POLICY IF EXISTS "withdrawals_insert_own" ON "public"."withdrawal_requests";
CREATE POLICY "withdrawals_insert_own" ON "public"."withdrawal_requests" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((user_id IN ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid()))));
DROP POLICY IF EXISTS "withdrawals_select_admin" ON "public"."withdrawal_requests";
CREATE POLICY "withdrawals_select_admin" ON "public"."withdrawal_requests" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "withdrawals_select_own" ON "public"."withdrawal_requests";
CREATE POLICY "withdrawals_select_own" ON "public"."withdrawal_requests" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((user_id IN ( SELECT users.id
   FROM users
  WHERE (users.auth_id = auth.uid()))));
DROP POLICY IF EXISTS "withdrawals_update_admin" ON "public"."withdrawal_requests";
CREATE POLICY "withdrawals_update_admin" ON "public"."withdrawal_requests" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.auth_id = auth.uid()) AND (users.role = 'ADMIN'::user_role)))));
DROP POLICY IF EXISTS "Admin Delete" ON "storage"."objects";
CREATE POLICY "Admin Delete" ON "storage"."objects" AS PERMISSIVE FOR DELETE TO public USING (((bucket_id = 'onbio-images'::text) AND (auth.role() = 'authenticated'::text)));
DROP POLICY IF EXISTS "Admin Update" ON "storage"."objects";
CREATE POLICY "Admin Update" ON "storage"."objects" AS PERMISSIVE FOR UPDATE TO public USING (((bucket_id = 'onbio-images'::text) AND (auth.role() = 'authenticated'::text)));
DROP POLICY IF EXISTS "Admin Upload" ON "storage"."objects";
CREATE POLICY "Admin Upload" ON "storage"."objects" AS PERMISSIVE FOR INSERT TO public WITH CHECK (((bucket_id = 'onbio-images'::text) AND (auth.role() = 'authenticated'::text)));
DROP POLICY IF EXISTS "Allow Authenticated Delete" ON "storage"."objects";
CREATE POLICY "Allow Authenticated Delete" ON "storage"."objects" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((bucket_id = 'withdrawals'::text));
DROP POLICY IF EXISTS "Allow Authenticated Select" ON "storage"."objects";
CREATE POLICY "Allow Authenticated Select" ON "storage"."objects" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((bucket_id = 'withdrawals'::text));
DROP POLICY IF EXISTS "Allow Authenticated Upload" ON "storage"."objects";
CREATE POLICY "Allow Authenticated Upload" ON "storage"."objects" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((bucket_id = 'withdrawals'::text));
DROP POLICY IF EXISTS "Public Access" ON "storage"."objects";
CREATE POLICY "Public Access" ON "storage"."objects" AS PERMISSIVE FOR SELECT TO public USING ((bucket_id = 'onbio-images'::text));
DROP POLICY IF EXISTS "onbio-images: delete admin" ON "storage"."objects";
CREATE POLICY "onbio-images: delete admin" ON "storage"."objects" AS PERMISSIVE FOR DELETE TO public USING (((bucket_id = 'onbio-images'::text) AND (auth.role() = 'authenticated'::text)));
DROP POLICY IF EXISTS "onbio-images: leitura publica" ON "storage"."objects";
CREATE POLICY "onbio-images: leitura publica" ON "storage"."objects" AS PERMISSIVE FOR SELECT TO public USING ((bucket_id = 'onbio-images'::text));
DROP POLICY IF EXISTS "onbio-images: update admin" ON "storage"."objects";
CREATE POLICY "onbio-images: update admin" ON "storage"."objects" AS PERMISSIVE FOR UPDATE TO public WITH CHECK (((bucket_id = 'onbio-images'::text) AND (auth.role() = 'authenticated'::text)));
DROP POLICY IF EXISTS "onbio-images: upload admin" ON "storage"."objects";
CREATE POLICY "onbio-images: upload admin" ON "storage"."objects" AS PERMISSIVE FOR INSERT TO public WITH CHECK (((bucket_id = 'onbio-images'::text) AND (auth.role() = 'authenticated'::text)));

-- ----------------------------------------------------------------------------
-- 11. GRANTS
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON ROUTINES TO anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 12. STORAGE BUCKETS
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('onbio-images', 'onbio-images', true, 10485760, ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'video/mp4', 'video/webm']::text[]) ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('withdrawals', 'withdrawals', true, NULL, NULL) ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ----------------------------------------------------------------------------
-- 13. REALTIME PUBLICATION
-- ----------------------------------------------------------------------------
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public."orders";
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ----------------------------------------------------------------------------
-- 14. PG_CRON JOBS (Rewritten for target project ppnjfawmeayynawqodkv)
-- ----------------------------------------------------------------------------
DO $$ BEGIN PERFORM cron.unschedule('keep-webhook-warm'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('keep-webhook-warm', '*/10 * * * *', '
    SELECT net.http_post(
      url := ''https://ppnjfawmeayynawqodkv.supabase.co/functions/v1/mercadopago-webhook'',
      headers := ''{"Content-Type": "application/json"}''::jsonb,
      body := ''{}''::jsonb
    );
  ');
DO $$ BEGIN PERFORM cron.unschedule('cancel-pending-orders'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('cancel-pending-orders', '0 * * * *', 'SELECT public.auto_cancel_pending_orders();');
DO $$ BEGIN PERFORM cron.unschedule('auto-cancel-orders-prod'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('auto-cancel-orders-prod', '*/5 * * * *', 'SELECT public.auto_cancel_pending_orders()');
DO $$ BEGIN PERFORM cron.unschedule('sync-order-tracking-job'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('sync-order-tracking-job', '0 */4 * * *', '
  SELECT net.http_post(
    url     := ''https://ppnjfawmeayynawqodkv.supabase.co/functions/v1/sync-order-tracking'',
    headers := ''{"Content-Type": "application/json", "Authorization": "Bearer sb_publishable_WwBEJgEAIdLna03VNofLkg_ppFnDl0N"}''::jsonb,
    body    := ''{}''::jsonb
  ) AS request_id;
  ');
DO $$ BEGIN PERFORM cron.unschedule('processar-retentativas-pagamento'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('processar-retentativas-pagamento', '* * * * *', '
    SELECT net.http_post(
      url := ''https://ppnjfawmeayynawqodkv.supabase.co/functions/v1/payment-worker'',
      headers := format(''{"Content-Type": "application/json", "Authorization": "Bearer %s"}'', ''sb_publishable_WwBEJgEAIdLna03VNofLkg_ppFnDl0N'')::jsonb,
      body := json_build_object(''type'', ''RETRY'', ''table'', ''payment_queue'', ''record'', row_to_json(q))::jsonb
    )
    FROM public.payment_queue q
    WHERE status = ''PENDING'' AND next_retry_at <= now() AND retry_count > 0;
  ');
