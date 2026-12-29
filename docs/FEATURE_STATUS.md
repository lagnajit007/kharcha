# Feature & Screen Status

Verified for `1.0.0-rc1` (`versionCode` 7) across Steps 1–9 on `D:\Kharcha\apps\mobile`.  
Rule: never mark a feature as *Implemented and verified* from code presence alone; release-gated hardware, fixture, and external design checks remain separate in [QA_ACCEPTANCE.md](QA_ACCEPTANCE.md) and [BLOCKED.md](BLOCKED.md).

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
| Touch & UI consistency (`Step 1` & `Step 5`) | Implemented & verified | Unified `primitives.tsx` (`IconButton`, `MonthPill`, `SegmentedControl`, `QuantityStepper`), 5-block Home cap with single notice priority, 1-tap quick-tag chips, hide-amounts privacy mode, 3×4 pill keypad, `@1x`/`@2x` transparent WebP illustrations, dark splash & branded notification glyph, and `ui-lint.test.ts` checks. |
| Shops/Apps breakdowns, Habit goals, Monthly recap, Tagged tab (`Step 2`) | Implemented & verified (UI + unit + `.qa` device) | Unlocked `itemExtraTabs`, `goals`, `monthlyRecap`, and Payments `Tagged` filter; IST days 1–7 default recap month selection, notification deep linking, `Top shop`/`Top UPI app`, and `"Share summary"`. |
| UPI Notification Listener (`Step 3`) | Implemented & verified (`sideload` build/unit); Live alert & Play distribution noted | `IS_SIDELOAD` flavor gating, restricted-settings recovery, UPI-ref + amount/time matching, and `play` manifest stripping verified; live GPay/PhonePe event capture remains on hardware checklist. |
| Quick-commerce Screenshot Share & Fees (`Step 4`) | Implemented (synthetic fixtures); `receiptShareOcr` disabled (`false`) | Versioned `zepto-v1`/`blinkit-v1`/`instamart-v1`/`swiggy-v1`/`zomato-v1`/`generic-v1` templates, integer-paise reconciliation, refund & `deliveryHandlingPaise` breakdowns. Share OCR flag stays `false` until 10 genuine screenshots pass. |
| Performance, Security Audit & Release Candidate (`Steps 7–9`) | Implemented & verified (`app-sideload-release.apk` & `app-play-release.apk`) | 10.57% `.qa` debug tab-switch jank, 5K/20K SQLite benchmarks (`perf.test.ts`), `0 critical/0 high` `npm audit --omit=dev`, `FLAG_SECURE` + transient wipe verification on `.qa`, and signed `1.0.0-rc1` (`versionCode` 7) sideload + Play APKs. Live `1.0.0-beta.3 -> 1.0.0-rc1` ARM64 runtime launch, low-RAM device, live TalkBack audio, Android Dev Verification, and blocked Stitch `Add payment` URLs tracked in [BLOCKED.md](BLOCKED.md). |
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
| `/recap` (`src/app/recap.tsx`) | 1st-of-month spending recap receipt card | Active (`1.0.0-rc1` Step 2 unlocked) |
| `/share` (`src/app/share.tsx`) | Shared payment / quick-commerce order parser | Parser active with synthetic fixtures; `receiptShareOcr` kept `false` until 10 real fixtures |
| `/backup`, `/settings`, `/about`, `/welcome` | Encrypted backups, security/appearance/alerts, onboarding replay | Active |
