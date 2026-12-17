# Kharcha UI audit — Step 5 system pass

Scope: current React Native + Expo UI only. No database, capture, feature-flag, or financial behavior changes. The repository's Expo app is the target; the root Next.js prototype is a separate product.

## Existing screen inventory

| Surface | User goal / primary action | Existing states and observations |
| --- | --- | --- |
| Splash / app startup | Open the local app safely | Expo splash waits for fonts and encrypted DB; loading skeleton and encryption/key failure screens exist. |
| Welcome | Understand Kharcha, privacy, and optional lock | Three swipeable steps, Back/Skip, restore shortcut, and no permission prompt during onboarding. |
| Home | See this month's spend and pending tasks | MoneyCard, To Tag, top category/item, conditional Owed to me, recent rows; empty Home and dismissible notices exist. |
| Payments | Find or fix a payment | Search, All/To tag segment, month selector, advanced filter sheet, FlashList day groups, swipe Owed/Delete, no-payments/no-results states. |
| Items | Understand item/category habits | Items/Categories in beta; Shops/Apps remain feature-gated. Five-tag threshold and empty/locked preview are present. |
| Item detail | Inspect item totals and history | Monthly total, six-month trend, shop prices, and feature-gated goals. |
| Add/Edit payment | Record or change a payment | Amount keypad, quick amounts, shop suggestions, item chips, split tree, UPI app/date/note, validation and slow-save feedback. |
| Tag sheet | Add item detail in one tap | Three suggested item chips plus More; credit choices, split/owed actions and undo/auto-tag feedback. |
| Payment detail / Owed / split | Inspect a payment or assign who owes what | Shared detail sheet, item tree, settlement actions and live balance validation. |
| Capture / Unrecognised | Enable local capture or repair an unreadable bank message | Permission-denied explanations, capture status, import progress, unrecognised list and manual fallback. |
| Settings / Backup | Control privacy, capture, lock and local files | Grouped settings, theme, lock, capture, prompts, data, export, backup/restore, update and delete states. |
| Monthly recap | Review a period summary | Route exists but remains outside the beta feature set; do not surface it until the feature is enabled. |

## Findings and changes in this pass

1. **Medium — Navigation did not match the current Kharcha UI language.** The beta tab bar was an edge-to-edge raised strip with a docked plus and labels on every destination. Replaced it with a floating neem pill, equal Home/Payments/Items tabs, lime active icon circle, active-only label, and a separate centered 56 dp Add FAB. The FAB stays an action, not a fourth tab; it is hidden for pushed screens, open payment sheets, month-picker sheets, and keyboard focus.
2. **Medium — Month selectors had three separate implementations and inconsistent heights.** Added shared `MonthPill` and used it on Home, Payments and Items; its effective target is 48 dp and its tone follows hero/neutral/selected context.
3. **Medium — Common icon-only actions used varying 40–44 dp boxes.** Added shared `IconButton` (48 dp, labelled, pressed feedback) and migrated dismiss, back, reset, quantity, picker-clear and receipt-line controls where applicable.
4. **Low — Repeated low-friction controls needed shared feedback.** Added the official React Native Reusables `Button` and `Text` foundations, then kept Kharcha's token-aware `Button`/`Text` API as wrappers so existing screen variants remain intact. The floating FAB uses RNR Button; active-tab feedback uses the existing Reanimated 4 setup and respects Reduce Motion. No runtime package was added.

## UI system and states

- The existing shared layer already provides Button, Chip, SegmentedControl, RowLink, ListGroup, Card, Section, Money, bottom-sheet, Empty, Skeleton and Undo snackbar patterns. This pass reuses those components rather than introducing parallel equivalents.
- Colors, typography and radii continue to come from `DESIGN.md`, `DESIGN_RULES.md`, `src/global.css` and `tailwind.config.js`.
- Beta feature flags remain unchanged: notification capture, receipt OCR, goals, monthly recap, and extended item/payment tabs are not enabled by this UI pass.
- The UI-specific dependency check passes with the current lockfile. `expo-doctor` reports 19/20 checks and flags 11 Expo/RN package versions behind the SDK's expected patches/minors; versions were not upgraded in this UI-only scope because that would change native runtime dependencies.

## Verification and remaining device checks

- Final checks: `npm run typecheck` passed; `npm run lint` passed; Jest passed 55 suites / 291 tests. `git diff --check` passed.
- RNR's CLI added `src/components/ui/button.tsx` and `text.tsx` without changing runtime dependencies. Its optional doctor run was stopped at a prompt to install `tailwindcss-animate`; that package is not needed for this pass and was not installed.
- `expo-doctor` still reports 19/20 checks and 11 Expo/RN package versions behind expected SDK patches/minors; no native runtime upgrade was attempted.
- **NEEDS DEVICE:** `adb` is not available in this workspace. On V2511 or an Android emulator, verify floating-nav safe-area/gesture inset, 360 dp width, 200% font scaling, keyboard and sheet hiding, dark mode, reduced motion, and TalkBack focus order. The earlier beta.3 device checks predate this branch; do not claim the new navigation was device-tested.
