import type { ModelId, PlanId } from '../types';

export type ModelProvider = 'gemini' | 'pollinations' | 'openrouter';
export type ModelKeyName = 'POLLINATIONS_API_KEY' | 'OPENROUTER_API_KEY';

export interface ModelOption {
  id: ModelId;
  label: string;
  shortLabel: string;
  provider: ModelProvider;
  description: string;
  supportsTools: boolean;
  supportsThinking: boolean;
  openWeight: boolean;
  badge?: string;
  /** Variable de entorno del servidor necesaria para usar el modelo. */
  requiresKey?: ModelKeyName;
  contextLabel?: string;
  recommended?: boolean;
  /**
   * Plan mínimo de Órbita requerido para usar el modelo.
   * Si se omite, el modelo está disponible en todos los planes (sujeto a claves del servidor).
   * El servidor vuelve a validar este permiso en /api/agent/run.
   */
  requiredPlan?: PlanId;
}

export interface OpenProviderAvailability {
  pollinationsKey: boolean;
  openrouter: boolean;
}

export const AVAILABLE_MODELS: ModelOption[] = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    shortLabel: 'Flash-Lite',
    provider: 'gemini',
    description: 'Rápido y eficiente con soporte completo para herramientas (plan Gratis).',
    supportsTools: true,
    supportsThinking: true,
    openWeight: false,
    badge: 'Gratis',
    contextLabel: '1M contexto',
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    shortLabel: '3.8 Flash',
    provider: 'gemini',
    description: 'Mayor inteligencia para código, agentes y análisis (planes Pro y Ultra).',
    supportsTools: true,
    supportsThinking: true,
    openWeight: false,
    badge: 'Pro',
    requiredPlan: 'pro',
    contextLabel: '1M contexto',
    recommended: true,
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    shortLabel: 'Carbon',
    provider: 'gemini',
    description: 'Razonamiento profundo de máxima precisión (plan Ultra, requiere clave paga).',
    supportsTools: true,
    supportsThinking: true,
    openWeight: false,
    badge: 'Ultra',
    requiredPlan: 'ultra',
  },
  {
    id: 'gemini-helium',
    label: 'Gemini Helium',
    shortLabel: 'Helium',
    provider: 'gemini',
    description: 'Razonamiento equilibrado con herramientas (planes Pro y Ultra).',
    supportsTools: true,
    supportsThinking: true,
    openWeight: false,
    badge: 'Pro',
    requiredPlan: 'pro',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    shortLabel: 'Hydrogen',
    provider: 'gemini',
    description: 'Alternativa de capacidad amplia con herramientas (plan Ultra).',
    supportsTools: true,
    supportsThinking: true,
    openWeight: false,
    badge: 'Ultra',
    requiredPlan: 'ultra',
  },
  {
    id: 'pollinations:openai-fast',
    label: 'Nemotron 3.5 Lightning',
    shortLabel: 'Nemotron',
    provider: 'pollinations',
    description:
      'Modelo abierto de NVIDIA vía Pollinations. Gratis y sin clave; límite público de 1 respuesta cada 45 s. Ideal como respaldo inmediato.',
    supportsTools: false,
    supportsThinking: false,
    openWeight: true,
    badge: 'Gratis',
    contextLabel: '32K · sin clave',
  },
  {
    id: 'pollinations:gpt-oss-20b',
    label: 'GPT-OSS 20B (alias)',
    shortLabel: 'GPT-OSS 20B',
    provider: 'pollinations',
    description:
      'Alias abierto de Pollinations; hoy se atiende con Nemotron 3.5 Lightning. Gratis y sin clave.',
    supportsTools: false,
    supportsThinking: false,
    openWeight: true,
    badge: 'Gratis',
    contextLabel: '32K · sin clave',
  },
  {
    id: 'openrouter:z-ai/glm-5.3:free',
    label: 'GLM 5.3',
    shortLabel: 'GLM 5.3',
    provider: 'openrouter',
    description:
      'Modelo abierto premium de Z.ai con 1M de contexto, razonamiento y herramientas para leer y escribir archivos del proyecto. Disponible en los planes Pro y Ultra (el servidor necesita OPENROUTER_API_KEY).',
    supportsTools: true,
    supportsThinking: true,
    openWeight: true,
    badge: 'Pro',
    requiredPlan: 'pro',
    requiresKey: 'OPENROUTER_API_KEY',
    contextLabel: '1M contexto',
    recommended: true,
  },
  {
    id: 'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free',
    label: 'Nemotron 3 Ultra',
    shortLabel: 'Nemotron Ultra',
    provider: 'openrouter',
    description:
      'MoE abierto de NVIDIA (550B) para razonamiento y código exigente, con archivos del proyecto. Gratis con OPENROUTER_API_KEY.',
    supportsTools: true,
    supportsThinking: true,
    openWeight: true,
    badge: 'Gratis',
    requiresKey: 'OPENROUTER_API_KEY',
    contextLabel: '1M contexto',
  },
  {
    id: 'openrouter:nvidia/nemotron-3.5-lightning:free',
    label: 'Nemotron 3.5 Lightning (OpenRouter)',
    shortLabel: 'Lightning',
    provider: 'openrouter',
    description:
      'Variante rápida de Nemotron con 1M de contexto, razonamiento y archivos del proyecto vía OpenRouter. Gratis con OPENROUTER_API_KEY.',
    supportsTools: true,
    supportsThinking: true,
    openWeight: true,
    badge: 'Gratis',
    requiresKey: 'OPENROUTER_API_KEY',
    contextLabel: '1M contexto',
  },
  {
    id: 'openrouter:google/gemma-4-31b-it:free',
    label: 'Gemma 4 31B',
    shortLabel: 'Gemma 4',
    provider: 'openrouter',
    description:
      'Modelo abierto de Google con visión y 262K de contexto, ideal para código y análisis ligero. Gratis con OPENROUTER_API_KEY.',
    supportsTools: true,
    supportsThinking: false,
    openWeight: true,
    badge: 'Gratis',
    requiresKey: 'OPENROUTER_API_KEY',
    contextLabel: '262K contexto',
  },
  {
    id: 'pollinations:deepseek/deepseek-v4.1-flash-1017',
    label: 'DeepSeek V4.1 Flash',
    shortLabel: 'DeepSeek V4.1',
    provider: 'pollinations',
    description:
      'DeepSeek V4.1 Flash 1017: código, razonamiento y archivos con contexto real de 1M. Requiere POLLINATIONS_API_KEY.',
    supportsTools: true,
    supportsThinking: true,
    openWeight: true,
    badge: '1M',
    requiresKey: 'POLLINATIONS_API_KEY',
    contextLabel: '1M contexto',
    recommended: true,
  },
  {
    id: 'pollinations:meta/llama-4-maverick',
    label: 'Llama 4 Maverick',
    shortLabel: 'Llama 4',
    provider: 'pollinations',
    description:
      'Modelo Meta de contexto 1M, rápido para chats largos, código y herramientas de archivos. Gratis con POLLINATIONS_API_KEY.',
    supportsTools: true,
    supportsThinking: false,
    openWeight: true,
    badge: '1M',
    requiresKey: 'POLLINATIONS_API_KEY',
    contextLabel: '1M contexto',
    recommended: true,
  },
  {
    id: 'pollinations:mistralai/mistral-large-4',
    label: 'Mistral Large 4',
    shortLabel: 'Mistral L4',
    provider: 'pollinations',
    description:
      'Mistral Large 4 con 512K de contexto, razonamiento y function calling para proyectos largos. Gratis con POLLINATIONS_API_KEY.',
    supportsTools: true,
    supportsThinking: true,
    openWeight: true,
    badge: '512K',
    requiresKey: 'POLLINATIONS_API_KEY',
    contextLabel: '512K contexto',
  },
  {
    id: 'pollinations:z-ai/glm-5.3-flash',
    label: 'GLM 5.3 Flash',
    shortLabel: 'GLM 5.3 Flash',
    provider: 'pollinations',
    description:
      'Versión rápida de GLM 5.3 para código, archivos del proyecto y documentos largos. Modelo premium en planes Pro y Ultra; requiere POLLINATIONS_API_KEY.',
    supportsTools: true,
    supportsThinking: false,
    openWeight: true,
    badge: 'Pro',
    requiredPlan: 'pro',
    requiresKey: 'POLLINATIONS_API_KEY',
    contextLabel: '1M contexto',
  },
  {
    id: 'pollinations:community/AkshayCoder48/qwen3-coder-480b',
    label: 'Qwen3 Coder 480B',
    shortLabel: 'Qwen Coder',
    provider: 'pollinations',
    description:
      'Modelo abierto de Qwen para programar, editar archivos del proyecto y analizar imágenes o vídeo. Requiere POLLINATIONS_API_KEY.',
    supportsTools: true,
    supportsThinking: false,
    openWeight: true,
    badge: 'Abierto',
    requiresKey: 'POLLINATIONS_API_KEY',
    contextLabel: '262K contexto',
  },
];

// Los modelos clásicos sin clave se mantienen al final como respaldo ultra rápido.

export const DEFAULT_MODEL_ID: ModelId = 'gemini-3.5-flash-lite';

export function getModelOption(id?: string): ModelOption {
  return AVAILABLE_MODELS.find((m) => m.id === id) ?? AVAILABLE_MODELS[0];
}

export function isOpenModel(option: ModelOption): boolean {
  return option.provider !== 'gemini';
}

/**
 * Indica si un modelo se puede usar con la configuración actual del servidor.
 * Si la disponibilidad aún es desconocida (null) se permite intentar la llamada.
 */
export function isModelConfigured(
  option: ModelOption,
  availability?: OpenProviderAvailability | null
): boolean {
  if (!option.requiresKey) return true;
  if (!availability) return true;
  return option.requiresKey === 'POLLINATIONS_API_KEY'
    ? availability.pollinationsKey
    : availability.openrouter;
}

export function providerLabel(provider: ModelProvider): string {
  if (provider === 'openrouter') return 'OpenRouter';
  if (provider === 'pollinations') return 'Pollinations';
  return 'Gemini';
}

/** Orden de los planes para comparar acceso a modelos premium. */
export const PLAN_ACCESS_RANK: Record<PlanId, number> = {
  gratis: 0,
  pro: 1,
  ultra: 2,
};

/**
 * Indica si un modelo está bloqueado para el plan indicado por ser premium.
 * La validación definitiva siempre ocurre en el servidor.
 */
export function isModelLockedForPlan(
  model: ModelOption | ModelId | string,
  planId: PlanId | undefined | null
): boolean {
  const option =
    typeof model === 'string' ? AVAILABLE_MODELS.find((m) => m.id === model) ?? null : model;
  if (!option?.requiredPlan) return false;
  const currentRank = PLAN_ACCESS_RANK[planId ?? 'gratis'] ?? 0;
  const requiredRank = PLAN_ACCESS_RANK[option.requiredPlan] ?? 0;
  return currentRank < requiredRank;
}

/** Primer modelo utilizable por un plan (para reaccionar ante un downgrade). */
export function firstAllowedModelIdForPlan(planId: PlanId | undefined | null): ModelId {
  const fallback: ModelId = 'gemini-3.5-flash-lite';
  const found = AVAILABLE_MODELS.find((m) => !isModelLockedForPlan(m, planId));
  return found?.id ?? fallback;
}
