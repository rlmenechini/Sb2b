import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

supabase.rpc('get_columns', { table_name: 'withdrawal_requests' }).then(({data, error}) => {
  if (error) console.log("RPC ERROR:", error);
  console.log("RPC DATA:", data);
});

// alternative: query via REST if rpc not available (which it usually isn't)
// So I will just attempt an insert with the exact payload we used but with a dummy id, catching the exact error code.
const debitPayload = {
  user_id: '123e4567-e89b-12d3-a456-426614174000',
  amount: 10,
  status: 'APPROVED',
  pix_key: `PAGAMENTO_PEDIDO_123`,
  bank_name: 'Débito Interno',
  declaration_commissions: true,
  declaration_taxes: true,
  declaration_no_employment: true,
  processed_at: new Date().toISOString(),
};

supabase.from('withdrawal_requests').insert(debitPayload).select().then((res) => {
  console.log("INSERT TEST 1:", res.error);
});

const debitPayload2 = {
  user_id: '123e4567-e89b-12d3-a456-426614174000',
  amount: 10,
  status: 'APPROVED',
  pix_key: `PAGAMENTO_PEDIDO_123`,
  bank_name: 'Débito Interno',
  declaration_commissions: true,
  declaration_taxes: true,
  processed_at: new Date().toISOString(),
};

supabase.from('withdrawal_requests').insert(debitPayload2).select().then((res) => {
  console.log("INSERT TEST 2 (no no_employment):", res.error);
});
