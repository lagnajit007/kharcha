# Kharcha UI Language (binding rules for every AI builder)

This is the binding visual specification for Kharcha mobile (React Native, Expo, NativeWind, TSX). It extends DESIGN.md, DESIGN_RULES.md and UX-PRINCIPLES.md and takes precedence over conflicting visual rules. Preserve business logic, accessibility, data protection and explicit user instructions. A visual pattern does not authorize adding a new financial action or changing stored data.

## 0. How to use this file (builder protocol)

Run this every time you build or change any element, screen or sheet:

1. Find the matching pattern in section 5. Use the existing shared component. If one exists in `src/components/ui`, you may not write a second one.
2. If no pattern fits, compose from tokens in sections 2 to 4, copying the nearest pattern's anatomy. Do not invent a new component style. If still unsure, ask in one line, do not guess.
3. Use tokens only. No raw hex, no one-off radius, spacing or font size.
4. Build light and dark together. Test at 360 dp and 200% font.
5. Run the checklist in section 9 before you say done. Attach light and dark screenshots when you can.

## 1. The look in one paragraph

Kharcha uses a near-white canvas, soft tonal surfaces, Inter type, generous spacing, and a lime selection or primary action. A single edge-to-edge lime-to-sage wash in light mode or forest wash in dark mode frames the main figure on overview screens. Use flat solid backgrounds for forms and transaction history. Reserve shadows for floating controls and sheets.

## 1b. What we borrow from the six references, and what we reject

| Ref | Borrow | Reject |
|---|---|---|
| 1. Account home, amount keypad, history | Sage canvas, big centred balance with small muted label above, delta chip, "View all >" section headers, day group labels, circular merchant avatars, type label under the amount, round back and search buttons, filter chips (selected lime), large pill keypad keys, quick-amount chips, full-width lime CTA | Send/Request/Exchange action row (not our job), "$" |
| 2. Onboarding, home, analytics | Left-aligned heavy type, dark-green pill CTA language, hide-amount eye toggle, weekly bar chart with today highlighted, soft area-fade trend line with scrub tooltip, month pill dropdown, dot + name + amount breakdown list | Full-lime onboarding screen, wallet cards |
| 3. Wallet | **Floating surface navigation pill with a lime selection**, rounded list tiles, bold uppercase-style onboarding headline energy, 3D hero art on onboarding only | Card stack, condensed display font, Visa/Mastercard imagery |
| 4. Reports | 2×2 KPI tiles (icon tile, label, big number, delta chip), segmented tab container, chart cards with a small dropdown pill, separate floating nav circles | Orange accent, green and red delta colours, card drop shadows |
| 5. Profile sheet | Sheet anatomy (close left, help right, title below), settings rows with line icon, label and chevron, hairline dividers, deep-green promo card with art and one on-card button and a dismiss X | Gradient on the promo card, people photos |
| 6. Savings | **Coloured hero area with a white sheet overlapping it**, goal rows with tinted icon tile and thin progress bar, detail page with big amount, progress and history list, two pinned bottom CTAs | Blue palette, glossy 3D bubble art, people avatars |

Rule: borrow anatomy, spacing and hierarchy. Never borrow another product's colours, logos, copy or features.

## 2. Tokens

### 2.1 Colour (unchanged from DESIGN.md unless noted)

Light: canvas `#FAFCF8`, surface `#FFFFFF`, surface-muted `#F2F5F1`, border `neem 10%`, text `#101511`, text-muted `#5B655E`, text-faint `#606A63`.
Dark: canvas `#0C110E`, surface `#151C18`, surface-muted `#1E2722`, border `white 8%`, text `#EEF2EC`, text-muted `#A3ADA6`, text-faint `#939F95`, hero card `#1B3A2F`.
Brand: lime `#B6F36A`, lime-strong `#A3E555`, lime-soft `#E6FAD0`, neem `#12332A`, neem-strong `#0B231D`, haldi `#F4B740`, haldi-soft `#FDF0D2`, sindoor `#B32D36`, sindoor-soft `#FCE4E4`, credit `#206E3B`.
Dark roles override the light palette. Use dark sindoor #FF878B, credit #5EBE78, neem foreground #B6F36A and lime-soft #233419. Keep the contrast-tested foreground values above instead of the original decorative swatches for faint, credit and error text. Always verify actual foreground/background pairs.

Lime and haldi are **fills**, never text on light. Text on lime is neem (dark mode: `#0C110E`).
Delta comparison text (no background pill): **spend down (`<` previous month)** = `credit` text (`#206E3B` light / `#5EBE78` dark), down arrow. **Spend up (`>` previous month)** = `sindoor` text (`#B32D36` light / `#FF878B` dark), up arrow. **Equal / no prior month** = `text-muted`.

### 2.2 Deltas against the current DESIGN.md (apply once, in tokens)

| Token | Was | Now | Why |
|---|---|---|---|
| `rounded-card` | 20 | **24** | The references all use larger, softer cards |
| `rounded-sheet` (top) | 28 | **32** | Same |
| `rounded-input` | 14 | **16** | Matches keypad and chip softness |
| Unselected chip | surface-muted fill | **surface fill + 1 px border** | Cleaner on sage canvas (ref 1, 2) |
| Bottom navigation | white bar, lime pill behind active icon | **Floating surface pill** (section 5.1) | Ref 3 and 4 |
| Gradients | chart only | One static overview header wash and the existing trend area fade |
| Card shadow | none | none. Floating nav, FAB and sheets only | Ref 4 shadows rejected |

### 2.3 Type (Inter, tabular numerals on every amount)

`hero` 44/46 w800 −1.5 · `title` 28/32 w700 −0.8 · `screen-title` 22/28 w700 −0.4 · `heading` 20/26 w700 · `body-strong` 16/22 w600 · `body` 16/22 w500 · `label` 14/18 w600 · `caption` 13/18 w500. Caps labels ("TODAY") are `caption` uppercase, letter-spacing +0.6, text-muted. Nothing below 12 sp.
Overview amounts use Indian grouping and 44 sp bold Inter with the symbol, rupees and paise on one baseline. Scale long values together. Other amounts use Indian grouping (₹1,40,000), ₹ at 60% size and top-aligned in `hero` and `title`, paise hidden unless non-zero, compact in charts (₹1.4L). Money out has no sign, money in is `credit` with "+".
Rule of weight: one `hero` per screen at most. Labels are quiet (text-muted), numbers are loud.

### 2.4 Space and size

4-pt scale: 4, 8, 12, 16, 20, 24, 32, 40, 56. Side padding **20**. Gap between cards **12**. Gap between sections **24**. Card inner padding **16** (hero card **20**). Row height **64**. Button **52** (compact **40**). Chip **40**. Input **48**. IconButton circle **48**. Touch targets never below 48 dp. Use a 48 dp wrapper or non-overlapping hit slop for 40 and 44 dp visuals. Heights are minimums when text grows. Content bottom padding on tab screens = system inset + 12 + actual floating nav height + 24.
Icons: lucide, 1.75 stroke, 20 dp in rows and buttons, 24 dp in nav. Colour neem (dark: text). No filled icons except the active nav icon.

### 2.5 Radius, borders, depth

Pills and chips `999` · cards **24** · sheets **32** top · inputs **16** · tiles **14** · avatars circle. Cards are `surface` + 1 px `border`. Group rows inside one card with inset hairlines (start at the text, not the edge). No card inside a card; use spacing and dividers instead.
Shadow only on: floating nav (`0 8 24 neem@16%`), FAB, sheets.

## 3. Structure rules (apply on every screen)

1. One purpose per screen, stated by the title and the first block.
2. One standout per screen (the hero amount). One primary (lime) action per screen. Selected indicators are state cues and do not count as extra actions. The FAB is the lime action on tab screens, so in-screen buttons there are secondary.
3. Max 5 blocks on Home, 7 rows per list group then "Show all", 3 visible filter chips plus "Filters".
4. Never show a block before it has something to show. Never show an empty chart.
5. Everything tappable has a pressed state (scale 0.98 or surface-muted wash), a 48 dp target and a visible result. A chevron means it navigates. A pill means it acts.
6. Pushed screens have a circular back button top-left (48, surface, 1 px border). Sheets have a grabber and a close X.
7. Screen header: back (if pushed), left-aligned `screen-title` (22 sp bold, calmer beneath the 44 sp hero amount), optional right circle button. Reserve `title` (28 sp) for standalone prompts such as Welcome, App Lock, and confirmation sheets.

## 4. Motion (cause, then effect)

Press 120 ms. Chips and toggles 200 ms. Sheets 280 ms spring (damping 20, stiffness 220). Bars grow 280 ms with 30 ms stagger on first view. Trend line draws 400 ms once. Hero number counts up only on first Home load. New payment row: slides in with a fade, once. Haptics: selection tick on chips, tabs, keypad keys; light impact on Save. Reduce-motion: no count-up, no slide, fades only. Skeletons after 400 ms, never a blank flash, circular loader only for explicit actions.

## 5. Patterns (build these exactly)

### 5.1 Floating navigation (replaces the bottom bar)
Use a detached surface capsule with a hairline and a separate ringed lime Add payment button. Use the shared dock dimensions and system insets. Hide it when a keyboard or sheet would obscure it.

Keep Home, Payments and Items in order with persistent labels, lime selection, 48 dp targets and TalkBack selection state. Preserve the current navigation and reduced-motion behaviour.

Play a single native icon animation on tab activation, plus press, search focus, filter activation or confirmed save. Keep a clear non-animated equivalent. Never confirm success on press.

### 5.2 Hero money card (Home)
Every screen and major card answers one primary question. Give the main amount or action the strongest weight, followed by at most one short supporting line. Move detail to a separate section, Recap or an explicit disclosure. Allow wrapping for accessibility.

Home centres a MonthPill, muted spending label, 44 sp hero, one optional comparison and a quiet Recap action. Keep privacy in the app bar. Use OverviewWash behind the header and hero on Home, Payments, Items, Recap, item detail, Owed and welcome. Fade to canvas by the end of the upper 42% of the screen. Light stops use #C8F58B, #E8F7D8, #FAFCF8. Dark stops use #1C422F, #173526, #0C110E. Keep refunds and averages in Recap, pending splits in their own section, and progress only for budgets and goals.

### 5.3 Section header
Left `heading`, right "View all" `label` with a chevron (tertiary, 48 dp target). 24 above, 12 below.

### 5.4 Transaction row (inside one list-group card)
Left: 44 dp circle avatar, surface-muted, merchant initials in neem `body-strong` (keep merchant monograms even after tagging; show item emoji in the subtitle instead, and real emoji on `Items` breakdown rows). Untagged: 6 dp haldi dot on the avatar's top-right. Middle: merchant `body-strong`; second line `caption` text-muted, either items ("Cigarettes × 1") or "Tap to tag" with a haldi dot, then time. Right: amount `body-strong` tabular; below it `caption` text-muted with the UPI app name ("GPay") or "Received". Credits `credit` with "+". Day groups: quiet `caption` header, sticky, no divider above. Use right-swipe acceptance only where an existing suggestion and undo handler support it. Preserve left-swipe Edit and its accessible menu alternative in Payments.

### 5.5 Chips, filters, segmented controls
- **Filter chips**: height 40, pill, 12 side padding, 8 gap, horizontal scroll. Selected = lime fill, neem text. Unselected = surface fill, 1 px border, text.
- **Segmented control** (switching a view, e.g. Items | Categories | Shops | Apps): track surface-muted pill, selected thumb = surface with 1 px border and neem text, height 44, equal widths. Text fits at 200% font by shrinking to a floor of 12 sp.
- **Item chips** (tagging): emoji plus word, suggested = lime-soft fill, selected = lime fill, exactly 3 plus "More".
- Month, app and similar pickers use `MonthPill` or a pill that opens a bottom sheet. Never a native dropdown.

### 5.6 KPI tiles (Item page, Recap)
Use up to two columns of muted tiles with 12 dp gaps and a 32 dp icon circle. Values use heading type below the main hero. Stack for large text or long amounts.

### 5.7 Breakdown list (categories, shops, apps)
Row: 10 dp category dot, name `body-strong`, amount right `body-strong`. Under: 6 dp bar in the category colour on surface-muted, width proportional to share. Max 5 rows plus "Other" with expand. Tap filters Payments.

### 5.8 Charts
- **Weekly bars**: 7 bars, radius 6, today = neem fill, other days = lime-soft, labels `caption` below, no gridlines, amount tooltip on press.
- **Trend line**: 2 px neem (dark: lime), area fade under it from 14% of the line colour to 0, end dot 8 dp lime with high-contrast ring (`onLime` / `neem` on light, dark canvas on dark). Scrub with a finger: 1 px vertical hairline, tooltip pill (lime-soft fill, neem text), selection haptic per data point. Months on the x-axis, evenly spaced, 5 labels max. Dropdown pill top-right of the chart card ("Last 6 months").
- No pie over 4 slices. No 3D charts. Axis `caption`, text-faint.

### 5.9 Goal and habit row
44 dp tile (radius 14) tinted with the category colour at 16% holding the emoji. Name `body-strong`, `caption` below ("70 packs · 12 days left"). Right: `₹1,280 of ₹1,500`. Under: 6 dp progress bar full width. Fill lime, haldi from 80%, sindoor from 100%, and the caption text changes too ("Near your limit", "Over your limit") so colour is never the only signal.

### 5.10 Detail page (item, payment)
Header: back circle left, overflow circle right. Centre block: 72 dp tinted tile with emoji, `hero` amount, caption line, optional progress bar with start and end values. Then "History" heading and a list-group card. Pinned bottom: up to two pills (one lime primary, one secondary outline) above the safe inset. Payment detail shows the receipt edge only here (DESIGN.md), never inside containers.

### 5.11 Bottom sheets
Radius 32 top, seamless top spacer (no contrasting strip bar), close IconButton left/right (48) only when needed, `title` or `heading` below, content, one primary at the bottom. Dim scrim 40%. Swipe down and Android back close. The Tag sheet: caption shop and time, `hero` amount, 3 chips plus More, secondary rows for Split and Paid for someone; tapping an item chip commits immediately with a 5 s Undo toast (no extra Save tap needed).

### 5.12 Amount entry (Add payment, edit amount)
Centre: caption "Enter amount", `hero` amount with ₹ prefix, thin lime caret. Row of quick-amount chips (learned amounts for this shop, else ₹10, ₹20, ₹50, ₹100, ₹200). In-app keypad: 3×4 grid, keys pill-shaped surface-muted, height 56, 8 gap, digits `heading`, backspace icon key. Full-width lime pill CTA "Save" at the bottom. New manual payments start with the keypad open and shop, items and note collapsed. Ask for a shop before saving. Keep edits and prefilled details accessible. The keypad replaces the system keyboard for amount only; every key has a TalkBack label and a selection haptic. Split amounts show a live remainder.

### 5.13 Settings and list rows
Leading 20 dp line icon in neem, label `body`, optional value `caption` text-muted, trailing chevron. Row height 56 (64 if two lines). Hairline dividers inset 52. Group by purpose in cards, 7 groups max at top level. Switch rows use the shared `AppSwitch`.

### 5.14 Nudge and promo cards (backup, allow SMS, update)
Show a single muted, dismissible reminder below the overview with a short title, explanation and one low-emphasis action. Keep safety-critical alerts distinct.

### 5.15 Empty, loading, error
Empty Home keeps the month and zero spend. Empty Payments keeps filters. When capture is supported, pair one primary action with a quiet alternative for manual entry or setup. Other empty states use a clay illustration 120 to 160 dp, `heading` one line, `body` text-muted one line, one action. Loading: skeletons that match the final layout (same heights and radii). Error: plain sentence about what happened and what to do, one action, no jargon.

### 5.16 Onboarding and lock
Onboarding (3 screens max): canvas background, clay art top 50%, `title` headline (two lines max), `body` text-muted, 3 progress dots (active = neem, elongated), lime pill CTA, "Skip" tertiary top-right, back chevron top-left from screen 2. Lock: canvas, mark centred, "Unlock Kharcha", large fingerprint secondary pill, no amounts anywhere.

## 6. Imagery

3D clay art only (lime, deep green, turmeric, cream), transparent, 2 sizes, light and dark safe. Allowed on onboarding, empty states, nudge cards and the recap header. Never behind data, never as decoration on lists, no people, no gradients, no stock coins. UPI app logos 14 to 16 dp in rows only.

## 7. Copy

Plain, short, specific, neutral. "₹1,440 on cigarettes this month", "Nothing to tag", "Tag 3 more to see trends". No exclamation marks, no "Seamlessly", no "Oops". Button labels are verbs ("Save", "Allow SMS", "Back up now"). Every screen title says what the screen is for.

## 8. Never do this

Blue or orange accents. Green and red delta chips. Gradients outside overview headers and charts. Card shadows. Glass or blur. Emoji as UI chrome (only on item chips, tagged avatar tiles and item tiles). Icons without labels (except in the nav and IconButtons with accessibility labels). Photos or avatars of people. A second primary button. A card inside a card. Zig-zag or receipt edges inside containers. Dropdowns that are not sheets. A tappable-looking element with no action. Raw hex, magic numbers, or a one-off component.

## 9. Pre-merge checklist

- [ ] Pattern from section 5 used, shared component reused, nothing duplicated
- [ ] Tokens only (lint rule for raw hex passes)
- [ ] One hero number, one lime action, hairlines instead of boxes
- [ ] Light and dark both checked; contrast at least 4.5:1 for text
- [ ] 360 dp wide, 200% font, TalkBack labels, reduce-motion fallback
- [ ] Every tappable element has pressed state, 48 dp target and a visible result
- [ ] Loading, empty, error and permission-denied states exist
- [ ] Amounts: tabular, Indian grouping, never truncated
- [ ] Copy follows section 7
- [ ] Screenshots attached (light and dark), or listed as NEEDS DEVICE

## 10. Repository instruction

```
## UI rule (mandatory)
Before building or changing any screen, component or sheet, read apps/mobile/UI_LANGUAGE.md and follow it exactly.
Use the existing patterns and tokens. Do not invent new component styles. If a pattern is missing, compose the nearest one and say so in the report.
```
