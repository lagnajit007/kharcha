import { and, eq, sql } from "drizzle-orm";
import { Image as ExpoImage } from "expo-image";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { merchantLogo, shop } from "@/db/schema";
import type { Db } from "@/db/types";
import { invalidateMerchantCache } from "../resolver";
import { defaultLogoProviders } from "./providers";
import { isSafeDiscoveryQuery, validateImagePayload } from "./validate";
import type { AssetCacheWriter, AssetFetcher, LogoDiscoveryTarget, LogoProvider } from "./types";

const MAX_ATTEMPTS = 4;
const BASE_RETRY_MS = 30_000;
const NEGATIVE_TTL_MS = 7 * 86_400_000;
const FETCH_TIMEOUT_MS = 6_000;
const CONCURRENCY = 3;
const MIN_CONFIDENCE = 0.72;

export const LOGO_DISCOVERY_SETTING = "merchant.logos.enabled";

async function defaultFetch(url: string, signal: AbortSignal) {
  const res = await fetch(url, {
    signal,
    headers: { Accept: "image/png,image/webp,image/svg+xml,image/x-icon,image/*;q=0.8" },
  });
  const contentType = res.headers.get("content-type") ?? "";
  if (!res.ok) return { ok: false, status: res.status, contentType, bytes: new Uint8Array(0) };
  const buf = await res.arrayBuffer();
  return { ok: true, status: res.status, contentType, bytes: new Uint8Array(buf) };
}

async function defaultCacheWriter(url: string, _cacheKey: string): Promise<string | null> {
  try {
    const ok = await ExpoImage.prefetch(url, "disk");
    if (!ok) return null;
    return (await ExpoImage.getCachePathAsync(url)) ?? url;
  } catch {
    return null;
  }
}

export type QueueOptions = {
  providers?: LogoProvider[];
  fetcher?: AssetFetcher;
  cacheWriter?: AssetCacheWriter;
  concurrency?: number;
  now?: () => number;
  onResolved?: (shopId: number) => void;
};

/**
 * Asynchronous, privacy-preserving merchant logo discovery queue (§4, §6, §9):
 * - Deduplicates concurrent requests per `shopId`
 * - Enforces concurrency limits and exponential retry backoff
 * - Validates downloaded image payloads and writes assets to `expo-image`'s private disk cache
 * - Caches negative results so unavailable logos are not repeatedly retried
 */
export class LogoDiscoveryQueue {
  private readonly providers: LogoProvider[];
  private readonly fetcher: AssetFetcher;
  private readonly cacheWriter: AssetCacheWriter;
  private readonly concurrency: number;
  private readonly now: () => number;
  private readonly onResolved?: (shopId: number) => void;
  private readonly inFlight = new Map<number, Promise<boolean>>();

  constructor(opts: QueueOptions = {}) {
    this.providers = opts.providers ?? defaultLogoProviders();
    this.fetcher = opts.fetcher ?? defaultFetch;
    this.cacheWriter = opts.cacheWriter ?? defaultCacheWriter;
    this.concurrency = opts.concurrency ?? CONCURRENCY;
    this.now = opts.now ?? (() => Date.now());
    this.onResolved = opts.onResolved;
  }

  /** Processes up to `batchSize` pending or retry-due business merchants with bounded concurrency. */
  async processPendingBatch(db: Db, batchSize = 12): Promise<number> {
    const t = this.now();
    const targets = db.all<LogoDiscoveryTarget>(sql`
        select s.id as shopId, s.display_name as displayName,
               coalesce(s.canonical_key, lower(s.display_name)) as canonicalKey,
               s.merchant_kind as merchantKind, s.verified_domain as verifiedDomain
        from merchant_logo l
        join shop s on s.id = l.shop_id
        where s.merchant_kind = 'business'
          and l.status in ('pending', 'unavailable')
          and (l.status = 'pending' or (l.negative_until is not null and l.negative_until <= ${t}))
          and (l.next_retry_at is null or l.next_retry_at <= ${t})
          and l.attempts < ${MAX_ATTEMPTS}
        order by l.updated_at desc
        limit ${batchSize}
      `);

    if (!targets.length) return 0;

    let resolvedCount = 0;
    let cursor = 0;

    const worker = async () => {
      while (cursor < targets.length) {
        const target = targets[cursor++];
        if (!target) break;
        const ok = await this.resolveOne(db, target);
        if (ok) resolvedCount++;
      }
    };

    const workers = Array.from({ length: Math.min(this.concurrency, targets.length) }, () => worker());
    await Promise.all(workers);
    return resolvedCount;
  }

  /** Deduplicated single-merchant logo lookup. */
  resolveOne(db: Db, target: LogoDiscoveryTarget): Promise<boolean> {
    const active = this.inFlight.get(target.shopId);
    if (active) return active;

    const task = this.runTarget(db, target).finally(() => {
      this.inFlight.delete(target.shopId);
    });
    this.inFlight.set(target.shopId, task);
    return task;
  }

  private async runTarget(db: Db, target: LogoDiscoveryTarget): Promise<boolean> {
    const t = this.now();
    if (!isSafeDiscoveryQuery(target)) {
      this.markUnavailable(db, target.shopId, "not_eligible", t);
      return false;
    }

    const candidates = this.providers
      .flatMap((p) => p.findCandidates(target))
      .filter((c) => c.confidence >= MIN_CONFIDENCE)
      .sort((a, b) => b.confidence - a.confidence);

    if (!candidates.length) {
      this.markUnavailable(db, target.shopId, "no_candidates", t);
      return false;
    }

    let hadTransientError = false;
    let lastReason = "not_found";

    for (const c of candidates) {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
      try {
        const res = await this.fetcher(c.url, ac.signal);
        clearTimeout(timer);
        if (!res.ok) {
          if (res.status >= 500 || res.status === 429) hadTransientError = true;
          lastReason = `http_${res.status}`;
          continue;
        }
        const valid = validateImagePayload(res.contentType, res.bytes);
        if (!valid.ok) {
          lastReason = valid.reason;
          continue;
        }
        const cacheKey = `merchant:${target.shopId}:${c.provider}`;
        const contentHash = bytesToHex(sha256(res.bytes));
        const localPath = await this.cacheWriter(c.url, cacheKey);
        if (!localPath) {
          hadTransientError = true;
          lastReason = "cache_write_failed";
          continue;
        }

        db.update(merchantLogo)
          .set({
            status: "resolved",
            provider: c.provider,
            domain: c.domain ?? target.verifiedDomain,
            remoteUrl: c.url,
            cacheKey,
            localPath,
            contentHash,
            mimeType: valid.mimeType,
            confidence: c.confidence,
            lastCheckedAt: t,
            nextRetryAt: null,
            negativeUntil: null,
            errorReason: null,
            updatedAt: t,
          })
          .where(and(eq(merchantLogo.shopId, target.shopId), sql`${merchantLogo.status} <> 'user_cleared'`))
          .run();

        if (c.domain && !target.verifiedDomain) {
          db.update(shop).set({ verifiedDomain: c.domain }).where(eq(shop.id, target.shopId)).run();
        }
        invalidateMerchantCache(target.shopId);
        this.onResolved?.(target.shopId);
        return true;
      } catch {
        clearTimeout(timer);
        hadTransientError = true;
        lastReason = "network_error";
      }
    }

    if (hadTransientError) {
      this.scheduleRetry(db, target.shopId, lastReason, t);
    } else {
      this.markUnavailable(db, target.shopId, lastReason, t);
    }
    return false;
  }

  private scheduleRetry(db: Db, shopId: number, reason: string, t: number): void {
    const cur = db
      .select({ attempts: merchantLogo.attempts })
      .from(merchantLogo)
      .where(eq(merchantLogo.shopId, shopId))
      .get();
    const attempts = (cur?.attempts ?? 0) + 1;
    const delay = Math.min(BASE_RETRY_MS * 2 ** (attempts - 1), NEGATIVE_TTL_MS);
    db.update(merchantLogo)
      .set({
        status: attempts >= MAX_ATTEMPTS ? "unavailable" : "pending",
        attempts,
        lastCheckedAt: t,
        nextRetryAt: attempts >= MAX_ATTEMPTS ? null : t + delay,
        negativeUntil: attempts >= MAX_ATTEMPTS ? t + NEGATIVE_TTL_MS : null,
        errorReason: reason,
        updatedAt: t,
      })
      .where(and(eq(merchantLogo.shopId, shopId), sql`${merchantLogo.status} <> 'user_cleared'`))
      .run();
  }

  private markUnavailable(db: Db, shopId: number, reason: string, t: number): void {
    db.update(merchantLogo)
      .set({
        status: "unavailable",
        lastCheckedAt: t,
        nextRetryAt: null,
        negativeUntil: t + NEGATIVE_TTL_MS,
        errorReason: reason,
        updatedAt: t,
      })
      .where(and(eq(merchantLogo.shopId, shopId), sql`${merchantLogo.status} <> 'user_cleared'`))
      .run();
  }
}
