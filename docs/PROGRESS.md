# Beta implementation progress

- Phase: 6 (Standalone offline debug APK build & verification + final full suite)
- Task: Committed `-Pkharcha.bundleInDebug=true` plugin support and Play SMS/distribution docs
- Status: Updated `with-kharcha-qa-android.js` (+ test), `android/app/build.gradle`, `docs/BETA_SCOPE.md`, and `apps/mobile/RELEASING.md` (`TSC=0 LINT=0 JEST=0`).
- Next step: Build standalone offline debug APK with `-Pkharcha.bundleInDebug=true`, verify JS bundle embedding and APK metadata/SHA-256, verify standalone offline execution on `app.kharcha.android.qa` with Metro stopped, run full Jest + expo-doctor, and finalize `BLOCKED.md`.
