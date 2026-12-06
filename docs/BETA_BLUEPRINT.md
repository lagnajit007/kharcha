# Kharcha: Beta Implementation Blueprint

Prepared 5 Dec 2026 from the beta readiness audit, PRD v2, DESIGN.md and UX-PRINCIPLES.md. No code and no repository changes. The screen-level refinement pass is pending because the screens did not arrive with the audit (see section 15).

## 1. Executive product recommendation

**The smallest professionally credible beta is a manual-first, encrypted, local ledger that tells the truth about what it does not do yet.** Ship it when five things are true:

1. Splitting a payment can never destroy item detail.
2. Encrypted backup and restore is proven on a physical phone, on the signed release build, with synthetic data.
3. App lock throttles PIN guessing and says plainly what happens if the PIN is forgotten.
4. The release candidate is built by CI from a reviewed, mobile-only commit set, and its signer is verified.
5. The beta is honest: SMS capture is off, CSV export is off, backups omit capture history, and feedback has a real path.

Everything else (date ranges, a multi-person ledger, polish beyond the Home card) is not a blocker.

**A gap the audit does not name:** all device evidence came from a dev-flavoured QA install (LogBox banner, `__DEV__` gating). The release APK behaves differently (SMS disabled, no debugger banner, different bundle). So none of the runtime evidence describes what testers will actually install. Phase 6 QA must run on the signed release candidate, not the QA build.

## 2. Beta scope and explicit exclusions

Classes: **B** = beta blocker, **R** = beta requirement, **A** = acceptable limitation (disclosed), **F** = future roadmap.

| Capability | Class | Scope note |
| --- | --- | --- |
| Manual payment create, edit, delete | B | Full lifecycle proven on release APK |
| Categorisation and item tagging | B | Item lines survive every edit path |
| Home totals correct | B | IST month, transfers excluded, refunds, split shares |
| Local DB persistence and migrations | B | Includes update-over-old-install without data loss |
| Encrypted backup and restore | B | V2 export and restore, V1 import, wrong password, corruption |
| Splitting | B for the data-loss guard, R for the new model | See section 4 |
| Payments history and search | R | Existing filters stay |
| Items and insights | R | Existing month chips stay |
| App lock | R | Retry throttling and forgot-PIN disclosure |
| Theme selection | R | Fix nav-bar icon contrast |
| Feedback | R | Server-backed submission (section 8) |
| About | R | Dedicated screen, founder details pending |
| Release and update mechanism | B for candidate build and verification; A for in-app update check until a Release exists | Check must say 'No update published yet' honestly |
| SMS capture | A (off) | Remove every 'Allow SMS' entry point |
| CSV export | A (off) | When it returns, label it plaintext, not a backup |
| Cross-month refund policy | A | Document current behaviour |
| Arbitrary date range on Home, group ledger, cloud or scheduled backup, notification capture, OCR, analytics, widget, Hindi UI | F | Keep code and docs; do not surface |

**How to communicate SMS being off.** One quiet line, no permission prompt, no 'coming soon' button. Home empty state: 'Add your first payment. Automatic capture from bank SMS is not in this beta.' Settings: a disabled row 'Bank SMS capture. Not in this beta.' Onboarding: the privacy screen says 'Nothing is read from your phone. You add payments yourself.' Gate this on the same feature flag that gates capture so the copy and the capability cannot drift apart. Never ask for the permission.

## 3. Prioritised defect register

Verdicts challenge the audit's own priorities. Classes: **Defect** (wrong behaviour), **Decision** (product call), **Preference** (visual or taste).

### Audit P1

| ID | Finding | Type | Verdict | Dependencies and hidden risks |
| --- | --- | --- | --- | --- |
| D1 | Splitting an itemised payment deletes lines | Defect, confirmed | **P0 for beta.** Upgrade: silent loss of user data on a core path | The existing test asserts the loss, so it must be rewritten, not just the code. Already-split payments have lost their lines and cannot be recovered; do not pretend otherwise |
| D2 | Native backup and restore unproven | Defect risk | **Blocker, justified** | Jest mocks the AES module and DB tests use SQL.js, so zero coverage of the real path. Also test Argon2id memory and time on a low-RAM phone: a memory-hungry KDF can crash the app on a budget device |
| D3 | App-lock retry policy | Defect plus decision | **Downgrade to R, with a twist.** The PIN gates the UI, not the database (separate key), and clearing app data also deletes the data, so offline brute force is not the main threat. The real threat is a person holding your unlocked phone guessing 10,000 PINs | Throttle state must persist and survive app kill, or it can be reset by force-stopping. Raising PBKDF2 rounds is cheap and worthwhile but secondary |
| D4 | Mixed worktree (64 modified, 1 deleted, 172 untracked) | Process risk | **Blocker, but it is Phase 0 work, not a product fix** | Untracked entries may include env files, QA screenshots with transaction data, or key material. Scan before any commit |
| D5 | QA automation stale and unsafe | Defect in tooling | **Quarantine now, rewrite later.** The danger (`clearState`, wrong package) is a reason not to run them, not a reason to repair them before beta | A tiny manual smoke script on the QA package is enough for beta |

### Audit P2

| ID | Finding | Type | Verdict |
| --- | --- | --- | --- |
| D6 | Nav-bar icons low contrast under Light theme on Dark Android | Defect | R. Fix by setting nav-bar button style from the app's resolved theme, not the system's |
| D7 | `ImageBackground` deprecation, banner covers CTA | Defect (dev only) | Low for testers if the release build shows no banner. Fix the callsite anyway because it blocks QA on the dev build; verify absent on release |
| D8 | Home comparison bar meaning | Decision | R. Resolved by removing the bar (section 5) |
| D9 | SMS entry points in UI | Defect (copy and flag drift) | R. Resolved in section 2 |
| D10 | Cross-month refund semantics | Decision | A. Keep current (refund counts in the month it is recorded), document it. See also D17 |
| D11 | Period selection scope | Decision | Resolved in section 6 |
| D12 | Share-sheet feedback | Defect against requirement | R. Section 8 |
| D13 | Backup omits SMS history and logos; CSV is plaintext | Copy | R. Short, plain disclosure on the backup screen |
| D14 | Overlapping product and design docs | Process | R-light. Add one 'Beta scope' page and mark roadmap docs as roadmap. Do not delete any |

### Audit P3 and unconfirmed

Analytics, recap, scheduled and cloud backup, OCR and further polish stay deferred. The unconfirmed blank FAB is not a defect yet: add one explicit check in Phase 6 (open the app cold on the release APK, dismiss nothing, observe the FAB) and promote it only if it reproduces.

### Issues the audit did not raise

| ID | Issue | Why it matters | Class |
| --- | --- | --- | --- |
| D15 | Evidence came from a non-release build | Release behaviour is untested | B (Phase 6) |
| D16 | SQLCipher migrations untested on the real runtime | A failed migration on update is permanent data loss. Test beta-to-beta upgrade with a populated DB | B |
| D17 | Refund total clamped at zero silently | A refund-heavy month shows ₹0 and hides the credit | R. Show ₹0 with 'Refunds exceed spending' (section 5) |
| D18 | `allowBackup: false` means no Android auto-restore on a new phone | Phone change or loss equals data loss unless the user made a backup | R. Plain-language line in onboarding and Settings, plus a visible 'last backup' date |
| D19 | Signer fingerprint not pinned | A wrongly signed APK would be accepted by the workflow, and later updates fail to install over it | B |
| D20 | Keystore loss is unrecoverable | Losing the key blocks all updates for installed testers | B. Back up the keystore and passwords outside the repo and CI |
| D21 | Update check with no published Release | Testers see a broken-feeling 'check for updates'. Also confirm the repo is public, since a private repo needs auth | R |
| D22 | Screens may leak amounts in recent-apps preview | PRD A3 requires it hidden when locked; not verified | R. Verify secure-flag behaviour on device |
| D23 | Sensitive logging unaudited | A finance app must never log amounts or payee text | R. One grep pass plus release-build console stripping check |
| D24 | QA evidence folder holds screenshots with transaction data | Accidental commit or share exposes data | B. Exclude locally (`.git/info/exclude`), never commit, delete only when you decide to |
| D25 | No uninstall or clear-data warning | Uninstalling deletes the DB | A. One line in About and the backup screen |

## 4. Recommended expense-splitting model

**Principle:** the payment and its item lines describe what happened. A split describes who bears it. These are two layers, and the second must never edit the first.

### Model

- **Payment** (unchanged): original amount in paise.
- **Item lines** (unchanged by splitting): what was bought. Never deleted, scaled or re-written by a split.
- **Split allocation** (new, minimal): for a split payment store `own_share_paise` and the optional names of others. `owed_paise = amount − own_share_paise` is derived, not stored. A payment without a split has no allocation row or a null share, meaning own share equals the full amount.
- **Settlement:** `settled_paise` (0 up to owed), with optional settled date. Partial payback leaves the remainder owed.
- **Invariant (enforced in code and DB check where possible):** `0 ≤ own_share ≤ amount` and `own_share + owed = amount`. Item lines still sum to the full payment amount.

### What the numbers use

| Surface | Uses |
| --- | --- |
| Home total, category totals | Own share only |
| Payments list row | Full amount, with a quiet 'Your share ₹X' second line |
| Item insights | Item amounts × (own share ÷ amount), computed at read time with largest-remainder rounding so item shares sum exactly to own share. Never stored, so nothing is lost and edits are free |
| Owed to me | Sum of owed minus settled |

### Rounding and edits

- **Equal split of N people:** base = floor(amount ÷ N); leftover paise go to the user, one paise each, until exhausted. Deterministic and always sums.
- **Custom split:** user enters their own share; the remainder is shown live as 'Others ₹X'. Save is blocked if own share is outside 0 to amount.
- **Editing the payment amount:** if a split exists, ask for the new own share (default: keep the same ratio, rounded). Never leave a stale share.
- **Removing the split:** own share returns to full amount; item lines are untouched, so removal is lossless.
- **Removing a participant name:** names are labels only in beta; the owed amount does not change.
- **Refund linked to a split payment:** decision D17b, see section 13. Default recommendation: reduce own spend by refund × (own share ÷ amount).

### Beta versus a full ledger

**Recommend the simple model for beta.** It matches PRD v2 (groups are a non-goal; 'owed to me' only), needs about one nullable column plus a settled amount, and cannot double count because own spend and owed are always complementary. A per-person ledger (shares per participant, per-person settlement, item-to-person assignment) is roadmap; the layered design above does not block it, because a future participant table can sit under the same payment.

### Experience

After the amount and items are set, **Split** appears as a secondary row. It opens a sheet: 'Your share' as a large amount (hero style), a segmented control **Equal / Custom**, an 'Others owe ₹X' line, and an optional names field. For an itemised payment the sheet states 'Items stay as bought. Only your share changes.' Primary button: Save.

### Minimum implementation for beta

1. **Guard (do first, hours not days):** the split path must stop deleting lines. Either preserve them or block splitting of itemised payments with clear copy. Rewrite the test that currently expects the loss.
2. **Allocation fields** and read-time scaling as above, with a migration that is safe on a populated SQLCipher DB.
3. Existing already-split payments: keep as is, treat missing lines as untagged, do not guess.

## 5. Home spending card redesign

**Decision: remove the progress bar.** It has no meaningful denominator (previous month is not a target), it saturates at 100%, and it can be read as a budget. A budget bar returns only when goals exist, and then the denominator is the goal.

### Hierarchy (one standout, as per DESIGN.md)

1. Period label, caption size: 'Spent in December' (tappable, opens period sheet, with chevron).
2. **Total**, hero style, tabular, ₹ at 60% size.
3. Comparison line, body size, one line: '₹2,140 less than November'.
4. Optional second caption only when relevant: 'Includes ₹300 in refunds'.

Neem card on light; dark-mode card colour per DESIGN.md. No progress line, no chart, no status tag. The comparison is plain text with a small arrow icon, **same colour for up and down** (spending more is not an error). Show the percentage only when last month is at least ₹500; below that it exaggerates.

### States

| State | Total | Comparison line |
| --- | --- | --- |
| Current month, no spending | ₹0 | 'Nothing spent yet this month' |
| Previous month zero, current positive | Amount | 'No spending in November' (no percent) |
| Both zero | ₹0 | Hide the line entirely |
| Higher than last month | Amount | '₹X more than November' |
| Lower | Amount | '₹X less than November' |
| Same | Amount | 'Same as November' |
| No previous-month data (first month on Kharcha) | Amount | 'First month on Kharcha' |
| Refunds exceed spend | ₹0 | 'Refunds exceed spending' plus the refund caption |
| Past month selected | Amount | Compares to the month before it, same copy |

### Small screens and themes

- At 360 dp and 200% font: total uses fit-to-width with a floor size, never truncates digits; comparison wraps to two lines; card grows in height.
- Light and Dark use the same structure; only token values change. Text on the neem card is white; contrast at least 4.5:1 checked in both modes.
- Screen reader: reads 'Spent in December, forty-two thousand rupees, two thousand one hundred forty less than November'.

### Interaction

Tapping the amount opens Payments filtered to that period. Tapping the period label opens the period sheet. Left and right chevrons step one month. Numbers count up only on first Home load and never with reduced motion.

### Findings from the current Home screen

The 5 Dec build confirms the audit's Home findings and adds several the audit missed. Where this table conflicts with the state table above, this table wins.

| Observation | Type | Decision |
| --- | --- | --- |
| The Add button is a blank lime pill with no icon or label | Defect, beta blocker (N3) | Always render a plus icon and the label 'Add'. Choose one form: DESIGN.md specifies a 56 dp circle in the nav bar's centre slot, but the build uses a floating pill at the right. Pick one and remove the other. Give it an accessibility label |
| Progress line is full because November is zero | Defect | Remove, as already decided |
| Pill reads 'Nothing in November (full month)' | Defect plus preference | Replace with one plain caption line (copy rules below) |
| Card compares 5 days of December with all of November | Logic defect | Current month compares like for like: spending so far against November's total up to the same day. Past months compare full months. Needs a previous-month total capped at the same IST day of month |
| 'Team ₹30' shows in both the To-tag card and Recent | Decision | Recent excludes payments already shown in the To-tag card. If nothing is left, hide Recent |
| 'Swipe right to tag, left to skip, or tap to choose' shows every visit | Preference | Show for the first three sessions or until the first swipe, then remove |
| Header holds logo, BETA pill, month pill and settings | Preference | Move BETA to a small neutral caption or to About. Show the year in the month pill only when it is not the current year |
| Amber dot on the settings icon has no visible reason | Decision | Every dot needs a matching line inside Settings (for example 'No backup yet'), or remove it |
| 'Tap to tag' renders grey; DESIGN.md says haldi | Spec conflict | DESIGN.md forbids haldi as text but also asks for haldi 'Tap to tag'. Resolve it: haldi text only on dark surfaces, haldi dot on light ones; update DESIGN.md so both rules agree |
| Dark edge visible at the top right; faint vertical line at the left of the To-tag row | Unconfirmed | Check on the device: possible horizontal overflow or a stray border. Close in Phase 6 |
| Grey caption text on the brown To-tag card | Unconfirmed | Measure contrast in both themes; target 4.5:1 |

### Comparison copy (current month)

| Situation | Caption under the total |
| --- | --- |
| Nothing spent by the same day last month | 'Nothing spent by 5 Nov last month' |
| Higher | '₹X more than by 5 Nov' |
| Lower | '₹X less than by 5 Nov' |
| Equal | 'Same as by 5 Nov' |
| Past month selected | '₹X more than November' (full months, as in the state table) |

The label above the total reads 'Spent in December so far' for the current month and 'Spent in November' for a past one. The word 'full month' never appears.

### Codex task H-1: Home card and list clean-up

- **Scope:** replace the progress line and pill with the plain caption; implement the like-for-like previous-month total; always render the Add button's icon and label; remove the duplicate row from Recent; show the swipe hint only for the first sessions; tidy the header (BETA, year rule); give the settings dot a visible reason or remove it.
- **Out of scope:** the period sheet (Phase 4), the split model, any other screen, new colours or fonts.
- **Likely files:** Home screen and money card component, the summary query in `repo.ts`, the date helpers, the Add button component, the shared transaction row.
- **Tests first:** unit tests for the capped previous-month total (day 31 into a 30-day month, 29 Feb, first day of month, IST midnight boundaries); caption copy for all nine states; Recent excludes payments shown in the To-tag card.
- **Done when:** criteria H1 to H15 pass, typecheck, lint and Jest pass, and a screenshot at 360 dp in Light and Dark shows the Add button's icon and label.

## 6. Period-selection experience

**Recommendation: one global month, shared by Home, Payments and Items.** A single `Period` value `{kind: month, start, end}` computed once from the existing IST helpers and passed to the repository as a start and end range. Every screen reads that one value, so there is one filter system.

- **Home:** month picker and chevrons set the global period.
- **Items:** follows the global month; its month chips become the same control (no separate state).
- **Payments:** follows the global month by default. Its existing presets and advanced filters stay but are expressed as the same `Period` type (preset equals a range). A visible chip shows 'Custom range' when it differs from the global month, with a one-tap 'Back to December'.
- **Cold start:** reset to the current IST month. Within a session the selection persists across tabs.

### Sheet (branded bottom sheet, 28 dp top radius)

| Part | Behaviour |
| --- | --- |
| Header | 'Choose month' and a text button 'This month' (reset) |
| Year stepper | Left and right arrows; future years disabled |
| Month grid | 4 × 3 pills; selected = lime fill with neem text; future months disabled; months with no data are normal but subtle |
| Apply and Cancel | **Month: tap applies and closes instantly** (one tap beats one form). Apply and Cancel exist only for the range mode below |
| Range mode | Deferred. If added, a second segment 'Range' with two date fields and Apply and Cancel |

**Beta cut:** month only. Arbitrary range remains in Payments (existing presets) and is not offered on Home or Items.

**Technical care:** month boundaries are IST midnight to IST midnight; test 1 Jan, 29 Feb, 31 Dec 23:59, and a payment at 00:00:00 on the 1st. Repository query architecture stays; only the argument type unifies. Do not add a second date-filter function.

## 7. Design system specification

DESIGN.md is the single source of truth. The audit shows `DESIGN.md`, `DESIGN_RULES.md`, `UX-PRINCIPLES.md` and a screen spec overlapping. Make DESIGN.md authoritative for visual tokens, UX-PRINCIPLES.md for behaviour, and mark the others as superseded or merge their unique rules in. Do not delete them.

| Area | Specification |
| --- | --- |
| Colour tokens (semantic, both themes) | canvas, surface, surface-muted, border, text, text-muted, text-faint, plus brand lime, neem, haldi, sindoor, credit. Components reference semantic names only; raw hex is a lint failure |
| Typography | Inter 500/600/700/800; hero 44, title 28, heading 20, body 16, label 14, caption 12; tabular numerals on every amount |
| Spacing | 4-pt scale, 20 dp screen padding, 12 dp between cards |
| Radii | Chips and buttons pill, cards 20, sheets 28, inputs 14, tiles 12 |
| Card hierarchy | Level 1: neem money card (one per screen). Level 2: white surface card with 1 px border. No third level; no shadows except sheets and FAB |
| Buttons | One primary per screen (lime, 52 dp); secondary outline; tertiary text; destructive sindoor |
| Switch | **Branded**: 48 dp target, lime track on, neutral off, thumb neem; one shared component |
| Segmented control | **Branded**: pill track, lime selected segment, neem text; used for Equal/Custom and theme choice |
| Inputs | surface-muted fill, radius 14, neem border on focus, numeric keypad for amounts |
| Chips and filters | 40 dp tall, 8 dp gaps; selected lime, suggested lime-soft, idle surface-muted; 3 visible filters plus 'Filters' |
| Bottom sheets | One branded sheet component for tag, split, period, more-items; swipe down closes |
| Dialogs | Branded confirm for destructive actions (delete all, replace restore); undo snackbar for everything reversible |
| States | Empty: heading, one line, one action. Loading: skeleton after 400 ms. Error: what happened plus what to do. Success: snackbar with undo, 4 s |
| Icons | lucide, 1.75 stroke, always with a label where meaning matters |
| Motion | 120 ms press, 200 ms toggles, 280 ms sheets; reduced motion means fades only |
| Targets and a11y | Minimum 48 dp; 4.5:1 text contrast; TalkBack labels on chips, charts and amounts; layouts work at 200% font and 360 dp |

**Stay native:** system share sheet, permission dialogs, biometric prompt, keyboard, status and navigation bar frame, system back behaviour, and the OS date picker if range mode arrives. **Branded:** switches, segmented controls, chips, bottom sheets, buttons, inputs, confirm dialogs, snackbars. The goal is one visual language, not custom rendering of every OS control.

**Nav-bar rule (D6):** the navigation-bar button style follows the resolved in-app theme, re-applied on theme change and on system theme change when preference is System.

## 7a. Voice and copywriting system

**Kharcha sounds like a calm friend with a notebook: plain, specific and brief.** Every string either states a fact or names the next step; anything else is cut. This section extends the voice rules in DESIGN.md and UX-PRINCIPLES.md and feeds Phase 3 (copy pass) and Phase 5 (feedback and About).

### Four voice rules

1. **Say the fact, not the feeling.** '₹1,440 on cigarettes this month', never 'Great insights ready'.
2. **Short.** Buttons 1 to 3 words, titles up to 3 words, helper sentences up to 12 words, one idea per sentence.
3. **Use the user's words.** Payments, items, owed to me. Hinglish only for item names (chai, kirana, paan); the interface sentence stays plain English.
4. **Neutral about money.** No praise, no scolding, no urgency. Spending is normal. Exclamation marks only for a genuine milestone, and there are none in the beta.

### Tone by situation

| Situation | Tone | Example |
| --- | --- | --- |
| Routine action | Neutral, brief | 'Payment saved' |
| Money figures | Factual, no adjectives | '₹30 more than by 5 Nov' |
| Error | What happened plus what to do, no blame | 'Couldn't read this backup. Check the password and try again.' |
| Destructive action | Calm, states the consequence | 'This can't be undone.' |
| Privacy and security | Precise, no hype | 'Stored only on this phone. Encrypted.' |
| Empty state | What is missing plus one action | 'No payments in December yet' |

### The slop test: patterns to remove

| Pattern | Typical slop | Write instead |
| --- | --- | --- |
| Hype and filler | 'Seamlessly track your finances', 'Unlock insights' | 'See what each payment bought' |
| Cheerful punctuation | 'All caught up!' | 'Nothing to tag' |
| Fake-friendly errors | 'Oops! Something went wrong' | 'Couldn't save. Try again.' |
| Apologetic passive | 'We're sorry, an error has occurred' | 'Couldn't send. Try again.' |
| Adjective triplets | 'Fast, simple and secure' | Pick the one that is true and show it |
| Over-claims | 'Fully private', 'Bank-grade security', 'Never lose your data' | 'Stored only on this phone. Back up to keep it safe.' |
| Guilt or streaks | 'You overspent!' | '₹1,280 of ₹1,500 on cigarettes' |
| Empty filler | 'No data available' | 'No payments in December yet' |
| Vague buttons | 'OK', 'Submit', 'Yes', 'Click here' | Verb plus object: 'Save payment', 'Back up now' |
| Echo | Title 'Payments' over 'Your payments' | Delete the second line |
| Confirmation nagging | 'Are you sure?' | Name the action and consequence (below) |

**Banned words and phrases** (enforced by lint, section below): seamless, effortless, empower, unlock, leverage, supercharge, elevate, journey, delve, smart insights, powered by AI, tailored, 'Oops', 'Are you sure', 'Please note', 'Welcome back!', and any exclamation mark.

### Patterns by component

| Component | Pattern | Example |
| --- | --- | --- |
| Button | Verb plus object, sentence case, up to 3 words | 'Add payment', 'Delete' |
| Screen title | Plain noun | 'Payments' |
| Empty state | One heading, one muted line, one action | 'No payments in December yet' / 'Add payment' |
| Error | What happened plus what to do | 'Wrong password. Try again.' |
| Destructive confirm | Title is the action, body is the consequence, buttons name the action | 'Delete 24 payments?' / 'This can't be undone. Back up first.' / \[Delete\] \[Keep\] |
| Snackbar | Past-tense fact plus Undo | 'Payment deleted' \[Undo\] |
| Permission | Reason plus what is read | 'To suggest items, Kharcha reads the payment alerts you choose.' |
| Placeholder | An example, not an instruction | 'Chai, milk, metro' |
| Loading | Skeleton, no text | none |
| Numbers and dates | Indian grouping, short dates, correct plurals | '₹1,40,000', '5 Nov', '1 payment', '2 payments' |
| Accessibility label | Matches the visible text, amounts as words | 'Chai, suggested, double-tap to tag' |

### Worked rewrites for beta strings

| Surface | Copy |
| --- | --- |
| Home, to-tag hint (first sessions only) | 'Swipe right to tag.' |
| Home, empty month | 'Nothing spent yet this month' |
| Items, before 5 tagged payments | 'Tag 5 payments to see items here.' |
| SMS not available | 'Bank SMS capture is not in this beta. Add payments yourself for now.' |
| Backup screen | 'Backups include payments, items, shops and settings. They don't include SMS history or shop logos.' |
| Backup password | 'If you forget this password, the backup can't be opened. We can't reset it.' |
| Replace restore | 'This replaces 482 payments with 510 from the backup.' |
| App lock setup | 'If you forget your PIN, use your fingerprint. Without it, you'll need to restore a backup.' |
| PIN lockout | 'Too many tries. Try again in 5 minutes.' |
| Split sheet, itemised payment | 'Items stay as bought. Only your share changes.' |
| Refunds exceed spending | 'Refunds exceed spending' |
| Feedback sent | 'Thanks. We got it.' |
| Feedback offline | 'No connection. Your message is saved here. Try again when online.' |
| Update check | 'No update published yet.' or 'You're on the latest version, 1.0.0.' |
| Delete everything | 'Delete all data?' / 'This removes every payment and backup on this phone. It can't be undone.' / \[Delete all\] \[Keep\] |

### How to keep it clean

1. **One strings module**, keyed by screen, with no inline user-facing text in components. This also readies Hindi later, as UX-PRINCIPLES.md requires.
2. **Inventory first.** A read-only pass lists every user-facing string in a table: key, screen, current text, type (button, error, empty, and so on). You edit that table, not the code.
3. **Rewrite against the rules above**, then read every string aloud and ask whether a friend would say it.
4. **Lint in CI** for the banned words, any exclamation mark, 'Oops', 'Are you sure', button labels over 3 words, and Title Case buttons.
5. **Voice sample.** Keep 10 approved strings in the repo (for example `docs/VOICE.md`) and paste them into every AI prompt that writes copy, so generated text matches instead of drifting to generic phrasing.
6. **Any AI-drafted string** goes through the slop test before merge.
7. **No placeholder text ships.** Founder-owned lines (About note, support contact) are removed or filled.

**Voice brief to paste into Codex or Claude tasks:** 'Write for Kharcha, a private UPI expense app. Plain, specific, brief, warm but not cheerful. State facts and next steps. No exclamation marks, hype words, apologies or Are-you-sure dialogs. Buttons: verb plus object, up to 3 words. Errors: what happened, what to do. Use the user's words: payments, items, owed to me.'

### Codex task C-1: String inventory and copy pass

- **Scope:** (1) read-only inventory of every user-facing string into `docs/COPY_INVENTORY.md`; (2) after your edits, move strings into one module; (3) add the lint rule.
- **Out of scope:** layout changes, new screens, translation.
- **Done when:** criteria C1 to C7 pass and typecheck, lint and Jest are green.

## 8. Feedback and About architecture

### Feedback journey

Settings > Send feedback. Single screen.

| Field | Rule |
| --- | --- |
| Category | Required. Bug, Wrong number, Idea, Other (segmented or chips) |
| Subject | Required, 3 to 80 characters |
| Message | Required, up to 1,000 characters, counter shown |
| Steps to reproduce | Optional, shown only for Bug and Wrong number |
| Contact | Optional email or phone; helper text 'Only used to reply to you' |
| Metadata (shown to user before sending) | App version, build number, Android version, device model. Nothing else |

**Never sent:** transactions, amounts, shops, SMS, backups, keys, database contents, or a screenshot unless the user attaches one deliberately (deferred).

**States:** idle, sending (button disabled with spinner), success ('Thanks. We got it.' only after the server confirms), validation error (inline), offline ('No connection. Your message is saved here. Try again when online'), server error ('Couldn't send. Try again, or share by email' with the existing share-sheet path as fallback). The draft is kept locally until success. No silent background retry, so every network call stays user-initiated and the privacy promise holds.

### Backend (owner-controlled, no credentials in the app)

- A small serverless endpoint (you already use Vercel). The Google service-account credential lives only in server environment variables.
- Appends a row to a private Google Sheet: timestamp, install ID, category, subject, message, steps, contact, version, build, Android version, device model, status.
- **Validation:** schema check, length caps, strip control characters, reject unknown fields, escape leading `=`, `+`, `-`, `@` in cells (spreadsheet formula injection).
- **Duplicate prevention:** client generates a submission ID per attempt; server stores recent IDs and ignores repeats, so a double tap or retry creates one row.
- **Abuse prevention:** per-IP and per-install rate limit (for example 5 per hour), payload size cap, and optional shared-secret header. Note that anything inside the APK is not secret, so rate limiting and validation are the real controls.
- **Privacy:** the random install ID is not linked to anything else; document retention and a delete-on-request path in the privacy page; add this endpoint to the privacy page's list of network uses (it is currently update check only).

### About Kharcha screen (dedicated, one level inside Settings)

1. Header: app mark and 'Kharcha', version and build.
2. **Why Kharcha exists:** one line, 'Shows what your UPI payments actually bought.'
3. **From the founder:** short note. **Founder input required.**
4. **Your data:** 'Stored only on this phone, encrypted. Backups are encrypted files you control. Uninstalling the app deletes your data unless you made a backup.' Plus the backup limits (no capture history, no logos).
5. What is in this beta and what is not (SMS capture off, CSV off).
6. Send feedback (primary row).
7. Support contact. **Founder input required.**
8. Licences and links (privacy page, source link if public).

Do not invent a biography, handle or email. Mark every unfilled field visibly in the build checklist.

## 9. Security, backup and reliability plan

### Genuine beta requirements

| Area | Plan | Evidence |
| --- | --- | --- |
| SQLCipher verification | On the release APK, confirm the DB file cannot be read by a plain SQLite open (pull file from a rooted or emulator copy of synthetic data); confirm the key is in SecureStore and the DB opens after reboot | Screenshot plus note |
| Backup V2 export, restore | Synthetic dataset covering payments, item lines, splits, refunds, transfers, shops with aliases, accounts, goals; export, wipe app data, restore, compare record counts and totals to a checksum recorded before export | Count and total table |
| V1 import | Use a synthetic V1 fixture; import into empty and populated DB | Pass or fail log |
| Wrong password | Clear message, no mutation, no crash, attempts not throttled in beta | Device run |
| Corrupted, truncated, unknown-version file | Each yields a plain error and zero mutation | Device run |
| Replace restore | Shows 'This replaces N payments with M' and needs confirmation; atomic | Device run |
| Merge restore | De-duplicates by UPI ref then amount and time; run twice and confirm second run adds nothing | Device run |
| Transaction rollback | Kill the app mid-restore on device; reopen; DB is either fully old or fully new | Device run |
| Argon2id on a low-end phone | Measure time and memory on the lowest-spec test phone available; set a time ceiling and a parameter set that does not crash. Record parameters in the backup header | Timing log |
| App-lock throttle | First 5 wrong tries free; then 30 s, 1 min, 5 min, 15 min cap. Counter persisted and survives force-stop; use elapsed-realtime, not wall clock, so changing the clock does not reset it. Biometric path is not blocked by PIN lockout | Device run |
| Forgot PIN | No reset that bypasses encryption (PRD C22): biometric, else restore from backup. Say this on the PIN setup screen before it is set | Copy review |
| DB key and PIN separation | Confirm PIN is never used to derive the DB key; documentation states the PIN is a UI gate | Code review note |
| Sensitive logging | Grep for console calls that touch amounts, payees or raw text; confirm the release bundle strips console output | Grep result |
| Recents preview | When locked, recent-apps thumbnail shows no amounts | Device check |
| Data minimisation | Only the feedback endpoint (user-initiated) and update check use the network; confirm in a proxy or airplane-mode test | Test note |

### Can wait

PBKDF2 round increase (do it together with throttle only if cheap and unlockable in under 300 ms on the low-end phone), scheduled backup, cloud backup, backup of capture history, key rotation, crash reporting.

### Communication of limits

Backup screen states: 'Backups include payments, items, shops and settings. They do not include SMS history or shop logos.' And: 'If you forget the backup password, the file cannot be opened.' Show 'Last backup' date and a 14-day reminder.

## 10. Repository and release strategy

Principle: **nothing is deleted, reset or cleaned. The dirty tree is evidence; the release candidate is built elsewhere.**

### Safe isolation steps

1. **Freeze and snapshot.** Make a full filesystem copy of the project folder (including untracked files and `.git`) to a location outside it. Record `git status --porcelain` to a manifest file. Do not run `git clean`, `git reset`, `git checkout .` or `git stash` on this tree.
2. **Scan before any commit.** Search the untracked set for env files, keystores, tokens and any file with real transaction data. Anything found stays out of git.
3. **Classify every entry** (spreadsheet: path, status, bucket, owner decision):

| Bucket | Contents | Action |
| --- | --- | --- |
| A. Mobile beta | Changes under the mobile app needed for beta | Candidate for the release branch |
| B. Mobile docs | Architecture, PRD, UX spec, release guide | Include if accurate to beta, otherwise preserve on a docs branch |
| C. Roadmap and prototypes | Future architecture, preservation prototype, web changes | Preserve on a separate branch or leave untracked; never delete |
| D. QA evidence | Screenshots, UI XML dumps, device logs | Exclude locally via `.git/info/exclude`; treat as sensitive; never share |
| E. Release workflow | Candidate workflow and guide | Review separately (see below) |
| F. Obsolete or uncertain | Including the one deleted tracked file | Review individually; decide keep or remove one by one |

4. **Build the candidate in a second worktree.** Create a separate git worktree from the last known-good commit on a new branch (for example `beta/mobile-rc1`). Bring over bucket A and E files by explicit path, never `git add -A`. Commit in small reviewed groups: data layer, security, UI, release workflow. The original dirty tree is never modified.
5. **Review the diff** of the candidate branch against the last known-good commit with a fresh-context reviewer, scoped to mobile.

### Release workflow and signing

- The workflow lives on the default branch and runs by dispatch. Confirm it checks out the exact commit under test and prints that SHA.
- **Pin the signer.** Record the release certificate SHA-256 fingerprint once (from your own keystore), store it as a CI variable, and make the workflow fail if the built APK's signer differs. This closes D19.
- Keystore and passwords: keep an offline backup outside the repo and CI (D20). Secrets stay named only in the workflow, as already designed.
- Verify every candidate: package name equals the production package, version name and code are as expected and higher than any previous, `apksigner verify --print-certs` matches the pin, SHA-256 of the APK recorded.
- **Reproducibility target:** reproducible *process*, not bit-identical output. Same commit, same lockfile, same Node and Java versions, signer verified, hashes logged. State this honestly in the release guide.
- Install-over test: install the previous candidate, add synthetic data, install the new one over it, confirm data intact.

### Publication stays separate

1. **Repository publication** (whether the source repo is public) is its own decision, taken after bucket scanning is complete.
2. **GitHub Release publication** (the APK that the in-app check reads) happens only after Phase 6 passes. Use a pre-release flag for the first beta if you want a clear label. Tag convention: `v1.0.0-beta.N`. If the repo is private, the update check cannot read it; decide before beta (D21).

## 11. Phased implementation roadmap

Each phase leaves the app shippable to a developer. Phases 1 and 2 may overlap after Phase 0 is done.

### Phase 0: Scope, baseline and change isolation

- **Objective:** know exactly what is in the candidate; protect everything else.
- **Deliverables:** snapshot copy, status manifest, secret scan result, classified inventory, candidate branch in a second worktree, written 'Beta scope' page (section 2).
- **Depends on:** nothing.
- **Files:** none in product code; docs and repo config only.
- **Acceptance:** every one of the 237 entries has a bucket; no secrets or QA evidence staged; candidate branch builds in CI from a clean checkout.
- **Regression tests:** run the existing 23 Jest files plus typecheck and lint on the candidate branch, to establish the first real pass or fail baseline (the audit ran none).
- **Device:** none yet.
- **Risks:** hidden coupling between mobile and root web changes; mitigation: bring over by path and build to find missing pieces.
- **Must not change:** the original tree, roadmap docs, QA evidence files.

### Phase 1: Data integrity and financial correctness

- **Objective:** no operation can lose or double count data.
- **Deliverables:** (1a) split guard and rewritten regression test; (1b) allocation model and read-time item scaling; (1c) refund-on-split rule; (1d) clamp fix on Home total; (1e) SQLCipher migration test on the real runtime path.
- **Depends on:** Phase 0 baseline.
- **Files (identifiable):** `apps/mobile/src/db/repo.ts`, `repo.test.ts`, schema and migrations, Home summary query, payment form and split UI.
- **Acceptance:** criteria F1 to F8, S1 to S9, R1 to R4 in section 12.
- **Regression:** property-style tests over random amounts and N for the split invariant; existing largest-remainder tests must still pass.
- **Device:** on the QA package with synthetic data, split an itemised payment and confirm lines intact; upgrade over a populated DB.
- **Risks:** migration on populated encrypted DB; take an export before upgrade tests.
- **Must not change:** integer-paise storage, IST month calculation, transfer exclusion, existing item-line proportional allocation.

### Phase 2: Security, backup and restore reliability

- **Objective:** recovery is proven, lock is defensible.
- **Deliverables:** device test matrix from section 9; lock throttle with persisted state; forgot-PIN copy; optional PBKDF2 upgrade; logging and recents checks.
- **Depends on:** Phase 0; Phase 1 data model finalised before backup fixtures are built (backup must include split fields).
- **Files:** backup and crypto modules, app-lock provider and setup screens, backup screen copy.
- **Acceptance:** B1 to B12, L1 to L6.
- **Regression:** existing crypto and restore tests stay; add a native-path test checklist (manual) since Jest mocks AES.
- **Device:** all of section 9, on release APK where possible.
- **Risks:** Argon2 memory on low-end phones; mitigate by parameter ceiling.
- **Must not change:** backup file format versions already issued (V1 import must keep working), SecureStore key handling.

### Phase 3: UX architecture and design system consistency

- **Objective:** one set of tokens and components.
- **Deliverables:** consolidated tokens, branded switch and segmented control, one bottom-sheet component, nav-bar theme fix, SMS entry-point removal, `ImageBackground` fix, copy pass on every beta-visible string, lint rule against raw hex and stray console calls.
- **Depends on:** Phase 0.
- **Files:** theme and token files, shared UI primitives, Settings, onboarding, Home empty states.
- **Acceptance:** U1 to U8.
- **Regression:** existing UI primitive and theme tests; screenshot comparison at 360 dp and 412 dp in both themes.
- **Device:** Light, Dark, System on Android Dark and Light; 200% font.
- **Risks:** restyling touching behaviour; mitigate by changing tokens first, components second.
- **Must not change:** feature flags, data layer, route structure.

### Phase 4: Home, period selection and core screens

- **Objective:** Home answers 'where did my money go' in one glance; one period model.
- **Deliverables:** new Home card, global period store and sheet, Payments and Items wired to it, empty and populated states, refund caption.
- **Depends on:** Phase 1 (totals), Phase 3 (components).
- **Files:** Home screen and card, period module, Payments filter bar, Items month chips, date helpers.
- **Acceptance:** H1 to H10, P1 to P8.
- **Regression:** seeded fixture totals exact; IST boundary tests.
- **Device:** period change across all three tabs; cold start resets to current month.
- **Risks:** double filtering systems; review that Payments presets map to the same type.
- **Must not change:** repository query signatures beyond the unified range argument.

### Phase 5: Feedback, About and release interactions

- **Objective:** testers can report problems; the app describes itself honestly.
- **Deliverables:** feedback screen and endpoint, About screen, backup-screen disclosures, honest update-check messaging, privacy page update.
- **Depends on:** Phase 3 components; founder content; endpoint deployed.
- **Files:** Settings, new Feedback and About routes, privacy copy, serverless function (separate small project).
- **Acceptance:** K1 to K8, A1 to A3.
- **Regression:** form validation unit tests.
- **Device:** offline, airplane toggle mid-send, double tap, success path with row visible in the Sheet.
- **Risks:** endpoint abuse; rate limits.
- **Must not change:** no credentials in the app; no automatic data upload.

### Phase 6: Physical-device QA and beta release

- **Objective:** prove the thing testers will install.
- **Deliverables:** signed release candidate from CI, signer verified, full QA on the release APK across at least two phones (one budget, one flagship) including a low-RAM device, install-over test, tester onboarding note, pre-release GitHub Release.
- **Depends on:** Phases 1 to 5.
- **Acceptance:** all criteria in section 12, with evidence saved outside the repo.
- **Regression:** full Jest, typecheck, lint, doctor in CI on the exact commit.
- **Device:** manual script in section 12 on the release APK only.
- **Risks:** discovering release-only behaviour late; mitigate by building a release APK at the end of Phase 0 and smoke-testing it early.
- **Must not change:** after the candidate is verified, nothing; any change means a new candidate and a rerun of affected checks.

**Suggested sequencing tweak:** build and smoke-test a signed release APK as soon as Phase 0 ends, so release-only problems surface in week one.

## 12. Strict acceptance criteria

### Financial calculations

- **F1** Home total for a seeded month equals the fixture total exactly, to the paisa.
- **F2** Transfers are excluded from every total (Home, categories, items).
- **F3** A month starting at 00:00:00 IST on the 1st includes a payment at that instant and excludes 23:59:59 of the previous day.
- **F4** Debits are stored as integer paise; no floating-point values appear in schema or queries.
- **F5** A refund recorded in a month reduces that month's own spend by exactly its amount (or by the own-share ratio on a split payment).
- **F6** When refunds exceed spend, Home shows ₹0 and the caption 'Refunds exceed spending'.
- **F7** Sum of category totals equals Home total for the same period.
- **F8** Sum of item lines for any payment equals its amount.

### Expense splitting

- **S1** Splitting an itemised payment leaves every item line and amount unchanged.
- **S2** For random amounts and N from 2 to 9, equal-split shares always sum to the amount and differ by at most 1 paisa.
- **S3** Leftover paise go to the user deterministically.
- **S4** Custom own share outside 0 to amount cannot be saved.
- **S5** Own spend plus owed equals payment amount in every state.
- **S6** Removing a split restores own spend to the full amount with no line changes.
- **S7** Editing a split payment's amount forces a share confirmation; no stale share is stored.
- **S8** Item insights for a split payment sum to own share exactly.
- **S9** Partial settlement leaves owed minus settled, never negative.

### Payment and item relationships

- **R1** Deleting a payment deletes its lines and allocation, and nothing else.
- **R2** Renaming or merging an item keeps history on all payments.
- **R3** Renaming a shop updates all past payments.
- **R4** No operation reduces the count of item lines except an explicit user delete of that line or payment.

### Data persistence and migrations

- **D1** Data survives force-stop, reboot and update-over-install of the next candidate.
- **D2** A migration on a populated SQLCipher DB completes without data change in untouched tables (counts and totals equal before and after).
- **D3** A copied DB file cannot be opened by a plain SQLite reader.

### Backup and restore

- **B1** Export then restore on a wiped app reproduces record counts and totals recorded before export.
- **B2** V1 fixture imports successfully.
- **B3** Wrong password shows a plain error, and the DB is unchanged.
- **B4** Truncated, corrupted and unknown-version files show plain errors, and the DB is unchanged.
- **B5** Replace shows counts and requires confirmation.
- **B6** Merge run twice adds zero records the second time.
- **B7** App killed mid-restore leaves the DB entirely old or entirely new.
- **B8** Backup export succeeds within the measured time ceiling on the lowest-spec phone with no crash.
- **B9** Backup screen states exclusions and the forgotten-password consequence.
- **B10** Split fields and settled amounts round-trip.
- **B11** 'Last backup' date updates after export.
- **B12** Backup file is not readable as plain text.

### App lock

- **L1** Five wrong PINs trigger a delay; the delay grows and caps at 15 minutes.
- **L2** Throttle state survives force-stop and cannot be reset by changing the device clock.
- **L3** Biometric unlock works during PIN lockout.
- **L4** Recents preview shows no amounts while locked.
- **L5** PIN setup states what happens if the PIN is forgotten.
- **L6** PIN is not used to derive the DB key.

### Theme

- **U1** System, Light and Dark each persist across restart.
- **U2** Nav-bar icons meet 3:1 contrast against the bar in every combination of app theme and Android theme.
- **U3** All text meets 4.5:1 in both themes.
- **U4** No raw hex colours remain in components (lint passes).
- **U5** All targets at least 48 dp.
- **U6** Layouts hold at 360 dp and 200% font without truncated amounts.
- **U7** Reduced motion removes count-ups and slides.
- **U8** No dev banner or deprecation overlay appears on the release APK.

### Navigation and interactions

- **N1** System back works on every screen; sheets close by swipe down.
- **N2** Every destructive action has undo or a branded confirm.
- **N3** The FAB renders icon and label on cold start (the unconfirmed anomaly is checked and closed).
- **N4** No SMS permission prompt appears anywhere in the release build.

### Empty and populated states

- **E1** Fresh install: Home, Payments and Items each show the designed empty state with exactly one action.
- **E2** Items tab distinguishes 'no payments' from 'payments but none tagged'.
- **E3** Search with no results shows its own state.
- **E4** Home covers every row in the section 5 state table.
- **E5** Lists with 500 synthetic payments scroll without dropped content.

### Period selection

- **P1** Choosing a month updates Home, Payments and Items together.
- **P2** Cold start resets to the current month.
- **P3** Future months are disabled.
- **P4** 'This month' resets in one tap.
- **P5** Chevrons step exactly one month and stop at the earliest month with data or the install month.
- **P6** Payments shows a visible 'Custom range' chip when its filter differs from the global month.
- **P7** One repository range argument serves all three screens (no second date-filter function).
- **P8** IST boundary tests from F3 pass through the UI path too.

### Home card

- **H1** Total is the largest element; there is no progress bar.
- **H2** Comparison text matches the state table for each of the nine cases.
- **H3** No percentage is shown when last month is under ₹500.
- **H4** Up and down comparison use the same colour.
- **H5** Tap on amount opens Payments for that period.
- **H6** Screen reader reads the full sentence.
- **H7** Dark and Light both pass contrast.
- **H8** Count-up runs only on first load.
- **H9** The card does not move or flicker on period change.
- **H10** Layout holds at 360 dp, 200% font.

Added from the Home screen review:

- **H11** The Add button shows its icon and the label 'Add' on cold start, in both themes, and has an accessibility label.
- **H12** For the current month, the comparison uses the previous month's total up to the same IST day (capped at that month's last day); past months compare full months. The text 'full month' never appears.
- **H13** A payment shown in the To-tag card does not also appear in Recent; Recent is hidden when nothing remains.
- **H14** The swipe hint stops showing after three sessions or the first swipe.
- **H15** Every dot or badge on the header has a matching explanation inside the screen it opens.

### Feedback and About

- **K1** Submission with all required fields creates exactly one Sheet row.
- **K2** A double tap creates one row.
- **K3** Offline shows the saved-draft message and creates no row; retry online creates one row.
- **K4** Server 500 shows the failure message and keeps the draft.
- **K5** Sheet cell beginning with `=` is stored as text.
- **K6** Payload contains none of: amounts, shop names, SMS, backup data (inspect one request).
- **K7** More than the rate limit in an hour is rejected with a plain message.
- **K8** No credential appears in the APK (string search of the built bundle).
- **A1** About shows version and build matching the APK.
- **A2** No founder placeholder text ships; unfilled items are removed or filled.
- **A3** About states the backup limits and the uninstall warning.

### Release build and APK verification

- **V1** The candidate is built by the CI workflow from a recorded commit SHA on a clean checkout.
- **V2** Package name, version name and version code match the release record.
- **V3** `apksigner verify --print-certs` fingerprint equals the pinned value.
- **V4** SHA-256 of the APK is recorded in the release notes.
- **V5** The install-over test from the previous candidate keeps all data.
- **V6** Lint, typecheck, doctor and all Jest pass on that commit.
- **V7** The in-app update check reports honestly both with and without a published Release.
- **V8** Evidence artifacts exist outside the repository and contain no real financial data.

### Copy and voice

- **C1** No user-facing string appears inline in a component; all come from the strings module.
- **C2** Lint fails on any banned word, any exclamation mark, 'Oops' and 'Are you sure'.
- **C3** Every button label is 1 to 3 words, starts with a verb, and is in sentence case.
- **C4** Every error states what happened and what to do next.
- **C5** Every destructive confirm names the action in its title and its consequence in its body.
- **C6** Every empty state has one heading, one line and one action.
- **C7** The founder has read every string in the inventory and marked it approved; none are placeholders.
- **C8** TalkBack labels match visible text and read amounts as words.

## 13. Founder decisions and information still required

| # | Decision or input | Recommended default |
| --- | --- | --- |
| 1 | Founder note for About | Short, in your words |
| 2 | Support contact (email or form) | A dedicated address |
| 3 | Is the source repo public at beta? | Decide after bucket scan; affects update check |
| 4 | First Release pre-release or full? | Pre-release |
| 5 | Refund on split payments (D17b) | Reduce own spend by own-share ratio |
| 6 | Cross-month refund policy | Keep current; document |
| 7 | Keep lock in beta, or hide it until throttle ships? | Ship with throttle; hide if Phase 2 slips |
| 8 | Beta tester count and phones | 10 to 20 testers; include at least one budget phone |
| 9 | Feedback backend host and the Google account owning the Sheet | Vercel function plus a dedicated Google account |
| 10 | Retention period for feedback rows | 90 days |
| 11 | Keystore backup location | Offline, two copies |
| 12 | Hide or disable the SMS row in Settings | Disabled with 'Not in this beta' |
| 13 | Lowest-spec phone available for Argon2 and performance tests | Needed before Phase 2 closes |

## 14. Recommended first implementation tasks

**Task 0 (no code, today):** snapshot the project folder, write the `git status --porcelain` manifest, and run the secret and sensitive-data scan across the untracked set. Nothing else should start before this exists.

**Task 1 (first Codex task, in a clean second worktree): split data-loss guard.**

- Scope: stop the split path from deleting item lines in `repo.ts`; rewrite the `repo.test.ts` case that currently expects deletion so it asserts the lines are preserved; add a test that own share plus owed equals the amount.
- Out of scope: the full allocation model, UI changes, anything else.
- Done when: the rewritten test fails against the current code and passes after the change; typecheck, lint and the full Jest suite pass; a manual note records one device check on the QA package with synthetic data.

This is the smallest change that removes the only confirmed data-loss defect and gives the rest of the plan a trustworthy foundation.

## 15. Screen refinement pass (pending)

The screens you mentioned did not arrive with the audit. When they do, review them against sections 5 to 8, starting with Home, the split sheet, the period sheet, Settings, Feedback and About, and the Backup screen, and convert each into a Codex task with the acceptance criteria above.

## Final answer

**The smallest professionally credible Kharcha beta** is the manual-first, encrypted local app you already have, with: the split data-loss defect fixed; backup and restore proven on a real phone using the release build; a throttled app lock with honest forgot-PIN copy; a clear Home card without the progress bar; a single global month; a working feedback path and About screen; SMS and CSV honestly shown as not in this beta; and a candidate built from a reviewed mobile-only branch with its signer verified. **Before that release, exactly this must happen:** Phase 0 isolation, the split guard (Task 1), the data-model and migration tests, the backup and lock device matrix, the design and copy pass, the feedback endpoint, and a full QA run on the signed release APK with every criterion in section 12 passing.
