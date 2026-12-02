import { supabaseDirect, getActiveTenantHeader } from '../lib/supabase';

export interface BlingInvoiceSyncResult {
  checked: number;
  updated: number;
  waiting: number;
  skipped: number;
  errors?: string[];
  message?: string;
}

export interface BlingStockSyncResult {
  skusChecked: number;
  productsUpdated: number;
  unchanged: number;
  notFoundInBling: number;
  errors?: string[];
  message?: string;
}

export async function syncBlingInvoices(orderId?: string): Promise<BlingInvoiceSyncResult> {
  const tenantId = getActiveTenantHeader();
  const { data, error } = await supabaseDirect.functions.invoke('bling-sync-invoices', {
    body: {
      ...(orderId ? { orderId } : { limit: 30 }),
      ...(tenantId ? { tenantId } : {})
    },
    ...(tenantId ? { headers: { 'x-tenant-id': tenantId } } : {})
  });

  if (error) {
    throw new Error(error.message || 'Erro ao buscar NF-e no Bling.');
  }
  if (data?.error) {
    throw new Error(data.error);
  }
  return data as BlingInvoiceSyncResult;
}

export async function syncBlingStock(): Promise<BlingStockSyncResult> {
  const tenantId = getActiveTenantHeader();
  const { data, error } = await supabaseDirect.functions.invoke('bling-sync-stock', {
    body: {
      ...(tenantId ? { tenantId } : {})
    },
    ...(tenantId ? { headers: { 'x-tenant-id': tenantId } } : {})
  });

  if (error) {
    throw new Error(error.message || 'Erro ao sincronizar estoque com o Bling.');
  }
  if (data?.error) {
    throw new Error(data.error);
  }
  return data as BlingStockSyncResult;
}
