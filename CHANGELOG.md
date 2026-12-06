# Changelog

## [1.0.0-beta.1] - 2026-12-06

### Added
- Signed universal Android release APK (`app.kharcha.android`, `versionCode` 4, `arm64-v8a` + `armeabi-v7a`) built with the `sideload` flavor.
- Android distribution flavor split (`sideload` vs `play`): sideload release enables local bank SMS capture and CSV export, while the `play` flavor strips `READ_SMS`, `RECEIVE_SMS`, `SmsReceiver`, and `UpiNotificationListener` from the merged manifest.
- Optional **Evening check-in** reminder (`off` by default, max once per day, quiet-hours warning, deep-links into Add payment).
- Calm dismissible 3-day SMS-gap prompt on Home and last-used UPI app / shop autocomplete / 1-tap item chips in Add payment.
- Redesigned **Split expense** visual tree UX (`Your share` / `Owed to me` / `Paid for someone`, live remaining/balance state, `Split equally` with people counter, `Add person`, explicit paise remainder handling, itemized recovery action, and 5-second Undo snackbar).
- Out-of-the-box GitHub Issues / OS share fallback in **Send feedback** when no external feedback URL is set, plus **About Kharcha** transparency & GitHub Releases update check.
- Compressed Home empty-state illustration (`empty-home-sms.webp`) with clean dark-mode surface framing.

### Fixed
- **PIN lockout across reboot (`SEC-1`):** Re-anchored monotonic lockout deadlines across device reboots and process restarts so penalties never inflate to multi-day lockouts or reset to zero.
- **App Lock screen-reader privacy (`SEC-2` / `A11Y-1`):** Hid protected screen descendants (`display: none`) when locked or covered so accessibility services cannot read underlying amounts on Android.
- **Empty Home FAB overlap (`A11Y-2`):** Hid the floating `+ Add payment` pill when there are zero payments, fixing overlap over `Fill automatically` at 200% font scale.
- **Add payment hero `"0"` & bottom scroll:** Eliminated vertical hero number clipping on Android and kept bottom inputs clear of sticky footer / soft keyboard at 100% and 200% font scale.
- **CSV export completeness:** Added `Category` and `Source` columns to spreadsheet exports.
- **Accessibility polish:** Spoken rupee announcements (`formatSpokenRupees`), `min-h-[44px]` chip targets, and `accessibilityViewIsModal` on bottom sheets.
