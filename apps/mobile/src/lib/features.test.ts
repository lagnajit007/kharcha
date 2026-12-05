import { BETA_FEATURES } from "./features";

describe("beta feature scope", () => {
  it("keeps automatic SMS capture off for the manual-entry beta", () => {
    expect(BETA_FEATURES.smsCapture).toBe(false);
  });
});
