# Security Policy

## Architecture Summary
- **Local-first storage:** Financial records stay on your Android device inside an encrypted SQLite (SQLCipher + FTS5) database whose key is stored in Android Keystore via `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`).
- **No automatic cloud sync or background telemetry:** Kharcha never uploads your SMS text, UPI references, or transaction history to any server. Network requests occur only when you explicitly tap **Check for updates** (public GitHub Releases API) or **Send feedback**.
- **Encrypted backups (`.kharcha`):** Version 2 backups derive keys with **Argon2id** (`19 MiB`, 2 iterations) and encrypt with **AES-256-GCM** using authenticated header bindings. Forgotten backup passwords cannot be recovered.
- **App lock:** Optional 4–6 digit PIN (per-user 16-byte salt + PBKDF2, persisted retry throttling across restarts/reboots) and hardware-backed fingerprint/face unlock, with `FLAG_SECURE` hiding amounts in recent apps and screenshots.
- **Sideload vs Play permissions:** The GitHub Release `Kharcha.apk` (`sideload` flavor) requests optional `READ_SMS` and `RECEIVE_SMS` only when you enable bank SMS capture. SMS text is parsed locally on-device.

## Reporting a Vulnerability
Please do **not** open a public GitHub Issue with exploit details, sensitive financial logs, or private key material.

Instead, report security issues privately via GitHub Security Advisories (`https://github.com/lagnajit007/kharcha/security/advisories/new`) or contact the repository maintainer directly through GitHub (`@lagnajit007`). Include:
- Affected version (`versionName` / `versionCode` from **Settings -> About Kharcha**)
- Steps to reproduce or minimal proof of concept
- Any relevant Android version/device details (with personal data redacted)
