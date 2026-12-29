import { checkForKharchaUpdate, isVersionNewer } from "./updates";

describe("version comparison for release checks", () => {
  it("compares numeric version parts and accepts a v prefix", () => {
    expect(isVersionNewer("v1.0.0", "0.1.0")).toBe(true);
    expect(isVersionNewer("1.10.0", "1.9.0")).toBe(true);
    expect(isVersionNewer("1.0.0", "1.0.0")).toBe(false);
    expect(isVersionNewer("0.9.9", "1.0.0")).toBe(false);
  });

  it("offers stable releases to installed beta and RC builds without allowing downgrades", () => {
    expect(isVersionNewer("v1.0.0", "1.0.0-beta.3")).toBe(true);
    expect(isVersionNewer("1.0.0", "1.0.0-rc1")).toBe(true);
    expect(isVersionNewer("1.0.1", "1.0.0-rc.1")).toBe(true);
    expect(isVersionNewer("0.9.9", "1.0.0-rc1")).toBe(false);
    expect(isVersionNewer("1.0.0-rc2", "1.0.0-rc1")).toBe(false);
    expect(isVersionNewer("1.0.0", "1.0.0-unknown")).toBe(false);
  });

  it("ignores tags outside the supported stable version format", () => {
    expect(isVersionNewer("nightly", "0.1.0")).toBe(false);
    expect(isVersionNewer("1.0.0-rc.1", "0.1.0")).toBe(false);
  });

  it("accepts only a verified stable GitHub release and APK URL", async () => {
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: "v1.0.1",
        html_url: "https://github.com/lagnajit007/kharcha/releases/tag/v1.0.1",
        draft: false,
        prerelease: false,
        assets: [
          { browser_download_url: "https://github.com/lagnajit007/kharcha/releases/download/v1.0.1/kharcha-1.0.1.apk" },
        ],
      }),
    } as Response);

    await expect(checkForKharchaUpdate()).resolves.toMatchObject({
      version: "1.0.1",
      releaseUrl: "https://github.com/lagnajit007/kharcha/releases/tag/v1.0.1",
      apkUrl: "https://github.com/lagnajit007/kharcha/releases/download/v1.0.1/kharcha-1.0.1.apk",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.github.com/repos/lagnajit007/kharcha/releases/latest",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    fetchMock.mockRestore();
  });

  it("does not present a missing public release as current", async () => {
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue({ ok: false, status: 404 } as Response);
    await expect(checkForKharchaUpdate()).rejects.toThrow(/No public Kharcha release is available/);
    fetchMock.mockRestore();
  });
});
