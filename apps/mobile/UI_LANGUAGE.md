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

Kharcha looks like a calm, expensive fintech app: a pale sage canvas, white rounded surfaces, one bright lime used only for the thing you should tap, deep forest green for weight and brand, heavy tabular numbers as the hero of every screen, generous space, thin hairlines instead of boxes, pill-shaped controls, and a floating dark navigation pill. Depth comes from tone and spacing, with no glass or decorative gradients. Only floating controls and sheets cast shadows. Soft 3D clay art appears only on empty states, onboarding and nudge cards.

## 1b. What we borrow from the six references, and what we reject

| Ref | Borrow | Reject |
|---|---|---|
| 1. Account home, amount keypad, history | Sage canvas, big centred balance with small muted label above, delta chip, "View all >" section headers, day group labels, circular merchant avatars, type label under the amount, round back and search buttons, filter chips (selected lime), large pill keypad keys, quick-amount chips, full-width lime CTA | Send/Request/Exchange action row (not our job), "$" |
| 2. Onboarding, home, analytics | Left-aligned heavy type, dark-green pill CTA language, hide-amount eye toggle, weekly bar chart with today highlighted, soft area-fade trend line with scrub tooltip, month pill dropdown, dot + name + amount breakdown list | Full-lime onboarding screen, wallet cards |
| 3. Wallet | **Floating dark navigation pill with a lime active circle**, rounded list tiles, bold uppercase-style onboarding headline energy, 3D hero art on onboarding only | Card stack, condensed display font, Visa/Mastercard imagery |
| 4. Reports | 2×2 KPI tiles (icon tile, label, big number, delta chip), segmented tab container, chart cards with a small dropdown pill, separate floating nav circles | Orange accent, green and red delta colours, card drop shadows |
| 5. Profile sheet | Sheet anatomy (close left, help right, title below), settings rows with line icon, label and chevron, hairline dividers, deep-green promo card with art and one on-card button and a dismiss X | Gradient on the promo card, people photos |
| 6. Savings | **Coloured hero area with a white sheet overlapping it**, goal rows with tinted icon tile and thin progress bar, detail page with big amount, progress and history list, two pinned bottom CTAs | Blue palette, glossy 3D bubble art, people avatars |

Rule: borrow anatomy, spacing and hierarchy. Never borrow another product's colours, logos, copy or features.

## 2. Tokens

### 2.1 Colour (unchanged from DESIGN.md unless noted)

Light: canvas `#F4F6EF`, surface `#FFFFFF`, surface-muted `#ECEFE6`, border `neem 10%`, text `#101511`, text-muted `#5B655E`, text-faint `#606A63`.
Dark: canvas `#0C110E`, surface `#151C18`, surface-muted `#1E2722`, border `white 8%`, text `#EEF2EC`, text-muted `#A3ADA6`, text-faint `#939F95`, hero card `#1B3A2F`.
Brand: lime `#B6F36A`, lime-strong `#A3E555`, lime-soft `#E6FAD0`, neem `#12332A`, neem-strong `#0B231D`, haldi `#F4B740`, haldi-soft `#FDF0D2`, sindoor `#B32D36`, sindoor-soft `#FCE4E4`, credit `#206E3B`.
Dark roles override the light palette. Use dark sindoor #FF878B, credit #5EBE78, neem foreground #B6F36A and lime-soft #233419. Keep the contrast-tested foreground values above instead of the original decorative swatches for faint, credit and error text. Always verify actual foreground/background pairs.

Lime and haldi are **fills**, never text on light. Text on lime is neem (dark mode: `#0C110E`).
Delta chips (replaces the green/red of the references): **spend down** = lime-soft fill, neem text, down arrow. **Spend up** = haldi-soft fill, neem text, up arrow. Never red for ordinary spending.

### 2.2 Deltas against the current DESIGN.md (apply once, in tokens)

| Token | Was | Now | Why |
|---|---|---|---|
| `rounded-card` | 20 | **24** | The references all use larger, softer cards |
| `rounded-sheet` (top) | 28 | **32** | Same |
| `rounded-input` | 14 | **16** | Matches keypad and chip softness |
| Unselected chip | surface-muted fill | **surface fill + 1 px border** | Cleaner on sage canvas (ref 1, 2) |
| Bottom navigation | white bar, lime pill behind active icon | **Floating neem pill** (section 5.1) | Ref 3 and 4 |
| Gradients | none | none, **except** one fade under a trend line (section 5.8) | Ref 2 |
| Card shadow | none | none. Floating nav, FAB and sheets only | Ref 4 shadows rejected |

### 2.3 Type (Inter, tabular numerals on every amount)

`hero` 44/46 w800 −1.5 · `title` 28/32 w800 −0.8 · `heading` 20/26 w700 · `body-strong` 16/22 w600 · `body` 16/22 w500 · `label` 14/18 w600 · `caption` 12/16 w500. Caps labels ("TODAY") are `caption` uppercase, letter-spacing +0.6, text-muted. Nothing below 12 sp.
Numbers: Indian grouping (₹1,40,000), ₹ at 60% size and top-aligned in `hero` and `title`, paise hidden unless non-zero, compact in charts (₹1.4L). Money out has no sign, money in is `credit` with "+".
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
7. Screen header: back (if pushed), centred title `heading`, optional right circle button. Tab screens: left-aligned `title`.

## 4. Motion (cause, then effect)

Press 120 ms. Chips and toggles 200 ms. Sheets 280 ms spring (damping 20, stiffness 220). Bars grow 280 ms with 30 ms stagger on first view. Trend line draws 400 ms once. Hero number counts up only on first Home load. New payment row: slides in with a fade, once. Haptics: selection tick on chips, tabs, keypad keys; light impact on Save. Reduce-motion: no count-up, no slide, fades only. Skeletons after 400 ms, never a blank flash, circular loader only for explicit actions.

## 5. Patterns (build these exactly)

### 5.1 Floating navigation (replaces the bottom bar)
Use a detached horizontal dock, 16 dp from each side, 12 dp above the safe inset. The left navigation capsule is 64 dp tall with 32 dp radius, neem fill in light mode, surface-muted plus a 1 dp border in dark mode. The separate lime Add payment circle is 56 dp, 8 dp to its right, vertically centred. Use a neem plus (on-lime in dark mode), an Add payment accessibility label and long-press hint. Show it on Home, Payments and Items. Open the existing payment form directly and retain the originating tab. Do not duplicate it in an empty state.

Keep three destinations in order. Home uses a house, Payments a receipt and Items a four-tile grid. Give each a 48 dp minimum hit target. Slide a 44 dp lime circle behind the selected 24 dp icon over 175 ms. Fade only the selected label in beside it, 12 sp white. Inactive icons use white at 64% on neem, text-muted in dark mode. Let the bar grow and stack the active label below its icon where needed for enlarged fonts. Change content immediately. TalkBack announces every name and selected state. Hide the dock for the keyboard, sheets and pushed pages. Avoid movement under reduced motion.

Play a single native icon animation on tab activation, plus press, search focus, filter activation or confirmed save. Keep a clear non-animated equivalent. Never confirm success on press.

### 5.2 Hero money card (Home)
`neem` card, radius 24, padding 20, the only dark block on a light screen. Top row: caption "Spent in December" (white 72%) left, `MonthPill` hero tone right. Number: `hero` white. Below: delta chip (lime fill, neem text, arrow plus "12% vs November"). Optional 4 dp progress line (lime on white 15%) when a budget or goal exists. Top-right eye button toggles hiding amounts (shows ••••, persisted setting, applies app-wide).

### 5.3 Section header
Left `heading`, right "View all" `label` with a chevron (tertiary, 48 dp target). 24 above, 12 below.

### 5.4 Transaction row (inside one list-group card)
Left: 44 dp circle avatar, surface-muted, merchant initials in neem `body-strong`; once tagged it shows the item emoji instead. Untagged: 6 dp haldi dot on the avatar's top-right. Middle: merchant `body-strong`; second line `caption` text-muted, either items ("Cigarettes × 1") or "Tap to tag" with a haldi dot, then time. Right: amount `body-strong` tabular; below it `caption` text-muted with the UPI app name ("GPay") or "Received". Credits `credit` with "+". Day groups: caps `caption` header, sticky, no divider above. Use right-swipe acceptance only where an existing suggestion and undo handler support it. Preserve left-swipe Edit and its accessible menu alternative in Payments.

### 5.5 Chips, filters, segmented controls
- **Filter chips**: height 40, pill, 12 side padding, 8 gap, horizontal scroll. Selected = lime fill, neem text. Unselected = surface fill, 1 px border, text.
- **Segmented control** (switching a view, e.g. Items | Categories | Shops | Apps): track surface-muted pill, selected thumb = surface with 1 px border and neem text, height 44, equal widths. Text fits at 200% font by shrinking to a floor of 12 sp.
- **Item chips** (tagging): emoji plus word, suggested = lime-soft fill, selected = lime fill, exactly 3 plus "More".
- Month, app and similar pickers use `MonthPill` or a pill that opens a bottom sheet. Never a native dropdown.

### 5.6 KPI tiles (Item page, Recap)
2×2 grid, gap 12. Tile: surface, radius 24, padding 16. Top row: 40 circle icon tile (surface-muted, neem line icon) and caption label. Number: `title`. Under it a delta chip (section 2.1). Tiles: Total, Count, Average price, vs last month. Never more than four.

### 5.7 Breakdown list (categories, shops, apps)
Row: 10 dp category dot, name `body-strong`, amount right `body-strong`. Under: 6 dp bar in the category colour on surface-muted, width proportional to share. Max 5 rows plus "Other" with expand. Tap filters Payments.

### 5.8 Charts
- **Weekly bars**: 7 bars, radius 6, today = neem fill, other days = lime-soft, labels `caption` below, no gridlines, amount tooltip on press.
- **Trend line**: 2 px neem (dark: lime), area fade under it from 14% of the line colour to 0 (the single allowed gradient), end dot 8 dp lime with neem 2 px ring. Scrub with a finger: 1 px vertical hairline, tooltip pill (neem fill, white `label`), selection haptic per data point. Months on the x-axis, 5 labels max. Dropdown pill top-right of the chart card ("Last 6 months").
- No pie over 4 slices. No 3D charts. Axis `caption`, text-faint.

### 5.9 Goal and habit row
44 dp tile (radius 14) tinted with the category colour at 16% holding the emoji. Name `body-strong`, `caption` below ("70 packs · 12 days left"). Right: `₹1,280 of ₹1,500`. Under: 6 dp progress bar full width. Fill lime, haldi from 80%, sindoor from 100%, and the caption text changes too ("Near your limit", "Over your limit") so colour is never the only signal.

### 5.10 Detail page (item, payment)
Header: back circle left, overflow circle right. Centre block: 72 dp tinted tile with emoji, `hero` amount, caption line, optional progress bar with start and end values. Then "History" heading and a list-group card. Pinned bottom: up to two pills (one lime primary, one secondary outline) above the safe inset. Payment detail shows the receipt edge only here (DESIGN.md), never inside containers.

### 5.11 Bottom sheets
Radius 32 top, grabber 36×4, close IconButton left (48) and optional help or action right, `title` or `heading` below, content, one primary at the bottom. Dim scrim 40%. Swipe down closes. The Tag sheet: caption shop and time, `hero` amount, 3 chips plus More, secondary rows for Split and Paid for someone, "Save" only after a change.

### 5.12 Amount entry (Add payment, edit amount)
Centre: caption "Enter amount", `hero` amount with ₹ prefix, thin lime caret. Row of quick-amount chips (learned amounts for this shop, else ₹10, ₹20, ₹50, ₹100, ₹200). In-app keypad: 3×4 grid, keys pill-shaped surface-muted, height 56, 8 gap, digits `heading`, backspace icon key. Full-width lime pill CTA "Save" at the bottom. The keypad replaces the system keyboard for amount only; every key has a TalkBack label and a selection haptic. Split amounts show a live remainder.

### 5.13 Settings and list rows
Leading 20 dp line icon in neem, label `body`, optional value `caption` text-muted, trailing chevron. Row height 56 (64 if two lines). Hairline dividers inset 52. Group by purpose in cards, 7 groups max at top level. Switch rows use the shared `AppSwitch`.

### 5.14 Nudge and promo cards (backup, allow SMS, update)
Flat `neem` card, radius 24, padding 20. Title white `heading`, body white 72%, one on-card pill button (surface fill, neem text, 44 high), 72 dp clay illustration bottom-right, dismiss X top-right (48 target). No gradient. Only one nudge visible at a time on Home (`pickHomeNotice`).

### 5.15 Empty, loading, error
Empty: clay illustration 120 to 160 dp, `heading` one line, `body` text-muted one line, one action. Loading: skeletons that match the final layout (same heights and radii). Error: plain sentence about what happened and what to do, one action, no jargon.

### 5.16 Onboarding and lock
Onboarding (3 screens max): canvas background, clay art top 50%, `title` headline (two lines max), `body` text-muted, 3 progress dots (active = neem, elongated), lime pill CTA, "Skip" tertiary top-right, back chevron top-left from screen 2. Lock: canvas, mark centred, "Unlock Kharcha", large fingerprint secondary pill, no amounts anywhere.

## 6. Imagery

3D clay art only (lime, deep green, turmeric, cream), transparent, 2 sizes, light and dark safe. Allowed on onboarding, empty states, nudge cards and the recap header. Never behind data, never as decoration on lists, no people, no gradients, no stock coins. UPI app logos 14 to 16 dp in rows only.

## 7. Copy

Plain, short, specific, neutral. "₹1,440 on cigarettes this month", "Nothing to tag", "Tag 3 more to see trends". No exclamation marks, no "Seamlessly", no "Oops". Button labels are verbs ("Save", "Allow SMS", "Back up now"). Every screen title says what the screen is for.

## 8. Never do this

Blue or orange accents. Green and red delta chips. Gradients (except 5.8). Card shadows. Glass or blur. Emoji as UI chrome (only on item chips, tagged avatar tiles and item tiles). Icons without labels (except in the nav and IconButtons with accessibility labels). Photos or avatars of people. A second primary button. A card inside a card. Zig-zag or receipt edges inside containers. Dropdowns that are not sheets. A tappable-looking element with no action. Raw hex, magic numbers, or a one-off component.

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