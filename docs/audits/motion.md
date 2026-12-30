# Kharcha Motion Smoothness Audit (`fix/motion-smoothness-v2`)

Base branch: `fix/declutter-v2` (`46bf8b4`, branched off `d2b5e1d`).
Device: `10BF7Y0ECK000SP` (`1080×2392`, `440 dpi`, supported `60 / 90 / 120 Hz`, active `60 Hz` during baseline capture).

## 1. Baseline Measurement (Sideload Release `d2b5e1d`)

Measured with `adb shell dumpsys gfxinfo app.kharcha.android reset` → scripted tab switches across Home / Payments / Items:

| Metric | Baseline (`d2b5e1d`) | Target |
|---|---:|---:|
| Cold start (`am start -W`) | **1,155 ms** (`WaitTime: 1,158 ms`) | ≤ 852–1,000 ms |
| Total frames rendered (tab switch batch) | 133 | — |
| **Janky frames** | **13 (9.77%)** | **≤ 3%** |
| p50 frame time | 13 ms | — |
| p90 frame time | 48 ms | — |
| p95 frame time | 65 ms | — |
| **p99 frame time** | **150 ms** | **≤ 32 ms** |
| Missed Vsync | 2 | 0 |
| Slow UI thread | 13 | — |

## 2. Hypothesis Matrix (Confirmed in Code & Measurement)

| ID | Hypothesis | Status | Action Taken |
|---|---|---|---|
| H1 | Synchronous `useQuery` reads with global `version` (`Home` = 17, `Payments` = 7, `Items` = 6) | **Confirmed** | **F1**: Added per-topic versions (`payments`, `items`, `settings`, `goals`) + `__DEV__` slow-read logger (`> 4 ms`). Scoped Home settings reads/writes to `["settings"]` so dismissing tips/reminders never invalidates payment queries. *(Grouped `getHomeSnapshot` deferred to follow-up to avoid risky query restructuring in one pass.)* |
| H2 | Floating dock unmounts (`return null`) when keyboard/sheet/filter opens | **Confirmed** | **F5**: Kept dock mounted inside an `Animated.View` driven by `translateY` + `opacity` with asymmetric `duration.exit`/`emphasizedAccel` and `duration.enter`/`emphasizedDecel` (`pointerEvents="none"` when hidden). |
| H3 | Tab switches use `animation: "none"` | **Confirmed** | Tracked for follow-up `TabScene` subtle fade once post-fix `gfxinfo` is re-measured. |
| H4 | Startup hand-off swaps | **Partially addressed in `d2b5e1d`** | Kept `BrandSplashOverlay` look/feel (`SplashScreen.setOptions({ duration: 0, fade: false })`). |
| H5 | Stack `contentStyle: { backgroundColor: "transparent" }` + ineffective Android `animationDuration` | **Confirmed** | **F4**: Switched root `Stack` `contentStyle` to opaque themed `activeCanvas` and removed Android `animationDuration` override. |
| H6 | Duplicate motion modules (`src/components/ui/motion.ts` & `src/theme/motion.ts`) + single `Easing.out(Easing.cubic)` curve | **Confirmed** | **F3**: Consolidated single source of truth in `src/theme/motion.ts` with asymmetric Material 3 curves (`standard`, `emphasizedDecel`, `emphasizedAccel`, `linear`) and non-overshooting springs. Added `src/theme/motion-tokens.test.ts` guard. |
| H7 | 22 `entering=`/`exiting=`/`LinearTransition` sites | **Confirmed** | Audited; kept list rows free of layout animations and aligned `Reveal` onto `duration.fade`. |
| H8 | Heavy clay illustrations | **Minor / Rejected** | `assets/illustrations/*.webp` are already compact (20–69 KB at `@2x`). |
| H9 | Always verify on sideload release | **Followed** | Baseline measured on signed sideload release `d2b5e1d`. |

## 3. Token Mapping (`src/theme/motion.ts`)

| Animated Element | Token | Curve / Spring |
|---|---|---|
| Press feedback | `duration.press` (100 ms) | `easing.standard` (`bezier(0.2, 0, 0, 1)`) |
| Chips & toggles | `duration.chip` (160 ms) | `easing.standard` / `easing.emphasizedDecel` |
| Reveal / tab fade | `duration.fade` (150 ms) | `easing.emphasizedDecel` (`bezier(0.05, 0.7, 0.1, 1)`) |
| Dock / element exit | `duration.exit` (200 ms) | `easing.emphasizedAccel` (`bezier(0.3, 0, 0.8, 0.15)`) |
| Dock / element enter | `duration.enter` (300 ms) | `easing.emphasizedDecel` |
| Sheets open / close | `sheetOpen` (320 ms) / `sheetClose` (220 ms) | `spring.sheet` (`damping: 24, stiffness: 300, mass: 1`) |
| Active indicator | — | `spring.crisp` (`damping: 24, stiffness: 320, mass: 0.9`) |
| Skeleton shimmer | `duration.shimmer` (1400 ms) | `easing.linear` |

## 4. Verification & Post-Fix Re-measurement

- `npm run typecheck`: **PASS (exit 0)**
- `npm run lint`: **PASS (exit 0, 0 errors, 0 warnings)**
- Targeted Jest suites: **5/5 suites PASS (20/20 tests)**: `motion-tokens.test.ts`, `money-card.test.tsx`, `brand-splash.test.tsx`, `bottom-sheet.test.tsx`, `db/provider.test.tsx`
- Post-fix `gfxinfo` re-measurement on `10BF7Y0ECK000SP` sideload release APK: **`NEEDS DEVICE` rebuild** (ready to build & compare on user go-ahead).
- 3 GB RAM low-end / 60 Hz locked / 120 Hz forced sweep: `NEEDS DEVICE`.
