# Setup: Supabase, Google sign-in, Vercel

One-time account steps that can't be done from the repo. The repo side is ready: Supabase CLI
(`npx supabase`), `supabase/config.jsonc`, client helpers in `src/lib/supabase/`, and `.env.example`.

## 1. Create the Supabase project

1. Go to <https://supabase.com/dashboard> → **New project**.
2. Name: `kharcha`. Region: **South Asia (Mumbai)** — closest to users (PRD §9).
3. Choose a strong database password and keep it in your password manager. You'll need it for
   `db:link`.
4. Plan: Free. Note: free projects pause after a week with no activity (PRD §9).

## 2. Copy the keys into `.env.local`

Dashboard → **Project Settings → API**:

```bash
cp .env.example .env.local
```

| `.env.local` variable           | Where to find it                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | Project URL                                                                           |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `anon` / publishable key                                                              |
| `SUPABASE_SERVICE_ROLE_KEY`     | `service_role` / secret key — server only, never commit or prefix with `NEXT_PUBLIC_` |

`.env.local` is git-ignored.

## 3. Link the CLI (needed for migrations in M1)

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
```

`YOUR_PROJECT_REF` is the part of your Supabase URL before `.supabase.co`. (Call the CLI directly here:
`npm run db:link -- --project-ref …` makes npm swallow the `--project-ref` flag.)

Apply migrations to the linked (remote) project and refresh the TypeScript types:

```bash
npm run db:push    # shows the migrations and asks you to confirm
npm run db:types   # regenerates src/lib/supabase/database.types.ts
```

Migrations live in `supabase/migrations/` and are tested offline in PGlite by `npm test`
(`tests/db/`), so a failing migration shows up before it reaches the real database.

## 4. Google sign-in (needed for M1)

1. Google Cloud Console → **APIs & Services → Credentials → Create OAuth client ID** → Web
   application.
2. Authorised redirect URI: `https://<your-project-ref>.supabase.co/auth/v1/callback`.
3. Supabase → **Authentication → Sign In / Providers → Google**: paste the client ID and secret,
   enable.
4. Supabase → **Authentication → URL Configuration**:
   - Site URL: your Vercel production URL.
   - Redirect URLs: `http://localhost:3000/**`, your production URL followed by `/**`, and
     `https://*-lagnajit007s-projects.vercel.app/**` (preview deployments). The app sends Google
     back to `/auth/callback` on whichever of these it is running on.

## 6. Tests that use the real project (optional)

Both create throwaway accounts in your Supabase project using the service-role key, and are off by
default:

- `RUN_LIVE_DB_TESTS=1 npm test -- live` — creates two users, checks one can't read the other's
  rows, deletes both.
- `E2E_SIGNED_IN=1 npm run e2e` — (re)creates one test user, `e2e@kharcha.test`, with a random
  password each run, and runs the signed-in app tests as that user. Its session cookies are written
  to `playwright/.auth/` (git-ignored).

## 5. Vercel

1. Vercel is building this repo in **two** projects (`kharcha` and `lagnajit007-kharcha`). Keep one
   and delete the other, or every push deploys twice.
2. In the one you keep: **Settings → Environment Variables** → add the three variables from step 2
   for Production and Preview. Mark `SUPABASE_SERVICE_ROLE_KEY` as sensitive.
3. Redeploy, then open the URL on your phone and try **Add to Home screen**.
