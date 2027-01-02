import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Request } from 'express';

/**
 * Protección local de autenticación: ventana deslizante en memoria + auditoría
 * en data/admin-audit.json. No registra contraseñas ni tokens.
 */

interface AttemptBucket {
  count: number;
  resetAt: number;
}

const attempts = new Map<string, AttemptBucket>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;

export function authRateKey(req: Request, scope: 'user' | 'admin'): string {
  const ip = req.ip || req.socket.remoteAddress || 'local';
  return `${scope}:${ip}`;
}

export function checkAuthRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const bucket = attempts.get(key);
  if (!bucket || bucket.resetAt <= now) {
    attempts.set(key, { count: 0, resetAt: now + WINDOW_MS });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (bucket.count >= MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordAuthFailure(key: string): void {
  const now = Date.now();
  const bucket = attempts.get(key);
  if (!bucket || bucket.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    bucket.count += 1;
  }
}

export function clearAuthFailures(key: string): void {
  attempts.delete(key);
}

export interface AdminAuditEvent {
  id: string;
  at: string;
  action: string;
  actor: string;
  ipHash: string;
  detail?: string;
}

const AUDIT_FILE = path.resolve(process.cwd(), 'data', 'admin-audit.json');
const MAX_EVENTS = 500;

function hashIp(ip: string): string {
  return crypto.createHash('sha256').update(`orbita-local:${ip}`).digest('hex').slice(0, 16);
}

export function recordAdminAudit(
  req: Request,
  action: string,
  actor = 'admin',
  detail?: string
): void {
  try {
    const ip = req.ip || req.socket.remoteAddress || 'local';
    let events: AdminAuditEvent[] = [];
    if (fs.existsSync(AUDIT_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(AUDIT_FILE, 'utf8')) as { events?: AdminAuditEvent[] };
      if (Array.isArray(parsed.events)) events = parsed.events;
    }
    events.unshift({
      id: `aud_${crypto.randomBytes(8).toString('hex')}`,
      at: new Date().toISOString(),
      action,
      actor,
      ipHash: hashIp(ip),
      detail: detail?.slice(0, 300),
    });
    events = events.slice(0, MAX_EVENTS);
    fs.mkdirSync(path.dirname(AUDIT_FILE), { recursive: true });
    fs.writeFileSync(AUDIT_FILE, JSON.stringify({ events }, null, 2), 'utf8');
  } catch {
    // La auditoría no debe romper la operación administrativa.
  }
}

export function listAdminAudit(limit = 100): AdminAuditEvent[] {
  try {
    if (!fs.existsSync(AUDIT_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(AUDIT_FILE, 'utf8')) as { events?: AdminAuditEvent[] };
    return (parsed.events ?? []).slice(0, limit);
  } catch {
    return [];
  }
}

/** Oculta detalles crudos de proveedores en respuestas al cliente. */
export function safeProviderMessage(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  if (/api key|authorization|bearer|token|secret|password/i.test(raw)) return fallback;
  if (raw.length > 240) return fallback;
  return raw || fallback;
}
