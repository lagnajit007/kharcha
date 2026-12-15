# Kharcha Roadmap: `beta.3` to `1.0`

**Baseline:** `v1.0.0-beta.3` (`main` at `73ec9de`, `versionCode` 6)  
**Workflow:** One step per branch, one PR per step, `main` stays releasable.  
**Per-step verification gate:** `npm run typecheck && npm run lint && npm test`, device verification on connected Android hardware, and a `CHANGELOG.md` entry.

## Positioning & Guardrails

Kharcha's core lane stays focused and local-first:
1. One-tap items for every payment, including kirana and street shops with no receipt.
2. Habits by item (`"70 packs, ₹1,400"`).
3. Calm, three-tab navigation (`Home · Payments · [+] · Items`) with transparent provenance.

## Feature Decisions

| Decision | Item | Rationale |
| --- | --- | --- |
| Keep | Shop memory, tag sheet, auto-tag rules, Owed to me | Core differentiation. |
| Ship next | Shops & Apps breakdowns, Habit goals, Monthly recap, Tagged segment (`Step 2`) | Built behind `BETA_FEATURES`; PRD E1, E3, E4 require them. |
| Ship next | UPI notification capture (`B4`, `Step 3`) | Captures UPI app source and covers payments with no SMS; merges by UPI ref (`B5`). |
| Build (gated) | Quick-commerce screenshot share, on-device (`D1`–`D4`, `Step 4`) | Highest-value capture addition; blocked until anonymized fixtures exist in `tests/fixtures/orders/<app>/`. |
| Build, small | Fees summary line (`"₹X on delivery and handling this month"`) | Surfaces once order lines exist. |
| Build, small | Android developer verification registration (`Step 5`) | Required before global 2027 enforcement for `app.kharcha.android` and release key. |
| Later | Hindi strings, home widget (`E5`), price history polish | Deferred until after beta feedback. |
| Cut | Web/PWA product, Gmail import, Account Aggregator, Groups/splits, Card optimiser, Cashback, Forecasts, Subscriptions, Accessibility overlay | Scope creep; conflicts with calm 3-tab local-first architecture. |
| Defer | "Ask your spending" | Revisit only with on-device answers and fixed question chips. |

## Roadmap Steps

1. **Step 1 — Touch & consistency (`feat/step1-touch-consistency`):**
   - Shared `MonthPill` (44 dp) on Home, Payments, and Items + shared `IconButton` (48 dp) across dismiss/reset/rule delete controls.
   - Single active notice banner on Home (`balanceGap -> batteryTip -> smsGap -> backupReminder`).
   - Home `Owed to me` expandable (`Show all (N)` / `Show less` past 3 rows).
   - Items interactive progress (`x of 5 tagged`) and locked preview cards -> `Payments (To tag)`, category goals -> category-filtered Payments, and `See all` / `Show less` toggle.
   - Payments filtered empty-state `Clear` button uses shared `<Button />`.
   - Themed `android-icon-monochrome.png` (and `mipmap-*/ic_launcher_monochrome.webp`) includes `₹` punch-out.
2. **Step 2 — Unlock built features (`feat/step2-unlock-features`):**
   - Enable `itemExtraTabs`, `goals`, `monthlyRecap`; wire `Tagged` segment on `Payments` (`All | To tag | Tagged`) and remove `paymentsExtendedTabs`.
   - Remove `__DEV__` gate on `/recap`, default `MonthlyRecap` to last month (`-1`) during days 1–7 of the month, add first-week Home recap card + Items `Monthly recap` row, and use `SegmentedControl` + clean card divider styling.
3. **Step 3 — Notification capture (`feat/step3-notification-capture`):**
   - Enable `notificationCapture: IS_SIDELOAD`, remove `__DEV__` runtime guards in `src/capture/notifications.ts`, restore `UpiNotificationListener` in `sideload` manifest (keeping `play` stripped), add Android Restricted Settings guidance in `src/app/capture.tsx`, and test with live GPay/PhonePe alerts on hardware.
4. **Step 4 — Quick-commerce share (`feat/step4-quick-commerce-ocr`):**
   - Blocked until anonymized screenshots exist under `tests/fixtures/orders/<app>/`. Add share intent filter, ML Kit on-device OCR in release builds, platform templates, fees + item reconciliation, and monthly delivery/handling fee line.
5. **Step 5 — Release hardening:**
   - Android Developer Verification, Play flavor audit, low-RAM device verification, live TalkBack walkthrough, repository `LICENSE` choice, and keystore backup verification.
