import { createPinRecord, isValidPin, readyToCheck, verifyPin } from "./pin";

describe("PIN hashing (A3)", () => {
  it("accepts 4 to 6 digit PINs only", () => {
    expect(isValidPin("1234")).toBe(true);
    expect(isValidPin("123456")).toBe(true);
    for (const bad of ["123", "1234567", "12a4", "", "    "]) expect(isValidPin(bad)).toBe(false);
  });

  it("never stores the PIN itself and verifies only the right one", () => {
    const salt = new Uint8Array(16).fill(7);
    const record = createPinRecord("4821", salt, 1000);
    expect(JSON.stringify(record)).not.toContain("4821");
    expect(verifyPin("4821", record)).toBe(true);
    expect(verifyPin("4822", record)).toBe(false);
    expect(verifyPin("", record)).toBe(false);
  });

  it("uses a different hash for a different salt", () => {
    const a = createPinRecord("4821", new Uint8Array(16).fill(1), 1000);
    const b = createPinRecord("4821", new Uint8Array(16).fill(2), 1000);
    expect(a.hash).not.toBe(b.hash);
  });

  it("records the PIN length so the lock checks once, at the right length", () => {
    const record = createPinRecord("482193", new Uint8Array(16).fill(3), 1000);
    expect(record.length).toBe(6);
    expect(readyToCheck("4821", record)).toBe(false);
    expect(readyToCheck("48219", record)).toBe(false);
    expect(readyToCheck("482193", record)).toBe(true);
  });

  it("checks from 4 digits on for older records without a length", () => {
    const { length: _, ...old } = createPinRecord("4821", new Uint8Array(16).fill(3), 1000);
    expect(readyToCheck("482", old)).toBe(false);
    expect(readyToCheck("4821", old)).toBe(true);
    expect(readyToCheck("48219", old)).toBe(true);
  });
});
