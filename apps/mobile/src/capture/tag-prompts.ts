/**
 * Bridge and scheduler for "What was it?" notification prompts (PRD C1, C7, edge 21).
 * Uses `TagPromptNotifier.kt` / `TagPromptReceiver.kt` in `modules/kharcha-sms`.
 */
import { PermissionsAndroid, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import type { Db } from "@/db/types";
import { getPayment, getSetting, setSetting, tagPayment, tagSuggestions } from "@/db/repo";
import {
  canSendPromptNow,
  currentSentToday,
  formatTagPromptContent,
  PROMPT_LOCK_DETAILS_KEY,
  PROMPT_MODE_KEY,
  PROMPT_QUIET_END_KEY,
  PROMPT_QUIET_START_KEY,
  PROMPT_SENT_COUNT_KEY,
  PROMPT_SENT_DAY_KEY,
  type PromptMode,
  type PromptSettings,
} from "@/lib/prompts";

export type TagActionEvent = { paymentId: number; itemId: number; taggedAt: number };

type NativeTagPrompts = {
  hasPostNotificationPermission?: () => boolean;
  showTagPrompt?: (
    paymentId: number,
    title: string,
    body: string,
    actions: { itemId: number; label: string }[],
  ) => void;
  cancelTagPrompt?: (paymentId: number) => void;
  drainTagActions?: () => Promise<TagActionEvent[]>;
  addListener(event: "onTagAction", listener: (e: TagActionEvent) => void): { remove(): void };
};

const native = Platform.OS === "android" ? requireOptionalNativeModule<NativeTagPrompts>("KharchaSms") : null;

export const tagPromptsAvailable = () => typeof native?.showTagPrompt === "function";

export function hasPostNotificationPermission(): boolean {
  if (Platform.OS !== "android") return false;
  if (typeof Platform.Version === "number" && Platform.Version < 33) return true;
  return native?.hasPostNotificationPermission?.() ?? true;
}

export async function requestPostNotificationPermission(): Promise<boolean> {
  if (Platform.OS !== "android") return false;
  if (typeof Platform.Version === "number" && Platform.Version < 33) return true;
  const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  return res === PermissionsAndroid.RESULTS.GRANTED;
}

export function readPromptSettings(db: Db): PromptSettings {
  const rawMode = getSetting(db, PROMPT_MODE_KEY, "every");
  const mode: PromptMode = rawMode === "daily" || rawMode === "off" ? rawMode : "every";
  const quietStartHour = Number(getSetting(db, PROMPT_QUIET_START_KEY, "22"));
  const quietEndHour = Number(getSetting(db, PROMPT_QUIET_END_KEY, "8"));
  const showDetailsWhenLocked = getSetting(db, PROMPT_LOCK_DETAILS_KEY, "0") === "1";
  return {
    mode,
    quietStartHour: Number.isFinite(quietStartHour) ? quietStartHour : 22,
    quietEndHour: Number.isFinite(quietEndHour) ? quietEndHour : 8,
    showDetailsWhenLocked,
  };
}

export function writePromptSettings(db: Db, patch: Partial<PromptSettings>): PromptSettings {
  const next = { ...readPromptSettings(db), ...patch };
  setSetting(db, PROMPT_MODE_KEY, next.mode);
  setSetting(db, PROMPT_QUIET_START_KEY, String(next.quietStartHour));
  setSetting(db, PROMPT_QUIET_END_KEY, String(next.quietEndHour));
  setSetting(db, PROMPT_LOCK_DETAILS_KEY, next.showDetailsWhenLocked ? "1" : "0");
  return next;
}

/** Sends up to daily cap tag-prompt notifications for newly captured untagged debit spends. */
export function dispatchTagPrompts(db: Db, paymentIds: number[], now = Date.now()): number {
  if (!tagPromptsAvailable() || !hasPostNotificationPermission() || !paymentIds.length) return 0;
  const settings = readPromptSettings(db);
  const lockEnabled = getSetting(db, "lock.enabled", "0") === "1";
  const sent = currentSentToday(
    getSetting(db, PROMPT_SENT_DAY_KEY, ""),
    Number(getSetting(db, PROMPT_SENT_COUNT_KEY, "0")),
    now,
  );
  let dispatched = 0;
  for (const id of new Set(paymentIds)) {
    if (!canSendPromptNow(settings, sent.count, now)) break;
    const p = getPayment(db, id);
    if (!p || p.status !== "untagged" || p.direction !== "debit" || p.kind !== "spend") continue;
    const suggestions = tagSuggestions(db, p.id, 3);
    const content = formatTagPromptContent(p, suggestions, lockEnabled, settings.showDetailsWhenLocked);
    native?.showTagPrompt?.(p.id, content.title, content.body, content.actions);
    sent.count++;
    dispatched++;
  }
  if (dispatched > 0) {
    setSetting(db, PROMPT_SENT_DAY_KEY, sent.day);
    setSetting(db, PROMPT_SENT_COUNT_KEY, String(sent.count));
  }
  return dispatched;
}

export function dismissTagPrompt(paymentId: number) {
  native?.cancelTagPrompt?.(paymentId);
}

export const onTagPromptAction = (listener: (e: TagActionEvent) => void) =>
  native ? native.addListener("onTagAction", listener) : { remove() {} };

export async function drainPendingTagActions(run: <T>(fn: (db: Db) => T) => T): Promise<number> {
  if (!native?.drainTagActions) return 0;
  const actions = await native.drainTagActions();
  if (!actions.length) return 0;
  return run((db) => {
    let applied = 0;
    for (const a of actions) {
      try {
        tagPayment(db, a.paymentId, [a.itemId], a.taggedAt || Date.now());
        applied++;
      } catch {
        // Payment may have been deleted before action ran
      }
    }
    return applied;
  });
}
