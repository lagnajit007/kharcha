# Kharcha v1.0.0 (versionCode 9)

**Release Date:** 30 December 2026  
**Package ID:** `app.kharcha.android`  
**Signing Certificate:** `CN=Kharcha, O=Kharcha, C=IN`  
**Signing Certificate SHA-256:** `abd702fcfb931c020a1f3bae91f65d575c1f8b6332155fb9192eca21a2ce06b9`  
*(Same key across beta.1–beta.3, rc1, rc2, and 1.0.0 — safe to install directly over existing data.)*

## Signed Release Artifacts

| Flavor | File | Size (bytes) | Size (MB) | SHA-256 |
|---|---|---:|---:|---|
| Sideload (direct APK) | `app-sideload-release.apk` | `87,813,775` | `83.7 MB` | `4bbdb88c09c5b7b96ff8ac0372227c57c264450050ef005b6f9cff8f26f618ed` |
| Play (no SMS capture) | `app-play-release.apk` | `87,797,119` | `83.7 MB` | `93a02fd82e0cb4abc43ea3f3db4a47cdfe506fdbc720c2b1ef7c60e262b51605` |

Both APKs passed:
- `scripts/verify-release-manifests.ps1` (package ID, `versionName=1.0.0`, `versionCode=9`, `allowBackup=false`, cleartext disabled, capture permissions isolated to `sideload`).
- `apksigner verify --verbose --print-certs` (V2 signature valid).
- `aapt2 dump xmltree` confirming `kharcha.receiptOcr=false` in release builds.

## What's New in 1.0.0

- **Cohesive v4 visual system:** Edge-to-edge `OverviewWash` gradient in light and dark modes, `22px` `screen-title` header hierarchy (registered in `tailwind-merge`), generous spacing, and smooth GPU-composited `DockFade` behind the floating capsule dock.
- **Clean empty states:** Empty Home and Payments screens show only the illustration, heading, sub-heading, and action button (no `₹0` hero, month picker, or filter bar until data exists).
- **Consolidated Payments filters & day cards:** Single `48×48` circular icon-only filter button beside the search bar opening a section-wise `FilterSheet` (`Status`, `Date range`, `Type`, `Categories`, `Merchant`, `Amount` with `₹500+`, `Payment app`), plus rounded day-group cards matching Home.
- **Keypad-first Add Payment & seamless sheets:** Instant amount keypad, quick amounts, `Paid via` pills, collapsed `"Shop, items and notes"` row with chevron, and matched `surfaceClassName` sheet backgrounds eliminating top-strip seams on `Add payment` and `Tag Sheet`.
- **Active-week Monthly Recap chart:** `WeeklySpend` redesigned with capsule tracks, rounded lime fills, aligned Y-axis ticks, and automatic shift to the latest active 7-day window when the last 7 calendar days have zero spend.
- **Immediate Items breakdowns:** Unlocks once 1 payment is tagged (with a quiet hint until 5 are tagged), keeping Shops, Apps, Goals, and habit limits accessible without hiding real data.
- **Local privacy & release bridge:** Encrypted SQLCipher DB, Argon2id + AES-256-GCM `.kharcha` backups, app lock with PIN/biometrics and `FLAG_SECURE`, and GitHub Actions release dispatch bridging `lagnajit007/kharcha` with `lagnajit007/kharcha-site`.

## Verification Summary (`apps/mobile`)

- `npm run typecheck`: **Pass** (exit 0)
- `npm run lint`: **Pass** (0 errors, 0 warnings)
- Jest: **73/74 suites (368/369 tests)** in parallel (`perf.test.ts`: `homeMs: 47 ms`, `searchMs: 29 ms`, `receiptMs: 11 ms`, `sms1000Ms: 4,887 ms`, `home20kMs: 56 ms`, `search20kMs: 85 ms`). `src/capture/ingest.test.ts` passed **21/21 in `6,030 ms`** in isolation.
- `npm run doctor`: **19/20** (8 newer Expo SDK 58 patch versions intentionally held for `v1.0.1`).

## Known Limitations / Deferred

- `kharcha.receiptOcr` / `receiptShareOcr` stays `false` until 10 genuine Zepto, Blinkit, Instamart, Swiggy, and Zomato receipt fixtures pass reconciliation.
- 8 Expo SDK 58 patch updates deferred to `v1.0.1`.
- Auto-sync from `lagnajit007/kharcha` to `lagnajit007/kharcha-site` requires adding the `KHARCHA_SITE_DISPATCH_TOKEN` secret on GitHub.

## Publishing Checklist (Manual)

1. Verify `app-sideload-release.apk` is renamed to `Kharcha.apk` when attaching to the GitHub Release (matches `updates.ts` and `kharcha-site`).
2. Add `KHARCHA_SITE_DISPATCH_TOKEN` repository secret in `lagnajit007/kharcha` (optional, enables automatic site rebuild on release publish).
3. Publish the public GitHub Release for tag `v1.0.0` only when ready.
