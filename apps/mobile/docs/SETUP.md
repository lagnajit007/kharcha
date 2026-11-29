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

## 2. Your phone

1. _Settings → About phone_, tap **Build number** 7 times to unlock Developer options.
2. _Developer options_ → turn on **USB debugging**.
3. Plug in with a data cable, accept "Allow USB debugging?" on the phone.
4. `adb devices` lists the phone as `device`.

## 3. Build and run

```bash
cd apps/mobile
npm install
npx expo run:android   # first build takes several minutes; later runs are fast
```

The app installs as **Kharcha** and opens on the phone. Code changes reload live while `expo run:android` is running.

## 4. Checks only a real phone can do

- **Encrypted at rest (A2):** with the app installed, run
  `adb exec-out run-as app.kharcha.android head -c 16 databases/kharcha.db`.
  It must print random bytes, **not** `SQLite format 3`. (If the path differs, `adb shell run-as app.kharcha.android ls -R`.)
- **Recent-apps preview hidden (A3):** turn on the app lock, open recent apps — Kharcha's card must be blank.
- **End-to-end flows:** install [Maestro](https://maestro.mobile.dev), then from `apps/mobile`:
  `maestro test .maestro/first-run.yaml`, then `maestro test .maestro/payment-lifecycle.yaml` and
  `maestro test .maestro/known-shop.yaml`.
