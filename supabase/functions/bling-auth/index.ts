import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    if (!supabaseUrl || !supabaseServiceKey) throw new Error("Missing Supabase environment variables");

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const { action, code } = await req.json();

    // Fetch Bling Config
    const { data: config, error: configError } = await supabase
      .from('bling_config')
      .select('*')
      .eq('id', 'default')
      .single();

    if (configError || !config) throw new Error("Configuração do Bling não encontrada. Defina o Client ID e Secret no painel admin.");
    if (!config.client_id || !config.client_secret) throw new Error("Client ID ou Secret do Bling não configurados.");

    // Action: Generate Auth URL
    if (action === 'get_auth_url') {
      const state = 'bling_auth';
      const authUrl = `https://www.bling.com.br/Api/v3/oauth/authorize?response_type=code&client_id=${config.client_id}&state=${state}`;
      return new Response(JSON.stringify({ url: authUrl, state }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Action: Handle Callback (exchange code for token)
    if (action === 'handle_callback') {
      if (!code) throw new Error("Code is required for callback");

      const credentials = btoa(`${config.client_id}:${config.client_secret}`);
      const tokenResponse = await fetch('https://www.bling.com.br/Api/v3/oauth/token', {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${credentials}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': '1.0'
        },
        body: `grant_type=authorization_code&code=${code}`
      });

      if (!tokenResponse.ok) {
        const errorText = await tokenResponse.text();
        throw new Error(`Bling Auth Error: ${errorText}`);
      }

      const tokenData = await tokenResponse.json();

      // Save token to DB
      await supabase.from('bling_config').update({
        access_token: tokenData.access_token,
        refresh_token: tokenData.refresh_token,
        expires_in: tokenData.expires_in,
        token_updated_at: new Date().toISOString(),
        enabled: true
      }).eq('id', 'default');

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Action: Refresh Token
    if (action === 'refresh_token') {
      if (!config.refresh_token) throw new Error("No refresh token available");

      const credentials = btoa(`${config.client_id}:${config.client_secret}`);
      const tokenResponse = await fetch('https://www.bling.com.br/Api/v3/oauth/token', {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${credentials}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': '1.0'
        },
        body: `grant_type=refresh_token&refresh_token=${config.refresh_token}`
      });

      if (!tokenResponse.ok) {
         const errorText = await tokenResponse.text();
         throw new Error(`Bling Refresh Error: ${errorText}`);
      }

      const tokenData = await tokenResponse.json();

      await supabase.from('bling_config').update({
        access_token: tokenData.access_token,
        refresh_token: tokenData.refresh_token,
        expires_in: tokenData.expires_in,
        token_updated_at: new Date().toISOString(),
      }).eq('id', 'default');

      return new Response(JSON.stringify({ success: true, access_token: tokenData.access_token }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    throw new Error("Invalid action specified");

  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
