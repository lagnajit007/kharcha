import { pbkdf2 } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";

/** App-lock PIN (A3). Only a salted PBKDF2-SHA256 hash is stored, in the Android Keystore-backed store. */
export type PinRecord = { salt: string; hash: string; iterations: number; length?: number };

/**
 * The record lives in Keystore-backed storage, so the hash isn't reachable without the device
 * unlocked; rounds only slow an offline guess. PBKDF2 in JS is slow on Hermes (measured on a
 * mid-range phone, dev build: 20k rounds = 3 s), so 3k keeps a check under ~0.5 s.
 */
export const PIN_ITERATIONS = 3_000;

export const isValidPin = (pin: string) => /^\d{4,6}$/.test(pin);

export function createPinRecord(pin: string, salt: Uint8Array, iterations = PIN_ITERATIONS): PinRecord {
  if (!isValidPin(pin)) throw new Error("PIN must be 4 to 6 digits");
  const hash = pbkdf2(sha256, pin, salt, { c: iterations, dkLen: 32 });
  return { salt: bytesToHex(salt), hash: bytesToHex(hash), iterations, length: pin.length };
}

/** Whether to run the (slow) check yet: once at the stored length, or from 4 digits for older records. */
export function readyToCheck(entered: string, record: PinRecord) {
  return record.length ? entered.length === record.length : entered.length >= 4;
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
