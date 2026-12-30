# Kharcha v1.0.2 (`versionCode 11`)

Polish and UX release building on `v1.0.1` (`versionCode 10`). **No database schema migrations** — existing encrypted data and backups upgrade seamlessly in place.

## Highlights
- **Interactive Home NoticeStack (`9d76bf1`, `0e0c68e`, `713740e`)**: Stacked notice deck with `12 dp` upward peeking edges in light & dark mode, `X` and horizontal swipe-to-dismiss with slide+fade exit, smooth spring promotion of the next card, long-press / tap-to-expand vertical list, quiet unified `<TextButton chevron>` actions, and per-month recap banner dismiss.
- **Smooth Sheets & Inline Split Editing (`9c40226`)**:
  - Clean 32 dp top clipping on `Add payment`, `Tag sheet`, and `Payment details`.
  - Replaced `Payment details` overflow menu with a circular Delete button beside `Edit` (soft-delete with 5 s Undo).
  - Inline editable `ItemSplitTree` inside `Payment details` (`+ Split into items`, `Edit split`, row removal, `+ New item`).
  - Removed trailing three-dots menus from `Payments` tab rows for balanced alignment.
  - Replaced nested `New person` modal in `OwedForm` with an inline card.
- **Unrecognised SMS Resolution (`9c40226`)**: `"Add by hand"` pre-fills the SMS date & snippet preview, clears the message on Save (and restores on Undo), and leaves it untouched on Cancel.
- **To-Tag Filter Fix (`429b164`, `713740e`)**: Opening **"To tag"** from Home or Items now switches `Payments` to **All time** with a single **`To tag · All time ×`** chip and `navToken` re-filter so every untagged payment appears immediately.
- **Docs**: Added plain-English sideload quick-start guide (`docs/INSTALL_SIDELOAD.md`, `cf637ed`).

## Verification
- `npm run typecheck`: **PASS (exit 0)**
- `npm run lint`: **PASS (exit 0, 0 errors, 0 warnings)**
- Targeted Jest suites (`filter-sheet`, `tabs-declutter`, `notice-stack`, `copy-lint`, `ui-lint`): **5 / 5 suites PASS (14 / 14 tests)**
- Installed in place via `adb install -r` on `10BF7Y0ECK000SP` (`app.kharcha.android`, Android 16).
