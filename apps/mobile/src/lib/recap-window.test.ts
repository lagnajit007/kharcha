import { isRecapWindow } from "./days";
it.each([
 ["2026-12-31T18:29:59Z", false],
 ["2026-12-31T18:30:00Z", true],
 ["2027-01-07T18:29:59Z", true],
 ["2027-01-07T18:30:00Z", false],
] as const)("uses the first seven IST days at %s", (iso, expected) => {
 expect(isRecapWindow(Date.parse(iso))).toBe(expected);
});
