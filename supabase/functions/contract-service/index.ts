import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { action, userId, token, contractId, version, hash } = await req.json();

    if (action === 'get-status') {
      // 1. Get current active contract
      const { data: contract, error: contractErr } = await supabase
        .from('contracts')
        .select('*')
        .eq('is_active', true)
        .maybeSingle();

      if (contractErr) throw contractErr;
      if (!contract) {
        return new Response(JSON.stringify({ hasAccepted: true, contract: null }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // 2. Check check acceptance
      let hasAccepted = false;
      let acceptance = null;

      if (userId) {
        const { data, error } = await supabase
          .from('contract_acceptances')
          .select('*')
          .eq('user_id', userId)
          .eq('contract_id', contract.id)
          .maybeSingle();
        
        if (error) throw error;
        if (data) {
          hasAccepted = true;
          acceptance = data;
        }
      }

      return new Response(JSON.stringify({ 
        hasAccepted, 
        contract, 
        userId,
        acceptance 
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'accept') {
      if (!userId || !contractId) throw new Error('Missing userId or contractId');

      // Record acceptance
      const ip = req.headers.get('x-forwarded-for') || req.headers.get('cf-connecting-ip') || 'unknown';
      const userAgent = req.headers.get('user-agent') || 'unknown';

      const { data, error } = await supabase
        .from('contract_acceptances')
        .insert({
          user_id: userId,
          contract_id: contractId,
          version,
          ip_address: ip,
          user_agent: userAgent
        })
        .select()
        .single();

      if (error) throw error;

      return new Response(JSON.stringify({ success: true, data }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    throw new Error('Invalid action');

  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

