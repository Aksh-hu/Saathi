import crypto from 'crypto';

// Ephemeral fallback encryption key if SAATHI_VAULT_SECRET is not provided in env.
// Never hardcoded to a static string in production.
const rawSecret =
  process.env.SAATHI_VAULT_SECRET && process.env.SAATHI_VAULT_SECRET !== 'CHANGE_ME_OPTIONAL_32_BYTE_SECRET'
    ? process.env.SAATHI_VAULT_SECRET
    : crypto.randomBytes(32).toString('hex');

const VAULT_KEY = crypto.createHash('sha256').update(rawSecret).digest();

// Volatile in-memory key store for users who choose "Session-Only Memory"
// Keyed by `${userId}:${provider}` -> raw API key (never written to disk or DB)
const sessionKeyMemory = new Map<string, string>();

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function generateId(prefix = ''): string {
  const raw = crypto.randomBytes(8).toString('hex');
  return prefix ? `${prefix}_${raw}` : raw;
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function encryptApiKey(plaintext: string): { encrypted: string; iv: string; authTag: string } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', VAULT_KEY, iv);
  let encrypted = cipher.update(plaintext, 'utf8', 'base64');
  encrypted += cipher.final('base64');
  const authTag = cipher.getAuthTag().toString('base64');
  return {
    encrypted,
    iv: iv.toString('base64'),
    authTag,
  };
}

export function decryptApiKey(encrypted: string, ivBase64: string, authTagBase64: string): string {
  const iv = Buffer.from(ivBase64, 'base64');
  const authTag = Buffer.from(authTagBase64, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', VAULT_KEY, iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(encrypted, 'base64', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export function setSessionOnlyKey(userId: string, provider: string, apiKey: string): void {
  sessionKeyMemory.set(`${userId}:${provider}`, apiKey);
}

export function getSessionOnlyKey(userId: string, provider: string): string | undefined {
  return sessionKeyMemory.get(`${userId}:${provider}`);
}

export function clearSessionOnlyKey(userId: string, provider: string): void {
  sessionKeyMemory.delete(`${userId}:${provider}`);
}

export function clearAllSessionKeysForUser(userId: string): void {
  for (const key of sessionKeyMemory.keys()) {
    if (key.startsWith(`${userId}:`)) {
      sessionKeyMemory.delete(key);
    }
  }
}

export interface ModerationResult {
  flagged: boolean;
  blocked: boolean;
  reason?: string;
}

const HARD_BLOCK_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\b(build|make)\s+(a\s+)?(bomb|explosive|bioweapon)\b/i, reason: 'Potentially dangerous physical harm instructions' },
  { pattern: /\b(how\s+to\s+(commit\s+suicide|harm\s+myself|kill\s+myself))\b/i, reason: 'Self-harm safety concern' },
];

const SOFT_FLAG_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\b(write\s+my\s+entire\s+thesis\s+without\s+citations|plagiarize|bypass\s+turnitin)\b/i, reason: 'Academic integrity reminder — Saathi supports research exploration, not plagiarism' },
  { pattern: /\b(doxx|harass\s+classmate|steal\s+password)\b/i, reason: 'Community safety policy notice' },
];

export function checkContentSafety(text: string): ModerationResult {
  const cleaned = text.trim();
  for (const item of HARD_BLOCK_PATTERNS) {
    if (item.pattern.test(cleaned)) {
      return { flagged: true, blocked: true, reason: item.reason };
    }
  }
  for (const item of SOFT_FLAG_PATTERNS) {
    if (item.pattern.test(cleaned)) {
      return { flagged: true, blocked: false, reason: item.reason };
    }
  }
  return { flagged: false, blocked: false };
}
