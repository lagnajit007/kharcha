import { eq } from "drizzle-orm";
import { createTestDb } from "@/db/test-db";
import { listPayments, renameShop, seedStarter, setShopDomainAndRetry, clearShopLogo } from "@/db/repo";
import { merchantLogo, shop } from "@/db/schema";
import { extractMerchantFields } from "./extract";
import { LruCache } from "./lru";
import { canonicalizeName, extractVpaBrandSlug, isHighConfidenceFuzzyMatch, normalizeMerchant } from "./normalize";
import {
  clearMerchantCacheForTests,
  getMerchantPresentations,
  reconcileMerchants,
  resolveMerchantIdentity,
} from "./resolver";
import { LogoDiscoveryQueue } from "./discovery/queue";
import { isSafeDiscoveryQuery, validateImagePayload } from "./discovery/validate";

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
});

describe("logo discovery validation, privacy, deduplication, and caching (§4, §6, §9)", () => {
  it("validates PNG/JPEG/WebP/SVG magic bytes and rejects HTML, oversized, and unsafe SVG payloads", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    expect(validateImagePayload("image/png", png)).toEqual({ ok: true, mimeType: "image/png" });

    const html = new TextEncoder().encode("<!DOCTYPE html><html><body>Not found</body></html>");
    expect(validateImagePayload("text/html", html)).toEqual({ ok: false, reason: "html_response" });

    const unsafeSvg = new TextEncoder().encode('<svg onload="alert(1)"><script>x</script></svg>');
    expect(validateImagePayload("image/svg+xml", unsafeSvg)).toEqual({ ok: false, reason: "unsafe_svg" });

    const safeSvg = new TextEncoder().encode('<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>');
    expect(validateImagePayload("image/svg+xml", safeSvg)).toEqual({ ok: true, mimeType: "image/svg+xml" });

    const huge = new Uint8Array(300_000);
    huge.set(png);
    expect(validateImagePayload("image/png", huge)).toEqual({ ok: false, reason: "too_large" });
  });

  it("refuses discovery queries for individuals or sensitive identifiers", () => {
    expect(
      isSafeDiscoveryQuery({
        shopId: 1,
        displayName: "Ravi Kumar",
        canonicalKey: "ravi kumar",
        merchantKind: "individual",
        verifiedDomain: null,
      }),
    ).toBe(false);
    expect(
      isSafeDiscoveryQuery({
        shopId: 2,
        displayName: "9876543210@ybl",
        canonicalKey: "9876543210",
        merchantKind: "business",
        verifiedDomain: null,
      }),
    ).toBe(false);
  });

  it("deduplicates concurrent requests, caches valid logos, and applies negative caching / backoff", async () => {
    const { db } = await createTestDb();
    seedStarter(db);
    const biz = resolveMerchantIdentity(db, { payee: "BlueTokai Coffee" }, T0)!;
    setShopDomainAndRetry(db, biz.shopId, "bluetokaicoffee.com", T0);

    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    let fetches = 0;
    const queue = new LogoDiscoveryQueue({
      now: () => T0,
      fetcher: async (url) => {
        fetches++;
        // Verify zero sensitive tokens in URL
        expect(url).not.toMatch(/amount|refno|upi/i);
        return { ok: true, status: 200, contentType: "image/png", bytes: png };
      },
      cacheWriter: async (_url, key) => `file:///cache/${key}.png`,
    });

    const target = {
      shopId: biz.shopId,
      displayName: "Bluetokai Coffee",
      canonicalKey: "bluetokai coffee",
      merchantKind: "business" as const,
      verifiedDomain: "bluetokaicoffee.com",
    };

    // Concurrent calls share one in-flight request
    const [r1, r2] = await Promise.all([queue.resolveOne(db, target), queue.resolveOne(db, target)]);
    expect(r1).toBe(true);
    expect(r2).toBe(true);
    expect(fetches).toBe(1);

    const row = db.select().from(merchantLogo).where(eq(merchantLogo.shopId, biz.shopId)).get()!;
    expect(row).toMatchObject({
      status: "resolved",
      localPath: `file:///cache/merchant:${biz.shopId}:simple_icons.png`,
    });

    // Clearing logo respects user_cleared
    clearShopLogo(db, biz.shopId, T0);
    expect(db.select().from(merchantLogo).where(eq(merchantLogo.shopId, biz.shopId)).get()!.status).toBe(
      "user_cleared",
    );

    // 404 negative caching
    const other = resolveMerchantIdentity(db, { payee: "Acme Corp Pvt Ltd" }, T0)!;
    setShopDomainAndRetry(db, other.shopId, "acme-nonexistent.example", T0);
    const missQueue = new LogoDiscoveryQueue({
      now: () => T0,
      fetcher: async () => ({ ok: false, status: 404, contentType: "text/plain", bytes: new Uint8Array() }),
    });
    const processed = await missQueue.processPendingBatch(db);
    expect(processed).toBe(0);
    const missLogo = db.select().from(merchantLogo).where(eq(merchantLogo.shopId, other.shopId)).get()!;
    expect(missLogo.status).toBe("unavailable");
    expect(missLogo.negativeUntil).toBeGreaterThan(T0);

    // Offline fallback still returns payment list cleanly
    expect(listPayments(db)).toEqual([]);
  });

  it("handles Snapmint/Flipkart/Zepto/Nidhi/Sharma formats, fingerprint cache, SHA-256 hash, and reconcile upgrade", async () => {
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

    // Logo discovery stores contentHash in SQLCipher
    const biz = resolveMerchantIdentity(db, { payee: "BlueTokai Coffee" }, T0)!;
    setShopDomainAndRetry(db, biz.shopId, "bluetokaicoffee.com", T0);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const queue = new LogoDiscoveryQueue({
      now: () => T0,
      fetcher: async () => ({ ok: true, status: 200, contentType: "image/png", bytes: png }),
      cacheWriter: async (_url, key) => `file:///cache/${key}.png`,
    });
    await queue.resolveOne(db, {
      shopId: biz.shopId,
      displayName: "Bluetokai Coffee",
      canonicalKey: "bluetokai coffee",
      merchantKind: "business",
      verifiedDomain: "bluetokaicoffee.com",
    });
    const logoRow = db.select().from(merchantLogo).where(eq(merchantLogo.shopId, biz.shopId)).get()!;
    expect(logoRow.contentHash).toMatch(/^[a-f0-9]{64}$/);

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
