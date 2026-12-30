# Mobile UI consistency audit

Physical Android phone, 31 December 2026. Compared v1.0.2 (6b0a385) and the updated Metro bundle on the same isolated debug installation, app.kharcha.android.ux102. The fixture used four synthetic purchases and a one-rupee cash refund. No production records were imported.

## Findings

- Home Recent and Owed now use ListGroup. TransactionRow owns the padding inside its press target. Payments, the inbox and item history use the same row. Trailing controls remain siblings. On a held Recent row, pixels at x=55 and x=1020 on y=1650 now match the interior pressed color in both themes. Before, those pixels stayed the card color.
- Tailwind generated a foreground color and a size for text-hero. The foreground overrode the credit token. Restricting the hero fill to backgroundColor preserves bg-hero while letting amounts use their intended text color. Payment details use the standard surface. An unlinked refund has a single badge. Linked refunds omit the original amount when privacy masking is enabled.
- Monthly highlights and the receipt import preview have continuous card corners. The weekly chart opens at the newest selected day on narrow screens and keeps earlier days reachable by horizontal scrolling. The chart header and Home highlight cards stack for enlarged text.

## Screenshot measurements

Ratios use the WCAG relative luminance formula on the solid text and sheet colors sampled from the full-resolution phone screenshots. Both updated cases exceed 4.5 to 1.

| Theme | Original text / sheet | Original ratio | Updated text / sheet | Updated ratio |
|---|---|---:|---|---:|
| Dark | #1B3A2F / #1E2822 | 1.23 | #5EBE78 / #151C18 | 7.52 |
| Light | #12332A / #FFFFFF | 13.70 | #206E3B / #FFFFFF | 6.26 |

| Phone view | Original | Updated |
|---|---|---|
| Row in dark mode | [Before](ui-consistency/before-row-dark.png) | [After](ui-consistency/after-row-dark.png) |
| Row in light mode | [Before](ui-consistency/before-row-light.png) | [After](ui-consistency/after-row-light.png) |
| Refund in dark mode | [Before](ui-consistency/before-refund-dark.png) | [After](ui-consistency/after-refund-dark.png) |
| Refund in light mode | [Before](ui-consistency/before-refund-light.png) | [After](ui-consistency/after-refund-light.png) |
| Recap in dark mode | [Before](ui-consistency/before-recap-dark.png) | [After](ui-consistency/after-recap-dark.png) |
| Recap in light mode | [Before](ui-consistency/before-recap-light.png) | [After](ui-consistency/after-recap-light.png) |

Additional checks at the native 1080 by 2392 resolution covered [Payments while pressed](ui-consistency/payments-pressed-light.png), [debit details](ui-consistency/after-debit-dark.png), [Items](ui-consistency/items-dark.png), [Add payment](ui-consistency/add-dark.png) and Settings. At 360 dp, checked [refund details](ui-consistency/refund-360.png) and 200% text on [Home](ui-consistency/home-360-large.png) and [Recap](ui-consistency/recap-360-large-lower.png). The original 440 dpi and 1.0 font scale were restored and checked. Changing density restarted the QA activity. These captures do not establish preservation of navigation state across Android configuration changes.

## Checks and limits

- Mobile typecheck and lint passed. Rechecked the final Home and weekly chart edits with typecheck and targeted ESLint.
- Jest passed 396 tests in 78 suites. The focused chart, token and payment-detail run passed 12 tests. The full run preceded the last responsive layout edits.
- Expo Doctor passed 19 of 20 checks. The SDK expects newer patches for Expo, background task, linking, router, splash screen, SQLite and task manager. No dependencies were changed.
- ARM64 sideload debug build passed. Phone checks used Metro and the isolated fixture. No signed release build was tested. No full TalkBack pass, exhaustive target-size measurement, or phone walkthrough of linked refunds, receipt import, Owed, Capture, Lock and Backup. No live theme switch with the sheet open was tested.
