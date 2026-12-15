# Visual Asset Manifest & Generation Briefs

Keep native Lucide icons (`src/components/ui/icons.ts`) and geometric primitives wherever possible. Illustrations are rendered via `IllustrationView` / `Illustration` (`src/components/kharcha/illustrations.tsx`) with `expo-image`, reduced-motion awareness, and dark-mode surface adaptation where needed.

## Existing Assets

| Asset Key / Path | Placement | Format & Dimensions | Status |
| --- | --- | --- | --- |
| `android-icon-monochrome.png` (+ `mipmap-*/ic_launcher_monochrome.webp`) | Android launcher themed icon | RGBA PNG (`432x432`) & lossless WebP (`108`–`432 px`) with transparent `₹` cutout | **Updated in Step 1** |
| `welcomeLedger` (`assets/images/illustrations/welcome-ledger.png`) | Onboarding step 1 | Transparent PNG | Verified in app |
| `privacyShield` (`assets/images/illustrations/privacy-shield.png`) | Onboarding step 2 | Transparent PNG | Verified in app |
| `appLockVault` (`assets/images/illustrations/app-lock-vault.png`) | Onboarding step 3 | Transparent PNG | Verified in app |
| `emptyHomeSms` (`assets/images/illustrations/empty-home-sms.webp`) | Home empty state | Transparent WebP (`44 KB`) with subtle dark surface plate | Verified in app |
| `emptyPaymentsLedger` (`assets/images/illustrations/empty-payments-ledger.png`) | Payments empty state | Transparent PNG (`35 KB`) | Candidate to refresh as clay WebP `@1x`/`@2x` |
| `emptyItemsStack` (`assets/images/illustrations/empty-items-stack.png`) | Items empty state | Transparent PNG (`27 KB`) | Candidate to refresh as clay WebP `@1x`/`@2x` |
| `searchNoResults` (`assets/images/illustrations/search-no-results.png`) | Payments search no results | Transparent PNG (`24 KB`) | Candidate to refresh as clay WebP `@1x`/`@2x` |
| `unrecognisedInbox` (`assets/images/illustrations/unrecognised-inbox.png`) | Unrecognised messages empty | Transparent PNG (`23 KB`) | Candidate to refresh as clay WebP `@1x`/`@2x` |
| `itemsLocked` (`assets/illustrations/items-locked[@2x].webp`) | Items locked Trends preview | Transparent WebP `512`/`1024 px` (`13–16 KB`) | Verified in `beta.3` |
| `owedEmpty` (`assets/illustrations/owed-empty[@2x].webp`) | Owed timeline empty state | Transparent WebP `512`/`1024 px` (`12–16 KB`) | Verified in `beta.3` |
| `genericError` (`assets/illustrations/generic-error[@2x].webp`) | Error fallback screen | Transparent WebP `512`/`1024 px` (`11–14 KB`) | Verified in `beta.3` |

## Shared Clay Prompt Style Block
> Soft 3D clay render, rounded chunky forms, matte material with subtle soft-touch finish, gentle studio lighting with a faint contact shadow, deep forest green (#12332A), bright lime (#B6F36A), turmeric gold (#F4B740) and warm cream paper accents, centred single composition, plain flat white background, generous empty margin, no text, no logos, no people, 1:1.

Export target for every illustration below: transparent cutout WebP at `1024x1024` (`@2x`) and `512x512` (`@1x`), `<= 60 KB`, wired in `src/components/kharcha/illustrations.tsx` (`resizeMode="contain"`), legible on both `#F4F6EF` light and `#0C110E` dark canvases.

## Missing Illustration Generation Briefs

1. **`to-tag-clear[@2x].webp`**
   - **Purpose:** Calm confirmation mark inside compact empty `To tag` row.
   - **Target screen & placement:** Home (`src/app/(tabs)/index.tsx`) & To-tag header (`96 px` display size).
   - **Composition:** A tiny lime (`#B6F36A`) rounded tag with a crisp cream/forest check mark resting on a warm cream card. Readable at small size.
2. **`goals-empty[@2x].webp`**
   - **Purpose:** Show monthly habit tracking concept without alarm framing.
   - **Target screen & placement:** Items → Habit goals empty state (`src/app/(tabs)/items.tsx`, shown when `goals.length === 0`).
   - **Composition:** A forest-green (`#12332A`, lightened trim for dark canvas separation) round target dial with a lime (`#B6F36A`) needle and a turmeric gold (`#F4B740`) rupee coin beside it.
3. **`recap-hero[@2x].webp`**
   - **Purpose:** Visual anchor at the top of the 1st-of-month recap receipt.
   - **Target screen & placement:** Monthly recap (`src/app/recap.tsx`, above spending hero total).
   - **Composition:** A cream paper receipt scroll curling out of a compact forest-green phone, paired with a lime rupee coin and a small gold 3-bar chart embossed on the receipt.
4. **`capture-sms[@2x].webp`**
   - **Purpose:** Reinforce automatic local bank alert capture without promising full UPI coverage.
   - **Target screen & placement:** Fill automatically (`src/app/capture.tsx` pre-permission header).
   - **Composition:** A forest-green phone displaying a lime speech bubble holding a gold rupee coin inside, with a small shield charm beside it.
5. **`backup-done[@2x].webp`**
   - **Purpose:** Calm reassurance after writing an encrypted `.kharcha` backup.
   - **Target screen & placement:** Backup & restore (`src/app/backup.tsx` success state / card).
   - **Composition:** A forest-green vault box with a glowing lime check mark on the door and a gold key resting in front.

## Brand Marketing Extras (Flat Vector Style)
1. **Play Store feature graphic:** `1024x500` PNG/WebP — flat forest-green (`#12332A`) canvas, lime shield-and-₹ mark on the left, cream phone outline on the right, generous whitespace, zero text.
2. **GitHub Release banner:** `1280x640` PNG/WebP — matching layout scaled cleanly for GitHub social preview / release headers.
