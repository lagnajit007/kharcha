import { appendToGoogleSheet, createFeedbackHandler } from "../lib/feedback-server.mjs";

const handler = createFeedbackHandler({
  appendRow: (row) => appendToGoogleSheet(row),
  rateLimitPerHour: 5,
});

export default async function feedbackApi(req, res) {
  const forwarded = req.headers["x-forwarded-for"];
  const ip = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : req.socket?.remoteAddress ?? "unknown";
  const contentLength = Number(req.headers["content-length"] ?? 0);
  if (contentLength > 16_384) {
    res.status(413).json({ error: "Payload too large" });
    return;
  }
  try {
    const result = await handler({
      method: req.method,
      ip,
      body: req.body,
    });
    res.status(result.status).json(result.body);
  } catch {
    res.status(500).json({ error: "Could not record feedback" });
  }
}
