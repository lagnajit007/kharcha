import { createTestDb } from "@/db/test-db";
import {
  buildFeedbackPayload,
  buildGitHubIssueUrl,
  clearFeedbackDraft,
  EMPTY_FEEDBACK_DRAFT,
  formatFeedbackShareText,
  getOrCreateInstallId,
  loadFeedbackDraft,
  saveFeedbackDraft,
  submitFeedback,
  validateFeedbackDraft,
  type FeedbackDraft,
  type FeedbackMetadata,
} from "./feedback";

const META: FeedbackMetadata = {
  appVersion: "1.0.0",
  buildNumber: "2",
  androidVersion: "15",
  deviceModel: "V2511",
};

describe("feedback client logic", () => {
  it("validates required category, subject bounds, and message limit", () => {
    expect(validateFeedbackDraft({ ...EMPTY_FEEDBACK_DRAFT, submissionId: "s1", subject: "Hi", message: "Body" })).toEqual({
      ok: false,
      field: "subject",
      message: "Add a short subject (at least 3 characters).",
    });

    expect(
      validateFeedbackDraft({ ...EMPTY_FEEDBACK_DRAFT, submissionId: "s1", subject: "Bug report", message: "   " }),
    ).toEqual({
      ok: false,
      field: "message",
      message: "Describe what happened before sending.",
    });

    expect(
      validateFeedbackDraft({
        ...EMPTY_FEEDBACK_DRAFT,
        submissionId: "s1",
        subject: "Long body",
        message: "x".repeat(1001),
      }),
    ).toEqual({
      ok: false,
      field: "message",
      message: "Keep your message under 1,000 characters.",
    });

    expect(
      validateFeedbackDraft({
        submissionId: "s1",
        category: "bug",
        subject: "Home total",
        message: "Total lagged after save",
        steps: "Add payment",
        contact: "",
      }),
    ).toEqual({ ok: true });
  });

  it("includes only allowlisted metadata and keeps submissionId stable for retries", () => {
    const draft: FeedbackDraft = {
      submissionId: "sub-123",
      category: "idea",
      subject: "Period sheet",
      message: "Remember last viewed tab",
      steps: "Should be omitted for non-bug",
      contact: "tester@example.com",
    };

    const payload = buildFeedbackPayload(draft, "install-abc", META);
    expect(payload).toEqual({
      submissionId: "sub-123",
      installId: "install-abc",
      category: "idea",
      subject: "Period sheet",
      message: "Remember last viewed tab",
      contact: "tester@example.com",
      metadata: META,
    });
    expect(Object.keys(payload)).not.toContain("steps");
    expect(JSON.stringify(payload)).not.toMatch(/paise|shopName|upiRef|sms/i);
  });

  it("persists draft and installId locally across restarts until cleared", async () => {
    const { db } = await createTestDb();
    const id1 = getOrCreateInstallId(db, () => "install-fixed");
    const id2 = getOrCreateInstallId(db, () => "install-other");
    expect(id1).toBe("install-fixed");
    expect(id2).toBe("install-fixed");

    const draft: FeedbackDraft = {
      submissionId: "sub-456",
      category: "wrong_number",
      subject: "Refund math",
      message: "Monthly total off by 10",
      steps: "Add refund",
      contact: "",
    };
    saveFeedbackDraft(db, draft);
    expect(loadFeedbackDraft(db, () => "new-id")).toEqual(draft);

    clearFeedbackDraft(db);
    const next = loadFeedbackDraft(db, () => "fresh-sub-id");
    expect(next.submissionId).toBe("fresh-sub-id");
    expect(next.subject).toBe("");
    expect(next.message).toBe("");
  });

  it("handles offline, rate-limited, server-500, unconfigured, and success states", async () => {
    const payload = buildFeedbackPayload(
      {
        submissionId: "sub-1",
        category: "bug",
        subject: "Crash on lock",
        message: "Screen stays dark",
        steps: "Tap lock",
        contact: "",
      },
      "inst-1",
      META,
    );

    expect(await submitFeedback(payload, undefined)).toEqual({
      status: "error",
      message: "Feedback service isn't set up in this build yet. Try sharing by email.",
    });

    const offlineFetch = jest.fn(async () => {
      throw new TypeError("Network request failed");
    });
    expect(await submitFeedback(payload, "https://example.invalid/api/feedback", offlineFetch)).toEqual({
      status: "offline",
      message: "No connection. Your message is saved here. Try again when online.",
    });

    const rateFetch = jest.fn(async () => new Response(JSON.stringify({ error: "rate_limited" }), { status: 429 }));
    expect(await submitFeedback(payload, "https://example.invalid/api/feedback", rateFetch)).toEqual({
      status: "rate_limited",
      message: "Too many feedback messages sent this hour. Try again later.",
    });

    const errFetch = jest.fn(async () => new Response("Internal error", { status: 500 }));
    expect(await submitFeedback(payload, "https://example.invalid/api/feedback", errFetch)).toEqual({
      status: "error",
      message: "Couldn't send. Try again, or share by email.",
    });

    const okFetch = jest.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    expect(await submitFeedback(payload, "https://example.invalid/api/feedback", okFetch)).toEqual({
      status: "sent",
    });

    const shareText = formatFeedbackShareText(
      {
        submissionId: "sub-1",
        category: "bug",
        subject: "Crash on lock",
        message: "Screen stays dark",
        steps: "Tap lock",
        contact: "",
      },
      META,
    );
    expect(shareText).toContain("Category: Bug");
    expect(shareText).toContain("App: 1.0.0 (2)");
    expect(shareText).toContain("Android 15 · V2511");

    const ghUrl = buildGitHubIssueUrl(
      {
        submissionId: "sub-1",
        category: "bug",
        subject: "Crash on lock",
        message: "Screen stays dark",
        steps: "Tap lock",
        contact: "",
      },
      META,
    );
    expect(ghUrl).toContain("https://github.com/lagnajit007/kharcha/issues/new?");
    expect(ghUrl).toContain("Crash%20on%20lock");
  });
});
