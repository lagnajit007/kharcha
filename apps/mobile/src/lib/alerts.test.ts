import { sql } from "drizzle-orm";
import { createTestDb } from "@/db/test-db";
import { savePayment, seedStarter, setSetting, upsertGoal } from "@/db/repo";
import { collectDailySummaryAlert, collectGoalAlerts, collectMonthlyRecapAlert } from "./alerts";
import { PROMPT_LOCK_DETAILS_KEY, PROMPT_MODE_KEY } from "./prompts";

const ist = (iso: string) => Date.parse(`${iso}+05:30`);

describe("local alert notifications (C7, E3, E4)", () => {
  it("fires 80% and 100% goal alerts at most once each per month", async () => {
    const { db } = await createTestDb();
    seedStarter(db);
    const now = ist("2026-11-15T10:00:00");

    const p1 = savePayment(
      db,
      {
        amountPaise: 8500,
        shopName: "Nandini",
        upiApp: "gpay",
        occurredAt: now,
        lines: [{ itemName: "Milk", amountPaise: 8500 }],
      },
      now,
    );
    const rows = db.all<{ id: number }>(sql`select id from item where name = 'Milk'`);
    upsertGoal(db, { itemId: rows[0].id, limitPaise: 10000 }, now);
    expect(p1).toBeGreaterThan(0);

    const first = collectGoalAlerts(db, now);
    expect(first).toHaveLength(1);
    expect(first[0].title).toContain("Close to Milk limit");
    // Does not repeat on second check
    expect(collectGoalAlerts(db, now)).toEqual([]);

    // Push past 100%
    savePayment(
      db,
      {
        amountPaise: 2000,
        shopName: "Nandini",
        upiApp: "gpay",
        occurredAt: now + 1000,
        lines: [{ itemName: "Milk", amountPaise: 2000 }],
      },
      now + 1000,
    );
    const second = collectGoalAlerts(db, now + 1000);
    expect(second).toHaveLength(1);
    expect(second[0].title).toContain("Milk limit reached");
    expect(collectGoalAlerts(db, now + 1000)).toEqual([]);
  });

  it("dispatches daily summary once per day in daily mode outside quiet hours", async () => {
    const { db } = await createTestDb();
    seedStarter(db);
    setSetting(db, PROMPT_MODE_KEY, "daily");
    const morning = ist("2026-11-15T10:00:00");
    const evening = ist("2026-11-15T20:30:00");
    savePayment(
      db,
      { amountPaise: 5000, shopName: "Tea Stall", upiApp: "gpay", occurredAt: morning, lines: [] },
      morning,
    );

    expect(collectDailySummaryAlert(db, morning)).toBeNull();
    const hit = collectDailySummaryAlert(db, evening);
    expect(hit).toMatchObject({ title: "1 payment to tag", channelKey: "daily" });
    expect(collectDailySummaryAlert(db, evening + 60_000)).toBeNull();
  });

  it("fires monthly recap alert on the 1st of the month and respects lock privacy", async () => {
    const { db } = await createTestDb();
    seedStarter(db);
    const nov = ist("2026-11-20T12:00:00");
    const dec1 = ist("2026-12-01T09:00:00");
    savePayment(db, { amountPaise: 12000, shopName: "Cafe", upiApp: "gpay", occurredAt: nov, lines: [] }, nov);

    expect(collectMonthlyRecapAlert(db, nov)).toBeNull();

    setSetting(db, "lock.enabled", "1");
    setSetting(db, PROMPT_LOCK_DETAILS_KEY, "0");
    const recap = collectMonthlyRecapAlert(db, dec1);
    expect(recap).toMatchObject({ title: "Your November recap is ready", deepLink: "kharcha://recap?period=previous" });
    expect(recap?.body).not.toContain("₹");
    expect(collectMonthlyRecapAlert(db, dec1 + 60_000)).toBeNull();
  });
});
