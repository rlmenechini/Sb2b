# Arquitetura Assíncrona de Pagamentos (Fila + Worker + Reconciliador + Monitor)

## Goal
Eliminar lentidão e perda de pagamentos em picos de tráfego através de uma fila transacional assíncrona multi-tenant no PostgreSQL/Supabase (`payment_queue` + `FOR UPDATE SKIP LOCKED`), worker com controle de vazão e retries rápidos, reconciliador automático com a API do Mercado Pago e Monitor em tempo real no Painel Admin.

## Tasks
- [x] **Task 1 — Migration PostgreSQL (`supabase/migration_async_payment_queue.sql`):** Evoluir `public.payment_queue` (`job_type`, `priority`, `max_retries`, `locked_at`, `locked_by`, `result`, `completed_at`, `payment_method`, `amount`, unique partial index por pedido ativo), criar RPCs `claim_payment_jobs`, `get_payment_job_status`, `requeue_payment_job`, proteger `auto_cancel_pending_orders()` contra pedidos na fila e configurar os crons `processar-fila-pagamentos` e `reconciliar-pagamentos-mp`.
- [x] **Task 2 — Edge Functions (`process-payment`, `payment-worker`, `reconcile-payments`):**
  - `process-payment`: modo assíncrono (`async: true` padrão) que valida e enfileira em `payment_queue`, dispara o `payment-worker` sem bloquear (`fire-and-forget`) e devolve HTTP 202 `{ queued: true, jobId }` em < 200ms (mantendo compatibilidade para `create-preference` e `sync: true`).
  - `payment-worker`: consome lotes controlados (até 10 jobs por execução via `claim_payment_jobs`), multi-tenant, suporta pagamento único (Cartão/PIX) e dividido (`CARD_PIX` / `CARD_CARD`), retries rápidos (`5s -> 15s -> 30s`) dentro da validade do token do cartão, idempotência garantida e auto-estorno no split.
  - `reconcile-payments`: cron a cada 2 min + disparo manual pelo Admin; consulta no Mercado Pago via `external_reference` todos os pedidos `PENDING`/`in_process` recentes por tenant e sincroniza status + `splitPayments` + auto-estorno se PIX expirado.
- [x] **Task 3 — Frontend Assíncrono (`src/services/mercadopago.ts` + `views/CheckoutView.tsx`):** Enfileirar pagamento, fazer polling curto (1,5s) via `get_payment_job_status`, mostrar progresso em tempo real ("Na fila..." → "Autorizando..." → "Aprovado!" ou QR Code do PIX / erro amigável).
- [x] **Task 4 — Monitor da Fila no Painel Admin (`views/admin/AdminPaymentQueue.tsx` + `views/AdminView.tsx`):** KPIs (`Na Fila`, `Processando`, `Concluídos`, `Falhas`), filtro por status, visualização de erro/tentativas, botão "Processar Fila Agora", "Reconciliar com MP" e "Reprocessar Job".
- [x] **Task 5 — Testes E2E & Build:** Testar enfileiramento, prevenção de duplicidade (`uq_payment_queue_active_order`), concorrência atômica (`claim_payment_jobs` com 2 workers simultâneos), recovery de job travado (>60s), `get_payment_job_status`, `requeue_payment_job`, e `npm run build` limpo.
