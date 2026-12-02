import { istDayKey } from "./days";
import { formatINR } from "./money";
import { itemEmoji } from "./starter";

export type PromptMode = "every" | "daily" | "off";

export type PromptSettings = {
  mode: PromptMode;
  quietStartHour: number;
  quietEndHour: number;
  showDetailsWhenLocked: boolean;
};

export const PROMPT_MODE_KEY = "prompts.mode";
export const PROMPT_QUIET_START_KEY = "prompts.quietStart";
export const PROMPT_QUIET_END_KEY = "prompts.quietEnd";
export const PROMPT_LOCK_DETAILS_KEY = "prompts.showDetailsWhenLocked";
export const PROMPT_SENT_DAY_KEY = "prompts.sentDay";
export const PROMPT_SENT_COUNT_KEY = "prompts.sentCount";

/** UX-PRINCIPLES §8: never send more than 6 tag prompts per day. */
export const MAX_PROMPTS_PER_DAY = 6;
const IST_OFFSET_MS = 330 * 60 * 1000;

export function istHour(ms: number): number {
  return new Date(ms + IST_OFFSET_MS).getUTCHours();
}

/** True if `now` falls within `[startHour, endHour)` in IST (handles midnight wrap like 22 -> 8). */
export function isQuietHour(now: number, startHour: number, endHour: number): boolean {
  if (startHour === endHour) return false;
  const h = istHour(now);
  if (startHour < endHour) return h >= startHour && h < endHour;
  return h >= startHour || h < endHour;
}

export function canSendPromptNow(settings: PromptSettings, sentToday: number, now = Date.now()): boolean {
  if (settings.mode !== "every") return false;
  if (sentToday >= MAX_PROMPTS_PER_DAY) return false;
  if (isQuietHour(now, settings.quietStartHour, settings.quietEndHour)) return false;
  return true;
}

export function currentSentToday(
  savedDay: string,
  savedCount: number,
  now = Date.now(),
): { day: string; count: number } {
  const today = istDayKey(now);
  return savedDay === today ? { day: today, count: Math.max(0, savedCount) } : { day: today, count: 0 };
}

export type PromptAction = { itemId: number; label: string };

/**
 * Formats the "What was it?" notification (PRD C1, edge 21).
 * When app lock is on and lock-screen details are hidden, masks shop and amount.
 */
export function formatTagPromptContent(
  payment: { id: number; amountPaise: number; shopName: string | null },
  suggestions: { itemId: number; name: string; category: string | null }[],
  lockEnabled: boolean,
  showDetailsWhenLocked: boolean,
): { title: string; body: string; actions: PromptAction[] } {
  if (lockEnabled && !showDetailsWhenLocked) {
    return {
      title: "New payment to tag",
      body: "Open Kharcha to add what you bought",
      actions: [],
    };
  }
  return {
    title: `${formatINR(payment.amountPaise)} at ${payment.shopName ?? "payee"}`,
    body: "What was it?",
    actions: suggestions.slice(0, 3).map((s) => ({
      itemId: s.itemId,
      label: `${itemEmoji(s.name, s.category)} ${s.name}`,
    })),
  };
}
