# Running Kharcha on your phone

Kharcha needs a **development build** (SQLCipher encryption doesn't run in Expo Go). One-time setup:

## 1. Tools on this PC

1. **Node.js 22.13 or newer** (Expo SDK 58's minimum; this PC has 22.11). Install the current Node 22 LTS from
   nodejs.org, then check: `node -v`.
2. **Android Studio** (it includes JDK 17 and the Android SDK). In _Settings → Languages & Frameworks → Android SDK_:
   - SDK Platforms: Android 16 (API 36) and the API 37 platform if listed.
   - SDK Tools: Android SDK Build-Tools, Platform-Tools, Command-line Tools.
3. Environment variables (Windows: _Edit the system environment variables_), replacing the old values that point to
   folders that no longer exist:
   - `ANDROID_HOME` = `C:\Users\<you>\AppData\Local\Android\Sdk`
   - `JAVA_HOME` = `C:\Program Files\Android\Android Studio\jbr`
   - Add `%ANDROID_HOME%\platform-tools` to `Path`.
4. Open a new terminal and check: `adb version` and `java -version`.
5. **Turn on Windows long paths** (admin PowerShell, once; no restart needed):
   `Set-ItemProperty HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem LongPathsEnabled 1 -Type DWord`.
   React Native's C++ build creates paths over 260 characters. The app's `plugins/with-cmake-long-paths.js` makes the
   build use CMake 4.1.2, whose ninja understands long paths; install it with
   `%ANDROID_HOME%\cmdline-tools\latestinndroid.exe --sdk=%ANDROID_HOME% sdk install cmake/4.1.2`.
6. **Disk space:** the first build downloads the NDK (about 750 MB, several GB unpacked) and fills the Gradle cache.
   If `C:` is short on space, keep them on another drive: unpack the NDK there and link it into `%ANDROID_HOME%
dk\`
   (`mklink /J`), and set `GRADLE_USER_HOME` (for example `D:\gradle-home`) before building.

## 2. Your phone

1. _Settings → About phone_, tap **Build number** 7 times to unlock Developer options.
2. _Developer options_ → turn on **USB debugging**.
3. Plug in with a data cable, accept "Allow USB debugging?" on the phone.
4. `adb devices` lists the phone as `device`.
5. If the connection keeps dropping, try another cable or port and set the phone's USB mode to **File transfer**.

## 3. Build and run

```bash
cd apps/mobile
npm install
npx expo run:android   # first build takes several minutes; later runs are fast
```

With more than one device, pick it by **name** (`npx expo run:android --device V2511`), not by serial. If the USB link
drops after a rebuild, restart the bundler with `npx expo start --dev-client` and run `adb reverse tcp:8081 tcp:8081`.

The app installs as **Kharcha** and opens on the phone. Code changes reload live while `expo run:android` is running.

## 4. Checks only a real phone can do

- **Encrypted at rest (A2):** with the app installed, run
  `adb exec-out run-as app.kharcha.android head -c 16 files/SQLite/kharcha.db`.
  It must print random bytes, **not** `SQLite format 3`. (If the path differs, `adb shell run-as app.kharcha.android ls -R`.)
- **Recent-apps preview hidden (A3):** turn on the app lock, open recent apps — Kharcha's card must be blank.
  Screenshots are blocked too while the lock is on (FLAG_SECURE), so `adb exec-out screencap` comes back black.
- **Fingerprint or face unlock** may open Kharcha instantly when the phone recognises you; switch it off in Settings
  to test the PIN screen.
- **End-to-end flows:** install [Maestro](https://maestro.mobile.dev), then from `apps/mobile`:
  `maestro test .maestro/first-run.yaml`, then `maestro test .maestro/payment-lifecycle.yaml` and
  `maestro test .maestro/known-shop.yaml`.
