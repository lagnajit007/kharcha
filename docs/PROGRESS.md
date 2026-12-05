# Beta implementation progress

- Phase: 4
- Task: H1-H4 Home spending card and like-for-like comparison
- Status: Removed the ratio bar and comparison pill, added copy for zero/first/no-spend/equal/up/down states, gated percentage at a ₹500 prior baseline, separated refund amount, and limited current/prior totals to matching IST day/time. Home comparison, card, and repo tests pass; typecheck/lint pass.
- Next step: Implement the shared month-period state and sheet for Home, Payments, and Items; route the Home amount into Payments for that same period (H5/P1-P8)
