import crypto from 'node:crypto';
import { z } from 'zod';
import type { CodeFileItem, ModelId } from '../src/types.ts';

/**
 * Motor de agentes gratuitos de Órbita para proveedores OpenAI-compatibles
 * (OpenRouter gratis y Pollinations). Incluye:
 *  - Catálogo con ventana de contexto y presupuesto de entrada por modelo.
 *  - Constructor de contexto largo (historial completo reciente + resumen compacto).
 *  - Cliente de streaming SSE robusto (razonamiento, tool calls, uso, timeouts).
 *  - Herramientas de archivos del proyecto (listar, leer y escribir) seguras.
 */

export type OpenProvider = 'pollinations' | 'openrouter';
export type OpenServerKey = 'OPENROUTER_API_KEY' | 'POLLINATIONS_API_KEY';

const POLLINATIONS_CLASSIC_URL = 'https://text.pollinations.ai/openai';
const POLLINATIONS_GEN_URL = 'https://gen.pollinations.ai/v1/chat/completions';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

export interface OpenModelSpec {
  id: ModelId;
  provider: OpenProvider;
  providerLabel: string;
  model: string;
  displayName: string;
  /** Ventana de contexto nominal del modelo (tokens). */
  contextWindow: number;
  /** Presupuesto máximo de entrada que enviamos por solicitud (tokens). */
  maxInputTokens: number;
  maxOutputTokens: number;
  supportsFileTools: boolean;
  requiresServerKey: OpenServerKey | null;
  /** Límite duro de caracteres por solicitud (solo endpoints con tope propio). */
  maxPromptChars?: number;
  idleTimeoutMs: number;
  totalTimeoutMs: number;
  isClassic: boolean;
  includeUsage: boolean;
}

function makeSpec(input: Omit<OpenModelSpec, 'providerLabel'>): OpenModelSpec {
  return {
    ...input,
    providerLabel: input.provider === 'openrouter' ? 'OpenRouter' : 'Pollinations',
  };
}

export const OPEN_MODEL_SPECS: Record<string, OpenModelSpec> = {
  'openrouter:z-ai/glm-5.3:free': makeSpec({
    id: 'openrouter:z-ai/glm-5.3:free',
    provider: 'openrouter',
    model: 'z-ai/glm-5.3:free',
    displayName: 'GLM 5.3',
    contextWindow: 1_000_000,
    maxInputTokens: 180_000,
    maxOutputTokens: 65_536,
    supportsFileTools: true,
    requiresServerKey: 'OPENROUTER_API_KEY',
    idleTimeoutMs: 75_000,
    totalTimeoutMs: 420_000,
    isClassic: false,
    includeUsage: true,
  }),
  'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free': makeSpec({
    id: 'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free',
    provider: 'openrouter',
    model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    displayName: 'Nemotron 3 Ultra',
    contextWindow: 1_000_000,
    maxInputTokens: 180_000,
    maxOutputTokens: 65_536,
    supportsFileTools: true,
    requiresServerKey: 'OPENROUTER_API_KEY',
    idleTimeoutMs: 75_000,
    totalTimeoutMs: 420_000,
    isClassic: false,
    includeUsage: true,
  }),
  'openrouter:nvidia/nemotron-3.5-lightning:free': makeSpec({
    id: 'openrouter:nvidia/nemotron-3.5-lightning:free',
    provider: 'openrouter',
    model: 'nvidia/nemotron-3.5-lightning:free',
    displayName: 'Nemotron 3.5 Lightning',
    contextWindow: 1_000_000,
    maxInputTokens: 180_000,
    maxOutputTokens: 65_536,
    supportsFileTools: true,
    requiresServerKey: 'OPENROUTER_API_KEY',
    idleTimeoutMs: 75_000,
    totalTimeoutMs: 420_000,
    isClassic: false,
    includeUsage: true,
  }),
  'openrouter:google/gemma-4-31b-it:free': makeSpec({
    id: 'openrouter:google/gemma-4-31b-it:free',
    provider: 'openrouter',
    model: 'google/gemma-4-31b-it:free',
    displayName: 'Gemma 4 31B',
    contextWindow: 262_144,
    maxInputTokens: 112_000,
    maxOutputTokens: 32_768,
    supportsFileTools: true,
    requiresServerKey: 'OPENROUTER_API_KEY',
    idleTimeoutMs: 90_000,
    totalTimeoutMs: 300_000,
    isClassic: false,
    includeUsage: true,
  }),
  'pollinations:deepseek/deepseek-v4.1-flash-1017': makeSpec({
    id: 'pollinations:deepseek/deepseek-v4.1-flash-1017',
    provider: 'pollinations',
    model: 'deepseek/deepseek-v4.1-flash-1017',
    displayName: 'DeepSeek V4.1 Flash',
    contextWindow: 1_048_576,
    maxInputTokens: 160_000,
    maxOutputTokens: 32_768,
    supportsFileTools: true,
    requiresServerKey: 'POLLINATIONS_API_KEY',
    idleTimeoutMs: 75_000,
    totalTimeoutMs: 360_000,
    isClassic: false,
    includeUsage: false,
  }),
  'pollinations:meta/llama-4-maverick': makeSpec({
    id: 'pollinations:meta/llama-4-maverick',
    provider: 'pollinations',
    model: 'meta/llama-4-maverick',
    displayName: 'Llama 4 Maverick 1M',
    contextWindow: 1_048_576,
    maxInputTokens: 160_000,
    maxOutputTokens: 32_768,
    supportsFileTools: true,
    requiresServerKey: 'POLLINATIONS_API_KEY',
    idleTimeoutMs: 75_000,
    totalTimeoutMs: 360_000,
    isClassic: false,
    includeUsage: false,
  }),
  'pollinations:mistralai/mistral-large-4': makeSpec({
    id: 'pollinations:mistralai/mistral-large-4',
    provider: 'pollinations',
    model: 'mistralai/mistral-large-4',
    displayName: 'Mistral Large 4',
    contextWindow: 524_288,
    maxInputTokens: 120_000,
    maxOutputTokens: 32_768,
    supportsFileTools: true,
    requiresServerKey: 'POLLINATIONS_API_KEY',
    idleTimeoutMs: 75_000,
    totalTimeoutMs: 360_000,
    isClassic: false,
    includeUsage: false,
  }),
  'pollinations:z-ai/glm-5.3-flash': makeSpec({
    id: 'pollinations:z-ai/glm-5.3-flash',
    provider: 'pollinations',
    model: 'z-ai/glm-5.3-flash',
    displayName: 'GLM 5.3 Flash',
    contextWindow: 1_048_576,
    maxInputTokens: 160_000,
    maxOutputTokens: 32_768,
    supportsFileTools: true,
    requiresServerKey: 'POLLINATIONS_API_KEY',
    idleTimeoutMs: 90_000,
    totalTimeoutMs: 300_000,
    isClassic: false,
    includeUsage: false,
  }),
  'pollinations:community/AkshayCoder48/qwen3-coder-480b': makeSpec({
    id: 'pollinations:community/AkshayCoder48/qwen3-coder-480b',
    provider: 'pollinations',
    model: 'community/AkshayCoder48/qwen3-coder-480b',
    displayName: 'Qwen3 Coder 480B',
    contextWindow: 262_144,
    maxInputTokens: 96_000,
    maxOutputTokens: 32_768,
    supportsFileTools: true,
    requiresServerKey: 'POLLINATIONS_API_KEY',
    idleTimeoutMs: 90_000,
    totalTimeoutMs: 300_000,
    isClassic: false,
    includeUsage: false,
  }),
  'pollinations:openai-fast': makeSpec({
    id: 'pollinations:openai-fast',
    provider: 'pollinations',
    model: 'openai-fast',
    displayName: 'Nemotron 3.5 Lightning',
    contextWindow: 32_768,
    maxInputTokens: 3_750,
    maxOutputTokens: 4_096,
    supportsFileTools: false,
    requiresServerKey: null,
    maxPromptChars: 15_000,
    idleTimeoutMs: 30_000,
    totalTimeoutMs: 60_000,
    isClassic: true,
    includeUsage: false,
  }),
  'pollinations:gpt-oss-20b': makeSpec({
    id: 'pollinations:gpt-oss-20b',
    provider: 'pollinations',
    model: 'gpt-oss-20b',
    displayName: 'GPT-OSS 20B',
    contextWindow: 32_768,
    maxInputTokens: 3_750,
    maxOutputTokens: 4_096,
    supportsFileTools: false,
    requiresServerKey: null,
    maxPromptChars: 15_000,
    idleTimeoutMs: 30_000,
    totalTimeoutMs: 60_000,
    isClassic: true,
    includeUsage: false,
  }),
};

/** Orden de preferencia para el respaldo automático entre agentes gratuitos. */
const FALLBACK_PRIORITY: ModelId[] = [
  'openrouter:z-ai/glm-5.3:free',
  'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free',
  'openrouter:nvidia/nemotron-3.5-lightning:free',
  'openrouter:google/gemma-4-31b-it:free',
  'pollinations:deepseek/deepseek-v4.1-flash-1017',
  'pollinations:meta/llama-4-maverick',
  'pollinations:mistralai/mistral-large-4',
  'pollinations:z-ai/glm-5.3-flash',
  'pollinations:community/AkshayCoder48/qwen3-coder-480b',
  'pollinations:openai-fast',
  'pollinations:gpt-oss-20b',
];

export function getOpenModelSpec(id: string): OpenModelSpec | undefined {
  return OPEN_MODEL_SPECS[id];
}

export function isOpenModelId(id: string): boolean {
  return Boolean(OPEN_MODEL_SPECS[id]);
}

export type OpenEnv = Record<string, string | undefined>;

export function isOpenSpecConfigured(spec: OpenModelSpec, env: OpenEnv = process.env): boolean {
  if (!spec.requiresServerKey) return true;
  return Boolean(env[spec.requiresServerKey]?.trim());
}

/**
 * Devuelve el modelo solicitado primero y luego otros agentes abiertos ya
 * configurados en el servidor, en orden de preferencia, para reintentar
 * automáticamente si el primero falla antes de responder.
 */
export function getFallbackOpenSpecs(primaryId: string, env: OpenEnv = process.env): OpenModelSpec[] {
  const primary = getOpenModelSpec(primaryId) ?? OPEN_MODEL_SPECS['pollinations:openai-fast'];
  const rest = FALLBACK_PRIORITY.filter((id) => id !== primary.id)
    .map((id) => OPEN_MODEL_SPECS[id])
    .filter((spec): spec is OpenModelSpec => Boolean(spec) && isOpenSpecConfigured(spec, env));
  return [primary, ...rest];
}

export interface OpenChatTarget {
  url: string;
  model: string;
  displayName: string;
  provider: OpenProvider;
  providerLabel: string;
  headers: Record<string, string>;
  idleTimeoutMs: number;
  totalTimeoutMs: number;
  isClassic: boolean;
  includeUsage: boolean;
}

export function buildOpenTarget(
  spec: OpenModelSpec,
  env: OpenEnv = process.env,
  appUrl?: string
): OpenChatTarget {
  if (spec.requiresServerKey && !env[spec.requiresServerKey]?.trim()) {
    throw new OpenProviderError(
      `El modelo ${spec.displayName} requiere la variable ${spec.requiresServerKey} en el servidor.`,
      { status: 500, provider: spec.providerLabel }
    );
  }

  let url = OPENROUTER_URL;
  const headers: Record<string, string> = {};

  if (spec.provider === 'openrouter') {
    url = OPENROUTER_URL;
    headers.Authorization = `Bearer ${(env.OPENROUTER_API_KEY ?? '').trim()}`;
    headers['HTTP-Referer'] = appUrl ?? env.APP_URL ?? 'http://localhost:3000';
    headers['X-Title'] = 'Orbita';
  } else if (spec.requiresServerKey === 'POLLINATIONS_API_KEY') {
    url = POLLINATIONS_GEN_URL;
    headers.Authorization = `Bearer ${(env.POLLINATIONS_API_KEY ?? '').trim()}`;
  } else {
    url = POLLINATIONS_CLASSIC_URL;
  }

  return {
    url,
    model: spec.model,
    displayName: spec.displayName,
    provider: spec.provider,
    providerLabel: spec.providerLabel,
    headers,
    idleTimeoutMs: spec.idleTimeoutMs,
    totalTimeoutMs: spec.totalTimeoutMs,
    isClassic: spec.isClassic,
    includeUsage: spec.includeUsage,
  };
}

/* -------------------------------------------------------------------------- */
/* Errores de proveedores abiertos                                            */
/* -------------------------------------------------------------------------- */

export class OpenProviderError extends Error {
  status: number;
  code?: string;
  provider: string;

  constructor(
    message: string,
    options: { status?: number; code?: string; provider?: string } = {}
  ) {
    super(message);
    this.name = 'OpenProviderError';
    this.status = options.status ?? 0;
    this.code = options.code;
    this.provider = options.provider ?? 'open';
  }
}

interface ParsedProviderError {
  message: string;
  code?: string;
}

export function parseOpenProviderError(raw: string): ParsedProviderError {
  const text = (raw ?? '').trim();
  if (!text) return { message: '' };
  try {
    const parsed = JSON.parse(text) as {
      error?: { message?: string; code?: string | number } | string;
      message?: string;
      detail?: string;
      code?: string | number;
    };
    if (typeof parsed.error === 'string') {
      return {
        message: parsed.error,
        code: parsed.code !== undefined ? String(parsed.code) : undefined,
      };
    }
    if (parsed.error && typeof parsed.error === 'object') {
      return {
        message: parsed.error.message ?? '',
        code: parsed.error.code !== undefined ? String(parsed.error.code) : undefined,
      };
    }
    return {
      message: parsed.message ?? parsed.detail ?? text.slice(0, 240),
      code: parsed.code !== undefined ? String(parsed.code) : undefined,
    };
  } catch {
    return { message: text.slice(0, 240) };
  }
}

export function formatOpenProviderError(
  status: number,
  raw: string,
  target: Pick<OpenChatTarget, 'displayName' | 'providerLabel'>,
  retryAfter: string | null = null
): string {
  const { message, code } = parseOpenProviderError(raw);
  const provider = target.providerLabel;

  if (status === 401 || status === 403) {
    return `La clave de ${provider} no es válida o no tiene permisos para usar ${target.displayName}. Revisa la variable de entorno del servidor o elige otro modelo.`;
  }
  if (status === 402) {
    if (/FREE_LIMIT|free limit/i.test(message) || code === 'FREE_LIMIT') {
      const wait = retryAfter || /retry after (\d+)/i.exec(message)?.[1];
      return `El límite gratuito de ${provider} (${target.displayName}) está agotado${wait ? `; reintenta en ${wait} s` : ''}. Órbita intentará otro agente gratuito automáticamente si está disponible.`;
    }
    return `No hay saldo disponible en ${provider} para ${target.displayName}. ${message ? message.slice(0, 180) : 'Recarga saldo o usa otro modelo abierto.'}`;
  }
  if (status === 429) {
    const wait = retryAfter ? ` Reintenta en ${retryAfter} s.` : '';
    return `El proveedor ${provider} limitó temporalmente las solicitudes de ${target.displayName}.${wait} ${message ? message.slice(0, 140) : ''}`.trim();
  }
  if (status === 404) {
    return `El modelo ${target.displayName} no está disponible ahora en ${provider}. Prueba con otro modelo abierto.`;
  }
  if (status === 400) {
    return `El proveedor ${provider} rechazó la solicitud para ${target.displayName}${message ? `: ${message.slice(0, 220)}` : '.'}`;
  }
  if (status >= 500) {
    return `El proveedor de ${target.displayName} en ${provider} está saturado o no disponible temporalmente (HTTP ${status}). Órbita intentará otro agente gratuito automáticamente si está disponible.`;
  }
  return message
    ? `El proveedor abierto ${provider} respondió sobre ${target.displayName}: ${message.slice(0, 240)}`
    : `El proveedor abierto ${provider} respondió HTTP ${status} al usar ${target.displayName}.`;
}

function makeHttpError(
  status: number,
  raw: string,
  target: OpenChatTarget,
  retryAfter: string | null
): OpenProviderError {
  const parsed = parseOpenProviderError(raw);
  return new OpenProviderError(formatOpenProviderError(status, raw, target, retryAfter), {
    status,
    code: parsed.code,
    provider: target.providerLabel,
  });
}

function isPublicLimitPhrase(content: string): boolean {
  return /Free limit reached|Classic API is at its limit/i.test(content);
}

/* -------------------------------------------------------------------------- */
/* Contexto largo                                                             */
/* -------------------------------------------------------------------------- */

export const CHARS_PER_TOKEN = 4;
const MAX_HISTORY_SUMMARY_LINES = 24;
const SUMMARY_LINE_CHARS = 200;

export function estimateTokensFromChars(chars: number): number {
  return Math.ceil(Math.max(0, chars) / CHARS_PER_TOKEN);
}

export interface OpenContextStats {
  maxInputTokens: number;
  usedTokens: number;
  systemTokens: number;
  userTokens: number;
  historyTokens: number;
  historyMessagesIncluded: number;
  historyMessagesTotal: number;
  compactedMessages: number;
  truncatedMessages: number;
  contextChars: number;
}

export interface OpenHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface BuildOpenContextParams {
  system: string;
  history: ReadonlyArray<OpenHistoryMessage>;
  user: string;
  maxInputTokens: number;
}

export interface BuildOpenContextResult {
  messages: OpenChatMessage[];
  stats: OpenContextStats;
}

/** Recorta un texto largo preservando el inicio (contexto principal) y el final. */
function clipMiddle(text: string, limit: number): string {
  if (limit <= 0) return '';
  if (text.length <= limit) return text;
  if (limit < 120) return text.slice(0, limit);
  const marker = '\n[…contenido recortado…]\n';
  const available = Math.max(40, limit - marker.length);
  const head = Math.floor(available * 0.72);
  const tail = available - head;
  return text.slice(0, head) + marker + (tail > 0 ? text.slice(-tail) : '');
}

function compactLine(role: 'user' | 'assistant', content: string): string {
  const flat = content.replace(/\s+/g, ' ').trim();
  const clipped = flat.length > SUMMARY_LINE_CHARS ? `${flat.slice(0, SUMMARY_LINE_CHARS - 1)}…` : flat;
  return `- ${role === 'user' ? 'Usuario' : 'Asistente'}: ${clipped}`;
}

/**
 * Arma los mensajes para un modelo abierto aprovechando todo el presupuesto
 * de contexto disponible: conserva el prompt de sistema completo, el mensaje
 * actual y el mayor número posible de turnos recientes completos. Los turnos
 * más antiguos que no caben se comprimen en un resumen dentro del sistema.
 */
export function buildLongContextMessages(params: BuildOpenContextParams): BuildOpenContextResult {
  const budgetChars = Math.max(2_400, Math.floor(params.maxInputTokens * CHARS_PER_TOKEN));
  let truncatedMessages = 0;

  const clipCounted = (text: string, limit: number): string => {
    if (text.length > limit) truncatedMessages += 1;
    return clipMiddle(text, limit);
  };

  const rawSystem = params.system.trim();
  const rawUser = params.user.trim();
  const systemLimit = Math.floor(budgetChars * 0.42);
  const userLimit = Math.floor(budgetChars * 0.55);
  let systemText = clipCounted(rawSystem, systemLimit);
  let userText = clipCounted(rawUser, userLimit);

  const HISTORY_MSG_OVERHEAD_CHARS = 24; // ~6 tokens de rol/separadores por mensaje
  const reserveChars = 220; // margen para marcas de resumen y redondeos
  const remainingForHistory = (): number =>
    Math.max(0, budgetChars - systemText.length - userText.length - reserveChars);

  const history = params.history
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content.trim().length > 0)
    .map((m) => ({ role: m.role, content: m.content }));

  const allHistoryFits = (): boolean => {
    const total = history.reduce((sum, m) => sum + m.content.length + HISTORY_MSG_OVERHEAD_CHARS, 0);
    return total <= remainingForHistory();
  };

  let included: OpenHistoryMessage[] = [];
  let older: OpenHistoryMessage[] = [];
  let compactBlock = '';

  if (history.length === 0) {
    included = [];
    older = [];
  } else if (allHistoryFits()) {
    included = history;
    older = [];
  } else {
    let remaining = remainingForHistory();
    // Reserva una fracción para el resumen de los turnos que no caben completos.
    if (remaining < 900) {
      // Si el sistema y el usuario acapararon el presupuesto, cede espacio del mensaje actual.
      const targetUser = Math.max(480, budgetChars - systemText.length - 1_100);
      if (userText.length > targetUser) userText = clipCounted(userText, targetUser);
      remaining = remainingForHistory();
    }
    const compactBudget = Math.min(Math.floor(remaining * 0.2), 14_000);
    const compactLineBudget = Math.max(0, compactBudget - 180); // deja espacio para etiquetas XML
    const recentBudget = Math.max(0, remaining - compactBudget);

    const includedNewestFirst: Array<{ index: number; msg: OpenHistoryMessage }> = [];
    let recentLeft = recentBudget;
    let oldestIncludedIndex = history.length;

    for (let i = history.length - 1; i >= 0; i -= 1) {
      const msg = history[i];
      if (!msg) continue;
      const need = msg.content.length + HISTORY_MSG_OVERHEAD_CHARS;
      if (need <= recentLeft) {
        includedNewestFirst.push({ index: i, msg });
        recentLeft -= need;
        oldestIncludedIndex = i;
        continue;
      }
      // El mensaje más antiguo que aún cabe parcialmente entra recortado y cierra el bloque reciente.
      if (recentLeft >= 480) {
        const clipped = clipMiddle(msg.content, recentLeft - HISTORY_MSG_OVERHEAD_CHARS);
        if (clipped.length > 0) {
          if (clipped.length < msg.content.length) truncatedMessages += 1;
          includedNewestFirst.push({ index: i, msg: { role: msg.role, content: clipped } });
          oldestIncludedIndex = i;
        }
      }
      break;
    }

    included = includedNewestFirst.reverse().map((entry) => entry.msg);
    older = history.slice(0, oldestIncludedIndex);

    if (older.length > 0 && compactLineBudget > 160) {
      const lines: string[] = [];
      for (
        let i = older.length - 1;
        i >= 0 && lines.length < MAX_HISTORY_SUMMARY_LINES;
        i -= 1
      ) {
        const msg = older[i];
        if (!msg) continue;
        const line = compactLine(msg.role, msg.content);
        const projected = lines.join('\n').length + line.length + 1;
        if (projected > compactLineBudget) break;
        lines.unshift(line);
      }
      if (lines.length > 0) {
        compactBlock =
          '\n\n<resumen_historial_anterior>\n' +
          `Mensajes anteriores comprimidos (${older.length} en total; se muestran los más recientes):\n` +
          `${lines.join('\n')}\n</resumen_historial_anterior>`;
      }
    }
  }

  const finalSystem = systemText + compactBlock;

  // Fusiona turnos consecutivos del mismo rol para mantener una conversación limpia.
  const mergedHistory: OpenHistoryMessage[] = [];
  for (const msg of included) {
    const last = mergedHistory[mergedHistory.length - 1];
    if (last && last.role === msg.role) {
      last.content = `${last.content}\n\n${msg.content}`;
    } else {
      mergedHistory.push({ role: msg.role, content: msg.content });
    }
  }

  // Si el último turno del historial ya era del usuario, fusiona el mensaje
  // actual para evitar dos turnos "user" consecutivos en plantillas estrictas.
  const lastHistory = mergedHistory[mergedHistory.length - 1];
  if (lastHistory && lastHistory.role === 'user') {
    lastHistory.content = `${lastHistory.content}\n\n${userText}`;
  } else {
    mergedHistory.push({ role: 'user', content: userText });
  }

  const messages: OpenChatMessage[] = [
    { role: 'system', content: finalSystem },
    ...mergedHistory.map((m) => ({ role: m.role, content: m.content })),
  ];

  const historyChars = included.reduce((sum, m) => sum + m.content.length, 0);
  const historyTokens = estimateTokensFromChars(historyChars) + included.length * 6;
  const systemTokens = estimateTokensFromChars(finalSystem.length);
  const userTokens = estimateTokensFromChars(userText.length);
  const stats: OpenContextStats = {
    maxInputTokens: params.maxInputTokens,
    usedTokens: systemTokens + userTokens + historyTokens,
    systemTokens,
    userTokens,
    historyTokens,
    historyMessagesIncluded: included.length,
    historyMessagesTotal: history.length,
    compactedMessages: older.length,
    truncatedMessages,
    contextChars: finalSystem.length + userText.length + historyChars,
  };

  return { messages, stats };
}

/** Estima los tokens de entrada de una conversación OpenAI ya armada (incluye tool calls). */
export function estimateOpenMessagesTokens(messages: ReadonlyArray<OpenChatMessage>): number {
  return messages.reduce((sum, msg) => {
    let chars = msg.content?.length ?? 0;
    if (msg.tool_calls) {
      for (const tc of msg.tool_calls) {
        chars += (tc.function?.name?.length ?? 0) + (tc.function?.arguments?.length ?? 0) + 16;
      }
    }
    chars += (msg.tool_call_id?.length ?? 0) + 16;
    return sum + estimateTokensFromChars(chars) + 6;
  }, 0);
}

/* -------------------------------------------------------------------------- */
/* Streaming OpenAI-compatible                                                */
/* -------------------------------------------------------------------------- */

export interface OpenToolCallFunction {
  name: string;
  arguments: string;
}

export interface OpenToolCall {
  id: string;
  type: 'function';
  function: OpenToolCallFunction;
}

export interface OpenChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: OpenToolCall[];
  tool_call_id?: string;
  name?: string;
}

export interface OpenToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface OpenStreamParams {
  target: OpenChatTarget;
  messages: OpenChatMessage[];
  tools?: OpenToolDefinition[];
  temperature?: number;
  maxTokens?: number;
  /** Nivel de razonamiento para modelos de OpenRouter que lo soportan. */
  reasoningEffort?: 'low' | 'medium' | 'high';
  signal: AbortSignal;
  onDelta?: (delta: string) => void;
}

export interface OpenStreamToolCall {
  id: string;
  name: string;
  arguments: string;
}

export interface OpenStreamResult {
  content: string;
  reasoning: string;
  toolCalls: OpenStreamToolCall[];
  finishReason: string | null;
  usage: { inputTokens: number; outputTokens: number } | null;
}

type AnyRecord = Record<string, unknown>;

function asRecord(value: unknown): AnyRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as AnyRecord) : null;
}

export function extractContentText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value
      .map((part) => {
        if (typeof part === 'string') return part;
        const rec = asRecord(part);
        if (!rec) return '';
        if (typeof rec.text === 'string') return rec.text;
        if (typeof rec.content === 'string') return rec.content;
        return '';
      })
      .join('');
  }
  const rec = asRecord(value);
  if (rec && typeof rec.text === 'string') return rec.text;
  return '';
}

function extractReasoningText(delta: AnyRecord): string {
  const direct = extractContentText(delta.reasoning_content ?? delta.reasoning);
  if (direct) return direct;
  if (Array.isArray(delta.reasoning_details)) {
    return delta.reasoning_details
      .map((detail) => {
        const rec = asRecord(detail);
        return rec && typeof rec.text === 'string' ? rec.text : '';
      })
      .join('');
  }
  return '';
}

function extractUsage(raw: unknown): { inputTokens: number; outputTokens: number } | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const input = Number(rec.prompt_tokens ?? rec.input_tokens ?? rec.promptTokens ?? 0);
  const output = Number(rec.completion_tokens ?? rec.output_tokens ?? rec.completionTokens ?? 0);
  if (!Number.isFinite(input) && !Number.isFinite(output)) return null;
  return {
    inputTokens: Number.isFinite(input) ? Math.max(0, Math.round(input)) : 0,
    outputTokens: Number.isFinite(output) ? Math.max(0, Math.round(output)) : 0,
  };
}

function mergeToolName(current: string, incoming: string): string {
  if (!incoming) return current;
  if (!current) return incoming;
  if (incoming === current) return current; // algunos proveedores repiten el nombre en cada chunk
  if (incoming.startsWith(current)) return incoming; // nombre fragmentado que llega completo después
  return current + incoming;
}

/**
 * Llama a un endpoint OpenAI-compatible con streaming SSE. Los prompts viajan
 * en el cuerpo POST, nunca en la URL. Maneja contenido, razonamiento, uso,
 * tool calls incrementales, respuesta JSON plana y timeouts por inactividad.
 */
export async function streamOpenChatCompletion(params: OpenStreamParams): Promise<OpenStreamResult> {
  const { target, messages, tools, signal } = params;
  const controller = new AbortController();
  let timedOut = false;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let totalTimer: ReturnType<typeof setTimeout> | null = null;

  const armIdle = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, target.idleTimeoutMs);
  };
  const onOuterAbort = () => controller.abort();

  if (signal.aborted) controller.abort();
  else signal.addEventListener('abort', onOuterAbort, { once: true });

  totalTimer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, target.totalTimeoutMs);
  armIdle();

  const timeoutMessage = `El modelo ${target.displayName} (${target.providerLabel}) tardó demasiado en responder (sin actividad por ${Math.round(
    target.idleTimeoutMs / 1000
  )} s). Intenta de nuevo o elige otro agente gratuito.`;

  try {
    const body: AnyRecord = {
      model: target.model,
      messages,
      stream: true,
    };
    if (!target.isClassic) {
      body.temperature = params.temperature ?? 0.25;
      body.max_tokens = params.maxTokens ?? 8192;
      if (tools && tools.length > 0) {
        body.tools = tools;
        body.tool_choice = 'auto';
      }
      if (target.includeUsage) body.usage = { include: true };
      if (target.provider === 'openrouter' && params.reasoningEffort) {
        body.reasoning = { effort: params.reasoningEffort };
      }
    }

    let response: Response;
    try {
      response = await fetch(target.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...target.headers,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (err) {
      if (signal.aborted) throw new DOMException('Solicitud cancelada por el usuario.', 'AbortError');
      if (timedOut) throw new OpenProviderError(timeoutMessage, { status: 504, provider: target.providerLabel });
      const raw = err instanceof Error ? err.message : String(err ?? '');
      throw new OpenProviderError(
        `No se pudo conectar con ${target.providerLabel} para usar ${target.displayName}: ${raw.slice(0, 180)}`,
        { status: 503, provider: target.providerLabel }
      );
    }
    armIdle();

    if (!response.ok) {
      const rawError = await response.text().catch(() => '');
      throw makeHttpError(response.status, rawError, target, response.headers.get('retry-after'));
    }

    let fullContent = '';
    let fullReasoning = '';
    let finishReason: string | null = null;
    let usage: { inputTokens: number; outputTokens: number } | null = null;
    const toolMap = new Map<number, { id: string; name: string; arguments: string }>();

    const ingestToolCall = (raw: unknown, fallbackIndex: number) => {
      const rec = asRecord(raw);
      if (!rec) return;
      const idx = typeof rec.index === 'number' && Number.isFinite(rec.index) ? rec.index : fallbackIndex;
      let entry = toolMap.get(idx);
      if (!entry) {
        entry = { id: '', name: '', arguments: '' };
        toolMap.set(idx, entry);
      }
      if (typeof rec.id === 'string' && rec.id) entry.id = rec.id;
      const fn = asRecord(rec.function) ?? rec;
      if (typeof fn.name === 'string' && fn.name) {
        entry.name = mergeToolName(entry.name, fn.name);
      }
      if (typeof fn.arguments === 'string') {
        entry.arguments += fn.arguments;
      } else if (fn.arguments && typeof fn.arguments === 'object') {
        entry.arguments = JSON.stringify(fn.arguments);
      }
    };

    const processPayload = (payload: unknown) => {
      const obj = asRecord(payload);
      if (!obj) return;
      if (obj.error) {
        const rawErr = typeof obj.error === 'string' ? obj.error : JSON.stringify(obj.error);
        const statusNum = Number(asRecord(obj.error)?.code);
        throw new OpenProviderError(formatOpenProviderError(Number.isFinite(statusNum) ? statusNum : 502, rawErr, target), {
          status: Number.isFinite(statusNum) ? statusNum : 502,
          code: asRecord(obj.error)?.code !== undefined ? String(asRecord(obj.error)?.code) : undefined,
          provider: target.providerLabel,
        });
      }
      const chunkUsage = extractUsage(obj.usage);
      if (chunkUsage) usage = chunkUsage;

      const choices = Array.isArray(obj.choices) ? obj.choices : [];
      const choice = asRecord(choices[0]);
      if (!choice) return;
      if (typeof choice.finish_reason === 'string' && choice.finish_reason) {
        finishReason = choice.finish_reason;
      }
      const delta = asRecord(choice.delta) ?? asRecord(choice.message);
      if (!delta) return;

      const text = extractContentText(delta.content);
      if (text) {
        fullContent += text;
        params.onDelta?.(text);
      }
      const reasoning = extractReasoningText(delta);
      if (reasoning) fullReasoning += reasoning;

      if (Array.isArray(delta.tool_calls)) {
        delta.tool_calls.forEach((tc, i) => ingestToolCall(tc, i));
      }
    };

    const contentType = response.headers.get('content-type') ?? '';
    const isSse = contentType.includes('text/event-stream') && Boolean(response.body);

    if (!isSse || !response.body) {
      // Algunos proveedores ignoran stream:true y devuelven JSON plano (o texto).
      const rawText = (await response.text()).trim();
      if (!rawText) {
        throw new OpenProviderError(`${target.displayName} devolvió una respuesta vacía.`, {
          status: 502,
          provider: target.providerLabel,
        });
      }
      if (/^data:/m.test(rawText)) {
        for (const line of rawText.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const data = trimmed.slice(5).trim();
          if (!data || data === '[DONE]') continue;
          try {
            processPayload(JSON.parse(data));
          } catch (err) {
            if (err instanceof OpenProviderError) throw err;
          }
        }
      } else {
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = null;
        }
        if (parsed) {
          processPayload(parsed);
        } else {
          fullContent = rawText;
          params.onDelta?.(rawText);
        }
      }
    } else {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let done = false;

      const consumeLine = (rawLine: string): boolean => {
        const trimmed = rawLine.trim();
        if (!trimmed || trimmed.startsWith(':')) return false;
        if (!trimmed.startsWith('data:')) return false;
        const data = trimmed.slice(5).trim();
        if (!data) return false;
        if (data === '[DONE]') return true;
        let parsed: unknown;
        try {
          parsed = JSON.parse(data);
        } catch {
          return false;
        }
        processPayload(parsed);
        return false;
      };

      while (!done) {
        const { value, done: streamDone } = await reader.read();
        if (streamDone) break;
        armIdle();
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (consumeLine(line)) {
            done = true;
            break;
          }
        }
      }
      buffer += decoder.decode();
      if (!done && buffer.trim()) {
        for (const line of buffer.split(/\r?\n/)) {
          if (consumeLine(line)) break;
        }
      }
    }

    const toolCalls: OpenStreamToolCall[] = [...toolMap.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([idx, entry]) => ({
        id: entry.id || `call_${idx}`,
        name: entry.name,
        arguments: entry.arguments,
      }))
      .filter((tc) => tc.name.length > 0);

    if (isPublicLimitPhrase(fullContent)) {
      throw new OpenProviderError(
        `El endpoint público gratuito de ${target.providerLabel} alcanzó su límite temporal por red. Espera unos segundos o elige otro agente gratuito.`,
        { status: 429, provider: target.providerLabel }
      );
    }
    if (!fullContent.trim() && toolCalls.length === 0) {
      throw new OpenProviderError(
        `${target.displayName} devolvió una respuesta vacía. Intenta de nuevo o cambia de modelo abierto.`,
        { status: 502, provider: target.providerLabel }
      );
    }

    return {
      content: fullContent,
      reasoning: fullReasoning.trim(),
      toolCalls,
      finishReason,
      usage,
    };
  } catch (err) {
    if (err instanceof OpenProviderError) throw err;
    if (signal.aborted) throw new DOMException('Solicitud cancelada por el usuario.', 'AbortError');
    if (timedOut) throw new OpenProviderError(timeoutMessage, { status: 504, provider: target.providerLabel });
    const raw = err instanceof Error ? err.message : String(err ?? '');
    throw new OpenProviderError(
      `Error de conexión con ${target.providerLabel}: ${raw.slice(0, 200) || 'error desconocido'}`,
      { status: 503, provider: target.providerLabel }
    );
  } finally {
    if (idleTimer) clearTimeout(idleTimer);
    if (totalTimer) clearTimeout(totalTimer);
    signal.removeEventListener('abort', onOuterAbort);
  }
}

/* -------------------------------------------------------------------------- */
/* Herramientas de archivos del proyecto                                      */
/* -------------------------------------------------------------------------- */

export const PROJECT_TOOL_NAMES = [
  'project_list_files',
  'project_read_file',
  'project_write_file',
] as const;

export type ProjectToolName = (typeof PROJECT_TOOL_NAMES)[number];

const MAX_PROJECT_FILES = 80;
const MAX_WRITE_CHARS = 80_000;
const MAX_READ_CHARS = 12_000;

const TEXT_EXTENSION_LANG: Record<string, string> = {
  ts: 'ts',
  tsx: 'tsx',
  js: 'js',
  jsx: 'jsx',
  mjs: 'js',
  cjs: 'js',
  json: 'json',
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'scss',
  md: 'md',
  py: 'py',
  sql: 'sql',
  yml: 'yaml',
  yaml: 'yaml',
  sh: 'sh',
  svg: 'svg',
  xml: 'xml',
  txt: 'txt',
  java: 'java',
  go: 'go',
  rs: 'rs',
  php: 'php',
  rb: 'rb',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  cs: 'cs',
  kt: 'kotlin',
  swift: 'swift',
};

export function inferLanguageFromPath(filePath: string): string {
  const clean = filePath.trim().toLowerCase();
  const base = clean.split('/').pop() ?? clean;
  if (base === 'dockerfile') return 'dockerfile';
  const ext = base.includes('.') ? base.slice(base.lastIndexOf('.') + 1) : '';
  return TEXT_EXTENSION_LANG[ext] ?? 'txt';
}

export function getProjectToolDefinitions(options: { allowWrite: boolean }): OpenToolDefinition[] {
  const tools: OpenToolDefinition[] = [
    {
      type: 'function',
      function: {
        name: 'project_list_files',
        description:
          'Lista los archivos de código del proyecto del usuario visibles en este chat (nombre, lenguaje, tamaño, líneas y fecha de actualización).',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
      },
    },
    {
      type: 'function',
      function: {
        name: 'project_read_file',
        description:
          'Lee el contenido de un archivo del proyecto por su ruta exacta (por ejemplo src/App.tsx). Devuelve hasta 12.000 caracteres.',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Ruta exacta del archivo dentro del proyecto.' },
          },
          required: ['path'],
          additionalProperties: false,
        },
      },
    },
  ];

  if (options.allowWrite) {
    tools.push({
      type: 'function',
      function: {
        name: 'project_write_file',
        description:
          'Crea o reemplaza un archivo completo del proyecto del usuario. Envía siempre el contenido íntegro y funcional (nunca fragmentos ni "..."). Se guarda automáticamente en su carpeta de Órbita con historial de versión.',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Ruta del archivo, por ejemplo src/components/Button.tsx.' },
            content: { type: 'string', description: 'Contenido completo del archivo.' },
            summary: { type: 'string', description: 'Resumen breve en español del cambio realizado.' },
          },
          required: ['path', 'content'],
          additionalProperties: false,
        },
      },
    });
  }

  return tools;
}

export interface CodeProjectState {
  /** Todos los archivos del espacio (incluye los de papelera, sin tocarlos). */
  files: CodeFileItem[];
  /** Si existe, el agente solo ve y crea archivos en esta carpeta. */
  scopeFolderId: string | null;
  now: () => string;
}

export function createCodeProjectState(
  files: CodeFileItem[],
  options: { folderId?: string | null; now?: () => string } = {}
): CodeProjectState {
  return {
    files: (files ?? []).map((f) => ({
      ...f,
      versions: Array.isArray(f.versions) ? [...f.versions] : [],
    })),
    scopeFolderId: options.folderId ?? null,
    now: options.now ?? (() => new Date().toISOString()),
  };
}

export function getVisibleProjectFiles(state: CodeProjectState): CodeFileItem[] {
  return state.files.filter(
    (f) => !f.deletedAt && (state.scopeFolderId === null || f.folderId === state.scopeFolderId)
  );
}

const UNSAFE_PATH_PATTERNS: RegExp[] = [
  /(^|\/)\.env(\.|$)/i,
  /(^|\/)\.git(\/|$)/i,
  /\.(pem|key|p12|pfx|keystore)$/i,
  /(^|\/)(id_rsa|id_ed25519|id_ecdsa|credentials|secrets?)(\.|$)/i,
  /(^|\/)\.npmrc$/i,
  /(^|\/)\.netrc$/i,
];

const SAFE_PATH_CHARS = /^[\p{L}\p{N}_\-./()\[\]@+~ ]+$/u;

export function normalizeProjectPath(
  raw: string
): { ok: true; path: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') return { ok: false, error: 'La ruta debe ser texto.' };
  let p = raw.trim().replace(/\\/g, '/');
  p = p.replace(/^\.\/+/, '').replace(/^\/+/, '').replace(/\/{2,}/g, '/');
  if (!p) return { ok: false, error: 'La ruta está vacía.' };
  if (p.length > 160) return { ok: false, error: 'La ruta es demasiado larga (máximo 160 caracteres).' };
  if (p.endsWith('/')) return { ok: false, error: 'La ruta debe incluir el nombre del archivo.' };
  if (p.split('/').some((seg) => seg === '' || seg === '.' || seg === '..')) {
    return { ok: false, error: 'La ruta no puede contener "..", "." ni segmentos vacíos.' };
  }
  if (!SAFE_PATH_CHARS.test(p)) {
    return {
      ok: false,
      error: 'La ruta contiene caracteres no permitidos. Usa letras, números, ".", "-", "_" y "/".',
    };
  }
  if (UNSAFE_PATH_PATTERNS.some((re) => re.test(p))) {
    return {
      ok: false,
      error: 'Por seguridad no se pueden leer ni escribir archivos de secretos o configuración sensible (.env, .git, claves).',
    };
  }
  return { ok: true, path: p };
}

const ProjectReadArgsSchema = z.object({
  path: z.string().min(1).max(160),
});

const ProjectWriteArgsSchema = z.object({
  path: z.string().min(1).max(160),
  content: z.string().max(MAX_WRITE_CHARS, `El contenido supera el máximo de ${MAX_WRITE_CHARS} caracteres.`),
  summary: z.string().max(400).optional(),
});

export interface ProjectToolResult {
  output: Record<string, unknown>;
  changed: boolean;
  touchedPaths: string[];
  summaryText: string;
  /** Nombre de la acción para la UI (project_list_files, etc.). */
  action: string;
}

function countLines(text: string): number {
  if (!text) return 0;
  return text.split('\n').length;
}

function findVisibleFileByName(state: CodeProjectState, name: string): CodeFileItem | undefined {
  const visible = getVisibleProjectFiles(state);
  const exact = visible.find((f) => f.name === name);
  if (exact) return exact;
  const lower = name.toLowerCase();
  return visible.find((f) => f.name.toLowerCase() === lower);
}

/**
 * Ejecuta una herramienta de archivos del proyecto. Valida rutas y tamaños,
 * nunca toca archivos de secretos y conserva un historial de versión al editar.
 */
export function executeProjectTool(
  name: string,
  rawArgs: Record<string, unknown>,
  state: CodeProjectState,
  options: { allowWrite: boolean }
): ProjectToolResult {
  if (name === 'project_list_files') {
    const visible = getVisibleProjectFiles(state);
    return {
      action: name,
      changed: false,
      touchedPaths: [],
      summaryText:
        visible.length > 0
          ? `${visible.length} archivo(s) en el proyecto`
          : 'El proyecto no tiene archivos todavía',
      output: {
        scope: state.scopeFolderId ? 'carpeta_activa' : 'todo_el_espacio',
        total: visible.length,
        files: visible.map((f) => ({
          path: f.name,
          language: f.language,
          chars: f.content.length,
          lines: countLines(f.content),
          updatedAt: f.updatedAt,
        })),
      },
    };
  }

  if (name === 'project_read_file') {
    const parsed = ProjectReadArgsSchema.safeParse(rawArgs ?? {});
    if (!parsed.success) {
      return {
        action: name,
        changed: false,
        touchedPaths: [],
        summaryText: 'Argumentos inválidos para leer archivo',
        output: { error: parsed.error.issues[0]?.message ?? 'Indica la ruta del archivo en "path".' },
      };
    }
    const normalized = normalizeProjectPath(parsed.data.path);
    if (!normalized.ok) {
      return {
        action: name,
        changed: false,
        touchedPaths: [],
        summaryText: 'Ruta de archivo rechazada',
        output: { error: normalized.error },
      };
    }
    const file = findVisibleFileByName(state, normalized.path);
    if (!file) {
      const available = getVisibleProjectFiles(state).map((f) => f.name).slice(0, 40);
      return {
        action: name,
        changed: false,
        touchedPaths: [],
        summaryText: `No existe el archivo ${normalized.path}`,
        output: {
          error: `No existe el archivo "${normalized.path}" en el proyecto.`,
          available_files: available,
        },
      };
    }
    const truncated = file.content.length > MAX_READ_CHARS;
    const content = truncated ? file.content.slice(0, MAX_READ_CHARS) : file.content;
    return {
      action: name,
      changed: false,
      touchedPaths: [],
      summaryText: `Leyó ${file.name} (${countLines(file.content)} líneas)`,
      output: {
        path: file.name,
        language: file.language,
        chars: file.content.length,
        lines: countLines(file.content),
        truncated,
        ...(truncated
          ? {
              note: `Contenido truncado: se muestran los primeros ${MAX_READ_CHARS} de ${file.content.length} caracteres.`,
            }
          : {}),
        content,
      },
    };
  }

  if (name === 'project_write_file') {
    if (!options.allowWrite) {
      return {
        action: name,
        changed: false,
        touchedPaths: [],
        summaryText: 'Escritura de archivos desactivada en este modo',
        output: {
          error:
            'La escritura de archivos está desactivada con la autonomía "Preguntar siempre". Propón el código en tu respuesta (bloques Markdown) para que el usuario lo aplique.',
        },
      };
    }
    const parsed = ProjectWriteArgsSchema.safeParse(rawArgs ?? {});
    if (!parsed.success) {
      return {
        action: name,
        changed: false,
        touchedPaths: [],
        summaryText: 'Argumentos inválidos para escribir archivo',
        output: { error: parsed.error.issues[0]?.message ?? 'Envía "path" y "content".' },
      };
    }
    const normalized = normalizeProjectPath(parsed.data.path);
    if (!normalized.ok) {
      return {
        action: name,
        changed: false,
        touchedPaths: [],
        summaryText: 'Ruta de archivo rechazada',
        output: { error: normalized.error },
      };
    }
    const content = parsed.data.content.replace(/\r\n/g, '\n');
    if (!content.trim()) {
      return {
        action: name,
        changed: false,
        touchedPaths: [],
        summaryText: 'Contenido vacío rechazado',
        output: { error: 'El contenido del archivo no puede estar vacío.' },
      };
    }

    const nowIso = state.now();
    const visible = getVisibleProjectFiles(state);
    const existing = findVisibleFileByName(state, normalized.path);

    if (existing) {
      if (existing.content === content) {
        return {
          action: name,
          changed: false,
          touchedPaths: [],
          summaryText: `${existing.name} sin cambios`,
          output: {
            ok: true,
            path: existing.name,
            action: 'unchanged',
            chars: content.length,
            lines: countLines(content),
            message: 'El archivo ya tenía exactamente ese contenido; no se modificó.',
          },
        };
      }
      const previousVersion = {
        id: `ver-${crypto.randomBytes(4).toString('hex')}`,
        content: existing.content,
        label: 'Antes del agente',
        savedAt: nowIso,
      };
      existing.versions = [...(existing.versions ?? []), previousVersion].slice(-25);
      existing.content = content;
      existing.language = inferLanguageFromPath(existing.name);
      existing.updatedAt = nowIso;
      return {
        action: name,
        changed: true,
        touchedPaths: [existing.name],
        summaryText: `Archivo actualizado: ${existing.name} (${countLines(content)} líneas)`,
        output: {
          ok: true,
          path: existing.name,
          action: 'updated',
          language: existing.language,
          chars: content.length,
          lines: countLines(content),
          message: parsed.data.summary ?? 'Archivo actualizado correctamente.',
        },
      };
    }

    if (visible.length >= MAX_PROJECT_FILES) {
      return {
        action: name,
        changed: false,
        touchedPaths: [],
        summaryText: 'Límite de archivos alcanzado',
        output: { error: `El proyecto ya tiene ${MAX_PROJECT_FILES} archivos; elimina alguno antes de crear más.` },
      };
    }

    const created: CodeFileItem = {
      id: `cod-${crypto.randomBytes(4).toString('hex')}`,
      folderId: state.scopeFolderId,
      name: normalized.path,
      language: inferLanguageFromPath(normalized.path),
      content,
      versions: [
        {
          id: `ver-${crypto.randomBytes(4).toString('hex')}`,
          content,
          label: 'Versión inicial (agente)',
          savedAt: nowIso,
        },
      ],
      useAsContext: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    state.files.unshift(created);
    return {
      action: name,
      changed: true,
      touchedPaths: [created.name],
      summaryText: `Archivo creado: ${created.name} (${countLines(content)} líneas)`,
      output: {
        ok: true,
        path: created.name,
        action: 'created',
        language: created.language,
        chars: content.length,
        lines: countLines(content),
        message: parsed.data.summary ?? 'Archivo creado correctamente.',
      },
    };
  }

  return {
    action: name || 'desconocida',
    changed: false,
    touchedPaths: [],
    summaryText: `Herramienta desconocida: ${name}`,
    output: {
      error: `La herramienta "${name}" no existe. Usa project_list_files, project_read_file o project_write_file.`,
    },
  };
}
