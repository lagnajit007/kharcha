import {
  formatBackupError,
  generateRecoveryPhrase,
  isValidRecoveryPhrase,
  normalizeRecoveryPhrase,
  pickConfirmationIndices,
  restoreBackoffMs,
  verifyConfirmationWords,
} from "./recovery-phrase";
import { BIP39_ENGLISH_WORDS } from "./bip39-en";
import { BACKUP_COPY } from "@/i18n/strings";

jest.mock("expo-crypto", () => jest.requireActual("./expo-crypto-aes-test-mock"));

describe("recovery-phrase (BIP-39 12-word phrase)", () => {
  it("bundles the canonical 2048-word BIP-39 English list", () => {
    expect(BIP39_ENGLISH_WORDS).toHaveLength(2048);
    expect(new Set(BIP39_ENGLISH_WORDS).size).toBe(2048);
    expect(BIP39_ENGLISH_WORDS[0]).toBe("abandon");
    expect(BIP39_ENGLISH_WORDS[2047]).toBe("zoo");
  });

  it("matches official BIP-39 128-bit test vectors", () => {
    const zeroEntropy = new Uint8Array(16);
    expect(generateRecoveryPhrase(zeroEntropy)).toBe(
      "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
    );

    const patternEntropy = new Uint8Array(16).fill(0x7f);
    expect(generateRecoveryPhrase(patternEntropy)).toBe(
      "legal winner thank year wave sausage worth useful legal winner thank yellow",
    );
  });

  it("generates valid 12-word random phrases that pass checksum validation", () => {
    const phrase = generateRecoveryPhrase();
    expect(phrase.split(" ")).toHaveLength(12);
    expect(isValidRecoveryPhrase(phrase)).toBe(true);
    expect(normalizeRecoveryPhrase(`  ${phrase.toUpperCase().replace(/ /g, "  \n ")}  `)).toBe(phrase);
  });

  it("rejects invalid word counts, unknown words, and invalid checksums", () => {
    expect(isValidRecoveryPhrase("abandon abandon abandon")).toBe(false);
    expect(isValidRecoveryPhrase("abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon notaword")).toBe(
      false,
    );
    // All 'abandon' has invalid checksum for 128-bit zero entropy (last word must be 'about').
    expect(isValidRecoveryPhrase("abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon")).toBe(
      false,
    );
  });

  it("picks 3 distinct sorted indices and verifies confirmed words case-insensitively", () => {
    const indices = pickConfirmationIndices(3, 12, () => 0.42);
    expect(indices).toHaveLength(3);
    expect(new Set(indices).size).toBe(3);
    expect(indices).toEqual([...indices].sort((a, b) => a - b));
    for (const i of indices) {
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(12);
    }

    const words = generateRecoveryPhrase(new Uint8Array(16).fill(0x7f)).split(" ");
    const answers = Object.fromEntries(indices.map((i) => [i, `  ${words[i].toUpperCase()} `]));
    expect(verifyConfirmationWords(words, indices, answers)).toBe(true);

    answers[indices[0]] = words[indices[0]] === "zoo" ? "abandon" : "zoo";
    expect(verifyConfirmationWords(words, indices, answers)).toBe(false);
  });

  it("distinguishes wrong secret, newer backup version, and corrupted file messages", () => {
    expect(formatBackupError(new Error("Wrong password or damaged backup file"))).toBe(BACKUP_COPY.wrongSecret);
    expect(formatBackupError(new Error("Unsupported backup version"))).toBe(BACKUP_COPY.newerVersion);
    expect(formatBackupError(new Error("Unsupported backup schema version"))).toBe(BACKUP_COPY.newerVersion);
    expect(formatBackupError(new Error("Backup file is malformed (ciphertext)"))).toContain("malformed");
    expect(formatBackupError(new Error("That file isn't a Kharcha backup"))).toContain("isn't a Kharcha backup");
  });

  it("adds short cooldown delay only after 5 failed restore attempts", () => {
    expect(restoreBackoffMs(1)).toBe(0);
    expect(restoreBackoffMs(5)).toBe(0);
    expect(restoreBackoffMs(6)).toBe(2000);
    expect(restoreBackoffMs(8)).toBe(5000);
  });
});
