import type { MerchantKind } from "../types";

export type LogoDiscoveryTarget = {
  shopId: number;
  displayName: string;
  canonicalKey: string;
  merchantKind: MerchantKind;
  verifiedDomain: string | null;
};

export type LogoCandidate = {
  provider: string;
  url: string;
  domain: string | null;
  confidence: number;
  expectedMimePrefix?: string;
};

export type FetchResult = {
  ok: boolean;
  status: number;
  contentType: string;
  bytes: Uint8Array;
};

export type AssetFetcher = (url: string, signal: AbortSignal) => Promise<FetchResult>;

export type AssetCacheWriter = (url: string, cacheKey: string) => Promise<string | null>;

export interface LogoProvider {
  readonly name: string;
  findCandidates(target: LogoDiscoveryTarget): LogoCandidate[];
}
