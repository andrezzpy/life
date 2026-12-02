import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const KEY_HEX_LEN = KEY_BYTES * 2;
const KEY_FILE_NAME = '.life-encryption-key';

let cachedKey: Buffer | null = null;

function parseKey(value: string, source: string): Buffer {
  if (value.length !== KEY_HEX_LEN || !/^[0-9a-fA-F]+$/.test(value)) {
    throw new Error(
      `Invalid LIFE_ENCRYPTION_KEY (${source}): expected ${KEY_HEX_LEN} hex chars. ` +
      'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"',
    );
  }
  return Buffer.from(value, 'hex');
}

function keyFilePath(dbPath: string): string | null {
  if (!dbPath || dbPath === ':memory:') return null;
  return path.join(path.dirname(dbPath), KEY_FILE_NAME);
}

function writeKeyFileAtomic(file: string, hex: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${crypto.randomBytes(6).toString('hex')}`;
  fs.writeFileSync(tmp, hex, { mode: 0o600 });
  fs.renameSync(tmp, file);
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    // Best effort on platforms without POSIX modes.
  }
}

export function initEncryptionKey(dbPath: string, envKey?: string): void {
  if (envKey) {
    cachedKey = parseKey(envKey, 'env');
    return;
  }

  const file = keyFilePath(dbPath);
  if (file && fs.existsSync(file)) {
    cachedKey = parseKey(fs.readFileSync(file, 'utf8').trim(), 'file');
    return;
  }

  if (file) {
    const generated = crypto.randomBytes(KEY_BYTES).toString('hex');
    writeKeyFileAtomic(file, generated);
    cachedKey = Buffer.from(generated, 'hex');
    console.warn(`[life] Generated ${KEY_FILE_NAME} next to the database. Back it up separately.`);
    return;
  }

  cachedKey = crypto.randomBytes(KEY_BYTES);
  console.warn('[life] No LIFE_ENCRYPTION_KEY and no persistent DB path — using an ephemeral key.');
}

function key(): Buffer {
  if (!cachedKey) throw new Error('Encryption key is not initialized');
  return cachedKey;
}

export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${ciphertext.toString('base64url')}`;
}

export function decryptSecret(value: string): string {
  if (!value.startsWith('v1:')) return value;
  const [, ivPart, tagPart, dataPart] = value.split(':');
  if (!ivPart || !tagPart || !dataPart) throw new Error('Malformed encrypted secret');
  const decipher = crypto.createDecipheriv(ALGORITHM, key(), Buffer.from(ivPart, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataPart, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

export function isEncrypted(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith('v1:');
}
