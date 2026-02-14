# Plan: Fix Super Frete Sandbox Integration

The goal is to resolve the validation errors occurring during shipping label generation and enable automatic payment from the Super Frete balance.

## Proposed Changes

### 1. Edge Function Instrumentation (Diagnosis)
- Update the `calculate-shipping` Edge Function to log:
    - The final payload sent to Super Frete.
    - The raw response body from Super Frete.
- This will provide the exact field names and validation errors required by the Sandbox environment.

### 2. Payload Structure Refinement (Sandbox Hybrid)
- Revert all endpoints to `v0` (Sandbox V1 is currently HTML/404).
- Apply strict formatting discovered in manual:
    - **`products`**: Root level (V1 manual suggestion).
    - **`unitary_value`**: Send as **String** (e.g., "15.00").
    - **`quantity`**: Send as **String** (e.g., "1").
    - **`insurance_value`**: Send as **null** if zero.
    - **`volumes`**: Use plural array structure (V0 requirement confirmed by error logs).

### 3. Workflow Logic Update
- Update `superfrete.ts` to ensure the sequence `add-to-cart` -> `checkout` correctly handles the `labelId`.

## Verification Plan
1. Trigger "Gerar Etiqueta" in the Admin panel.
2. Observe the improved error messages (if any) or the successful label generation.
3. Verify via Supabase logs that the `checkout` call was successful and the PDF URL was retrieved.
