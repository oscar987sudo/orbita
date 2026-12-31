import crypto from 'node:crypto';
import type { Request } from 'express';

/**
 * Administración local de Órbita.
 *
 * En el modo 100% local no se usa Firebase ni Google: la contraseña del panel
 * /admin vive solo en ADMIN_PASSWORD (archivo .env del servidor). Las sesiones
 * son tokens aleatorios en memoria y caducan a las 12 horas.
 */
const ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD ?? '').trim();
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const adminSessions = new Map<string, number>();

export function isAdminPasswordConfigured(): boolean {
  return ADMIN_PASSWORD.length >= 8;
}

export function verifyAdminPassword(password: unknown): boolean {
  if (typeof password !== 'string' || !ADMIN_PASSWORD) return false;
  const provided = Buffer.from(password);
  const expected = Buffer.from(ADMIN_PASSWORD);
  if (provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(provided, expected);
}

export function createAdminSession(): { token: string; expiresInMs: number } {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  adminSessions.set(token, expiresAt);
  return { token, expiresInMs: SESSION_TTL_MS };
}

export function extractAdminToken(req: Request): string | null {
  const authorization = req.header('authorization');
  if (authorization?.startsWith('Bearer ')) {
    const token = authorization.slice('Bearer '.length).trim();
    if (token) return token;
  }
  const headerToken = req.header('x-admin-token')?.trim();
  return headerToken || null;
}

export function isValidAdminToken(token: string | null | undefined): boolean {
  if (!token) return false;
  const expiresAt = adminSessions.get(token);
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    adminSessions.delete(token);
    return false;
  }
  return true;
}

export function revokeAdminSession(token: string | null | undefined): void {
  if (token) adminSessions.delete(token);
}
