import { decryptBackupPayload, encryptBackupPayload } from "./backup-crypto";

describe("backup-crypto (F1)", () => {
  const salt = Uint8Array.from({ length: 16 }, (_, i) => i + 1);
  const iv = Uint8Array.from({ length: 16 }, (_, i) => 200 - i);

  it("encrypts and decrypts arbitrary Unicode JSON cleanly", () => {
    const payload = JSON.stringify({ note: "Tea at ₹20 · चाय ☕", count: 42 });
    const sealed = encryptBackupPayload(payload, "kharcha-secret", salt, iv, 500);
    expect(sealed).not.toContain("चाय");
    expect(decryptBackupPayload(sealed, "kharcha-secret")).toBe(payload);
  });

  it("rejects wrong passwords and tampered envelopes", () => {
    const sealed = encryptBackupPayload('{"hello":"world"}', "pass1234", salt, iv, 500);
    expect(() => decryptBackupPayload(sealed, "wrong-pass")).toThrow(/Wrong password/);

    const obj = JSON.parse(sealed);
    obj.cipher = obj.cipher.slice(0, -2) + (obj.cipher.endsWith("00") ? "ff" : "00");
    expect(() => decryptBackupPayload(JSON.stringify(obj), "pass1234")).toThrow(/Wrong password/);
  });
});
