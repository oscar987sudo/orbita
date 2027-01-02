import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  createAdminSession,
  extractAdminToken,
  isAdminPasswordConfigured,
  isValidAdminToken,
  revokeAdminSession,
  verifyAdminPassword,
} from './localAdmin.ts';
import {
  deleteLocalUser,
  listLocalUsers,
  resetLocalUserPassword,
} from './localUsers.ts';
import { listAdminAudit, recordAdminAudit } from './security.ts';
import {
  PLANS_CONFIG,
  deleteAccountRecord,
  listAccounts,
  resetAccountUsage,
  resetPlanConfig,
  updateAccountAdmin,
  updatePlanConfig,
  type AccountStatus,
  type EditablePlanFields,
  type StoredAccount,
} from './plans.ts';
import type { PlanId } from '../src/types.ts';

interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  isAdmin: true;
}

interface AdminRequest extends Request {
  adminUser?: AdminUser;
}

export const adminRouter = Router();

const accountPatchSchema = {
  parse(body: unknown): {
    planId?: PlanId;
    status?: AccountStatus;
    adminNote?: string;
  } {
    if (!body || typeof body !== 'object') return {};
    const b = body as Record<string, unknown>;
    const result: {
      planId?: PlanId;
      status?: AccountStatus;
      adminNote?: string;
    } = {};
    if (b.planId === 'gratis' || b.planId === 'pro' || b.planId === 'ultra') {
      result.planId = b.planId;
    }
    if (
      b.status === 'activa' ||
      b.status === 'prueba' ||
      b.status === 'pendiente' ||
      b.status === 'vencida' ||
      b.status === 'cancelada' ||
      b.status === 'suspendida'
    ) {
      result.status = b.status;
    }
    if (typeof b.adminNote === 'string') result.adminNote = b.adminNote.slice(0, 500);
    return result;
  },
};

const PLAN_IDS: PlanId[] = ['gratis', 'pro', 'ultra'];

function parsePlanPatch(body: unknown): Partial<EditablePlanFields> {
  if (!body || typeof body !== 'object') return {};
  const b = body as Record<string, unknown>;
  const patch: Partial<EditablePlanFields> = {};
  const intField = (key: keyof EditablePlanFields, min: number, max: number) => {
    const value = b[key as string];
    if (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max) {
      (patch as Record<string, number>)[key] = value;
    }
  };
  intField('priceCop', 0, 100_000_000);
  intField('flashLiteLimit', 0, 1_000_000);
  intField('flashLimit', 0, 1_000_000);
  intField('carbonLimit', 0, 1_000_000);
  intField('maxStepsPerTask', 1, 50);
  intField('maxFileSizeBytes', 1024, 100 * 1024 * 1024);
  intField('maxOutputTokensHint', 256, 100_000);
  if (b.foldersLimit === null) {
    patch.foldersLimit = null;
  } else if (
    typeof b.foldersLimit === 'number' &&
    Number.isInteger(b.foldersLimit) &&
    b.foldersLimit >= 0 &&
    b.foldersLimit <= 100_000
  ) {
    patch.foldersLimit = b.foldersLimit;
  }
  return patch;
}

function buildAdminStats(accounts: ReturnType<typeof listAccounts>) {
  const byPlan: Record<PlanId, number> = { gratis: 0, pro: 0, ultra: 0 };
  const byStatus: Record<AccountStatus, number> = {
    activa: 0,
    prueba: 0,
    pendiente: 0,
    vencida: 0,
    cancelada: 0,
    suspendida: 0,
  };
  let monthlyRequests = 0;
  let tokensIn = 0;
  let tokensOut = 0;
  let estimatedCostUsd = 0;

  for (const account of accounts) {
    byPlan[account.planId] += 1;
    byStatus[account.status] += 1;
    monthlyRequests += account.flashLiteUsed + account.flashUsed + account.carbonUsed;
    tokensIn += account.tokensIn;
    tokensOut += account.tokensOut;
    estimatedCostUsd += account.estimatedCostUsd;
  }

  return {
    total: accounts.length,
    byPlan,
    byStatus,
    monthlyRequests,
    tokensIn,
    tokensOut,
    estimatedCostUsd: Math.round(estimatedCostUsd * 10000) / 10000,
  };
}

// Login público del panel local.
adminRouter.post('/login', (req: Request, res: Response) => {
  if (!isAdminPasswordConfigured()) {
    res.status(503).json({
      error:
        'ADMIN_PASSWORD no está configurada o es demasiado corta. Añádela al archivo .env del servidor (mínimo 8 caracteres).',
    });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!verifyAdminPassword(password)) {
    recordAdminAudit(req, 'admin.login.failed', 'admin', 'Contraseña incorrecta');
    res.status(401).json({ error: 'Contraseña de administrador incorrecta.' });
    return;
  }
  const session = createAdminSession();
  recordAdminAudit(req, 'admin.login.success', 'admin');
  res.json({
    ok: true,
    token: session.token,
    expiresInMs: session.expiresInMs,
    admin: { uid: 'local-admin', email: 'admin@orbita.local', displayName: 'Administrador local' },
  });
});

adminRouter.post('/logout', (req: Request, res: Response) => {
  recordAdminAudit(req, 'admin.logout', 'admin');
  revokeAdminSession(extractAdminToken(req));
  res.json({ ok: true });
});

adminRouter.get('/audit', (_req: AdminRequest, res: Response) => {
  res.json({ ok: true, events: listAdminAudit(200) });
});

adminRouter.post('/users/:uid/reset-password', (req: AdminRequest, res: Response) => {
  const uid = String(req.params.uid ?? '');
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!uid.startsWith('usr_')) {
    res.status(400).json({ error: 'UID de usuario inválido.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'La nueva contraseña debe tener al menos 8 caracteres.' });
    return;
  }
  const ok = resetLocalUserPassword(uid, password);
  if (!ok) {
    res.status(404).json({ error: 'Usuario no encontrado.' });
    return;
  }
  recordAdminAudit(req, 'user.password_reset', req.adminUser?.email ?? 'admin', uid);
  res.json({ ok: true });
});

// Todo lo demás requiere sesión admin local.
adminRouter.use((req: AdminRequest, res: Response, next: NextFunction) => {
  const token = extractAdminToken(req);
  if (!isValidAdminToken(token)) {
    res.status(401).json({ error: 'Sesión de administrador inválida o caducada.' });
    return;
  }
  req.adminUser = {
    uid: 'local-admin',
    email: 'admin@orbita.local',
    displayName: 'Administrador local',
    isAdmin: true,
  };
  next();
});

adminRouter.get('/overview', (_req: AdminRequest, res: Response) => {
  const users = listLocalUsers();
  const directory = new Map(users.map((u) => [u.uid, u]));
  const rawAccounts = listAccounts();

  // Las cuentas de usuarios registrados se clavean como `user:<uid>`; les
  // adjuntamos correo y nombre del directorio local para que el panel las muestre.
  const accounts: StoredAccount[] = rawAccounts.map((account) => {
    if (!account.userId.startsWith('user:')) return account;
    const uid = account.userId.slice('user:'.length);
    const user = directory.get(uid);
    if (!user) return account;
    return {
      ...account,
      uid: account.uid ?? user.uid,
      email: account.email ?? user.email,
      displayName: account.displayName ?? user.displayName,
      emailVerified: true,
      authProvider: account.authProvider ?? 'local',
    };
  });

  res.json({
    ok: true,
    admin: _req.adminUser
      ? {
          uid: _req.adminUser.uid,
          email: _req.adminUser.email,
          displayName: _req.adminUser.displayName,
        }
      : null,
    plans: PLANS_CONFIG,
    accounts,
    users,
    stats: buildAdminStats(rawAccounts),
  });
});

adminRouter.patch('/accounts/:userId', (req: AdminRequest, res: Response) => {
  const userId = String(req.params.userId ?? '');
  if (!userId || userId.length > 160) {
    res.status(400).json({ error: 'Identificador de cuenta inválido.' });
    return;
  }
  const patch = accountPatchSchema.parse(req.body);
  const account = updateAccountAdmin(userId, patch);
  recordAdminAudit(req, 'account.patch', req.adminUser?.email ?? 'admin', userId);
  res.json({ ok: true, account });
});

adminRouter.post('/accounts/:userId/reset-usage', (req: AdminRequest, res: Response) => {
  const userId = String(req.params.userId ?? '');
  if (!userId || userId.length > 160) {
    res.status(400).json({ error: 'Identificador de cuenta inválido.' });
    return;
  }
  const account = resetAccountUsage(userId);
  recordAdminAudit(req, 'account.reset_usage', req.adminUser?.email ?? 'admin', userId);
  res.json({ ok: true, account });
});

adminRouter.delete('/accounts/:userId', (req: AdminRequest, res: Response) => {
  const userId = String(req.params.userId ?? '');
  if (!userId || userId.length > 160) {
    res.status(400).json({ error: 'Identificador de cuenta inválido.' });
    return;
  }
  const removed = deleteAccountRecord(userId);
  if (!removed) {
    res.status(404).json({ error: 'La cuenta no existe en el registro de uso del servidor.' });
    return;
  }
  recordAdminAudit(req, 'account.delete_usage', req.adminUser?.email ?? 'admin', userId);
  res.json({ ok: true });
});

// Elimina el acceso (correo + contraseña) de una cuenta local registrada y
// también su registro de uso/cuotas. No borra datos del navegador de esa persona.
adminRouter.delete('/users/:uid', (req: AdminRequest, res: Response) => {
  const uid = String(req.params.uid ?? '');
  if (!/^usr_[a-f0-9]{6,64}$/.test(uid)) {
    res.status(400).json({ error: 'Identificador de usuario inválido.' });
    return;
  }
  const removed = deleteLocalUser(uid);
  if (!removed) {
    res.status(404).json({ error: 'No existe ninguna cuenta registrada con ese identificador.' });
    return;
  }
  deleteAccountRecord(`user:${uid}`);
  recordAdminAudit(req, 'user.delete', req.adminUser?.email ?? 'admin', uid);
  res.json({ ok: true });
});

adminRouter.put('/plans/:planId', (req: AdminRequest, res: Response) => {
  const planId = String(req.params.planId ?? '') as PlanId;
  if (!PLAN_IDS.includes(planId)) {
    res.status(404).json({ error: 'Plan no encontrado.' });
    return;
  }
  const patch = parsePlanPatch(req.body);
  if (Object.keys(patch).length === 0) {
    res.status(400).json({ error: 'No se envió ningún campo editable válido.' });
    return;
  }
  const plan = updatePlanConfig(planId, patch);
  recordAdminAudit(req, 'plan.update', req.adminUser?.email ?? 'admin', planId);
  res.json({ ok: true, plan });
});

adminRouter.post('/plans/:planId/reset', (req: AdminRequest, res: Response) => {
  const planId = String(req.params.planId ?? '') as PlanId;
  if (!PLAN_IDS.includes(planId)) {
    res.status(404).json({ error: 'Plan no encontrado.' });
    return;
  }
  const plan = resetPlanConfig(planId);
  recordAdminAudit(req, 'plan.reset', req.adminUser?.email ?? 'admin', planId);
  res.json({ ok: true, plan });
});
