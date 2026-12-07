---
name: Kharcha UX/UI principles
version: 1.0
applies_with: DESIGN.md (visual system) and docs/PRD.md (scope)
audience: everyone who builds Kharcha screens, including Claude Code
---

# Kharcha — UX/UI Principles

**Goal:** tell people what their UPI money actually bought, with almost no effort.
**Brand mood:** friendly, calm, honest, quick (see DESIGN.md).
**Users:** broad Indian UPI users — students to parents, budget Android phones to flagships,
confident to first-time app users, English and Hinglish speakers.

Every screen and component must pass the five tests in section 1. Sections 2–9 turn them into rules.
Section 10 is a review checklist.

---

## 1. The five tests (apply to every element)

1. **Does it serve the goal?** If it doesn't help capture, tag, or understand spending, it doesn't ship.
2. **Can a first-time user do it without reading?** Labels + icons, no jargon, obvious next step.
3. **Is it the fewest taps possible?** Capture = 0 typing; tagging = 1 tap; answers = 1 screen.
4. **Does it work on a ₹8,000 phone, at 360 dp, with large font, in sunlight?**
5. **Would a user ever ask "why is this here?"** If yes, remove it or move it one level deeper.

---

## 2. Choice and density (Hick's law, Miller's law, progressive disclosure)

People decide faster with fewer options. Show the likely few, hide the rest one tap away.

### 2.1 Item chips — the "3 + More" rule

When tagging a payment, show **exactly 3 suggested item chips + 1 "More" chip**. Never more on the first view.

**How the 3 are chosen (in this order of weight):**

| Signal                                      | Example                                      | Weight   |
| ------------------------------------------- | -------------------------------------------- | -------- |
| Chosen before at this shop                  | Umbika Shahu → Cigarettes 9 times            | Highest  |
| Matches the amount at this shop             | ₹20 there is usually Cigarettes; ₹10 is Chai | High     |
| Time of day pattern                         | Chai in the morning, Biryani at night        | Medium   |
| User's recent items overall                 | Cold drink 3 times this week                 | Medium   |
| Starter defaults by amount band (new users) | ₹10–30 → Chai, Cigarettes, Snacks            | Fallback |

- Ties go to the most recently chosen item.
- Suggestions never repeat the same item twice; quantity is changed after selection (Cigarettes ×2).
- If one suggestion has been chosen 5 times in a row at the same shop and amount, it becomes
  **pre-selected** (shown filled) and the user just confirms. After 10, offer an auto-tag rule (PRD C3).

**The "More" sheet (everything else, organised, never a dump):**

- Opens as a bottom sheet with a search field on top (focused only if the user taps it).
- Section 1: **Recent** (up to 6 items).
- Then items **grouped by category**, each group collapsed to its 6 most used items with "Show all":
  - Food & drinks: Chai, Coffee, Cold drink, Biryani, Snacks, Meals…
  - Smoking: Cigarettes, Paan…
  - Groceries: Milk, Bread, Eggs, Vegetables…
  - Travel: Metro, Auto, Bus, Fuel…
  - Bills & recharge, Shopping, Health, Other
- Last row: **"+ New item"**, which asks for a name and suggests a category (user can change it).
- Picking an item here teaches the ranking, so next time it can appear in the top 3.

**Why "More" and not "Others":** "Others" sounds like a junk drawer. "More" promises the full,
organised list. The category literally named "Other" exists only for items that fit nowhere.

### 2.2 Other density limits

| Place                      | Limit                                                                              | What happens to the rest                         |
| -------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------ |
| Home                       | 5 blocks max: Money card, To-tag card, Top items, Owed to me (only if any), Recent | Everything else lives in Items or Settings       |
| Any list group             | 7 visible rows (Miller)                                                            | "See all"                                        |
| Filters                    | 3 visible filter chips                                                             | "Filters" button opens the rest                  |
| Primary actions per screen | 1                                                                                  | Secondary/tertiary styles for others             |
| Onboarding                 | 3 screens                                                                          | Permissions are asked later, in context          |
| Settings top level         | 7 groups                                                                           | Details one level deeper                         |
| Notification actions       | 3 item buttons (Android allows 3)                                                  | "Open" goes to the tag sheet                     |
| Charts                     | 5 bars                                                                             | Remaining summed as "Other" with a tap to expand |

### 2.3 Progressive disclosure

- Default view = what 80% of users need (Pareto). Power features (rules, splits, exports, AI key) sit one level deeper.
- Show advanced options only after the basic action is done (e.g. "Split" appears after an amount is entered).
- Never show an empty feature: "Owed to me" appears only once something is owed; Items tab content appears after 5 tagged payments.

---

## 3. Effort and speed (Fitts's law, Doherty threshold, Tesler's law)

- **Thumb zone first.** Primary actions, chips and the docked 56 dp `+` button sit in the bottom 40% of the screen.
  Top area is for reading (amounts, titles).
- **Big targets.** Minimum 48 × 48 dp; chips at least 44 dp tall with 8 dp gaps; destructive actions move into modal overflow menus and never sit next to the primary action.
- **Respond within 100 ms** to every tap (pressed state, haptic). Show content within 400 ms; use layout-matched `Skeleton` shimmer (1200 ms linear; static under reduce-motion) if longer, and keep month switching at 60% opacity for <= 200 ms. Use 20 dp `Spinner` only inside buttons on slow writes (> 300 ms) and determinate import progress. Saving is optimistic: update the UI first, write to SQLite, and roll back with a snackbar if it fails.
- **The app takes the complexity, not the user (Tesler).** Parsing, de-duplication, payee clean-up and
  categorising happen automatically; the user only confirms or corrects.
- **Zero typing for capture.** Typing is a fallback, never the main path. Amount fields open the numeric keypad.

---

## 4. Recognition, consistency, familiarity (Jakob's law)

- Follow Android conventions: system back works everywhere, bottom sheets swipe down to close,
  long-press for extra actions, pull to refresh only where data can actually change.
- **Recognition over recall:** every item chip has an emoji or icon + a word (☕ Chai, 🚬 Cigarettes,
  🥤 Cold drink, 🍛 Biryani). Icons are never alone without a label.
- **Same thing, same look, same place:** an amount always looks the same, a chip always behaves the
  same, "Undo" is always at the bottom in the snackbar.
- Use words people already use: "Payments", "Paid for someone", "Owed to me" — not "Transactions",
  "Receivables", "Ledger".

---

## 5. Grouping and hierarchy (Gestalt: proximity, common region, similarity; Von Restorff)

- Related things share a card (common region); unrelated things are separated by 12 dp+ of canvas.
- Payments are grouped by day with sticky day headers ("Today", "Yesterday", "Mon, 30 Nov").
- **One thing stands out per screen** (Von Restorff): the Money card on Home, the amount on the tag
  sheet, the total on an item page. Lime is used for that one action or highlight only.
- Visual weight follows importance: amount > shop name > items > time > app logo.

---

## 6. Feedback, errors and forgiveness

- Every action gets feedback: chip fills + haptic on tag; snackbar on save, delete, rule creation.
- **Undo instead of "Are you sure?"** for anything reversible (delete payment, untag, merge shops). Undo lasts 5 s.
- Confirmation dialogs only for irreversible actions: delete everything, forgetting a backup password, restore that replaces data.
- Errors say what happened and what to do, in plain words:
  "Couldn't read this screenshot. Add the amount yourself?" [Add manually]
- Prevent errors before they happen: split amounts must add up (live remainder shown), amount fields reject letters, future dates warn.
- Nothing silently disappears: unparsed SMS go to "Unrecognised", ignored payments are recoverable from a filter.

---

## 7. Motivation without guilt (goal-gradient, peak-end, Zeigarnik)

- **Show progress, not pressure.** The "4 to tag" count shrinks visibly as the user swipes; clearing
  it ends with a calm "Nothing to tag" — a good ending (peak-end).
- **Goal bars fill toward the goal** (goal-gradient): lime → haldi at 80% → sindoor at 100%.
  Copy stays neutral: "₹1,280 of ₹1,500 on cigarettes", never "You failed".
- **No streak guilt, no badges, no confetti.** People track money for themselves, not for points.
- **Leave small open loops on purpose:** the untagged count is visible on Home so users want to close it — but never as a red alarm.
- Monthly recap highlights one positive thing first (biggest drop, a goal kept), then the facts.

---

## 8. Interruptions and permissions (respect attention and trust)

- **Ask in context, with a reason, once.** SMS permission is asked when the user taps "Fill automatically";
  notifications when the first prompt would be sent. If denied, the app still works and never nags; Settings offers it again.
- **Prompt budget:** "What was it?" notifications follow the user's choice — every payment, a daily
  summary at 9 pm (default for new users after the first week), or off. Quiet hours 10 pm–8 am by default.
  Never more than 6 prompts a day; extra payments go to the daily summary.
- Group notifications per day; never wake the screen for a summary.
- Privacy is shown, not claimed: "Stored only on this phone" appears where data is entered, and the
  Settings privacy page lists exactly what is read and what is never sent.

---

## 9. Built for everyone (accessibility and inclusion)

| Need                            | Rule                                                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Large text                      | Layouts work at 200% font scale; rows grow, text never truncates amounts                                                |
| Contrast                        | Text ≥ 4.5:1; lime and haldi are fills only, never text on light                                                        |
| Screen readers                  | Every chip, icon and chart has a TalkBack label ("Chai, suggested, double-tap to tag"); amounts read as "twenty rupees" |
| Colour blindness                | Never colour alone: goal states also change the label; credit uses "+"                                                  |
| Small or old phones             | Works at 360 dp width and on 3 GB RAM; lists are virtualised; no heavy animations                                       |
| One hand                        | All primary actions reachable by thumb; no critical action in the top corners                                           |
| Low literacy / first-time users | Emoji + word on items, short sentences, numbers formatted the Indian way (₹1,40,000)                                    |
| Language                        | English UI with familiar Hinglish item names; strings kept in one file so Hindi can be added later                      |
| Offline                         | Everything except optional backup/update works without internet                                                         |
| Motion sensitivity              | Respect "remove animations"; no count-ups or slides when it's on                                                        |

---

## 10. Review checklist (use before merging any screen)

- [ ] Passes the five tests in section 1
- [ ] One primary action; one standout element
- [ ] Chip suggestions: exactly 3 + More; More sheet grouped by category with search and Recent
- [ ] Lists ≤ 7 visible rows per group, with "See all"
- [ ] All targets ≥ 48 dp; primary actions in the bottom 40%
- [ ] Taps respond < 100 ms; skeletons for loads > 400 ms
- [ ] Undo for reversible actions; dialogs only for irreversible ones
- [ ] Empty, loading, error and permission-denied states designed
- [ ] Works at 360 dp, 200% font, dark mode, TalkBack
- [ ] Copy is plain, neutral, no jargon, no exclamation marks
- [ ] No feature visible before it has something to show
