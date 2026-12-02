export type MerchantKind = "business" | "individual" | "unknown";

export type ResolutionSource = "user_confirmed" | "exact" | "alias" | "vpa_handle" | "bundled" | "fuzzy" | "fallback";

export type ExtractedMerchant = {
  originalNarration: string | null;
  candidateName: string | null;
  upiId: string | null;
  vpaLocalPart: string | null;
  vpaHandleProvider: string | null;
  referenceId: string | null;
  candidateDomain: string | null;
  inferredCategory: string | null;
};

export type NormalizedMerchant = {
  canonicalKey: string;
  displayName: string;
  tokens: string[];
  merchantKind: MerchantKind;
  vpaBrandSlug: string | null;
  candidateDomain: string | null;
  bundledKey: string | null;
  inferredCategory: string | null;
  confidence: number;
};

export type MerchantLogoStatus = "pending" | "resolved" | "unavailable" | "user_cleared";

export type MerchantPresentation = {
  shopId: number | null;
  displayName: string;
  merchantKind: MerchantKind;
  logoUri: string | null;
  bundledKey: string | null;
  cacheKey: string | null;
  domain: string | null;
  logoStatus: MerchantLogoStatus | null;
  userConfirmed: boolean;
};
