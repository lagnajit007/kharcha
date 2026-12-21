import {
  BETA_FEATURES,
  DISTRIBUTION_FLAVOR,
  resolveDistributionFlavor,
  resolveReceiptShareOcr,
} from "./features";

describe("beta feature scope", () => {
  it("defaults to sideload with SMS capture and CSV export enabled", () => {
    expect(DISTRIBUTION_FLAVOR).toBe("sideload");
    expect(BETA_FEATURES).toMatchObject({itemExtraTabs:true,goals:true,monthlyRecap:true});
    expect(BETA_FEATURES.smsCapture).toBe(true);
    expect(BETA_FEATURES.csvExport).toBe(true);
    expect(BETA_FEATURES.notificationCapture).toBe(true);
    expect(BETA_FEATURES.receiptShareOcr).toBe(false);
  });

  it("maps play flavor cleanly when requested", () => {
    expect(resolveDistributionFlavor("play", "sideload")).toBe("play");
    expect(resolveDistributionFlavor(null, "play")).toBe("play");
    expect(resolveDistributionFlavor(null, undefined)).toBe("sideload");
  });

  it("keeps receipt OCR off unless explicit gate or QA manifest override is enabled", () => {
    expect(resolveReceiptShareOcr(null, false)).toBe(false);
    expect(resolveReceiptShareOcr(false, false)).toBe(false);
    expect(resolveReceiptShareOcr(true, false)).toBe(true);
    expect(resolveReceiptShareOcr(false, true)).toBe(true);
  });
});
