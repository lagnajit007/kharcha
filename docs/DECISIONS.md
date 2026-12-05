# Decisions

- Itemised payments remain unchanged; split UI will be unavailable after tagging, with explanatory copy directing testers to split first.
- The original dirty worktree remains untouched; candidate changes are manually reconciled in this isolated clone.
- SMS and CSV remain disabled in the beta; their UI must state the limitation without requesting permission.
- Feedback endpoint and founder/support copy are not invented. Missing owner-controlled service/content will be logged as a blocker and no placeholder may ship.
- For this manual-only beta, retain the existing two-row linked split representation and block splits after item tagging; defer the new allocation column/read-time scaling to roadmap unless another beta invariant requires it.
- For this beta, an unlinked refund remains counted in the month received; refund allocation against a split is deferred with the allocation model because current credit tagging has no original-purchase association.
- Keep Android system bars transparent and edge-to-edge; use the saved app appearance preference and `StatusBar` auto style, then require device evidence for navigation-icon contrast across app/OS theme combinations.
- The month picker starts at the current IST month every cold start and bounds history by the earliest recorded payment; no separate install-month timestamp exists to use as a lower bound.
- Phase 5 About copy uses the blueprint's pre-approved product sentence and verifiable local-data/backup limitations; founder biography and support address are omitted until supplied.
