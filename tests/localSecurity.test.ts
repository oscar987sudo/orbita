import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Aísla los archivos JSON del servidor antes de importar los módulos.
const tempData = fs.mkdtempSync(path.join(os.tmpdir(), 'orbita-security-'));
process.chdir(tempData);
fs.mkdirSync(path.join(tempData, 'data'), { recursive: true });

const {
  registerLocalUser,
  loginLocalUser,
  getUserByToken,
  deleteLocalUser,
  resetLocalUserPassword,
} = await import('../server/localUsers.ts');
const { checkAuthRateLimit, recordAuthFailure, clearAuthFailures } = await import(
  '../server/security.ts'
);

test('usuarios locales: registra, hashea, autentica, resetea y elimina', () => {
  const email = `user_${crypto.randomBytes(4).toString('hex')}@local.test`;
  const registered = registerLocalUser({ email, password: 'contrasena-segura-123', displayName: 'Prueba' });
  assert.equal(registered.ok, true);
  if (!registered.ok) return;
  assert.equal(registered.user.email, email);
  assert.match(registered.token, /^[a-f0-9]{64}$/);
  assert.ok(getUserByToken(registered.token));

  const stored = JSON.parse(fs.readFileSync(path.join('data', 'local-users.json'), 'utf8')) as {
    users: Array<{ email: string; passwordHash: string }>;
  };
  const record = stored.users.find((u) => u.email === email);
  assert.ok(record);
  assert.match(record!.passwordHash, /^[a-f0-9]{32}:[a-f0-9]{128}$/);
  assert.ok(!record!.passwordHash.includes('contrasena-segura-123'));

  const badLogin = loginLocalUser(email, 'mala');
  assert.equal(badLogin.ok, false);
  const goodLogin = loginLocalUser(email, 'contrasena-segura-123');
  assert.equal(goodLogin.ok, true);
  if (!goodLogin.ok) return;

  assert.equal(resetLocalUserPassword(goodLogin.user.uid, 'nueva-clave-456'), true);
  assert.equal(getUserByToken(goodLogin.token), null);
  const oldPassword = loginLocalUser(email, 'contrasena-segura-123');
  assert.equal(oldPassword.ok, false);
  const newPassword = loginLocalUser(email, 'nueva-clave-456');
  assert.equal(newPassword.ok, true);
  if (!newPassword.ok) return;

  assert.equal(deleteLocalUser(newPassword.user.uid), true);
  assert.equal(getUserByToken(newPassword.token), null);
});

test('rate limit de auth bloquea después de 8 fallos en ventana', () => {
  const key = `test:${crypto.randomUUID()}`;
  assert.equal(checkAuthRateLimit(key).allowed, true);
  for (let i = 0; i < 8; i += 1) recordAuthFailure(key);
  const blocked = checkAuthRateLimit(key);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec > 0);
  clearAuthFailures(key);
  assert.equal(checkAuthRateLimit(key).allowed, true);
});
