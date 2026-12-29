# Kharcha v3 implementation map

Project 47242799565901164 · Tamagui Theme Builder · 19 December 2026

The Stitch CLI returned all 38 requested HTML files and all 17 images referenced by the guide. The comparison uses HTML content and the native source in apps/mobile/src. An existing route alone does not establish visual parity. This table distinguishes changes made during this work from earlier implementations and intentionally omitted prototypes.

**Adapted** means a specific change from the design or checklist is implemented. **Existing** identifies an earlier implementation with no new visual pass claimed. **Partial** identifies a specific gap. **Gated** means the feature is unavailable in the candidate. **Excluded** means the design requires a feature outside 1.0. None of these labels certifies a complete device walkthrough.

## Entry, home and insights

| # | Stitch file | Status | Native location and remaining difference |
| --- | --- | --- | --- |
| 1 | Splash | Existing | app/_layout.tsx holds the native splash during startup. Check for a flash on a cold signed launch. |
| 2 | Welcome | Adapted | app/welcome.tsx uses the supplied ledger, scrollable pages and large-text layout. Restore is available immediately. |
| 3 | Home | Adapted | app/(tabs)/index.tsx shows up to seven recent rows after To tag exclusions. The backup reminder uses the supplied vault. No invented monthly budget or daily pace. |
| 4 | ThisMonth | Partial | The selected period, spending, four breakdowns and payment filters live in Home and Items. The selected month opens a four-tile overview in Recap, including the daily average. There is no standalone This Month page. |
| 5 | MonthlyRecap | Adapted | app/recap.tsx uses the selected month, smaller chai artwork, masked summary, text sharing, and native FileProvider PNG Share recap image (`shareRecapImage`). Recap labels spending before refunds; Home deducts refunds. |
| 6 | PrivacyPromise | Adapted | Welcome step two uses the supplied shield and explains optional SMS access, encryption and backup loss. |
| 7 | AppLock | Adapted | Welcome step three uses the vault. app/lock-setup.tsx validates 4–6 digits and requires an explicit biometric choice. |
| 8 | Goals | Adapted | components/kharcha/goal-editor.tsx serves item and category goals. Amount and payment count, Edit and Remove are visible. |
| 9 | LockScreen | Adapted | lock/lock.tsx has a responsive keypad, feedback, a cooldown and recovery help. No demo PIN. Test a real locked session on disposable data. |
| 10 | BudgetLimitReached | Partial | GoalCard handles 80%, at limit and over limit. No global budget editor or invented limit. |
| 11 | StatesPreview | Adapted | Empty, Skeleton and actual error branches are used in context. No preview menu in production. |
| 12 | BiometricLockout | Adapted | Lock handles the OS lockout response and offers PIN fallback. The OS controls biometric retries. |
| 13 | KharchaV3ComponentKit | Adapted | Shared primitives, `PressableSpring`, sliding `SegmentedControl` thumb, `MoneyCard` directional shift + `scaleX` progress bar, `Welcome` animated capsule dots, `InboxCard` row collapse / settled fade, motion tokens, sheets, and Undo are reused across screens under `useMotionEnabled()`. |
| 14 | RestoreBackup | Existing | app/backup.tsx handles file selection, decryption, merge and replace. Check interrupted restore and recovery using synthetic backups. |

## Payments and items

| # | Stitch file | Status | Native location and remaining difference |
| --- | --- | --- | --- |
| 15 | Payments | Adapted | app/(tabs)/payments.tsx has sticky, masked day totals and separate filtered and empty-month actions. TransactionRow speaks rupees and paise. |
| 16 | PaymentDetail | Adapted | components/payments/payment-receipt.tsx, payments-ui.tsx (`PaymentDetail`), and status pills include itemized splits and expandable Bank SMS & UPI reference local-privacy disclosure. |
| 17 | AddPayment | Adapted | PaymentForm aligns with Stitch v3 (`AddPayment`): centered back header, suggested `lime-soft` item chips, unboxed hairline Paid via / UPI app / Split items / Paid for someone / inline Note / Date rows, dark-safe 3×4 keypad, and open-canvas footer. Kept existing manual payment type & UX rules per `UI_LANGUAGE.md`. |
| 18 | Items | Adapted | Month selection, masked totals, breakdowns, goals and empty-month action in app/(tabs)/items.tsx. Item-level figures open in Item Detail. |
| 19 | ItemDetail | Adapted | app/item/[id].tsx follows the global month. Four responsive tiles show spend, count, unit price and prior-month spend. ItemTrend shows a selected month, amount and chart marker. Dated receipts use the existing payment sheet. Shop averages and latest prices are all-time, not a historical price plot. |
| 20 | MoreItemsSheet | Adapted | components/kharcha/tag-sheet.tsx provides search, six recents and expandable categories with Show less. Automatic category suggestions for new items remain open. |
| 21 | ManageItems | Adapted | app/manage-items.tsx owns item and category maintenance with Stitch v3 header `+`, `Items (N) | Categories (M)` segmented toggle, searchable grouped category cards, and auto-history hint. |
| 22 | Shops | Adapted | app/shops.tsx owns shop management with Stitch v3 header `Merge` pill and Featured Selected Shop summary card (`MerchantAvatar`, count, `Rename`, UPI aliases) above the shop list. |
| 23 | OwedToMe | Adapted | Dedicated `/owed` (`src/app/owed.tsx`) renders per-person grouping, incoming credit settlement matches, split details, and 5-second undo settle, reachable directly from Home quick actions and the Owed card header. |
| 24 | SplitSheet | Adapted | Editable ItemSplitTree now includes SplitProgress with the exact remainder or overage, masking and a spoken summary. Check the dedicated fee-line action and saving a discounted split. |
| 25 | OwedForm | Adapted | components/kharcha/owed-form.tsx provides personal and owed allocation and is directly reachable via `Paid for someone` inside Add payment and TagSheet. |
| 26 | ShareReceiver | Gated | app/share.tsx and receipt parsing exist. receipt-gate.json stays off until real fixtures pass. |
| 27 | UnrecognisedMessages | Adapted | app/unrecognised.tsx uses the supplied transparent inbox. Verify manual entry and redaction with real formats. |
| 28 | CameraPermissionDenied | Excluded | Receiving a shared screenshot does not require camera access. No camera permission was added. |

## Settings and assets

| # | Stitch file | Status | Native location and remaining difference |
| --- | --- | --- | --- |
| 29 | Settings | Adapted | app/settings.tsx groups privacy and cleanup controls. The initial release comparison now recognizes the installed beta and RC suffixes. |
| 30 | CapturePrompts | Adapted | app/capture.tsx and app/prompts.tsx retain separate controls with Stitch v3 3-way `SegmentedControl` for prompt mode. Five matching single-item payments qualify for preselection and ten for an opt-in rule. |
| 31 | PrivacyCentre | Adapted | A Settings group explains storage, shares the saved-text purge confirmation with Capture and separates full reset. |
| 32 | BackupExport | Adapted | app/backup.tsx renders the Stitch v3 vault illustration card (`Last encrypted backup`) with haldi staleness alert banner, encrypted `.kharcha` export/restore, and sideload CSV statement rebuild. |
| 33 | AiSettings | Gated | app/ai-settings.tsx exists. AI receipt lookup stays off in beta. |
| 34 | About | Adapted | app/about.tsx presents the Stitch v3 identity card (`KharchaMark`, `RC1` pill), invariant release signing certificate SHA-256 (`abd702…ce06b9`) with Share action, live GitHub release check, open-source repository link, and sideload verification note. |
| 35 | Feedback | Existing | app/feedback.tsx has explicit actions, sharing and GitHub fallback. Verify any configured endpoint before release. |
| 36 | DatabaseUnavailable | Adapted | app/_layout.tsx and db/provider.tsx allow retry without resetting the ledger. Verify actual migration failure on an isolated installation. |
| 37 | OfflineSyncConflict | Excluded | No account or server sync exists. Local backup restore handles merge and replace separately. |
| 38 | V3IllustrationGuide | Adapted | Nine transparent originals were packaged at two densities. White-background JPEG accents were omitted where they would create visible boxes in dark mode. |

## Evidence

The three onboarding steps were inspected on Android in dark mode. The first was also inspected at 360 dp with 200% text in light mode. A development warning partly covered Restore on that pass. A later pass on the connected Android phone used the separate QA app with Metro and an empty ledger in dark mode. Home and Items showed the full dock after filtering only the development debugger shortcut. The empty monthly recap showed both years, four summary tiles and guidance to select another month or add a payment. The older large-text Restore case still needs a repeat. The physical QA Studio pass below used synthetic data. A populated production ledger remains unverified. See [build-plan review](UI_AUDIT.md), [33 edge cases](BLOCKED.md#10-candidate-edge-cases) and [benchmark scope](PERF.md).

### Connected phone, synthetic QA Studio

The development-only Studio loaded 300 payments. Verified the long merchant name and large amount, opening a debit receipt, and opening the matching entry with the pencil in reduced-motion preview. The trend scrub moved from December to September (a zero month). The tooltip, summary amounts and difference were masked in both preview themes. The shared allocation indicator showed ₹75 of ₹100 with ₹25 left, ₹100 of ₹100 with ₹0 left, and ₹100.01 of ₹100 with ₹0.01 over. No real payment was created, edited or deleted. These checks cover shared components. They do not establish persistence, system TalkBack behavior or release performance.
