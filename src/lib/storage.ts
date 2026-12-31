import type {
  ActivityEntry,
  ChatMessage,
  ConversationThread,
  GeneratedDocument,
  NoteItem,
  ProductItem,
  ProjectItem,
  TaskItem,
  WorkspaceState,
} from '../types';

const STORAGE_KEYS = {
  tasks: 'orbita_tasks_v1',
  notes: 'orbita_notes_v1',
  inventory: 'orbita_inventory_v1',
  documents: 'orbita_documents_v1',
  threads: 'orbita_threads_v2',
  projects: 'orbita_projects_v1',
  userName: 'orbita_user_name_v1',
  legacyMessages: 'orbita_messages_v1',
  legacyActivity: 'orbita_activity_v1',
} as const;

export const INITIAL_TASKS: TaskItem[] = [
  {
    id: 'tsk-seed-1',
    title: 'Revisar precios de línea de monitores Q1',
    description: 'Validar margen bruto mínimo del 32% frente al ajuste de tarifas del proveedor.',
    priority: 'alta',
    category: 'Finanzas',
    completed: false,
    dueDate: '2027-01-04',
    createdAt: '2026-12-28T10:15:00.000Z',
  },
  {
    id: 'tsk-seed-2',
    title: 'Confirmar orden de reposición para Audio y Energía',
    description: 'Priorizar SKUs con existencias por debajo del umbral de seguridad.',
    priority: 'alta',
    category: 'Inventario',
    completed: false,
    dueDate: '2027-01-02',
    createdAt: '2026-12-28T14:40:00.000Z',
  },
  {
    id: 'tsk-seed-3',
    title: 'Enviar propuesta ejecutiva al cliente corporativo',
    description: 'Incluir descuento por volumen del 12% en pedido superior a 15 estaciones.',
    priority: 'media',
    category: 'Comercial',
    completed: true,
    createdAt: '2026-12-26T09:00:00.000Z',
    completedAt: '2026-12-27T17:20:00.000Z',
  },
];

export const INITIAL_NOTES: NoteItem[] = [
  {
    id: 'not-seed-1',
    title: 'Política comercial de márgenes',
    content:
      'Hardware principal: margen objetivo 30%–38%. Accesorios y conectividad: margen objetivo 45%–55%. Descuento máximo autorizado sin aprobación: 12%.',
    tag: 'precios',
    createdAt: '2026-12-27T11:00:00.000Z',
    updatedAt: '2026-12-27T11:00:00.000Z',
  },
];

export const INITIAL_INVENTORY: ProductItem[] = [
  {
    id: 'prd-101',
    sku: 'MON-4K27',
    name: 'Monitor IPS 27" 4K USB-C 90W',
    category: 'Monitores',
    cost: 295,
    price: 449,
    stock: 4,
    minStock: 8,
    supplier: 'Vanguard Display',
    updatedAt: '2026-12-28T09:30:00.000Z',
  },
  {
    id: 'prd-102',
    sku: 'TEC-MEC84',
    name: 'Teclado Mecánico Inalámbrico 75%',
    category: 'Periféricos',
    cost: 68,
    price: 129,
    stock: 19,
    minStock: 6,
    supplier: 'Kuro Hardware',
    updatedAt: '2026-12-28T11:10:00.000Z',
  },
  {
    id: 'prd-103',
    sku: 'RAT-ERG02',
    name: 'Mouse Ergonómico Sensor Láser',
    category: 'Periféricos',
    cost: 34,
    price: 75,
    stock: 3,
    minStock: 10,
    supplier: 'Kuro Hardware',
    updatedAt: '2026-12-28T12:00:00.000Z',
  },
  {
    id: 'prd-104',
    sku: 'DOC-TB4',
    name: 'Docking Station Thunderbolt 4 (12 puertos)',
    category: 'Conectividad',
    cost: 112,
    price: 199,
    stock: 11,
    minStock: 5,
    supplier: 'Norte Tech',
    updatedAt: '2026-12-27T16:45:00.000Z',
  },
  {
    id: 'prd-105',
    sku: 'AUD-ANC5',
    name: 'Auriculares Estudio ANC Bluetooth',
    category: 'Audio',
    cost: 84,
    price: 169,
    stock: 2,
    minStock: 6,
    supplier: 'Acústica Pro',
    updatedAt: '2026-12-29T08:20:00.000Z',
  },
  {
    id: 'prd-106',
    sku: 'MIC-USB09',
    name: 'Micrófono Condensador Cardioide USB',
    category: 'Audio',
    cost: 52,
    price: 115,
    stock: 14,
    minStock: 5,
    supplier: 'Acústica Pro',
    updatedAt: '2026-12-26T15:15:00.000Z',
  },
  {
    id: 'prd-107',
    sku: 'BAT-PD140',
    name: 'Batería Externa 140W 25,000mAh',
    category: 'Energía',
    cost: 49,
    price: 98,
    stock: 5,
    minStock: 8,
    supplier: 'Voltio Lab',
    updatedAt: '2026-12-28T18:05:00.000Z',
  },
  {
    id: 'prd-108',
    sku: 'SOP-ALU3',
    name: 'Soporte Articulado de Aluminio Dual',
    category: 'Ergonomía',
    cost: 41,
    price: 89,
    stock: 16,
    minStock: 6,
    supplier: 'Vanguard Display',
    updatedAt: '2026-12-25T10:00:00.000Z',
  },
];

export const INITIAL_PROJECTS: ProjectItem[] = [
  {
    id: 'prj-comercial',
    name: 'Operación Comercial Q1',
    description: 'Precios, cotizaciones, márgenes objetivo y reposición de stock.',
    instructions:
      'Prioriza márgenes saludables mayores al 32%. Al crear documentos comerciales incluye tablas Markdown con desglose de IVA y recomendaciones accionables.',
    createdAt: '2026-12-28T09:00:00.000Z',
  },
  {
    id: 'prj-inventario',
    name: 'Control de Inventario',
    description: 'Seguimiento de existencias críticas, proveedores y órdenes de compra.',
    instructions:
      'Al analizar stock, siempre calcula las unidades necesarias para duplicar el stock mínimo y crea tareas con prioridad alta para los SKUs más urgentes.',
    createdAt: '2026-12-28T12:00:00.000Z',
  },
];

export const INITIAL_DOCUMENTS: GeneratedDocument[] = [];

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadWorkspace(): WorkspaceState {
  const extras = {
    transactions: [],
    budgets: [],
    movements: [],
    memories: [],
    automations: [],
    automationLogs: [],
    auditLogs: [],
    usageRecords: [],
    folders: [],
    codeFiles: [],
    prompts: [],
    sharedLinks: [],
    paymentHistory: [],
  };
  if (typeof window === 'undefined') {
    return {
      tasks: INITIAL_TASKS,
      notes: INITIAL_NOTES,
      inventory: INITIAL_INVENTORY,
      documents: INITIAL_DOCUMENTS,
      ...extras,
    };
  }
  return {
    tasks: safeParse<TaskItem[]>(window.localStorage.getItem(STORAGE_KEYS.tasks), INITIAL_TASKS),
    notes: safeParse<NoteItem[]>(window.localStorage.getItem(STORAGE_KEYS.notes), INITIAL_NOTES),
    inventory: safeParse<ProductItem[]>(
      window.localStorage.getItem(STORAGE_KEYS.inventory),
      INITIAL_INVENTORY
    ),
    documents: safeParse<GeneratedDocument[]>(
      window.localStorage.getItem(STORAGE_KEYS.documents),
      INITIAL_DOCUMENTS
    ),
    ...extras,
  };
}

export function saveWorkspace(workspace: WorkspaceState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(workspace.tasks));
    window.localStorage.setItem(STORAGE_KEYS.notes, JSON.stringify(workspace.notes));
    window.localStorage.setItem(STORAGE_KEYS.inventory, JSON.stringify(workspace.inventory));
    window.localStorage.setItem(STORAGE_KEYS.documents, JSON.stringify(workspace.documents));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadThreads(): ConversationThread[] {
  if (typeof window === 'undefined') return [];
  const stored = safeParse<ConversationThread[] | null>(
    window.localStorage.getItem(STORAGE_KEYS.threads),
    null
  );
  if (stored) return stored;

  // Migrate legacy single-thread session if present
  const oldMsgs = safeParse<ChatMessage[]>(
    window.localStorage.getItem(STORAGE_KEYS.legacyMessages),
    []
  );
  const oldAct = safeParse<ActivityEntry[]>(
    window.localStorage.getItem(STORAGE_KEYS.legacyActivity),
    []
  );
  if (oldMsgs.length > 0) {
    const firstUser = oldMsgs.find((m) => m.role === 'user')?.content ?? 'Conversación anterior';
    const migrated: ConversationThread = {
      id: `thr-migrated-${Date.now().toString(36)}`,
      title: firstUser.slice(0, 48),
      messages: oldMsgs,
      activity: oldAct,
      createdAt: oldMsgs[0].timestamp,
      updatedAt: oldMsgs[oldMsgs.length - 1].timestamp,
    };
    return [migrated];
  }
  return [];
}

export function saveThreads(threads: ConversationThread[]): void {
  if (typeof window === 'undefined') return;
  try {
    const persisted = threads
      .filter((t) => !t.isPrivate)
      .slice(0, 40)
      .map((t) => ({
        ...t,
        messages: t.messages.slice(-50),
        activity: t.activity.slice(-100),
      }));
    window.localStorage.setItem(STORAGE_KEYS.threads, JSON.stringify(persisted));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadProjects(): ProjectItem[] {
  if (typeof window === 'undefined') return INITIAL_PROJECTS;
  return safeParse<ProjectItem[]>(
    window.localStorage.getItem(STORAGE_KEYS.projects),
    INITIAL_PROJECTS
  );
}

export function saveProjects(projects: ProjectItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.projects, JSON.stringify(projects));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadUserName(): string {
  if (typeof window === 'undefined') return '';
  return window.localStorage.getItem(STORAGE_KEYS.userName) ?? '';
}

export function saveUserName(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.userName, name.trim());
  } catch {
    // Ignore
  }
}
