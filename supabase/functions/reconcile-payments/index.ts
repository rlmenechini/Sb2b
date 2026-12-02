import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-tenant-id',
}

async function refundMpPayment(accessToken: string, paymentId: string | number): Promise<boolean> {
    try {
        const res = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}/refunds`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            }
        });
        return res.ok;
    } catch (_e) {
        return false;
    }
}

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    try {
        let body: any = {};
        try { body = await req.json(); } catch (_e) { }

        const filterTenantId: string | null = req.headers.get('x-tenant-id') || body.tenantId || null;
        const filterOrderId: string | null = body.orderId || null;
        const limit = Math.min(Math.max(Number(body.limit) || 30, 1), 100);

        // Find PENDING orders eligible for reconciliation
        let query = supabase
            .from('orders')
            .select('id, tenant_id, status, payment_method, payment_id, payment_status, payment_data, created_at')
            .eq('status', 'PENDING')
            .in('payment_method', ['PIX', 'CARD', 'MERCADO_PAGO', 'CARD_PIX', 'CARD_CARD'])
            .order('created_at', { ascending: false })
            .limit(limit);

        if (filterOrderId) {
            query = query.eq('id', filterOrderId);
        } else {
            const twoMinAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
            const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
            query = query.lte('created_at', twoMinAgo).gte('created_at', dayAgo);
        }
        if (filterTenantId) {
            query = query.eq('tenant_id', filterTenantId);
        }

        const { data: pendingOrders, error: ordersErr } = await query;
        if (ordersErr) throw new Error(`Erro ao listar pedidos pendentes: ${ordersErr.message}`);

        if (!pendingOrders || pendingOrders.length === 0) {
            return new Response(JSON.stringify({ checked: 0, approved: 0, cancelled: 0, refunded: 0, skipped: 0 }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                status: 200
            });
        }

        // Cache Mercado Pago access tokens per tenant
        const tokenByTenant = new Map<string, string>();
        const tenantIds = Array.from(new Set(pendingOrders.map((o: any) => o.tenant_id).filter(Boolean)));
        if (tenantIds.length > 0) {
            const { data: configs } = await supabase
                .from('payment_config')
                .select('tenant_id, mercadopago_access_token')
                .in('tenant_id', tenantIds);
            (configs || []).forEach((c: any) => {
                if (c.tenant_id && c.mercadopago_access_token) {
                    tokenByTenant.set(c.tenant_id, c.mercadopago_access_token);
                }
            });
        }

        let checked = 0;
        let approved = 0;
        let cancelled = 0;
        let refunded = 0;
        let skipped = 0;
        const errors: string[] = [];

        for (const order of pendingOrders) {
            const accessToken = order.tenant_id ? tokenByTenant.get(order.tenant_id) : null;
            if (!accessToken) {
                skipped++;
                continue;
            }
            checked++;

            try {
                const searchUrl = `https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(order.id)}&sort=date_created&criteria=desc&limit=10`;
                const mpRes = await fetch(searchUrl, {
                    headers: { 'Authorization': `Bearer ${accessToken}` }
                });
                if (!mpRes.ok) {
                    errors.push(`Order ${order.id}: MP HTTP ${mpRes.status}`);
                    continue;
                }
                const mpData = await mpRes.json();
                const mpPayments: any[] = Array.isArray(mpData?.results) ? mpData.results : [];
                if (mpPayments.length === 0) {
                    skipped++;
                    continue;
                }

                const isSplitOrder = order.payment_method === 'CARD_PIX' || order.payment_method === 'CARD_CARD' || Array.isArray(order.payment_data?.splitPayments);

                if (isSplitOrder && Array.isArray(order.payment_data?.splitPayments) && order.payment_data.splitPayments.length > 0) {
                    const splitPayments = [...order.payment_data.splitPayments];

                    for (let i = 0; i < splitPayments.length; i++) {
                        const sp = splitPayments[i];
                        const matched = mpPayments.find((mp: any) =>
                            (sp.payment_id && String(mp.id) === String(sp.payment_id)) ||
                            (mp.metadata?.split_index && Number(mp.metadata.split_index) === Number(sp.index || i + 1))
                        );
                        if (matched) {
                            splitPayments[i] = {
                                ...sp,
                                payment_id: String(matched.id),
                                status: matched.status,
                                status_detail: matched.status_detail || null
                            };
                        }
                    }

                    const allApproved = splitPayments.every((sp: any) => sp.status === 'approved');
                    const anyRejected = splitPayments.some((sp: any) => sp.status === 'cancelled' || sp.status === 'rejected');

                    if (allApproved) {
                        await supabase.from('orders').update({
                            status: 'APPROVED',
                            payment_status: 'approved',
                            payment_data: { ...(order.payment_data || {}), splitPayments },
                            updated_at: new Date().toISOString()
                        }).eq('id', order.id);

                        if (!order.id.startsWith('ord_kit_req_')) {
                            await supabase.from('bling_order_queue').insert({
                                order_id: order.id,
                                status: 'pending',
                                attempts: 0,
                                ...(order.tenant_id ? { tenant_id: order.tenant_id } : {})
                            }).maybeSingle();
                        }
                        approved++;
                    } else if (anyRejected) {
                        // Auto-refund any approved part (e.g., Card 1 when PIX expired)
                        for (let i = 0; i < splitPayments.length; i++) {
                            const sp = splitPayments[i];
                            if (sp.status === 'approved' && sp.payment_id && !sp.refunded) {
                                const didRefund = await refundMpPayment(accessToken, sp.payment_id);
                                if (didRefund) {
                                    splitPayments[i] = { ...sp, status: 'refunded', refunded: true, refunded_at: new Date().toISOString() };
                                    refunded++;
                                }
                            }
                        }
                        await supabase.from('orders').update({
                            status: 'CANCELLED',
                            payment_status: 'rejected',
                            payment_data: { ...(order.payment_data || {}), splitPayments },
                            updated_at: new Date().toISOString()
                        }).eq('id', order.id);
                        cancelled++;
                    } else {
                        skipped++;
                    }
                    continue;
                }

                // Single payment reconciliation: prefer any approved payment first
                const approvedMp = mpPayments.find((mp: any) => mp.status === 'approved');
                if (approvedMp) {
                    await supabase.from('orders').update({
                        status: 'APPROVED',
                        payment_id: String(approvedMp.id),
                        payment_status: 'approved',
                        payment_status_detail: approvedMp.status_detail || null,
                        updated_at: new Date().toISOString()
                    }).eq('id', order.id);

                    if (!order.id.startsWith('ord_kit_req_')) {
                        await supabase.from('bling_order_queue').insert({
                            order_id: order.id,
                            status: 'pending',
                            attempts: 0,
                            ...(order.tenant_id ? { tenant_id: order.tenant_id } : {})
                        }).maybeSingle();
                    }
                    approved++;
                } else {
                    const latestMp = mpPayments[0];
                    if (latestMp.status === 'cancelled' || latestMp.status === 'rejected') {
                        await supabase.from('orders').update({
                            payment_id: String(latestMp.id),
                            payment_status: latestMp.status,
                            payment_status_detail: latestMp.status_detail || null,
                            ...(order.payment_method === 'PIX' && latestMp.status === 'cancelled' ? { status: 'CANCELLED' } : {}),
                            updated_at: new Date().toISOString()
                        }).eq('id', order.id);
                        if (order.payment_method === 'PIX' && latestMp.status === 'cancelled') cancelled++;
                        else skipped++;
                    } else {
                        skipped++;
                    }
                }
            } catch (err: any) {
                errors.push(`Order ${order.id}: ${err?.message || 'Erro'}`);
            }
        }

        return new Response(JSON.stringify({
            checked,
            approved,
            cancelled,
            refunded,
            skipped,
            errors
        }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200
        });
    } catch (error: any) {
        console.error('[RECONCILE-PAYMENTS ERROR]', error?.message);
        return new Response(JSON.stringify({ error: error?.message || 'Erro na reconciliação' }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 500
        });
    }
});
