# Kharcha Beta Copy Inventory

Read-only inventory of beta-visible user-facing strings audited against `docs/VOICE.md` and `BETA_BLUEPRINT.md` §7a / §12 (`C1`-`C8`).

| Screen / Module | Location | Copy | Type | Status |
| --- | --- | --- | --- | --- |
| Onboarding (`welcome.tsx`) | Step 0 title | `Track what your UPI payments bought` | Heading | Approved |
| Onboarding (`welcome.tsx`) | Step 0 body | `Add payments yourself and tag what each one bought.` | Body | Rewritten (removed bank SMS claim for manual beta) |
| Onboarding (`welcome.tsx`) | Step 1 title | `Your data stays on this phone` | Heading | Approved |
| Onboarding (`welcome.tsx`) | Step 1 body | `Nothing is read from your phone. You add payments yourself.` | Body | Rewritten (matches blueprint §2) |
| Onboarding (`welcome.tsx`) | Step 2 title | `Lock Kharcha with PIN or fingerprint` | Heading | Approved |
| Onboarding (`welcome.tsx`) | Step 2 body | `Optional protection you can turn on or off anytime in Settings.` | Body | Approved |
| Onboarding (`welcome.tsx`) | Primary / secondary | `Next`, `Set PIN`, `Skip for now`, `Restore from backup` | Buttons | Approved |
| Home (`(tabs)/index.tsx`) | Empty state | `Add your first payment` / `Bank SMS capture is not in this beta. You add payments yourself.` / `Add payment` | Empty | Approved |
| Home (`money-card.tsx`) | Period label | `Spent in {Month} so far` / `Spent in {Month}` | Label | Approved |
| Home (`home-comparison.ts`) | Comparison | `Nothing spent yet this month`, `First month on Kharcha`, `Nothing spent by {day} last month`, `Same as {prev}`, `{₹} more/less than {prev}`, `Refunds exceed spending` | Body | Approved |
| Home (`(tabs)/index.tsx`) | To-tag / Recent | `Nothing to tag`, `All caught up`, `Top category`, `Top item`, `Owed to me`, `Top items`, `Recent` | Headings | Approved |
| Quick Add (`quick-add-button.tsx`) | FAB | `Add payment` | Button | Approved |
| Payments (`(tabs)/payments.tsx`) | Empty / Search | `No payments yet`, `No payments found`, `Search merchant, item or note`, `Filters`, `Clear all` | UI | Approved |
| Payment Detail (`payments-ui.tsx`) | Split guard | `Items stay as bought. Split a payment before tagging items.` | Error | Approved |
| Payment Detail (`owed-form.tsx`) | Split sheet | `Owed to me`, `Friend / personal`, `Work / reimbursable`, `Full amount`, `Group split`, `Your own share (₹)`, `Save · {₹} owed` | Sheet | Approved |
| Items (`(tabs)/items.tsx`) | Empty | `Your top items will show here` / `Tag 5 payments to see where your money buys most.` | Empty | Approved |
| Settings (`settings.tsx`) | Appearance | `Theme`, `System default`, `Light`, `Dark` | Settings | Approved |
| Settings (`settings.tsx`) | App lock | `Lock Kharcha`, `PIN or fingerprint; hides amounts in recent apps`, `Fingerprint or face`, `Lock after leaving the app` | Settings | Approved |
| Settings (`settings.tsx`) | Capture | `Bank SMS capture` / `Not in this beta. Add payments manually.` | Settings | Approved |
| Settings (`settings.tsx`) | Shop names | `Shop names` / `Rename shops or merge duplicates` | Settings | Rewritten (removed bank SMS reference) |
| Settings (`settings.tsx`) | Danger zone | `Delete everything?` / `All Kharcha payments, shops, rules, goals, and captured messages on this phone will be erased...` / `Keep my data` / `Delete everything` | Confirm | Approved |
| App lock setup (`lock-setup.tsx`) | Recovery | `If you forget it, use fingerprint or face unlock if enabled. Otherwise, you’ll need to reinstall Kharcha and restore a backup; changes since that backup will be lost.` | Helper | Approved |
| App lock (`lock.tsx`) | Throttle | `Too many tries. Try again in ...` | Error | Approved |
| Backup (`backup.tsx`) | Disclosures | `Backups include payments, items, shops and settings. They do not include SMS or capture review history, shop logos, or your app-lock settings.` | Helper | Approved |
| Backup (`backup.tsx`) | Password limit | `If you forget it, the backup cannot be opened — Kharcha cannot recover it.` | Helper | Approved |
| Backup (`backup.tsx`) | Replace confirm | `Replace all Kharcha data?` / `This replaces {N} payments with {M} from the backup...` | Confirm | Updated for B5 |
| About (`about-content.ts`) | Product & data | `Shows what your UPI payments actually bought.` / `Your payment data is stored on this phone in an encrypted database.` | Body | Approved (founder note & support contact omitted in `BLOCKED.md`) |
| Updates (`updates.ts`) | No release | `No public Kharcha release is available yet.` | Error | Approved |
| Feedback (`feedback.tsx`) | States | `Send feedback`, `Thanks. We got it.`, `No connection. Your message is saved here. Try again when online.`, `Couldn't send. Try again, or share by email` | Feedback | Added in Phase 5 |
