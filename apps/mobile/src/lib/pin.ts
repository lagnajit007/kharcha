import { pbkdf2 } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";

/** App-lock PIN (A3). Only a salted PBKDF2-SHA256 hash is stored, in the Android Keystore-backed store. */
export type PinRecord = { salt: string; hash: string; iterations: number };

/** Strong enough for a 4–6 digit PIN on a phone, still under ~0.5 s on a mid-range device. */
export const PIN_ITERATIONS = 120_000;

export const isValidPin = (pin: string) => /^\d{4,6}$/.test(pin);

export function createPinRecord(pin: string, salt: Uint8Array, iterations = PIN_ITERATIONS): PinRecord {
  if (!isValidPin(pin)) throw new Error("PIN must be 4 to 6 digits");
  const hash = pbkdf2(sha256, pin, salt, { c: iterations, dkLen: 32 });
  return { salt: bytesToHex(salt), hash: bytesToHex(hash), iterations };
}

/** Constant-time comparison so timing doesn't reveal how much of a guess was right. */
export function verifyPin(pin: string, record: PinRecord) {
  if (!isValidPin(pin)) return false;
  const hash = pbkdf2(sha256, pin, hexToBytes(record.salt), { c: record.iterations, dkLen: 32 });
  const expected = hexToBytes(record.hash);
  if (hash.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < hash.length; i++) diff |= hash[i] ^ expected[i];
  return diff === 0;
}
