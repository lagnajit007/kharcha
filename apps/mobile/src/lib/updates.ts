export type KharchaUpdate = {
  version: string;
  releaseUrl: string;
  apkUrl: string | null;
};

const RELEASE_API = "https://api.github.com/repos/lagnajit007/kharcha/releases/latest";
const RELEASE_PAGE = /^https:\/\/github\.com\/lagnajit007\/kharcha\/releases\/tag\/[A-Za-z0-9._-]+$/;
const APK_ASSET = /^https:\/\/github\.com\/lagnajit007\/kharcha\/releases\/download\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\.apk$/i;

function parseVersion(value: string): number[] | null {
  const normalized = value.replace(/^v/, "");
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(normalized)) return null;
  const parts = normalized.split(".").map(Number);
  return parts.every(Number.isSafeInteger) ? parts : null;
}

export function isVersionNewer(candidate: string, current: string): boolean {
  const candidateParts = parseVersion(candidate);
  // Only installed builds may carry Kharcha's beta or RC suffix.
  const installedBase = current.replace(/-(?:beta|rc)\.?[1-9]\d*$/, "");
  const currentParts = parseVersion(installedBase);
  if (!candidateParts || !currentParts) return false;
  for (let i = 0; i < 3; i += 1) {
    if (candidateParts[i] !== currentParts[i]) return candidateParts[i] > currentParts[i];
  }
  return current !== installedBase;
}

export async function checkForKharchaUpdate(): Promise<KharchaUpdate> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  let response: Response;
  try {
    response = await fetch(RELEASE_API, {
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal,
    });
  } catch {
    throw new Error("Update check is unavailable right now.");
  } finally {
    clearTimeout(timeout);
  }
  if (response.status === 404) throw new Error("No public Kharcha release is available yet.");
  if (!response.ok) throw new Error("Update check is unavailable right now.");

  const release: unknown = await response.json();
  if (typeof release !== "object" || release === null || Array.isArray(release)) {
    throw new Error("The release information could not be read.");
  }

  const record = release as Record<string, unknown>;
  const version = typeof record.tag_name === "string" ? record.tag_name.replace(/^v/, "") : "";
  const releaseUrl = typeof record.html_url === "string" ? record.html_url : "";
  if (!parseVersion(version) || !RELEASE_PAGE.test(releaseUrl) || record.draft === true || record.prerelease === true) {
    throw new Error("The release information could not be verified.");
  }

  const assets = Array.isArray(record.assets) ? record.assets : [];
  const apkAsset = assets.find((asset) => {
    if (typeof asset !== "object" || asset === null || Array.isArray(asset)) return false;
    const url = (asset as Record<string, unknown>).browser_download_url;
    return typeof url === "string" && APK_ASSET.test(url);
  }) as Record<string, unknown> | undefined;

  return {
    version,
    releaseUrl,
    apkUrl: apkAsset && typeof apkAsset.browser_download_url === "string" ? apkAsset.browser_download_url : null,
  };
}
