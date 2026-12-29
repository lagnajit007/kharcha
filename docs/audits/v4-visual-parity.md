# Kharcha v4 — Screen Parity & Visual Acceptance Report

**Date:** 2026-12-29  
**Branch:** `feat/step9-release-candidate` (HEAD `0011cdc` + two targeted v4 polish edits)  
**Target build on device:** `app.kharcha.android` `1.0.0-rc2` (`versionCode 8`, `sideloadRelease`) on `10BF7Y0ECK000SP` (`V2511`, Android 16, `1080×2392`)  
**Binding spec:** [apps/mobile/UI_LANGUAGE.md](../../apps/mobile/UI_LANGUAGE.md)  
**Note:** Direct Stitch MCP/CLI fetches for project `47242799565901164` were not run in this session; parity was audited against `apps/mobile/UI_LANGUAGE.md`, `docs/STITCH_COVERAGE.md`, live device screenshots, and the `apps/mobile/src` implementation.

---

## 1. Automated Verification Results

| Check | Command | Result |
|---|---|---|
| TypeScript | `npm run typecheck` | **Pass** (exit 0) |
| ESLint | `npm run lint` | **Pass** (exit 0, 0 errors, 0 warnings) |
| Jest (full suite) | `npm test -- --cacheDirectory=D:\KharchaTemp\jest-cache` | **73/74 suites, 366/367 tests passed** in parallel run (1 CPU-contention miss in `src/capture/ingest.test.ts`: `14,691 ms` vs `< 10,000 ms`; **passed 21/21 in `6,712 ms` when re-run in isolation**; `perf.test.ts` reported `sms1000Ms: 7,190 ms`, `homeMs: 96 ms`, `searchMs: 70 ms`, `home20kMs: 60 ms`, `search20kMs: 72 ms`) |
| UI & Copy lint | `ui-lint.test.ts`, `copy-lint.test.ts` | **Pass** |
| Expo Doctor | `npm run doctor` | **19/20** (8 newer Expo SDK 58 patch versions deferred to next milestone) |

### Device Performance (`10BF7Y0ECK000SP`, `sideloadRelease`)
- **Cold start** (`am start -W -S`): `TotalTime: 853 ms` (`WaitTime: 856 ms`) — under 1 s target.
- **Tab-switch jank** (15 switches across Home / Payments / Items): `19 / 250` janky frames (**7.60%**), p50 `9 ms`, p90 `29 ms`, p95 `42 ms`, p99 `77 ms`, `1` missed vsync.

---

## 2. Targeted Fixes Applied in This Pass

1. **Add Payment (`apps/mobile/src/components/payments/payment-sheet.tsx`)**:
   - Updated the collapsed secondary details row copy from `"Add shop, items or note"` (`+` / `−`) to **`"Shop, items and notes"`** with `ChevronRight` (collapsed) / `ChevronDown` (expanded) matching the v4 wireframe.
   - Preserved keypad-first open state on new manual payments, quick amounts, `Paid via` pills, Android Back closing the keypad before dismissing the sheet, required-shop validation auto-expanding and focusing the field, and Save pinned above system insets.
2. **Weekly Spend Chart (`apps/mobile/src/components/kharcha/weekly-spend.tsx`)**:
   - Aligned bar geometry and tokens to `UI_LANGUAGE.md §5.8`: `rounded-md` (6 dp radius), active day `bg-neem` (`#12332A` light / `#B6F36A` dark), inactive days `bg-lime-soft` (`#E6FAD0` light / `#233419` dark), zero-spend track `bg-surface-muted`.

---

## 3. Screen-by-Screen Parity Matrix (All 22 Existing References + Dark Counterparts)

Status legend:
- **Verified (device)** — Inspected on `10BF7Y0ECK000SP` in this session.
- **Aligned (code + tests)** — Implemented with v4 tokens/components and passing Jest tests; needs dedicated device screenshot pass in the listed theme/state.
- **Needs Stitch canvas** — Missing dark-mode reference inside external Stitch project `47242799565901164` (cannot be authored inside the repo).

### Core & Secondary Light + Existing Dark References

| # | Screen | Light | Dark | Native File | Notes |
|---|---|---|---|---|---|
| 1 | Home v4 | **Verified (device)** | **Verified (device)** | `src/app/(tabs)/index.tsx` | `OverviewWash`, `MoneyCard` (centered `MonthPill`, 44 sp hero, delta, `Recap >`), eye toggle, compact backup reminder, `InboxCard`, `Recent`. Duplicate shortcut strip removed. |
| 2 | Payments v4 | **Verified (device)** | **Verified (device)** | `src/app/(tabs)/payments.tsx` | `OverviewWash`, `MonthPill` in header right, search, quick filters (`All`, `To tag (N)`, `GPay`, `PhonePe`, `₹500+`, `Tagged`), `Filters` sheet, sticky day groups with `Own spend`. |
| 3 | Add Payment v4 | **Verified (device)** | **Aligned (code + tests)** | `src/components/payments/payment-sheet.tsx` | Keypad-first, quick amounts, `Paid via`, `"Shop, items and notes"` with chevron, pinned `Save payment` CTA. Live device screenshot predates the copy/chevron tweak (`0011cdc` APK). |
| 4 | Payment Detail v4 | **Aligned (code + tests)** | **Aligned (code + tests)** | `src/components/payments/payments-ui.tsx` | Centered `MerchantAvatar` (56 dp), payee, 44 sp `Money`, date/time/app, status pill, `DashedDivider`, splits/owed/refund/transfer actions, overflow menu. |
| 5 | Monthly Recap v4 | **Aligned (code + tests)** | **Aligned (code + tests)** | `src/app/recap.tsx`, `src/components/kharcha/weekly-spend.tsx` | `OverviewWash`, `SegmentedControl`, `RecapStats`, 7-day `WeeklySpend` bar chart (zero-spend days + masking), `ReceiptEdge` breakdown, share image/text. |
| 6 | Items v4 | **Verified (device, empty)** | **Aligned (code + tests)** | `src/app/(tabs)/items.tsx`, `src/components/kharcha/items-overview.tsx` | `OverviewWash`, `TaggedSpend` with coverage %, `SegmentedControl` (`Items / Categories / Shops / Apps`), `GroupedList`, `Habit goals`. Live device has `< 5` tagged payments so populated state is test-verified. |
| 7 | Settings v4 | **Verified (device)** | **Aligned (code + tests)** | `src/app/settings.tsx` | Grouped sections (`Capture`, `Privacy & security`, `Appearance`, `Your data`, `About & feedback`, `Privacy centre`), `SegmentedControl` theme picker, `AppSwitch`. Minor spacing note: `"Control your data"` sits tight above `"Appearance"`. |

### Secondary Light + Missing Dark Counterparts (Tokenized in App)

| # | Screen | Light | Dark | Native File | Notes |
|---|---|---|---|---|---|
| 8 | Tag Sheet v4 | **Aligned (code + tests)** | **Aligned (code + tests)** | `src/components/kharcha/tag-sheet.tsx` | Centered hero amount, `DashedDivider`, 3 suggestions + `More`, `Split or add details`, `Paid for someone`, `Skip`. Needs Stitch dark artboard. |
| 9 | Welcome v4 | **Aligned (code + tests)** | **Aligned (code + tests)** | `src/app/welcome.tsx` | `OverviewWash`, 3 steps, animated capsule dots, back/skip, `Restore from backup`, `Set PIN` / `Skip for now`. Needs Stitch dark artboard. |
| 10 | App Lock v4 | **Aligned (code + tests)** | **Aligned (code + tests)** | `src/lock/lock.tsx` | Centered lock mark (`bg-hero`), 6 dots, 3×4 keypad, biometric pill, `Forgot PIN?`, throttling, no amounts. Needs Stitch dark artboard. |
| 11 | Backup & Export v4 | **Aligned (code + tests)** | **Aligned (code + tests)** | `src/app/backup.tsx` | Vault card, `Back up / Restore` `SegmentedControl`, concealed recovery phrase by default, SAF folder, separate CSV export section, Find Hub link. Needs Stitch dark artboard. |

### Empty, Error & Destructive States

| # | Screen | Light | Dark | Native File | Notes |
|---|---|---|---|---|---|
| 12 | Home Empty v4 | **Aligned (code + tests)** | **Aligned (code + tests)** | `src/app/(tabs)/index.tsx` | Keeps `MoneyCard` ₹0 hero + `emptyHomeSms` + SMS capture / manual entry actions. |
| 13 | Payments Empty v4 | **Aligned (code + tests)** | **Aligned (code + tests)** | `src/app/(tabs)/payments.tsx` | Keeps header and filters, shows `emptyPaymentsLedger` + `Add payment` + optional SMS setup. |
| 14 | Database Unavailable v4 | **Aligned (code + tests)** | **Aligned (code + tests)** | `src/app/_layout.tsx` | `BrandLockup`, `genericError`, reason-specific copy (`encryption`, `key`, `other`), `Try again`, safe storage guidance. |
| 15 | Delete All Data v4 | **Aligned (code + tests)** | **Aligned (code + tests)** | `src/components/kharcha/delete-data-sheet.tsx` | Themed modal sheet, `Trash2`, explicit consequences, backup note, `destructive-filled` `"Delete everything"`, secondary `"Cancel"`. |

### Additional Secondary Routes (Using Shared v4 Tokens)
- `src/app/owed.tsx` (`overview` wash, per-person grouping, settle undo)
- `src/app/item/[id].tsx` (`overview` wash, `ItemStats`, `ItemTrend`, shop price history, goals)
- `src/app/manage-items.tsx`, `src/app/shops.tsx`, `src/app/capture.tsx`, `src/app/prompts.tsx`, `src/app/ai-settings.tsx`, `src/app/about.tsx`, `src/app/feedback.tsx`, `src/app/share.tsx`, `src/app/unrecognised.tsx`, `src/app/lock-setup.tsx`

---

## 4. Inspected Live Device Screenshots (`10BF7Y0ECK000SP`)
- `home_light.png` / `home_dark.png`
- `payments_light.png` / `payments_dark.png`
- `items_light.png` (empty threshold state)
- `add_light.png`
- `settings_light.png`

Stored in session scratch directory: `C:\Users\USER\.gemini\antigravity\brain\7cceba1c-1507-43b4-81fd-d208a71f8da3\scratch\rc2-declutter-shots\`.

---

## 5. Remaining Gaps & Release Blockers

- **Visual matrix still `NEEDS DEVICE`:** Populated `Items`, `Monthly Recap` (with `WeeklySpend`), `Payment Detail`, `Tag Sheet`, `Welcome`, `App Lock`, `Backup & Export`, `Database Unavailable`, `Delete All Data`, 360 dp width, 200% font scale, TalkBack sweep, reduced-motion preview, and dark mode on secondary sheets.
- **External Stitch canvas:** The 8–9 missing dark-mode artboards in Stitch project `47242799565901164` require direct access to Stitch (out of scope for local repo edits).
- **Minor visual polish:** `"Control your data"` subtitle on `Settings` sits tight above the `"Appearance"` section label in light mode.
- **Release blockers (carried forward):**
  1. `kharcha.receiptOcr` / `receiptShareOcr` remains `false` in release builds until genuine receipt fixtures pass.
  2. `expo-doctor` `19/20` (8 newer Expo SDK 58 patch versions deferred to the next milestone).
  3. Rebuild APKs after this edit before the next sideload install / RC tag so the `payment-sheet.tsx` chevron and `weekly-spend.tsx` bar updates ship in the binary.
