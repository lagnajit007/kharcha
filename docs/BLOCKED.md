# Blocked items

All code, UI, and single-device QA checks runnable locally on `app.kharcha.android.qa` (including SQLCipher inspection, standalone offline debug APK build & offline launch, hardware back sheet dismissal, Home deduplication, MonthPicker presentation, 200% font scaling fixes, PIN lockout & `FLAG_SECURE`, theme light/dark, itemized split guard, and 50/50 split) have been completed. The items below remain blocked on owner credentials, external services, or a separate device/signed release:

- **Phase 5 external feedback deployment and founder-controlled copy:** The client `Send feedback` screen (`apps/mobile/src/app/feedback.tsx`) and standalone Vercel serverless endpoint (`services/feedback-api/`) are implemented and tested locally, while About omits placeholder founder/support copy until provided. Action:
  1. Deploy `services/feedback-api/` to Vercel, provision the private Google Sheet + Google Cloud service account, and configure `GOOGLE_SHEETS_SPREADSHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` (and optional `GOOGLE_SHEETS_TAB_NAME` / `ALLOWED_ORIGINS`) in Vercel environment variables only.
  2. Set `EXPO_PUBLIC_FEEDBACK_URL` in the mobile release build environment and verify K1-K8 end-to-end against the live Sheet.
  3. Supply the approved founder note, support email address, and mobile privacy-policy URL so About and Feedback can link to them without placeholder copy.

- **Phase 6 signed release APK and CI workflow:** Release signing secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) and `ANDROID_SIGNING_CERT_SHA256` are owner-managed and unset locally (`KHARCHA_RELEASE_SIGNING_GUARD` blocks unsigned release builds). Action:
  1. Integrate `.github/workflows/android-release.yml` onto the default branch (or run release signing from your protected branch), configure the protected `android-signing` environment secrets and `ANDROID_SIGNING_CERT_SHA256`, and verify `versionCode` (currently `2`) exceeds the last distributed version code.
  2. Run `:app:assembleRelease` in CI (or locally with your keystore env vars) to produce the signed production APK (`app.kharcha.android`).

- **Phase 6 multi-device, budget-phone, and signed-release acceptance:** Only the single local V2511 (Android 16) device running `app.kharcha.android.qa` (debug signer) was available; no second device, low-RAM/budget phone, or signed production build was tested. Action: on the exact signed release APK across both a budget/low-RAM Android phone and a flagship phone, execute and record outside the repo:
  1. Native `.kharcha` file share/export, import from DocumentPicker, replace-restore UI confirmation, and kill-during-restore rollback atomicity (only covered in Jest/backup logic so far).
  2. Argon2 KDF timing & memory stability on the budget phone and 500-payment scroll smoothness (`E5`).
  3. Reboot persistence of PIN lockout (`L2`), biometric behavior during lockout (`L3`), Android reduced-motion behavior (`U7`), and release install-over upgrade (`V5`, `D1`).

- **Distribution / GitHub Release / Play SMS policy decision:** Beta currently ships manual-only (`BETA_FEATURES.IS_BETA = true`, SMS capture and CSV export gated off; Play `READ_SMS`/`RECEIVE_SMS` policy rationale documented in `docs/BETA_SCOPE.md` and `apps/mobile/RELEASING.md`). No remote git push or GitHub Release was executed. Action: push `beta/mobile-rc1` (or merge) and distribute the signed release APK (or keep sideloading the standalone debug APK `D:\Kbeta\apps\mobile\android\app\build\outputs\apk\debug\app-debug.apk` only for internal USB/trustworthy testers who understand debug signing).
