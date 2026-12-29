# Synthetic OCR fixtures

These screenshots contain invented receipt data only. They are intended for exercising the Android ML Kit image path; they are not evidence that OCR has passed on a device.

| Image | Intended coverage |
| --- | --- |
| `english-clean.png` | Zepto, date/time, quantity, item prices, delivery fee, discount and total. Expected arithmetic: 54 + 45 + 25 - 15 = 109. |
| `hindi-devanagari.png` | Hindi labels and Devanagari digits. Expected arithmetic: 20 + 10 = 30. |
| `mixed-hindi-english.png` | Mixed Hindi/English lines, Devanagari text, quantities, fee, discount and total. Expected arithmetic: 54 + 45 + 10 - 5 = 104. |
| `rotated-7deg.png` | English receipt rotated by seven degrees. |
| `cropped-left-and-bottom.png` | English receipt cropped at the left and bottom edges; partial extraction is expected. |
| `low-contrast.png` | English receipt with low-contrast text. Partial or failed recognition should be surfaced without inventing values. |

The files were generated locally with system fonts and contain no user receipts or personal information. Keep all OCR verification on-device unless a separate synthetic-only Gemini opt-in check is explicitly approved.
