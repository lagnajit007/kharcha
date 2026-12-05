import { aboutDetails } from "./about-content";

describe("About content", () => {
  it("reports version, build, beta boundaries, and recovery limits without founder placeholders", () => {
    const details = aboutDetails("1.0.0", "2");

    expect(details.version).toBe("Version 1.0.0 \u00b7 Build 2");
    expect(details.why).toMatch(/UPI payments actually bought/);
    expect(details.data).toMatch(/encrypted/);
    expect(details.backupContents).toMatch(/SMS or capture review history, shop logos, or app-lock settings/);
    expect(details.passwordLimit).toMatch(/cannot recover it/);
    expect(details.uninstallLimit).toMatch(/uninstalling.*deletes/i);
    expect(details.betaScope).toMatch(/SMS capture and CSV export are off/);
    expect(JSON.stringify(details)).not.toMatch(/TODO|founder name|support@example/i);
  });
});
