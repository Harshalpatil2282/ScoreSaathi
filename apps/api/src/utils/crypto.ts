import crypto from 'node:crypto';
import type { AccountType } from '@scoresaathi/shared';
import { env } from '../config/env.js';

const KEY = Buffer.from(env.FIELD_ENCRYPTION_KEY, 'hex');

/** AES-256-GCM authenticated encryption for sensitive fields (PAN, account refs). */
export function encryptField(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptField(ciphertext: string): string {
  const [ivB64, tagB64, dataB64] = ciphertext.split(':');
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error('Invalid encrypted field format');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function sha256Hex(value: string | Buffer): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

/**
 * Deterministic account match key combining normalized lender name, account type,
 * and last 4 visible digits/characters of the masked account number.
 */
export function buildAccountMatchKey(
  lenderName: string,
  maskedAccountNumber: string,
  accountType: AccountType | string,
): string {
  const cleanLender = lenderName
    .toUpperCase()
    .replace(/\b(LTD|LIMITED|BANK|INDIA|FINANCE|FINSERV)\b/g, (m) => (m === 'BANK' ? 'BANK' : ''))
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 24);
  const digits = maskedAccountNumber.replace(/\D/g, '').slice(-4);
  const suffix = digits || maskedAccountNumber.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-6);
  return `${cleanLender}|${String(accountType).toUpperCase()}|${suffix}`;
}
