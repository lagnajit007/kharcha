# Android release candidate

The Android application ID is `app.kharcha.android`. The current candidate is `1.0.0-rc1` with Android `versionCode` 7. The installed beta.3 uses code 6. Use a higher code for the stable release if RC1 is distributed.

## Signing

Release builds require a dedicated production signing key through these environment variables:

- `KHARCHA_ANDROID_KEYSTORE_FILE`
- `KHARCHA_ANDROID_KEYSTORE_PASSWORD`
- `KHARCHA_ANDROID_KEY_ALIAS`
- `KHARCHA_ANDROID_KEY_PASSWORD`

Keep the keystore and passwords in a secure secret store. Do not add them to the repository or pass them as command-line arguments. The Gradle release build fails if the signing values or keystore file are missing, or if the debug keystore or debug alias is selected. Release builds never use the debug key.

For GitHub Actions, configure an `android-signing` environment and add environment secrets named `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`. The manual **Android release candidate** workflow reads those secrets, removes the temporary runner keystore after the job, verifies the APK signature and uploads the APK and SHA-256 file as a seven-day Actions artifact. It does not create or publish a GitHub Release.

The Android project is generated and ignored by Git. For local Android QA, run `npx expo prebuild --platform android` from `apps/mobile`, then run `gradlew.bat :app:assembleSideloadDebug` from `apps/mobile/android` in PowerShell. Debug builds use the `.qa` application ID suffix so they install separately from `app.kharcha.android`; release identity remains unchanged. The generated project targets 32-bit and 64-bit ARM devices.

From this directory, build a local candidate with `npx expo prebuild --platform android`, then `cd android` and run `.\gradlew.bat :app:assembleSideloadRelease :app:assemblePlayRelease` in PowerShell (use `./gradlew` on macOS/Linux). Provide the four `KHARCHA_ANDROID_*` signing environment variables before building. Look under `android/app/build/outputs/apk/sideload/release/` and `android/app/build/outputs/apk/play/release/`. Verify each merged manifest. The Play build must omit the SMS permissions, receiver and notification listener. Verify its signature and checksum, then review and install-test the candidate before publication. The manual GitHub Actions workflow creates a seven-day candidate artifact only; it never publishes a release.

## Check both Android manifests

After generating the native project, run these commands from `apps/mobile` in PowerShell.

```powershell
.\android\gradlew.bat -p android :app:processSideloadReleaseMainManifest :app:processPlayReleaseMainManifest
if ($LASTEXITCODE -ne 0) { throw 'Gradle manifest processing failed' }
.\scripts\verify-release-manifests.ps1
```

This checks the merged main manifests against Expo metadata and the capture rules for each flavor. Repeat the inspection on the signed APKs before distribution. A successful merge alone cannot verify the signing identity or an upgrade.

## Verify the packaged candidates

Run the packaged checks from `apps/mobile` after building both variants. On Windows, select an installed Android SDK Build Tools directory containing `apksigner.bat`.

```powershell
$sdk = "$env:LOCALAPPDATA/Android/Sdk"
$tools = Get-ChildItem "$sdk/build-tools" -Directory |
    Where-Object { $_.Name -match '^\d+\.\d+\.\d+$' } |
    Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
.\scripts\verify-release-manifests.ps1 -ApkRoot android/app/build/outputs/apk -BuildTools $tools.FullName -Analyzer "$sdk/cmdline-tools/latest/bin/apkanalyzer.bat"
```

The verifier checks each APK signature and compares the signing certificate to `scripts/android-release-cert.sha256`, the public certificate fingerprint verified against installed beta.3 and the December 19 sideload candidate. It reads the manifest inside each APK and applies the same checks used for merged manifests. Use `-Flavors sideload` only for a single-artifact diagnostic. Investigate any unexpected certificate change before distribution. The signing fingerprint and each APK file checksum serve different purposes.

The manual candidate workflow builds both variants, validates them and attaches both APKs and their individual checksums to one temporary artifact. Check installation over the previous release on a test device with synthetic records. Verify retained records, lock settings, capture consent, migrations and offline startup before rollout.

## Stable download

After review, publish a versioned GitHub Release and attach the signed APK under the exact asset name `app-release.apk`, plus `app-release.apk.sha256`. The public beta page uses GitHub's stable latest-asset URL (`/releases/latest/download/app-release.apk`), and the in-app update screen opens the same public release. Anyone with the page can download the APK; the release is not access-restricted. Do not publish a candidate that has not passed signature, package identity, checksum, and QA install checks.

## Update checks

The Settings screen checks the public `lagnajit007/kharcha` GitHub Releases endpoint only after the user taps **Check for updates**. It reports a newer stable semantic-version tag and opens that release page; it does not install an APK or run a background check. Publish a signed APK asset on each stable GitHub release so the release page has a clear download.
