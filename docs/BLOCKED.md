# Blocked & External Items

## 1.0 candidate edge cases

21 December 2026 (`1.0.0-rc1`, `versionCode 7`). Earlier beta evidence below is historical. These numbers match the supplied 1.0 checklist. Test names identify related coverage, not proof that every condition passed. **NEEDS DEVICE** applies to all outstanding hardware checks. Use a disposable QA profile with synthetic records. Destructive testing requires separate approval.

| # | Related coverage | Outstanding check and expected result |
| --- | --- | --- |
| 1 | ingest, receipt | Send matching SMS, alert and screenshot in different orders. Expect one payment with attached sources. NEEDS FIXTURES. |
| 2 | ingest | Repeat equal payments within ten minutes with different references. Preserve both. |
| 3 | parse | Replay failed, pending, OTP, promo and mandate messages followed by a debit. Count only the debit. |
| 4 | parse, unrecognised | Review an unfamiliar format, then reparse after update. Confirm no silent loss. |
| 5 | ingest | Exercise Hindi, dual SIM and powered-off backlog. Import each debit once. |
| 6 | balance-gap, home-feed | Suppress background work then reopen. Check one battery tip and backfill. |
| 7 | notification-help | Redact an Android 15/16 alert. Check explanation and fallback to SMS. |
| 8 | parse, repo | Check Lite, recurring debit, self-transfer, refund matching and card-bill exclusion separately. |
| 9 | days | Import a future timestamp across time zones. Require a visible warning. |
| 10 | repo and suggestions tests cover five exact single-item matches for preselection and ten for rule consent | Verify the prompts, correct a tag, undo and edit a rule. Recheck history. |
| 11 | split-math, payment-form | Change quantity and remove an item during split. Block save until balanced. |
| 12 | repo | Rename and merge shops and items. Compare historical totals and goal ownership. |
| 13 | repo, suggestions | Retag a payment. Check refreshed rankings and totals. |
| 14 | split | Divide a group payment into personal and owed amounts. Only personal share counts. |
| 15 | repo | Add matching incoming credit and settle partially. Preserve the remainder. |
| 16 | payment-form | Compare cash, reimbursable and paid-for-others spend. Confirm intended cash accounting before changing totals. |
| 17 | receipt | NEEDS FIXTURES. Check coupons, tip, fees and partial refunds against ten real orders. Show any gap. |
| 18 | perf | Test 0, 1, 500 and 20K rows. Observe skeletons, frame pacing and repeated monthly reads. |
| 19 | Payments | Filter to nothing, clear, rotate and restart. Check retained selection. |
| 20 | swipe-edit | Remove a day's last row while scrolling and undo. Check header and total restoration. |
| 21 | days, month-period | Check empty and future months and both sides of IST midnight. |
| 22 | pin, pin-throttle | QA setup opened with biometrics off and rejected an empty PIN. Test cold lock, sheet coverage, timeout, biometric removal, help and recents on a disposable profile. |
| 23 | prompts, alerts | Toggle private previews and verify notification text while locked. |
| 24 | backup-crypto, backup | Check warning, incorrect password, truncated input and inaccessible folder. Preserve live data. |
| 25 | backup | Test overlapping references on Merge, cancellation on Replace and atomic recovery after interruption. |
| 26 | backup-reminder | Advance synthetic backup age past 14 days. Check reminder and lost-phone explanation. |
| 27 | security audit | With approval only, reset disposable data, cold start, check app-owned files, queued shares, prompts and keys. External exports must remain untouched. |
| 28 | provider, updates | In-place PackageManager upgrade from `1.0.0-beta.3` (`versionCode` 6) to `1.0.0-rc1` (`versionCode` 7) with matching certificate digest (`abd702...06b9`) succeeded on `emulator-5554` (`appId=10218` preserved). End-to-end ARM64 runtime launch of `beta.3 -> rc1` could not execute on the `x86_64` AVD (`SoLoader` missing `lib/x86_64` because release builds ship `armeabi-v7a,arm64-v8a`), and physical `10BF7Y0ECK000SP` was left untouched to protect user data. Requires manual user upgrade after `.kharcha` backup or an ARM64 test device. |
| 29 | UI audit | Exercise every screen and sheet at 360 dp, 200% text, display zoom and live theme switch. Inspect clipping and touch bounds. |
| 30 | controls, bottom-sheet | Use TalkBack and reduced motion. Check focus isolation, spoken currency, chip state and static alternatives. |
| 31 | repo | Test low RAM, interrupted writes, full storage, clock changes and airplane mode in isolation. Check atomicity and error recovery. |
| 32 | notification-help | Revoke permission mid-session and deny permanently. Check manual fallback and App info. |
| 33 | release | Review download page and About against the signed package, checksum and current install warnings before distribution. |

## Historical beta notes

All UI/UX polish phases (0–9), signed universal `sideloadRelease` APK build (`Kharcha.apk`, `versionCode` 6, `1.0.0-beta.3`), and single-device real-hardware checks on V2511 (Android 16) have been completed. Note that the remote `gemini-3.1-flash-image` illustration generator returned HTTP `503 UNAVAILABLE` during Phase 8, so the 3 empty/locked/error clay illustrations (`items-locked`, `owed-empty`, `generic-error`) were generated deterministically via local 3D supersampled rendering (`scratch/render_clay_assets.py`) as WebP assets. The items below require external hardware, real screenshot fixtures, owner account decisions, or optional hosted services:

- **Google Stitch `Add payment` Screen Redesign (`BLOCKED — Chrome DevTools unavailable`):** Two requested Stitch reference URLs (`node_4505270763096254834` and `node_11921000590245056439`) could not be inspected because `chrome_devtools` MCP could not connect (`DevToolsActivePort` / remote debugging unavailable) and no local Stitch export exists for those nodes. Supply exported HTML/screenshots or connect Chrome DevTools so `PaymentForm` can be updated accurately without guessing.
- **Root Web Motion Agent `transitions-agent` Fix (`AWAITING CONFIRMATION / PLAN`):** `npx transitions-agent` scanned only root web files (`src/components/arc/*`, score `0/100`), whose hosted `fix` requires `npx transitions-agent@latest signup`; mobile Polish motion guards were applied directly in `apps/mobile` (`_layout.tsx`, `bottom-sheet.tsx`, `goal-card.tsx`), while root web remains preserved per roadmap rules unless explicitly requested.
- **Spec 06 (Quick-Commerce Itemized OCR — `DEFERRED`):** Requires real sample order confirmation/invoice screenshots from Swiggy Instamart, Blinkit, Zepto, BigBasket, Amazon, and Zomato in `tests/fixtures/orders/<app>/` (`receiptShareOcr` stays disabled until 10 genuine order fixtures pass on-device validation).
- **High-DPI `@2x` Clay WebP Exports (`DOCUMENTED`):** `items-locked`, `owed-empty`, and `generic-error` have both `@1x` and `@2x` transparent `.webp` variants. The 10 HTML-supplied illustrations (`welcome-ledger`, `privacy-shield`, `app-lock-vault`, `hero-card-chai`, `phone-chai-receipt`, `empty-home-sms`, `empty-payments-ledger`, `search-no-results`, `empty-items-stack`, `unrecognised-inbox`) are connected as `400 px` transparent WebPs (`@1x`) with `onError` fallback; dedicated `@2x` (`800 px`) WebP exports were not supplied in `kharcha_illustration_assets_10.html`.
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
