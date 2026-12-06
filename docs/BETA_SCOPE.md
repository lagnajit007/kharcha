# Beta scope (`1.0.0-beta.1`)

## In this beta (`sideload` release APK)

- Signed universal Android release APK (`app.kharcha.android`, `versionCode` 4, `arm64-v8a` + `armeabi-v7a`) distributed directly via GitHub Releases (`Kharcha.apk`).
- Manual payment creation (focused amount, last-used UPI app preselected, shop autocomplete, 1-tap item chips), editing, deletion, search, tagging, shops, categories, split tracking (visual tree + undo + itemized guard), and local insights.
- Optional on-device bank SMS capture (`READ_SMS`, `RECEIVE_SMS`), background SMS polling (`sideload` flavor), unrecognised SMS review, and optional evening check-in reminder (`off` by default).
- Local encrypted storage (SQLCipher + FTS5), optional App Lock (4–6 digit PIN + biometric + `FLAG_SECURE`), encrypted `.kharcha` manual backup/restore (Argon2id + AES-256-GCM), CSV spreadsheet export (`15` columns including `Category` and `Source`), confirmed deletion, GitHub Releases update check, and GitHub Issues / share-sheet feedback fallback.

## Build flavor separation (`sideload` vs `play`)

- **`sideload` flavor:** `BuildConfig.IS_SIDELOAD = true`, retains `READ_SMS`, `RECEIVE_SMS`, and `SmsReceiver`, enabling SMS capture and CSV export locally.
- **`play` flavor:** `BuildConfig.IS_SIDELOAD = false`; `apps/mobile/android/app/src/play/AndroidManifest.xml` strips `READ_SMS`, `RECEIVE_SMS`, `SmsReceiver`, and `UpiNotificationListener` at manifest merge time for future Google Play Store policy compliance.

## Explicit limitations

- Backups omit raw capture/SMS history, merchant logo assets, and device app-lock settings. A forgotten backup password cannot recover a backup.
- CSV export is plaintext and is not a backup or restore source.
- Automatic cloud backup/sync, receipt OCR, scheduled backup, UPI notification listener capture, multi-currency ledger, and arbitrary date ranges are out of scope for beta.

## Release evidence

See [docs/audits/accessibility.md](audits/accessibility.md), [docs/audits/security.md](audits/security.md), [docs/REPO_AUDIT.md](REPO_AUDIT.md), and [docs/BLOCKED.md](BLOCKED.md) for verified checks and remaining hardware/external exclusions.
