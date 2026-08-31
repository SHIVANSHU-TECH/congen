import { describe, it, expect } from 'vitest';
import {
  CredentialStore,
  resolveMasterKey,
  safeEqual,
} from '../src/credential-store.js';
import type { ProviderCredential } from '../src/types.js';

// A deterministic 32-byte key (base64) for tests only — NOT a real secret.
const KEY_B64 = Buffer.alloc(32, 7).toString('base64');

describe('resolveMasterKey', () => {
  it('accepts a 64-char hex key', () => {
    const hex = 'a'.repeat(64);
    expect(resolveMasterKey(hex)).toHaveLength(32);
  });

  it('accepts a base64 32-byte key', () => {
    expect(resolveMasterKey(KEY_B64)).toHaveLength(32);
  });

  it('throws when unset', () => {
    expect(() => resolveMasterKey(undefined)).toThrow(/CRED_ENC_KEY is not set/);
  });

  it('throws on wrong length', () => {
    expect(() => resolveMasterKey(Buffer.alloc(16).toString('base64'))).toThrow(
      /must decode to 32 bytes/,
    );
  });
});

describe('CredentialStore', () => {
  const store = new CredentialStore(resolveMasterKey(KEY_B64));

  it('round-trips a credential through encrypt/decrypt', () => {
    const cred: ProviderCredential = { mode: 'api', apiKey: 'sk-ant-secret' };
    const bundle = store.encrypt(cred);
    expect(bundle.startsWith('v1:')).toBe(true);
    expect(bundle).not.toContain('sk-ant-secret'); // ciphertext, not plaintext
    expect(store.decrypt(bundle)).toEqual(cred);
  });

  it('produces a distinct IV (ciphertext) each call', () => {
    const cred: ProviderCredential = { mode: 'managed', apiKey: 'k' };
    expect(store.encrypt(cred)).not.toEqual(store.encrypt(cred));
  });

  it('rejects a tampered ciphertext (GCM auth)', () => {
    const bundle = store.encrypt({ mode: 'api', apiKey: 'k' });
    const parts = bundle.split(':');
    const ct = Buffer.from(parts[3]!, 'base64url');
    ct[0] = ct[0]! ^ 0xff;
    parts[3] = ct.toString('base64url');
    expect(() => store.decrypt(parts.join(':'))).toThrow();
  });

  it('rejects a malformed bundle', () => {
    expect(() => store.decrypt('nope')).toThrow(/Malformed credential bundle/);
  });
});

describe('safeEqual', () => {
  it('is true for equal strings and false otherwise', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });
});
