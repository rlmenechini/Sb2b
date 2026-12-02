import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase, setActiveTenantHeader } from '../lib/supabase';
import { Tenant, TenantModules } from '../../types';

const DEFAULT_MODULES: TenantModules = {
  affiliates: true,
  bling: true,
  whatsapp: true,
  mercadopago: true,
  superfrete: true,
  campaigns: true,
  contracts: true,
};

interface TenantContextValue {
  tenant: Tenant | null;
  tenantId: string | null;
  isLoadingTenant: boolean;
  tenantError: string | null;
  isSuspended: boolean;
  isModuleEnabled: (mod: keyof TenantModules) => boolean;
  switchTenantBySlug: (slug: string, targetView?: string) => Promise<void>;
  refreshTenant: () => Promise<void>;
}

const TenantContext = createContext<TenantContextValue>({
  tenant: null,
  tenantId: null,
  isLoadingTenant: true,
  tenantError: null,
  isSuspended: false,
  isModuleEnabled: () => true,
  switchTenantBySlug: async () => {},
  refreshTenant: async () => {},
});

const getSlugFromUrl = (): string | null => {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('tenant')?.trim().toLowerCase();
  if (fromQuery) return fromQuery;

  // Suporta também /t/<slug>
  const pathMatch = window.location.pathname.match(/^\/t\/([a-z0-9-]+)/i);
  if (pathMatch?.[1]) return pathMatch[1].toLowerCase();

  return null;
};

export const TenantProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [isLoadingTenant, setIsLoadingTenant] = useState(true);
  const [tenantError, setTenantError] = useState<string | null>(null);

  const resolveTenant = useCallback(async (explicitSlug?: string | null) => {
    setIsLoadingTenant(true);
    setTenantError(null);
    try {
      const host = typeof window !== 'undefined' ? window.location.hostname : null;
      const slug = explicitSlug !== undefined ? explicitSlug : getSlugFromUrl();

      const { data, error } = await supabase.rpc('resolve_tenant_public', {
        p_host: host,
        p_slug: slug,
      });

      if (error) throw error;

      const resolved = Array.isArray(data) ? data[0] : data;
      if (!resolved?.id) {
        throw new Error('Nenhuma empresa ativa encontrada para este endereço.');
      }

      const normalized: Tenant = {
        ...resolved,
        enabled_modules: {
          ...DEFAULT_MODULES,
          ...(resolved.enabled_modules || {}),
        },
      };

      setActiveTenantHeader(normalized.id);
      setTenant(normalized);
      console.log('[Tenant] Resolvido:', { id: normalized.id, slug: normalized.slug, name: normalized.name, status: normalized.status });
    } catch (err: any) {
      console.error('[Tenant] Erro ao resolver empresa:', err);
      setTenantError(err?.message || 'Erro ao identificar empresa.');
    } finally {
      setIsLoadingTenant(false);
    }
  }, []);

  useEffect(() => {
    resolveTenant();
  }, [resolveTenant]);

  const switchTenantBySlug = useCallback(async (slug: string, targetView?: string) => {
    const cleanSlug = slug.trim().toLowerCase();
    if (typeof window !== 'undefined') {
      // Limpa caches locais de catálogo para evitar misturar produtos entre tenants
      localStorage.removeItem('sb2b_products_cache');
      localStorage.removeItem('sb2b_categories_cache');
      localStorage.removeItem('sb2b_cache_timestamp');
      localStorage.removeItem('sb2b_cache_version');

      const url = new URL(window.location.href);
      url.searchParams.set('tenant', cleanSlug);
      if (targetView) {
        url.searchParams.set('view', targetView);
      } else {
        url.searchParams.delete('view');
      }
      window.location.href = url.toString();
      return;
    }
    await resolveTenant(cleanSlug);
  }, [resolveTenant]);

  const isModuleEnabled = useCallback(
    (mod: keyof TenantModules) => {
      if (!tenant?.enabled_modules) return true;
      return tenant.enabled_modules[mod] !== false;
    },
    [tenant]
  );

  const isSuspended = tenant?.status === 'SUSPENDED' || tenant?.status === 'CANCELLED';

  return (
    <TenantContext.Provider
      value={{
        tenant,
        tenantId: tenant?.id || null,
        isLoadingTenant,
        tenantError,
        isSuspended,
        isModuleEnabled,
        switchTenantBySlug,
        refreshTenant: () => resolveTenant(),
      }}
    >
      {children}
    </TenantContext.Provider>
  );
};

export const useTenant = () => useContext(TenantContext);
