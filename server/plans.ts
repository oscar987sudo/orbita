import fs from 'node:fs';
import path from 'node:path';
import type { ModelId, PlanId, ServerUsageSnapshot } from '../src/types.ts';

export interface PlanDefinition {
  id: PlanId;
  name: string;
  tagline: string;
  priceCop: number;
  recommended?: boolean;
  flashLiteLimit: number;
  flashLimit: number;
  carbonLimit: number;
  defaultModel: ModelId;
  allowedModels: ModelId[];
  foldersLimit: number | null; // null = ilimitadas
  maxStepsPerTask: number;
  maxFileSizeBytes: number;
  maxOutputTokensHint: number;
  features: {
    webSearch: boolean;
    codeVersions: boolean;
    voiceFeatures: boolean;
  };
  highlights: string[];
}

export const COP_PER_USD = Number(process.env.COP_PER_USD ?? 4150);

/**
 * Modelos de código abierto disponibles en todos los planes.
 * No consumen las cuotas mensuales de Gemini (aunque el proveedor pueda requerir su propia clave).
 */
const OPEN_MODELS: ModelId[] = [
  'pollinations:openai-fast',
  'pollinations:gpt-oss-20b',
  'pollinations:deepseek/deepseek-v4.1-flash-1017',
  'pollinations:meta/llama-4-maverick',
  'pollinations:mistralai/mistral-large-4',
  'pollinations:community/AkshayCoder48/qwen3-coder-480b',
  'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free',
  'openrouter:nvidia/nemotron-3.5-lightning:free',
  'openrouter:google/gemma-4-31b-it:free',
];

/**
 * GLM queda reservado para planes de pago aunque el proveedor upstream tenga
 * variantes gratuitas: es la capa premium de agentes de Órbita.
 */
export const PREMIUM_OPEN_MODELS: ModelId[] = [
  'openrouter:z-ai/glm-5.3:free',
  'pollinations:z-ai/glm-5.3-flash',
];

/**
 * Valores base de precios, límites y modelos de Órbita (en COP).
 * La configuración efectiva vive en PLANS_CONFIG y puede ser ajustada por admin
 * mediante data/plan-overrides.json sin perder estos valores de fábrica.
 */
const BASE_PLANS_CONFIG: Record<PlanId, PlanDefinition> = {
  gratis: {
    id: 'gratis',
    name: 'Gratis',
    tagline: 'Para explorar Órbita y organizar tus ideas diarias.',
    priceCop: 0,
    flashLiteLimit: 30,
    flashLimit: 0,
    carbonLimit: 0,
    defaultModel: 'gemini-3.5-flash-lite',
    allowedModels: ['gemini-3.5-flash-lite', ...OPEN_MODELS],
    foldersLimit: 3,
    maxStepsPerTask: 4,
    maxFileSizeBytes: 512 * 1024, // 512 KB
    maxOutputTokensHint: 1400,
    features: {
      webSearch: false,
      codeVersions: false,
      voiceFeatures: false,
    },
    highlights: [
      '30 solicitudes mensuales con Gemini 3.5 Flash-Lite',
      'Modelos abiertos gratuitos (Nemotron, DeepSeek, Qwen) sin consumir cuota',
      'Hasta 3 carpetas y subcarpetas',
      'Chat de ayuda y agente de código con streaming',
      'Vista previa aislada de HTML/CSS/JS y descarga ZIP',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    tagline: 'Para creadores, estudiantes y negocios en crecimiento.',
    priceCop: 59900,
    recommended: true,
    flashLiteLimit: 0,
    flashLimit: 400,
    carbonLimit: 0,
    defaultModel: 'gemini-3.8-flash',
    allowedModels: [
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
      'gemini-helium',
      ...OPEN_MODELS,
      ...PREMIUM_OPEN_MODELS,
    ],
    foldersLimit: null,
    maxStepsPerTask: 6,
    maxFileSizeBytes: 4 * 1024 * 1024, // 4 MB
    maxOutputTokensHint: 3200,
    features: {
      webSearch: true,
      codeVersions: true,
      voiceFeatures: false,
    },
    highlights: [
      '400 solicitudes mensuales con Gemini 3.8 Flash',
      'Modelos premium GLM 5.3 y GLM 5.3 Flash con contexto de 1M',
      'Carpetas y subcarpetas ilimitadas',
      'Búsqueda web con fuentes verificadas',
      'Historial de versiones y comparación (diff) de código',
      'Archivos adjuntos hasta 4 MB',
    ],
  },
  ultra: {
    id: 'ultra',
    name: 'Ultra',
    tagline: 'Máxima capacidad para equipos técnicos y análisis profundo.',
    priceCop: 149900,
    flashLiteLimit: 0,
    flashLimit: 800,
    carbonLimit: 150,
    defaultModel: 'gemini-3.8-flash',
    allowedModels: [
      'gemini-3.8-flash',
      'gemini-4-carbon',
      'gemini-3.5-flash-lite',
      'gemini-helium',
      'gemini-4-hydrogen',
      ...OPEN_MODELS,
      ...PREMIUM_OPEN_MODELS,
    ],
    foldersLimit: null,
    maxStepsPerTask: 8,
    maxFileSizeBytes: 10 * 1024 * 1024, // 10 MB
    maxOutputTokensHint: 6000,
    features: {
      webSearch: true,
      codeVersions: true,
      voiceFeatures: true,
    },
    highlights: [
      '800 solicitudes con Gemini 3.8 Flash al mes',
      '150 solicitudes con Gemini 4 Carbon (razonamiento profundo)',
      'Dictado por voz y lectura en voz alta',
      'Archivos más grandes (hasta 10 MB)',
      'Todo lo incluido en Pro',
    ],
  },
};

export type EditablePlanFields = Pick<
  PlanDefinition,
  | 'priceCop'
  | 'flashLiteLimit'
  | 'flashLimit'
  | 'carbonLimit'
  | 'foldersLimit'
  | 'maxStepsPerTask'
  | 'maxFileSizeBytes'
  | 'maxOutputTokensHint'
>;

const PLAN_OVERRIDES_FILE = path.resolve(process.cwd(), 'data', 'plan-overrides.json');

function loadPlanOverrides(): Partial<Record<PlanId, Partial<EditablePlanFields>>> {
  try {
    if (fs.existsSync(PLAN_OVERRIDES_FILE)) {
      const raw = JSON.parse(fs.readFileSync(PLAN_OVERRIDES_FILE, 'utf8')) as Partial<
        Record<PlanId, Partial<EditablePlanFields>>
      >;
      if (raw && typeof raw === 'object') return raw;
    }
  } catch {
    // Si el archivo está corrupto se usan los valores base.
  }
  return {};
}

let planOverrides = loadPlanOverrides();

function persistPlanOverrides(): void {
  try {
    fs.mkdirSync(path.dirname(PLAN_OVERRIDES_FILE), { recursive: true });
    fs.writeFileSync(PLAN_OVERRIDES_FILE, JSON.stringify(planOverrides, null, 2), 'utf8');
  } catch {
    // En contenedores de solo lectura los cambios de admin quedan en memoria.
  }
}

function cloneBasePlans(): Record<PlanId, PlanDefinition> {
  return {
    gratis: { ...BASE_PLANS_CONFIG.gratis, allowedModels: [...BASE_PLANS_CONFIG.gratis.allowedModels], features: { ...BASE_PLANS_CONFIG.gratis.features }, highlights: [...BASE_PLANS_CONFIG.gratis.highlights] },
    pro: { ...BASE_PLANS_CONFIG.pro, allowedModels: [...BASE_PLANS_CONFIG.pro.allowedModels], features: { ...BASE_PLANS_CONFIG.pro.features }, highlights: [...BASE_PLANS_CONFIG.pro.highlights] },
    ultra: { ...BASE_PLANS_CONFIG.ultra, allowedModels: [...BASE_PLANS_CONFIG.ultra.allowedModels], features: { ...BASE_PLANS_CONFIG.ultra.features }, highlights: [...BASE_PLANS_CONFIG.ultra.highlights] },
  };
}

/** Configuración efectiva de planes; el panel /admin puede mutarla en caliente. */
export const PLANS_CONFIG: Record<PlanId, PlanDefinition> = cloneBasePlans();

function applyPlanOverridesToRuntime(): void {
  for (const planId of ['gratis', 'pro', 'ultra'] as PlanId[]) {
    const overrides = planOverrides[planId];
    if (overrides) Object.assign(PLANS_CONFIG[planId], overrides);
  }
}
applyPlanOverridesToRuntime();

export function updatePlanConfig(
  planId: PlanId,
  patch: Partial<EditablePlanFields>
): PlanDefinition {
  const current = PLANS_CONFIG[planId] ?? BASE_PLANS_CONFIG[planId];
  Object.assign(current, patch);
  planOverrides = {
    ...planOverrides,
    [planId]: { ...(planOverrides[planId] ?? {}), ...patch },
  };
  persistPlanOverrides();
  return current;
}

export function resetPlanConfig(planId: PlanId): PlanDefinition {
  const base = BASE_PLANS_CONFIG[planId];
  PLANS_CONFIG[planId] = {
    ...base,
    allowedModels: [...base.allowedModels],
    features: { ...base.features },
    highlights: [...base.highlights],
  };
  const nextOverrides = { ...planOverrides };
  delete nextOverrides[planId];
  planOverrides = nextOverrides;
  persistPlanOverrides();
  return PLANS_CONFIG[planId];
}

export function isModelAllowedForPlan(planId: PlanId, modelId: string): boolean {
  const plan = PLANS_CONFIG[planId] ?? PLANS_CONFIG.gratis;
  return (plan.allowedModels as string[]).includes(modelId);
}

export function getRequiredPlanForModel(modelId: string): PlanId | null {
  if ((PREMIUM_OPEN_MODELS as string[]).includes(modelId)) return 'pro';
  if (modelId === 'gemini-3.8-flash' || modelId === 'gemini-helium') return 'pro';
  if (
    modelId === 'gemini-4-carbon' ||
    modelId === 'gemini-4-hydrogen'
  ) {
    return 'ultra';
  }
  return null;
}

export interface ModelPlanGate {
  allowed: boolean;
  requiredPlan: PlanId | null;
}

export function evaluateModelPlanGate(planId: PlanId, modelId: string): ModelPlanGate {
  if (isModelAllowedForPlan(planId, modelId)) return { allowed: true, requiredPlan: null };
  return { allowed: false, requiredPlan: getRequiredPlanForModel(modelId) ?? 'pro' };
}

export interface ModelPricingUsd {
  inputPer1M: number;
  outputPer1M: number;
  requiresPaidKey: boolean;
}

/**
 * Tarifas oficiales por 1M tokens en USD (fuente: documentación Gemini API).
 * Gemini 3.8 Flash cambia automáticamente de tarifa introductoria a estándar el 1 ene 2027.
 */
export function getActiveModelPricing(modelId: string, now = new Date()): ModelPricingUsd {
  if (modelId === 'gemini-4-carbon') {
    return { inputPer1M: 4.0, outputPer1M: 20.0, requiresPaidKey: true };
  }
  if (modelId === 'gemini-3.8-flash') {
    const isStandard = now.getTime() >= Date.UTC(2027, 0, 1);
    return isStandard
      ? { inputPer1M: 1.5, outputPer1M: 7.5, requiresPaidKey: false }
      : { inputPer1M: 0.75, outputPer1M: 3.75, requiresPaidKey: false };
  }
  if (modelId === 'gemini-3.5-flash-lite') {
    return { inputPer1M: 0.3, outputPer1M: 2.5, requiresPaidKey: false };
  }
  if (modelId === 'gemini-helium' || modelId === 'gemini-4-hydrogen') {
    return { inputPer1M: 0.75, outputPer1M: 3.75, requiresPaidKey: false };
  }
  return { inputPer1M: 0, outputPer1M: 0, requiresPaidKey: false };
}

export function estimateCostUsd(modelId: string, tokensIn: number, tokensOut: number): number {
  const rate = getActiveModelPricing(modelId);
  return (tokensIn / 1_000_000) * rate.inputPer1M + (tokensOut / 1_000_000) * rate.outputPer1M;
}

export type AccountStatus =
  | 'activa'
  | 'prueba'
  | 'pendiente'
  | 'vencida'
  | 'cancelada'
  | 'suspendida';

export interface StoredAccount {
  userId: string;
  planId: PlanId;
  status: AccountStatus;
  periodStart: string;
  periodEnd: string;
  flashLiteUsed: number;
  flashUsed: number;
  carbonUsed: number;
  tokensIn: number;
  tokensOut: number;
  estimatedCostUsd: number;
  // Identidad Firebase opcional, capturada cuando el cliente envía su ID token.
  uid?: string;
  email?: string;
  displayName?: string;
  emailVerified?: boolean;
  authProvider?: string;
  firstSeenAt?: string;
  lastSeenAt?: string;
  lastModelId?: string;
  adminNote?: string;
}

const USAGE_FILE = path.resolve(process.cwd(), 'data', 'server-usage.json');
let usageCache: Record<string, StoredAccount> | null = null;

function ensureStore(): Record<string, StoredAccount> {
  if (usageCache) return usageCache;
  try {
    if (fs.existsSync(USAGE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(USAGE_FILE, 'utf8')) as Record<string, StoredAccount>;
      if (raw && typeof raw === 'object') {
        usageCache = raw;
        return usageCache;
      }
    }
  } catch {
    // fallback to clean memory map
  }
  usageCache = {};
  return usageCache;
}

function persistStore(): void {
  if (!usageCache) return;
  try {
    fs.mkdirSync(path.dirname(USAGE_FILE), { recursive: true });
    fs.writeFileSync(USAGE_FILE, JSON.stringify(usageCache, null, 2), 'utf8');
  } catch {
    // non-fatal on read-only containers
  }
}

function getMonthBounds(now = new Date()): { start: string; end: string } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start: start.toISOString(), end: end.toISOString() };
}

export function getOrCreateAccount(userId: string): StoredAccount {
  const store = ensureStore();
  const now = new Date();
  const bounds = getMonthBounds(now);
  const existing = store[userId];
  if (!existing) {
    store[userId] = {
      userId,
      planId: 'gratis',
      status: 'activa',
      periodStart: bounds.start,
      periodEnd: bounds.end,
      flashLiteUsed: 0,
      flashUsed: 0,
      carbonUsed: 0,
      tokensIn: 0,
      tokensOut: 0,
      estimatedCostUsd: 0,
      firstSeenAt: now.toISOString(),
      lastSeenAt: now.toISOString(),
    };
    persistStore();
    return store[userId];
  }
  // Reset counters cleanly on new billing cycle
  if (now.toISOString() >= existing.periodEnd) {
    existing.periodStart = bounds.start;
    existing.periodEnd = bounds.end;
    existing.flashLiteUsed = 0;
    existing.flashUsed = 0;
    existing.carbonUsed = 0;
    existing.tokensIn = 0;
    existing.tokensOut = 0;
    existing.estimatedCostUsd = 0;
    persistStore();
  }
  return existing;
}

export function buildUsageSnapshot(userId: string): ServerUsageSnapshot {
  const acc = getOrCreateAccount(userId);
  const plan = PLANS_CONFIG[acc.planId] ?? PLANS_CONFIG.gratis;

  const usedTotal = acc.flashLiteUsed + acc.flashUsed + acc.carbonUsed;
  const limitTotal = plan.flashLiteLimit + plan.flashLimit + plan.carbonLimit;
  const ratio = limitTotal > 0 ? usedTotal / limitTotal : 0;

  return {
    planId: plan.id,
    status: acc.status,
    periodStart: acc.periodStart,
    periodEnd: acc.periodEnd,
    flashLiteUsed: acc.flashLiteUsed,
    flashLiteLimit: plan.flashLiteLimit,
    flashUsed: acc.flashUsed,
    flashLimit: plan.flashLimit,
    carbonUsed: acc.carbonUsed,
    carbonLimit: plan.carbonLimit,
    tokensIn: acc.tokensIn,
    tokensOut: acc.tokensOut,
    estimatedCostUsd: Math.round(acc.estimatedCostUsd * 10000) / 10000,
    estimatedCostCop: Math.round(acc.estimatedCostUsd * COP_PER_USD),
    warning80: ratio >= 0.8,
    limitReached: usedTotal >= limitTotal && limitTotal > 0,
    foldersLimit: plan.foldersLimit,
  };
}

export function checkQuotaBeforeRun(
  userId: string,
  requestedModel: ModelId
): { allowed: boolean; reason?: string; warning80: boolean; snapshot: ServerUsageSnapshot } {
  const acc = getOrCreateAccount(userId);
  const plan = PLANS_CONFIG[acc.planId] ?? PLANS_CONFIG.gratis;
  const snapshot = buildUsageSnapshot(userId);

  // Los modelos abiertos (Pollinations / OpenRouter) no consumen la cuota de Gemini
  if (requestedModel.startsWith('pollinations:') || requestedModel.startsWith('openrouter:')) {
    return { allowed: true, warning80: snapshot.warning80, snapshot };
  }

  if (requestedModel === 'gemini-4-carbon') {
    if (plan.carbonLimit <= 0) {
      return {
        allowed: false,
        reason: 'Gemini 4 Carbon está incluido únicamente en el plan Ultra.',
        warning80: snapshot.warning80,
        snapshot,
      };
    }
    if (acc.carbonUsed >= plan.carbonLimit) {
      return {
        allowed: false,
        reason: `Alcanzaste el límite mensual de ${plan.carbonLimit} solicitudes con Gemini 4 Carbon.`,
        warning80: true,
        snapshot,
      };
    }
    return { allowed: true, warning80: acc.carbonUsed / plan.carbonLimit >= 0.8, snapshot };
  }

  if (plan.id === 'gratis') {
    if (acc.flashLiteUsed >= plan.flashLiteLimit) {
      return {
        allowed: false,
        reason:
          'Alcanzaste las 30 solicitudes mensuales del plan Gratis. Tus datos guardados siguen disponibles; actualiza a Pro o Ultra para continuar usando la IA.',
        warning80: true,
        snapshot,
      };
    }
    return {
      allowed: true,
      warning80: acc.flashLiteUsed / plan.flashLiteLimit >= 0.8,
      snapshot,
    };
  }

  if (acc.flashUsed >= plan.flashLimit) {
    return {
      allowed: false,
      reason: `Alcanzaste las ${plan.flashLimit} solicitudes mensuales del plan ${plan.name}. Tus datos locales siguen intactos.`,
      warning80: true,
      snapshot,
    };
  }

  return {
    allowed: true,
    warning80: acc.flashUsed / plan.flashLimit >= 0.8,
    snapshot,
  };
}

export function recordServerUsage(
  userId: string,
  modelId: string,
  tokensIn: number,
  tokensOut: number
): ServerUsageSnapshot {
  const acc = getOrCreateAccount(userId);
  if (!modelId.startsWith('pollinations:') && !modelId.startsWith('openrouter:')) {
    if (modelId === 'gemini-4-carbon') {
      acc.carbonUsed += 1;
    } else if (acc.planId === 'gratis') {
      acc.flashLiteUsed += 1;
    } else {
      acc.flashUsed += 1;
    }
  }
  acc.tokensIn += Math.max(0, Math.round(tokensIn));
  acc.tokensOut += Math.max(0, Math.round(tokensOut));
  acc.estimatedCostUsd += estimateCostUsd(modelId, tokensIn, tokensOut);
  acc.lastModelId = modelId;
  acc.lastSeenAt = new Date().toISOString();
  persistStore();
  return buildUsageSnapshot(userId);
}

export interface AccountIdentityInput {
  uid?: string;
  email?: string;
  displayName?: string;
  emailVerified?: boolean;
  authProvider?: string;
}

/**
 * Vincula el registro de cuotas con la identidad de Firebase verificada por el
 * servidor. Solo se llama después de validar el ID token; nunca con datos del body.
 */
export function recordAccountIdentity(userId: string, identity: AccountIdentityInput): StoredAccount {
  const acc = getOrCreateAccount(userId);
  const nowIso = new Date().toISOString();
  acc.lastSeenAt = nowIso;
  if (!acc.firstSeenAt) acc.firstSeenAt = nowIso;
  if (identity.uid) acc.uid = identity.uid.slice(0, 128);
  if (identity.email) acc.email = identity.email.trim().toLowerCase().slice(0, 200);
  if (identity.displayName !== undefined) {
    acc.displayName = identity.displayName?.trim().slice(0, 120) || acc.displayName;
  }
  if (identity.emailVerified !== undefined) acc.emailVerified = identity.emailVerified;
  if (identity.authProvider) acc.authProvider = identity.authProvider.slice(0, 40);
  persistStore();
  return acc;
}

export function listAccounts(): StoredAccount[] {
  const store = ensureStore();
  return Object.values(store).sort((a, b) => {
    const aTime = Date.parse(a.lastSeenAt ?? a.periodStart ?? '') || 0;
    const bTime = Date.parse(b.lastSeenAt ?? b.periodStart ?? '') || 0;
    if (bTime !== aTime) return bTime - aTime;
    return a.userId.localeCompare(b.userId);
  });
}

export interface AdminAccountPatch {
  planId?: PlanId;
  status?: AccountStatus;
  adminNote?: string;
}

export function updateAccountAdmin(userId: string, patch: AdminAccountPatch): StoredAccount {
  const acc = getOrCreateAccount(userId);
  if (patch.planId) acc.planId = patch.planId;
  if (patch.status) acc.status = patch.status;
  if (patch.adminNote !== undefined) acc.adminNote = patch.adminNote.slice(0, 500);
  persistStore();
  return acc;
}

export function resetAccountUsage(userId: string): StoredAccount {
  const acc = getOrCreateAccount(userId);
  acc.flashLiteUsed = 0;
  acc.flashUsed = 0;
  acc.carbonUsed = 0;
  acc.tokensIn = 0;
  acc.tokensOut = 0;
  acc.estimatedCostUsd = 0;
  persistStore();
  return acc;
}

export function deleteAccountRecord(userId: string): boolean {
  const store = ensureStore();
  if (!store[userId]) return false;
  delete store[userId];
  persistStore();
  return true;
}
