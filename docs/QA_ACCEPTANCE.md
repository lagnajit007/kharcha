# QA & Acceptance Baseline

## Automated Gate (per step)
Run from `D:\Kharcha\apps\mobile` (with temp/cache redirected if `C:` space is low):
```powershell
npm run typecheck
npm run lint
node .\node_modules\jest\bin\jest.js --maxWorkers=2
npx expo-doctor
```
Latest verified mobile gate (on `feat/step9-release-candidate` for `1.0.0-rc1`):
- `tsc --noEmit`: passed (`0` errors)
- `eslint .`: passed (`0` errors, `0` warnings)
- Jest (`--maxWorkers=2`): **`66/66` suites passed (`342/342` tests passed)** including `payment-sheet.test.tsx`, `recap-share.test.ts`, `owed-grouping.test.ts`, `about-content.test.ts`, `perf.test.ts` (`[BENCH 5K] { homeMs: 64, searchMs: 24, receiptMs: 8, sms1000Ms: 2906 }`, `[BENCH 20K] { home20kMs: 31, search20kMs: 55 }`), `ui-lint.test.ts`, and `android-config-plugin.test.ts`.
- `npx expo-doctor`: **`20/20` checks passed** (zero issues detected).

## Step-Level Acceptance Criteria

| Step | Verification Criteria | Current Result |
| --- | --- | --- |
| Step 1 — Touch & consistency | Single active notice priority on Home; `MonthPill` (44 dp) on Home/Payments/Items; `IconButton` (48 dp) on dismiss/reset/remove buttons; Home `Owed` `Show all (N)`; Items `x of 5 tagged`, `Trends preview`, and category goals navigate; `Show less` toggle; Payments shared Clear `Button`; monochrome `₹` launcher cutout. | **PASS** (merged in `46ffe34`). |
| Step 2 — Unlock built features | `itemExtraTabs`, `goals`, `monthlyRecap`, and `Payments` `Tagged` tab enabled; `/recap` works in non-dev build; defaults to last month during days 1–7 IST; Home/Items recap entry points work. | **PASS** (merged in `c17a8c4`). |
| Step 3 — Notification capture | `notificationCapture` tracks `IS_SIDELOAD`; no `__DEV__` gate in `capture/notifications.ts`; `UpiNotificationListener` enabled in `sideload` manifest & stripped in `play`; Android Restricted Settings guide clear. Live GPay/PhonePe alert reconciliation awaits live UPI event. | **PASS (build & unit); PARTIAL (live bank alert pending)** (`ae01ff4`). |
| Step 4 — Quick-commerce OCR share | Versioned Zepto/Blinkit/Instamart/Swiggy/Zomato templates, integer-paise reconciliation, refund & delivery/handling fee breakdowns, duplicate UPI-ref/window checks; `receiptShareOcr` kept disabled pending 10 genuine order screenshots. | **PASS (synthetic fixtures + unit); DEFERRED (10 real fixtures)** (`2f0d2a8`). |
| Step 5 — Complete UI & interaction system | Consolidated `IconButton`/`SegmentedControl`/`QuantityStepper` in `primitives.tsx`; 0 ESLint warnings; persisted `privacy.hideAmounts`; Hero eye toggle, delta chips, flat `bg-hero` Home notices, 5-block Home cap, 1-tap quick-tag chip, in-app 3×4 pill keypad, Settings vault card + icons, `ui-lint.test.ts`. | **PASS** (`56/56` suites, `308/308` tests, `3b8cc55`). |
| Step 6 — Branding & assets | All 10 transparent 3D clay WebP illustrations + `@2x` variants wired with `onError` fallback; dark splash `#0C110E`; branded `ic_kharcha_notification.png` in `TagPromptNotifier.kt`; unused Expo template assets removed. | **PASS** (`4adcf99`). |
| Step 7 — Accessibility & performance | Debug `gfxinfo` tab-switch jank improved from `16.4%` -> `10.57%` -> **`8.87%` (`29/327` janky frames, 50th pct `12 ms` across 15 tab/segment switches on `10BF7Y0ECK000SP` `sideloadDebug`)**; 360 dp + 200% font & light/dark verified; isolated synthetic SQLite benchmarks (`src/db/perf.test.ts`): 5K Home `64 ms`, 5K Search `24 ms`, Receipt parse+match `8 ms`, 1,000 SMS `2,906 ms`, 20K Home `31 ms`, 20K Search `55 ms`. | **PASS** (`perf.test.ts` + on-device QA). |
| Step 8 — Security audit | Fresh audit of SQLCipher, SecureStore, Argon2id backups, raw SMS purge, `deleteAllKharchaData` cleanup, `FLAG_SECURE`, `usesCleartextTraffic="false"`, flavor manifests, and dependencies (`npm audit --omit=dev`: `0 critical, 0 high`). | **PASS** (`4ff5d7b` + Step 9 verified release manifests/APKs). |
| Step 9 — Local release candidate | `1.0.0-rc1` (`versionCode` 7): Stitch v3 `Add payment`, `/owed` per-person overview, `Paid for someone` links, `PaymentDetail` SMS/UPI disclosure, Recap PNG export + StageShow causal motion (`SegmentedControl` sliding pill, `MoneyCard` directional shift + `scaleX` progress bar, `Welcome` animated capsule dots, `InboxCard` row collapse & empty fade, `GoalCard` & navigation reduced-motion polish), plus Stitch v3 secondary screens (`About`, `Shops`, `Manage items`, `Prompts`, `Backup`); signed `app-sideload-release.apk` (`87,803,523` B, SHA256 `02bc59ecb8ef316efd026e952a077286bba8b9011640918c04c656f136aac900`) and `app-play-release.apk` (`87,786,871` B, SHA256 `5d3f076619d4f0a37b18c42052a4d49c810cc08d164aec538b7b555ed8904ce1`), cert SHA256 `abd702...06b9` verified, PackageManager `beta.3 -> rc1` upgrade verified on `emulator-5554`, live `.qa` screenshots & `8.87%` `gfxinfo` jank verified on `10BF7Y0ECK000SP`, `docs/RELEASE_RC1.md`, local tag `v1.0.0-rc1`. | **PASS (APKs, manifests, tests, .qa device screenshots, tag)** (`feat/step9-release-candidate`). |

## Core Financial & Interaction Invariants
1. **No dead taps:** Every tappable card/row/goal navigates or opens a sheet with pressed haptic feedback.
2. **Integer paise consistency:** Payment amounts, multi-item lines, prorated split refunds, and split tree sums must reconcile cleanly to whole paise.
3. **Never discard items silently:** Editing or splitting itemised payments preserves items or offers an explicit choice (`Mark full ₹X as owed` vs `Clear items and split`).
4. **Offline & local-first:** Core tracking, search, analytics, `.kharcha` backup/restore, and CSV export require zero network calls.
