import { createTestDb } from "./test-db";
import {
  countPayments,
  createAutoRule,
  listAutoRules,
  listGoalsWithProgress,
  listPayments,
  savePayment,
  seedStarter,
  upsertGoal,
} from "./repo";
import { deleteEverything, exportBackupSnapshot, exportPaymentsCsv, restoreBackupSnapshot } from "./backup";

const NOW = Date.parse("2026-11-28T10:00:00+05:30");

describe("backup, CSV export & wipe (Phase F)", () => {
  it("exports CSV with proper quoting for commas and quotes", async () => {
    const { db } = await createTestDb();
    seedStarter(db);
    savePayment(
      db,
      {
        amountPaise: 12550,
        shopName: 'Chai, "Corner" Stall',
        upiApp: "gpay",
        note: "Two cups, extra ginger",
        occurredAt: NOW,
        lines: [{ itemName: "Chai", amountPaise: 12550, qty: 2 }],
      },
      NOW,
    );
    const csv = exportPaymentsCsv(db);
    const lines = csv.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("Payee,Amount (INR)");
    expect(lines[1]).toContain('"Chai, ""Corner"" Stall"');
    expect(lines[1]).toContain("125.50");
    expect(lines[1]).toContain("Chai x2");
  });

  it("exports, merges without duplicates, replaces, and wipes cleanly", async () => {
    const { db: src } = await createTestDb();
    seedStarter(src);
    const pid = savePayment(
      src,
      {
        amountPaise: 6000,
        shopName: "Nandini",
        upiApp: "gpay",
        occurredAt: NOW,
        lines: [{ itemName: "Milk", amountPaise: 6000 }],
      },
      NOW,
    );
    const p = listPayments(src)[0];
    const milkId = p.lines[0].itemId!;
    createAutoRule(src, p.shopId!, 6000, milkId, NOW);
    upsertGoal(src, { itemId: milkId, limitPaise: 150000 }, NOW);
    expect(pid).toBeGreaterThan(0);

    const snap = exportBackupSnapshot(src, NOW);

    // Restore into a second DB that already contains an identical payment
    const { db: dst } = await createTestDb();
    seedStarter(dst);
    savePayment(
      dst,
      {
        amountPaise: 6000,
        shopName: "Nandini",
        upiApp: "gpay",
        occurredAt: NOW,
        lines: [{ itemName: "Milk", amountPaise: 6000 }],
      },
      NOW,
    );
    const merged = restoreBackupSnapshot(dst, snap, "merge");
    expect(merged).toEqual({ insertedPayments: 0, skippedDuplicates: 1 });
    expect(listAutoRules(dst)).toHaveLength(1);
    expect(listGoalsWithProgress(dst, NOW)).toHaveLength(1);

    // Delete everything wipes payments/goals/rules but keeps starter items
    deleteEverything(dst);
    expect(countPayments(dst)).toBe(0);
    expect(listAutoRules(dst)).toHaveLength(0);
    expect(listGoalsWithProgress(dst, NOW)).toHaveLength(0);

    // Replace mode restores everything identically
    const replaced = restoreBackupSnapshot(dst, snap, "replace");
    expect(replaced.insertedPayments).toBe(1);
    expect(countPayments(dst)).toBe(1);
    expect(listAutoRules(dst)).toHaveLength(1);
    expect(listGoalsWithProgress(dst, NOW)).toHaveLength(1);
  });
});
