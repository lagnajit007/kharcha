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
npx supabase login          # opens the browser
npm run db:link -- --project-ref <your-project-ref>   # ref is in the project URL
```

After M1 adds migrations: `npm run db:push` applies them to the linked (remote) project, `npm run db:types` regenerates
`src/lib/supabase/database.types.ts`.

## 4. Google sign-in (needed for M1)

1. Google Cloud Console → **APIs & Services → Credentials → Create OAuth client ID** → Web
   application.
2. Authorised redirect URI: `https://<your-project-ref>.supabase.co/auth/v1/callback`.
3. Supabase → **Authentication → Sign In / Providers → Google**: paste the client ID and secret,
   enable.
4. Supabase → **Authentication → URL Configuration**:
   - Site URL: your Vercel production URL.
   - Redirect URLs: `http://localhost:3000/**` and `https://*-lagnajit007s-projects.vercel.app/**`
     (preview deployments).

## 5. Vercel

1. Vercel is building this repo in **two** projects (`kharcha` and `lagnajit007-kharcha`). Keep one
   and delete the other, or every push deploys twice.
2. In the one you keep: **Settings → Environment Variables** → add the three variables from step 2
   for Production and Preview. Mark `SUPABASE_SERVICE_ROLE_KEY` as sensitive.
3. Redeploy, then open the URL on your phone and try **Add to Home screen**.
