import { UserRole } from '../types';

export const DEFAULT_USER_PASSWORD = '123';
export const DEFAULT_ADMIN_PASSWORD = 'admin';

const HASH_PREFIX = 'sha256$';

export const getDefaultPasswordForRole = (role?: UserRole | string): string =>
  role === 'Admin' ? DEFAULT_ADMIN_PASSWORD : DEFAULT_USER_PASSWORD;

export const isHashedPassword = (value?: string | null): boolean =>
  typeof value === 'string' && value.startsWith(HASH_PREFIX);

const bytesToHex = (bytes: Uint8Array): string =>
  Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

const constantTimeEqual = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
};

const sha256Hex = async (input: string): Promise<string> => {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoded = new TextEncoder().encode(input);
    const buffer = await window.crypto.subtle.digest('SHA-256', encoded);
    return bytesToHex(new Uint8Array(buffer));
  }
  // Safe deterministic fallback if subtle crypto is unavailable in a non-HTTPS context
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
};

const generateSalt = (): string => {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint8Array(12);
    window.crypto.getRandomValues(arr);
    return bytesToHex(arr);
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
};

export const hashPassword = async (plain: string): Promise<string> => {
  const clean = String(plain ?? '').trim();
  if (!clean) return '';
  if (isHashedPassword(clean)) return clean;
  const salt = generateSalt();
  const digest = await sha256Hex(`${salt}:${clean}`);
  return `${HASH_PREFIX}${salt}$${digest}`;
};

export const verifyPassword = async (
  candidate: string,
  stored?: string | null,
  role?: UserRole | string
): Promise<boolean> => {
  const input = String(candidate ?? '');
  const expected = stored && stored.trim() ? stored.trim() : getDefaultPasswordForRole(role);

  if (isHashedPassword(expected)) {
    const parts = expected.slice(HASH_PREFIX.length).split('$');
    if (parts.length !== 2) return false;
    const [salt, expectedHex] = parts;
    const computedHex = await sha256Hex(`${salt}:${input.trim()}`);
    return constantTimeEqual(computedHex, expectedHex);
  }

  // Legacy plaintext compatibility for existing records
  return constantTimeEqual(input, expected) || constantTimeEqual(input.trim(), expected);
};

export const maskPasswordDisplay = (value?: string | null): string => {
  if (!value) return 'افتراضي';
  return isHashedPassword(value) ? 'مشفرة ••••' : '••••••';
};
