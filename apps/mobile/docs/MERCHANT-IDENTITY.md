# Kharcha — Universal Merchant Identity & Logo Resolution Engine

## 1. Architecture & Integration Points

Kharcha stores local financial data in an encrypted SQLCipher SQLite database (`src/db/client.ts`, `src/db/schema.ts`), exposed through synchronous Drizzle queries in `src/db/repo.ts` and `DatabaseProvider` (`src/db/provider.tsx`). SMS and notification capture runs in `src/capture/ingest.ts`.

The merchant identity system extends `shop` as the canonical merchant table without breaking existing `payment.shopId` or `shop_item_stat` foreign keys:

```
Raw SMS / Manual Payee
  │
  ▼
extractMerchantFields()       (src/merchants/extract.ts)
  │  splits narration, candidateName, UPI VPA, ref ID, domain, category hint
  ▼
normalizeMerchant()           (src/merchants/normalize.ts)
  │  strips legal/store noise, extracts VPA brand slug, classifies business/individual
  ▼
resolveMerchantIdentity()     (src/merchants/resolver.ts)
  │  1. User-confirmed mapping (shop.userConfirmed / merchant_alias source='user')
  │  2. Exact indexed alias lookup (merchant_alias: upi_id -> domain -> handle -> name)
  │  3. Verified bundled brand registry (src/merchants/bundled.ts)
  │  4. Canonical key match (shop.canonical_key)
  │  5. High-confidence fuzzy match (strict token/edit guards, never merges individuals)
  │  6. Queue asynchronous external discovery (merchant_logo status='pending')
  │  7. Graceful unresolved fallback (formatted displayName + initial avatar)
  ▼
getMerchantPresentations()    (500-entry O(1) LRU cache + single batch SQLite query)
  │
  ▼
<MerchantAvatar />            (src/components/kharcha/merchant-avatar.tsx)
     1. Verified cached logo (expo-image disk cache)
     2. Verified bundled brand badge
     3. Deterministic initial avatar (src/lib/merchant.ts)
     4. Neutral fallback Store icon
```

## 2. Database Schema & Migration (`drizzle/0003_brainy_argent.sql`)

- **`shop` (extended):** `canonical_key` (indexed), `merchant_kind` (`business` | `individual` | `unknown`), `verified_domain`, `resolution_confidence`, `resolution_source`, `user_confirmed`.
- **`merchant_alias` (new):** `(alias_norm, kind)` unique index and `shop_id` index for O(1) lookups across `name`, `upi_id`, `domain`, and `handle`, keeping legacy `shop.aliases` and `shop.upi_ids` synced.
- **`merchant_logo` (new):** 1:1 metadata table (`status`, `provider`, `bundled_key`, `domain`, `remote_url`, `cache_key`, `local_path`, `mime_type`, `confidence`, `attempts`, `next_retry_at`, `negative_until`, `error_reason`). Image files live in `expo-image`'s private disk cache, never as SQLite blobs.
- **`payment` (extended):** `raw_payee` and `raw_upi_id` retain original extracted payee/VPA strings for detail views.

## 3. Logo Discovery, Privacy, & Dependencies

- **Zero new native dependencies:** Reuses `expo-image` (`prefetch` + `getCachePathAsync` + `cachePolicy="disk"`) and `fetch` with `AbortController`.
- **Pluggable `LogoProvider` interface (`src/merchants/discovery/providers.ts`):**
  - `SimpleIconsProvider`: unauthenticated public CDN SVG lookup for single-brand business slugs.
  - `WebsiteFaviconProvider`: candidate `/apple-touch-icon.png` and `/favicon.ico` lookup for verified domains only.
  - `ProxyBrandProvider`: optional adapter for Brandfetch / Logo.dev behind a user-configured proxy (zero API keys in the mobile bundle).
- **Privacy & validation (`src/merchants/discovery/validate.ts`):**
  - Opt-in via Settings (`merchant.logos.enabled`, default off).
  - Never queries for `individual` recipients, phone numbers, transaction narrations, amounts, or UPI references.
  - Validates downloaded payloads by magic bytes (`PNG`, `JPEG`, `WebP`, `GIF`, `ICO`) and safe SVG inspection (rejects HTML pages, `<script>`, inline event handlers, and blobs > 256 KB).

## 4. Performance Strategy

- Synchronous transaction rendering never awaits network calls.
- `getMerchantPresentations` resolves repeated merchants from a bounded 500-entry LRU cache (`src/merchants/lru.ts`) before batch-querying SQLite once per render batch.
- `LogoDiscoveryQueue` (`src/merchants/discovery/queue.ts`) deduplicates concurrent `shopId` requests, bounds concurrency to `3`, uses exponential backoff on transient failures, and caches negative misses for 7 days.
