# Kharcha Android

Local-first Android app. Spec: `docs/PRD.md` in this folder. Device setup: `docs/SETUP.md`. Expo notes: @AGENTS.md

Follow @DESIGN_RULES.md, @DESIGN.md, and @UX-PRINCIPLES.md for UI/UX, product behaviour, and visuals; run the checklists in `DESIGN_RULES.md` §18 and `UX-PRINCIPLES.md` §10 before saying a screen is done.

## Mandatory UI/UX Guidelines

Before implementing, generating, or modifying any UI/UX for Kharcha, read and follow `DESIGN_RULES.md` and `UI_LANGUAGE.md`. The latter is the current surface-pattern guide for spacing, component anatomy, states, and motion; keep the app's product behavior, approved tokens, and equal three-destination navigation intact.
Treat it as the persistent design and implementation standard across all screens and features.
Where `DESIGN_RULES.md` and `DESIGN.md` intersect: keep `DESIGN.md`'s approved tokens/palette/typography, and follow `DESIGN_RULES.md` for navigation layout (equal 3-tab bar with FAB above the bar), progressive disclosure (date-period + filter sheet), and merchant avatar rules.
These override the general `mobile-app-ui-design` skill wherever they differ (e.g. DESIGN.md's 7-step type scale).
`android-development` is for native Kotlin/Compose work (e.g. a native module for Phase B); this app's UI is React Native.

The Next.js app at the repo root is a separate product; do not apply its UI Arc or Supabase rules here.

## Commands

Run these from `apps/mobile`:

- `npx expo start` · `npx expo run:android` (development build; SQLCipher does not run in Expo Go)
- `npm run typecheck` · `npm run lint` · `npm test` (Jest: logic + database) · `npm run format`
- `npm run db:generate` after changing `src/db/schema.ts` (Drizzle migrations in `drizzle/`; FTS is a custom migration)
- `maestro test .maestro/<flow>.yaml` for end-to-end flows on a connected phone
- Install packages with `npx expo install <pkg>` (SDK-compatible versions). Expo SDK 58 needs Node 22.13+.

## Layout

- `src/db/` schema, migrations runner (`client.ts`: SQLCipher key from SecureStore), `repo.ts` (all reads and writes, synchronous Drizzle), `provider.tsx` (`useDb`, `useQuery`, `mutate`)
- `src/lib/` pure logic (money, split, days in IST, PIN hashing, starter data) · `src/lock/` app lock
- `src/app/` Expo Router screens: `(tabs)` Home / Payments / Items, `welcome`, `settings`, `manage-items`, `lock-setup`
- Database tests run the real migrations on sql.js (no FTS5 there, so search uses FTS4 everywhere)

## Rules

- Money is integer paise. Display with Indian grouping (₹1,40,000). Never log amounts, payees, notes, or message text.
- Core rendering and transaction flows must work 100% offline. Optional unauthenticated public merchant logo discovery (Simple Icons / verified website favicons) may run asynchronously in the background when enabled, with zero API keys in the bundle and without sending transaction narrations, amounts, or references. Update check, Drive backup, and a user-supplied AI key are later opt-in features and are not part of this app yet.
- The database is SQLCipher. If `PRAGMA cipher_version` is empty, refuse to open it.
- Repository writes go through `repo.ts` in one transaction each; screens change data only via `mutate()` so they refresh.
- Colours come from the DESIGN.md tokens in `src/global.css` / `tailwind.config.js` (`bg-canvas`, `bg-surface`, `text-text-muted`, `bg-lime`, `text-neem`…); icons from `src/components/ui/icons.ts`.
- Type: use the `Text` variants from DESIGN.md §3 (hero, title, heading, body-strong, body, label, caption); amounts via `Money` (tabular numbers).
- React Compiler is on: hooks that read the database must opt out with `"use no memo"` (see `src/db/provider.tsx`).
- Overlays above the navigator need `zIndex`/`elevation` and must hide the content beneath from screen readers.
- Run typecheck, lint, and test before saying a task is done.
