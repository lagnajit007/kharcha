# Merchant identity and marks

Kharcha keeps merchant identity local. The resolver in `src/merchants/` extracts and normalizes a payee, checks user-confirmed aliases, then uses conservative bundled aliases and guarded matching. `MerchantAvatar` presents a cached image only when a valid local or remote URI is already recorded; otherwise it uses a bundled-color monogram or the merchant's initials.

## User corrections

The Shop names screen lets a user classify a shop as a business, person, or unknown and optionally associate a business with a brand in `src/merchants/bundled.ts`. The selection is saved as user-confirmed shop metadata and a user alias. That metadata is included in the existing backup snapshot through the shop row, so no schema or backup-format change is needed. A selected brand uses the current monogram badge; no logo artwork is included by this feature.

Corrections take precedence over later automatic matching. Choosing no brand clears the logo presentation for that shop while preserving its name and payment history.

## Offline behavior and asset rights

Identity matching and monogram presentation work offline. This implementation does not fetch logos, use a CDN, run a background discovery queue, or require an opt-in network setting. The registry's names, aliases, categories and brand colors support matching and generic badges; the registry is not evidence of permission to redistribute trademark artwork. Actual logo marks should only be added after their applicable usage and redistribution terms are confirmed.

## Validation

Merchant matching, correction persistence, backup restoration, and presentation fallback are covered in `src/merchants/merchants.test.ts` and related database tests. Device appearance and accessibility still require Android UI verification.
