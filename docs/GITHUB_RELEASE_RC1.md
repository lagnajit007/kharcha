# Kharcha 1.0.0-rc1 (Pre-release)

> **Privacy-first, local-encrypted itemised expense tracker for Android.**
> Shows what your UPI payments actually bought — offline, with SQLCipher encryption and zero telemetry.

## Download & Verify

| Build | File | Size (bytes) | SHA-256 Checksum |
| --- | --- | ---: | --- |
| **Android Sideload** (recommended for GitHub installs; includes optional local SMS & notification capture + CSV export) | `app-sideload-release.apk` | `87,808,015` | `2485da42540da447f46d73ed33a6d51de71e2f5b26e731a3f07cf84866661484` |
| **Google Play Flavor** (SMS permissions, `SmsReceiver`, and `UpiNotificationListener` stripped from manifest) | `app-play-release.apk` | `87,791,363` | `3d8e0fb5399588178f17d72fdff05237397e9d197912f20950ed5677a75ddc7a` |

**Signing Certificate (APK Signature Scheme v2):**
- **Package ID:** `app.kharcha.android` · **`versionCode`:** `7` · **`minSdk`:** `24` · **`targetSdk`:** `36` · **ABIs:** `arm64-v8a`, `armeabi-v7a`
- **DN:** `CN=Kharcha, O=Kharcha, C=IN`
- **SHA-256:** `abd702fcfb931c020a1f3bae91f65d575c1f8b6332155fb9192eca21a2ce06b9`

Verify before installing (Windows PowerShell):
```powershell
Get-FileHash app-sideload-release.apk -Algorithm SHA256
# Expect: 2485da42540da447f46d73ed33a6d51de71e2f5b26e731a3f07cf84866661484
```

## What's New Since `1.0.0-beta.3`

- **Stitch v3 UI & navigation polish:** Updated `Add payment`, dedicated per-person **Owed to me** (`/owed`) overview with incoming credit settlement matching, `Paid for someone` links, expandable **Bank SMS & UPI reference** disclosure in Payment Detail, **About Kharcha** (signing cert SHA-256 display/share, live GitHub release check, sideload verification note), **Shop names** (featured selected shop card + header Merge), **Categories and items** (header `+`, `Items | Categories` segmented toggle), **Prompts** segmented control, and **Backup & restore** vault status card with staleness alert.
- **Monthly Recaps & Insights unlocked:** Enabled `Shops`, `UPI Apps`, `Goals`, `Tagged` filter, permanent `/recap` access (defaults to previous month on days 1–7 IST), hide-amounts privacy mode, and native **Share recap image** (`1080×1320` PNG).
- **StageShow causal motion:** Added UI-thread sliding active pill in `SegmentedControl`, directional month shift + `scaleX` progress bar in `MoneyCard`, animated capsule dots in `Welcome`, and `LinearTransition` row collapse/empty fade in `InboxCard` — all respecting Android Reduce Motion. Debug `gfxinfo` tab-switch jank improved from `16.4%` → **`8.87%`**.
- **Flavor-aware UPI & SMS capture:** `sideloadRelease` supports optional, user-consented on-device SMS & notification capture with Restricted Settings guidance; `playRelease` strips `READ_SMS`, `RECEIVE_SMS`, `SmsReceiver`, and `UpiNotificationListener`.
- **Receipt OCR foundation (still gated in RC1):** Versioned Zepto/Blinkit/Instamart/Swiggy/Zomato templates and `OcrReader` cross-script Devanagari/Latin deduplication verified on-device across 6 synthetic PNG fixtures; `kharcha.receiptOcr` remains `false` in release builds until 10 genuine order screenshots pass.
- **Security & reliability:** Verified zero critical/high vulnerabilities (`npm audit --omit=dev`), `allowBackup="false"`, `usesCleartextTraffic="false"`, `FLAG_SECURE` app-lock protection, fail-closed SQLCipher keys, and full transient wipe on **Delete everything**.

## Upgrading from `1.0.0-beta.3`

1. Back up first: **Settings → Backup & restore → Back up now**. Store your `.kharcha` file and 12-word recovery phrase safely.
2. Verify the APK SHA-256 checksum above.
3. Install `app-sideload-release.apk` in place over `beta.3` (same package ID and signing cert; `versionCode` `6 → 7`).

## Known Limitations / Pre-1.0 Notes

- Receipt share/screenshot OCR (`receiptShareOcr` / `kharcha.receiptOcr`) is intentionally disabled in `1.0.0-rc1` pending 10 real quick-commerce order screenshots.
- Live GPay/PhonePe notification reconciliation and low-RAM (`<= 3 GB`) budget device stress tests remain tracked in `docs/BLOCKED.md`.
- Licensed under the **MIT License**.
