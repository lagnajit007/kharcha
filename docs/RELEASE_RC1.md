# Kharcha 1.0.0-rc1 (`versionCode` 7) — Release Notes & Verification

**Date:** 21 December 2026  
**Package ID:** `app.kharcha.android` (`minSdk 24`, `targetSdk 36`, ABIs: `arm64-v8a`, `armeabi-v7a`)  
**Release Tag:** `v1.0.0-rc1`  

## Signed Release Artifacts

| Flavor | Path | Size (bytes) | SHA-256 Checksum |
| --- | --- | ---: | --- |
| **Sideload (`sideloadRelease`)** | `apps/mobile/android/app/build/outputs/apk/sideload/release/app-sideload-release.apk` | `87,806,379` | `884ec4dd2ea0f00d4ccf68815dfc37235b96b8274606328b1aa2878e34e59d1c` |
| **Google Play (`playRelease`)** | `apps/mobile/android/app/build/outputs/apk/play/release/app-play-release.apk` | `87,789,727` | `dbc04adaa76c0241e10c27deb8f836ec8a6f12b6df9dbb3033025f4d35c515ba` |

**Verified APK Signature Scheme v2 Signing Certificate:**
- **DN:** `CN=Kharcha, O=Kharcha, C=IN`
- **SHA-256:** `abd702fcfb931c020a1f3bae91f65d575c1f8b6332155fb9192eca21a2ce06b9` (matches `apps/mobile/scripts/android-release-cert.sha256` and `1.0.0-beta.3`)

## What Changed Since `1.0.0-beta.3` (`Steps 1–9`)

- **Touch & UI System (`Steps 1, 5, 6`):** Unified `primitives.tsx` controls (`IconButton`, `MonthPill`, `SegmentedControl` with UI-thread sliding active pill, `QuantityStepper`), 5-block Home cap with single notice priority, 1-tap quick-tag chips + `InboxCard` row collapse / calm settled fade, hide-amounts privacy mode (`MoneyCard` with directional month shift + `scaleX` progress bar fill & `Recap`), Stitch v3 `Add payment` polish (`PaymentForm`), dedicated per-person `/owed` overview, `PaymentDetail` expandable bank SMS/UPI reference disclosure, Stitch v3 secondary screen polish (`About Kharcha`, `Shop names`, `Categories and items`, `Prompts`, `Backup & restore`), `GoalCard` progress layout + editor, transparent `@1x`/`@2x` 3D clay WebP illustrations, dark splash (`#0C110E`), branded notification icon, `Welcome` animated capsule progress dots, and reduced-motion-guarded navigation/sheet/goal transitions.
- **Unlocked Insights & Recaps (`Step 2`):** Enabled `Shops`, `UPI Apps`, `Goals`, `Tagged` filter, and permanent `/recap` access (defaults to previous month on days 1–7 IST) with notification deep links, native Android `FileProvider` **Share recap image** (`1080×1320` PNG), and text summary share.
- **UPI Notification & SMS Capture (`Step 3`):** Flavor-aware sideload capture (`IS_SIDELOAD`), Android Restricted Settings guidance, UPI-reference + amount/time matching, and strict exclusion of `READ_SMS`, `RECEIVE_SMS`, `SmsReceiver`, and `UpiNotificationListener` from `playRelease`.
- **Receipt Intelligence Foundation (`Step 4`):** Versioned templates (`zepto-v1`, `blinkit-v1`, `instamart-v1`, `swiggy-v1`, `zomato-v1`, `generic-v1`) with integer-paise reconciliation, refund support, monthly delivery/handling fee insights, and `OcrReader.kt` cross-script Devanagari/Latin line deduplication verified on-device via `.qa` across all 6 synthetic fixtures (`english-clean`, `hindi-devanagari`, `mixed-hindi-english`, `rotated-7deg`, `cropped-left-and-bottom`, `low-contrast`); `receiptShareOcr` & `kharcha.receiptOcr` kept `false` in release builds until 10 genuine order fixtures pass.
- **Performance & Security Hardening (`Steps 7 & 8`):** Reduced debug tab-switch jank (`16.4%` → `10.57%` on `.qa`), verified 5K/20K SQLite benchmarks (`src/db/perf.test.ts`), enforced `allowBackup="false"`, `usesCleartextTraffic="false"`, `FLAG_SECURE` app-lock protection, fail-closed SQLCipher keys, and full transient wipe on `Delete everything`.

## Privacy & Permissions Summary

- **Offline-first & local SQLCipher storage:** Financial data stays on the device inside an encrypted SQLite database whose key is stored in Android Keystore via `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`).
- **Flavor separation:**
  - `sideloadRelease` includes optional, user-consented `READ_SMS`, `RECEIVE_SMS`, `SmsReceiver`, and `UpiNotificationListener` solely for on-device transaction parsing.
  - `playRelease` strips all SMS permissions, `SmsReceiver`, and `UpiNotificationListener` from the compiled `AndroidManifest.xml` (verified via `verify-release-manifests.ps1` and `aapt2`).
- **Zero telemetry:** No analytics SDKs, ad networks, or background cloud sync; optional network calls occur strictly on explicit user tap (`Check for updates` or AI receipt extraction if configured).

## Upgrade & Installation Instructions (from `1.0.0-beta.3`)

1. **Back up first:** Open Kharcha `1.0.0-beta.3` → **Settings → Backup & Restore → Back up now** and store your `.kharcha` file safely alongside your 12-word recovery phrase or password.
2. **Verify checksum:** Run `Get-FileHash app-sideload-release.apk -Algorithm SHA256` (must match `884ec4dd2ea0f00d4ccf68815dfc37235b96b8274606328b1aa2878e34e59d1c`).
3. **Install over `beta.3`:** Transfer `app-sideload-release.apk` to the phone and install in place (`adb install -r app-sideload-release.apk` or tap the APK on-device). Both packages share `app.kharcha.android`, signing cert `abd702...06b9`, and increment `versionCode` `6 → 7`.

## Release Verification & Smoke Checklist

- **Manifest & signature verification:** Passed (`verify-release-manifests.ps1`, `apksigner`, `aapt2`).
- **PackageManager in-place upgrade (`beta.3` v6 → `1.0.0-rc1` v7):** Passed on isolated `emulator-5554` (`appId=10218` preserved). *(Note: ARM-only native `.so` release builds require an ARM64 physical device for live runtime execution of the upgrade; `10BF7Y0ECK000SP` was kept untouched to preserve user data.)*
- **On-device smoke checks for physical upgrade:**
  1. Unlock app with PIN/biometrics and confirm pre-upgrade balance and transactions appear unchanged.
  2. Open **About Kharcha** and confirm version `1.0.0-rc1` (`versionCode` 7).
  3. Toggle Airplane mode and verify Home, Payments search, Items (`Shops`/`Apps`/`Goals`), and Recap open offline.
  4. Test manual quick-add (`+`), swipe `Owed`, and export a fresh `.kharcha` backup.
- **Play distribution readiness:** Before external publication, register Android developer identity and manually upload `playRelease` artifacts per Google Play Console requirements (`publication` remains manual).
