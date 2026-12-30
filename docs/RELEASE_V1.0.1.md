# Kharcha v1.0.1 (`versionCode 10`)

Production polish release building on `v1.0.0` (`versionCode 9`). **No database schema migrations** — existing encrypted data and backups upgrade seamlessly in place.

## Highlights
- **New Brand Icons & Wise-Inspired Splash**: Normalized rupee mark, Android adaptive & monochrome themed icons, and crisp light/dark splash reveal with reduced-motion support (`d2b5e1d`).
- **UX Polish & Cleaner Hierarchy**:
  - Unified glossary (`Owed to me` everywhere, `docs/audits/declutter.md`, `46bf8b4`).
  - Plain `text-sindoor` (spend up) / `text-credit` (spend down) comparison deltas without pill backgrounds on Home, Recap, and Item stats (`44c8be2`).
  - P0/P1/P2 fixes: Back-stack safety, Credit Undo, `PickerSheet`/`DeleteDataSheet` migrated to `AppBottomSheetModal`, cold-start skeleton, honest GitHub Issues feedback copy, `Change PIN` flow, non-overlapping `ItemSplitTree` stepper, and cleaner `PaymentDetail` / `Items` / `Recap` (`70aaf6a`, `ead40ce`, `7d25646`).
- **Double-Entry Prevention, Credits, Full Merchant Names & Smart Alerts**:
  - 24-hour ambiguous duplicate review banner (`Merge` / `Keep both`) + dangling ref cleanup + soft pre-save duplicate confirmation in `Add payment` (`5bd2c43`, `49c664c`).
  - Automatic fuller payee name upgrade on merge (fixes 16-char bank SMS truncation like `"Kainath Ice Crea"` → `"Kainath Ice Cream"`) while protecting user-confirmed names.
  - 1-tap incoming credit classification (`Money received`, `Paid me back`, `Self-transfer`, `Refund`, `Ignore`) + calm `Money received` row in Recap.
  - Configurable local alerts (all OFF or quiet by default, respecting App Lock privacy & quiet hours): Monthly Budget Warning (80% / 100%), Large Payment Alert, and weekly Backup/SMS Health Alerts.
- **Security & Performance**:
  - Current PIN required before replacing PIN in `Change PIN`; GitHub release URL origin validation (`49c664c`).
  - Single asymmetric Material 3 motion system (`src/theme/motion.ts`), opaque stack canvas, always-mounted animated dock, topic-based DB reactivity, and grouped `getHomeSnapshot(db)` (`14accd0`, `49c664c`).

## Verification
- `npm run typecheck`: **PASS (exit 0)**
- `npm run lint`: **PASS (exit 0, 0 errors, 0 warnings)**
- `npx jest --runInBand`: **76 / 76 suites PASS**
- `npm run doctor`: **19 / 20 PASS** (8 Expo SDK ~58 patch pins deferred)
- Tested in place via `adb install -r` on `10BF7Y0ECK000SP` (`app.kharcha.android`, Android 16).
