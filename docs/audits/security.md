# Kharcha Android Security & Privacy Audit (`1.0.0-beta.1`)

**Target artifact:** `Kharcha.apk` (`app.kharcha.android`, `versionCode` 4, `versionName` `1.0.0-beta.1`, `sideloadRelease`, universal `arm64-v8a` + `armeabi-v7a`)  
**Release certificate SHA-256:** `abd702fcfb931c020a1f3bae91f65d575c1f8b6332155fb9192eca21a2ce06b9` (`CN=Kharcha, O=Kharcha, C=IN`)

## Summary Verdict
- **Critical / High:** 0 open (1 High real-device PIN lockout bug discovered via `adb reboot` and fixed in commit `563865d`, plus 1 High Android LockScreen accessibility-tree exposure behind App Lock fixed in `563865d`).
- **Supply chain (`npm audit --omit=dev`):** `0` critical, `0` high (`20` moderate upstream transitive advisories only, recorded earlier in Session Summary / verified cleanly in `apps/mobile`).
- **Logging / Secrets:** Zero `Log.` calls in native Kotlin/Java modules (`modules/kharcha-sms`, `android/app/src`), zero debuggable flags, zero `.map` sourcemaps in APK, zero hardcoded API keys or signing secrets in git history or JS bundle.

## Findings & Remediations

| ID | Severity | Area | Finding | Fix & Status | Verification |
| --- | --- | --- | --- | --- | --- |
| SEC-1 | High | PIN lockout across reboot (`src/lib/pin-throttle.ts`, `src/lock/lock.tsx`) | On real hardware (`V2511`), `performance.now()` resets after `adb reboot` (or process restart), causing `lockedUntilElapsedMs - nowElapsedMs` from the previous boot uptime to inflate a 1-minute lockout into multi-day lockouts across reboot. | Fixed (`563865d`): persisted `anchorElapsedMs` + `savedWallMs` and added `reconcileThrottleState`, keeping strict monotonic timing within a boot while clamping post-reboot remaining time to `[0, failureDelayMs(failures) - Math.max(0, nowWall - savedWall)]`. | Tested in Jest (`pin-throttle.test.ts`), verified `v3 -> v4` migration automatically normalized the stuck lockout to `1 minute(s)` on V2511, and verified 6-attempt lockout survives `am force-stop` without resetting or inflating. |
| SEC-2 | High | LockScreen screen-reader privacy (`src/lock/lock.tsx`) | While locked, `react-native-screens` descendants remained readable by UIAutomator / accessibility services behind `Unlock Kharcha`. | Fixed (`563865d`): applied `display: "none"` to the protected child tree whenever `hidden` (`locked || covered`), preserving React state while removing all Android hierarchy/screen-reader exposure. | Verified on V2511 (`rel-v4-locked-30s`): zero financial strings or Home/Settings nodes exposed in UIAutomator while locked. |
| SEC-3 | Info | Sideload SMS & CSV flags (`src/lib/features.ts`, `build.gradle`) | Old beta build kept SMS capture and CSV export gated off for Play policy even for direct APK sideloading. | Implemented `sideload` vs `play` Android product flavors (`12d40c8`). `Kharcha.apk` ships `sideloadRelease` (`smsCapture = true`, `csvExport = true`); `play` flavor keeps them off and strips SMS manifest declarations. | Merged `playRelease` `AndroidManifest.xml` verified (`READ_SMS`, `RECEIVE_SMS`, `SmsReceiver`, `UpiNotificationListener` all absent); real-device SMS capture + revocation verified on V2511 (redacted). |
| SEC-4 | Info | Release network & backup hardening (`AndroidManifest.xml`) | Verify Android system backup/cleartext protections in release build. | Confirmed `android:allowBackup="false"`, `android:usesCleartextTraffic="false"`, and no `android:debuggable` attribute in merged manifests (`release/AndroidManifest.xml` + `app.json`). | Verified via merged manifest inspection and `adb shell run-as app.kharcha.android id` returning `run-as: package not debuggable: app.kharcha.android`. |

## Cryptographic & Storage Controls Verified
1. **Local SQLite Database (`expo-sqlite` + SQLCipher + FTS5):** Data stored locally with `PRAGMA cipher` / key stored via `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`). App fails closed cleanly (`EncryptionUnavailableError` / `KeyMismatchError`) rather than silently falling back to plaintext SQLite.
2. **App Lock (`src/lock/lock.tsx`, `src/lib/pin.ts`):** Off by default; 4–6 digit PIN hashed with per-user 16-byte random salt + PBKDF2 (`pin.ts`), throttle state persisted in `SecureStore`, escalating lockout delays `[30s, 60s, 300s, 900s]` after 5 failures (`563865d`), `FLAG_SECURE` enabled via `expo-screen-capture` (`fl=... SECURE` verified via `dumpsys window windows` and blacked-out `screencap` on V2511), optional OS `BiometricPrompt` remains backed by Android hardware keystore retry limits.
3. **Encrypted `.kharcha` Backups (`src/lib/backup-crypto.ts`):** Version 2 envelope uses **Argon2id** (`memoryKiB: 19456`, `iterations: 2`, `parallelism: 1`, 16-byte random salt, 32-byte key) + **AES-256-GCM** (12-byte nonce, 16-byte tag, canonical JSON AAD binding format/version/KDF/cipher header). Tested on V2511: wrong password rejected (`Wrong password or damaged backup file`), non-backup/corrupt file rejected (`That file isn't a Kharcha backup`), Replace mode previews exact record counts (`This replaces 5 payments with 4 payments`), and round-trip restore reproduces paise amounts and splits accurately.
4. **Release APK Binary Checks (`D:\Kbeta-release\Kharcha.apk`, `87,706,835` bytes):**
   - `assets/index.android.bundle` starts with Hermes bytecode header `c61fbc03c103191f`.
   - `0` `.map` sourcemap files packaged inside the APK.
   - R8/ProGuard minification and resource shrinking enabled in release builds (`12d40c8`).
   - `apksigner verify --print-certs` passes cleanly with V2/V3 release signature (`abd702fcfb931c020a1f3bae91f65d575c1f8b6332155fb9192eca21a2ce06b9`).
   - `adb logcat` after cold launch and 511-payment stress test showed zero `AndroidRuntime` crashes and zero logged financial/SMS/passphrase strings.

## Android Permissions Justification Table (`sideload` vs `play`)

| Permission | `sideload` APK | `play` Flavor | Purpose & Origin |
| --- | --- | --- | --- |
| `READ_SMS` | Present | **Stripped** | Optional, user-initiated parsing of historical bank/UPI transaction SMS locally after explicit disclosure (`modules/kharcha-sms`). |
| `RECEIVE_SMS` | Present | **Stripped** | Optional background detection of incoming supported bank SMS (`SmsReceiver`, strictly guarded by `BuildConfig.IS_SIDELOAD` & user opt-in). |
| `POST_NOTIFICATIONS` | Present | Present | Local-only tagging prompts, evening check-in reminder (`EveningReminderReceiver`, off by default), and capture feedback. |
| `USE_BIOMETRIC` / `USE_FINGERPRINT` | Present | Present | Optional App Lock unlock via `expo-local-authentication`. |
| `DETECT_SCREEN_CAPTURE` (SDK 34+) | Present | Present | Transitive from `expo-screen-capture` (used strictly for `FLAG_SECURE` when App Lock is enabled). |
| `INTERNET` / `ACCESS_NETWORK_STATE` | Present | Present | Transitive React Native/Expo HTTP stack; used **only** when the user explicitly taps *Check for updates* (public GitHub Releases API) or *Send feedback* (`EXPO_PUBLIC_FEEDBACK_URL` / GitHub Issues link). Zero background telemetry or analytics. |
| `RECEIVE_BOOT_COMPLETED` / `WAKE_LOCK` / `FOREGROUND_SERVICE` | Present | Present | WorkManager (`expo-background-task`) and boot rescheduling for optional opted-in SMS poll / evening check-in. |
| `READ/WRITE_EXTERNAL_STORAGE` (maxSdk 32) & `READ_MEDIA_IMAGES` (maxSdk 33) | Present | Present | Transitive from `expo-file-system` / Expo SDK (SAF document picker handles `.kharcha` and CSV without broad storage access on Android 13+). |
| `SYSTEM_ALERT_WINDOW` / `UpiNotificationListener` | Removed | Removed | Explicitly blocked/stripped from beta manifests (`app.json`, `with-kharcha-qa-android.js`). |

## `1.0.0-beta.2` (`versionCode` 5) Addendum
- **Artifact:** `D:\Kbeta-release\Kharcha.apk` (`87,786,703` bytes, `83.72 MB`, `versionCode` 5, SHA-256 `8562be03e6ff30e4b276b3342e9588073199208427b48bea61c032b4ccc16863`, V2/V3 cert `abd702fcfb931c020a1f3bae91f65d575c1f8b6332155fb9192eca21a2ce06b9`).
- **ESLint security/hygiene gates (`eslint.config.js`):** Added `no-console: "error"` across `src/` so accidental runtime logs fail lint.
- **Spec 08 BIP-39 phrase & share hardening:** Generated 12-word recovery phrases with `expo-crypto` CSPRNG against bundled official BIP-39 English wordlist (`bip39-en.ts`) + SHA-256 4-bit checksum (`recovery-phrase.ts`), never persisted to SQLite/SecureStore/logs; scoped native `FileProvider` (`${applicationId}.backupfileprovider`) strictly to `<cache-path name="backups" path="backups/"/>` (`kharcha_share_paths.xml`) with automatic pruning; added 5-failure cooldown backoff on restore (`restoreBackoffMs`) and differentiated wrong secret vs newer version vs malformed/corrupt envelope errors (`formatBackupError`).
- **APK & Play manifest checks:** `0` `.map` files in APK, Hermes magic `c61fbc03c103191f`, and `playRelease` merged manifest verified free of `READ_SMS`/`RECEIVE_SMS`/`SmsReceiver` (`PLAY_HAS_SMS=False`).

## `1.0.0-beta.3` (`versionCode` 6) Addendum
- **Artifact:** `D:\Kbeta-release\Kharcha.apk` (`87,896,873` bytes, `83.82 MB`, `versionCode` 6, SHA-256 `023bec3cf1b5fa40a946f09715c5abd6e9c67ac08dbd6d379f779d350eaa842b`, V2 cert `abd702fcfb931c020a1f3bae91f65d575c1f8b6332155fb9192eca21a2ce06b9`).
- **Checks:** `0` `.map` files in APK, Hermes magic `c61fbc03c103191f`, `playRelease` merged manifest free of `READ_SMS`/`RECEIVE_SMS` (`PLAY_HAS_SMS=False`), `v5 -> v6` install-over preserved local SQLite data cleanly, zero `FATAL`/JS exception lines in V2511 `logcat`.
