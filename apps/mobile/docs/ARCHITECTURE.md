# Kharcha Android architecture

**Status:** Source-based architecture overview  
**Scope:** `apps/mobile`; local-first Android friends beta

## Product boundary

Kharcha is an offline-first expense tracker. The Android app has no account or remote database in its core record, history, and insights flows. SMS, notification capture, receipt parsing, update checks, and other integrations are optional paths; manual entry remains the primary data-entry path. The web/PWA project is a separate product surface.

## Runtime structure

```text
Expo Router screens
  ├─ Home, Payments, Items
  ├─ settings, backup, item/shop management, capture and other secondary routes
  └─ PaymentsUiProvider: add/edit/detail/tag sheets and transient undo feedback
       ↓
DatabaseProvider + repository functions (`src/db/repo.ts`)
       ↓
Drizzle ORM → expo-sqlite / SQLCipher database (`src/db/client.ts`, `schema.ts`)
```

The root layout (`src/app/_layout.tsx`) composes database, lock, capture, payment-sheet, gesture, bottom-sheet, and portal providers. The tabs are Home, Payments, and Items. A 52 dp labeled Add payment pill floats above the tab bar on Home and Payments, collapses to an icon while scrolling down, and opens the Add payment form directly; Items has no floating action.

## Data and domain rules

- Screens read through `useQuery` and write through `useDb().mutate`. Writes are synchronous repository calls; the provider increments a version after a successful callback so subscribers re-read.
- Repository functions own SQL queries and transaction behavior. Financial amounts use integer paise; time buckets and date labels use IST helpers.
- Payment search uses an FTS4 index refreshed with merchant names and aliases, item names, notes, payee/reference data, app, and account labels.
- Monthly spend is debit + `spend`; transfers, refunds, and paid-for-others are separate kinds and are excluded from that total.
- Backup restore validates/normalizes a snapshot before writing and applies replace/merge inside a database transaction. The portable backup omits device-local lock settings and some capture/merchant metadata; see the screen specification.

## Security boundaries

- The Android database is opened through the encrypted SQLite path in `src/db/client.ts`; key material is handled by that module and platform secure storage. Do not expose it to screens, logs, or portable exports.
- Backup encryption is implemented in `src/lib/backup-crypto.ts`: new exports use version 2 (Argon2id + AES-256-GCM); imports retain version 1 compatibility. This code and its compatibility behavior require independent cryptographic review before a public release. No claim of runtime or performance validation is made here.
- App lock is an additional screen/privacy control. It is not a substitute for encrypted database protection, and a forgotten PIN cannot recover a lost database key.
- SMS/notification access is isolated in `src/capture` and the local `kharcha-sms` native module. Keep capture optional, permission-explained, and independent from manual expense entry.

## Failure and state handling

- Database initialization errors are surfaced at the root layout before normal routes render.
- Repository validation errors propagate to the form for inline feedback. Database transaction failures must not be reported as successful writes.
- Native file saving and notification delivery are outside the database transaction. A secondary platform failure must not misreport whether the primary payment or backup operation succeeded.
- Sheet and route state are in memory unless a feature explicitly persists it. Do not assume drafts, search, or filters survive process death.

## Test and validation boundaries

The Jest suite is organized beside domain and UI modules (`src/db`, `src/lib`, `src/components`, and `src/capture`). It covers repository calculations, transactional restore behavior, backup crypto fixtures, capture parsing/ingest, and form helpers. These tests do not replace Android validation of SQLCipher, permissions, file picker behavior, keyboard/insets, TalkBack, or rendered layouts.

Record executed checks in the release evidence. Source inspection alone is not a passing test or visual review.
