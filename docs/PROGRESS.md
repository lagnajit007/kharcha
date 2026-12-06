# Beta implementation progress

- Phase: 6 (QA device acceptance matrix + standalone APK check + final report)
- Task: Committed H13 Recent deduplication and H14 swipe-hint persistence
- Status: Device QA revealed To-tag items also appeared in Recent (`H13`) and the swipe hint showed unconditionally (`H14`). Added `home-feed.ts` (+ tests), updated `InboxCard` and `(tabs)/index.tsx`, verified `TSC=0 LINT=0 JEST=0`.
- Next step: Complete the QA device matrix on `app.kharcha.android.qa` (H13, split math, period picker sync, themes/200% font, Feedback/About, Lock throttle/`FLAG_SECURE`, Backup disclosures), clean up synthetic records, and build/verify a standalone offline debug APK.
