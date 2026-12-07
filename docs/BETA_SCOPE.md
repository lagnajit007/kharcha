# Beta scope (`1.0.0-beta.3`)

## In this beta (`sideload` release APK)

- Signed universal Android release APK (`app.kharcha.android`, `versionCode` 6, `arm64-v8a` + `armeabi-v7a`) distributed directly via GitHub Releases (`Kharcha.apk`).
- Polished `Home · Payments · [+] · Items` navigation with docked center `+` button, `MoneyCard` month & pace indicator, `Owed to me` settlement timeline, swipeable payment actions (`Owed` / 5s-undoable `Delete`), delayed `400ms` skeletons, and local 3D clay empty/locked/error illustrations.
- Manual payment creation (focused amount, last-used UPI app preselected, shop autocomplete, ranked 3 suggested item chips + searchable picker, collapsible notes), `ItemSplitTree` itemized split editing/detail, paid-for-someone splits, editing, deletion, search, tagging, undoable shop/item merges, Quick Settings tile, and local insights.
- Optional on-device bank SMS capture (`READ_SMS`, `RECEIVE_SMS`), background SMS polling (`sideload` flavor), unrecognised SMS review, balance-gap alerts, Indian bank CSV statement import, battery-optimization guidance, and optional evening check-in reminder (`off` by default).
- Local encrypted storage (SQLCipher + FTS5), optional App Lock (4–6 digit PIN + biometric + `FLAG_SECURE`), encrypted `.kharcha` backup/restore (12-word BIP-39 recovery phrase with 3-word verify or password, Argon2id + AES-256-GCM, Android share-sheet export, SAF folder copy), CSV spreadsheet export (`15` columns including `Category` and `Source`), confirmed deletion, GitHub Releases update check, and GitHub Issues / share-sheet feedback fallback.

## Build flavor separation (`sideload` vs `play`)

- **`sideload` flavor:** `BuildConfig.IS_SIDELOAD = true`, retains `READ_SMS`, `RECEIVE_SMS`, and `SmsReceiver`, enabling SMS capture and CSV export locally.
- **`play` flavor:** `BuildConfig.IS_SIDELOAD = false`; `apps/mobile/android/app/src/play/AndroidManifest.xml` strips `READ_SMS`, `RECEIVE_SMS`, `SmsReceiver`, and `UpiNotificationListener` at manifest merge time for future Google Play Store policy compliance.

## Explicit limitations

- Backups omit raw capture/SMS history, merchant logo assets, and device app-lock settings. A forgotten backup password cannot recover a backup.
- CSV export is plaintext and is not a backup or restore source.
- Automatic cloud backup/sync, receipt OCR, scheduled backup, UPI notification listener capture, multi-currency ledger, and arbitrary date ranges are out of scope for beta.

## Release evidence

See [docs/audits/accessibility.md](audits/accessibility.md), [docs/audits/security.md](audits/security.md), [docs/REPO_AUDIT.md](REPO_AUDIT.md), and [docs/BLOCKED.md](BLOCKED.md) for verified checks and remaining hardware/external exclusions.
