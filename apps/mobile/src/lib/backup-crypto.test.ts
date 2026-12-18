import { decryptBackupPayload, encryptBackupPayload } from "./backup-crypto";
jest.mock("expo-crypto", () => jest.requireActual("./expo-crypto-aes-test-mock"));

jest.setTimeout(60_000);

// Frozen output from the original V1 encoder; test-only password and salt material.
const V1_LEGACY_FIXTURE =
  '{"format":"kharcha-backup","version":1,"kdf":"pbkdf2-sha256","iterations":500,"salt":"0102030405060708090a0b0c0d0e0f10","iv":"c8c7c6c5c4c3c2c1c0bfbebdbcbbbab9","mac":"678a70c048ebe584f60dee16a674eff30d535ccd4914c75a31fc3e421fc5714a","cipher":"c3e3c23db2244069260fff071462617e90"}';

function flipFirstHex(value: string): string {
  return (value[0] === "0" ? "1" : "0") + value.slice(1);
}

describe("backup-crypto", () => {
  const payload = JSON.stringify({ note: "Tea at ₹20 · चाय ☕", count: 42 });
  let v2Envelope = "";

  beforeAll(async () => {
    v2Envelope = await encryptBackupPayload(payload, "strong-test-password");
  });

  it("writes V2 AES-GCM envelopes and round-trips Unicode JSON", async () => {
    const parsed = JSON.parse(v2Envelope);
    expect(parsed.version).toBe(2);
    expect(parsed.kdf).toMatchObject({ name: "argon2id", memoryKiB: 19 * 1024, iterations: 2, parallelism: 1, keyLength: 32 });
    expect(parsed.cipher).toMatchObject({ name: "aes-256-gcm", tagLength: 16 });
    expect(parsed.cipher.nonce).toHaveLength(24);
    expect(parsed.cipher.tag).toHaveLength(32);
    expect(await decryptBackupPayload(v2Envelope, "strong-test-password")).toBe(payload);
  });

  it("does not expose snapshot plaintext in the saved envelope", async () => {
    const marker = "synthetic-private-snapshot-marker-4d7b";
    const envelope = await encryptBackupPayload(JSON.stringify({ marker }), "strong-test-password");

    expect(envelope).not.toContain(marker);
    expect(envelope).not.toContain(JSON.stringify({ marker }));
    expect(envelope).toMatch(/^\{"format":"kharcha-backup","version":2,/);
  });

  it("imports a deterministic V1 legacy-format fixture", async () => {
    await expect(decryptBackupPayload(V1_LEGACY_FIXTURE, "pass1234")).resolves.toBe('{"hello":"world"}');
  });

  it("reports wrong passwords and authenticated-data tampering consistently", async () => {
    await expect(decryptBackupPayload(v2Envelope, "a-different-password")).rejects.toThrow(/Wrong password or damaged backup file/);

    const original = JSON.parse(v2Envelope);
    const ciphertextTamper = structuredClone(original);
    ciphertextTamper.cipher.ciphertext = flipFirstHex(ciphertextTamper.cipher.ciphertext);
    await expect(decryptBackupPayload(JSON.stringify(ciphertextTamper), "strong-test-password")).rejects.toThrow(
      /Wrong password or damaged backup file/,
    );

    const tagTamper = structuredClone(original);
    tagTamper.cipher.tag = flipFirstHex(tagTamper.cipher.tag);
    await expect(decryptBackupPayload(JSON.stringify(tagTamper), "strong-test-password")).rejects.toThrow(
      /Wrong password or damaged backup file/,
    );

    const nonceTamper = structuredClone(original);
    nonceTamper.cipher.nonce = flipFirstHex(nonceTamper.cipher.nonce);
    await expect(decryptBackupPayload(JSON.stringify(nonceTamper), "strong-test-password")).rejects.toThrow(
      /Wrong password or damaged backup file/,
    );

    const metadataTamper = structuredClone(original);
    metadataTamper.kdf.salt = flipFirstHex(metadataTamper.kdf.salt);
    await expect(decryptBackupPayload(JSON.stringify(metadataTamper), "strong-test-password")).rejects.toThrow(
      /Wrong password or damaged backup file/,
    );
  });

  it("rejects malformed, truncated and oversized envelopes before derivation", async () => {
    await expect(decryptBackupPayload("{", "strong-test-password")).rejects.toThrow(/isn't a Kharcha backup/);
    const truncated = JSON.parse(v2Envelope);
    truncated.cipher.ciphertext = truncated.cipher.ciphertext.slice(0, -1);
    await expect(decryptBackupPayload(JSON.stringify(truncated), "strong-test-password")).rejects.toThrow(/malformed/);
    await expect(decryptBackupPayload("x".repeat(64 * 1024 * 1024 + 1), "strong-test-password")).rejects.toThrow(/too large/);
  });

  it("rejects unsupported versions, algorithms and invalid KDF settings", async () => {
    await expect(
      decryptBackupPayload(JSON.stringify({ format: "kharcha-backup", version: 3 }), "strong-test-password"),
    ).rejects.toThrow(/Unsupported backup version/);

    const original = JSON.parse(v2Envelope);
    const invalidFormat = structuredClone(original);
    invalidFormat.format = "other-backup";
    await expect(decryptBackupPayload(JSON.stringify(invalidFormat), "strong-test-password")).rejects.toThrow(
      /isn't a Kharcha backup/,
    );

    const unsupportedSchema = structuredClone(original);
    unsupportedSchema.schemaVersion = 2;
    await expect(decryptBackupPayload(JSON.stringify(unsupportedSchema), "strong-test-password")).rejects.toThrow(
      /Unsupported backup schema version/,
    );

    const badAlgorithm = structuredClone(original);
    badAlgorithm.cipher.name = "aes-256-cbc";
    await expect(decryptBackupPayload(JSON.stringify(badAlgorithm), "strong-test-password")).rejects.toThrow(
      /Unsupported backup algorithm/,
    );

    const badKdf = structuredClone(original);
    badKdf.kdf.iterations = 3;
    await expect(decryptBackupPayload(JSON.stringify(badKdf), "strong-test-password")).rejects.toThrow(
      /invalid security parameters/,
    );

    const invalidMemory = structuredClone(original);
    invalidMemory.kdf.memoryKiB = 1_048_576;
    await expect(decryptBackupPayload(JSON.stringify(invalidMemory), "strong-test-password")).rejects.toThrow(
      /invalid security parameters/,
    );

    const invalidParallelism = structuredClone(original);
    invalidParallelism.kdf.parallelism = 2;
    await expect(decryptBackupPayload(JSON.stringify(invalidParallelism), "strong-test-password")).rejects.toThrow(
      /invalid security parameters/,
    );

    const invalidKeyLength = structuredClone(original);
    invalidKeyLength.kdf.keyLength = 64;
    await expect(decryptBackupPayload(JSON.stringify(invalidKeyLength), "strong-test-password")).rejects.toThrow(
      /invalid security parameters/,
    );

    const invalidTagLength = structuredClone(original);
    invalidTagLength.cipher.tagLength = 12;
    await expect(decryptBackupPayload(JSON.stringify(invalidTagLength), "strong-test-password")).rejects.toThrow(
      /invalid security parameters/,
    );

    const unsupportedKdf = structuredClone(original);
    unsupportedKdf.kdf.name = "scrypt";
    await expect(decryptBackupPayload(JSON.stringify(unsupportedKdf), "strong-test-password")).rejects.toThrow(
      /Unsupported backup algorithm/,
    );

    for (const iterations of [0, -1, 1.5, 100_001, 1_000_000_000]) {
      const invalidLegacy = JSON.parse(V1_LEGACY_FIXTURE);
      invalidLegacy.iterations = iterations;
      await expect(decryptBackupPayload(JSON.stringify(invalidLegacy), "pass1234")).rejects.toThrow(
        /invalid security parameters/,
      );
    }
  });

  it("rejects malformed hex and invalid envelope field lengths", async () => {
    const original = JSON.parse(v2Envelope);
    const invalidHex = structuredClone(original);
    invalidHex.cipher.ciphertext = "zz";
    await expect(decryptBackupPayload(JSON.stringify(invalidHex), "strong-test-password")).rejects.toThrow(/malformed/);

    const shortSalt = structuredClone(original);
    shortSalt.kdf.salt = shortSalt.kdf.salt.slice(2);
    await expect(decryptBackupPayload(JSON.stringify(shortSalt), "strong-test-password")).rejects.toThrow(/malformed/);

    const shortTag = structuredClone(original);
    shortTag.cipher.tag = shortTag.cipher.tag.slice(2);
    await expect(decryptBackupPayload(JSON.stringify(shortTag), "strong-test-password")).rejects.toThrow(/malformed/);

    const malformedLegacy = JSON.parse(V1_LEGACY_FIXTURE);
    malformedLegacy.mac = "gg";
    await expect(decryptBackupPayload(JSON.stringify(malformedLegacy), "pass1234")).rejects.toThrow(/malformed/);
  });

  it("rejects too-short new passwords", async () => {
    await expect(encryptBackupPayload("{}", "short")).rejects.toThrow(/at least 8 characters/);
  });
});
