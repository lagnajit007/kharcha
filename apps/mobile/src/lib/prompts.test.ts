import {
  MAX_PROMPTS_PER_DAY,
  canSendPromptNow,
  currentSentToday,
  formatTagPromptContent,
  isQuietHour,
} from "./prompts";

const IST = (iso: string) => new Date(`${iso}+05:30`).getTime();

describe("prompts rules (C1, C7, edge 21)", () => {
  it("handles quiet hours across midnight and daytime", () => {
    expect(isQuietHour(IST("2026-11-28T22:30:00"), 22, 8)).toBe(true);
    expect(isQuietHour(IST("2026-11-29T07:59:00"), 22, 8)).toBe(true);
    expect(isQuietHour(IST("2026-11-29T08:00:00"), 22, 8)).toBe(false);
    expect(isQuietHour(IST("2026-11-29T14:00:00"), 13, 15)).toBe(true);
    expect(isQuietHour(IST("2026-11-29T14:00:00"), 0, 0)).toBe(false);
  });

  it("enforces mode and the daily 6-prompt cap", () => {
    const dayMs = IST("2026-11-28T14:00:00");
    const every = { mode: "every" as const, quietStartHour: 22, quietEndHour: 8, showDetailsWhenLocked: false };
    expect(canSendPromptNow(every, 0, dayMs)).toBe(true);
    expect(canSendPromptNow(every, MAX_PROMPTS_PER_DAY, dayMs)).toBe(false);
    expect(canSendPromptNow(every, 0, IST("2026-11-28T23:00:00"))).toBe(false);
    expect(canSendPromptNow({ ...every, mode: "daily" }, 0, dayMs)).toBe(false);
    expect(canSendPromptNow({ ...every, mode: "off" }, 0, dayMs)).toBe(false);

    expect(currentSentToday("2026-11-27", 5, dayMs)).toEqual({ day: "2026-11-28", count: 0 });
    expect(currentSentToday("2026-11-28", 4, dayMs)).toEqual({ day: "2026-11-28", count: 4 });
  });

  it("hides shop, amount, and action buttons on lock screen when locked and privacy is enabled", () => {
    const payment = { id: 1, amountPaise: 15000, shopName: "Nandini" };
    const sugg = [
      { itemId: 1, name: "Milk", category: "Groceries" },
      { itemId: 2, name: "Curd", category: "Groceries" },
    ];

    expect(formatTagPromptContent(payment, sugg, true, false)).toEqual({
      title: "New payment to tag",
      body: "Open Kharcha to add what you bought",
      actions: [],
    });

    const open = formatTagPromptContent(payment, sugg, true, true);
    expect(open.title).toContain("₹150");
    expect(open.title).toContain("Nandini");
    expect(open.actions).toHaveLength(2);
  });
});
