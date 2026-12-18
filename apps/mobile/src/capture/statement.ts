import { and, eq, gte, lte, sql } from "drizzle-orm";
import { payment } from "@/db/schema";
import type { Db } from "@/db/types";
import { refreshSearch } from "@/db/repo";
import { parseRupees } from "@/lib/money";
import { resolveMerchantIdentity } from "@/merchants/resolver";

export type ParsedStatementRow = {
  occurredAt: number;
  direction: "debit" | "credit";
  amountPaise: number;
  payee: string;
  upiRef: string | null;
};

export type StatementImportStats = {
  seen: number;
  imported: number;
  duplicates: number;
  skipped: number;
};

const DAY_WINDOW_MS = 24 * 60 * 60_000;

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function parseStatementDate(raw: string): number | null {
  const s = raw.trim().split(/\s+/)[0];
  if (!s) return null;
  // DD/MM/YYYY or DD-MM-YYYY
  let m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]) - 1;
    const yr = Number(m[3].length === 2 ? `20${m[3]}` : m[3]);
    const ts = Date.UTC(yr, month, day, 6, 30, 0);
    return Number.isFinite(ts) ? ts : null;
  }
  // YYYY-MM-DD
  m = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (m) {
    const ts = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 6, 30, 0);
    return Number.isFinite(ts) ? ts : null;
  }
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseAmountCell(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[₹,\s]/g, "").replace(/^(?:INR|Rs\.?)/i, "");
  return parseRupees(cleaned);
}

/** Strips Indian UPI/IMPS/NEFT/POS narration boilerplate to surface readable shop/payee names. */
export function cleanStatementPayee(narration: string): string {
  const raw = narration.trim();
  if (!raw) return "Unknown";
  const upiParts = raw.split("/").map((p) => p.trim()).filter(Boolean);
  if (upiParts[0]?.toUpperCase() === "UPI" && upiParts.length >= 4) {
    const candidate = upiParts.find((p, i) => i >= 2 && !/^\d{6,}$/.test(p) && p !== "DR" && p !== "CR");
    if (candidate) return candidate;
  }
  if (/^IMPS-/i.test(raw)) {
    const segs = raw.split("-").map((p) => p.trim()).filter(Boolean);
    const candidate = segs.find((p, i) => i >= 2 && !/^\d+$/.test(p));
    if (candidate) return candidate;
  }
  const stripped = raw
    .replace(/^(POS DEBIT|POS|NEFT|RTGS|UPI|ACH)\s+/i, "")
    .replace(/\b\d{10,}\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return stripped || "Unknown";
}

function findColumn(headers: string[], patterns: RegExp[]): number {
  return headers.findIndex((h) => patterns.some((p) => p.test(h)));
}

export function parseBankStatementCsv(csvText: string): ParsedStatementRow[] {
  const lines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let headerIdx = -1;
  let headers: string[] = [];
  for (let i = 0; i < Math.min(lines.length, 25); i++) {
    const cols = parseCsvLine(lines[i]!).map((c) => c.toLowerCase());
    const hasDate = cols.some((c) => /date/.test(c));
    const hasDesc = cols.some((c) => /narration|description|particulars|remark|details/.test(c));
    if (hasDate && hasDesc) {
      headerIdx = i;
      headers = cols;
      break;
    }
  }
  if (headerIdx < 0) return [];

  const dateCol = findColumn(headers, [/txn\s*date|transaction\s*date|^date$/]);
  const descCol = findColumn(headers, [/narration|description|particulars|remark|details/]);
  const debitCol = findColumn(headers, [/debit|withdrawal/]);
  const creditCol = findColumn(headers, [/credit|deposit/]);
  const amountCol = findColumn(headers, [/^amount$/]);
  const typeCol = findColumn(headers, [/^type$|dr\s*\/?\s*cr/]);
  const refCol = findColumn(headers, [/ref|utr|chq/]);

  if (dateCol < 0 || descCol < 0) return [];

  const out: ParsedStatementRow[] = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]!);
    const occurredAt = parseStatementDate(cells[dateCol] ?? "");
    const rawDesc = cells[descCol] ?? "";
    if (!occurredAt || !rawDesc) continue;

    let direction: "debit" | "credit" | null = null;
    let amountPaise: number | null = null;

    if (debitCol >= 0 || creditCol >= 0) {
      const dr = debitCol >= 0 ? parseAmountCell(cells[debitCol]) : null;
      const cr = creditCol >= 0 ? parseAmountCell(cells[creditCol]) : null;
      if (dr && dr > 0) {
        direction = "debit";
        amountPaise = dr;
      } else if (cr && cr > 0) {
        direction = "credit";
        amountPaise = cr;
      }
    } else if (amountCol >= 0) {
      amountPaise = parseAmountCell(cells[amountCol]);
      const tVal = (typeCol >= 0 ? cells[typeCol] : "").toLowerCase();
      direction = /cr|credit/.test(tVal) ? "credit" : "debit";
    }

    if (!direction || !amountPaise || amountPaise <= 0) continue;
    const rawRef = refCol >= 0 ? cells[refCol]?.trim() : "";
    const upiRef = rawRef && /^[a-z0-9]{6,}$/i.test(rawRef) ? rawRef : null;
    out.push({
      occurredAt,
      direction,
      amountPaise,
      payee: cleanStatementPayee(rawDesc),
      upiRef,
    });
  }
  return out;
}

/**
 * Imports parsed CSV statement rows into SQLite with strict dedupe against existing payments
 * (matching `upiRef` first, else `amountPaise` + `direction` within +/-24h when refs don't conflict).
 */
export function importBankStatementCsv(db: Db, csvText: string, now = Date.now()): StatementImportStats {
  const rows = parseBankStatementCsv(csvText);
  const stats: StatementImportStats = { seen: rows.length, imported: 0, duplicates: 0, skipped: 0 };
  if (!rows.length) return stats;

  const createdIds: number[] = [];
  db.transaction((tx) => {
    for (const r of rows) {
      if (r.upiRef) {
        const byRef = tx
          .select({ id: payment.id })
          .from(payment)
          .where(and(eq(payment.upiRef, r.upiRef), eq(payment.direction, r.direction)))
          .get();
        if (byRef) {
          stats.duplicates++;
          continue;
        }
      }

      const byWindow = tx
        .select({ id: payment.id, upiRef: payment.upiRef })
        .from(payment)
        .where(
          and(
            eq(payment.amountPaise, r.amountPaise),
            eq(payment.direction, r.direction),
            gte(payment.occurredAt, r.occurredAt - DAY_WINDOW_MS),
            lte(payment.occurredAt, r.occurredAt + DAY_WINDOW_MS),
          ),
        )
        .orderBy(sql`abs(${payment.occurredAt} - ${r.occurredAt})`)
        .get();

      if (byWindow && (!r.upiRef || !byWindow.upiRef || byWindow.upiRef === r.upiRef)) {
        stats.duplicates++;
        continue;
      }

      const resolved = resolveMerchantIdentity(tx, { payee: r.payee }, now);
      const inserted = tx
        .insert(payment)
        .values({
          amountPaise: r.amountPaise,
          direction: r.direction,
          occurredAt: r.occurredAt,
          shopId: resolved?.shopId ?? null,
          rawPayee: r.payee,
          upiRef: r.upiRef,
          status: "untagged",
          kind: "spend",
          source: "manual",
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: payment.id })
        .get();

      createdIds.push(inserted.id);
      stats.imported++;
    }
    if (createdIds.length) refreshSearch(tx, createdIds);
  });

  return stats;
}
