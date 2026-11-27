/** Routes a signed-out visitor may open. Everything else redirects to sign-in. */
const PUBLIC_PREFIXES = ["/sign-in", "/auth"];
const PUBLIC_FILES = ["/manifest.webmanifest", "/favicon.ico", "/robots.txt"];

export const SIGN_IN_PATH = "/sign-in";
export const ONBOARDING_PATH = "/onboarding";

export function isPublicPath(pathname: string) {
  return (
    PUBLIC_FILES.includes(pathname) ||
    pathname.startsWith("/icons/") ||
    PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  );
}

/**
 * Where to send the user after sign-in. Only same-site relative paths are allowed,
 * so a crafted ?next= can't bounce people to another site.
 */
export function safeNextPath(next: string | null | undefined) {
  if (!next || !next.startsWith("/")) return "/";
  // Resolve exactly as the browser will (it strips tabs/newlines and treats \ as /), then
  // require the same origin. Prefix checks alone miss tricks like "/\t/evil.test".
  const base = "http://same.origin";
  let url: URL;
  try {
    url = new URL(next, base);
  } catch {
    return "/";
  }
  if (url.origin !== base || isPublicPath(url.pathname)) return "/";
  return url.pathname + url.search + url.hash;
}
