# Kharcha

A local-first personal spending tracker built to capture UPI and everyday expenses with itemized context — what you bought, not just where.

This repository hosts:
- **Kharcha Android (`apps/mobile`)** — Expo / React Native app with encrypted SQLCipher storage, item-level tagging, split tracking, `.kharcha` encrypted backups, CSV export, and optional on-device bank SMS capture.
- **Web application (`src/`)** — Next.js 16 web application at the repository root (plus optional `services/feedback-api/` serverless feedback relay).

---

## Download Kharcha for Android (Beta)

- **Latest release APK:** [`Kharcha.apk` (v1.0.0-beta.3)](https://github.com/lagnajit007/kharcha/releases/latest/download/Kharcha.apk)
- **Package ID:** `app.kharcha.android` (`versionCode` 6)
- **Requirements:** Android 7.0+ (API 24+, recommended Android 8.0+), `arm64-v8a` or `armeabi-v7a`
- **APK SHA-256:** `023bec3cf1b5fa40a946f09715c5abd6e9c67ac08dbd6d379f779d350eaa842b`
- **Signing Certificate SHA-256:** `abd702fcfb931c020a1f3bae91f65d575c1f8b6332155fb9192eca21a2ce06b9`

### How to Install (`Kharcha.apk`)

1. Tap the download link above on your Android phone to download `Kharcha.apk`.
2. Open the downloaded file. Android will prompt you to allow **"Install unknown apps"** for your browser or Files app — enable it once, then proceed with install.
3. **Google Play Protect notice:** Because Kharcha Beta is distributed directly via GitHub Releases rather than the Google Play Store, Play Protect may show a standard "Play Protect doesn't recognize this app" prompt on first install. You can tap **More details -> Install anyway**, or verify the APK SHA-256 above before installing.
4. *(Important)* **Updating & uninstalling:** Always install future Kharcha `.apk` updates **over** the existing app (do not uninstall first). Uninstalling deletes the phone's local encrypted database — save an encrypted `.kharcha` backup in **Settings -> Backup and restore** beforehand if you plan to switch phones or reinstall.

### Permissions & Privacy Disclosure

- **Local-first & offline:** Kharcha does not require an account, login, or backend server. Your data stays on your device inside an encrypted SQLite (SQLCipher) database.
- **Optional SMS capture (`READ_SMS`, `RECEIVE_SMS`):** In this direct GitHub sideload build, you can optionally grant SMS permission inside Kharcha to parse supported bank/UPI debit and credit alerts **locally on your phone**. SMS content is never uploaded. You can leave SMS permission off and record everything manually, or revoke permission anytime in Android Settings.
- **Network usage:** Network access is used **only** when you manually tap **Settings -> Check for updates** (public GitHub Releases API) or **Send feedback**.

### Reporting Bugs

Found a bug, parser miss, or layout issue? Open an issue at **[GitHub Issues](https://github.com/lagnajit007/kharcha/issues)** (or use **Settings -> Send feedback** inside the app). Please redact any personal bank SMS text or account numbers before posting.

---

## Development

### Mobile (`apps/mobile`)

```bash
cd apps/mobile
npm install
npm run typecheck
npm run lint
npm run test
npm run doctor
```

Signed release builds use `distribution` flavors (`sideload` vs `play`). See [docs/BETA_SCOPE.md](docs/BETA_SCOPE.md), [docs/audits/security.md](docs/audits/security.md), and [docs/audits/accessibility.md](docs/audits/accessibility.md) for release and audit details.

### Web (`/` root Next.js app)

```bash
cp .env.example .env.local   # add Supabase keys
npm install
npm run dev
```

Web checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run e2e`. See [CLAUDE.md](CLAUDE.md).

## License

No open-source license file has been selected yet (`LICENSE` pending owner decision). All rights are currently reserved by the repository owner until a license is chosen and committed.
