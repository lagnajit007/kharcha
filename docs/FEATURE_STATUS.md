# Feature & Screen Status

Verified against `D:\Kbeta` (`v1.0.0-beta.3` baseline at `73ec9de` plus active Step 1 branch `feat/step1-touch-consistency`).  
Rule: never mark a feature as *Implemented and verified* from code presence alone; release-gated hardware checks remain separate in [QA_ACCEPTANCE.md](QA_ACCEPTANCE.md) and [BLOCKED.md](BLOCKED.md).

## Feature Matrix

| Area | Status | Notes / Verification |
| --- | --- | --- |
| Manual payment add / edit / delete (`A1`–`A4`) | Implemented & verified | Hero amount, `+₹10/20/50/100` quick chips, shop autocomplete, 3 top items + searchable `More`, undoable 5s delete; Jest + V2511 checked. |
| Payments list, search, filters (`A5`) | Implemented & verified | Day-grouped FlashList, debounce search, shop/category/item/UPI-app/amount filters, swipe right `Owed` / left `Delete`. |
| Split & `Owed to me` (`C5`, `C6`) | Implemented & verified | Multi-person tree (`Full`, `Equal`, `Custom`), integer paise reconciliation, prorated refund handling, settlement timeline. |
| Shop memory & Auto-tag rules (`C2`, `C3`, `B8`) | Implemented & verified | Ranked chip suggestions, 5-time auto-tag rule prompt, undoable shop/item merges (`mergeShops`, `mergeItems`). |
| Bank SMS capture & CSV import (`B1`–`B3`, `B5`, `B6`, `B9`) | Implemented & verified | Optional sideload SMS backfill + live receiver, balance-gap detection, bank CSV importer, unrecognised review list; `play` strips SMS. |
| Backup & `.kharcha` restore + CSV export (`F1`, `F3`, `F4`) | Implemented & verified | Argon2id + AES-256-GCM `.kharcha`, 12-word BIP-39 phrase check, Android `FileProvider` share sheet, SAF folder sync, 15-column CSV export. |
| App Lock & Security (`SEC-1`–`SEC-4`) | Implemented & verified | SQLCipher + SecureStore key, PIN lockout surviving reboot, `FLAG_SECURE`, `display: none` screen-reader lock containment, R8 + Hermes. |
| Touch & UI consistency (`Step 1`) | Implemented — unit verified; device check pending | `MonthPill`, `IconButton`, single Home notice priority, `Owed` `"Show all (N)"`, interactive Items unlock/goal cards, monochrome ₹ icon punch-out. |
| Shops/Apps breakdowns, Habit goals, Monthly recap, Tagged tab (`Step 2`) | Partially implemented (gated off on `main`) | DB queries and recap alerts built & unit tested; gated behind `BETA_FEATURES` & `__DEV__` until Step 2 branch lands. |
| UPI Notification Listener (`B4`) | Partially implemented (gated off on `main`) | Native `UpiNotificationListener` + health telemetry + B4/B5 ingest exist; `__DEV__` gates & manifest strip active until Step 3. |
| Quick-commerce Screenshot Share & Fees (`D1`–`D4`) | Not implemented / Blocked | Receipt parser exists in TS; manifest `ACTION_SEND` image filter and release ML Kit OCR await real fixtures in `tests/fixtures/orders/<app>/`. |
| Low-RAM pass, live TalkBack audio, Android Dev Verification (`Step 5`) | Blocked / Hardware & External | Single V2511 connected (disconnected right now); requires low-RAM phone, manual TalkBack session, and developer verification registration. |
| Web/PWA product, Gmail, AA, Groups, Card optimiser, Budgets, Cloud sync | Intentionally cut | Excluded from v1.0 scope per product positioning in [ROADMAP.md](ROADMAP.md). |
| Hindi strings, Home widget (`E5`), Ask spending | Intentionally deferred | Scheduled after beta feedback. |

## Screen Inventory

| Screen / Route | Primary Job | Status |
| --- | --- | --- |
| `/` (`src/app/(tabs)/index.tsx`) | Spending summary, To-tag queue, Owed to me, Recent | Active (Step 1 updated) |
| `/payments` (`src/app/(tabs)/payments.tsx`) | Searchable, filterable day-grouped payment list | Active (Step 1 updated) |
| `/items` (`src/app/(tabs)/items.tsx`) | Item/category insights, goals preview, item management | Active (Step 1 updated; Step 2 unlocks Shops/Apps/Goals/Recap) |
| `/item/[id]` (`src/app/item/[id].tsx`) | 6-month trend & per-shop item price history | Active |
| `/manage-items`, `/shops`, `/prompts` | Item/category management, shop clean-up, prompts & rules | Active |
| `/capture`, `/unrecognised` | Optional SMS/UPI alert setup, CSV statement import, unrecognised review | Active (Step 3 unlocks UPI alerts UI) |
| `/recap` (`src/app/recap.tsx`) | 1st-of-month spending recap receipt card | Gated on `__DEV__` until Step 2 |
| `/share` (`src/app/share.tsx`) | Shared payment / quick-commerce order parser | Gated on `__DEV__` until Step 4 fixtures |
| `/backup`, `/settings`, `/about`, `/welcome` | Encrypted backups, security/appearance/alerts, onboarding replay | Active |
