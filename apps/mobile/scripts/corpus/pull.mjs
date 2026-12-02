#!/usr/bin/env node
/**
 * Pulls bank and UPI SMS from a USB-connected phone into a local JSON file, for building the
 * anonymised parser corpus. Raw messages must stay outside the repo; this script prints counts
 * only, never message text.
 *
 *   node scripts/corpus/pull.mjs <out.json> [--days 180]
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";

const [out, ...rest] = process.argv.slice(2);
if (!out) {
  console.error("usage: pull.mjs <out.json> [--days 180]");
  process.exit(1);
}
const days = Number(rest[rest.indexOf("--days") + 1]) || 180;
if (path.resolve(out).toLowerCase().includes(path.resolve(".").toLowerCase())) {
  console.error("Refusing to write raw SMS inside the project folder. Use a scratch folder.");
  process.exit(1);
}

const adb = process.env.ADB ?? path.join(process.env.LOCALAPPDATA ?? "", "Android/Sdk/platform-tools/adb.exe");
const raw = execFileSync(
  adb,
  ["shell", "content", "query", "--uri", "content://sms/inbox", "--projection", "address:date:body"],
  { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, env: { ...process.env, MSYS_NO_PATHCONV: "1" } },
);

// Rows look like "Row: 12 address=AX-SBIUPI-S, date=1732500000000, body=...", and bodies can span lines.
const rows = [];
const re = /^Row: \d+ address=(.*?), date=(\d+), body=([\s\S]*?)(?=\r?\nRow: \d+ |\s*$)/gm;
for (let m; (m = re.exec(raw));) rows.push({ sender: m[1].trim(), receivedAt: Number(m[2]), body: m[3].trim() });

/** DLT headers look like "AX-SBIUPI-S": keep banks, UPI apps and card issuers. */
const FINANCIAL =
  /^[A-Z]{2}-(?=[A-Z0-9]{4,8}(?:-[A-Z])?$)[A-Z0-9]*(SBI|HDFC|ICICI|AXIS|KOTAK|BNK|BANK|UPI|PHONPE|PAYTM|GPAY|AMAZON|NAVI|CRED|IDFC|INDUS|YES|CANB|PNB|BOB|UNION|FED|RBL|AUBANK)/;
const since = Date.now() - days * 86_400_000;
const kept = rows.filter((r) => FINANCIAL.test(r.sender) && r.receivedAt >= since);

writeFileSync(out, JSON.stringify(kept, null, 1));
const bySender = {};
for (const r of kept)
  bySender[r.sender.slice(3).replace(/-[A-Z]$/, "")] = (bySender[r.sender.slice(3).replace(/-[A-Z]$/, "")] ?? 0) + 1;
console.log(`inbox rows: ${rows.length}, financial in last ${days} days: ${kept.length}`);
console.log(
  Object.entries(bySender)
    .sort((a, b) => b[1] - a[1])
    .map(([s, n]) => `${s} ${n}`)
    .join(", "),
);
