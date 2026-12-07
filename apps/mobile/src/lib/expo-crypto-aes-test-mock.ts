import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

class TestEncryptionKey {
  private constructor(readonly value: Uint8Array) {}

  static async import(value: Uint8Array): Promise<TestEncryptionKey> {
    return new TestEncryptionKey(new Uint8Array(value));
  }
}

class TestSealedData {
  constructor(
    readonly nonce: Uint8Array,
    readonly encrypted: Uint8Array,
    readonly authTag: Uint8Array,
  ) {}

  static fromParts(nonce: Uint8Array, encrypted: Uint8Array, authTag: Uint8Array): TestSealedData {
    return new TestSealedData(nonce, encrypted, authTag);
  }

  async ciphertext(options?: { includeTag?: boolean }): Promise<Uint8Array> {
    return options?.includeTag
      ? concat(this.encrypted, this.authTag)
      : new Uint8Array(this.encrypted);
  }

  async tag(): Promise<Uint8Array> {
    return new Uint8Array(this.authTag);
  }
}

function concat(first: Uint8Array, second: Uint8Array): Uint8Array {
  const result = new Uint8Array(first.length + second.length);
  result.set(first);
  result.set(second, first.length);
  return result;
}

export function getRandomBytes(size: number): Uint8Array {
  return new Uint8Array(randomBytes(size));
}

export async function getRandomBytesAsync(size: number): Promise<Uint8Array> {
  return new Uint8Array(randomBytes(size));
}

export async function aesEncryptAsync(
  plaintext: Uint8Array,
  key: TestEncryptionKey,
  options: { nonce: { bytes: Uint8Array }; tagLength: number; additionalData: Uint8Array },
): Promise<TestSealedData> {
  const cipher = createCipheriv("aes-256-gcm", key.value, options.nonce.bytes, {
    authTagLength: options.tagLength,
  });
  cipher.setAAD(Buffer.from(options.additionalData));
  const encrypted = Buffer.concat([cipher.update(Buffer.from(plaintext)), cipher.final()]);
  return new TestSealedData(
    options.nonce.bytes,
    new Uint8Array(encrypted),
    new Uint8Array(cipher.getAuthTag()),
  );
}

export async function aesDecryptAsync(
  sealed: TestSealedData,
  key: TestEncryptionKey,
  options: { output: "bytes"; additionalData: Uint8Array },
): Promise<Uint8Array> {
  const decipher = createDecipheriv("aes-256-gcm", key.value, sealed.nonce, {
    authTagLength: sealed.authTag.length,
  });
  decipher.setAAD(Buffer.from(options.additionalData));
  decipher.setAuthTag(Buffer.from(sealed.authTag));
  return new Uint8Array(Buffer.concat([decipher.update(Buffer.from(sealed.encrypted)), decipher.final()]));
}

export { TestEncryptionKey as AESEncryptionKey, TestSealedData as AESSealedData };
