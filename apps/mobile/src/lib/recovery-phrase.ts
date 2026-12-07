import { sha256 } from "@noble/hashes/sha2.js";
import { getRandomBytes } from "expo-crypto";
import { BACKUP_COPY } from "@/i18n/strings";
import { BIP39_ENGLISH_WORDS } from "./bip39-en";

const WORD_TO_INDEX = new Map<string, number>(BIP39_ENGLISH_WORDS.map((word, idx) => [word, idx]));

/** Generates a 12-word BIP-39 English recovery phrase from 128 bits of CSPRNG entropy. */
export function generateRecoveryPhrase(entropy: Uint8Array = getRandomBytes(16)): string {
  if (entropy.length !== 16) {
    throw new Error("Expected 16 bytes of entropy for a 12-word recovery phrase");
  }
  const hash = sha256(entropy);
  const checksumBits = hash[0] >> 4;
  let bits = "";
  for (const byte of entropy) {
    bits += byte.toString(2).padStart(8, "0");
  }
  bits += checksumBits.toString(2).padStart(4, "0");

  const words: string[] = [];
  for (let i = 0; i < 12; i++) {
    const chunk = bits.slice(i * 11, (i + 1) * 11);
    words.push(BIP39_ENGLISH_WORDS[parseInt(chunk, 2)]);
  }
  return words.join(" ");
}

/** Trims and normalizes whitespace and casing for phrase entry comparison or encryption. */
export function normalizeRecoveryPhrase(phrase: string): string {
  return phrase
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

/** Validates that a 12-word phrase uses BIP-39 words and has a valid 4-bit SHA-256 checksum. */
export function isValidRecoveryPhrase(phrase: string): boolean {
  const words = normalizeRecoveryPhrase(phrase).split(" ").filter(Boolean);
  if (words.length !== 12) return false;
  let bits = "";
  for (const w of words) {
    const idx = WORD_TO_INDEX.get(w);
    if (idx === undefined) return false;
    bits += idx.toString(2).padStart(11, "0");
  }
  const entropy = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    entropy[i] = parseInt(bits.slice(i * 8, (i + 1) * 8), 2);
  }
  const expectedChecksum = (sha256(entropy)[0] >> 4).toString(2).padStart(4, "0");
  return bits.slice(128) === expectedChecksum;
}

/** Picks distinct sorted word indices (0-based) for confirming a newly created phrase. */
export function pickConfirmationIndices(
  count = 3,
  length = 12,
  random: () => number = Math.random,
): number[] {
  const target = Math.max(0, Math.min(count, length));
  const pool = Array.from({ length }, (_, idx) => idx);
  const chosen: number[] = [];
  while (chosen.length < target && pool.length > 0) {
    const raw = Math.floor(random() * pool.length);
    const idx = ((raw % pool.length) + pool.length) % pool.length;
    chosen.push(pool.splice(idx, 1)[0]);
  }
  return chosen.sort((a, b) => a - b);
}

/** Verifies user answers for the selected 0-based confirmation word indices. */
export function verifyConfirmationWords(
  words: string[],
  indices: number[],
  answers: Record<number, string>,
): boolean {
  if (words.length !== 12 || indices.length === 0) return false;
  return indices.every((idx) => {
    const expected = words[idx]?.trim().toLowerCase();
    const entered = (answers[idx] ?? "").trim().toLowerCase();
    return Boolean(expected) && entered === expected;
  });
}

/** Maps low-level backup crypto / envelope errors into plain user-facing copy (Spec 08). */
export function formatBackupError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (/Wrong password or damaged backup file/i.test(msg)) {
    return BACKUP_COPY.wrongSecret;
  }
  if (/Unsupported backup (schema )?version/i.test(msg)) {
    return BACKUP_COPY.newerVersion;
  }
  return msg || "Could not open backup file";
}

/** Cooldown backoff (ms) added after 5 failed restore attempts in a session. */
export function restoreBackoffMs(failures: number): number {
  if (failures <= 5) return 0;
  return Math.min(5000, 2000 + (failures - 6) * 1500);
}
