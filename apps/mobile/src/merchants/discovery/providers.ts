import { extractSimpleIconSlug, isSafeDiscoveryQuery } from "./validate";
import type { LogoCandidate, LogoDiscoveryTarget, LogoProvider } from "./types";

/**
 * Unauthenticated public brand icon lookup via Simple Icons CDN (no API keys required).
 * Only queries sanitized single-brand business slugs.
 */
export class SimpleIconsProvider implements LogoProvider {
  readonly name = "simple_icons";

  findCandidates(target: LogoDiscoveryTarget): LogoCandidate[] {
    const slug = extractSimpleIconSlug(target);
    if (!slug) return [];
    return [
      {
        provider: this.name,
        url: `https://cdn.simpleicons.org/${encodeURIComponent(slug)}`,
        domain: target.verifiedDomain,
        confidence: target.verifiedDomain ? 0.85 : 0.78,
        expectedMimePrefix: "image/svg",
      },
    ];
  }
}

/**
 * Verified merchant website favicon provider. Only runs when a verified domain exists;
 * treats favicons strictly as candidate assets subject to image validation.
 */
export class WebsiteFaviconProvider implements LogoProvider {
  readonly name = "favicon";

  findCandidates(target: LogoDiscoveryTarget): LogoCandidate[] {
    if (!isSafeDiscoveryQuery(target) || !target.verifiedDomain) return [];
    const domain = target.verifiedDomain.toLowerCase();
    if (!/^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return [];
    return [
      {
        provider: this.name,
        url: `https://${domain}/apple-touch-icon.png`,
        domain,
        confidence: 0.8,
      },
      {
        provider: this.name,
        url: `https://${domain}/favicon.ico`,
        domain,
        confidence: 0.72,
      },
    ];
  }
}

/**
 * Optional proxy provider adapter (e.g. Brandfetch / Logo.dev behind a user-configured proxy).
 * Keeps zero API credentials in the mobile bundle and stays inactive unless `proxyBaseUrl` is supplied.
 */
export class ProxyBrandProvider implements LogoProvider {
  readonly name: string;

  constructor(
    name: "brandfetch" | "logodev",
    private readonly proxyBaseUrl: string | null,
  ) {
    this.name = name;
  }

  findCandidates(target: LogoDiscoveryTarget): LogoCandidate[] {
    if (!this.proxyBaseUrl || !isSafeDiscoveryQuery(target) || !target.verifiedDomain) return [];
    const base = this.proxyBaseUrl.replace(/\/+$/, "");
    return [
      {
        provider: this.name,
        url: `${base}/logo?domain=${encodeURIComponent(target.verifiedDomain)}`,
        domain: target.verifiedDomain,
        confidence: 0.9,
      },
    ];
  }
}

export function defaultLogoProviders(): LogoProvider[] {
  return [new SimpleIconsProvider(), new WebsiteFaviconProvider()];
}
