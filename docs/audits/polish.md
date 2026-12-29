# Kharcha Polish & Production-Readiness Audit (`1.0.0-rc1` → `1.0.0-rc2`)

**Date:** 29 December 2026  
**Device:** `10BF7Y0ECK000SP` (Vivo V2511, Android 16, 3-button nav, 1080×2392)  
**Baseline Build:** `app.kharcha.android` `1.0.0-rc1` (`versionCode 7`, commit `c09120b`, sideload APK `87,808,015` B, SHA-256 `2485da42540da447f46d73ed33a6d51de71e2f5b26e731a3f07cf84866661484`)  
**Data safety:** Installed via `adb install -r`. `appId=10560`, `firstInstallTime=2026-12-06 18:57:32`, `READ_SMS`/`RECEIVE_SMS` grants preserved. Zero user data cleared, seeded, or modified.

## Source-of-Truth Conflicts & Resolution

| Conflict | Resolution (higher source wins) |
| --- | --- |
| Reference 3/4/5 screenshots use orange accent, card gradients, people photos, and green/red delta pills | Rejected per `UI_LANGUAGE.md` & `DESIGN.md`: Kharcha uses lime/neem/haldi/sindoor tokens, flat surfaces (no gradients except trend area fade), no people photos, and `lime-soft`/`haldi-soft` delta pills. |
| Reference 1 (`My Account`) shows a bottom white 5-tab bar with Send/Request/Exchange | Rejected per user instruction ("Keep the floating dock navbar design") & `UI_LANGUAGE.md` §5.1: keep Kharcha's 3-tab floating dock (`Home · Payments · Items`) + separate lime `+` FAB. |
| `HomeDark.html` includes a fictional `₹30,000` monthly budget bar and `₹11,580 left` | Rejected per Honesty Rules & `UI_LANGUAGE.md`: show only real `Day X of Y` elapsed progress and real `Daily avg` (`thisMonthPaise / dayOfMonth`). |
| `HomeDark.html` puts `Home` title + Search + Bell in header | Kept `Kharcha` brand lockup + Settings button (consistent with `UI_LANGUAGE.md`), clean and uncluttered. |

## Baseline Performance Metrics (on `10BF7Y0ECK000SP`, Release APK)

| Metric | Baseline (`c09120b`, `1.0.0-rc1`) | Target |
| --- | ---: | ---: |
| Cold start (`am start -W -S`) | **`943 ms`** (`WaitTime: 949 ms`) | `< 1,000 ms` |
| Tab-switch `gfxinfo` (15 switches: Home ↔ Payments ↔ Items) | `255` frames, **`22` janky (`8.63%`)**, 50th pct **`9 ms`**, 90th `27 ms`, 95th `40 ms`, 99th `117 ms` | Smooth 60 fps (`<= 8.8%`) |
| Sideload APK size | `87,808,015` B (`83.74 MB`) | Track delta |
| Search across 5,000 rows (Jest `perf.test.ts`) | `30 ms` (5K Home `51 ms`, 20K Search `55 ms`) | `< 200 ms` |

## Feature Matrix (PRD v2)

| Feature | Status | Evidence |
| --- | --- | --- |
| First-run onboarding (3 screens, Skip/Back, no auto-perms) | **Working** | `welcome.tsx`, `welcome.test.tsx`, verified on `.qa` (dark & light) |
| Encrypted SQLCipher local DB + fail-closed key | **Working** | `client.ts`, live upgrade preserved `appId=10560` & 43 real payments |
| Optional Bank SMS capture (`sideload` only; stripped in `play`) | **Working** | `SmsReceiver.kt`, `verify-release-manifests.ps1`, live `READ_SMS`/`RECEIVE_SMS` granted |
| UPI Notification Listener (`sideload` only) | **Partial** | Build & unit verified; live GPay/PhonePe alert event awaits real payment |
| Home hero spend, hide amounts, month picker, daily avg, owed | **Working** | `01_home_dark.png`, `01_home_light.png`, `money-card.test.tsx` |
| Home `"To tag"` swipe queue + 1-tap quick-tag chips | **Broken (visual P0)** | `01_home_dark.png` / `01_home_light.png`: transparent row lets `bg-lime` swipe action bleed through |
| Payments search, segmented filter (`All / To tag / Tagged`), day groups | **Working** | `02_payments_dark.png`, `02_payments_light.png`, `perf.test.ts` (`30 ms` on 5K) |
| Items breakdown (`Items / Categories / Shops / Apps`) + empty gate | **Working** | `03_items_dark.png`, `03_items_light.png` (`"Tag 3 more payments"` honest gate) |
| Quick Add payment sheet (chips, recent shops, UPI app, split/owed) | **Working** | `04_add_dark.png`, `04_add_light.png`, `payment-sheet.test.tsx` |
| Payment detail, edit, duplicate, 5s Undo delete | **Working** | `payments-ui.tsx`, `payment-detail-split.test.tsx` |
| Split items & Paid for someone / `/owed` settle | **Working** | `owed.tsx`, `ItemSplitTree.test.tsx`, `owed-grouping.test.ts` |
| Goals (item/category caps & counts) | **Working** | `goal-editor.tsx`, `goal-editor.test.tsx`, `goal-card.tsx` |
| Monthly Recap + PNG share (`1080×1320`) | **Working** | `recap.tsx`, `recap-stats.test.tsx`, `recap-share.test.ts` |
| Settings (Theme, Lock, Capture, Prompts, Shops, Items, Backup, CSV, About) | **Working** | `05_settings_dark.png`, `05_settings_light.png`, `05b_settings_bot_*.png` |
| Encrypted `.kharcha` backup (12-word phrase / password) & restore | **Working** | `backup.tsx`, `backup-crypto.test.ts`, `backup.test.ts` |
| CSV export (`sideload` only) | **Working** | Exposed in Settings (`Export to CSV`) |
| App Lock (PIN + biometrics + `FLAG_SECURE`) | **Working** | `lock.tsx`, `pin.test.ts`, `pin-throttle.test.ts`, verified `FLAG_SECURE` on `.qa` |
| Delete everything (full transient + key + DB wipe) | **Working** | Verified on disposable `.qa` profile cold start |
| Receipt share / screenshot OCR (`receiptShareOcr`) | **Disabled (honest gate)** | `receipt-gate.json` `false`, `kharcha.receiptOcr="false"` in both release APKs; 6 synthetic PNGs verified on `.qa` ML Kit pending 10 genuine screenshots |
| AI receipt lookup (Gemini own-key) | **Disabled** | `aiReceiptLookup: !IS_BETA` (`false` in `1.0.0-rc1/rc2`) |

## UI / UX Issue List (by Severity)

### P0 — Blocking / Severe visual bug
1. **`InboxCard` swipe-action bleed-through (`01_home_dark.png`, `01_home_light.png`):** Removing `bg-surface` from the row wrapper inside `ReanimatedSwipeable` exposed `renderLeftActions` (`bg-lime` `"Snacks"`) directly behind/over every row at rest, making the bottom of Home visually broken.
   - **Fix:** Give the foreground row inside `ReanimatedSwipeable` an opaque `bg-surface` background (no outer border or box-inside-card — clean surface + inset `Divider` hairlines only), and keep `renderLeftActions` / `renderRightActions` strictly clipped underneath until swiped (`overflow-hidden`).

### P1 — High polish / hierarchy
2. **`MoneyCard` month selector wraps to second line when refunds exist (`01_home_dark.png`, `01_home_light.png`):** `"Includes ₹1 refunds"` pushes `"December ⌄"` onto a separate row below the delta pill, breaking the horizontal rhythm.
   - **Fix:** Keep the delta pill (left) and `"December ⌄"` (right) locked on the same horizontal row, and move `"Includes ₹X refunds"` quietly below the pill (or beside the caption line) so the hero stays tight and symmetrical.
3. **`Payments` `"Tap to tag"` text too loud (`02_payments_dark.png`, `02_payments_light.png`):** Every untagged row renders `"Tap to tag · SBI ••1470"` in bright `text-neem` (lime in dark mode), competing with the merchant name and amount.
   - **Fix:** Render `"Tap to tag"` in calm `text-text-muted` (matching Reference 1 & `UI_LANGUAGE.md` §5.4 — the haldi dot on the avatar already signals untagged state!).

### P2 — Medium polish
4. **`Add payment` footer clearance (`04_add_dark.png`, `04_add_light.png`):** `"Split items"` and `"Paid for someone"` sit right against the top edge of the sticky `"Save payment"` footer. Add a clean subtle `border-t border-border` on the sticky footer bar and slightly more scroll clearance (`pb-6`) so controls never look clipped behind `"Save payment"`.
5. **`InboxCard` `"Needs review"` pill & spacing:** Keep the `"37 to tag"` + `"Needs review"` pill crisp on 360 dp + 200% font (`flex-wrap`), and ensure `bg-surface` row clipping matches the rounded card corners (`overflow-hidden rounded-card`).
6. **`Home` `MoneyCard` dark/light `Owed` alignment:** Keep vertical hairline divider cleanly bounded (`self-stretch` instead of `h-full` inside nested flex so Android Yoga never stretches the card).

### P3 — Low / minor refinements
7. Check `TransactionRow` untagged row action spacing so `Payments` and `Home` rows share identical horizontal padding rhythm.
## Phase 2 After Verification (`1.0.0-rc2`, `versionCode 8`)

| Metric | Baseline (`1.0.0-rc1`, `c09120b`) | After (`1.0.0-rc2`, `versionCode 8`) | Delta |
| --- | ---: | ---: | ---: |
| Cold start (`am start -W -S`) | `943 ms` (`WaitTime: 949 ms`) | **`852 ms`** (`WaitTime: 856 ms`) | **`-91 ms`** |
| Tab-switch `gfxinfo` (15 switches) | `22/255` janky (`8.63%`, 99th pct `117 ms`) | **`19/250` janky (`7.60%`, 50th pct `9 ms`, 99th pct `77 ms`)** | **`-1.03 pp`, `-40 ms` p99** |
| Sideload APK size | `87,808,015` B | **`87,801,771` B** | **`-6,244` B** |
| Play APK size | `87,791,363` B | **`87,785,119` B** | **`-6,244` B** |

- **Signed `1.0.0-rc2` (`versionCode 8`) APKs (v2 signer `CN=Kharcha, O=Kharcha, C=IN`, cert SHA-256 `abd702fcfb931c020a1f3bae91f65d575c1f8b6332155fb9192eca21a2ce06b9`):**
  - `app-sideload-release.apk`: `87,801,771` B · SHA-256 `73fab3d586c21b0806a3c1475c465a088e4cd38316c4dd1590eda2eca0c06c2a` · `kharcha.receiptOcr=false`
  - `app-play-release.apk`: `87,785,119` B · SHA-256 `59c4b70955261f52915cf9d455996209b5561151d50df0d74db86682f5b7cbdb` · `kharcha.receiptOcr=false`
- **In-place upgrade on `10BF7Y0ECK000SP` (`rc1` v7 → `rc2` v8):** `Success`, `appId=10560`, `firstInstallTime=2026-12-06 18:57:32`, `READ_SMS`/`RECEIVE_SMS` preserved.
- **Automated gate:** `typecheck` 0 errors · `lint` 0 errors/0 warnings · Jest `66/66` suites (`344/344` tests; `[BENCH 5K] { homeMs: 36, searchMs: 29, receiptMs: 10, sms1000Ms: 3894 }`, `[BENCH 20K] { home20kMs: 37, search20kMs: 67 }`) · `expo-doctor` `19/20` (8 newer Expo SDK 58 patch releases available since Dec 22; lockfile kept untouched to avoid churn in RC2).
- **Screenshots re-verified:** Home (dark & light — swipe bleed-through fixed, delta/month aligned), Payments (dark & light — calm `"Tap to tag"` copy), Add payment (dark), About Kharcha (dark & light — `RC2` badge, `Version 1.0.0-rc2 · Build 8`, 2-card open-canvas layout).
- **Not verified / remaining risks:**
  - Fresh ARM64 runtime install on `x86_64` emulator (release APKs ship `armeabi-v7a,arm64-v8a` only; requires an ARM64 test device or x86_64 dev build).
  - Live GPay/PhonePe notification listener event reconciliation (needs live incoming UPI payment).
  - Quick-commerce screenshot OCR (`receiptShareOcr` / `kharcha.receiptOcr`) intentionally disabled in release pending 10 genuine order screenshots.
  - 360 dp / 200% font scale and live TalkBack spoken walkthrough were not re-run specifically on `1.0.0-rc2` (last checked on `1.0.0-rc1` `.qa`).

