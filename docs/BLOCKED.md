# Blocked & External Items

Earlier beta.3 release work (UI/UX phases 0–9, signed universal `sideloadRelease` APK, and V2511 Android 16 checks) was completed before this branch. `feat/step5-ui-system` reopens the UI layer for shared foundations and floating navigation; local checks pass, but the new navigation has not been tested on a device. The remote `gemini-3.1-flash-image` illustration generator returned HTTP `503 UNAVAILABLE` during Phase 8, so the 3 empty/locked/error clay illustrations (`items-locked`, `owed-empty`, `generic-error`) were generated deterministically via local 3D supersampled rendering (`scratch/render_clay_assets.py`) as WebP assets. The items below require external hardware, real screenshot fixtures, owner account decisions, or optional hosted services:

- **Step 5 native UI system (`NEEDS DEVICE`):** Floating navigation, active-tab motion, and 48 dp icon targets pass local typecheck/lint/Jest, but `adb` is unavailable in this workspace. Verify safe-area/gesture insets, 360 dp width, 200% font scaling, keyboard/sheet hiding, dark mode, reduced motion, and TalkBack on V2511 or an Android emulator.

- **Spec 06 (Quick-Commerce Itemized OCR — `DEFERRED`):** Requires real sample order confirmation/invoice screenshots from Swiggy Instamart, Blinkit, Zepto, BigBasket, Amazon, and Zomato in `tests/fixtures/orders/<app>/` (and either bundled ML Kit text recognition or dedicated OCR pipeline without pushing the release APK near 100 MB).
- **Two-Phone Share-Sheet Backup/Restore End-to-End (`BLOCKED — single phone attached`):** Single-phone V2511 tests verified recovery phrase generation, UI flows, and offline operation, while sending an encrypted `.kharcha` copy from Phone A to Phone B via Share Sheet and comparing CSV exports across two phones requires a second physical device.

- **Low-RAM / Budget Android Device Verification (`BLOCKED — hardware unavailable`):** Only the single V2511 (Android 16) phone was connected locally; no second budget/low-RAM (`<= 3 GB RAM`, Android 8–12) physical phone was available.
  - Action: Install `Kharcha.apk` on a budget phone and run 500-payment scroll smoothness (`E5`), Argon2id backup/restore memory & timing check, and cold start timing.
- **Live TalkBack Audio Walkthrough (`PARTIAL — UIAutomator tree & semantics verified`):** Semantic labels, states, roles, 200% font scaling, and `display: none` LockScreen containment were verified via UIAutomator + screenshots on V2511, while live spoken TalkBack navigation cadence was not listened to on-device.
  - Action: Enable Android TalkBack briefly on a test device and swipe through Home, Add payment, Split tree, and Unlock screen.
- **Hosted Vercel Feedback Relay (`OPTIONAL — local fallback active`):** `Send feedback` opens prefilled GitHub Issues / OS share sheet out of the box when `EXPO_PUBLIC_FEEDBACK_URL` is unset, and `services/feedback-api/` passes local tests (`3/3`).
  - Action (optional): Deploy `services/feedback-api/` to Vercel with `GOOGLE_SHEETS_SPREADSHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, and `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` configured in Vercel env vars, then rebuild with `EXPO_PUBLIC_FEEDBACK_URL`.
- **Open-Source License Selection (`OWNER DECISION`):** No `LICENSE` file has been created; `README.md` notes all rights reserved until you pick one (e.g., MIT or Apache-2.0).
  - Action: Add a `LICENSE` file on GitHub or commit your chosen license text.
- **Release Keystore Backup:** Signing keystore created outside the repo at `D:\Kbeta-secrets\kharcha-release.jks` and copied to `D:\Kharcha Backup\`.
  - Action: Keep offline/cloud backup of `kharcha-release.jks` and its passwords; losing it prevents publishing updates over `app.kharcha.android`.
