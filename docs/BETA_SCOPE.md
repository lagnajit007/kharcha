# Beta scope

## In this beta

- Manual payment creation, editing, deletion, history, search, tagging, shops, categories, and essential local insights.
- Local encrypted storage, app lock, encrypted manual backup and restore, confirmed data deletion, and release signing readiness.
- Friends-beta feedback and an About screen once their Phase 5 acceptance checks are met.

## Explicit limitations

- Bank SMS capture and CSV export are off. Payments are entered manually; the app does not request SMS permission.
- **Google Play SMS policy compliance:** Google Play restricts `READ_SMS` and `RECEIVE_SMS` to core default SMS/assistant apps unless an approved exception applies. Keeping SMS capture disabled and unrequested in the public/Play-eligible beta keeps distribution compliant while preserving the local-first manual ledger; any future SMS-enabled build would require either direct sideload distribution with explicit disclosure or a Play-compliant alternative (such as user-initiated share/export flows).
- Backups omit raw capture/SMS history and merchant logo assets. A forgotten backup password cannot recover a backup.
- CSV, if enabled in a future release, is plaintext and is not a backup.
- Automatic cloud backup, OCR, scheduled backup, notification capture, group ledger, arbitrary date ranges, and advanced analytics are deferred.

## Release gate

Do not call the beta ready until the signed release build passes the blueprint's data integrity, backup/restore, lock, UX, feedback, signer, and on-device acceptance criteria. This page records intended scope; it is not evidence those checks have passed.
