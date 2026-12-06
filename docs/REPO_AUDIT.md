# Repository Audit (`kharcha`)

Audit performed in `D:\Kbeta` on branch `beta/mobile-rc1` before publishing `v1.0.0-beta.1` and merging into `main`.

## Directory & Artifact Decisions

| Path / Artifact | Approximate Size | Classification | Decision & Rationale |
| --- | --- | --- | --- |
| `src/`, `public/`, `scripts/`, `supabase/`, `tests/`, root Next.js configs | ~595 KB (excluding `node_modules`/`.next`) | **KEEP** | Active Next.js 16 web application and Vercel root deployment layout. Keeping at repo root avoids breaking existing Vercel project configuration (`README.md` documents both Android release and web development). |
| `apps/mobile/src/`, `assets/`, `plugins/`, `modules/` | Active mobile codebase | **KEEP** | Kharcha Android Expo / React Native (`1.0.0-beta.1`) source, tests, SQLCipher persistence, native Kotlin `kharcha-sms` module, and `sideload`/`play` config plugin. Optimized Home artwork (`empty-home-sms.webp`) is `44,912` bytes (< 150 KB). |
| `services/feedback-api/` | ~11.5 KB | **KEEP** | Optional standalone Vercel serverless endpoint for Google Sheets beta feedback with Node test suite. |
| `docs/audits/{accessibility,security}.md`, `docs/{BETA_SCOPE,BLOCKED,PROGRESS,DECISIONS,BETA_BLUEPRINT,PRD,USER_FLOW,SETUP,VOICE,COPY_INVENTORY}.md` | ~1.1 MB | **KEEP & UPDATE** | Product spec, release audits, decisions, progress, and honest blocked-items log (updated to reflect sideload `Kharcha.apk` release). |
| `.tools/` (Android/bundle helper cache) | `501,585,644` bytes | **MOVE & IGNORE** | Moved out of repo to `D:\Kbeta-archive\.tools`; rule added to root `.gitignore` (`/.tools/`). |
| `apps/mobile/android.prebuild-backup/` | `78,790,643` bytes | **MOVE & IGNORE** | Stale prebuild backup moved to `D:\Kbeta-archive\android.prebuild-backup`; rule added to root `.gitignore`. |
| `apps/mobile/docs/{ARCHITECTURE,PROGRESS,README,SCREEN_UX_SPEC}.md` | `84,209` bytes | **MOVE** | Uncommitted scratch/duplicate mobile docs moved to `D:\Kbeta-archive\apps-mobile-untracked-docs`. |
| `apps/mobile/tests/ocr-fixtures/` | `321,712` bytes | **MOVE & IGNORE** | Unshipped OCR test fixtures moved to `D:\Kbeta-archive\ocr-fixtures`. |
| `apps/mobile/assets/images/illustrations/empty-home-sms.png` | `24,446` bytes | **REPLACE & ARCHIVE** | Legacy PNG moved to `D:\Kbeta-archive\empty-home-sms-old.png`; replaced in git by compressed `empty-home-sms.webp` (`44,912` bytes). |
| `apps/mobile/assets/images/brand/primary-shield-reference.png` | `9,318` bytes | **MOVE** | Design reference screenshot moved out of runtime assets to `D:\Kbeta-archive\primary-shield-reference.png`. |
| `apps/mobile/tests/sms-corpus/{negative,sbi}.json` | Synthetic corpus | **SCRUB & KEEP** | Scrubbed synthetic numeric/email patterns in `negative.json`; confirmed `sbi.json` contains zero real emails/accounts (`sbi emails: null`). |
| `apps/mobile/android/`, `node_modules/`, `.next/`, `*.apk`, `*.jks`, `hs_err_pid*` | Local build artifacts | **IGNORE** | Excluded via root `.gitignore` and `apps/mobile/.gitignore`; never tracked in git. Release keystore lives outside repo at `D:\Kbeta-secrets\kharcha-release.jks` (backed up to `D:\Kharcha Backup\`). |
| Root `README.md`, `SECURITY.md`, `CHANGELOG.md`, `.gitattributes` | Docs & git hygiene | **ADD / UPDATE** | Public release documentation, Play Protect sideload guide, vulnerability policy, changelog, and LF/binary git attributes. |

## Secrets & History Hygiene
- Scanned git history (`git log --all`) and tracked files (`git grep`) for keystores, tokens, private keys, API keys, and raw phone/account numbers: **0 real secrets or credentials found**.
- Confirmed zero `.apk`, `.aab`, `.jks`, `.keystore`, `.pem`, `.env.local`, or QA screenshots are tracked by git.
