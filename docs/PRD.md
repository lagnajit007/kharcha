# PRD — UPI Item-Level Expense Tracker

Nov 27, 2026 · Living PRD · Working name: **Kharcha**

> Converted from the PDF PRD. Section numbers match the original so milestone prompts can cite them
> (e.g. "§6.2 CA-1"). The roadmap and user-journey diagrams were images in the PDF; the journey is in
> [USER_FLOW.md](USER_FLOW.md), and the roadmap table is summarised from the text in §12.

## 1. Overview

**Pitch.** See what you actually bought, not just where you paid, across GPay, Navi, BHIM, PhonePe,
Zepto and Blinkit.

**Problem.** Indian UPI users pay for many small things through several apps chosen for offers and
cashback. Each app and the bank statement show only a payee, an amount and a time ("25 Nov, 8:15 PM,
Umbika Shahu, ₹20"). Nobody can tell later whether that was milk or cigarettes, and quick-commerce
orders (Zepto, Blinkit, Instamart, Zomato) appear as one lump total.

**Vision.** One place where every UPI payment, from any app, carries the items it paid for. Spending
can then be read by item and habit, not only by shop and category.

**How it works, in one line.** Payments come in by bank statement, screenshot or a 3-second quick add;
AI and a per-shop memory attach the items; dashboards show spend by item, category, shop and app.

**Document status.** Living PRD. Phase 1 is a free web app (PWA) built by one developer with Claude
Code on free tiers. Phases 3–4 describe the native app to build once funded.

## 2. Goals, non-goals and success metrics

The one metric that decides whether to raise money and build the native app is **30-day weekly
retention**: the share of sign-ups still logging at least one payment a week after 30 days.

| Field                  | Value                                         |
| ---------------------- | --------------------------------------------- |
| Product                | UPI item-level expense tracker (working name) |
| Platform now           | Web app, installable to home screen (PWA)     |
| Platform after funding | Native Android first, then iOS                |
| Primary market         | India, UPI-heavy urban users aged 18–35       |

### Goals

1. Capture every UPI payment from any app, with item detail, in under 5 seconds of user effort per
   payment.
2. Show spend by item, not only by shop or category, including items inside quick-commerce orders.
3. Keep the user's financial data private and under their control.
4. Prove retention cheaply (₹0 infrastructure) before seeking funding.

### Non-goals (for now)

- Making payments, holding money, lending or selling credit.
- Investment tracking, net worth or credit scores.
- Business or GST expense management.
- Reading SMS or bank passwords.

### Success metrics

Beta = 20–30 friends and classmates; targets are working assumptions to revise after the first cohort.

| Metric                  | Definition                                          | Beta target | Funding-ready target |
| ----------------------- | --------------------------------------------------- | ----------- | -------------------- |
| 30-day weekly retention | Sign-ups active in week 5                           | ≥ 25%       | ≥ 35%                |
| Item coverage           | Share of logged spend with at least one item tagged | ≥ 60%       | ≥ 80%                |
| Capture effort          | Median seconds to log one payment                   | ≤ 5 s       | ≤ 3 s                |
| Screenshot accuracy     | Amount, shop and items read correctly without edits | ≥ 85%       | ≥ 95%                |
| Statement match rate    | Imported rows auto-matched to existing entries      | ≥ 70%       | ≥ 85%                |
| Willingness to pay      | Beta users who say they'd pay ₹49–99/month          | ≥ 15%       | ≥ 25%                |

## 3. Target users and personas

The first users are young, urban, UPI-heavy people who juggle several payment apps for offers and
want to know where small payments go. Out of scope for now: small businesses, families managing pooled
accounts, and users who don't use UPI.

| Persona                     | Who                                                                                                 | Pain today                                                              | What wins them                                    |
| --------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------- |
| The offer-juggler (primary) | 22–30, working professional; GPay for formal payments, Navi for small ones, BHIM for metro cashback | Spend is split across three apps; payee names don't say what was bought | One view across every app, with items             |
| The quick-commerce regular  | Orders from Zepto or Blinkit several times a week                                                   | Sees "Zepto ₹312" but not that half was snacks                          | Item breakdown under each order, price history    |
| The habit-cutter            | Wants to cut smoking, junk food or chai spend                                                       | No tracker counts packs or items, only categories                       | Item counts and totals, a goal, weekly nudges     |
| The student or hostel group | MBA or college students sharing costs, tight monthly budgets                                        | Small payments vanish; month-end surprise                               | Fast logging, monthly budget, later shared spaces |

## 4. Competitive landscape and positioning

No product in India combines all UPI apps, item-level detail and quick-commerce orders; item-level
order matching exists only in the US (Monarch, Copilot) for Amazon and Target.

| Competitor                     | What it does well                                                                             | What it misses                                    | Lesson we take                           |
| ------------------------------ | --------------------------------------------------------------------------------------------- | ------------------------------------------------- | ---------------------------------------- |
| Fold                           | Auto-categorises all bank, UPI and card spend via RBI Account Aggregator; no SMS or passwords | Stops at shop name and category                   | Lead with privacy                        |
| Google Pay + Ask Google Pay    | Gemini chat on spending, 10 Indian languages                                                  | Sees only GPay payments; no items. Biggest threat | Add an "ask your spending" box later     |
| axio (formerly Walnut)         | Free SMS-based auto logging, large user base                                                  | No items; tied to pay-later products              | Plan how to earn early                   |
| BHIM spend analytics           | Built-in spend breakdown                                                                      | BHIM payments only                                | Free built-in analytics set the baseline |
| Money Manager (Realbyte)       | Full manual control, budgets, charts                                                          | High effort per entry                             | Make entry ~3 seconds                    |
| Receipt scanner apps           | Item-by-item breakdown of paper receipts                                                      | Need paper receipts; not linked to bank           | Use AI on screenshots instead            |
| Monarch Money retail sync (US) | Matches Amazon/Target orders to bank transactions, splits by item                             | US only                                           | Copy its match-status screen             |
| Copilot Money (US)             | Auto-match when amount matches and dates are within 2 days                                    | US and Apple only                                 | Reuse the matching rule                  |
| Fi Money                       | Automatic categorisation                                                                      | Wound down banking in March 2026                  | Avoid dependence on partners' licences   |

**Positioning.** The item-level layer for UPI spending in India. We win on detail (items,
quick-commerce orders, kirana shops) and coverage (every UPI app); we accept less automation than
bank-linked trackers at first. Full comparison lives in the companion competitor spreadsheet.

## 5. End-to-end user journey

After a one-time setup, every payment is captured one of three ways, lands as a saved payment with
items, and feeds a review-and-insights loop that leads back to the next payment. See
[USER_FLOW.md](USER_FLOW.md).

**Edge cases:** an unreadable screenshot opens quick add pre-filled; transfers to friends or own
accounts are excluded from spend; Gmail receipt import later joins way C.

## 6. Functional requirements

Phase 1 ships quick add, the dashboard and statement import; screenshot capture follows in Phase 2;
Phases 3–4 need funding. **P0** = must ship in its phase, **P1** = should, **P2** = nice to have.

### 6.1 Account and onboarding

| ID   | Requirement                                                  | Priority | Phase | Acceptance criteria                                                                  |
| ---- | ------------------------------------------------------------ | -------- | ----- | ------------------------------------------------------------------------------------ |
| ON-1 | Sign in with Google                                          | P0       | 1     | New user reaches Home in ≤ 60 s from landing page                                    |
| ON-2 | Pick UPI apps used (GPay, PhonePe, Navi, BHIM, Paytm, other) | P0       | 1     | Selection saved; used as the app chip on quick add                                   |
| ON-3 | Pick usual items and categories from a starter list          | P0       | 1     | ≥ 20 starter items (milk, chai, cigarettes, metro, groceries…); custom items allowed |
| ON-4 | Prompt to add to home screen                                 | P1       | 1     | Shown once after first save; works on Android Chrome                                 |
| ON-5 | Privacy and AI notice before first screenshot                | P0       | 2     | User must accept; states what is sent to the AI provider                             |

### 6.2 Capture

| ID    | Requirement                                                            | Priority | Phase | Acceptance criteria                                                    |
| ----- | ---------------------------------------------------------------------- | -------- | ----- | ---------------------------------------------------------------------- |
| CA-1  | Quick add: amount, shop (autocomplete), app, item chips, optional note | P0       | 1     | Median entry ≤ 5 s for a known shop                                    |
| CA-2  | Shop memory pre-fills the usual items and app for a shop               | P0       | 1     | After 3 entries at a shop, top item is pre-selected                    |
| CA-3  | Split one payment across several items with amounts                    | P0       | 1     | Item amounts must sum to the payment total                             |
| CA-4  | Import bank statement (CSV first, then PDF and XLS)                    | P0       | 1     | Parses at least the user's own bank in Phase 1; top 5 banks by Phase 2 |
| CA-5  | De-duplicate imported rows and existing entries                        | P0       | 1     | Same amount, same direction, within ±2 days = suggested match          |
| CA-6  | Mark transfers (to friends, own accounts) so they don't count as spend | P0       | 1     | Transfers excluded from all spend totals                               |
| CA-7  | Share a screenshot to the app (PWA share target) or upload one         | P0       | 2     | Works from GPay, PhonePe, Paytm, Zepto, Blinkit screens                |
| CA-8  | AI reads amount, payee, time and line items from a screenshot          | P0       | 2     | ≥ 85% read correctly without edits; failure opens quick add pre-filled |
| CA-9  | Quick-commerce order shown as parent payment with item lines           | P0       | 2     | Item lines sum to order total; delivery fee and tip shown as lines     |
| CA-10 | Gmail import of bank alerts and order receipts                         | P2       | 3     | Only after Google verification; opt-in per sender                      |
| CA-11 | Native auto-capture from UPI notifications (Android)                   | P1       | 3     | Payment appears within 10 s; user tags from the notification           |
| CA-12 | Account Aggregator import via a licensed partner                       | P2       | 4     | Consent flow inside the app; no credentials stored                     |

### 6.3 Review (Inbox)

| ID   | Requirement                                                                                   | Priority | Phase | Acceptance criteria                            |
| ---- | --------------------------------------------------------------------------------------------- | -------- | ----- | ---------------------------------------------- |
| RV-1 | Inbox lists untagged payments, unmatched orders, possible duplicates and transfers to confirm | P0       | 1     | Badge count on Home and nav                    |
| RV-2 | One-tap confirm of suggested items                                                            | P0       | 1     | Clearing 10 items takes ≤ 60 s                 |
| RV-3 | Match status per order: matched, waiting, ignored, with manual "find match"                   | P1       | 2     | User can link or unlink any order              |
| RV-4 | Every confirmation updates shop memory                                                        | P0       | 1     | Suggestion accuracy rises over the first month |

### 6.4 Insights and habits

| ID   | Requirement                                                                    | Priority | Phase | Acceptance criteria                                 |
| ---- | ------------------------------------------------------------------------------ | -------- | ----- | --------------------------------------------------- |
| IN-1 | Home: month total vs last month, spend by category, top items, recent payments | P0       | 1     | Loads in ≤ 2 s on a mid-range phone                 |
| IN-2 | Breakdowns by item, category, shop and UPI app                                 | P0       | 1     | Any breakdown filters to its transactions           |
| IN-3 | Item drill-down: total, count, trend, price history                            | P1       | 2     | e.g. "₹1,400 on cigarettes, 70 packs, ₹20 per pack" |
| IN-4 | Habit goals and budgets per item or category                                   | P1       | 2     | Alert at 80% and 100% of a goal                     |
| IN-5 | Weekly nudge and monthly recap                                                 | P1       | 2     | Web push or email; user can turn off                |
| IN-6 | Ask your spending (natural-language questions)                                 | P2       | 3     | Answers cite the transactions they used             |
| IN-7 | Shared spaces for couples, flatmates, hostel groups                            | P2       | 4     | Members see only shared payments                    |

### 6.5 Settings and data

| ID   | Requirement                                        | Priority | Phase | Acceptance criteria                          |
| ---- | -------------------------------------------------- | -------- | ----- | -------------------------------------------- |
| ST-1 | Manage UPI apps, categories, items and shop memory | P0       | 1     | Rename or merge items without losing history |
| ST-2 | Export all data as CSV                             | P0       | 1     | One file with payments and item lines        |
| ST-3 | Delete account and all data                        | P0       | 1     | Completed within 7 days; confirmation email  |
| ST-4 | Choose AI provider key (bring your own)            | P2       | 2     | For privacy-minded users on the free tier    |

## 7. Information architecture and key screens

Signed-in users move through a bottom bar of five tabs (Home, Transactions, + Add, Inbox, Insights);
Settings opens from the profile icon.

| Screen           | Purpose                                    | Key elements                                                                                                      | Empty state                                     |
| ---------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Landing (public) | Explain value, earn trust                  | Pitch, 3-step how-it-works, privacy promise, Sign in with Google                                                  | —                                               |
| Home             | Answer "where did my money go this month?" | Month total vs last month, category bars, top 5 items, Inbox badge, recent payments                               | Prompt: add first payment or import a statement |
| Transactions     | Find and fix any payment                   | Date list, filters (app, shop, category, item), search, detail sheet with items, source, screenshot, match status | —                                               |
| + Add            | Capture a payment                          | Quick add form, share/upload screenshot, import statement                                                         | —                                               |
| Inbox            | Clear what needs attention                 | Untagged, unmatched orders, possible duplicates, transfers to confirm; one-tap confirm                            | "All caught up"                                 |
| Insights         | Understand habits                          | Breakdowns by item, category, shop, app; trends; price history; goals; monthly recap                              | Shows after 7 days of data                      |
| Settings         | Control data and preferences               | UPI apps, categories and items, shop memory, goals, export, privacy and AI, delete account                        | —                                               |

## 8. Data model

A transaction is the payment as the bank sees it; item lines say what it bought, and the shop's
memory learns which items it usually sells to this user.

| Entity      | Key fields                                                                                                                                                 | Notes                                              |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| User        | id, name, email, locale, created_at                                                                                                                        | Google sign-in                                     |
| Transaction | id, user_id, amount, direction (debit/credit), occurred_at, shop_id, upi_app, source, status (tagged/untagged), is_transfer, statement_ref, screenshot_url | One per real payment; de-duplicated across sources |
| ItemLine    | id, transaction_id, item_id, quantity, unit_price, amount                                                                                                  | Lines sum to the transaction amount                |
| Item        | id, user_id, name, category_id, unit                                                                                                                       | e.g. Cigarettes (pack), Milk (500 ml)              |
| Category    | id, user_id, name, parent_id                                                                                                                               | Starter set + custom                               |
| Shop        | id, user_id, display_name, upi_handle, aliases[]                                                                                                           | Merges "UMBIKA SHAHU" and "umbika.s@okaxis"        |
| ShopMemory  | shop_id, item_id, times_seen, last_amount                                                                                                                  | Drives pre-filled item chips                       |
| Source      | kind (manual, screenshot, statement, gmail, notification, aa), raw_ref                                                                                     | Kept for audit and re-matching                     |
| ImportBatch | id, user_id, bank, file_name, rows, matched, created_at                                                                                                    | One per statement upload                           |
| Goal        | id, user_id, item_id or category_id, period, limit_amount                                                                                                  | Habit goals and budgets                            |

**Matching rule:** a candidate match needs the same amount and direction and dates within 2 days; the
user confirms when more than one candidate exists.

> Implementation note (CLAUDE.md): all money fields (amount, unit_price, last_amount, limit_amount)
> are stored as integer paise.

## 9. Technical architecture

Phase 1–2 runs at ₹0 on free tiers as a web app; after funding the same backend serves a native
Android app that adds notification capture.

| Layer             | Phase 1–2: free web MVP                                                      | Phase 3–4: funded app                                                |
| ----------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Client            | Next.js PWA (installable, share target), built with Claude Code              | Native Android (Kotlin) first, then iOS; PWA kept for desktop        |
| Hosting           | Vercel or Cloudflare Pages free tier, auto-deploy from GitHub                | Same, on paid plan, plus an India region for data                    |
| Auth              | Supabase Auth with Google sign-in                                            | Same                                                                 |
| Database          | Supabase Postgres free plan (500 MB, row-level security per user)            | Supabase Pro or managed Postgres in India                            |
| File storage      | Supabase Storage (1 GB) for screenshots, deleted after extraction by default | Same, paid                                                           |
| AI extraction     | Gemini API free tier (Flash models) for screenshot and receipt reading       | Paid tier (data not used for training) or a self-hosted vision model |
| Statement parsing | Server function per bank format (CSV first, PDF via text extraction)         | Same, more banks                                                     |
| Notifications     | Web push and email                                                           | Android push; UPI notification listener                              |
| Analytics         | Privacy-friendly product analytics on events only, no amounts                | Same                                                                 |

### Free-tier constraints to design around

- Supabase free projects pause after a week without database activity; an uptime ping or regular use
  avoids it.
- Gemini free-tier data may be used to improve Google's products, so the app must say so before the
  first screenshot, and offer bring-your-own-key.
- Gmail's `gmail.readonly` scope is restricted: up to 100 test users in testing mode, then verification
  and an annual third-party security assessment.

### Key flows to engineer

1. **Screenshot pipeline:** upload → AI extraction to JSON (amount, payee, time, items) → validation
   (items sum to total) → user confirm → save → delete image.
2. **Statement pipeline:** upload → detect bank → parse rows → normalise payee → match against existing
   transactions → Inbox.
3. **Shop memory:** on every confirm, increment item counts per shop; suggest top items by frequency
   and amount.

## 10. Privacy, security and compliance

The product handles personal financial data, so privacy is both a legal duty and the main selling
point against bank-linked and SMS-reading apps.

- **Data minimisation:** no SMS reading, no bank passwords, no full account numbers stored; screenshots
  deleted after extraction unless the user keeps them.
- **Consent:** clear notices for each data source (statement, screenshot, Gmail, notifications),
  revocable at any time; follow India's Digital Personal Data Protection Act, 2023 and its rules
  (confirm current obligations with a lawyer before public launch).
- **Security:** row-level security per user, encryption in transit and at rest, least-privilege
  service keys, audit log of imports.
- **User rights:** export everything as CSV, delete account and data on request.
- **Third parties:** AI provider terms disclosed; Gmail only after Google verification; Account
  Aggregator only through a licensed partner.
- **Platform policies:** Google Play restricts SMS permissions, so the native app relies on the
  notification listener and statements rather than SMS.
- **Not financial advice:** insights describe spending; the app gives no investment or credit advice.

## 11. Monetisation

Start free, test willingness to pay in beta, and only add a paid tier once 30-day retention clears the
funding-ready target.

| Model                           | How it works                                                                                                                                         | Fit                                     | When                         |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ---------------------------- |
| Freemium subscription           | Free: quick add, statement import, basic dashboard. Plus (₹49–99/month): unlimited screenshot reads, item insights, goals, recaps, ask-your-spending | Best fit; aligns with privacy promise   | Test in beta, launch Phase 3 |
| Annual plan                     | Plus at a discount for 12 months                                                                                                                     | Lifts retention and cash flow           | Phase 3                      |
| Shared spaces add-on            | Couples, flatmates, hostel groups                                                                                                                    | Social pull for retention               | Phase 4                      |
| Anonymised price insights (B2B) | Aggregate, opt-in item price trends by city                                                                                                          | Possible later; needs consent and scale | Only after legal review      |

**Ruled out:** selling individual data, and lending or credit products as the main revenue (they
conflict with the privacy pitch).

## 12. Roadmap and milestones

Each phase ends at a gate; funding is sought only once the beta gate is met. Durations are indicative
for one developer working part-time alongside studies and a job. (The 4-phase / 3-gate roadmap diagram
in the PDF is an image; phase contents below are taken from §6 and §9.)

- **Phase 1 — free web MVP:** sign-in and onboarding, quick add with shop memory and splits, bank
  statement import with de-duplication and transfers, Inbox, Home and breakdowns, settings, export,
  delete account.
- **Phase 2 — screenshots and habits:** screenshot capture with AI and quick-commerce item lines,
  match status, item drill-down, goals, weekly nudge and monthly recap, bring-your-own AI key.
- **Funding gate:** seek funding only once the beta targets in §2 are met. (The exact position of the
  three gates was only in the diagram; fill in from the original if needed.)
- **Phase 3 — funded native app:** native Android with notification capture, Gmail import, ask your
  spending, paid Plus tier.
- **Phase 4:** Account Aggregator import, shared spaces.

## 13. Risks and mitigations

The biggest risk is users stopping after two weeks, not building the product.

| Risk                                       | Likelihood | Impact | Mitigation                                                                                  |
| ------------------------------------------ | ---------- | ------ | ------------------------------------------------------------------------------------------- |
| Users stop tagging after the novelty fades | High       | High   | Shop memory pre-fills; Inbox batches; weekly nudge; habit goals give a reason to keep going |
| Google Pay adds item-level detail          | Medium     | High   | Cover every UPI app and quick-commerce orders, which GPay can't see                         |
| Screenshot extraction is inaccurate        | Medium     | Medium | Validation (items sum to total), easy edit, fallback to quick add                           |
| Bank statement formats vary or change      | High       | Medium | Per-bank parsers with tests; user can map columns once                                      |
| Free tiers change or pause                 | Medium     | Medium | Uptime ping; keep the stack portable (Postgres, standard APIs)                              |
| Users distrust sharing financial data      | Medium     | High   | No SMS or passwords, clear notices, export and delete, screenshots deleted                  |
| Regulatory change (data protection, AI)    | Low        | High   | Data minimisation; legal review before public launch                                        |
| Quick-commerce apps change screen layouts  | High       | Low    | AI vision tolerates layout changes; monitor failure rates per app                           |

## 14. Open questions and sources

### Open questions

- Final product name and domain.
- Which bank's statement format to support first (yours), and the next four.
- Do Zepto, Blinkit and Instamart email invoices that could feed Gmail import later?
- Exact price point for Plus: test ₹49, ₹79 and ₹99 in beta.
- Which DPDP Act obligations apply at beta scale vs public launch (legal advice).
- Native app build: in-house hire vs agency once funded.

### Sources

Fold · Monarch Money retail sync help · Copilot Money Amazon integration · Supabase project pausing ·
Gemini API rate limits · Google restricted scope verification · Ask Google Pay launch (Business Today)
· Fi winds down banking services (TechCrunch)
