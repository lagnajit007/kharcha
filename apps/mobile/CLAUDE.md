# Kharcha Android

Local-first Android app. Spec: `docs/PRD.md` in this folder. Device setup: `docs/SETUP.md`. Expo notes: @AGENTS.md

Skills: use `mobile-app-ui-design` for any screen or UI change (4 type sizes, 2 weights, 4/8 spacing, thumb zone).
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
- No network calls. Update check, Drive backup, and a user-supplied AI key are later opt-in features and are not part of this app yet.
- The database is SQLCipher. If `PRAGMA cipher_version` is empty, refuse to open it.
- Repository writes go through `repo.ts` in one transaction each; screens change data only via `mutate()` so they refresh.
- Colours come from the theme tokens in `src/global.css` (`bg-surface`, `text-secondary`…); icons from `src/components/ui/icons.ts`.
- Type scale: `text-sm`/`text-base`/`text-2xl`/`text-5xl`, weights normal and `font-semibold` only.
- React Compiler is on: hooks that read the database must opt out with `"use no memo"` (see `src/db/provider.tsx`).
- Overlays above the navigator need `zIndex`/`elevation` and must hide the content beneath from screen readers.
- Run typecheck, lint, and test before saying a task is done.
