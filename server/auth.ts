import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { RolePermissions, UserRole } from '../src/shared/types.ts';

const SECRET_FILE = path.resolve(process.cwd(), '.data', '.session_secret');
let cachedSecret: string | null = null;

function getSigningSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16) {
    return process.env.SESSION_SECRET.trim();
  }
  if (cachedSecret) return cachedSecret;
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const stored = fs.readFileSync(SECRET_FILE, 'utf8').trim();
      if (stored.length >= 32) {
        cachedSecret = stored;
        return cachedSecret;
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.mkdirSync(path.dirname(SECRET_FILE), { recursive: true });
    fs.writeFileSync(SECRET_FILE, generated, { encoding: 'utf8', mode: 0o600 });
    cachedSecret = generated;
    return cachedSecret;
  } catch {
    cachedSecret = crypto.randomBytes(32).toString('hex');
    return cachedSecret;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export interface SessionPayload {
  userId: string;
  email: string;
  exp: number;
}

export function signToken(payload: Omit<SessionPayload, 'exp'>, ttlMs = 1000 * 60 * 60 * 24): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + ttlMs,
  };
  const data = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.userId || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getRolePermissions(role: UserRole): RolePermissions {
  if (role === 'owner') {
    return {
      canManageUsers: true,
      canManageSettings: true,
      canDeleteRecords: true,
      canApprovePurchases: true,
      canCreateInvoices: true,
      canRecordPayments: true,
      canViewProfitReports: true,
      canAdjustStock: true,
      canManageEmployees: true,
    };
  }
  if (role === 'manager') {
    return {
      canManageUsers: false,
      canManageSettings: false,
      canDeleteRecords: false,
      canApprovePurchases: true,
      canCreateInvoices: true,
      canRecordPayments: true,
      canViewProfitReports: true,
      canAdjustStock: true,
      canManageEmployees: true,
    };
  }
  return {
    canManageUsers: false,
    canManageSettings: false,
    canDeleteRecords: false,
    canApprovePurchases: false,
    canCreateInvoices: true,
    canRecordPayments: true,
    canViewProfitReports: false,
    canAdjustStock: false,
    canManageEmployees: false,
  };
}
