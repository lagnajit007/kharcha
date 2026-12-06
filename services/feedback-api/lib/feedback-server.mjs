import crypto from "node:crypto";

const ALLOWED_CATEGORIES = new Set(["bug", "wrong_number", "idea", "other"]);
const ALLOWED_TOP_KEYS = new Set([
  "submissionId",
  "installId",
  "category",
  "subject",
  "message",
  "steps",
  "contact",
  "metadata",
]);
const ALLOWED_META_KEYS = new Set(["appVersion", "buildNumber", "androidVersion", "deviceModel"]);

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const FORMULA_PREFIX = /^[=+\-@\t\r]/;
const ONE_HOUR_MS = 3_600_000;

export function sanitizeSheetCell(value) {
  const cleaned = String(value ?? "").replace(CONTROL_CHARS, "").trim();
  if (!cleaned) return "";
  return FORMULA_PREFIX.test(cleaned) ? `'${cleaned}` : cleaned;
}

function isNonEmptyString(val, min, max) {
  if (typeof val !== "string") return false;
  const len = val.trim().length;
  return len >= min && len <= max;
}

export function validateServerPayload(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Invalid request body" };
  }
  for (const key of Object.keys(raw)) {
    if (!ALLOWED_TOP_KEYS.has(key)) return { ok: false, error: `Unknown field: ${key}` };
  }
  if (!isNonEmptyString(raw.submissionId, 1, 120)) return { ok: false, error: "Invalid submissionId" };
  if (!isNonEmptyString(raw.installId, 1, 120)) return { ok: false, error: "Invalid installId" };
  if (!ALLOWED_CATEGORIES.has(raw.category)) return { ok: false, error: "Invalid category" };
  if (!isNonEmptyString(raw.subject, 3, 80)) return { ok: false, error: "Invalid subject" };
  if (!isNonEmptyString(raw.message, 1, 1000)) return { ok: false, error: "Invalid message" };
  if (raw.steps !== undefined && (typeof raw.steps !== "string" || raw.steps.trim().length > 1000)) {
    return { ok: false, error: "Invalid steps" };
  }
  if (raw.contact !== undefined && (typeof raw.contact !== "string" || raw.contact.trim().length > 120)) {
    return { ok: false, error: "Invalid contact" };
  }
  if (!raw.metadata || typeof raw.metadata !== "object" || Array.isArray(raw.metadata)) {
    return { ok: false, error: "Invalid metadata" };
  }
  for (const key of Object.keys(raw.metadata)) {
    if (!ALLOWED_META_KEYS.has(key)) return { ok: false, error: `Unknown metadata field: ${key}` };
    if (!isNonEmptyString(raw.metadata[key], 1, 64)) return { ok: false, error: `Invalid metadata.${key}` };
  }
  return { ok: true, value: raw };
}

function pruneMap(map, cutoffMs) {
  for (const [k, ts] of map.entries()) {
    if (ts < cutoffMs) map.delete(k);
  }
}

export function createFeedbackHandler({ appendRow, rateLimitPerHour = 5 }) {
  const seenSubmissions = new Map();
  const hitsByKey = new Map();

  function isRateLimited(key, nowMs) {
    const cutoff = nowMs - ONE_HOUR_MS;
    const recent = (hitsByKey.get(key) ?? []).filter((ts) => ts >= cutoff);
    if (recent.length >= rateLimitPerHour) {
      hitsByKey.set(key, recent);
      return true;
    }
    recent.push(nowMs);
    hitsByKey.set(key, recent);
    return false;
  }

  return async function handleFeedback({ method, ip, body, nowMs = Date.now() }) {
    if (method !== "POST") return { status: 405, body: { error: "Method not allowed" } };
    const check = validateServerPayload(body);
    if (!check.ok) return { status: 400, body: { error: check.error } };
    const payload = check.value;

    pruneMap(seenSubmissions, nowMs - ONE_HOUR_MS * 24);
    if (seenSubmissions.has(payload.submissionId)) {
      return { status: 200, body: { ok: true, duplicate: true } };
    }

    const ipKey = `ip:${ip || "unknown"}`;
    const installKey = `install:${payload.installId}`;
    if (isRateLimited(ipKey, nowMs) || isRateLimited(installKey, nowMs)) {
      return { status: 429, body: { error: "Rate limit exceeded" } };
    }

    const row = [
      new Date(nowMs).toISOString(),
      sanitizeSheetCell(payload.installId),
      sanitizeSheetCell(payload.category),
      sanitizeSheetCell(payload.subject),
      sanitizeSheetCell(payload.message),
      sanitizeSheetCell(payload.steps ?? ""),
      sanitizeSheetCell(payload.contact ?? ""),
      sanitizeSheetCell(payload.metadata.appVersion),
      sanitizeSheetCell(payload.metadata.buildNumber),
      sanitizeSheetCell(payload.metadata.androidVersion),
      sanitizeSheetCell(payload.metadata.deviceModel),
      "new",
    ];

    await appendRow(row);
    seenSubmissions.set(payload.submissionId, nowMs);
    return { status: 200, body: { ok: true, duplicate: false } };
  };
}

function base64Url(input) {
  return Buffer.from(input).toString("base64url");
}

async function getGoogleAccessToken(email, privateKeyPem) {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64Url(
    JSON.stringify({
      iss: email,
      scope: "https://www.googleapis.com/auth/spreadsheets",
      aud: "https://oauth2.googleapis.com/token",
      exp: nowSec + 3600,
      iat: nowSec,
    }),
  );
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  const signature = signer.sign(privateKeyPem.replace(/\\n/g, "\n")).toString("base64url");

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
  });
  if (!tokenRes.ok) throw new Error(`Google OAuth token failed (${tokenRes.status})`);
  const data = await tokenRes.json();
  return data.access_token;
}

export async function appendToGoogleSheet(row, env = process.env) {
  const email = env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = env.GOOGLE_PRIVATE_KEY;
  const sheetId = env.FEEDBACK_SHEET_ID;
  const range = env.FEEDBACK_SHEET_RANGE || "Sheet1!A:L";
  if (!email || !privateKey || !sheetId) {
    throw new Error("Missing Google Sheet feedback environment variables");
  }

  const accessToken = await getGoogleAccessToken(email, privateKey);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ values: [row] }),
  });
  if (!res.ok) throw new Error(`Sheets append failed (${res.status})`);
}
