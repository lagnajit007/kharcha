import fs from "node:fs";
import path from "node:path";
import { createTestDb } from "@/db/test-db";
import { countPayments } from "@/db/repo";
import { cleanStatementPayee, importBankStatementCsv, parseBankStatementCsv } from "./statement";

describe("Spec 05 bank statement CSV parser", () => {
  it("parses Indian bank statement CSV rows with quoted commas, debit/credit columns, and UPI narrations", () => {
    const csv = fs.readFileSync(
      path.resolve(__dirname, "../../tests/statement-corpus/sample-bank-statement.csv"),
      "utf8",
    );
    const rows = parseBankStatementCsv(csv);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      direction: "debit",
      amountPaise: 24_700,
      payee: "Blue Tokai",
      upiRef: "412345678901",
    });
    expect(rows[1]).toMatchObject({
      direction: "credit",
      amountPaise: 150_000,
      payee: "Rahul Verma",
    });
    expect(rows[2]).toMatchObject({
      direction: "debit",
      amountPaise: 120_500,
      payee: "Fresh Mart Bengaluru",
    });
  });

  it("imports parsed rows into SQLite and deduplicates on repeat import", async () => {
    const { db } = await createTestDb();
    const csv = fs.readFileSync(
      path.resolve(__dirname, "../../tests/statement-corpus/sample-bank-statement.csv"),
      "utf8",
    );
    const first = importBankStatementCsv(db, csv, 1_765_000_000_000);
    expect(first).toEqual({ seen: 3, imported: 3, duplicates: 0, skipped: 0 });
    expect(countPayments(db)).toBe(3);

    const repeat = importBankStatementCsv(db, csv, 1_765_000_010_000);
    expect(repeat).toEqual({ seen: 3, imported: 0, duplicates: 3, skipped: 0 });
    expect(countPayments(db)).toBe(3);
  });

  it("normalises messy UPI/IMPS statement narration strings into readable shop names", () => {
    expect(cleanStatementPayee("UPI/DR/412345678901/BLUE TOKAI/HDFC/bluetokai@okaxis")).toBe("BLUE TOKAI");
    expect(cleanStatementPayee("IMPS-P2A-991122-RAHUL VERMA-YESB")).toBe("RAHUL VERMA");
  });
});
