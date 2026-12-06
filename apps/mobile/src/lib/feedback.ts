import { getSetting, setSetting } from "@/db/repo";
import type { Db } from "@/db/types";

export type FeedbackCategory = "bug" | "wrong_number" | "idea" | "other";

export const FEEDBACK_CATEGORIES: { value: FeedbackCategory; label: string }[] = [
  { value: "bug", label: "Bug" },
  { value: "wrong_number", label: "Wrong number" },
  { value: "idea", label: "Idea" },
  { value: "other", label: "Other" },
];

export type FeedbackDraft = {
  submissionId: string;
  category: FeedbackCategory;
  subject: string;
  message: string;
  steps: string;
  contact: string;
};

export type FeedbackMetadata = {
  appVersion: string;
  buildNumber: string;
  androidVersion: string;
  deviceModel: string;
};

export type FeedbackPayload = {
  submissionId: string;
  installId: string;
  category: FeedbackCategory;
  subject: string;
  message: string;
  steps?: string;
  contact?: string;
  metadata: FeedbackMetadata;
};

export type FeedbackSubmitResult =
  | { status: "sent" }
  | { status: "offline"; message: string }
  | { status: "rate_limited"; message: string }
  | { status: "error"; message: string };

export const FEEDBACK_DRAFT_KEY = "feedback.draft";
export const FEEDBACK_INSTALL_ID_KEY = "feedback.installId";
export const FEEDBACK_MIN_SUBJECT = 3;
export const FEEDBACK_MAX_SUBJECT = 80;
export const FEEDBACK_MAX_MESSAGE = 1000;
export const FEEDBACK_MAX_STEPS = 1000;
export const FEEDBACK_MAX_CONTACT = 120;

export const EMPTY_FEEDBACK_DRAFT: FeedbackDraft = {
  submissionId: "",
  category: "bug",
  subject: "",
  message: "",
  steps: "",
  contact: "",
};

function fallbackId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function categoryNeedsSteps(category: FeedbackCategory): boolean {
  return category === "bug" || category === "wrong_number";
}

export function getOrCreateInstallId(db: Db, makeId: () => string = fallbackId): string {
  const existing = getSetting(db, FEEDBACK_INSTALL_ID_KEY, "").trim();
  if (existing) return existing;
  const created = makeId();
  setSetting(db, FEEDBACK_INSTALL_ID_KEY, created);
  return created;
}

export function loadFeedbackDraft(db: Db, makeId: () => string = fallbackId): FeedbackDraft {
  const raw = getSetting(db, FEEDBACK_DRAFT_KEY, "");
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<FeedbackDraft>;
      const validCat = FEEDBACK_CATEGORIES.some((c) => c.value === parsed.category)
        ? (parsed.category as FeedbackCategory)
        : "bug";
      return {
        submissionId: typeof parsed.submissionId === "string" && parsed.submissionId ? parsed.submissionId : makeId(),
        category: validCat,
        subject: typeof parsed.subject === "string" ? parsed.subject : "",
        message: typeof parsed.message === "string" ? parsed.message : "",
        steps: typeof parsed.steps === "string" ? parsed.steps : "",
        contact: typeof parsed.contact === "string" ? parsed.contact : "",
      };
    } catch {
      // Corrupt draft falls back to a clean draft with a fresh submissionId.
    }
  }
  return { ...EMPTY_FEEDBACK_DRAFT, submissionId: makeId() };
}

export function saveFeedbackDraft(db: Db, draft: FeedbackDraft) {
  setSetting(db, FEEDBACK_DRAFT_KEY, JSON.stringify(draft));
}

export function clearFeedbackDraft(db: Db) {
  setSetting(db, FEEDBACK_DRAFT_KEY, "");
}

export function validateFeedbackDraft(
  draft: FeedbackDraft,
): { ok: true } | { ok: false; field: "subject" | "message" | "steps" | "contact"; message: string } {
  const subject = draft.subject.trim();
  const message = draft.message.trim();
  const steps = draft.steps.trim();
  const contact = draft.contact.trim();

  if (subject.length < FEEDBACK_MIN_SUBJECT) {
    return { ok: false, field: "subject", message: "Add a short subject (at least 3 characters)." };
  }
  if (subject.length > FEEDBACK_MAX_SUBJECT) {
    return { ok: false, field: "subject", message: "Keep the subject under 80 characters." };
  }
  if (message.length === 0) {
    return { ok: false, field: "message", message: "Describe what happened before sending." };
  }
  if (message.length > FEEDBACK_MAX_MESSAGE) {
    return { ok: false, field: "message", message: "Keep your message under 1,000 characters." };
  }
  if (steps.length > FEEDBACK_MAX_STEPS) {
    return { ok: false, field: "steps", message: "Keep steps to reproduce under 1,000 characters." };
  }
  if (contact.length > FEEDBACK_MAX_CONTACT) {
    return { ok: false, field: "contact", message: "Keep contact details under 120 characters." };
  }
  return { ok: true };
}

export function buildFeedbackPayload(
  draft: FeedbackDraft,
  installId: string,
  metadata: FeedbackMetadata,
): FeedbackPayload {
  const payload: FeedbackPayload = {
    submissionId: draft.submissionId,
    installId,
    category: draft.category,
    subject: draft.subject.trim(),
    message: draft.message.trim(),
    metadata: {
      appVersion: metadata.appVersion,
      buildNumber: metadata.buildNumber,
      androidVersion: metadata.androidVersion,
      deviceModel: metadata.deviceModel,
    },
  };
  const steps = draft.steps.trim();
  if (categoryNeedsSteps(draft.category) && steps) payload.steps = steps;
  const contact = draft.contact.trim();
  if (contact) payload.contact = contact;
  return payload;
}

export function formatFeedbackShareText(draft: FeedbackDraft, metadata: FeedbackMetadata): string {
  const categoryLabel = FEEDBACK_CATEGORIES.find((c) => c.value === draft.category)?.label ?? "Other";
  const lines = [
    `Category: ${categoryLabel}`,
    `Subject: ${draft.subject.trim() || "(none)"}`,
    "",
    draft.message.trim(),
  ];
  if (categoryNeedsSteps(draft.category) && draft.steps.trim()) {
    lines.push("", `Steps: ${draft.steps.trim()}`);
  }
  if (draft.contact.trim()) {
    lines.push("", `Reply to: ${draft.contact.trim()}`);
  }
  lines.push(
    "",
    `App: ${metadata.appVersion} (${metadata.buildNumber})`,
    `Device: Android ${metadata.androidVersion} · ${metadata.deviceModel}`,
  );
  return lines.join("\n");
}

export function buildGitHubIssueUrl(draft: FeedbackDraft, metadata: FeedbackMetadata): string {
  const categoryLabel = FEEDBACK_CATEGORIES.find((c) => c.value === draft.category)?.label ?? "Other";
  const title = `[${categoryLabel}] ${draft.subject.trim()}`.slice(0, 120);
  const body = formatFeedbackShareText(draft, metadata);
  return `https://github.com/lagnajit007/kharcha/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}

export function configuredFeedbackEndpoint(): string | undefined {
  const url = process.env.EXPO_PUBLIC_FEEDBACK_URL?.trim();
  return url && /^https:\/\//i.test(url) ? url : undefined;
}

export async function submitFeedback(
  payload: FeedbackPayload,
  endpointUrl: string | undefined = configuredFeedbackEndpoint(),
  fetchImpl: typeof fetch = fetch,
): Promise<FeedbackSubmitResult> {
  if (!endpointUrl) {
    return {
      status: "error",
      message: "Feedback service isn't set up in this build yet. Try sharing by email.",
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  let response: Response;
  try {
    response = await fetchImpl(endpointUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch {
    return {
      status: "offline",
      message: "No connection. Your message is saved here. Try again when online.",
    };
  } finally {
    clearTimeout(timeout);
  }

  if (response.status === 429) {
    return {
      status: "rate_limited",
      message: "Too many feedback messages sent this hour. Try again later.",
    };
  }

  if (!response.ok) {
    return {
      status: "error",
      message: "Couldn't send. Try again, or share by email.",
    };
  }

  return { status: "sent" };
}
