# Kharcha Android Screen UX Specification

**Status:** Working beta specification; approved defaults are recorded in the decision log  
**Prepared:** 2026-12-04  
**Scope:** Android friends beta; local-first, single-device use. This document records source behavior and proposes observable screen behavior. It does not approve changes to product or data rules.

## How to use this document

The **Current source behavior** notes below are source findings, not proof that a screen has been rendered or validated. Recommendations already approved in the decision log are reflected in source. Remaining recommendations are proposals, not product commitments.

This document is the screen-level source of truth. Keep the product promise and beta scope in [PRD.md](./PRD.md), visual tokens and components in [../DESIGN.md](../DESIGN.md), cross-screen visual constraints in [../DESIGN_RULES.md](../DESIGN_RULES.md), and product interaction principles in [../UX-PRINCIPLES.md](../UX-PRINCIPLES.md). Link here from those documents instead of copying screen rules into them.

## Product goal

Kharcha helps a person record, organize, understand, and recover their spending privately on their Android phone. Manual tracking must work without SMS permission or network access.

## Evidence boundary

- The audit inspected source, repository logic, shared components, and existing test source. It did not run tests, builds, or the app, and did not inspect a device.
- A behavior is marked **source-supported** when an implementation path was found. That is not the same as end-to-end or visual verification.
- Keep SMS capture, AI, OCR, and other release-gated capabilities outside the beta promise unless separately approved and demonstrated.

## Navigation model

- Primary destinations: **Home**, **Payments**, and **Items**.
- **Add payment** is an action separate from tab navigation. On Home and Payments, a 52 dp lime pill with neem plus and label sits at the lower right above the tab bar; scrolling down collapses it to the icon, while the top or upward scrolling expands it. It opens the Add payment form directly. The label names the action before the tap, and an action belongs outside destination navigation.
- The selected tab has a lime-soft pill behind the icon only, with a bold label below. This keeps one prominent lime action in the bar.
- Settings is opened from the shared screen header. Payment add, edit, tag, and detail are sheets managed by a root-level provider. Backup is a stack screen.
- In-memory screen/provider state is not durable across process restart. Search/filter persistence and sheet dismissal on route changes require the decisions below.

## Home

**User goal:** Understand own spending for the current month and reach the next useful action.

**Current source behavior:** `monthSummary` sums payments whose direction is debit and kind is `spend`, using India Standard Time calendar-month boundaries. It returns current-month and full previous-month totals, top items/categories, and the latest five payments of any kind. The Home card now labels the current value “to date” and the prior value “full month,” so it does not imply equal-length comparison periods. Item/category totals allocate discounts across receipt lines. The Home inbox lists and counts untagged debit spend payments; it supports one-tap tagging, skipping, undo, and review-all navigation. The Home empty state is shown when there are no recent payment rows and no owed rows. These behaviors are implemented in `src/db/repo.ts` and `src/app/(tabs)/index.tsx`.

**Proposed hierarchy and interaction:**

1. Show the current-month own-spend total and its comparison period.
2. If there are untagged own-spend payments, show a review section with the same definition and count as the Payments “To tag” view.
3. Show recent payments with transaction type/status visible.
4. Place optional top-item/category insights and owed-payment actions below the main summary; omit sections with no data.
5. Keep Add payment available on Home and Payments without covering scroll content or system navigation; omit it on Items.

**States:** First use with no payments; payments exist but own spend is zero; untagged inbox empty/nonempty; no insights yet; owed rows none/some; database startup error. Avoid using a first-use prompt when data exists but does not count as own spend.

**Acceptance criteria:**

- The spend definition and both comparison periods are named in the UI.
- The inbox count and shown rows use the same approved definition.
- Tapping a top category/item opens its corresponding filtered/detail screen.
- The first-use state leads to manual Add and has no permission dependency.
- All sections remain reachable with larger text and the FAB does not obscure the final row.

## Payments

**User goal:** Find a transaction, understand why it appears, and open or change it.

**Current source behavior:** `src/app/(tabs)/payments.tsx` provides search, All/To tag/Tagged controls, date presets, advanced filters, active-filter chips, result count, day-grouped rows, pagination, and a no-results state. Search and filter state are React state. `countPayments` counts all matching rows. `listDailySpendTotals` applies the same filters but sums only own spend, now labeled “Own spend” in day headers. “To tag” now means untagged debit spend, matching Home; Tagged means records that do not need item tagging. Search and filter state are not persisted across process restart.

**Proposed hierarchy and interaction:**

1. Keep search and status controls at the top.
2. Keep date range and advanced filters visible; show active filters as removable chips.
3. Show result count separately from each day’s own-spend total, with labels that make the distinction clear.
4. Each row identifies payee/merchant, amount, time, and a plain-language item/status or transaction type.
5. A row opens tag flow for an untagged own-spend payment and details for other rows. Make a path to details/edit available from the tag flow.
6. A no-results state offers one action to reset search and all filters.
7. Delete requires confirmation and reports success only after the repository mutation returns.

**States:** No payments; matching rows; search/filter yields no rows; filters staged but not applied; loading another page; delete confirmation; delete completed. There is no explicit screen-level loading/error state for synchronous query reads.

**Acceptance criteria:**

- “To tag” follows the approved definition consistently with Home.
- Users can tell whether a number is a matching-row count or an own-spend amount.
- Search covers merchant, item, note, and the other indexed fields described in source.
- Filter Reset clears search and all filters; removing one chip changes only that filter.
- Search/filter state behavior when navigating away/back and when restarting is agreed and consistent.
- Large amount and long merchant/item values do not overlap or conceal transaction type.

## Payment details

**User goal:** Understand one transaction and correct it safely.

**Current source behavior:** `PaymentDetail` displays payee, date/time, amount, app/account and capture source when available; item lines, note, and raw payee/reference details when present; and actions for edit, delete, transfer confirmation, refunds, paid-for-others, and settlement. Deletion uses a confirmation alert. Opening an untagged own-spend row goes directly to `TagSheet` rather than the general detail sheet.

**Proposed hierarchy and interaction:**

1. Lead with payee, date/time, transaction kind, and amount.
2. Show linked refund/transfer context and settlement state before secondary metadata.
3. Show item lines, quantities, and note.
4. Keep Edit and Delete clearly separated; destructive confirmation names the affected record and item lines.
5. Preserve a way to open full details/edit from the tag flow.

**States:** Missing/deleted row; no item lines; linked/unlinked refund; transfer suggestion/confirmed/not transfer; owed/unsettled/settled; captured/manual provenance; edit/delete.

**Acceptance criteria:** Transaction type is understandable without color; linked records are identified; untagged shortcut does not trap a user away from full detail; deleting requires a clear confirmation.

## Add payment

**User goal:** Record a payment quickly, with item details optional.

**Current source behavior:** `PaymentForm` requires a positive amount and a nonempty payee. It offers payment app, optional items, custom or even line splits, quantities, a date offset for new entries, and note. `savePayment` validates amount, item amounts, discounts, and relevant constraints. The sheet uses interactive keyboard behavior and Android `adjustResize`; its save footer is sticky and inset padded. Form helpers and repository tests cover several validation/split cases.

**Proposed hierarchy and interaction:**

1. The form title is “Add payment.” Amount and payee first; app/date next; itemization and note optional.
2. When multiple items or a discount require allocations, show line amounts and quantities plus live remaining/over-total text.
3. Keep Save visible above the keyboard; disable repeated submission while busy.
4. Show recoverable errors inline and retain typed values.
5. On success, close the sheet and show a concise confirmation. On cancel/back, follow an approved unsaved-data policy.

**States:** Empty; invalid amount/payee; amount/item split under/over; optional no-item payment; saving; repository error; saved; keyboard open; cancelled/dismissed.

**Acceptance criteria:** Manual payment entry works without any capture permission; error copy identifies what to fix; failed save preserves draft values; successful payment appears in history and the relevant summary; keyboard does not hide required fields or Save.

## Edit payment

**User goal:** Correct an existing payment without losing its item allocation.

**Current source behavior:** The edit sheet rehydrates item lines, quantities, discounts, duplicate lines, and unlinked lines. Repository updates reject invalid edits transactionally. Existing tests cover hydration and that a rejected edit makes no change.

**Proposed interaction:** Use the same field order and validation as Add. Keep existing allocations intact until the user changes them. Explain any split mismatch. If the user dismisses an edited form, ask for confirmation only if there are unsaved changes; this behavior is not currently established by inspected source.

**Acceptance criteria:** Opening and saving without changes preserves the record; changing a value updates it once; validation/DB errors preserve original data and the user’s draft; cancel behavior is consistent with the approved policy.

## Encrypted backup

**User goal:** Save a password-protected copy and understand what it contains.

**Current source behavior:** `src/app/backup.tsx` exports a snapshot, encrypts it, then calls the Android native file API. Password is required to be at least 8 characters and confirmed; React state is cleared after success/failure and on screen blur. A native `false` return now shows an alert that no backup was saved and offers a retry path; this UI change has not been runtime-validated. The snapshot includes categories, items, shops, aliases, accounts, payments, item lines, item statistics/credits, auto-rules, goals, and non-lock settings. It excludes `sourceEvent`, `merchantLogo`, and device-local lock settings. Pending unreviewed captured messages are disclosed in replace confirmation.

**Proposed interaction:**

1. Explain that the file is encrypted and a forgotten password cannot be recovered.
2. Briefly list important exclusions before saving.
3. Keep password/confirmation and progress states visible and clear them on completion, cancellation, or screen exit where architecture permits.
4. Report success only when the native save API returns success; treat `false` as a failure with a clear next action.

**Acceptance criteria:** No false success; error state is distinct from unavailable native file support; backup excludes are discoverable before saving; no password or backup plaintext is logged.

## Restore

**User goal:** Import a backup while knowing whether current records will be kept or replaced.

**Current source behavior:** The UI selects a file, clears prior selection/password before a new pick, rejects files over the envelope character limit, decrypts before JSON parsing, and calls `restoreBackupSnapshot` only after both succeed. Replace requires confirmation; cancellation clears file and password. Merge does not require confirmation. The screen now explains that merge keeps local data, may skip matching payments, and is a one-time import; replace explains that lock settings stay local and pending unreviewed messages are cleared. The restore normalizes the snapshot before starting a DB transaction; replace/merge writes happen in that transaction. The screen reports restored/merged counts and navigates to Home on success; on failure it displays an inline error and clears selected file/password. Tests cover wrong password and invalid JSON no-mutation, replace/merge, and rollback scenarios.

**Proposed interaction:**

1. Explain merge and replace before selection, then show the selected mode near Restore.
2. Define Merge as importing records while retaining local records; explain that matching records can be skipped. It is not ongoing sync.
3. Define Replace as replacing local business data, while device-local lock settings stay on this phone; disclose capture-history exclusions.
4. Keep replace confirmation explicit. Cancellation must not mutate the database.
5. Distinguish wrong password/damaged file, unsupported/malformed file, and restore failure. Never report success before the transaction returns.

**Acceptance criteria:** Authentication and JSON parsing complete before database mutation; any thrown transaction error leaves existing data unchanged; merge/replace outcome counts are accurate; cancellation does not alter database; success returns to Home with updated data.

## CSV export

**User goal:** Save all payment records in a spreadsheet-friendly file.

**Current source behavior:** `exportPaymentsCsv` pages all payments and includes date/time, payee, amount, direction, kind, app, status, item summary, paid-for name, settlement date, reference, and note. It quotes CSV fields and prefixes formula-like text. Settings uses the native file API; thrown errors and a `false` result now produce separate failure alerts. This UI change has not been runtime-validated.

**Proposed interaction and criteria:** Keep CSV distinct from encrypted backup; describe the fields included; show a saved message only on a successful native return and a clear failure message for `false` or exception. Validate the produced file with synthetic data on Android and a spreadsheet reader.

## Shared interaction contract

- **Buttons:** Reuse `components/ui/primitives.tsx`. Primary actions have visible disabled/loading states; no repeat submission while busy.
- **Inputs:** Visible labels, inline validation, stable draft values on recoverable failure. Avoid relying only on placeholder text.
- **Search and chips:** Keep selected state semantically exposed; chips must have readable text and adequate touch area. Invalid numeric filter values now show inline errors, disable Apply, and replace the count label with “Fix amount filters.”
- **Transaction rows:** Reuse `components/kharcha/transaction-row.tsx`. Include readable type/status text; color and icons are supplementary.
- **Sheets:** Reuse the `PaymentsUiProvider` and Gorhom sheets. Define consistent Back/outside-dismiss behavior and draft retention. Respect keyboard and insets.
- **Dialogs:** State the record/data affected. Cancel is non-mutating and has predictable post-cancel state.
- **Feedback:** Use transient toast for success/reversible actions; persistent inline error or alert for failed save/restore. Never report success on a false native result.
- **Destructive actions:** Confirmation precedes mutation; cancellation leaves records unchanged; success is reported only after the operation completes.

## State and error inventory

| Area | States that must be designed and reviewed |
|---|---|
| Home | First use; data exists but no own spend; no insights; tag inbox empty/nonempty; owed rows; startup error |
| Payments | Empty; populated; filtered empty; staged filters; pagination; delete confirmation/success; restore search/filter state |
| Add/edit | Initial/rehydrated form; invalid field; split under/over; saving; failure; success; keyboard; unsaved dismissal |
| Details | Missing record; no lines; refund/transfer linkage; owed settlement; provenance; edit/delete |
| Backup | Unavailable native API; validation error; encrypting; saved; native false; exception; screen exit |
| Restore | No selection; picker cancellation; oversized/malformed/unsupported file; wrong password; confirmation; transaction failure; success |
| CSV | Unavailable; export; native false; native exception; success |

## Product decision log

The following defaults were approved for this implementation slice on 2026-12-04. Other unresolved recommendations remain proposals.

| Decision | Current source behavior | Recommendation for approval | Why it matters / alternative consequence |
|---|---|---|---|
| Definition of monthly spending | Debit payments with kind `spend`, grouped by IST calendar month. | **Approved:** retain this existing definition for the beta. | Changes to treatment of paid-for-others or untagged spend would change headline totals and need a new decision. |
| Comparison period | Current month-to-date vs entire previous calendar month. | **Approved:** keep the values and label them “to date” and “full month.” | The periods differ in length; keep both labels visible and accessible. |
| Untagged | Home counts untagged debit `spend`; Payments previously matched status alone. | **Approved:** “To tag” means untagged debit spend; other transaction kinds do not need item tagging. | Aligns the filter with the existing Home inbox definition. |
| Filtered totals | Result count covers all matched transactions; day amount covers own spend only. | **Approved:** label the count as payments and the daily amount as “Own spend.” | The amount remains narrower than the row set by design. |
| State restoration | Search/filter state is in memory; no durable persistence found. | Preserve through detail navigation in one session; reset on app restart unless saved views are requested. | Persistence can surprise users on shared devices; resetting can lose a long search. |
| Restore merge | Maps named entities, remaps IDs, deduplicates payment records, retains local settings on conflict. | **Approved:** describe as a one-time import, not sync, and disclose duplicate matching behavior. | Users may otherwise expect a full replacement or future synchronization. |
| Backup exclusions | `sourceEvent`, `merchantLogo`, and `lock.*` settings omitted; pending captured messages disclosed on replace. | Disclose capture provenance/review history and logo omissions; retain lock settings as device-local. | Users may expect all local history to move to a new phone. |
| Native save returns false | Backup and CSV now show an alert saying no file was saved and inviting a retry. | Keep this explicit failure state; validate picker cancellation and write failure on Android. | Without device review, message timing and document-picker outcomes remain unverified. |
| Add payment action | The floating action is separate from tabs and opens the form. | **Approved:** Show a labeled 52 dp pill on Home and Payments only; collapse on downward scroll and expand at top/upward scroll. The tab highlight is restricted to the icon. | The action is explicit before tapping and remains distinct from destination navigation. |

## Acceptance criteria for beta UX

1. A first-time user can manually add a payment without capture permission and find it in Payments.
2. Editing/deleting a payment updates history and totals; cancellation leaves data unchanged.
3. Search and filters have consistent semantics, understandable totals, and a reset path.
4. Refunds, transfers, income, paid-for-others, untagged, and skipped records are distinguishable in text.
5. Backup/restore wording matches actual snapshot contents and transaction behavior.
6. Backup and CSV report failure when the native API returns false; no false success is shown.
7. Keyboard, large text, insets, touch targets, and screen-reader semantics pass the visual/device review below.
8. Every critical flow has an automated test at the logic boundary and a manual rendered-screen walkthrough with synthetic data.

## Android visual-validation checklist

This checklist is pending; source inspection is not visual validation.

- Light and dark themes.
- Small and large supported Android screens.
- Default and enlarged system font sizes.
- Keyboard open/closed on add, edit, search, filters, backup password, and restore password.
- Gesture and three-button navigation insets; tab bar and floating action placement.
- First-use, no-own-spend, populated, filtered-empty, and long-history content.
- Long merchant/item names, large amounts, many item lines, and multi-line notes.
- Split validation, save failure, wrong backup password, invalid backup, and restore failure.
- Delete payment, replace confirmation/cancel, and delete-all confirmation/cancel.
- TalkBack labels, focus order, selected/disabled states, and thumb reach for frequent actions.

## Existing source and test map

- Screens/navigation: `src/app/(tabs)/index.tsx`, `src/app/(tabs)/payments.tsx`, `src/app/(tabs)/_layout.tsx`, `src/app/backup.tsx`, `src/components/ui/screen.tsx`.
- Payment UI: `src/components/payments/payments-ui.tsx`, `payment-sheet.tsx`, `payment-form.ts`, `filter-sheet.tsx`, `src/components/kharcha/transaction-row.tsx`.
- Domain/data: `src/db/repo.ts`, `src/db/backup.ts`, `src/db/provider.tsx`.
- Files: `src/lib/files.ts`, `src/lib/backup-crypto.ts`, `src/app/settings.tsx`.
- Existing test source: `src/db/repo.test.ts`, `src/db/backup.test.ts`, `src/lib/backup-crypto.test.ts`, `src/components/payments/payment-form.test.ts`.

Tests were inspected as source only and were not run for this specification.
