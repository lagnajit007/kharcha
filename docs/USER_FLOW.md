# UPI item tracker: user flow & information architecture

_Capture every payment in seconds, see what you actually bought._

Source diagram: [user-flow.png](user-flow.png). Requirement IDs refer to [PRD.md](PRD.md) §6.

## End-to-end user flow

### 1 · Get started (once)

1. Open the shared link
2. Landing page: what it does + privacy promise
3. Sign in with Google (ON-1)
4. Pick the UPI apps you use — GPay, Navi, BHIM… (ON-2)
5. Pick usual items — milk, chai, cigarettes, metro… (ON-3)
6. Add to home screen — installs like an app (ON-4)
7. Optional: upload first bank statement (CA-4)

→ then: **Pay with any UPI app**, and capture it one of three ways.

### 2 · Capture every payment (three ways, daily)

| Path                                                 | Step 1          | Step 2                                | Step 3                                        | Step 4                                     |
| ---------------------------------------------------- | --------------- | ------------------------------------- | --------------------------------------------- | ------------------------------------------ |
| **A · Quick add** ("Capture A")                      | Tap **+**       | Enter amount + shop (autocomplete)    | Item chips pre-filled from shop memory        | Tap save (about 3 seconds)                 |
| **B · Share screenshot** from GPay / Zepto / Blinkit | Share or upload | AI reads amount, shop, time and items | Check and edit the items                      | Save                                       |
| **C · Weekly: upload bank statement**                | Upload          | Read every row, drop duplicates       | Match to saved entries (same amount, ±2 days) | Matched rows get items; new ones need tags |

All three end at **Saved: payment + its items**, which flows into the Inbox.

Requirements: A = CA-1, CA-2, CA-3 · B = CA-7, CA-8, CA-9, ON-5 · C = CA-4, CA-5, CA-6.

### 3 · Review, learn, see insights (loops back)

1. **Inbox:** payments still to tag or match (RV-1)
2. One tap to confirm suggested items, split, or mark as transfer (RV-2, CA-3, CA-6)
3. Shop memory learns for next time (RV-4)
4. **Home:** month total, categories, top items (IN-1)
5. Item drill-down: "₹1,400 on cigarettes, 70 packs", price trend (IN-3)
6. Set a habit goal → weekly nudge + monthly recap (IN-4, IN-5)

→ back to the next payment.

### Edge cases

- If AI can't read a screenshot, the quick-add form opens pre-filled.
- Transfers to friends or your own accounts are left out of spending.
- Later, Gmail receipt import joins way C.

## Information architecture

On a phone: bottom bar with **Home · Transactions · + · Inbox · Insights**. Settings opens from the
profile icon. The app is an installable web app.

| Area                    | Contents                                                                                                                                  |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Public (signed out)** | Landing page · How it works · Privacy & AI notice · Sign in with Google                                                                   |
| **Home**                | Month total vs last month · Spend by category · Top items · Inbox badge (to review) · Recent payments                                     |
| **Transactions**        | List by date · Filter: app, shop, category, item · Search · Detail: items, split, source, screenshot, match status                        |
| **+ Add**               | Quick add · Share / upload screenshot · Import bank statement · Later: connect Gmail                                                      |
| **Inbox**               | Untagged payments · Unmatched orders · Possible duplicates · Transfers to confirm                                                         |
| **Insights**            | By category, item, shop, app · Trends over months · Item price history · Habit goals & budgets · Monthly recap · Later: ask your spending |
| **Settings**            | My UPI apps · Categories & items · Shop memory · Goals & alerts · Export / import history · Privacy, AI & delete data                     |

**Behind the screens:** Transaction → item lines · Shop (with its memory of usual items) · Category ·
Source (quick add, screenshot, statement) · UPI app · Goal. See PRD §8.

### In the codebase

- Signed-in routes live in `src/app/(app)/`: `/` (Home), `/transactions`, `/add`, `/inbox`,
  `/insights`, `/settings`. The bottom bar is `src/components/ui/floating-nav.tsx`
  (labelled "Payments" for Transactions so it fits at 375px).
- Public pages (landing, sign-in) go outside the `(app)` group so they have no nav.
