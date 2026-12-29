import { BETA_FEATURES } from "./features";
import { aboutDetails, RELEASE_SIGNING_CERT_SHA256, shortCertFingerprint } from "./about-content";

describe("About content", () => {
  it("reports version, build, beta boundaries, and recovery limits without founder placeholders", () => {
    const details = aboutDetails("1.0.0-beta.1", "3");

    expect(details.version).toBe("Version 1.0.0-beta.1 \u00b7 Build 3");
    expect(details.why).toMatch(/UPI payments actually bought/);
    expect(details.data).toMatch(/encrypted/);
    expect(details.backupContents).toMatch(/SMS or capture review history, shop logos, or app-lock settings/);
    expect(details.passwordLimit).toMatch(/cannot recover it/);
    expect(details.uninstallLimit).toMatch(/uninstalling.*deletes/i);
    if (BETA_FEATURES.smsCapture) {
      expect(details.betaScope).toMatch(/Only messages from supported banks are recognised/);
    } else {
      expect(details.betaScope).toMatch(/Bank SMS capture and CSV export are off/);
    }
    expect(JSON.stringify(details)).not.toMatch(/TODO|founder name|support@example/i);
    expect(shortCertFingerprint(RELEASE_SIGNING_CERT_SHA256)).toBe("abd702…ce06b9");
  });
});
