import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Usuarios locales de Órbita.
 *
 * Las cuentas obligatorias viven únicamente en data/local-users.json:
 * el correo se guarda normalizado y la contraseña como hash scrypt con sal
 * aleatoria. No hay Firebase, Google ni llamadas externas.
 */
export interface LocalUserRecord {
  uid: string;
  email: string;
  displayName: string;
  passwordHash: string;
  createdAt: string;
  lastLoginAt: string | null;
}

interface LocalUserStore {
  users: LocalUserRecord[];
}

const USERS_FILE = path.resolve(process.cwd(), 'data', 'local-users.json');
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 días
const localSessions = new Map<string, { uid: string; expiresAt: number }>();

let storeCache: LocalUserStore | null = null;

function ensureStore(): LocalUserStore {
  if (storeCache) return storeCache;
  try {
    if (fs.existsSync(USERS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8')) as Partial<LocalUserStore>;
      if (parsed && Array.isArray(parsed.users)) {
        storeCache = { users: parsed.users as LocalUserRecord[] };
        return storeCache;
      }
    }
  } catch {
    // Archivo corrupto: se empieza con un almacén vacío en memoria.
  }
  storeCache = { users: [] };
  return storeCache;
}

function persistStore(): void {
  if (!storeCache) return;
  try {
    fs.mkdirSync(path.dirname(USERS_FILE), { recursive: true });
    fs.writeFileSync(USERS_FILE, JSON.stringify(storeCache, null, 2), 'utf8');
  } catch {
    // En contenedores de solo lectura las cuentas quedan en memoria.
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase().slice(0, 200);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface PublicLocalUser {
  uid: string;
  email: string;
  displayName: string;
  createdAt: string;
  lastLoginAt: string | null;
}

function toPublic(user: LocalUserRecord): PublicLocalUser {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

export type LocalAuthResult =
  | { ok: true; user: PublicLocalUser; token: string; expiresInMs: number }
  | { ok: false; status: number; error: string };

function createSession(uid: string): { token: string; expiresInMs: number } {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  localSessions.set(token, { uid, expiresAt });
  return { token, expiresInMs: SESSION_TTL_MS };
}

export function registerLocalUser(input: {
  email: string;
  password: string;
  displayName?: string;
}): LocalAuthResult {
  const email = normalizeEmail(input.email);
  const password = typeof input.password === 'string' ? input.password : '';
  if (!isValidEmail(email)) {
    return { ok: false, status: 400, error: 'Escribe un correo electrónico válido.' };
  }
  if (password.length < 8) {
    return { ok: false, status: 400, error: 'La contraseña debe tener al menos 8 caracteres.' };
  }

  const store = ensureStore();
  if (store.users.some((u) => u.email === email)) {
    return { ok: false, status: 409, error: 'Ya existe una cuenta local con este correo. Inicia sesión.' };
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const now = new Date().toISOString();
  const displayName =
    input.displayName?.trim().slice(0, 120) || email.split('@')[0] || 'Usuario local';
  const user: LocalUserRecord = {
    uid: `usr_${crypto.randomBytes(12).toString('hex')}`,
    email,
    displayName,
    passwordHash: `${salt}:${hashPassword(password, salt)}`,
    createdAt: now,
    lastLoginAt: now,
  };
  store.users.push(user);
  persistStore();

  const session = createSession(user.uid);
  return { ok: true, user: toPublic(user), ...session };
}

export function loginLocalUser(emailInput: string, password: string): LocalAuthResult {
  const email = normalizeEmail(emailInput);
  const store = ensureStore();
  const user = store.users.find((u) => u.email === email);
  if (!user || typeof password !== 'string' || password.length === 0) {
    return { ok: false, status: 401, error: 'Correo o contraseña incorrectos.' };
  }
  const [salt, expectedHash] = user.passwordHash.split(':');
  if (!salt || !expectedHash) {
    return { ok: false, status: 401, error: 'Correo o contraseña incorrectos.' };
  }
  const actualHash = hashPassword(password, salt);
  if (!safeEqualHex(actualHash, expectedHash)) {
    return { ok: false, status: 401, error: 'Correo o contraseña incorrectos.' };
  }
  user.lastLoginAt = new Date().toISOString();
  persistStore();
  const session = createSession(user.uid);
  return { ok: true, user: toPublic(user), ...session };
}

export function getUserByToken(token: string | null | undefined): PublicLocalUser | null {
  if (!token) return null;
  const session = localSessions.get(token);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    localSessions.delete(token);
    return null;
  }
  const user = ensureStore().users.find((u) => u.uid === session.uid);
  return user ? toPublic(user) : null;
}

export function revokeUserSession(token: string | null | undefined): void {
  if (token) localSessions.delete(token);
}

/** Directorio público de cuentas registradas (nunca incluye el hash). */
export function listLocalUsers(): PublicLocalUser[] {
  return ensureStore().users.map(toPublic);
}

/**
 * Elimina una cuenta registrada y revoca todas sus sesiones activas.
 * No toca el registro de uso/cuotas (eso se gestiona por separado en admin).
 */
export function deleteLocalUser(uid: string): boolean {
  const store = ensureStore();
  const index = store.users.findIndex((u) => u.uid === uid);
  if (index === -1) return false;
  store.users.splice(index, 1);
  for (const [token, session] of localSessions) {
    if (session.uid === uid) localSessions.delete(token);
  }
  persistStore();
  return true;
}

export function resetLocalUserPassword(uid: string, newPassword: string): boolean {
  if (typeof newPassword !== 'string' || newPassword.length < 8) return false;
  const store = ensureStore();
  const user = store.users.find((u) => u.uid === uid);
  if (!user) return false;
  const salt = crypto.randomBytes(16).toString('hex');
  user.passwordHash = `${salt}:${hashPassword(newPassword, salt)}`;
  // Revoca sesiones previas para que el cambio sea efectivo.
  for (const [token, session] of localSessions) {
    if (session.uid === uid) localSessions.delete(token);
  }
  persistStore();
  return true;
}

export function createPasswordResetToken(uid: string): string | null {
  const user = ensureStore().users.find((u) => u.uid === uid);
  if (!user) return null;
  const token = crypto.randomBytes(24).toString('hex');
  // Reutilizamos el mapa de sesiones con un token corto de 15 minutos.
  localSessions.set(`reset:${token}`, { uid, expiresAt: Date.now() + 15 * 60 * 1000 });
  return token;
}

export function consumePasswordResetToken(token: string, newPassword: string): boolean {
  const key = `reset:${token}`;
  const session = localSessions.get(key);
  if (!session || session.expiresAt <= Date.now()) return false;
  const ok = resetLocalUserPassword(session.uid, newPassword);
  localSessions.delete(key);
  return ok;
}

export function extractUserToken(req: {
  headers: Record<string, string | string[] | undefined>;
}): string | null {
  const auth = req.headers.authorization;
  const value = Array.isArray(auth) ? auth[0] : auth;
  if (value?.startsWith('Bearer ')) return value.slice('Bearer '.length).trim();
  const headerToken = req.headers['x-user-token'];
  const alt = Array.isArray(headerToken) ? headerToken[0] : headerToken;
  return alt?.trim() || null;
}
