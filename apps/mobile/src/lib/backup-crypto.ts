import { hmac } from "@noble/hashes/hmac.js";
import { pbkdf2 } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";

/**
 * Password-encrypted backup envelope (PRD F1).
 * Uses PBKDF2-SHA256 (Enc-then-MAC with SHA-256 CTR + HMAC-SHA256) so it runs offline in both
 * React Native Hermes and Jest without external native dependencies.
 */
export const BACKUP_FORMAT = "kharcha-backup";
export const BACKUP_VERSION = 1;
export const BACKUP_KDF_ITERATIONS = 10_000;
const HEADER_TAG = utf8ToBytes("kharcha-v1");

export type EncryptedBackupEnvelope = {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  kdf: "pbkdf2-sha256";
  iterations: number;
  salt: string;
  iv: string;
  mac: string;
  cipher: string;
};

function ctrXor(encKey: Uint8Array, iv: Uint8Array, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length);
  const counter = new Uint8Array(4);
  const view = new DataView(counter.buffer);
  let block = 0;
  for (let offset = 0; offset < data.length; offset += 32) {
    view.setUint32(0, block++, false);
    const keystream = sha256(concatBytes(encKey, iv, counter));
    const end = Math.min(32, data.length - offset);
    for (let i = 0; i < end; i++) out[offset + i] = data[offset + i] ^ keystream[i];
  }
  return out;
}

function equalConstTime(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export function encryptBackupPayload(
  plaintextJson: string,
  password: string,
  salt: Uint8Array,
  iv: Uint8Array,
  iterations = BACKUP_KDF_ITERATIONS,
): string {
  if (password.length < 4) throw new Error("Choose a password of at least 4 characters");
  const dk = pbkdf2(sha256, utf8ToBytes(password), salt, { c: iterations, dkLen: 64 });
  const encKey = dk.slice(0, 32);
  const macKey = dk.slice(32, 64);

  const cipherBytes = ctrXor(encKey, iv, utf8ToBytes(plaintextJson));
  const macBytes = hmac(sha256, macKey, concatBytes(HEADER_TAG, salt, iv, cipherBytes));

  const envelope: EncryptedBackupEnvelope = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    kdf: "pbkdf2-sha256",
    iterations,
    salt: bytesToHex(salt),
    iv: bytesToHex(iv),
    mac: bytesToHex(macBytes),
    cipher: bytesToHex(cipherBytes),
  };
  return JSON.stringify(envelope);
}

export function decryptBackupPayload(envelopeText: string, password: string): string {
  let parsed: EncryptedBackupEnvelope;
  try {
    parsed = JSON.parse(envelopeText) as EncryptedBackupEnvelope;
  } catch {
    throw new Error("That file isn't a Kharcha backup");
  }
  if (parsed?.format !== BACKUP_FORMAT || parsed?.version !== BACKUP_VERSION || parsed?.kdf !== "pbkdf2-sha256") {
    throw new Error("Unsupported backup format");
  }
  if (!parsed.salt || !parsed.iv || !parsed.mac || !parsed.cipher || !(parsed.iterations > 0)) {
    throw new Error("Backup file is incomplete");
  }
  const salt = hexToBytes(parsed.salt);
  const iv = hexToBytes(parsed.iv);
  const mac = hexToBytes(parsed.mac);
  const cipherBytes = hexToBytes(parsed.cipher);

  const dk = pbkdf2(sha256, utf8ToBytes(password), salt, { c: parsed.iterations, dkLen: 64 });
  const encKey = dk.slice(0, 32);
  const macKey = dk.slice(32, 64);

  const expectedMac = hmac(sha256, macKey, concatBytes(HEADER_TAG, salt, iv, cipherBytes));
  if (!equalConstTime(mac, expectedMac)) {
    throw new Error("Wrong password or damaged backup file");
  }
  const plainBytes = ctrXor(encKey, iv, cipherBytes);
  return new TextDecoder().decode(plainBytes);
}
