# Beta implementation progress

- Phase: 6 (QA device acceptance matrix + standalone APK check + final report)
- Task: Committed Android hardware-back sheet dismissal fix (`AppBottomSheetModal`)
- Status: Device QA revealed `keyevent 4` exited Kharcha instead of closing an open bottom sheet (`N1`). Added `BackHandler` dismissal to `AppBottomSheetModal` (`bottom-sheet.tsx`, `bottom-sheet.test.tsx`), verified `TSC=0 LINT=0 JEST=0`.
- Next step: Verify back-dismissal, To-tag/Recent deduplication, split math, force-stop persistence, period picker sync, theme contrast, 200% font, Feedback/About, and Lock throttle on `app.kharcha.android.qa`, then build & verify a standalone offline debug APK.
