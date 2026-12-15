# QA & Acceptance Baseline

## Automated Gate (per step)
Run from `D:\Kbeta\apps\mobile` (with temp/cache redirected if `C:` space is low):
```powershell
npm run typecheck
npm run lint
node .\node_modules\jest\bin\jest.js --runInBand
```
Latest verified mobile gate (on `feat/step1-touch-consistency` after all Step 1 code & asset updates):
- `tsc --noEmit`: passed (`0` errors)
- `eslint .`: passed (`0` errors, `0` warnings)
- Jest (`--runInBand`): **`54/54` suites passed (`289/289` tests passed)** including `home-feed.test.ts` (`pickHomeNotice`) and `foundation.test.tsx` (`IconButton`, `MonthPill`).
- Note: `npx expo-doctor` ran cleanly (`19/20` — 1 upstream SDK 58 patch-version notice only, zero dependency errors).

## Step-Level Acceptance Criteria

| Step | Verification Criteria | Current Result |
| --- | --- | --- |
| Step 1 — Touch & consistency | Single active notice priority on Home; `MonthPill` (44 dp) on Home/Payments/Items; `IconButton` (48 dp) on dismiss/reset/remove buttons; Home `Owed` `Show all (N)`; Items `x of 5 tagged`, `Trends preview`, and category goals navigate; `Show less` toggle; Payments shared Clear `Button`; monochrome `₹` launcher cutout. | **Code & Jest:** PASS (`54/54`, `289/289`). **Android Build & Device Check:** BLOCKED (`V2511` USB disconnected; `C:` at `0.15 GB` free). |
| Step 2 — Unlock built features | `itemExtraTabs`, `goals`, `monthlyRecap`, and `Payments` `Tagged` tab enabled; `/recap` works in non-dev build; defaults to last month during days 1–7; Home/Items recap entry points work across 360 dp light/dark and 200% font. | Planned next branch (`feat/step2-unlock-features`). |
| Step 3 — Notification capture | `notificationCapture` tracks `IS_SIDELOAD`; no `__DEV__` gate in `capture/notifications.ts`; `UpiNotificationListener` enabled in `sideload` manifest & stripped in `play`; Android Restricted Settings guide clear; live GPay/PhonePe alert merges with SMS via UPI ref without duplicate rows. | Planned next branch (`feat/step3-notification-capture`). |
| Step 4 — Quick-commerce OCR share | Real anonymized fixtures in `tests/fixtures/orders/<app>/`; manifest image share filter; lines + fees = paid amount; fee line on Items/Recap. | **BLOCKED** awaiting real fixtures (`docs/BLOCKED.md`). |
| Step 5 — Release hardening | Android Dev Verification, `playRelease` audit, low-RAM device pass, TalkBack live walkthrough, `LICENSE` committed, keystore backup verified. | **BLOCKED / External** awaiting device/owner actions. |

## Core Financial & Interaction Invariants
1. **No dead taps:** Every tappable card/row/goal navigates or opens a sheet with pressed haptic feedback.
2. **Integer paise consistency:** Payment amounts, multi-item lines, prorated split refunds, and split tree sums must reconcile cleanly to whole paise.
3. **Never discard items silently:** Editing or splitting itemised payments preserves items or offers an explicit choice (`Mark full ₹X as owed` vs `Clear items and split`).
4. **Offline & local-first:** Core tracking, search, analytics, `.kharcha` backup/restore, and CSV export require zero network calls.
