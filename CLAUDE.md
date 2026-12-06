# Kharcha

Mobile-first PWA that tracks UPI spending at item level (what was bought, not just where).
Spec: @docs/PRD.md · Flow and IA: @docs/USER_FLOW.md · Account setup: docs/SETUP.md · Next.js notes: @AGENTS.md

The Android app lives in `apps/mobile` (its spec is `apps/mobile/docs/PRD.md` and its rules are `apps/mobile/CLAUDE.md`). These web rules do not apply there.

## Stack

Next.js 16 (App Router, TS, `src/`) · UI Arc free components in `src/components/arc/` (CSS modules + tokens)
· Tailwind only for layout, with token values · Supabase (`src/lib/supabase/{client,server}.ts`) · Vitest · Playwright.

## Commands

- `npm run dev` / `npm run build`
- `npm run typecheck` (next typegen + tsc) · `npm run lint` · `npm test` (Vitest) · `npm run e2e` (Playwright, 375×812)
- `npm run format` (Prettier) · add UI Arc items: `npx shadcn@latest add @uiarc/<name>`

## Rules

- Money is stored as integer paise, never floats. Display with Indian digit grouping (₹1,40,000).
- Every Supabase table gets row-level security. The service role key never appears in client code.
- Never log amounts, payees or screenshots.
- UI Arc free components first. Check https://uiarc.dev/llms.txt before building anything custom. Never install or rebuild Pro items.
- Colours: UI Arc semantic tokens only (`--background`, `--surface`, `--foreground`, `--border`, `--accent` …),
  e.g. `bg-[var(--surface)]`. No hex in `src/` (enforced by a test; exceptions: `src/lib/theme-colors.ts` and Google's
  brand mark `src/components/google-mark.tsx`).
  Tailwind's default palette is removed in `globals.css`.
- Theme: `data-theme` (light/dark, follows system by default) and `data-accent="blue"` on `<html>`.
- Mobile first at 375px. Signed-in pages live in `src/app/(app)/`, whose layout renders the header and
  `FloatingNav` (`src/components/ui/floating-nav.tsx`); keep 112px bottom padding so it never covers content.
- Database: migrations in `supabase/migrations/` (timestamped), tested offline with PGlite in `tests/db/`.
  Every table has RLS and a composite `(id, user_id)` FK to its parent. Apply with `npm run db:push`.
- Auth: `src/proxy.ts` refreshes the session; pages call `requireOnboardedUser()` inside `<Suspense>`
  (Cache Components makes reading cookies outside Suspense a build error).
- A PostToolUse hook (`.claude/settings.json` -> `scripts/check-edit.mjs`) lints and typechecks after every edit.
- Run typecheck, lint, test and build before saying a task is done.
