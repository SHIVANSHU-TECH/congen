/**
 * Credential store — envelope encryption for per-user provider secrets.
 *
 * Secrets are stored ONLY as AES-256-GCM ciphertext bundles in
 * ProviderConnection.encryptedCredential. The plaintext credential exists in
 * memory just long enough to make a provider call. Never logged, never sent to
 * the browser, never written to the DB in plaintext.
 *
 * Bundle format (compact, self-describing): `v1:<iv>:<tag>:<ciphertext>`,
 * each part base64url. `v1` lets us rotate the scheme later.
 */

import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import type { ProviderCredential } from './types.js';

const ALGO = 'aes-256-gcm';
const IV_BYTES = 12; // GCM standard nonce length
const KEY_BYTES = 32; // AES-256

/**
 * Resolve the 32-byte master key from a base64 or hex string (env CRED_ENC_KEY).
 * Throws loudly at startup if misconfigured — we never fall back to a weak key.
 */
export function resolveMasterKey(raw: string | undefined): Buffer {
  if (!raw) {
    throw new Error(
      'CRED_ENC_KEY is not set. Generate one with: openssl rand -base64 32',
    );
  }
  let key: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    key = Buffer.from(raw, 'hex');
  } else {
    key = Buffer.from(raw, 'base64');
  }
  if (key.length !== KEY_BYTES) {
    throw new Error(
      `CRED_ENC_KEY must decode to ${KEY_BYTES} bytes (got ${key.length}). Use: openssl rand -base64 32`,
    );
  }
  return key;
}

export class CredentialStore {
  private readonly key: Buffer;

  constructor(masterKey: Buffer) {
    if (masterKey.length !== KEY_BYTES) {
      throw new Error('CredentialStore requires a 32-byte master key');
    }
    this.key = masterKey;
  }

  static fromEnv(env: NodeJS.ProcessEnv = process.env): CredentialStore {
    return new CredentialStore(resolveMasterKey(env.CRED_ENC_KEY));
  }

  /** Encrypt a credential object into an opaque, storable bundle string. */
  encrypt(credential: ProviderCredential): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGO, this.key, iv);
    const plaintext = Buffer.from(JSON.stringify(credential), 'utf8');
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [
      'v1',
      iv.toString('base64url'),
      tag.toString('base64url'),
      ciphertext.toString('base64url'),
    ].join(':');
  }

  /** Decrypt a bundle produced by {@link encrypt}. Throws on tamper/mismatch. */
  decrypt(bundle: string): ProviderCredential {
    const parts = bundle.split(':');
    if (parts.length !== 4 || parts[0] !== 'v1') {
      throw new Error('Malformed credential bundle');
    }
    const iv = Buffer.from(parts[1]!, 'base64url');
    const tag = Buffer.from(parts[2]!, 'base64url');
    const ciphertext = Buffer.from(parts[3]!, 'base64url');
    const decipher = createDecipheriv(ALGO, this.key, iv);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return JSON.parse(plaintext.toString('utf8')) as ProviderCredential;
  }
}

/** Constant-time compare for OAuth state / CSRF tokens. */
export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}
