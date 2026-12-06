import assert from "node:assert/strict";
import test from "node:test";
import {
  createFeedbackHandler,
  sanitizeSheetCell,
  validateServerPayload,
} from "./feedback-server.mjs";

const VALID_BODY = {
  submissionId: "sub-1",
  installId: "inst-1",
  category: "bug",
  subject: "Home total",
  message: "Test message",
  steps: "Tap Add",
  contact: "tester@example.com",
  metadata: {
    appVersion: "1.0.0",
    buildNumber: "2",
    androidVersion: "15",
    deviceModel: "V2511",
  },
};

test("escapes spreadsheet formula prefixes and strips control characters (K5)", () => {
  assert.equal(sanitizeSheetCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(sanitizeSheetCell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
  assert.equal(sanitizeSheetCell("-1+1"), "'-1+1");
  assert.equal(sanitizeSheetCell("@HYPERLINK()"), "'@HYPERLINK()");
  assert.equal(sanitizeSheetCell("hello\u0000\u0007world"), "helloworld");
});

test("rejects unknown fields and invalid lengths", () => {
  const unknownTop = validateServerPayload({ ...VALID_BODY, amountPaise: 500 });
  assert.equal(unknownTop.ok, false);

  const unknownMeta = validateServerPayload({
    ...VALID_BODY,
    metadata: { ...VALID_BODY.metadata, extra: "no" },
  });
  assert.equal(unknownMeta.ok, false);

  const shortSubject = validateServerPayload({ ...VALID_BODY, subject: "ab" });
  assert.equal(shortSubject.ok, false);
});

test("appends one row per submission, deduplicates retries (K2), and enforces rate limits (K7)", async () => {
  const appended = [];
  const handler = createFeedbackHandler({
    appendRow: async (row) => {
      appended.push(row);
    },
    rateLimitPerHour: 5,
  });

  // First submission creates 1 row with formula-escaped subject.
  const first = await handler({
    method: "POST",
    ip: "1.2.3.4",
    body: { ...VALID_BODY, subject: "=IMPORTXML()" },
    nowMs: 1_000,
  });
  assert.equal(first.status, 200);
  assert.equal(appended.length, 1);
  assert.equal(appended[0][3], "'=IMPORTXML()");

  // Double-tap / retry with same submissionId creates zero additional rows.
  const dup = await handler({
    method: "POST",
    ip: "1.2.3.4",
    body: { ...VALID_BODY, subject: "=IMPORTXML()" },
    nowMs: 2_000,
  });
  assert.equal(dup.status, 200);
  assert.equal(dup.body.duplicate, true);
  assert.equal(appended.length, 1);

  // Submissions 2..5 succeed; 6th within the same hour is rate-limited (429).
  for (let i = 2; i <= 5; i += 1) {
    const res = await handler({
      method: "POST",
      ip: "1.2.3.4",
      body: { ...VALID_BODY, submissionId: `sub-${i}` },
      nowMs: 3_000 + i,
    });
    assert.equal(res.status, 200);
  }
  const limited = await handler({
    method: "POST",
    ip: "1.2.3.4",
    body: { ...VALID_BODY, submissionId: "sub-6" },
    nowMs: 10_000,
  });
  assert.equal(limited.status, 429);
  assert.equal(appended.length, 5);
});
