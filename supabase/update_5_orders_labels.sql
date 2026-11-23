-- =========================================================================
-- Atualização dos 5 pedidos com as etiquetas emitidas no SuperFrete
-- Execute este script em: Supabase Dashboard -> SQL Editor -> Run
-- =========================================================================

-- 1. DEW_8235 (Silvia Beatriz Borges Queibre)
UPDATE public.orders
SET 
  status = 'LABEL_GENERATED',
  tracking_code = '13191900866312',
  carrier = 'Jadlog',
  shipping_label_url = 'http://rastreamento.superfrete.com/#13191900866312',
  tracking_history = jsonb_build_array(
    jsonb_build_object(
      'status', 'ETIQUETA GERADA',
      'location', 'Onbio - Guarulhos/SP',
      'date', to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY, HH24:MI:SS'),
      'description', 'Etiqueta emitida via Super Frete (Jadlog).'
    )
  ),
  updated_at = now()
WHERE id = 'ord_ens0ycdew_8235';

-- 2. GP2_0801 (Camila Getner)
UPDATE public.orders
SET 
  status = 'LABEL_GENERATED',
  tracking_code = '13191900866317',
  carrier = 'Jadlog',
  shipping_label_url = 'http://rastreamento.superfrete.com/#13191900866317',
  tracking_history = jsonb_build_array(
    jsonb_build_object(
      'status', 'ETIQUETA GERADA',
      'location', 'Onbio - Guarulhos/SP',
      'date', to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY, HH24:MI:SS'),
      'description', 'Etiqueta emitida via Super Frete (Jadlog).'
    )
  ),
  updated_at = now()
WHERE id = 'ord_mmzdligp2_0801';

-- 3. HTK_7853 (Thais Fernanda Pereira)
UPDATE public.orders
SET 
  status = 'LABEL_GENERATED',
  tracking_code = '13191900866314',
  carrier = 'Jadlog',
  shipping_label_url = 'http://rastreamento.superfrete.com/#13191900866314',
  tracking_history = jsonb_build_array(
    jsonb_build_object(
      'status', 'ETIQUETA GERADA',
      'location', 'Onbio - Guarulhos/SP',
      'date', to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY, HH24:MI:SS'),
      'description', 'Etiqueta emitida via Super Frete (Jadlog).'
    )
  ),
  updated_at = now()
WHERE id = 'ord_vyo0v2htk_7853';

-- 4. S9X_9803 (Andressa Duran Gallea dos Santos)
UPDATE public.orders
SET 
  status = 'LABEL_GENERATED',
  tracking_code = 'AP685182753BR',
  carrier = 'Correios',
  shipping_label_url = 'http://rastreamento.superfrete.com/#AP685182753BR',
  tracking_history = jsonb_build_array(
    jsonb_build_object(
      'status', 'ETIQUETA GERADA',
      'location', 'Onbio - Guarulhos/SP',
      'date', to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY, HH24:MI:SS'),
      'description', 'Etiqueta emitida via Super Frete (Correios PAC).'
    )
  ),
  updated_at = now()
WHERE id = 'ord_i0na9ns9x_9803';

-- 5. MDV_8206 (Velizie Ribeiro Reis)
UPDATE public.orders
SET 
  status = 'LABEL_GENERATED',
  tracking_code = '13191900866315',
  carrier = 'Jadlog',
  shipping_label_url = 'http://rastreamento.superfrete.com/#13191900866315',
  tracking_history = jsonb_build_array(
    jsonb_build_object(
      'status', 'ETIQUETA GERADA',
      'location', 'Onbio - Guarulhos/SP',
      'date', to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY, HH24:MI:SS'),
      'description', 'Etiqueta emitida via Super Frete (Jadlog).'
    )
  ),
  updated_at = now()
WHERE id = 'ord_9v5ehxmdv_8206';

-- Conferência dos 5 pedidos atualizados:
SELECT id, customer_name, status, tracking_code, carrier, shipping_label_url
FROM public.orders
WHERE id IN (
  'ord_ens0ycdew_8235',
  'ord_mmzdligp2_0801',
  'ord_vyo0v2htk_7853',
  'ord_i0na9ns9x_9803',
  'ord_9v5ehxmdv_8206'
);
