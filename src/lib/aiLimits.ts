import type { ModelId, PlanId } from '../types';

/**
 * Límites de producto para modelos abiertos. El servidor sigue siendo la
 * autoridad definitiva; estos valores alimentan avisos y contadores locales.
 * Los modelos Gemini se rigen por las cuotas de PLANS_CONFIG.
 */
export interface AiProductLimit {
  dailyMessages: number | null;
  monthlyMessages: number | null;
  maxAgentSteps: number;
  allowAgent: boolean;
  allowFiles: boolean;
  allowWeb: boolean;
}

export const AI_PRODUCT_LIMITS: Record<PlanId, AiProductLimit> = {
  gratis: {
    dailyMessages: 25,
    monthlyMessages: 300,
    maxAgentSteps: 4,
    allowAgent: true,
    allowFiles: true,
    allowWeb: false,
  },
  pro: {
    dailyMessages: 250,
    monthlyMessages: 4_000,
    maxAgentSteps: 8,
    allowAgent: true,
    allowFiles: true,
    allowWeb: true,
  },
  ultra: {
    dailyMessages: null,
    monthlyMessages: 15_000,
    maxAgentSteps: 14,
    allowAgent: true,
    allowFiles: true,
    allowWeb: true,
  },
};

export const GUEST_AI_LIMIT = 5;

export function isOpenAiModel(modelId: ModelId | string): boolean {
  return modelId.startsWith('openrouter:') || modelId.startsWith('pollinations:');
}

export function getAiProductLimit(planId: PlanId | undefined | null): AiProductLimit {
  return AI_PRODUCT_LIMITS[planId ?? 'gratis'] ?? AI_PRODUCT_LIMITS.gratis;
}

export function dayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function monthKey(date = new Date()): string {
  return date.toISOString().slice(0, 7);
}

export interface LocalAiUsage {
  day: string;
  month: string;
  dayCount: number;
  monthCount: number;
}

const STORAGE_KEY = 'orbita_ai_usage_v1';

export function readLocalAiUsage(): LocalAiUsage {
  const fallback: LocalAiUsage = {
    day: dayKey(),
    month: monthKey(),
    dayCount: 0,
    monthCount: 0,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<LocalAiUsage>;
    const today = dayKey();
    const month = monthKey();
    return {
      day: today,
      month,
      dayCount: parsed.day === today ? Number(parsed.dayCount ?? 0) || 0 : 0,
      monthCount: parsed.month === month ? Number(parsed.monthCount ?? 0) || 0 : 0,
    };
  } catch {
    return fallback;
  }
}

export function incrementLocalAiUsage(): LocalAiUsage {
  const current = readLocalAiUsage();
  const next = {
    ...current,
    dayCount: current.dayCount + 1,
    monthCount: current.monthCount + 1,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // almacenamiento no disponible
  }
  return next;
}

export function getLocalAiRemaining(planId: PlanId | undefined | null): {
  dailyRemaining: number | null;
  monthlyRemaining: number | null;
  dailyUsed: number;
  monthlyUsed: number;
} {
  const limit = getAiProductLimit(planId);
  const usage = readLocalAiUsage();
  return {
    dailyUsed: usage.dayCount,
    monthlyUsed: usage.monthCount,
    dailyRemaining:
      limit.dailyMessages === null ? null : Math.max(0, limit.dailyMessages - usage.dayCount),
    monthlyRemaining:
      limit.monthlyMessages === null
        ? null
        : Math.max(0, limit.monthlyMessages - usage.monthCount),
  };
}
