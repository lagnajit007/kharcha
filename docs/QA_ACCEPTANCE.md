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
- Jest (`--maxWorkers=2`): **`66/66` suites passed (`342/342` tests passed)** including `payment-sheet.test.tsx`, `recap-share.test.ts`, `owed-grouping.test.ts`, `perf.test.ts` (`[BENCH 5K] { homeMs: 59, searchMs: 23, receiptMs: 9, sms1000Ms: 3512 }`, `[BENCH 20K] { home20kMs: 46, search20kMs: 54 }`), `ui-lint.test.ts`, and `android-config-plugin.test.ts`.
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
| Step 7 — Accessibility & performance | Debug `gfxinfo` tab-switch jank improved from 16.4% -> 10.57% (50th pct 14 ms across 227 frames / 15 switches on `10BF7Y0ECK000SP` `sideloadDebug`); 360 dp + 200% font & light/dark verified; isolated synthetic SQLite benchmarks (`src/db/perf.test.ts`): 5K Home `39 ms`, 5K Search `31 ms`, Receipt parse+match `10 ms`, 1,000 SMS `3,668 ms`, 20K Home `33 ms`, 20K Search `56 ms`. | **PASS** (`perf.test.ts` + on-device QA). |
| Step 8 — Security audit | Fresh audit of SQLCipher, SecureStore, Argon2id backups, raw SMS purge, `deleteAllKharchaData` cleanup, `FLAG_SECURE`, `usesCleartextTraffic="false"`, flavor manifests, and dependencies (`npm audit --omit=dev`: `0 critical, 0 high`). | **PASS** (`4ff5d7b` + Step 9 verified release manifests/APKs). |
| Step 9 — Local release candidate | `1.0.0-rc1` (`versionCode` 7): Stitch v3 `Add payment`, `/owed` per-person overview, `Paid for someone` links, `PaymentDetail` SMS/UPI disclosure, Recap PNG export + reduced-motion polish; signed `app-sideload-release.apk` (`87,788,703` B, SHA256 `defc81805de6f54e39a4a1466abf984bd3e7afa63c22160cb7399812906e8435`) and `app-play-release.apk` (`87,772,051` B, SHA256 `068efb24542047da4005e8c3771da1caeaa26092bb06e5c1caf07f44c0f31f9f`), cert SHA256 `abd702...06b9` verified, PackageManager `beta.3 -> rc1` upgrade verified on `emulator-5554`, live `.qa` screenshots on `10BF7Y0ECK000SP`, `docs/RELEASE_RC1.md`, local tag `v1.0.0-rc1`. | **PASS (APKs, manifests, tests, .qa device screenshots, tag); PARTIAL (live ARM64 beta.3 runtime launch on hardware)** (`feat/step9-release-candidate`). |

## Core Financial & Interaction Invariants
1. **No dead taps:** Every tappable card/row/goal navigates or opens a sheet with pressed haptic feedback.
2. **Integer paise consistency:** Payment amounts, multi-item lines, prorated split refunds, and split tree sums must reconcile cleanly to whole paise.
3. **Never discard items silently:** Editing or splitting itemised payments preserves items or offers an explicit choice (`Mark full ₹X as owed` vs `Clear items and split`).
4. **Offline & local-first:** Core tracking, search, analytics, `.kharcha` backup/restore, and CSV export require zero network calls.
