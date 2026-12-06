import { merchantAvatar } from "./merchant";

describe("merchantAvatar (DESIGN_RULES 9)", () => {
  it("makes initials from the name and a stable tone per shop", () => {
    expect(merchantAvatar(7, "Ambika Sahoo").initials).toBe("AS");
    expect(merchantAvatar(7, "Tea").initials).toBe("TE");
    expect(merchantAvatar(7, "ravi123@okaxis").initials).toBe("RA");
    expect(merchantAvatar(7, "Ambika Sahoo").tone).toBe(merchantAvatar(7, "Renamed shop").tone);
  });
  it("never returns an empty avatar", () => {
    expect(merchantAvatar(null, null)).toEqual({ initials: "?", tone: "bg-surface-muted", label: "Unknown payee" });
    expect(merchantAvatar(null, "  ").initials).toBe("?");
  });
});
