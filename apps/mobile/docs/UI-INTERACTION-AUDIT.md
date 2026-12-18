# Mobile interaction audit, 17 December 2026

The goal is to record or review a payment quickly, know whether it can be saved, and return to the same list without losing context. This is a source review. The checks in the last column are runtime acceptance criteria.

| Priority and surface | Finding and implementation | Check on Android |
| --- | --- | --- |
| P1 Payments list | Removed a raw whitespace child after SwipeEdit that could trigger a React Native text error. Edit stays available from More. The row resets on recycled identity. | Swipe left, scroll until recycled, return and use More with animations off. Verify the selected record. |
| P1 Add and edit | The sticky footer previously gave no reason for some disabled saves. It now shows amount, split difference or payee guidance using existing paise values. Item, split and note fields gained focus outlines. Date chips wrap. | Try zero, an incomplete shop, one paise short or over, discount, exact total and repeat taps. Check error recovery and keyboard Next. |
| P1 App lock | A fixed column could hide actions behind the keyboard. Setup now scrolls and the biometric label shares width with the switch. | Check both PIN fields at double font scale and dismiss without saving. |
| P1 Backup and restore | Password fields lacked shared focus feedback. Secure inputs retain their original handlers and editable state. Errors use live alerts. | Check keyboard reachability and confirmation copy without restoring data. |
| P1 Items, item detail and shops | Goal and identity failures had inconsistent announcements. Shared FieldMessage distinguishes help from errors. | Check invalid limits and rename conflicts. Keep entered values available. |
| P2 Home, tabs and Settings | Header accessory can grow and the title wraps at large scale. The active tab fades in while the icon remains stationary. The Add payment label can wrap. Stack and tab transitions honor reduced motion. | Check the month selector, keyboard, compact button, back stack, bottom inset and long titles. |
| P2 Playground | A modal needs its own Android gesture root. Added a tap alternative, independent feedback and swipe reset. | In a development build open Settings > Development > Component playground. Try Ready, Busy, Error, Reset and Android Back. No repository writes. |
| P2 Capture, unrecognised messages and prompts | Retained permission recovery, list empty state, manual entry and rule deletion confirmation. Shared button and chip labels now shrink and wrap. | Deny SMS access, check manual entry stays reachable and cancel rule removal. |
| P2 Manage items and tag links | Retained list virtualization, rename errors and the tag route handoff to Home. | Check a missing item, an invalid link and Back from a sheet. |
| P2 Welcome and startup | Retained progress semantics, step fade and existing initialization gates. | Check restore and lock exits, startup with lock enabled and large-text scrolling. |
| P2 Receipt import, AI settings and recap | Preserved development gates. Receipt errors use the same alert semantics. | Verify unavailable states in release and retry on a development build. |

## Shared conventions

Use the existing theme and NativeWind semantic colors, primitives for fields and actions, controls for segmented selection and quantity, and Screen for insets. Use FieldMessage for polite guidance and its error prop for alerts. Keep selection haptics separate from confirmed payment success. Use motion.ts for transition durations and gesture distances. The 22 dp activation distance is distinct from the 40 dp settle threshold on an 80 dp reveal. Swipe only reveals Edit.

## Performance sample

A Node microbenchmark of createScrollTracker replayed 1,001 offsets from 0 to 3,000 dp and back at 6 dp intervals. After 10 warmups, 1,000 runs produced a median of 0.014 ms and a 95th percentile of 0.048 ms per trace. Only three offsets published a state update. This isolates the decision function and excludes rendering, React scheduling, the database and device frame time.

## Android verification, 18 December 2026

The existing ARM QA build on the connected V2511 loaded the development bundle over USB. The empty Home and Payments screens each exposed one inline payment action after removing the duplicate floating action. Both empty screens now scroll. The shared header reads back availability from Expo Router's useCanGoBack hook.

The unsaved payment check advanced from Amount to Paid to, changed the footer guidance and left Save disabled. The form was dismissed. Settings opened the development playground. A left swipe revealed Edit, tapping it produced preview feedback, Busy changed the button state, and Android Back returned to Settings. The header returned to Home.

For a six-switch trace across Items, Payments and Home, Android gfxinfo advanced from 286 to 375 frames and from 85 to 95 janky frames. That is 10 of 89 frames (11.2%) in a debug build. This small sample includes first use of Items. Release performance and populated-list scrolling remain unverified.

Before the phone session, a disposable x86_64 emulator displayed onboarding, backup, Home and payment entry at 360 dp and empty tabs at 393 dp with 200% text and animations disabled. The latter revealed the duplicate action. The phone check verified its removal at default phone settings. No screenshot or data from a populated ledger was needed.
