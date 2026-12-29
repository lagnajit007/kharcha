# Payments component guide

Open Settings → Development → Kharcha UI Studio in Kharcha QA. The UI tab previews the shared dock, icon replay, typography and semantic colours. Its plus opens the synthetic Entry page. Ledger, Entry and Receipt use local synthetic examples. Dark changes the preview only. Reduce motion disables swipe in the preview and leaves pencil actions available. Android's motion preference takes priority.

## Reuse first

Before adding a screen, check the shared primitives, controls and domain components. Add variants in the studio before duplicating UI. Keep data access in the parent screen. Keep demo fixtures behind the development import in Settings. Never pass a synthetic row into a database action.

| Component | Contract | Behavior |
| --- | --- | --- |
| TransactionRow | payment, onPress, optional actions and showDivider | Tabular INR amount, merchant avatar, time and item or status. Long amounts stack under the name. The main target and More are separate. |
| SwipeEdit | stable identity, list-owned group, onEdit, optional reduced flag | Reveals Edit only. Keep a visible alternative in actions. Use one createSwipeGroup per list and call close on scroll, blur, filter changes and presentation of a sheet. |
| AmountInput | controlled value and onChangeText, optional ref, onNext and inSheet | Use inSheet inside Gorhom. Retain raw input while typing. Use parseRupees for validation. Supply a next-field callback to keep the keyboard open. |
| PaymentReceipt | payment and now in milliseconds | Uses local merchant presentation, existing source labels and Indian amount formatting. Credits use a plus sign and an explicit received label. |
| SplitProgress | positive target in paise and status from formStatus | Include receipt discounts in target. Preserve the exact overage in text. Cap only the visual track and the accessibility range. |

## Interaction rules

- Use theme roles from NativeWind and useThemeColors for native props. Use the existing typography scale, rounded-card and rounded-input shapes, and 48 dp minimum touch targets. Avoid fixed-height text containers.
- The active tab indicator follows the selected destination over 175 ms. Change the content immediately. Keep stack transitions and fade into onboarding. Reduced motion snaps the indicator.
- The swipe activates after 22 dp of horizontal motion. Reveal up to 80 dp. The icon follows progress and the threshold tick fires once at 50% until closed. Gesture Handler projects release velocity and settles the row. A swipe never edits or deletes data.
- Use the existing payment save guard and success haptic. A disabled control needs a visible reason. Back dismisses the top payment sheet or staged filters. Keep draft filters separate from applied values.
- For a new interaction, check drag cancellation, screen reader alternatives, reduced motion, long amounts, large text and both themes. Do not depend on color alone.

## QA measurements on V2511, 18 December 2026

Android gfxinfo cumulative counters were differenced over each trace. Six switches per trace used Items → Payments → Home → Payments → Items → Home. The first sample in each series can include initialization. Tests used the debug app over USB.

| Interaction | Janky frames / rendered frames |
| --- | --- |
| Earlier tab baseline | 10/89 |
| Moving indicator plus full-screen fade | 13/80, 8/75, 9/77 |
| Moving indicator only, retained | 6/66, 6/70, 6/69 |
| Four vertical flings in the 300-row studio ledger | 6/258, 22/256 |

These small sequential samples reflect debug performance only. The tab comparison is sensitive to cache warmth. The studio tests presentation and recycling, not SQLite query cost or production pagination. Repeat in a release-equivalent QA build before making performance claims. No physical phone settings need changing.

## Floating navigation QA

On 18 December 2026, Kharcha QA on Android used a local Metro debug bundle. Three six-switch gfxinfo samples followed the sequence above with 550 ms between taps. The initial result was 46 janky frames out of 347. After isolating toast route updates, samples were 15/117, 13/111 and 15/108. That gives 43/336 (12.8%), 4.0 percentage points above the 8.8% baseline. The regression remains open. No release benchmark was taken.

The dark dock opened Add payment from all three tabs. Android Back closed the keyboard, then the form, restoring the originating tab. Settings hid the dock. Light and dark studio previews and simulated reduced motion were exercised. No payments were submitted. Verify TalkBack, 360 dp at 200% font, populated ledger clearance, filter dismissal, interrupted animation timing and successful save feedback before release.