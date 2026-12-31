import type {
  AppSettings,
  AutomationRule,
  BusinessMemoryItem,
  ConversationThread,
  FinanceBudget,
  FinanceTransaction,
  ProjectItem,
  PromptTemplateItem,
  WorkspaceState,
} from '../types';
import {
  INITIAL_DOCUMENTS,
  INITIAL_INVENTORY,
  INITIAL_NOTES,
  INITIAL_PROJECTS,
  INITIAL_TASKS,
  loadProjects,
  loadThreads,
  loadUserName,
  loadWorkspace,
} from './storage';

const DB_NAME = 'orbita_db_v1';
const DB_VERSION = 1;
const STORE_KV = 'kv';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'nebulosa',
  locale: 'es',
  currency: 'COP',
  reduceMotion: false,
  autonomy: 'ask_changes',
  workMode: 'general',
  enableWebSearch: false,
  role: 'admin',
  dailySoftLimit: 80,
  tutorialCompleted: false,
  businessProfile: {
    name: 'Mi Negocio',
    nit: '',
    email: '',
    phone: '',
    address: '',
  },
};

export const SAMPLE_TRANSACTIONS: FinanceTransaction[] = [
  {
    id: 'tx-sample-1',
    type: 'ingreso',
    amount: 4850000,
    currency: 'COP',
    category: 'Ventas hardware',
    description: 'Pedido corporativo de 4 monitores 4K',
    date: '2026-12-12',
    isSample: true,
    createdAt: '2026-12-12T10:00:00.000Z',
  },
  {
    id: 'tx-sample-2',
    type: 'ingreso',
    amount: 2150000,
    currency: 'COP',
    category: 'Ventas periféricos',
    description: 'Kit teclados y docking stations',
    date: '2026-12-20',
    isSample: true,
    createdAt: '2026-12-20T14:00:00.000Z',
  },
  {
    id: 'tx-sample-3',
    type: 'gasto',
    amount: 2650000,
    currency: 'COP',
    category: 'Proveedores',
    description: 'Reposición de inventario audio y energía',
    date: '2026-12-15',
    isSample: true,
    createdAt: '2026-12-15T11:30:00.000Z',
  },
  {
    id: 'tx-sample-4',
    type: 'gasto',
    amount: 850000,
    currency: 'COP',
    category: 'Operación',
    description: 'Envíos, empaques y logística',
    date: '2026-12-22',
    isSample: true,
    createdAt: '2026-12-22T09:00:00.000Z',
  },
];

export const DEFAULT_BUDGETS: FinanceBudget[] = [
  { id: 'bdg-1', category: 'Proveedores', monthlyLimit: 4000000, currency: 'COP' },
  { id: 'bdg-2', category: 'Operación', monthlyLimit: 1200000, currency: 'COP' },
];

export const DEFAULT_MEMORIES: BusinessMemoryItem[] = [
  {
    id: 'mem-1',
    title: 'Moneda y márgenes',
    category: 'precios',
    content: 'Trabajamos por defecto en COP con IVA del 19%. Margen objetivo mínimo: 32%.',
    updatedAt: '2026-12-28T10:00:00.000Z',
  },
];

export const DEFAULT_AUTOMATIONS: AutomationRule[] = [
  {
    id: 'auto-low-stock',
    name: 'Stock bajo → Crear tarea urgente',
    enabled: true,
    trigger: 'low_stock',
    actionType: 'create_task',
    actionTemplate: 'Reponer {{name}} ({{sku}}) — stock actual: {{stock}} (mín. {{minStock}})',
    requiresServer: false,
    createdAt: '2026-12-28T09:00:00.000Z',
  },
  {
    id: 'auto-overdue',
    name: 'Tarea vencida → Aviso en pantalla',
    enabled: true,
    trigger: 'task_overdue',
    actionType: 'notify',
    actionTemplate: 'Tienes {{count}} tarea(s) vencida(s) pendientes de revisión.',
    requiresServer: false,
    createdAt: '2026-12-28T09:05:00.000Z',
  },
];

export const DEFAULT_PROMPTS: PromptTemplateItem[] = [
  {
    id: 'prm-seed-1',
    title: 'Resumir y extraer acciones',
    category: 'general',
    content: 'Resume el siguiente texto en 5 puntos clave y extrae una lista de acciones concretas con prioridad y responsable sugerido:\n\n[Pega el texto aquí]',
    createdAt: '2026-12-28T10:00:00.000Z',
  },
  {
    id: 'prm-seed-2',
    title: 'Revisar y mejorar código',
    category: 'codigo',
    content: 'Revisa este código buscando errores, problemas de seguridad, rendimiento y legibilidad. Propón una versión refactorizada lista para copiar:\n\n```\n[Pega tu código aquí]\n```',
    createdAt: '2026-12-28T10:05:00.000Z',
  },
  {
    id: 'prm-seed-3',
    title: 'Redacción ejecutiva clara',
    category: 'redaccion',
    content: 'Reescribe este mensaje con un tono profesional, directo y amable en español, ideal para enviar a un cliente o proveedor:\n\n[Borrador aquí]',
    createdAt: '2026-12-28T10:10:00.000Z',
  },
  {
    id: 'prm-seed-4',
    title: 'Explicar concepto paso a paso',
    category: 'estudio',
    content: 'Explícame [tema] desde cero usando una analogía cotidiana, un ejemplo práctico y 3 preguntas de autoevaluación al final.',
    createdAt: '2026-12-28T10:15:00.000Z',
  },
  {
    id: 'prm-seed-5',
    title: 'Análisis de precio y margen (COP)',
    category: 'negocios',
    content: 'Usa la calculadora financiera para evaluar un producto con costo de $120.000 COP y precio de venta de $210.000 COP. Calcula margen, markup, IVA (19%) y punto de equilibrio si los costos fijos son $2.500.000 COP.',
    createdAt: '2026-12-28T10:20:00.000Z',
  },
  {
    id: 'prm-seed-6',
    title: 'Lluvia de ideas con matriz',
    category: 'ideas',
    content: 'Propón 8 ideas originales para [proyecto o producto]. Clasifícalas en una tabla por impacto, esfuerzo estimado y primer paso concreto.',
    createdAt: '2026-12-28T10:25:00.000Z',
  },
];

export interface PersistedBundle {
  version: number;
  workspace: WorkspaceState;
  threads: ConversationThread[];
  projects: ProjectItem[];
  settings: AppSettings;
  userName: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible en este navegador.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Error abriendo IndexedDB.'));
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readonly');
    const store = tx.objectStore(STORE_KV);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    const store = tx.objectStore(STORE_KV);
    const req = store.put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function idbClear(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    const req = tx.objectStore(STORE_KV).clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export function normalizeWorkspace(partial?: Partial<WorkspaceState>): WorkspaceState {
  return {
    tasks: Array.isArray(partial?.tasks) ? partial.tasks : INITIAL_TASKS,
    notes: Array.isArray(partial?.notes) ? partial.notes : INITIAL_NOTES,
    inventory: Array.isArray(partial?.inventory) ? partial.inventory : INITIAL_INVENTORY,
    documents: Array.isArray(partial?.documents) ? partial.documents : INITIAL_DOCUMENTS,
    transactions: Array.isArray(partial?.transactions) ? partial.transactions : SAMPLE_TRANSACTIONS,
    budgets: Array.isArray(partial?.budgets) ? partial.budgets : DEFAULT_BUDGETS,
    movements: Array.isArray(partial?.movements) ? partial.movements : [],
    memories: Array.isArray(partial?.memories) ? partial.memories : DEFAULT_MEMORIES,
    automations: Array.isArray(partial?.automations) ? partial.automations : DEFAULT_AUTOMATIONS,
    automationLogs: Array.isArray(partial?.automationLogs) ? partial.automationLogs : [],
    auditLogs: Array.isArray(partial?.auditLogs) ? partial.auditLogs : [],
    usageRecords: Array.isArray(partial?.usageRecords) ? partial.usageRecords : [],
    folders: Array.isArray(partial?.folders) ? partial.folders : [],
    codeFiles: Array.isArray(partial?.codeFiles) ? partial.codeFiles : [],
    prompts: Array.isArray(partial?.prompts) ? partial.prompts : DEFAULT_PROMPTS,
    sharedLinks: Array.isArray(partial?.sharedLinks) ? partial.sharedLinks : [],
    paymentHistory: Array.isArray(partial?.paymentHistory) ? partial.paymentHistory : [],
  };
}

/**
 * Loads the persisted workspace from IndexedDB, automatically migrating
 * existing localStorage data on first run without losing a single record.
 */
export async function loadPersistedBundle(): Promise<{
  bundle: PersistedBundle;
  migratedFromLocalStorage: boolean;
  storageEngine: 'indexeddb' | 'localstorage';
}> {
  try {
    const existing = await idbGet<PersistedBundle>('orbita_bundle');
    if (existing && existing.workspace) {
      return {
        bundle: {
          version: 2,
          workspace: normalizeWorkspace(existing.workspace),
          threads: Array.isArray(existing.threads) ? existing.threads : [],
          projects: Array.isArray(existing.projects) ? existing.projects : INITIAL_PROJECTS,
          settings: {
            ...DEFAULT_SETTINGS,
            ...(existing.settings ?? {}),
            businessProfile: {
              ...DEFAULT_SETTINGS.businessProfile,
              ...(existing.settings?.businessProfile ?? {}),
            },
          },
          userName: typeof existing.userName === 'string' ? existing.userName : '',
        },
        migratedFromLocalStorage: false,
        storageEngine: 'indexeddb',
      };
    }

    // One-time automatic migration from legacy localStorage keys
    const legacyWs = loadWorkspace();
    const migratedBundle: PersistedBundle = {
      version: 2,
      workspace: normalizeWorkspace(legacyWs),
      threads: loadThreads(),
      projects: loadProjects(),
      settings: DEFAULT_SETTINGS,
      userName: loadUserName(),
    };
    await idbSet('orbita_bundle', migratedBundle);
    return {
      bundle: migratedBundle,
      migratedFromLocalStorage: true,
      storageEngine: 'indexeddb',
    };
  } catch {
    const legacyWs = loadWorkspace();
    return {
      bundle: {
        version: 2,
        workspace: normalizeWorkspace(legacyWs),
        threads: loadThreads(),
        projects: loadProjects(),
        settings: DEFAULT_SETTINGS,
        userName: loadUserName(),
      },
      migratedFromLocalStorage: false,
      storageEngine: 'localstorage',
    };
  }
}

export async function savePersistedBundle(bundle: PersistedBundle): Promise<{ ok: boolean; error?: string }> {
  try {
    await idbSet('orbita_bundle', bundle);
    return { ok: true };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'No se pudo guardar en almacenamiento local.';
    return { ok: false, error: msg };
  }
}

export async function wipeAllPersistedData(): Promise<void> {
  try {
    await idbClear();
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    const keys = Object.keys(window.localStorage).filter((k) => k.startsWith('orbita_'));
    for (const k of keys) window.localStorage.removeItem(k);
  }
}

export function buildEmptyWorkspace(): WorkspaceState {
  return {
    tasks: [],
    notes: [],
    inventory: [],
    documents: [],
    transactions: [],
    budgets: [],
    movements: [],
    memories: [],
    automations: DEFAULT_AUTOMATIONS,
    automationLogs: [],
    auditLogs: [],
    usageRecords: [],
    folders: [],
    codeFiles: [],
    prompts: DEFAULT_PROMPTS,
    sharedLinks: [],
    paymentHistory: [],
  };
}
