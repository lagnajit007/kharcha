# Kharcha Declutter Audit (`fix/declutter-v2`)

Base commit: `d2b5e1d` (includes `70aaf6a` P0 fixes, `ead40ce` & `7d25646` P1/P2 polish, and `d2b5e1d` rupee brand icons + Wise-inspired splash).
Reference specs: `apps/mobile/UI_LANGUAGE.md`, `UX-PRINCIPLES.md`.

## 1. Duplicate-Information Map (Canonical Homes)

| Datum | Canonical Home | Other Appearances | Action |
|---|---|---|---|
| Month total | Home `MoneyCard` (hero) | Recap hero (different scope: month detail) | **KEEP** both; no summary strip in Payments |
| Change vs last month | Home `MoneyCard` delta pill (`lime-soft` down, `haldi-soft` up, `neem` text) | Recap stats | **FIXED** `money-card.tsx` (replaced green `text-credit` with canonical `UI_LANGUAGE.md §2.1` delta pill) |
| Daily average | Recap `RecapStats` tile | — | Confirmed absent from Home `MoneyCard` |
| Refunds note | Recap `RecapStats` | — | Confirmed absent from Home `MoneyCard` |
| Owed total | Home `"Owed to me"` card (only when `> 0`) + `/owed` screen | Recap (hidden when `0`) | **FIXED** unified all 7 `"Owed to you"` strings → `"Owed to me"` |
| To-tag count | Home `InboxCard` + Payments `To tag` filter | Items (`Tag N more` single calm line) | **KEEP** (single calm line on Items when `< 5`) |
| Month picker | `MonthPill` (Home, Items, Item detail) + `FilterSheet` (Payments) | — | Confirmed single shared `MonthPeriodProvider` |
| Recap access | Home `MoneyCard` quiet `"Recap ›"` link + first-7-day notice slot | — | Confirmed no extra permanent block |
| Goals progress | Items `GoalCard` list (only when goals exist) + Item detail | — | Outer card nesting already removed in `7d25646` |
| Backup status | Settings `Backup and restore` hint + Backup screen header | Home notice slot (only when overdue) | **KEEP** |
| Capture permission status | `/capture` screen (canonical) + Settings hint | Home notice slot (prioritized) | **KEEP** |
| UPI app name | `TransactionRow` subtitle & `PaymentDetail` subtitle | — | Duplicate `Paid with` row removed in `7d25646` |

## 2. Glossary Unification (`src/i18n/strings.ts`)

Added `GLOSSARY` canonical nouns:
- `Payments` · `To tag` · `Owed to me` · `Items` · `Goals` · `Recap` · `Backup` · `Capture`

Fixed all 7 `"Owed to you"` occurrences to **`"Owed to me"`**:
- `src/app/(tabs)/index.tsx:512`
- `src/app/recap.tsx:155`
- `src/components/kharcha/owed-form.tsx:285, 474`
- `src/components/kharcha/recap-stats.tsx:53`
- `src/components/payments/payments-ui.tsx:447, 588`

No remaining `"Transactions"`, `"Untagged"`, `"Inbox"`, or `"Pending"` UI labels found in non-test components.

## 3. Duplicate-Implementation Map

| Pattern | Files Found | Status |
|---|---|---|
| Pressable wrappers | `PressableScale.tsx` (used in `lock.tsx`, `dock.tsx`, etc.) & `PressableSpring.tsx` (`SpringControls`, `Reveal`) | Kept separate for this diff; consolidated in `fix/motion-smoothness` alongside single `src/theme/motion.ts` |
| Motion modules | `src/components/ui/motion.ts` & `src/theme/motion.ts` | Consolidated in `fix/motion-smoothness` (F3) so declutter & motion diffs stay cleanly separated |
| Bottom sheets | `PickerSheet`, `DeleteDataSheet`, `PaymentSheet`, `TagSheet`, `FilterSheet` | All migrated onto `AppBottomSheetModal` (completed in `7d25646`) |
| Dialog / Dropdown wrappers | `alert-dialog.tsx`, `dialog.tsx`, `dropdown-menu.tsx` | All actively used by `manage-items.tsx`, `shops.tsx`, `payments.tsx` — **KEEP** |
| Dev playground | `playground.tsx`, `studio-data.ts` | Guarded behind `__DEV__` lazy import in `settings.tsx` (tree-shaken in release) — **KEEP** |

## 4. Screen Budgets (360 dp, Light & Dark)

| Screen | One-line Job | First-Viewport Controls | Max Text Sizes | Status |
|---|---|---|---|---|
| Home | How much spent & what needs me | MonthPill, Hide eye, Hero/Recap, Notice (≤1), To-tag | 4 (`hero`, `heading`, `body-strong`, `caption`) | PASS |
| Payments | Find & fix any payment | Search, Filter icon button, Day-grouped list | 4 | PASS |
| Items | Understand habits | MonthPill, SegmentedControl, TaggedSpend, Search icon | 4 | PASS |
| Add payment | Log uncaptured payment | Close, Quick amounts, Paid via, `"Shop, items and notes ›"`, Keypad, Save | 4 | PASS |
| Tag sheet | What was it? | 3 chips + More, Split, Paid for someone (1-tap commit + 5 s Undo) | 4 | PASS |
| Payment detail | Review/correct one payment | Overflow, Amount/subtitle, Items, Details, Edit | 4 | PASS |
| Settings | Control the app | ≤ 7 grouped sections, no diagnostics at top level | 4 | PASS |

## 5. Where Did X Go

- `Daily avg` → Recap `RecapStats` tile
- `Refunds note` → Recap `RecapStats`
- `Paid with` duplicate row → `PaymentDetail` subtitle beneath hero amount
- `Status: Tagged` duplicate row → `PaymentDetail` pill beneath hero amount
- `Top UPI app: Other` / `Owed to me: ₹0` / `November ₹0` → Hidden when empty/zero (`7d25646`)
- `Owed to you` → Renamed everywhere to **`Owed to me`**

## 6. Device Capture Status

- Verified in code at `d2b5e1d` + `fix/declutter-v2`.
- 200% font & TalkBack sweep: `NEEDS DEVICE` after installing combined `fix/motion-smoothness` release APK.
