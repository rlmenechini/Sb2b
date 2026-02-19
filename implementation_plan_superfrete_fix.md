# Shipping Cost Discrepancy & Address Fixes

## Goal
Resolve differences between quoted prices and label prices, and improve address handling (Complemento).

## Proposed Changes
### [Logistics Component]
#### [AdminView.tsx]
- Aligned origin ZIP code to use `logisticsConfig.originZipCode`.
- Standardized insurance to use `itemsSubtotal` (product value only) to prevent circular shipping costs.
- Updated default sender to "Onbio Oficial".
- Added "Complemento" field to address display/edit.

#### [CheckoutView.tsx]
- Added "Complemento" input field to address form.
- Updated order data structure.

### [Edge Functions]
#### [calculate-shipping]
- Set `non_commercial: true` flag in calculator.
- Added session logging for price debugging.

## Verification
- Verified ZIP code parity.
- Verified insurance value alignment.
- Verified sender name validation.
