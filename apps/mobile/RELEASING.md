# Android release candidate

The Android application ID is `app.kharcha.android`. The current candidate version is `1.0.0` with Android `versionCode` 2.

## Signing

Release builds require a dedicated production signing key through these environment variables:

- `KHARCHA_ANDROID_KEYSTORE_FILE`
- `KHARCHA_ANDROID_KEYSTORE_PASSWORD`
- `KHARCHA_ANDROID_KEY_ALIAS`
- `KHARCHA_ANDROID_KEY_PASSWORD`

Keep the keystore and passwords in a secure secret store. Do not add them to the repository or pass them as command-line arguments. The Gradle release build fails if the signing values or keystore file are missing, or if the debug keystore or debug alias is selected. Release builds never use the debug key.

For GitHub Actions, configure an `android-signing` environment and add environment secrets named `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`. The manual **Android release candidate** workflow reads those secrets, removes the temporary runner keystore after the job, verifies the APK signature and uploads the APK and SHA-256 file as a seven-day Actions artifact. It does not create or publish a GitHub Release.

The Android project is generated and ignored by Git. For local Android QA with Metro fast refresh, run `npx expo prebuild --platform android` from `apps/mobile`, then run `gradlew.bat :app:assembleDebug` from `apps/mobile/android` in PowerShell. To build a **standalone offline debug/QA APK** with the JavaScript bundle embedded (no laptop or Metro required for internal QA), pass `-Pkharcha.bundleInDebug=true`: `gradlew.bat :app:assembleDebug -Pkharcha.bundleInDebug=true`. Debug builds use the `.qa` application ID suffix (`app.kharcha.android.qa`) and the debug keystore, so they are **internal debug/QA builds only — never release candidates**. Release identity remains `app.kharcha.android` and targets 32-bit and 64-bit ARM devices.

## Distribution and SMS permissions

- **Friend sideload beta (release APK):** Requires the production release keystore (`KHARCHA_ANDROID_KEYSTORE_*`), installs as `app.kharcha.android`, and requires enabling "Install unknown apps" on Android 8+. Uninstalling removes local data unless an encrypted `.kharcha` backup was saved; upgrading with the same signing key and higher `versionCode` preserves local SQLCipher data (`D1`).
- **Google Play policy note:** `READ_SMS` / `RECEIVE_SMS` are restricted permissions on Google Play. In this beta, SMS capture is gated off (`IS_BETA = true`, `__DEV__` / debuggable guards) and no SMS permission prompt is shown.

From this directory, build a local candidate with `npx expo prebuild --platform android`, then `cd android` and run `gradlew.bat assembleRelease` in PowerShell (or `./gradlew assembleRelease` on macOS/Linux). Provide the four `KHARCHA_ANDROID_*` signing environment variables before building. The APK is written under `android/app/build/outputs/apk/release/`. Verify its signature and checksum, then review and install-test the candidate before publication. The manual GitHub Actions workflow creates a seven-day candidate artifact only; it never publishes a release.

## Stable download

After review, publish a versioned GitHub Release and attach the signed APK under the exact asset name `app-release.apk`, plus `app-release.apk.sha256`. The public beta page uses GitHub's stable latest-asset URL (`/releases/latest/download/app-release.apk`), and the in-app update screen opens the same public release. Anyone with the page can download the APK; the release is not access-restricted. Do not publish a candidate that has not passed signature, package identity, checksum, and QA install checks.

## Update checks

The Settings screen checks the public `lagnajit007/kharcha` GitHub Releases endpoint only after the user taps **Check for updates**. It reports a newer stable semantic-version tag and opens that release page; it does not install an APK or run a background check. Publish a signed APK asset on each stable GitHub release so the release page has a clear download.
