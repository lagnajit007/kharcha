---
name: Kharcha
version: 1.0
platform: Android app — React Native + Expo + NativeWind
inspired_by: Wise (lime + deep forest pairing, sage canvas, pill buttons, white cards). Adapted, not copied.
---

# Kharcha — Design System (DESIGN.md)

Kharcha shows what your UPI payments actually bought. The design should feel like a friendly, honest
notebook for money: light, calm, fast, with one bright green that means "you".

Borrowed from Wise: a single lime accent paired with a very deep green, a soft tinted canvas, white rounded
cards, pill-shaped buttons, and heavy numbers. Kharcha's own twists: a teal-leaning deep green ("Neem"),
a slightly yellower lime, a warm turmeric accent ("Haldi") for anything that needs attention, a receipt
zig-zag edge as the brand motif, and rupee-first number styling.

---

## 1. Principles

1. **One question per screen.** Every screen answers one thing ("where did my money go?", "what was this?").
2. **Numbers are the hero.** Amounts are big, heavy and tabular; labels are quiet.
3. **One tap beats one form.** Prefer chips, swipes and suggestions over text fields.
4. **Lime means action or "you".** Use it for the primary action, selection and your own progress — nowhere else.
5. **Calm by default, warm when needed.** Haldi (amber) only for things that need attention: untagged, owed, nearing a goal.
6. **Private feels solid.** No glassmorphism, no gradients, no confetti. Flat surfaces, clear borders.

---

## 2. Colour

### 2.1 Brand

| Token          | Hex       | Use                                                                         |
| -------------- | --------- | --------------------------------------------------------------------------- |
| `lime`         | `#B6F36A` | Primary buttons, selected chips, Add payment action, progress fill   |
| `lime-strong`  | `#A3E555` | Pressed state of lime surfaces                                              |
| `lime-soft`    | `#E6FAD0` | Selected row background, success tint, tag-suggestion background            |
| `neem`         | `#12332A` | Deep brand green: text on lime, hero card background, links, icons on light |
| `neem-strong`  | `#0B231D` | Pressed state on neem surfaces                                              |
| `haldi`        | `#F4B740` | Attention: untagged badge, "owed to me", goal at 80%                        |
| `haldi-soft`   | `#FDF0D2` | Attention backgrounds (inbox card, owed chip)                               |
| `sindoor`      | `#E5484D` | Errors, goal exceeded, delete                                               |
| `sindoor-soft` | `#FCE4E4` | Error backgrounds                                                           |
| `credit`       | `#2F8F4E` | Money in (refunds, received) — text only, with a "+" sign                   |

### 2.2 Neutrals — Light (default)

| Token           | Hex                       | Use                                 |
| --------------- | ------------------------- | ----------------------------------- |
| `canvas`        | `#F4F6EF`                 | App background (sage-cream)         |
| `surface`       | `#FFFFFF`                 | Cards, sheets, list groups          |
| `surface-muted` | `#ECEFE6`                 | Inputs, unselected chips, skeletons |
| `border`        | `#12332A1A` (neem at 10%) | Card and input borders, dividers    |
| `text`          | `#101511`                 | Primary text and amounts            |
| `text-muted`    | `#5B655E`                 | Secondary text, timestamps, labels  |
| `text-faint`    | `#97A099`                 | Placeholders, disabled              |

### 2.3 Neutrals — Dark

| Token            | Hex         | Use                                                          |
| ---------------- | ----------- | ------------------------------------------------------------ |
| `canvas`         | `#0C110E`   | App background                                               |
| `surface`        | `#161E19`   | Cards                                                        |
| `surface-raised` | `#1E2822`   | Sheets, sticky bars (`#FFFFFF` on light)                     |
| `surface-muted`  | `#1E2722`   | Inputs, unselected chips                                     |
| `border`         | `#FFFFFF1F` | Borders, dividers                                            |
| `text`           | `#EEF2EC`   | Primary text                                                 |
| `text-muted`     | `#A3ADA6`   | Secondary text                                               |
| `text-faint`     | `#6C766F`   | Placeholders                                                 |
| `neem` (dark)    | `#B6F36A`   | In dark mode, links and brand icons use lime instead of neem |
| hero card (dark) | `#1B3A2F`   | Hero card background in dark mode                            |

Lime, haldi and sindoor keep the same hex in both modes. Text on lime is always `neem` (light) / `#0C110E` (dark).

### 2.4 Category colours (charts, item dots)

Muted, distinguishable, never brighter than lime:
`#4E9F6F` food · `#3F7FBF` travel · `#C9853A` groceries · `#8A63B8` shopping · `#C25A7C` habits ·
`#5A8C99` bills · `#9A9A6A` other. Use as a 10 px dot or a chart fill, never as text colour.

### 2.5 Rules

- Never put lime or haldi **text** on a light background (fails contrast). They are fills; text on them is neem.
- Only one lime element should dominate a screen (usually the primary button or the FAB).
- Red only for errors and exceeded goals — not for every expense. Spending is normal, not an error.
- Money out is shown in `text` colour with no minus sign; money in is `credit` with a "+".

---

## 3. Typography

Font: **Inter** (has the ₹ glyph and tabular numbers; free). Load weights 500, 600, 700, 800.
Turn on tabular numerals (`fontVariant: ['tabular-nums']`) for every amount.

| Token         | Size / line height | Weight                   | Use                                      |
| ------------- | ------------------ | ------------------------ | ---------------------------------------- |
| `hero`        | 44 / 46            | 800, letter-spacing −1.5 | Month total on Home, amount on tag sheet |
| `title`       | 28 / 32            | 800, letter-spacing −0.8 | Screen titles, item page total           |
| `heading`     | 20 / 26            | 700                      | Section headings, card titles            |
| `body-strong` | 16 / 22            | 600                      | Shop names, row titles, buttons          |
| `body`        | 16 / 22            | 500                      | Paragraphs, descriptions                 |
| `label`       | 14 / 18            | 600                      | Chips, tabs, field labels                |
| `caption`     | 12 / 16            | 500                      | Timestamps, helper text, chart axes      |

**Rupee formatting**

- Indian grouping: ₹1,40,000 (not ₹140,000). Use `Intl.NumberFormat('en-IN')`.
- In `hero` and `title`, the ₹ sign is 60% of the number size and top-aligned; paise are hidden unless non-zero, then shown at 50% size.
- Rows: ₹ at full size, no paise unless non-zero.
- Compact in charts: ₹1.4L, ₹12K.

**Voice**
Plain, warm, short. Hinglish-friendly nouns are fine ("chai", "kirana") where users use them.
Say "Nothing to tag" not "You're all caught up!"; "₹1,440 on cigarettes this month" not "Insights ready".
No exclamation marks except for genuine milestones.

---

## 4. Spacing, shape, elevation

- Spacing scale (4-pt): 4, 8, 12, 16, 20, 24, 32, 40, 56. Screen side padding 20. Gap between cards 12.
- Radius: chips and buttons `999` (pill) · cards `20` · bottom sheets `28` (top corners) · inputs `14` · icons in tiles `12`.
- Elevation: flat. Cards use `surface` + 1 px `border`, no shadow. Only bottom sheets and the FAB get a soft
  shadow (`0 8 24 neem@12%`). Never stack more than two levels.
- Touch targets ≥ 48 dp. Row height 64 dp. Primary button height 52 dp.

---

## 5. Signature elements

1. **Money card (borrowed inversion).** The Home hero is a `neem` card with the month total in `hero`
   white type, a lime "vs last month" pill, and a thin lime progress line. It is the only dark block on a light screen.
2. **Receipt edge (Kharcha's own).** Keep the torn-receipt zig-zag (8 px teeth) strictly on the monthly recap card, splash and app icon. Inside Detail, Tag, and Owed sheets, use a 1 px dashed divider (4 px dash, 4 px gap, `border` colour) between the header and body.
3. **Item chips.** Items are pills with an optional emoji or 16 px icon. Selected = lime fill + neem text; suggested = `lime-soft` fill; unselected = `surface-muted`.
4. **Add payment action.** Bottom bar = `Home · Payments · [+] · Items`. The `+` is a docked 56 dp lime circle with a neem `+` (`Add payment`), visible on all three tabs. No floating extended FAB.

---

## 6. Components

**Buttons**

- Primary: lime fill, neem `body-strong` text, pill, 52 dp. Pressed: `lime-strong`, scale 0.98. Disabled: `surface-muted` fill + `text-faint` label (no opacity wash).
- Secondary: transparent, 1.5 px neem border (dark: lime border), neem text.
- `TextButton`: theme-aware link text — `neem` (`#12332A`) on light, `lime` (`#B6F36A`) on dark. Never use lime or haldi as text on light.
- Destructive: sindoor text; confirm dialogs use a sindoor-filled button.
- Max one primary button per screen.

**Transaction row**
Left: 40 dp tile (radius 12, `surface-muted`) with shop initial or category emoji. Middle: shop name
(`body-strong`), below it items or "Tap to tag" in haldi + time (`caption`, `text-muted`). Right: amount
(`body-strong`, tabular) and UPI app logo at 14 px. Untagged rows show a 6 px haldi dot on the tile.

**Tag sheet ("What was it?")**
Bottom sheet, receipt edge at the bottom. Top: shop + time (`caption`), amount (`hero`). Then up to 6
suggested item chips (lime-soft), "Other" chip, "Split" and "Paid for someone else" as secondary rows.
Primary button "Save" only appears after a change; a single chip tap saves immediately with a haptic tick.

**Inbox card (Home)**
`haldi-soft` card: "4 payments to tag" (`heading`), a stack of the next 3 rows with swipe-right-to-accept.

**Habit / goal card**
Item name + emoji, `title` amount, count ("70 packs"), a 6 dp progress bar: lime fill → haldi at ≥80% → sindoor at ≥100%.

**Bottom navigation**
Four slots: Home, Payments, docked 56 dp lime `+` Add payment button, Items on a `surface-raised` bar with hairline top border. Active tab icons sit inside a `lime-soft` pill.

**Inputs**
`surface-muted` fill, radius 14, no border until focused (then 1.5 px neem). Amount input uses `hero` size, numeric keypad, ₹ prefix.

**Charts**
Horizontal bars for breakdowns (category colour fill, ₹ label at the end). Trend lines 2 px in neem
(dark: lime) with the current point as an 8 dp lime dot. No pie charts with more than 4 slices.

**Empty states & Illustrations**
One line of `heading`, one line of `body` `text-muted`, optional single primary action. Soft 3D clay transparent WebP artwork rendered via `<Illustration>` / `<IllustrationView>` (`expo-image`, 200 ms fade-in, adaptive ground shadow ellipse).

**Snackbar / toast**
Neem background, white text, lime action label ("Undo"). 4 s.

**App lock screen**
Canvas background, app mark centred, "Unlock Kharcha" (`heading`), fingerprint button as a large secondary pill.

---

## 7. Motion and feedback

- Durations: 120 ms (press), 200 ms (chips, toggles), 280 ms (sheets), spring for sheets (damping 20, stiffness 220).
- Tagging an item: chip fills lime, light haptic, row slides out of Inbox.
- Numbers count up only on first load of Home (400 ms), never on every render.
- Respect "reduce motion": no count-ups, fades instead of slides.

---

## 8. Icons and imagery

- UI icons: lucide, 1.75 px stroke, 20/24 dp, neem (dark: `text`).
- UPI app logos only at 14–16 px inside rows; never as decoration.
- No people illustrations, no 3D coins, no gradients.

---

## 9. App icon and logo

**App icon:** `neem` background (#12332A). Foreground: a lime (#B6F36A) receipt shape with a zig-zag bottom
edge and a ₹ cut out of its centre in neem. Simple enough to read at 48 dp.

- Android adaptive icon: foreground inside the central 66% safe zone; background solid neem.
- Monochrome (themed) icon: the receipt + ₹ silhouette only.
- Splash: canvas background, icon centred at 96 dp.

**Wordmark:** "kharcha" in lowercase Inter ExtraBold (800), letter-spacing −2%, neem on light / lime on dark.
The receipt mark sits left of the wordmark at cap height.

---

## 10. Do / Don't

Do

- Keep lime for actions and selection; let white cards and sage canvas do the rest.
- Show one big number per screen.
- Use the receipt edge only on detail, tag and recap surfaces.
- Test every screen at 360 dp width and in dark mode.

Don't

- Use lime text on light backgrounds, or haldi as text.
- Add gradients, glass, neon or drop shadows on cards.
- Use red for ordinary spending.
- Copy Wise's logo, flag motif, typeface (Wise Sans) or exact hex values (#9FE870 / #163300).

---

## 11. NativeWind theme mapping (for tailwind.config.js)

```js
colors: {
  lime: { DEFAULT: '#B6F36A', strong: '#A3E555', soft: '#E6FAD0' },
  neem: { DEFAULT: '#12332A', strong: '#0B231D' },
  haldi: { DEFAULT: '#F4B740', soft: '#FDF0D2' },
  sindoor: { DEFAULT: '#E5484D', soft: '#FCE4E4' },
  credit: '#2F8F4E',
  canvas: 'var(--canvas)', surface: 'var(--surface)', 'surface-raised': 'var(--surface-raised)', 'surface-muted': 'var(--surface-muted)',
  border: 'var(--border)', text: 'var(--text)', 'text-muted': 'var(--text-muted)', 'text-faint': 'var(--text-faint)',
},
borderRadius: { card: '20px', sheet: '28px', input: '14px', tile: '12px' },
fontFamily: { sans: ['Inter_500Medium'], semibold: ['Inter_600SemiBold'], bold: ['Inter_700Bold'], heavy: ['Inter_800ExtraBold'] },
```

Light/dark values for the CSS variables come from sections 2.2 and 2.3.
