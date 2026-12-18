# PRD v2 — Kharcha (local-first Android app)

Nov 28, 2026 · @Shrut Makde

## 1. Overview

**Kharcha v2 is an Android app that runs entirely on the phone, needs no account, captures UPI payments automatically, and tells you what each payment bought.** It replaces the v1 plan of a signed-in web app.

**One-line pitch:** Pay with any UPI app; Kharcha already knows it happened and asks one tap: "what was it?"

**Focus.** Kharcha is not a full finance app. It does one job better than anyone: turn "₹20 to Umbika Shahu" into "Cigarettes × 1" with almost no effort, and show habits by item. Taxes, investments, net worth and group splitting are out of scope.

> **Product principle:** Kharcha is an offline-first expense tracking and spending-awareness app, not a general-purpose personal finance platform. Every feature must directly improve transaction capture, organisation, accuracy, spending awareness or data ownership. Advanced capabilities should never make everyday expense tracking harder.

**What changed from v1**

| Area              | v1 (web)                                              | v2 (this document)                                                                                          |
| ----------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Platform          | Next.js web app (PWA) on Vercel                       | Android app (React Native + Expo), sideloaded APK first                                                     |
| Sign-in           | Google sign-in via Supabase                           | None. Optional app lock (PIN or fingerprint)                                                                |
| Data              | Cloud Postgres (Supabase)                             | Encrypted SQLite on the phone; nothing leaves the device by default                                         |
| Capture           | Manual quick add, screenshot upload, weekly statement | Automatic from bank SMS and UPI app notifications, plus one-tap item tagging, share-a-screenshot, quick add |
| AI                | Gemini on our server                                  | On-device text reading first; Gemini only with the user's own key, opt-in                                   |
| Paying for others | Not covered                                           | "Paid for someone else" excluded from own spend, tracked as owed                                            |

The v1 PRD and web prototype remain the reference for the item-level idea, screens and research.

## 2. Key product decisions and why

Every feature must answer a real frustration; anything that makes the user ask "why do I need this?" is removed. That test is what removed sign-in.

| Decision            | Choice                                                                                               | Why (user frustration it removes)                                                                                           | Trade-off we accept                                                                   |
| ------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| App or website      | **Android app**                                                                                      | Only an app can see payment SMS and notifications, so capture becomes automatic. Manual logging is why people quit trackers | iPhone users wait; web keeps only a landing page                                      |
| Account / sign-in   | **No account**                                                                                       | A local app has nothing to sign in to. Sign-in before value is friction with no benefit                                     | No multi-device; device loss needs a backup                                           |
| Where data lives    | **On the phone, encrypted**                                                                          | Financial data is the most sensitive data people have; "nothing leaves your phone" is easy to trust                         | No server-side analytics or sync; we must make backups painless                       |
| Protecting the data | **Optional app lock** with fingerprint or PIN                                                        | Protects against someone holding your unlocked phone, which is the real threat for a local app                              | One extra setting in onboarding                                                       |
| Capture             | **SMS + notifications first, manual second**                                                         | Every UPI app triggers a bank SMS, so one source covers GPay, Navi, BHIM, Amazon Pay and more                               | Some banks' formats need parsers; users must grant permissions                        |
| Item detail         | **Ask, don't type**: a notification "₹20 at Umbika Shahu, what was it?" with learned one-tap answers | Items are the only thing no bank or app knows; asking at the moment of payment is when the user remembers                   | Needs a good default and "snooze" so it never nags                                    |
| Distribution        | **APK from GitHub first, Play Store later**                                                          | Fastest to real users (friends); full SMS access is allowed outside the Play Store                                          | Install warnings for unknown apps; Play Store version must drop SMS reading (see §10) |
| Scope               | **Items and habits, not a full finance app**                                                         | Users want one clear answer ("where does my money go?"), not ten tabs                                                       | Some users will also need a separate tool for splits or investments                   |

## 3. Learnings from JustMoney

[JustMoney](https://justmoney.aryasharma.in) already solves capture and privacy well and is used daily in a real friend circle; Kharcha should adopt its foundations and compete only where JustMoney is broad and shallow: items and habits.

| Area                  | JustMoney                                                                                                                       | Kharcha web prototype (v1)       | Kharcha v2 decision                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Platform              | Android APK from GitHub, Android 8+                                                                                             | Web app, sign-in page first      | **Adopt**: Android APK                                                                                |
| Account               | None                                                                                                                            | Google sign-in                   | **Adopt**: no account                                                                                 |
| Storage               | On-device SQLite, values AES-256-GCM encrypted, key in Android Keystore                                                         | Cloud Postgres                   | **Adopt**: encrypted local SQLite                                                                     |
| Capture               | Bank SMS, GPay/PhonePe/Paytm payments, receipt photo and shared screen read on the phone (incl. Hindi), typed or spoken entries | Quick add, screenshot, statement | **Adopt** SMS + share + quick add; add notification capture and a one-tap "what was it?" prompt       |
| Item detail           | Receipt itemisation with tax shared proportionally                                                                              | Core idea, per-shop memory       | **Improve**: items for every payment, incl. kirana shops with no receipt, via learned one-tap answers |
| Paid for someone else | Toggle on each payment ("with their money, or they will pay you back")                                                          | Not covered                      | **Adopt**, simplified: excluded from own spend, shows as owed until settled                           |
| Splits                | Splitwise-style groups, UPI pay links, reminders, repeats                                                                       | Not covered                      | **Skip** groups; keep "owed to me" only. Link out to Splitwise or JustMoney for groups                |
| Breadth               | Budgets, accounts and cards, EMIs, tax estimates, investments, net worth, multi-currency, recurring                             | Dashboard and insights           | **Skip** all of these. Keep budgets per item/category only                                            |
| Backup                | Daily encrypted local backup; optional Google Drive backup encrypted with your password                                         | Cloud by default                 | **Adopt**: encrypted local backup + optional Drive, password-derived key                              |
| AI                    | Gemini only with the user's own key                                                                                             | Gemini on our server             | **Adopt**: on-device first, own key optional                                                          |
| App lock              | Biometric/app lock (per its developer)                                                                                          | —                                | **Adopt**                                                                                             |
| Price                 | Free, no ads, no subscription                                                                                                   | —                                | Free during beta; revisit later                                                                       |

**Where Kharcha is different (the reason to exist):**

1. **Items for every payment, not just receipts.** Most UPI payments are to small shops with no bill. Kharcha learns "this shop at this amount is usually X" and asks with one tap.
2. **Quick-commerce orders split into items** from a shared order screen (Zepto, Blinkit, Instamart, Swiggy, Zomato).
3. **Habits by item**: "72 cigarettes, ₹1,440 this month, up 20%", with goals and gentle nudges.
4. **Price history per item**: milk, fuel, chai at your usual shop.
5. **Focus**: three tabs, not twelve; open, answer one question, close.

**Honest read.** JustMoney is ahead today: it works, has real users and automatic capture. Kharcha's web prototype asked for sign-in before giving any value and could not capture automatically. Moving to a local Android app removes both gaps; the item layer is what makes Kharcha worth installing alongside or instead of JustMoney. Talking to JustMoney's developer about sharing the SMS parser, or contributing the item layer to it, is a valid alternative path (see §13).

## 4. Users, goals and success metrics

The success test is simple: after 30 days, are people still tagging items every week without being chased?

**Primary users**

- **Offer-juggler (22–30):** uses 2–4 UPI apps for cashback; wants one view and to know what small payments were for.
- **Quick-commerce regular:** orders from Zepto or Blinkit weekly; wants to see what's inside each order.
- **Habit-cutter:** wants to cut smoking, junk food or chai spend; needs item counts, not categories.
- **Students sharing costs:** often pay for friends; needs "paid for someone else" so their own spend stays honest.

**Goals**

1. Capture 95% of UPI debits automatically, with zero typing for the payment itself.
2. Get item detail on at least 70% of spend with one tap or less per payment.
3. Keep all data on the phone, encrypted, with painless backup.
4. Answer "where did my money go?" within 5 seconds of opening the app.

**Non-goals:** group splitting, investments, net worth, tax, credit products, iOS (for now), multi-device sync (for now).

| Metric                  | Definition                                       | Beta target               |
| ----------------------- | ------------------------------------------------ | ------------------------- |
| Auto-capture rate       | Debits captured without manual entry             | ≥ 95% for supported banks |
| Item coverage           | Share of spend with at least one item            | ≥ 70%                     |
| Tag effort              | Median taps to tag a payment                     | ≤ 1                       |
| Prompt answer rate      | "What was it?" prompts answered within 1 hour    | ≥ 60%                     |
| 30-day weekly retention | Installs still tagging in week 5                 | ≥ 35%                     |
| Parse accuracy          | Amount, payee, date, app read correctly from SMS | ≥ 99% amount; ≥ 95% payee |

Targets are starting assumptions; revise after the first 20 users.

## 5. Capture engine

Four sources feed one pipeline; the user only ever sees the last step, a one-tap question, and even that disappears once Kharcha has learned the answer.

Messages that look financial but don't parse go to an "Unrecognised" list instead of being dropped. Every step runs on the phone.

## 6. Functional requirements

Build in six phases, A to F; each phase leaves a usable app. P0 = must ship in that phase, P1 = should, P2 = later.

### Phase A: Foundation (usable with manual entry)

| ID  | Requirement                                                                                                            | Pri | Acceptance criteria                                    |
| --- | ---------------------------------------------------------------------------------------------------------------------- | --- | ------------------------------------------------------ |
| A1  | First run: 3 screens max (what Kharcha does, privacy promise, optional app lock), then Home. No account, no email      | P0  | New user reaches Home in ≤ 30 s                        |
| A2  | Encrypted local database created on first run; key stored in Android Keystore                                          | P0  | DB file unreadable when copied off the phone           |
| A3  | App lock: off by default, PIN or fingerprint/face, lock after 1 min in background (configurable)                       | P0  | Locked app shows no amounts in the recent-apps preview |
| A4  | Quick add: amount (numeric keypad), shop (autocomplete), UPI app, items (chips), note                                  | P0  | Known shop logged in ≤ 3 taps after amount             |
| A5  | Payments list grouped by day, search, filters (app, shop, category, item), detail sheet, edit, delete                  | P0  | Search returns in < 200 ms on 5,000 rows               |
| A6  | Home: this month's spend vs last month, top items, top categories, recent payments                                     | P0  | Opens with data in < 1 s                               |
| A7  | Starter categories and ~30 starter items (milk, chai, cigarettes, metro, groceries, snacks, fuel, recharge…), editable | P0  | Rename or merge keeps history                          |

### Phase B: Automatic capture

| ID  | Requirement                                                                                                                                                             | Pri | Acceptance criteria                                          |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- | ------------------------------------------------------------ |
| B1  | Ask for SMS permission with a plain explanation and a preview of what will be read; app works fully without it                                                          | P0  | Denying leaves manual + share capture working                |
| B2  | Import past bank SMS (last 90 days, user can choose) and capture new ones as they arrive, in the background                                                             | P0  | 1,000 SMS processed in < 10 s; new SMS appears in < 5 s      |
| B3  | Parsers for top banks and UPI formats: amount, debit/credit, account last 4 digits, payee or UPI ID, reference number, date/time, balance if present                    | P0  | ≥ 99% amount accuracy on the test corpus                     |
| B4  | Optional notification access to read UPI app alerts (GPay, PhonePe, Paytm, Navi, BHIM, Amazon Pay, CRED) to learn which app was used and the payee name                 | P1  | Merges with the matching SMS instead of creating a duplicate |
| B5  | De-duplication across SMS, notifications, manual entries and shares using UPI reference number first, then amount + time window                                         | P0  | No duplicates in the test corpus                             |
| B6  | Ignore non-transactions: OTPs, promos, failed/declined payments, mandates set up, balance alerts                                                                        | P0  | Zero false entries from a 500-message promo/OTP set          |
| B7  | Detect self-transfers between own accounts and refunds; excluded from spend, refunds linked to the original                                                             | P1  | User confirms on first occurrence per account pair           |
| B8  | Payee clean-up: map UPI IDs and messy names ("UMBIKA S", umbika@okaxis) to one shop the user can rename                                                                 | P0  | Renaming one updates all past payments                       |
| B9  | "Unrecognised message" list: SMS that look financial but didn't parse, with one-tap "add manually" and "send format to developer" (copies text locally, user shares it) | P1  | Nothing is ever sent automatically                           |

### Phase C: Items, the core of Kharcha

| ID  | Requirement                                                                                                                                                                          | Pri | Acceptance criteria                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --- | ----------------------------------------------------------- |
| C1  | "What was it?" notification after each captured debit with up to 3 suggested items as action buttons + "Other"                                                                       | P0  | Tag from the notification without opening the app           |
| C2  | Shop memory: suggestions ranked by how often an item was chosen at that shop and at that amount (₹20 at the tea stall = chai)                                                        | P0  | After 3 tags, the top suggestion is right ≥ 80% of the time |
| C3  | Auto-tag rule: once the same item is chosen 5 times at the same shop and amount, offer "always tag this automatically"                                                               | P1  | User can undo any rule                                      |
| C4  | Inbox: untagged payments, newest first, swipe right to accept suggestion, tap to choose, "skip"                                                                                      | P0  | Clearing 10 items takes ≤ 30 s                              |
| C5  | Split one payment into several items with quantities and amounts                                                                                                                     | P0  | Items must sum to the payment                               |
| C6  | Paid for someone else: toggle on any payment with optional name; excluded from own spend; shown in "Owed to me" until marked settled; incoming credit from that person can settle it | P0  | Own-spend totals exclude it everywhere                      |
| C7  | Quiet hours and prompt frequency (every payment / once a day summary / off)                                                                                                          | P0  | No prompts during quiet hours                               |

### Phase D: Share, receipts and quick commerce

| ID  | Requirement                                                                                                             | Pri | Acceptance criteria                                     |
| --- | ----------------------------------------------------------------------------------------------------------------------- | --- | ------------------------------------------------------- |
| D1  | Kharcha appears in Android's share sheet; share a payment screen or order screen                                        | P0  | Opens a draft in < 2 s                                  |
| D2  | On-device text reading (incl. Hindi) of the shared image to find amount, payee, date and line items                     | P0  | Works offline; image never leaves the phone             |
| D3  | Quick-commerce templates for Zepto, Blinkit, Instamart, Swiggy, Zomato: items, quantities, delivery fee, tip, discounts | P0  | Lines + fees = paid amount, or the user is asked to fix |
| D4  | Attach the parsed order to the matching captured payment (amount + time); otherwise create a new one                    | P0  | No duplicate when both SMS and screenshot exist         |
| D5  | Optional AI reading with the user's own Gemini key for screens on-device reading can't handle                           | P2  | Off by default; clear notice what is sent               |

### Phase E: Insights and habits

| ID  | Requirement                                                                              | Pri | Acceptance criteria                           |
| --- | ---------------------------------------------------------------------------------------- | --- | --------------------------------------------- |
| E1  | Breakdowns by item, category, shop and UPI app for any month                             | P0  | Tapping a row filters the payments list       |
| E2  | Item page: total, count, average price, trend over 6 months, price history at each shop  | P0  | e.g. "Milk 500 ml: ₹27 → ₹29 since June"      |
| E3  | Habit goals per item or category (amount or count per month) with alerts at 80% and 100% | P1  | Alerts are local notifications                |
| E4  | Monthly recap on the 1st: top 3 items, biggest change, owed to me                        | P1  | One notification, opens a single recap screen |
| E5  | Home-screen widget: this month's spend + untagged count                                  | P2  | Respects app lock (hides amounts when locked) |

### Phase F: Backup, export and release

| ID  | Requirement                                                                                                       | Pri | Acceptance criteria                                      |
| --- | ----------------------------------------------------------------------------------------------------------------- | --- | -------------------------------------------------------- |
| F1  | Encrypted backup file with a user password, daily automatic to a folder the user picks, plus manual "Back up now" | P0  | Restore on a new phone reproduces every payment and item |
| F2  | Optional Google Drive backup of the same encrypted file                                                           | P1  | Drive never sees unencrypted data                        |
| F3  | CSV export of payments and item lines                                                                             | P0  | Opens correctly in Google Sheets                         |
| F4  | Delete everything (with confirmation and a backup reminder)                                                       | P0  | DB and backups in app storage removed                    |
| F5  | Release channel: signed APK on GitHub Releases with in-app "new version available" check                          | P0  | Update installs over the old version without data loss   |
| F6  | Play Store build without SMS permission (notifications + share + manual)                                          | P2  | Passes Play review                                       |

## 7. Information architecture and screens

Three tabs plus a floating add button; everything else sits one tap deeper. Fewer tabs than v1 because the Inbox becomes a card on Home and Insights merges into item pages.

| Screen                                                | Job                                 | Key elements                                                                                                                                                     | Empty / first-run state                                                  |
| ----------------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| **Home** (tab 1)                                      | "Where did my money go this month?" | Month spend vs last month; "To tag" card (count + top 3 swipeable); top items; owed to me; recent payments                                                       | Shows "Allow SMS to fill this automatically" or "Add your first payment" |
| **Payments** (tab 2)                                  | Find and fix any payment            | Day-grouped list, search, filters, detail sheet (items, paid-for-someone, source message, edit, delete)                                                          | "No payments yet" with both capture options                              |
| **Items** (tab 3)                                     | Understand habits                   | Item / category / shop / app switch; item page with trend, count, price history, goal                                                                            | Appears after 5 tagged payments; before that, explains what will show    |
| **+ Add** (floating button)                           | Capture what wasn't automatic       | Quick add, scan or share screenshot                                                                                                                              | —                                                                        |
| **Tag sheet** (from notification, Home card or Inbox) | Tag one payment in one tap          | Amount, shop, time; suggested items; split; paid for someone else                                                                                                | —                                                                        |
| **Settings** (profile icon)                           | Control                             | App lock, capture sources (SMS, notifications), prompts and quiet hours, categories and items, shop names, backup and restore, export, AI key, delete everything | —                                                                        |
| **Onboarding** (first run only)                       | Earn trust, then get out of the way | 1. What it does 2. Your data stays on this phone 3. App lock (skip) → Home. Permissions asked later, in context                                                  | —                                                                        |

Permissions are never asked during onboarding; each is asked the first time the user taps the feature that needs it, with a one-sentence reason.

## 8. Local data model

One encrypted SQLite file on the phone; money stored as integer paise; every captured payment keeps a pointer to its source so it can be re-parsed when a parser improves.

| Table          | Key fields                                                                                                                                                                                                          | Notes                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| payment        | id, amount_paise, direction (debit/credit), occurred_at, shop_id, upi_app, account_id, upi_ref, status (untagged/tagged/ignored), kind (spend/self_transfer/refund/paid_for_other), paid_for_name, settled_at, note | One row per real payment after de-duplication                 |
| item_line      | id, payment_id, item_id, qty, amount_paise                                                                                                                                                                          | Lines sum to the payment; fees are items too ("Delivery fee") |
| item           | id, name, category_id, unit, archived                                                                                                                                                                               | e.g. Cigarettes (pack), Milk (500 ml)                         |
| category       | id, name, icon, colour                                                                                                                                                                                              | Starter set + custom                                          |
| shop           | id, display_name, aliases[], upi_ids[], default_category_id                                                                                                                                                         | Merges messy payee names                                      |
| shop_item_stat | shop_id, item_id, amount_bucket, times_chosen, last_chosen_at                                                                                                                                                       | Drives suggestions and auto-tag rules                         |
| auto_rule      | id, shop_id, amount_paise, item_id, created_at, enabled                                                                                                                                                             | "Always tag this as…"                                         |
| account        | id, bank, last4, label                                                                                                                                                                                              | From SMS; used for self-transfer detection                    |
| source_event   | id, type (sms/notification/share/manual), sender, received_at, raw_text_encrypted, parser_version, payment_id                                                                                                       | Raw text kept encrypted for re-parsing; user can purge        |
| goal           | id, item_id or category_id, period, limit_paise or limit_count                                                                                                                                                      | Habit goals                                                   |
| setting        | key, value                                                                                                                                                                                                          | Prompt mode, quiet hours, lock timeout, backup schedule       |

Indexes on `payment(occurred_at)`, `payment(shop_id)`, `payment(upi_ref)`, `item_line(item_id)`. Full-text search on shop names, notes and item names.

## 9. Technical architecture and UI libraries

React Native with Expo keeps the React/TypeScript skills from v1 and is well supported by Claude Code; native Android code is needed only for SMS and notification capture. Ask Claude Code to confirm current versions before installing.

| Layer                | Choice                                                                                                  | Notes                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| App framework        | Expo (latest SDK), TypeScript, Expo Router                                                              | Use a development build, not Expo Go, because of the native capture modules                            |
| Database             | `expo-sqlite` with its `useSQLCipher` option + Drizzle ORM                                              | SQLCipher as a config-plugin option; Drizzle gives typed queries and live queries that refresh screens |
| Encryption key       | Random key generated on first run, stored with `expo-secure-store` (Android Keystore)                   | Backup password derives a separate key for backup files                                                |
| SMS capture          | Small custom Expo native module in Kotlin: reads SMS history and listens for new SMS                    | Write our own rather than depend on unmaintained libraries                                             |
| Notification capture | Custom `NotificationListenerService` in the same native module                                          | Optional; user enables it in Android settings                                                          |
| Parsing              | Pure TypeScript parser library with a test corpus of real (anonymised) SMS per bank                     | Versioned so old messages can be re-parsed                                                             |
| Tag prompts          | `expo-notifications` with action buttons                                                                | Answer from the notification without opening the app                                                   |
| App lock             | `expo-local-authentication` (fingerprint/face/PIN)                                                      | Hide content in recent-apps preview while locked                                                       |
| Share + text reading | `expo-share-intent` for the share sheet; Google ML Kit on-device text recognition (supports Devanagari) | Image never leaves the phone                                                                           |
| Backup               | `expo-file-system` + Android's folder picker; optional Google Drive upload of the encrypted file        | Google sign-in only inside the backup screen, never for the app                                        |
| Tests                | Jest for parsers and logic; Maestro for end-to-end flows on an emulator                                 | Parser corpus runs on every change                                                                     |
| Builds               | EAS Build or local Gradle build to a signed APK; GitHub Releases                                        | Keep one signing key safe; losing it blocks updates                                                    |

**UI libraries for a smooth, modern feel**

| Need            | Recommended                                                                                                       | Alternative                                                                                 |
| --------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Components      | **React Native Reusables** with NativeWind: brings shadcn/ui's components and copy-paste approach to React Native | gluestack-ui v2 (Tailwind-style via NativeWind); Tamagui if performance is the main concern |
| Styling         | NativeWind (Tailwind for React Native) with design tokens for colour, type and spacing                            | Unistyles                                                                                   |
| Animation       | React Native Reanimated + Gesture Handler; Moti for simple enter/exit animations                                  | —                                                                                           |
| Bottom sheets   | `@gorhom/bottom-sheet` (tag sheet, quick add)                                                                     | —                                                                                           |
| Long lists      | Shopify FlashList for the payments list                                                                           | Legend List                                                                                 |
| Charts          | Victory Native (Skia-based) for trends and price history                                                          | react-native-gifted-charts                                                                  |
| Icons, feedback | lucide-react-native; `expo-haptics` on tag, save and swipe                                                        | —                                                                                           |

UI Arc (used for v1) is a web library; keep it only for the marketing/download page.

## 10. Privacy, security, backup and device change

The promise is "your money data never leaves this phone unless you send it", and the build must make that literally true.

**Security**

- Whole database encrypted (SQLCipher); key in Android Keystore; raw SMS text stored encrypted and purgeable.
- Network use only for opt-in features: update check, Google Drive backup, own-key AI. Everything else works in airplane mode. No analytics SDKs, no crash reporters that send data (or an opt-in one that strips amounts and text).
- App lock with timeout; secure flag on sensitive screens so amounts don't show in the recent-apps preview.
- No account means no password database to leak.

**Permissions, asked in context with a reason**

| Permission           | When asked                                            | If denied                                         |
| -------------------- | ----------------------------------------------------- | ------------------------------------------------- |
| Read and receive SMS | When the user taps "Fill automatically from bank SMS" | Manual, share and notification capture still work |
| Notification access  | When the user enables "Detect which UPI app I used"   | App name stays "Unknown"; user can set it         |
| Post notifications   | Before the first "What was it?" prompt                | Tagging happens from the Home card                |
| Biometrics           | When the user turns on app lock                       | PIN only                                          |

**Distribution realities**

- **Sideloaded APK:** users must allow "install unknown apps" and may see Google Play Protect warnings. Mitigate with a clear download page, the source code link, checksums, and a 30-second install video.
- **Play Store later:** Google Play restricts SMS permissions; apps that don't qualify must remove them from the manifest or declare them through the Play Console. The Play build should therefore rely on notifications, share and manual capture, unless an exception is granted.

**Backup and device change**

- Daily encrypted backup to a folder the user chooses; optional Google Drive copy of the same encrypted file.
- First-run screen on a new phone offers "Restore from backup" before anything else.
- If the user forgets the backup password, the backup cannot be opened; say this plainly when it is set.
- Warn after 14 days without a successful backup.

## 11. Edge cases

Each row needs a test (parser corpus, unit test or Maestro flow) before its phase is done.

| #   | Situation                                                                                      | Expected behaviour                                                                                         |
| --- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 1   | Same payment arrives as bank SMS, UPI app notification and a shared screenshot                 | One payment; extra sources attached to it (match on UPI ref, else amount + 10-minute window)               |
| 2   | Two identical payments (₹20, same shop) within minutes                                         | Kept as two if UPI refs differ or two separate SMS exist; never merged on amount alone when refs differ    |
| 3   | Failed, declined or pending payment SMS                                                        | Ignored; a later "debited" SMS creates the payment                                                         |
| 4   | Payment debited, then refunded                                                                 | Refund linked to the original; net spend shown; item stays tagged                                          |
| 5   | Money moved between my own accounts                                                            | Marked self-transfer, not spend; asked once per account pair                                               |
| 6   | Credit card spends and bill payments                                                           | Card spend counted once; paying the card bill is a transfer, not spend                                     |
| 7   | UPI Lite, UPI autopay mandates, subscriptions                                                  | Autopay debits captured as payments; mandate setup messages ignored                                        |
| 8   | Bank changes SMS format                                                                        | Message goes to "Unrecognised" list; nothing is lost; re-parse after parser update                         |
| 9   | SMS in Hindi or another language                                                               | Parsed if the template is known; otherwise "Unrecognised"                                                  |
| 10  | Dual SIM, or SMS arrive on the other SIM                                                       | Both SIMs read                                                                                             |
| 11  | Phone was off or app killed; SMS piled up                                                      | On next open, back-fill from SMS history since the last processed message                                  |
| 12  | User denies SMS permission                                                                     | App remains fully usable with manual, share and notifications                                              |
| 13  | Battery optimisation kills background work                                                     | Detect and show a one-time tip to exclude Kharcha; back-fill covers gaps                                   |
| 14  | Paid for someone, they pay back via UPI                                                        | Suggest settling when an incoming credit from that name matches; partial payback leaves the rest owed      |
| 15  | Paid for a group (e.g. ₹600 dinner for 3)                                                      | Split into my share (own spend) and others' share (owed); no group ledger                                  |
| 16  | Quick-commerce order with discount, coupon, delivery fee, tip, partial refund for missing item | Lines + fees − discounts = paid; refund linked; user fixes if it doesn't add up                            |
| 17  | Screenshot unreadable or not a payment                                                         | Draft with whatever was read, or "Couldn't read this, add manually"                                        |
| 18  | User tags wrong item, then auto-rule kicks in                                                  | Undo on every auto-tag; editing a rule's item updates future payments only                                 |
| 19  | Shop renamed or merged                                                                         | All past payments follow; stats merged                                                                     |
| 20  | Very large history (20,000+ payments)                                                          | Lists virtualised; monthly totals cached; app opens < 1 s                                                  |
| 21  | App lock on, notification prompt arrives                                                       | Prompt shows shop and amount only if the user allowed it in settings; otherwise "New payment to tag"       |
| 22  | Forgot app PIN                                                                                 | Device fingerprint unlocks; otherwise restore from backup (data is encrypted, no reset path that skips it) |
| 23  | Lost phone without backup                                                                      | Data is gone; this is why backup reminders exist and onboarding says so                                    |
| 24  | Restore a backup onto a phone that already has data                                            | Ask: replace, or merge (de-duplicated by UPI ref)                                                          |
| 25  | Time zone or date format oddities in SMS                                                       | Parse to local time; never show future-dated payments without a warning                                    |
| 26  | Cash payments                                                                                  | Quick add with UPI app = "Cash"                                                                            |
| 27  | Business or reimbursable expenses                                                              | Tag as "Reimbursable"; excluded from own spend like paid-for-someone                                       |

## 12. Build order for Claude Code

Build the phases in order; friends get the APK after Phase C because that is the first point where Kharcha does something JustMoney doesn't.

**How to feed this to Claude Code**

1. Save this PRD as `docs/PRD.md` in a new Expo repo; keep `CLAUDE.md` short (commands, money in paise, no network calls outside opt-in features, run tests before done).
2. One phase = several sessions. Start each in plan mode with the prompt below, approve the plan, implement with tests, review with `/code-review`, commit.
3. Before Phase B, collect 50–100 real bank SMS from your own and friends' phones (anonymise names and account numbers) into `tests/sms-corpus/` with the expected result for each. Parsers are written against this corpus.
4. Test on a real Android phone from Phase B onward; emulators can't receive real bank SMS.

```
Read @docs/PRD.md: sections 2, 6 (Phase [X]), 8, 9 and the edge cases in section 11
that belong to this phase. Plan Phase [X]: files, native code (Kotlin) if any,
data changes, and the tests you'll write for each requirement ID. No code yet.
```

Durations assume part-time work; the order matters more than the weeks.

## 13. Risks, open questions and sources

| Risk                                                      | Mitigation                                                                        |
| --------------------------------------------------------- | --------------------------------------------------------------------------------- |
| JustMoney already covers capture and privacy, and is free | Compete only on items, habits and focus; or collaborate with its developer        |
| Prompt fatigue: users ignore "What was it?"               | Learned suggestions, auto-tag rules, daily-summary mode, quiet hours              |
| SMS formats vary by bank and change                       | Corpus-driven parsers, "Unrecognised" list, quick parser updates via APK releases |
| Install friction for sideloaded APKs                      | Clear download page, source link, checksums, install video; Play build later      |
| Data loss with no cloud                                   | Default-on backup reminders, restore as the first option on a new phone           |
| Scope creep toward a full finance app                     | Section 2 test: if users don't ask for it, it isn't built                         |

**Open questions**

- Talk to JustMoney's developer: share the SMS parser, contribute the item layer, or stay separate?
- Which 5 banks to support first (start with the banks your 20 beta users have)
- Is an iPhone version needed for your audience? (iPhones don't allow reading SMS; it would be manual + share only)
- Keep the web prototype as a download page only, or as a read-only viewer of exported backups?
- Open-source the app (strong trust signal for a sideloaded finance app)?

**Sources**

- [JustMoney](https://justmoney.aryasharma.in)
- [Kharcha web prototype](https://kharcha-delta-hazel.vercel.app/)
- [Expo SQLite docs](https://docs.expo.dev/versions/latest/sdk/sqlite/)
- [Expo blog: SQLite with Drizzle and live queries](https://expo.dev/blog/modern-sqlite-with-drizzle/)
- [Google Play: use of SMS or Call Log permission groups](https://support.google.com/googleplay/android-developer/answer/10208820)
