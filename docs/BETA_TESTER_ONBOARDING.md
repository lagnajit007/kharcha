# Kharcha friends beta — tester notes

> Do not distribute this candidate yet. The signed release and device acceptance checks are still blocked; use this note only with the verified release candidate after those checks pass.

## What this beta covers

Kharcha is an offline-first expense tracker for manual payment entry, item tagging, search, and monthly insights. SMS capture and CSV export are off in this beta. No SMS permission is needed to add payments.

## Protect test data

Until the signed build passes backup/restore and install-over checks, use a small synthetic dataset. The database is encrypted and stored on the phone. Uninstalling Kharcha deletes its on-device data. An encrypted backup needs its password; Kharcha cannot recover a forgotten password. Backups exclude SMS/capture-review history, shop logos, and app-lock settings.

## Updates and feedback

Update checks run only when you tap **Check for updates** and contact public GitHub. **Send feedback** opens Android's share sheet; nothing is sent automatically. Choose whether to share the text and which app to use. Do not include transaction data, backup files, passwords, or screenshots unless you deliberately choose to share them.

## Helpful issue details

Include the app version/build shown in About, your Android version and device model, the screen involved, and steps to reproduce. Avoid including payment amounts, shop names, or other personal details.
