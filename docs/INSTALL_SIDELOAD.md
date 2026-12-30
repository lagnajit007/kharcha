# Installing Kharcha (`Kharcha.apk`) on Android

Kharcha is a **local-first, encrypted** expense tracker for Android 7.0+ (`minSdk 24`). No account or cloud sync is required — your payments stay on your phone.

## 1. Download & Verify
- Download **`Kharcha.apk`** from the latest GitHub Release:  
  https://github.com/lagnajit007/kharcha/releases/latest
- Latest version: **`v1.0.1`** (`versionCode 10`, `87,552,827` bytes)
- Expected **SHA-256**:  
  `a2a117f79824725646b9b96602ef2aa3a43c22514de10e482cef95657dffca10`
- Signing certificate SHA-256:  
  `abd702fcfb931c020a1f3bae91f65d575c1f8b6332155fb9192eca21a2ce06b9`

*(Optional check in PowerShell)*:
```powershell
Get-FileHash .\Kharcha.apk -Algorithm SHA256
```

## 2. Install
1. Tap the downloaded **`Kharcha.apk`**.
2. If Android asks, tap **Settings → Allow from this source** for your browser or Files app, then go back and tap **Install**.
3. If Google Play Protect shows **"Unknown app / Scan app"**, tap **More details → Install anyway** (expected for sideloaded open-source APKs outside the Play Store).

## 3. Enable SMS / UPI Alert Capture (Android 13–16)
Because `Kharcha.apk` is sideloaded, Android restricts SMS and Notification Access by default:
1. Open **Android Settings → Apps → Kharcha**.
2. Tap the **⋮** menu (top right) → **Allow restricted settings** (confirm with your phone PIN/fingerprint).
3. Return to **Kharcha → Settings → Automatic capture** and turn on Bank SMS and/or UPI notifications.
   - Prefer **manual entry only**? You can skip permissions completely and add payments anytime.

## 4. Keep Capture Reliable (Battery Optimization)
On Xiaomi (HyperOS/MIUI), Samsung (One UI), OnePlus (OxygenOS), Vivo, or Oppo phones:
- Open **App info → Battery** → choose **Unrestricted** (or **Don't optimize**) so Android doesn't pause background capture when Kharcha is closed.

## 5. Protect Your Data (First 2 Minutes)
- **Turn on App Lock** (*Settings → Lock Kharcha*): protects your amounts with a PIN/fingerprint and hides them in the recent-apps switcher.
- **Create an Encrypted Backup** (*Settings → Backup and restore*): saves an Argon2id + AES-256-GCM `.kharcha` file. Save it somewhere off your phone — if you lose your phone or reinstall without a backup, data cannot be recovered.
- **Updating later:** Install the newer `Kharcha.apk` **over** the existing app (do **not** uninstall first) to keep all your data.

## 6. Found a Bug or Missing Bank Format?
Open **Kharcha → Settings → Send feedback** (opens a prefilled GitHub Issue with zero payment or balance data).
