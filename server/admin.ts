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
  PLANS_CONFIG,
  deleteAccountRecord,
  listAccounts,
  resetAccountUsage,
  resetPlanConfig,
  updateAccountAdmin,
  updatePlanConfig,
  type AccountStatus,
  type EditablePlanFields,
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
    res.status(401).json({ error: 'Contraseña de administrador incorrecta.' });
    return;
  }
  const session = createAdminSession();
  res.json({
    ok: true,
    token: session.token,
    expiresInMs: session.expiresInMs,
    admin: { uid: 'local-admin', email: 'admin@orbita.local', displayName: 'Administrador local' },
  });
});

adminRouter.post('/logout', (req: Request, res: Response) => {
  revokeAdminSession(extractAdminToken(req));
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
  const accounts = listAccounts();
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
    stats: buildAdminStats(accounts),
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
  res.json({ ok: true, account });
});

adminRouter.post('/accounts/:userId/reset-usage', (req: AdminRequest, res: Response) => {
  const userId = String(req.params.userId ?? '');
  if (!userId || userId.length > 160) {
    res.status(400).json({ error: 'Identificador de cuenta inválido.' });
    return;
  }
  const account = resetAccountUsage(userId);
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
  res.json({ ok: true, plan });
});

adminRouter.post('/plans/:planId/reset', (req: AdminRequest, res: Response) => {
  const planId = String(req.params.planId ?? '') as PlanId;
  if (!PLAN_IDS.includes(planId)) {
    res.status(404).json({ error: 'Plan no encontrado.' });
    return;
  }
  const plan = resetPlanConfig(planId);
  res.json({ ok: true, plan });
});
