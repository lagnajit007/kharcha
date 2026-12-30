import { and, eq, inArray, sql } from "drizzle-orm";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { category, merchantAlias, merchantLogo, shop } from "@/db/schema";
import type { Db } from "@/db/types";
import { getBundledBrand } from "./bundled";
import { extractMerchantFields } from "./extract";
import { LruCache } from "./lru";
import { canonicalizeName, formatDisplayName, isHighConfidenceFuzzyMatch, normalizeMerchant } from "./normalize";
import type { MerchantKind, MerchantLogoStatus, MerchantPresentation, ResolutionSource } from "./types";

const presentationCache = new LruCache<number, MerchantPresentation>(500);

export function invalidateMerchantCache(shopId?: number): void {
  if (shopId !== undefined) presentationCache.delete(shopId);
  else presentationCache.clear();
}

/**
 * Upgrades an unconfirmed shop name when a fuller payee string arrives later
 * (e.g. UPI notification "Kainath Ice Cream" enriching 16-char bank SMS "Kainath Ice Crea").
 * Never overwrites `userConfirmed` shops or unrelated names.
 */
export function upgradeTruncatedShopName(
  tx: Db,
  shopId: number | null,
  fullerRawPayee: string | null | undefined,
  now = Date.now(),
): boolean {
  if (!shopId || !fullerRawPayee) return false;
  const candidate = formatDisplayName(extractMerchantFields({ payee: fullerRawPayee }).candidateName ?? fullerRawPayee);
  if (!candidate) return false;

  const existing = tx.select().from(shop).where(eq(shop.id, shopId)).get();
  if (!existing || existing.userConfirmed) return false;

  const current = existing.displayName.trim();
  if (candidate.length <= current.length) return false;
  if (!candidate.toLowerCase().startsWith(current.toLowerCase())) return false;

  const clash = tx
    .select({ id: shop.id })
    .from(shop)
    .where(and(sql`lower(${shop.displayName}) = lower(${candidate})`, sql`${shop.id} <> ${shopId}`))
    .get();
  if (clash) return false;

  const nextAliases = uniq([...jsonList(existing.aliases), current]);
  const { key } = canonicalizeName(candidate);
  tx.update(shop)
    .set({
      displayName: candidate,
      aliases: nextAliases,
      canonicalKey: key || existing.canonicalKey,
    })
    .where(eq(shop.id, shopId))
    .run();

  upsertAlias(tx, shopId, candidate, candidate, "name", "auto", 0.95, now);
  upsertAlias(tx, shopId, current, current, "name", "auto", 0.85, now);
  invalidateMerchantCache(shopId);
  return true;
}

export function clearMerchantCacheForTests(): void {
  presentationCache.clear();
}

const jsonList = (v: unknown): string[] => (Array.isArray(v) ? v : typeof v === "string" ? JSON.parse(v) : []);
const uniq = (xs: string[]) => [...new Map(xs.filter(Boolean).map((x) => [x.toLowerCase(), x])).values()];

function upsertAlias(
  tx: Db,
  shopId: number,
  aliasValue: string | null | undefined,
  aliasNorm: string | null | undefined,
  kind: "name" | "upi_id" | "domain" | "handle" | "fingerprint",
  source: "user" | "sms" | "auto",
  confidence: number,
  now: number,
): void {
  const val = aliasValue?.trim();
  const norm = aliasNorm?.trim().toLowerCase();
  if (!val || !norm) return;
  tx.insert(merchantAlias)
    .values({ shopId, aliasValue: val, aliasNorm: norm, kind, source, confidence, createdAt: now })
    .onConflictDoNothing({ target: [merchantAlias.aliasNorm, merchantAlias.kind] })
    .run();
}

function findByAlias(tx: Db, norm: string, kind: "name" | "upi_id" | "domain" | "handle" | "fingerprint") {
  return tx
    .select({
      shopId: merchantAlias.shopId,
      source: merchantAlias.source,
      userConfirmed: shop.userConfirmed,
    })
    .from(merchantAlias)
    .innerJoin(shop, eq(shop.id, merchantAlias.shopId))
    .where(and(eq(merchantAlias.aliasNorm, norm.toLowerCase()), eq(merchantAlias.kind, kind)))
    .get();
}

/** Deterministic SHA-256 fingerprint of raw narration/payee with transaction numbers masked. */
function narrationFingerprint(input: {
  payee?: string | null;
  upiId?: string | null;
  narration?: string | null;
}): string | null {
  const parts = [input.payee, input.upiId, input.narration]
    .map((s) =>
      (s ?? "")
        .trim()
        .toLowerCase()
        .replace(/\b\d{6,}\b/g, "#")
        .replace(/\s+/g, " "),
    )
    .filter(Boolean);
  if (!parts.length) return null;
  return bytesToHex(sha256(utf8ToBytes(parts.join("|"))));
}

/**
 * Resolves a transaction's payee/UPI ID/narration into a canonical `shop` ID following §3 priority:
 * 1. User-confirmed mapping -> 2. Exact indexed alias/VPA/domain -> 3. Bundled brand / handle ->
 * 4. Canonical key match -> 5. High-confidence fuzzy match -> 6/7. Create canonical merchant + queue logo.
 */
export function resolveMerchantIdentity(
  tx: Db,
  input: { payee?: string | null; upiId?: string | null; narration?: string | null; userConfirmed?: boolean },
  now = Date.now(),
): { shopId: number; source: ResolutionSource; merchantKind: MerchantKind } | null {
  if (!input.payee?.trim() && !input.upiId?.trim() && !input.narration?.trim()) return null;

  const extracted = extractMerchantFields(input);
  const normalized = normalizeMerchant(extracted);
  const rawName = extracted.candidateName?.trim() ?? null;
  const upiId = extracted.upiId?.trim() ?? null;
  const fp = narrationFingerprint(input);

  let matchedShopId: number | null = null;
  let source: ResolutionSource = "fallback";

  // 1 & 2: User-confirmed / exact indexed lookup (UPI ID -> domain -> narration fingerprint -> handle -> name)
  if (upiId) {
    const hit = findByAlias(tx, upiId, "upi_id");
    if (hit) {
      matchedShopId = hit.shopId;
      source = hit.userConfirmed || hit.source === "user" ? "user_confirmed" : "exact";
    }
  }
  if (!matchedShopId && normalized.candidateDomain && normalized.confidence >= 0.85) {
    const hit = findByAlias(tx, normalized.candidateDomain, "domain");
    if (hit) {
      matchedShopId = hit.shopId;
      source = hit.userConfirmed || hit.source === "user" ? "user_confirmed" : "alias";
    }
  }
  if (!matchedShopId && fp) {
    const hit = findByAlias(tx, fp, "fingerprint");
    if (hit) {
      matchedShopId = hit.shopId;
      source = hit.userConfirmed || hit.source === "user" ? "user_confirmed" : "exact";
    }
  }
  if (!matchedShopId && normalized.vpaBrandSlug && normalized.confidence >= 0.85) {
    const hit = findByAlias(tx, normalized.vpaBrandSlug, "handle");
    if (hit) {
      matchedShopId = hit.shopId;
      source = hit.userConfirmed || hit.source === "user" ? "user_confirmed" : "vpa_handle";
    }
  }
  if (!matchedShopId && rawName) {
    const hit = findByAlias(tx, rawName, "name");
    if (hit) {
      matchedShopId = hit.shopId;
      source = hit.userConfirmed || hit.source === "user" ? "user_confirmed" : "alias";
    }
  }

  // Fallback to legacy `shop` columns (displayName, aliases JSON, upiIds JSON, canonicalKey)
  if (!matchedShopId && upiId) {
    const legacyUpi = tx
      .select({ id: shop.id, userConfirmed: shop.userConfirmed })
      .from(shop)
      .where(sql`exists (select 1 from json_each(${shop.upiIds}) where lower(value) = lower(${upiId}))`)
      .get();
    if (legacyUpi) {
      matchedShopId = legacyUpi.id;
      source = legacyUpi.userConfirmed ? "user_confirmed" : "exact";
    }
  }

  if (!matchedShopId) {
    const byCanonical = tx
      .select({ id: shop.id, userConfirmed: shop.userConfirmed })
      .from(shop)
      .where(
        sql`${shop.canonicalKey} = ${normalized.canonicalKey}
            or lower(${shop.displayName}) = lower(${normalized.displayName})
            ${rawName ? sql`or lower(${shop.displayName}) = lower(${rawName}) or exists (select 1 from json_each(${shop.aliases}) where lower(value) = lower(${rawName}))` : sql``}`,
      )
      .orderBy(sql`${shop.userConfirmed} desc, lower(${shop.displayName}) = lower(${normalized.displayName}) desc`)
      .get();
    if (byCanonical) {
      matchedShopId = byCanonical.id;
      source = byCanonical.userConfirmed ? "user_confirmed" : normalized.bundledKey ? "bundled" : "exact";
    }
  }

  // 5: High-confidence fuzzy matching (strictly bounded, requires >= 85% / corroboration or exact multi-token match)
  if (!matchedShopId && normalized.merchantKind !== "individual" && normalized.tokens.length >= 1) {
    const candidates = tx
      .select({
        id: shop.id,
        displayName: shop.displayName,
        canonicalKey: shop.canonicalKey,
        merchantKind: shop.merchantKind,
        upiIds: shop.upiIds,
        verifiedDomain: shop.verifiedDomain,
      })
      .from(shop)
      .all();
    for (const c of candidates) {
      const cKey = c.canonicalKey ?? canonicalizeName(c.displayName).key;
      const cTokens = cKey ? cKey.split(" ").filter(Boolean) : [];
      const hasCorroboration =
        Boolean(
          normalized.vpaBrandSlug && jsonList(c.upiIds).some((u) => u.toLowerCase().includes(normalized.vpaBrandSlug!)),
        ) ||
        Boolean(normalized.candidateDomain && c.verifiedDomain === normalized.candidateDomain) ||
        (normalized.tokens.length >= 2 && cTokens.length >= 2);
      if (
        hasCorroboration &&
        isHighConfidenceFuzzyMatch(
          { canonicalKey: normalized.canonicalKey, tokens: normalized.tokens, merchantKind: normalized.merchantKind },
          { canonicalKey: cKey, tokens: cTokens, merchantKind: c.merchantKind },
        )
      ) {
        matchedShopId = c.id;
        source = "fuzzy";
        break;
      }
    }
  }

  // Confidence gate (§5): < 0.65 never auto-assigns a brand/domain; 0.65–0.84 keeps candidate domain pending verification
  const verifiedDomain = normalized.confidence >= 0.85 ? normalized.candidateDomain : null;
  const candidateLogoDomain = normalized.confidence >= 0.65 ? normalized.candidateDomain : null;

  if (matchedShopId) {
    const existing = tx.select().from(shop).where(eq(shop.id, matchedShopId)).get()!;
    const aliases =
      rawName && rawName !== existing.displayName
        ? uniq([...jsonList(existing.aliases), rawName])
        : jsonList(existing.aliases);
    const upiIds = upiId ? uniq([...jsonList(existing.upiIds), upiId]) : jsonList(existing.upiIds);
    const nextKind = existing.userConfirmed
      ? existing.merchantKind
      : existing.merchantKind === "unknown"
        ? normalized.merchantKind
        : existing.merchantKind;
    const confirmedBrand = existing.userConfirmed && nextKind === "business"
      ? getBundledBrand(existing.canonicalKey)
      : null;
    const bundledKey = existing.userConfirmed ? (confirmedBrand?.key ?? null) : normalized.bundledKey;
    const logoDomain = existing.userConfirmed
      ? (confirmedBrand?.domain ?? null)
      : candidateLogoDomain;

    tx.update(shop)
      .set({
        aliases,
        upiIds,
        canonicalKey: existing.canonicalKey ?? normalized.canonicalKey,
        merchantKind: nextKind,
        verifiedDomain: existing.userConfirmed ? (confirmedBrand?.domain ?? existing.verifiedDomain) : (existing.verifiedDomain ?? verifiedDomain),
        resolutionConfidence: existing.userConfirmed ? existing.resolutionConfidence : Math.max(existing.resolutionConfidence, normalized.confidence),
        resolutionSource: existing.resolutionSource ?? source,
        userConfirmed: existing.userConfirmed || !!input.userConfirmed,
      })
      .where(eq(shop.id, matchedShopId))
      .run();

    const aliasSrc = input.userConfirmed ? "user" : "sms";
    upsertAlias(tx, matchedShopId, rawName, rawName, "name", aliasSrc, normalized.confidence, now);
    upsertAlias(tx, matchedShopId, upiId, upiId, "upi_id", aliasSrc, 1, now);
    upsertAlias(tx, matchedShopId, fp, fp, "fingerprint", "auto", normalized.confidence, now);
    upsertAlias(tx, matchedShopId, normalized.vpaBrandSlug, normalized.vpaBrandSlug, "handle", "auto", 0.9, now);
    if (verifiedDomain) upsertAlias(tx, matchedShopId, verifiedDomain, verifiedDomain, "domain", "auto", 0.95, now);

    ensureLogoRow(tx, matchedShopId, bundledKey, logoDomain, nextKind, now);
    invalidateMerchantCache(matchedShopId);
    return { shopId: matchedShopId, source, merchantKind: nextKind };
  }

  // Create new canonical shop
  source = normalized.bundledKey ? "bundled" : normalized.vpaBrandSlug ? "vpa_handle" : "fallback";
  const defaultCategoryId = normalized.inferredCategory
    ? (tx
        .select({ id: category.id })
        .from(category)
        .where(sql`lower(${category.name}) = lower(${normalized.inferredCategory})`)
        .get()?.id ?? null)
    : null;

  const displayName = input.userConfirmed && rawName && !normalized.bundledKey ? rawName : normalized.displayName;
  const aliases = rawName && rawName !== displayName ? [rawName] : [];
  const upiIds = upiId ? [upiId] : [];
  const newId = tx
    .insert(shop)
    .values({
      displayName,
      aliases,
      upiIds,
      defaultCategoryId,
      canonicalKey: normalized.canonicalKey,
      merchantKind: normalized.merchantKind,
      verifiedDomain,
      resolutionConfidence: normalized.confidence,
      resolutionSource: source,
      userConfirmed: !!input.userConfirmed,
    })
    .returning({ id: shop.id })
    .get().id;

  const aliasSrc = input.userConfirmed ? "user" : "auto";
  upsertAlias(tx, newId, displayName, displayName, "name", aliasSrc, 1, now);
  upsertAlias(tx, newId, rawName, rawName, "name", aliasSrc, normalized.confidence, now);
  upsertAlias(tx, newId, upiId, upiId, "upi_id", aliasSrc, 1, now);
  upsertAlias(tx, newId, fp, fp, "fingerprint", "auto", normalized.confidence, now);
  upsertAlias(tx, newId, normalized.vpaBrandSlug, normalized.vpaBrandSlug, "handle", "auto", 0.9, now);
  if (verifiedDomain) upsertAlias(tx, newId, verifiedDomain, verifiedDomain, "domain", "auto", 0.95, now);

  ensureLogoRow(tx, newId, normalized.bundledKey, candidateLogoDomain, normalized.merchantKind, now);
  invalidateMerchantCache(newId);
  return { shopId: newId, source, merchantKind: normalized.merchantKind };
}

function ensureLogoRow(
  tx: Db,
  shopId: number,
  bundledKey: string | null,
  domain: string | null,
  merchantKind: MerchantKind,
  now: number,
): void {
  const existing = tx.select().from(merchantLogo).where(eq(merchantLogo.shopId, shopId)).get();
  if (existing) {
    if (existing.status === "user_cleared") return;
    if (!existing.bundledKey && bundledKey) {
      tx.update(merchantLogo)
        .set({
          bundledKey,
          domain: existing.domain ?? domain,
          provider: existing.localPath ? existing.provider : "bundled",
          status: existing.localPath ? existing.status : "resolved",
          confidence: Math.max(existing.confidence, 0.95),
          updatedAt: now,
        })
        .where(eq(merchantLogo.shopId, shopId))
        .run();
    } else if (!existing.domain && domain) {
      tx.update(merchantLogo).set({ domain, updatedAt: now }).where(eq(merchantLogo.shopId, shopId)).run();
    }
    return;
  }

  if (bundledKey) {
    tx.insert(merchantLogo)
      .values({
        shopId,
        status: "resolved",
        provider: "bundled",
        bundledKey,
        domain,
        confidence: 0.95,
        updatedAt: now,
      })
      .run();
    return;
  }

  // Only businesses are queued for external discovery; individuals stay offline with initial avatars.
  tx.insert(merchantLogo)
    .values({
      shopId,
      status: merchantKind === "business" ? "pending" : "unavailable",
      domain,
      confidence: 0,
      updatedAt: now,
    })
    .run();
}

/** Ensures `merchant_alias` and `merchant_logo` stay consistent after manual renames or merges. */
export function syncShopAliasesAfterEdit(tx: Db, shopId: number, now = Date.now()): void {
  const row = tx.select().from(shop).where(eq(shop.id, shopId)).get();
  if (!row) return;
  const { key } = canonicalizeName(row.displayName);
  const existingBrand = row.merchantKind === "business" ? getBundledBrand(row.canonicalKey) : null;
  tx.update(shop)
    .set({
      canonicalKey: existingBrand?.key ?? `user:${key || row.displayName.toLowerCase()}`,
      userConfirmed: true,
    })
    .where(eq(shop.id, shopId))
    .run();
  upsertAlias(tx, shopId, row.displayName, row.displayName, "name", "user", 1, now);
  for (const a of jsonList(row.aliases)) upsertAlias(tx, shopId, a, a, "name", "user", 0.95, now);
  for (const u of jsonList(row.upiIds)) upsertAlias(tx, shopId, u, u, "upi_id", "user", 1, now);
  invalidateMerchantCache(shopId);
}

/** Batch-loads merchant presentations using the in-memory LRU cache before hitting SQLite. */
export function getMerchantPresentations(db: Db, shopIds: number[]): Map<number, MerchantPresentation> {
  const out = new Map<number, MerchantPresentation>();
  const missing: number[] = [];

  for (const id of shopIds) {
    if (out.has(id)) continue;
    const cached = presentationCache.get(id);
    if (cached) out.set(id, cached);
    else missing.push(id);
  }

  if (missing.length) {
    const rows = db
      .select({
        shopId: shop.id,
        displayName: shop.displayName,
        canonicalKey: shop.canonicalKey,
        merchantKind: shop.merchantKind,
        verifiedDomain: shop.verifiedDomain,
        userConfirmed: shop.userConfirmed,
        logoStatus: merchantLogo.status,
        bundledKey: merchantLogo.bundledKey,
        localPath: merchantLogo.localPath,
        remoteUrl: merchantLogo.remoteUrl,
        cacheKey: merchantLogo.cacheKey,
        domain: merchantLogo.domain,
      })
      .from(shop)
      .leftJoin(merchantLogo, eq(merchantLogo.shopId, shop.id))
      .where(inArray(shop.id, [...new Set(missing)]))
      .all();

    for (const r of rows) {
      const pres: MerchantPresentation = {
        shopId: r.shopId,
        displayName: r.displayName,
        merchantKind: r.merchantKind,
        logoUri: r.logoStatus === "resolved" ? (r.localPath ?? r.remoteUrl ?? null) : null,
        bundledKey:
          r.logoStatus === "user_cleared"
            ? null
            : (r.bundledKey ?? (r.merchantKind === "business" ? getBundledBrand(r.canonicalKey)?.key : null) ?? null),
        cacheKey: r.cacheKey ?? null,
        domain: r.domain ?? r.verifiedDomain ?? null,
        logoStatus: (r.logoStatus as MerchantLogoStatus | null) ?? null,
        userConfirmed: r.userConfirmed,
      };
      presentationCache.set(r.shopId, pres);
      out.set(r.shopId, pres);
    }
  }

  return out;
}

export function getMerchantPresentation(db: Db, shopId: number | null): MerchantPresentation | null {
  if (!shopId) return null;
  return getMerchantPresentations(db, [shopId]).get(shopId) ?? null;
}

/**
 * Re-normalizes existing unconfirmed merchants (e.g. after registry or parser improvements)
 * so bank-truncated names ("Snapmint Financi") and mixed-case names ("Nidhi chaurasiya") upgrade cleanly.
 */
export function reconcileMerchants(db: Db, now = Date.now()): number {
  let updated = 0;
  db.transaction((tx) => {
    const rows = tx.select().from(shop).all();
    for (const s of rows) {
      if (s.userConfirmed) continue;
      const upis = jsonList(s.upiIds);
      const extracted = extractMerchantFields({ payee: s.displayName, upiId: upis[0] ?? null });
      const normalized = normalizeMerchant(extracted);
      const nextName =
        normalized.bundledKey || normalized.displayName !== formatDisplayName(s.displayName)
          ? normalized.displayName
          : formatDisplayName(s.displayName);

      if (!nextName) continue;

      const clash = tx
        .select({ id: shop.id })
        .from(shop)
        .where(and(sql`lower(${shop.displayName}) = lower(${nextName})`, sql`${shop.id} <> ${s.id}`))
        .get();

      const resolvedName = clash ? s.displayName : nextName;
      const changed =
        resolvedName !== s.displayName ||
        (normalized.bundledKey && !s.verifiedDomain && normalized.candidateDomain) ||
        normalized.merchantKind !== s.merchantKind;

      if (!changed && !normalized.bundledKey) continue;

      const nextAliases =
        resolvedName !== s.displayName ? uniq([...jsonList(s.aliases), s.displayName]) : jsonList(s.aliases);

      tx.update(shop)
        .set({
          displayName: resolvedName,
          aliases: nextAliases,
          canonicalKey: normalized.canonicalKey,
          merchantKind: normalized.merchantKind === "unknown" ? s.merchantKind : normalized.merchantKind,
          verifiedDomain: s.verifiedDomain ?? (normalized.confidence >= 0.85 ? normalized.candidateDomain : null),
          resolutionConfidence: Math.max(s.resolutionConfidence, normalized.confidence),
          resolutionSource: normalized.bundledKey ? "bundled" : s.resolutionSource,
        })
        .where(eq(shop.id, s.id))
        .run();

      upsertAlias(tx, s.id, resolvedName, resolvedName, "name", "auto", normalized.confidence, now);
      if (s.displayName !== resolvedName) upsertAlias(tx, s.id, s.displayName, s.displayName, "name", "auto", 0.9, now);
      ensureLogoRow(
        tx,
        s.id,
        normalized.bundledKey,
        normalized.confidence >= 0.65 ? normalized.candidateDomain : null,
        normalized.merchantKind,
        now,
      );
      invalidateMerchantCache(s.id);
      updated++;
    }
  });
  return updated;
}
