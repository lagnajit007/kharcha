import { AESSealedData, AESEncryptionKey, aesDecryptAsync, aesEncryptAsync, getRandomBytesAsync } from "expo-crypto";
import { argon2idAsync } from "@noble/hashes/argon2.js";
import { hmac } from "@noble/hashes/hmac.js";
import { pbkdf2 } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";

export const BACKUP_FORMAT = "kharcha-backup";
export const BACKUP_VERSION = 2;
export const BACKUP_SCHEMA_VERSION = 1;

const V1_VERSION = 1;
const V1_HEADER_TAG = utf8ToBytes("kharcha-v1");
const KDF_NAME = "argon2id";
const CIPHER_NAME = "aes-256-gcm";
const KDF_MEMORY_KIB = 19 * 1024;
const KDF_ITERATIONS = 2;
const KDF_PARALLELISM = 1;
const KEY_BYTES = 32;
const SALT_BYTES = 16;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const V1_IV_BYTES = 16;
const V1_MAC_BYTES = 32;
export const MAX_BACKUP_ENVELOPE_CHARS = 64 * 1024 * 1024;
const MAX_CIPHERTEXT_BYTES = 30 * 1024 * 1024;
const MAX_V1_ITERATIONS = 100_000;
const MIN_PASSWORD_CHARS = 8;
const MAX_PASSWORD_BYTES = 1024;

type V2Envelope = {
  format: typeof BACKUP_FORMAT;
  version: 2;
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  kdf: {
    name: typeof KDF_NAME;
    salt: string;
    memoryKiB: typeof KDF_MEMORY_KIB;
    iterations: typeof KDF_ITERATIONS;
    parallelism: typeof KDF_PARALLELISM;
    keyLength: typeof KEY_BYTES;
  };
  cipher: {
    name: typeof CIPHER_NAME;
    nonce: string;
    tagLength: typeof TAG_BYTES;
    ciphertext: string;
    tag: string;
  };
};

type V1Envelope = {
  format: typeof BACKUP_FORMAT;
  version: 1;
  kdf: "pbkdf2-sha256";
  iterations: number;
  salt: string;
  iv: string;
  mac: string;
  cipher: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function validateHexField(value: unknown, label: string, expectedBytes?: number, maxBytes = MAX_CIPHERTEXT_BYTES): asserts value is string {
  if (typeof value !== "string" || value.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(value)) {
    throw new Error(`Backup file is malformed (${label})`);
  }
  const byteLength = value.length / 2;
  if (byteLength > maxBytes) throw new Error("Backup file is too large");
  if (expectedBytes !== undefined && byteLength !== expectedBytes) {
    throw new Error(`Backup file is malformed (${label})`);
  }
}

function validatePassword(password: string, legacy = false): Uint8Array {
  if (typeof password !== "string") throw new Error("Enter the backup password");
  const passwordBytes = utf8ToBytes(password);
  if (!legacy && Array.from(password).length < MIN_PASSWORD_CHARS) {
    throw new Error(`Choose a password of at least ${MIN_PASSWORD_CHARS} characters`);
  }
  if (passwordBytes.length === 0 || passwordBytes.length > MAX_PASSWORD_BYTES) {
    throw new Error("Backup password is invalid");
  }
  return passwordBytes;
}

function canonicalV2Aad(envelope: Pick<V2Envelope, "format" | "version" | "schemaVersion" | "kdf" | "cipher">): Uint8Array {
  // Array order is fixed so this exact byte sequence is recreated during import.
  return utf8ToBytes(
    JSON.stringify([
      envelope.format,
      envelope.version,
      envelope.schemaVersion,
      envelope.kdf.name,
      envelope.kdf.memoryKiB,
      envelope.kdf.iterations,
      envelope.kdf.parallelism,
      envelope.kdf.keyLength,
      envelope.kdf.salt,
      envelope.cipher.name,
      envelope.cipher.nonce,
      envelope.cipher.tagLength,
    ]),
  );
}

function parseEnvelope(envelopeText: string): V1Envelope | V2Envelope {
  if (
    typeof envelopeText !== "string" ||
    envelopeText.length === 0 ||
    envelopeText.length > MAX_BACKUP_ENVELOPE_CHARS
  ) {
    throw new Error("Backup file is malformed or too large");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(envelopeText);
  } catch {
    throw new Error("That file isn't a Kharcha backup");
  }
  if (!isRecord(parsed) || parsed.format !== BACKUP_FORMAT || !Number.isSafeInteger(parsed.version)) {
    throw new Error("That file isn't a Kharcha backup");
  }
  if (parsed.version !== V1_VERSION && parsed.version !== BACKUP_VERSION) {
    throw new Error("Unsupported backup version");
  }
  if (parsed.version === V1_VERSION) return validateV1Envelope(parsed);
  return validateV2Envelope(parsed);
}

function validateV1Envelope(parsed: Record<string, unknown>): V1Envelope {
  if (!hasExactKeys(parsed, ["format", "version", "kdf", "iterations", "salt", "iv", "mac", "cipher"])) {
    throw new Error("Backup file is malformed");
  }
  if (parsed.kdf !== "pbkdf2-sha256") throw new Error("Unsupported backup algorithm");
  if (
    !Number.isSafeInteger(parsed.iterations) ||
    (parsed.iterations as number) < 1 ||
    (parsed.iterations as number) > MAX_V1_ITERATIONS
  ) {
    throw new Error("Backup file has invalid security parameters");
  }
  validateHexField(parsed.salt, "salt", SALT_BYTES);
  validateHexField(parsed.iv, "IV", V1_IV_BYTES);
  validateHexField(parsed.mac, "authentication tag", V1_MAC_BYTES);
  validateHexField(parsed.cipher, "ciphertext");
  if ((parsed.cipher as string).length === 0) throw new Error("Backup file is malformed (ciphertext)");
  return parsed as V1Envelope;
}

function validateV2Envelope(parsed: Record<string, unknown>): V2Envelope {
  if (!hasExactKeys(parsed, ["format", "version", "schemaVersion", "kdf", "cipher"])) {
    throw new Error("Backup file is malformed");
  }
  if (parsed.schemaVersion !== BACKUP_SCHEMA_VERSION) throw new Error("Unsupported backup schema version");
  if (!isRecord(parsed.kdf) || !isRecord(parsed.cipher)) throw new Error("Backup file is malformed");
  const kdf = parsed.kdf;
  const cipher = parsed.cipher;
  if (!hasExactKeys(kdf, ["name", "salt", "memoryKiB", "iterations", "parallelism", "keyLength"])) {
    throw new Error("Backup file is malformed (KDF)");
  }
  if (!hasExactKeys(cipher, ["name", "nonce", "tagLength", "ciphertext", "tag"])) {
    throw new Error("Backup file is malformed (cipher)");
  }
  if (kdf.name !== KDF_NAME || cipher.name !== CIPHER_NAME) throw new Error("Unsupported backup algorithm");
  if (
    kdf.memoryKiB !== KDF_MEMORY_KIB ||
    kdf.iterations !== KDF_ITERATIONS ||
    kdf.parallelism !== KDF_PARALLELISM ||
    kdf.keyLength !== KEY_BYTES ||
    cipher.tagLength !== TAG_BYTES
  ) {
    throw new Error("Backup file has invalid security parameters");
  }
  validateHexField(kdf.salt, "salt", SALT_BYTES);
  validateHexField(cipher.nonce, "nonce", NONCE_BYTES);
  validateHexField(cipher.tag, "authentication tag", TAG_BYTES);
  validateHexField(cipher.ciphertext, "ciphertext");
  if ((cipher.ciphertext as string).length === 0) throw new Error("Backup file is malformed (ciphertext)");
  return parsed as unknown as V2Envelope;
}

export async function encryptBackupPayload(plaintextJson: string, password: string): Promise<string> {
  if (typeof plaintextJson !== "string") throw new Error("Backup content is invalid");
  const plaintext = utf8ToBytes(plaintextJson);
  if (plaintext.length === 0 || plaintext.length > MAX_CIPHERTEXT_BYTES) throw new Error("Backup content is too large");
  const passwordBytes = validatePassword(password);
  const salt = await getRandomBytesAsync(SALT_BYTES);
  const nonce = await getRandomBytesAsync(NONCE_BYTES);
  const saltHex = bytesToHex(salt);
  const nonceHex = bytesToHex(nonce);

  const envelope: V2Envelope = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    kdf: {
      name: KDF_NAME,
      salt: saltHex,
      memoryKiB: KDF_MEMORY_KIB,
      iterations: KDF_ITERATIONS,
      parallelism: KDF_PARALLELISM,
      keyLength: KEY_BYTES,
    },
    cipher: {
      name: CIPHER_NAME,
      nonce: nonceHex,
      tagLength: TAG_BYTES,
      ciphertext: "",
      tag: "",
    },
  };
  const aad = canonicalV2Aad(envelope);
  const keyBytes = await argon2idAsync(passwordBytes, salt, {
    t: KDF_ITERATIONS,
    m: KDF_MEMORY_KIB,
    p: KDF_PARALLELISM,
    dkLen: KEY_BYTES,
    maxmem: 32 * 1024 * 1024,
    asyncTick: 25,
  });
  const key = await AESEncryptionKey.import(keyBytes);
  const sealed = await aesEncryptAsync(plaintext, key, {
    nonce: { bytes: nonce },
    tagLength: TAG_BYTES,
    additionalData: aad,
  });
  const ciphertext = await sealed.ciphertext({ encoding: "bytes", includeTag: false });
  const tag = await sealed.tag("bytes");
  envelope.cipher.ciphertext = bytesToHex(ciphertext);
  envelope.cipher.tag = bytesToHex(tag);
  return JSON.stringify(envelope);
}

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

function decryptV1(envelope: V1Envelope, password: string): string {
  const passwordBytes = validatePassword(password, true);
  const salt = hexToBytes(envelope.salt);
  const iv = hexToBytes(envelope.iv);
  const mac = hexToBytes(envelope.mac);
  const cipherBytes = hexToBytes(envelope.cipher);
  const dk = pbkdf2(sha256, passwordBytes, salt, { c: envelope.iterations, dkLen: 64 });
  const encKey = dk.slice(0, 32);
  const macKey = dk.slice(32, 64);
  const expectedMac = hmac(sha256, macKey, concatBytes(V1_HEADER_TAG, salt, iv, cipherBytes));
  if (!equalConstTime(mac, expectedMac)) throw new Error("Wrong password or damaged backup file");
  return new TextDecoder().decode(ctrXor(encKey, iv, cipherBytes));
}

async function decryptV2(envelope: V2Envelope, password: string): Promise<string> {
  const passwordBytes = validatePassword(password);
  const salt = hexToBytes(envelope.kdf.salt);
  const nonce = hexToBytes(envelope.cipher.nonce);
  const tag = hexToBytes(envelope.cipher.tag);
  const keyBytes = await argon2idAsync(passwordBytes, salt, {
    t: envelope.kdf.iterations,
    m: envelope.kdf.memoryKiB,
    p: envelope.kdf.parallelism,
    dkLen: envelope.kdf.keyLength,
    maxmem: 32 * 1024 * 1024,
    asyncTick: 25,
  });
  const key = await AESEncryptionKey.import(keyBytes);
  const ciphertext = hexToBytes(envelope.cipher.ciphertext);
  let plaintext: Uint8Array;
  try {
    plaintext = (await aesDecryptAsync(
      AESSealedData.fromParts(nonce, ciphertext, tag),
      key,
      { output: "bytes", additionalData: canonicalV2Aad(envelope) },
    )) as Uint8Array;
  } catch {
    throw new Error("Wrong password or damaged backup file");
  }
  return new TextDecoder().decode(plaintext);
}

export async function decryptBackupPayload(envelopeText: string, password: string): Promise<string> {
  const envelope = parseEnvelope(envelopeText);
  return envelope.version === V1_VERSION ? decryptV1(envelope, password) : decryptV2(envelope, password);
}
