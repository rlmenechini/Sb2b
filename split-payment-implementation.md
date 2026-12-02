# Implementação de Pagamento Dividido (2 Cartões e Cartão + Pix)

## Goal
Habilitar pagamento com **2 Cartões (`CARD_CARD`)** e **Cartão + Pix (`CARD_PIX`)** para todas as empresas do sistema multi-tenant, com valor mínimo de **R$ 5,00 por parte**, estorno automático do Cartão 1 caso o Cartão 2 falhe ou o Pix expire, e exibição detalhada nos pedidos (Admin e Cliente).

## Tasks
- [x] **Task 1 — Migration PostgreSQL (`supabase/migration_split_payment_enum.sql`):** Adicionar `CARD_PIX` e `CARD_CARD` ao enum `public.payment_method` no banco `ppnjfawmeayynawqodkv`.
- [x] **Task 2 — Edge Functions Multi-Tenant (`process-payment` e `mercadopago-webhook`) + `src/services/mercadopago.ts`:** Resolver `payment_config` por `tenant_id`, validar mínimo R$ 5,00 por parte, adicionar estorno automático da Parte 1 aprovada no webhook quando o Pix expirar/cancelar em `CARD_PIX`, remover strings legadas.
- [x] **Task 3 — Checkout (`views/CheckoutView.tsx`):** Reativar os botões `Cartão + Pix` e `2 Cartões` (4 opções em grid), validar mínimo R$ 5,00 por parte (total mínimo R$ 10,00 para divisão), revisar fluxo de 2 etapas do `CARD_CARD` e mensagens de estorno automático no `CARD_PIX`.
- [x] **Task 4 — Detalhamento nos Pedidos (`AdminOrders.tsx`, `CustomerDashboardView.tsx`, `DashboardView.tsx`):** Mostrar rótulos amigáveis (`Cartão + Pix` / `2 Cartões`) e o resumo detalhado das 2 partes (`splitPayments`).
- [x] **Task 5 — Verificação E2E & Build:** Testar persistência real de pedidos `CARD_PIX` e `CARD_CARD` no banco `ppnjfawmeayynawqodkv` + `npm run build` limpo.
