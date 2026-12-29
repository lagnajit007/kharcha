# Changelog

## [1.0.0-rc2] - 2026-12-29

### Polish & production-readiness audit (`versionCode` 8)
- **P0 fix (`InboxCard`):** Restored opaque `bg-surface` foreground row background inside `ReanimatedSwipeable` so left/right swipe actions (`bg-lime` quick-tag, `Skip`) never bleed through rows at rest on Home.
- **P1 fixes (`MoneyCard`, `TransactionRow`):** Locked delta pill and `Month ⌄` selector onto a single horizontal row (placing refund notes cleanly underneath), bounded the vertical hairline divider between `Daily avg` and `Owed to you` with `self-stretch`, and softened `"Tap to tag"` text in `TransactionRow` to `text-text-muted` (matching Reference 1; the haldi dot on the avatar signals untagged state).
- **P3 fix (`About`):** Parsed `RC<N>` dynamically so `1.0.0-rc2` displays the `RC2` stage badge.
- **Tests & Release:** Added `MoneyCard` regression test covering refund note + `Daily avg` + `Owed to you` + month picker coexistence (`66/66` suites, `344/344` tests). Built and verified signed `1.0.0-rc2` (`versionCode` 8) APKs (`app-sideload-release.apk`: `87,801,771` B, SHA-256 `73fab3d586c21b0806a3c1475c465a088e4cd38316c4dd1590eda2eca0c06c2a`; `app-play-release.apk`: `87,785,119` B, SHA-256 `59c4b70955261f52915cf9d455996209b5561151d50df0d74db86682f5b7cbdb`; `kharcha.receiptOcr=false` on both).
- **On-device verification (`10BF7Y0ECK000SP`):** Upgraded in place over `1.0.0-rc1` (`appId=10560`, `firstInstallTime` and `READ_SMS`/`RECEIVE_SMS` grants preserved). Cold start improved **`943 ms` → `852 ms`**, tab-switch `gfxinfo` jank improved **`8.63%` (`22/255`, 99th pct `117 ms`) → `7.60%` (`19/250`, 50th pct `9 ms`, 99th pct `77 ms`)**. Saved full audit & feature matrix to `docs/audits/polish.md`.

## [1.0.0-rc1] - 2026-12-21

### Step 9 — Local release candidate & motion polish
- Configured `1.0.0-rc1` (`versionCode` 7) in `apps/mobile/app.json` (`RELEASING.md`, `scripts/verify-release-manifests.ps1`, `scripts/android-release-cert.sha256`).
- Applied reduced-motion-aware StageShow navigation & causal motion polish across `apps/mobile` (`SpringControls.Provider` and `useMotionEnabled()` Stack transitions in `src/app/_layout.tsx`, `AppBottomSheetModal` reduced-motion guards in `src/components/ui/bottom-sheet.tsx`, animated `GoalCard` fill bar in `src/components/kharcha/goal-card.tsx`, sliding active pill in `SegmentedControl`, directional month shift + GPU `scaleX` elapsed progress bar in `MoneyCard`, animated capsule step dots in `Welcome`, and `LinearTransition` row collapse + empty fade in `InboxCard`), aligned `PaymentForm` (`src/components/payments/payment-sheet.tsx`) with Stitch `Add Payment (v3 — Fintech Polish)` & `Add Payment (Dark, v3)` (`node_4505270763096254834` / `node_11921000590245056439`: suggested `lime-soft` item chips, unboxed hairline Paid via / UPI app / Split items / inline Note / Date rows, bordered dark-safe 3×4 keypad, open-canvas footer), and integrated Step 9 RC1 UX/asset additions (`@2x` transparent WebPs, `PressableSpring`, `item-trend`, `items-overview`, `recap-stats`, `goal-editor`, `use-purge-messages`).
- Added dedicated per-person **Owed to me** route (`src/app/owed.tsx`, `src/lib/owed-grouping.ts`) with incoming credit matches & 1-tap `Settle` (`Home` quick-action & header link), **"Paid for someone"** quick links inside `Add payment` & `TagSheet`, expandable **Bank SMS & UPI reference** disclosure in `PaymentDetail` (`payments-ui.tsx`), native zero-dependency **Share recap image** (`shareRecapImage` PNG via `FileProvider` in `KharchaSmsModule.kt`, `src/lib/recap-share.ts`, wired on `src/app/recap.tsx`), and Stitch v3 secondary screen polish across **About Kharcha** (signing cert SHA-256 share + live GitHub release check + repo link + sideload verification card), **Shop names** (header `Merge` + featured selected shop summary card), **Categories and items** (header `+`, `Items | Categories` segmented toggle, searchable grouped categories), **Prompts & auto-tag rules** (`SegmentedControl` frequency toggle), and **Backup & restore** (encrypted vault status illustration + haldi age alert banner).
- Aligned Home with Stitch `Home (Dark, v3)` (`HomeDark.html`, keeping the existing floating dock navbar intact): flat `bg-surface` hero `MoneyCard` with inline month selector, real `Daily avg` pace, and integrated `Owed to you` metric strip (zero invented budget); clean headered `"To tag"` queue with compact 1-tap chips (`InboxCard`); plus minimal-container polish across `Payments` (high-contrast `bg-on-lime`/`text-lime` filter count badge + uppercase day headers), `Items` (reused sliding `SegmentedControl`), `About` (6 → 2 bordered cards, open-canvas prose), `Owed` (hairlines instead of vertical rail), and `Settings` (cleaner `Theme` radio group).
- Improved `OcrReader.kt` bilingual line merging (`mergeScriptLines` / `boxesOverlapSameRow`) so Devanagari OCR lines cleanly replace overlapping Latin bounding boxes without duplicating mixed/Hindi items (`"to,00"`, `"R4i QC"`, `"।NR"`), verified end-to-end in `.qa` debug mode across all 6 synthetic `tests/ocr-fixtures/*.png` screenshots (`english-clean`, `hindi-devanagari`, `mixed-hindi-english`, `rotated-7deg`, `cropped-left-and-bottom`, `low-contrast`) while keeping `kharcha.receiptOcr="false"` and `receiptShareOcr=false` in release APKs.
- Built and verified both locally signed release APKs (`app-sideload-release.apk` and `app-play-release.apk`): verified APK Signature Scheme v2 certificates against `abd702fcfb931c020a1f3bae91f65d575c1f8b6332155fb9192eca21a2ce06b9`, verified merged manifests (`allowBackup="false"`, `usesCleartextTraffic="false"`, `kharcha.receiptOcr="false"`, and Play stripping of `READ_SMS`/`RECEIVE_SMS`/`SmsReceiver`/`UpiNotificationListener`), verified signature-compatible `1.0.0-beta.3` (`versionCode` 6) → `1.0.0-rc1` (`versionCode` 7) PackageManager upgrade on disposable `emulator-5554`, and verified live `.qa` screenshots on `10BF7Y0ECK000SP`.
- Recorded release notes, APK checksums, privacy documentation, and manual smoke checklist in `docs/RELEASE_RC1.md`, updated `docs/audits/security.md`, `docs/FEATURE_STATUS.md`, `docs/QA_ACCEPTANCE.md`, and `docs/BLOCKED.md`, and created local annotated tag `v1.0.0-rc1`.

## [Unreleased] - 2026-12-13

### Step 1 — Touch & consistency
- Standardized `MonthPill` (44 dp across Home, Payments, and Items) and `IconButton` (48 dp across Home notices, Payments filter reset, Prompts rules, and Owed rows).
- Limited Home banners above `To tag` to one notice at a time (`balanceGap` → `batteryTip` → `smsGap` → `backupReminder`) and added `"Show all (N)"` / `"Show less"` on Home `Owed to me`.
- Made Items `"x of 5 tagged"`, `"Trends preview"`, and category goal cards interactive (`To tag` and category-filtered Payments), added `"Show less"` after `"See all"`, unified Payments empty-state Clear to `Button`, and fixed `android-icon-monochrome.png` rupee cutout.

## [1.0.0-beta.3] - 2026-12-07

### Changed
- **Six-screen UI & interaction polish (`DESIGN.md` / `UX-PRINCIPLES.md` v2):**
  - Replaced internal in-sheet zig-zag receipt edges with clean dashed hairline dividers (`DashedDivider`), removed floating screen subtitles, standardized dark `surface-raised` (`#1E2822`) / `surface` (`#161E19`) / `canvas` (`#0C110E`) separation, switched disabled primary buttons to `surface-muted` + `text-faint` without opacity wash, and enforced theme-aware `TextButton` contrast.
  - Replaced the floating `+` pill with a docked `56dp` lime center `+` button inside `Home · Payments · [+] · Items` navigation.
  - **Home:** One-row wordmark header, dark forest `MoneyCard` with inline month pill + `Day X of Y` / comparison pill + elapsed progress bar, `Owed to me` summary card with Wise-style settlement timeline modal, stat tiles with previous-month comparison deltas, and capped 5-row `Recent` card.
  - **Payments:** `All | To tag` segmented filter with haldi badge, neutral default month pill, `₹X spent` day totals, and swipe actions (`Owed` / 5s-undoable `Delete`).
  - **Items:** Top-right month selector, 5-segment progress card, `Items | Categories` segmented toggle, clean `%` share bars, inline `Manage items & categories` row, and `Trends preview` locked state.
  - **Add payment, Payment detail, & Owed to me:** Hero ₹ amount with quick-add chips (`+₹10`/`+₹20`/`+₹50`/`+₹100`), live payee autocomplete, uniform 56dp `ListGroup` rows (`Paid with`, `Date`, `Note`), header overflow delete + 5s Undo, Linear-style `1px` elbow split tree with `Mine | Owed to me | Reimbursable` and `Full | Equal | Custom` segmented controls.
- **Loading, empty, & error feedback:** Delayed `400ms` skeleton placeholders (`Skeleton.Home`, `Skeleton.Payments`, `Skeleton.Items`), `160ms` month-switch fade, cancellable inline SMS import progress row, and local supersampled 3D clay WebP illustrations (`items-locked`, `owed-empty`, `generic-error`) rendered with `expo-image`.

## [1.0.0-beta.2] - 2026-12-07

### Added
- **Foundation tokens & primitives (Spec 01):** Centralized color, spacing, radius, typography, and motion (`useMotion` respecting reduced motion), `ScreenHeader`, `RowLink`, searchable `PickerSheet`, `PressableScale`, `Skeleton` (`useDelayedLoading`), plain factual copy module, and strict ESLint enforcement (`no-console` and zero raw hex outside theme/brand modules).
- **Navigation & swipeable onboarding (Spec 02):** Contextual 1-line screen subtitles across tabs and pushed routes, unified back headers, 3-step horizontal swipeable intro carousel with top-right `Skip` and back-navigation recovery, plus `Replay intro` in Settings.
- **Decluttered Add Payment & smart ranking (Spec 03):** Ranked 3 suggested item chips (`shop+amount > shop > time-of-day > recent > starter`) + searchable `More` picker, `<RowLink>` rows for `Paid with` and `Date`, collapsible `More details` for notes, and capped day groups (`7` visible + `See all (N)`) on Payments.
- **Itemized split tree (Spec 04):** Linear-style `1px` vertical trunk `ItemSplitTree` inside Add payment (`+ Add item`, `Split equally`, `Fill last with remainder`, live `Left to assign` feedback) and read-only itemized breakdown in Payment Detail.
- **Capture fallbacks & bank statement CSV import (Spec 05):** Running `(bank, last4)` balance-gap detection (`₹X left your account (••1234). Add it?`), dismissible battery-optimization helper card, and on-device Indian bank statement CSV parser/importer with UPI/amount dedupe.
- **Micro features (Spec 07):** 5-second undoable shop and item merges (`useUndoableMerge`), non-nagging week-1 / 14-day backup reminder respecting quiet hours, and Android Quick Settings tile (`AddPaymentTileService`) deep-linking to Add payment.
- **Recovery phrase & share-sheet backup (Spec 08):** Offline 2048-word BIP-39 12-word recovery phrase generator with 3-word confirmation check (alongside optional 8+ char password), native Android `FileProvider` share-sheet export (`Back up now`), SAF folder copy warnings, last-backup destination status in Settings & Backup, 5-failure restore cooldown backoff, `No backup? Rebuild from a bank statement` shortcut, and Google Find Hub safety link.

## [1.0.0-beta.1] - 2026-12-06

### Added
- Signed universal Android release APK (`app.kharcha.android`, `versionCode` 4, `arm64-v8a` + `armeabi-v7a`) built with the `sideload` flavor.
- Android distribution flavor split (`sideload` vs `play`): sideload release enables local bank SMS capture and CSV export, while the `play` flavor strips `READ_SMS`, `RECEIVE_SMS`, `SmsReceiver`, and `UpiNotificationListener` from the merged manifest.
- Optional **Evening check-in** reminder (`off` by default, max once per day, quiet-hours warning, deep-links into Add payment).
- Calm dismissible 3-day SMS-gap prompt on Home and last-used UPI app / shop autocomplete / 1-tap item chips in Add payment.
- Redesigned **Split expense** visual tree UX (`Your share` / `Owed to me` / `Paid for someone`, live remaining/balance state, `Split equally` with people counter, `Add person`, explicit paise remainder handling, itemized recovery action, and 5-second Undo snackbar).
- Out-of-the-box GitHub Issues / OS share fallback in **Send feedback** when no external feedback URL is set, plus **About Kharcha** transparency & GitHub Releases update check.
- Compressed Home empty-state illustration (`empty-home-sms.webp`) with clean dark-mode surface framing.

### Fixed
- **PIN lockout across reboot (`SEC-1`):** Re-anchored monotonic lockout deadlines across device reboots and process restarts so penalties never inflate to multi-day lockouts or reset to zero.
- **App Lock screen-reader privacy (`SEC-2` / `A11Y-1`):** Hid protected screen descendants (`display: none`) when locked or covered so accessibility services cannot read underlying amounts on Android.
- **Empty Home FAB overlap (`A11Y-2`):** Hid the floating `+ Add payment` pill when there are zero payments, fixing overlap over `Fill automatically` at 200% font scale.
- **Add payment hero `"0"` & bottom scroll:** Eliminated vertical hero number clipping on Android and kept bottom inputs clear of sticky footer / soft keyboard at 100% and 200% font scale.
- **CSV export completeness:** Added `Category` and `Source` columns to spreadsheet exports.
- **Accessibility polish:** Spoken rupee announcements (`formatSpokenRupees`), `min-h-[44px]` chip targets, and `accessibilityViewIsModal` on bottom sheets.

### QA step 1 — integrate beta month picker, notices, split and recovery flows with QA dock

### QA step 2 — enable goals, shop and app insights, tagged filter and IST recaps

### QA step 3 — gate alert capture by flavor and explicit consent and restore sideload permissions

### Step 4 — Local receipt intelligence
- Extended `src/capture/parse/receipt.ts` with versioned templates (`zepto-v1`, `blinkit-v1`, `instamart-v1`, `swiggy-v1`, `zomato-v1`, `generic-v1`), multi-line OCR buffering, tip/tax/delivery-handling classification, and refund extraction in integer paise.
- Updated `src/app/share.tsx` to surface template versions, editable refund deductions, exact integer-paise reconciliation, duplicate UPI-ref/window guards, and manual recovery.
- Added monthly delivery and handling fee aggregation (`deliveryHandlingPaise`) in `src/db/repo.ts`, `src/app/(tabs)/items.tsx`, and `src/app/recap.tsx`.
- Kept `receiptShareOcr` disabled (`src/lib/receipt-gate.json`) until 10 genuine order screenshot fixtures pass on-device validation.

### Step 5 — Complete UI and interaction system
- Consolidated duplicate `IconButton` and `SegmentedControl`/`Segments` definitions out of `controls.tsx` into `src/components/ui/primitives.tsx` and removed unused `ScreenHeader.tsx`; cleared all ESLint warnings and added `src/lib/ui-lint.test.ts` to enforce token-only colours and single shared component definitions.
- Added persisted hide-amounts privacy mode (`privacy.hideAmounts`) via `HideAmountsProvider` with a top-right eye toggle on Home `MoneyCard` and `Recap`, masking Hero, row, Home KPI/Owed, and Goal amounts when enabled.
- Updated `MoneyCard` delta pills (`lime-soft`/`haldi-soft`), standardized Home notice banners (`batteryTip`, `balanceGap`, `backupReminder`) to flat `bg-hero` nudge cards, enforced the 5-block Home cap, and added 1-tap quick-tag chips directly inside `InboxCard` rows.
- Added `Transfer` row badges on self-transfers, upgraded `GoalCard` to the 44 dp tinted-tile progress layout, added status pills (`To tag` / `Tagged` / `Skipped` / `Transfer` / `Refund`) in `PaymentDetail`, added a top local-vault card and leading 20 dp `neem` line icons in Settings, added `Top shop`, `Top UPI app`, and `"Share summary"` to `Recap`, added the in-app 3×4 pill numeric keypad in `PaymentForm`, and aligned Welcome active progress dots to `neem`.

### Step 6 — Branding and assets
- Connected all 10 user-supplied transparent 3D clay WebP illustrations in `assets/illustrations/` (upgrading the low-res 1x PNG empty/search states to crisp transparent WebPs, connecting `hero-card-chai.webp` on Recap and `phone-chai-receipt.webp`, alongside existing `@1x`/`@2x` `items-locked`, `owed-empty`, and `generic-error` WebPs) with `onError` fallback handling in `IllustrationView`.
- Added dark-mode splash configuration (`#0C110E`) to `app.json`, replaced generic Android `ic_menu_edit`/`ic_dialog_info` icons in `TagPromptNotifier.kt` with branded `ic_kharcha_notification.png` (`android-icon-monochrome.png` rupee shield cutout + `#12332A` tint), updated `about.tsx` and `settings.tsx` copy for release readiness, and removed unreferenced Expo template assets (`expo.icon/`, `expo-badge*`, `react-logo*`, `tutorial-web.png`, `tabIcons/`, `logo-glow.png`, `favicon.png`).

### Step 7 — Accessibility and performance
- Replaced `setState`-during-render in `src/db/provider.tsx` (`useQuery`) with `useMemo` + deterministic identity tokens, converted `KharchaAnimatedIcon` in `src/components/ui/animated-icon.tsx` from per-frame SVG `useAnimatedProps` invalidation to native compositor transform animations (and static Lucide icons when inactive/reduced), set `detachInactiveScreens={false}` + `freezeOnBlur: true` in `(tabs)/_layout.tsx`, and gated `adjustsFontSizeToFit` on `dock.tsx` labels above `fontScale > 1.2`.
- Fixed device-caught layout and component issues: wrapped `MoneyCard` header controls and `InboxCard` header at 360 dp + 200% font, capped `MerchantAvatar` monogram scaling inside 40 dp tiles (`maxFontSizeMultiplier={1.15}`), added dark-surface border contrast to `PaymentForm` 3×4 keypad pills, and fixed `recap.tsx` `"Share summary"` button icon prop.
- Added isolated synthetic SQLite benchmark suite `src/db/perf.test.ts` verifying 5,000- and 20,000-payment scaling, 1,000-SMS ingest, and receipt draft matching without touching user device databases.

### Step 8 — Independent security audit
- Hardened `settings.tsx` `deleteAllKharchaData` with `KharchaSmsModule.clearAllTransientData` / `clearAllTransientCaptureState` (`src/capture/share.ts`) to wipe cached `kharcha-share-*` files, temporary backup shares, pending `TagPromptReceiver` actions, evening reminders, and posted notifications with failure reporting.
- Unified `readCachedImageBase64` / `readCachedImageForAi` in `KharchaSmsModule.kt` behind `receiptOcrEnabled()`, re-asserted `FLAG_SECURE` (`ScreenCapture.preventScreenCaptureAsync("lock")`) on foreground resume in `src/lock/lock.tsx`, verified zero unguarded `http://` or native `Log` calls, confirmed `0 critical / 0 high` production vulnerabilities via `npm audit --omit=dev`, verified `FLAG_SECURE` + blocked `screencap` + cold-restart wipe on disposable `app.kharcha.android.qa` data, and updated `docs/audits/security.md`.
