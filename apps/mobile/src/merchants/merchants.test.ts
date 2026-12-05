import { eq } from "drizzle-orm";
import { createTestDb } from "@/db/test-db";
import { renameShop, seedStarter, setShopMerchantIdentity } from "@/db/repo";
import { exportBackupSnapshot, restoreBackupSnapshot } from "@/db/backup";
import { merchantLogo, shop } from "@/db/schema";
import { extractMerchantFields } from "./extract";
import { LruCache } from "./lru";
import { matchBundledBrand } from "./bundled";
import { canonicalizeName, extractVpaBrandSlug, isHighConfidenceFuzzyMatch, normalizeMerchant } from "./normalize";
import {
  clearMerchantCacheForTests,
  getMerchantPresentations,
  reconcileMerchants,
  resolveMerchantIdentity,
} from "./resolver";

const T0 = Date.parse("2026-11-20T12:00:00+05:30");

describe("merchant extraction & normalization (§2–§3)", () => {
  it("extracts structured fields across bank narration formats without assuming first token is merchant", () => {
    const upiSlash = extractMerchantFields({ narration: "UPI/P2M/412345678901/SWIGGY/HDFC" });
    expect(upiSlash.candidateName).toBe("SWIGGY");
    expect(upiSlash.referenceId).toBe("412345678901");

    const pos = extractMerchantFields({ narration: "POS 4111XXXXXXXX1234 AMAZON INDIA PVT LTD" });
    expect(pos.candidateName).toBe("AMAZON INDIA PVT LTD");

    const vpa = extractMerchantFields({ payee: "zomato.payu@hdfcbank", upiId: "zomato.payu@hdfcbank" });
    expect(vpa.vpaLocalPart).toBe("zomato.payu");
    expect(vpa.vpaHandleProvider).toBe("hdfcbank");
    const norm = normalizeMerchant(vpa);
    expect(norm.bundledKey).toBe("zomato");
    expect(norm.displayName).toBe("Zomato");
  });

  it("ignores aggregator/numeric VPA handles while extracting genuine brand handles", () => {
    expect(extractVpaBrandSlug("paytmqr281005050101@paytm".split("@")[0])).toBeNull();
    expect(extractVpaBrandSlug("9876543210")).toBeNull();
    expect(extractVpaBrandSlug("bharatpe.90123456")).toBeNull();
    expect(extractVpaBrandSlug("swiggy")).toBe("swiggy");
    expect(extractVpaBrandSlug("bluetokai.blr")).toBe("bluetokai");
  });

  it("strips legal suffixes and prevents merging distinct businesses or individuals", () => {
    expect(canonicalizeName("BUNDL TECHNOLOGIES PVT. LTD.").key).toBe("bundl");
    expect(normalizeMerchant(extractMerchantFields({ payee: "UBER INDIA SYSTEMS PVT. LTD." })).canonicalKey).toBe(
      "uber",
    );

    const rajuTea = normalizeMerchant(extractMerchantFields({ payee: "RAJU TEA STALL" }));
    const rajuMed = normalizeMerchant(extractMerchantFields({ payee: "RAJU MEDICAL STORE" }));
    expect(isHighConfidenceFuzzyMatch(rajuTea, rajuMed)).toBe(false);

    const rahul1 = normalizeMerchant(extractMerchantFields({ payee: "Rahul Sharma", upiId: "rahul.s@okaxis" }));
    const rahul2 = normalizeMerchant(extractMerchantFields({ payee: "Rahul Verma", upiId: "rahul.v@okaxis" }));
    expect(rahul1.merchantKind).toBe("individual");
    expect(isHighConfidenceFuzzyMatch(rahul1, rahul2)).toBe(false);

    const typo1 = normalizeMerchant(extractMerchantFields({ payee: "BlueTokai Coffee" }));
    const typo2 = normalizeMerchant(extractMerchantFields({ payee: "Blutokai Coffee" }));
    expect(isHighConfidenceFuzzyMatch(typo1, typo2)).toBe(true);
  });

  it("requires corroboration for ambiguous brand names", () => {
    expect(matchBundledBrand("ola", null)).toBeNull();
    expect(matchBundledBrand("ola", "olamoney")?.key).toBe("ola");
    expect(matchBundledBrand("ola cabs", null)?.key).toBe("ola");
    expect(matchBundledBrand("apple", null)).toBeNull();
  });

  it("does not classify synthetic QA labels as individual people", () => {
    const synthetic = normalizeMerchant(extractMerchantFields({ payee: "Kharcha QA Merchant" }));
    expect(synthetic.merchantKind).toBe("unknown");
  });
});

describe("merchant identity resolver & performance (§3, §5, §6, §10)", () => {
  beforeEach(() => {
    clearMerchantCacheForTests();
  });

  it("respects user-confirmed renames over automated resolution", async () => {
    const { db } = await createTestDb();
    seedStarter(db);

    const first = resolveMerchantIdentity(db, { payee: "BUNDL TECHNOLOGIES PVT LTD", upiId: "swiggy@icici" }, T0)!;
    renameShop(db, first.shopId, "Swiggy Food");

    const second = resolveMerchantIdentity(db, { payee: "SWIGGY", upiId: "swiggy@icici" }, T0 + 1000)!;
    expect(second.shopId).toBe(first.shopId);
    expect(second.source).toBe("user_confirmed");
    const row = db.select().from(shop).where(eq(shop.id, first.shopId)).get()!;
    expect(row.displayName).toBe("Swiggy Food");
  });

  it("handles unseen merchants, local shops, and individual UPI recipients cleanly", async () => {
    const { db } = await createTestDb();
    seedStarter(db);

    const unknownBiz = resolveMerchantIdentity(db, { payee: "BLUE TOKAI ROASTERS PVT LTD" }, T0)!;
    expect(unknownBiz.merchantKind).toBe("business");
    const person = resolveMerchantIdentity(db, { payee: "Nidhi Chaurasiya", upiId: "9876543210@ybl" }, T0)!;
    expect(person.merchantKind).toBe("individual");

    const logoBiz = db.select().from(merchantLogo).where(eq(merchantLogo.shopId, unknownBiz.shopId)).get()!;
    const logoPerson = db.select().from(merchantLogo).where(eq(merchantLogo.shopId, person.shopId)).get()!;
    expect(logoBiz.status).toBe("pending");
    expect(logoPerson.status).toBe("unavailable");
  });

  it("keeps user-corrected identity through future resolution and backup restore", async () => {
    const { db } = await createTestDb();
    seedStarter(db);

    const person = resolveMerchantIdentity(db, { payee: "Ola" }, T0)!;
    setShopMerchantIdentity(db, person.shopId, "individual", null, T0 + 1);
    const correctedPerson = resolveMerchantIdentity(db, { payee: "Ola" }, T0 + 2)!;
    expect(correctedPerson.shopId).toBe(person.shopId);
    expect(correctedPerson.merchantKind).toBe("individual");
    expect(getMerchantPresentations(db, [person.shopId]).get(person.shopId)?.bundledKey).toBeNull();

    const business = resolveMerchantIdentity(db, { payee: "Local Corner Store" }, T0 + 3)!;
    setShopMerchantIdentity(db, business.shopId, "business", "swiggy", T0 + 4);
    const snapshot = exportBackupSnapshot(db, T0 + 5);
    const restored = await createTestDb();
    restoreBackupSnapshot(restored.db, snapshot, "replace");

    const restoredShop = restored.db.select().from(shop).where(eq(shop.id, business.shopId)).get()!;
    expect(restoredShop.canonicalKey).toBe("swiggy");
    expect(restoredShop.userConfirmed).toBe(true);
    expect(getMerchantPresentations(restored.db, [business.shopId]).get(business.shopId)?.bundledKey).toBe("swiggy");
    const future = resolveMerchantIdentity(restored.db, { payee: "Local Corner Store" }, T0 + 6)!;
    expect(future.shopId).toBe(business.shopId);
    expect(future.merchantKind).toBe("business");
  });

  it("measures LRU lookup latency and cache hits over 1,000 repeated merchants", async () => {
    const { db } = await createTestDb();
    seedStarter(db);
    const ids: number[] = [];
    for (let i = 0; i < 40; i++) {
      ids.push(resolveMerchantIdentity(db, { payee: `Merchant ${i} Store` }, T0)!.shopId);
    }
    clearMerchantCacheForTests();
    const startCold = performance.now();
    getMerchantPresentations(db, ids);
    const coldMs = performance.now() - startCold;

    const startWarm = performance.now();
    for (let i = 0; i < 25; i++) {
      const map = getMerchantPresentations(db, ids);
      expect(map.size).toBe(40);
    }
    const warmMs = performance.now() - startWarm;
    expect(coldMs).toBeLessThan(100);
    expect(warmMs).toBeLessThan(50);
  });

  it("evicts oldest entries in bounded LRU cache", () => {
    const lru = new LruCache<number, string>(2);
    lru.set(1, "a");
    lru.set(2, "b");
    lru.get(1); // refresh 1
    lru.set(3, "c"); // evicts 2
    expect(lru.get(2)).toBeUndefined();
    expect(lru.get(1)).toBe("a");
    expect(lru.get(3)).toBe("c");
  });

  it("handles Snapmint/Flipkart/Zepto/Nidhi/Sharma formats, fingerprint cache, and reconcile upgrade", async () => {
    const { db } = await createTestDb();
    seedStarter(db);

    const a = normalizeMerchant(extractMerchantFields({ narration: "UPI/P2A/623456789/SNAPMINT" }));
    const b = normalizeMerchant(extractMerchantFields({ payee: "UPI-SNAPMINT FINANCE" }));
    const c = normalizeMerchant(extractMerchantFields({ payee: "VPA: snapmint@yesbank", upiId: "snapmint@yesbank" }));
    const d = normalizeMerchant(extractMerchantFields({ payee: "SNAPMINT FINANCI" }));
    expect([a.displayName, b.displayName, c.displayName, d.displayName]).toEqual([
      "Snapmint",
      "Snapmint",
      "Snapmint",
      "Snapmint",
    ]);
    expect(a.candidateDomain).toBe("snapmint.com");

    const flipkart = normalizeMerchant(extractMerchantFields({ payee: "FLIPKART INTERNET PVT LTD" }));
    expect(flipkart.displayName).toBe("Flipkart");
    expect(flipkart.candidateDomain).toBe("flipkart.com");

    const zepto = normalizeMerchant(extractMerchantFields({ payee: "ZEPTO MARKETPLACE" }));
    expect(zepto.displayName).toBe("Zepto");

    const nidhiSlash = normalizeMerchant(extractMerchantFields({ narration: "NIDHI CHOURASIA/UPI/123456" }));
    expect(nidhiSlash.displayName).toBe("Nidhi Chourasia");
    expect(nidhiSlash.merchantKind).toBe("individual");

    const nidhiMixed = normalizeMerchant(extractMerchantFields({ payee: "Nidhi chaurasiya" }));
    expect(nidhiMixed.displayName).toBe("Nidhi Chaurasiya");

    const sharma = normalizeMerchant(extractMerchantFields({ payee: "SHARMA GENERAL STORE" }));
    expect(sharma.displayName).toBe("Sharma General Store");
    expect(sharma.merchantKind).toBe("business");

    // Repeated narration with differing transaction IDs resolves via fingerprint cache to one shop
    const r1 = resolveMerchantIdentity(db, { narration: "UPI/P2A/111111111111/SNAPMINT" }, T0)!;
    const r2 = resolveMerchantIdentity(db, { narration: "UPI/P2A/999999999999/SNAPMINT" }, T0 + 1000)!;
    expect(r2.shopId).toBe(r1.shopId);

    // Existing unconfirmed mixed-case record upgrades via reconcileMerchants
    const legacyShopId = db
      .insert(shop)
      .values({ displayName: "Aarav verma", canonicalKey: "aarav verma", merchantKind: "unknown" })
      .returning({ id: shop.id })
      .get().id;
    reconcileMerchants(db, T0);
    expect(db.select().from(shop).where(eq(shop.id, legacyShopId)).get()?.displayName).toBe("Aarav Verma");
  });
});
