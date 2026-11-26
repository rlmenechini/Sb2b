export const DIGITAL_BANKS = [
  '260 - Nubank (Nu Pagamentos)',
  '077 - Banco Inter',
  '336 - C6 Bank',
  '323 - Mercado Pago',
  '290 - PagBank (PagSeguro)',
  '380 - PicPay',
  '212 - Banco Original',
  '735 - Neon',
  '655 - Banco BV',
  '403 - Cora',
  '197 - Stone Pagamentos',
  '364 - Efí Bank',
  '102 - XP Investimentos',
  '208 - BTG Pactual',
] as const;

export const INSTITUTIONAL_BANKS = [
  '001 - Banco do Brasil',
  '104 - Caixa Econômica Federal',
  '341 - Itaú Unibanco',
  '237 - Bradesco',
  '033 - Santander',
  '756 - Sicoob',
  '748 - Sicredi',
  '041 - Banrisul',
  '070 - BRB (Banco de Brasília)',
  '422 - Banco Safra',
] as const;

export const ALL_BANKS: readonly string[] = [...DIGITAL_BANKS, ...INSTITUTIONAL_BANKS];
