export type TaskPriority = 'alta' | 'media' | 'baja';
export type TaskStatus = 'pendiente' | 'en_curso' | 'completada';
export type TaskRecurrence = 'ninguna' | 'diaria' | 'semanal' | 'mensual';

export interface SubTaskItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  priority: TaskPriority;
  category: string;
  completed: boolean;
  status?: TaskStatus;
  dueDate?: string;
  dueTime?: string;
  tags?: string[];
  subtasks?: SubTaskItem[];
  recurrence?: TaskRecurrence;
  reminderMinutes?: number;
  linkedNoteId?: string;
  linkedProductId?: string;
  isSample?: boolean;
  createdAt: string;
  completedAt?: string;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  tag: string;
  folder?: string;
  pinned?: boolean;
  linkedNoteIds?: string[];
  linkedTaskIds?: string[];
  linkedProductIds?: string[];
  folderId?: string | null;
  deletedAt?: string | null;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FolderItem {
  id: string;
  name: string;
  parentId: string | null;
  color: string;
  instructions: string;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CodeFileVersion {
  id: string;
  content: string;
  label: string;
  savedAt: string;
}

export interface CodeFileItem {
  id: string;
  folderId: string | null;
  name: string;
  language: string;
  content: string;
  versions: CodeFileVersion[];
  useAsContext?: boolean;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PromptTemplateItem {
  id: string;
  title: string;
  category: 'general' | 'codigo' | 'redaccion' | 'estudio' | 'negocios' | 'ideas';
  content: string;
  isCustom?: boolean;
  createdAt: string;
}

export interface SharedLinkItem {
  id: string;
  token: string;
  threadId: string;
  title: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string; timestamp: string }>;
  createdAt: string;
  revokedAt?: string | null;
}

export type PlanId = 'gratis' | 'pro' | 'ultra';

export interface PaymentRecord {
  id: string;
  reference: string;
  planId: PlanId;
  amountCop: number;
  status: 'aprobado' | 'pendiente' | 'rechazado' | 'cancelado' | 'vencido';
  gateway: 'sandbox' | 'wompi' | 'payu' | 'mercadopago' | 'epayco';
  createdAt: string;
}

export interface ServerUsageSnapshot {
  planId: PlanId;
  status: 'activa' | 'prueba' | 'pendiente' | 'vencida' | 'cancelada' | 'suspendida';
  periodStart: string;
  periodEnd: string;
  flashLiteUsed: number;
  flashLiteLimit: number;
  flashUsed: number;
  flashLimit: number;
  carbonUsed: number;
  carbonLimit: number;
  tokensIn: number;
  tokensOut: number;
  estimatedCostUsd: number;
  estimatedCostCop: number;
  warning80: boolean;
  limitReached: boolean;
  foldersLimit: number | null;
}

export interface InventoryMovement {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  type: 'entrada' | 'salida' | 'ajuste';
  delta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  createdAt: string;
}

export interface ProductItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  cost: number;
  price: number;
  stock: number;
  minStock: number;
  supplier: string;
  location?: string;
  barcode?: string;
  photoUrl?: string;
  lastSoldAt?: string;
  isSample?: boolean;
  updatedAt: string;
}

export type DocumentFormat = 'markdown' | 'txt';
export type DocumentTemplateKind =
  | 'cotizacion'
  | 'factura_no_fiscal'
  | 'orden_compra'
  | 'contrato'
  | 'propuesta'
  | 'informe'
  | 'carta'
  | 'hoja_vida'
  | 'libre';

export interface DocumentVersion {
  id: string;
  content: string;
  savedAt: string;
  label: string;
}

export interface GeneratedDocument {
  id: string;
  title: string;
  format: DocumentFormat;
  category: string;
  template?: DocumentTemplateKind;
  content: string;
  versions?: DocumentVersion[];
  isSample?: boolean;
  createdAt: string;
  updatedAt?: string;
  wordCount: number;
}

export type FinanceEntryType = 'ingreso' | 'gasto';
export type CurrencyCode = 'COP' | 'USD' | 'EUR' | 'MXN';

export interface FinanceTransaction {
  id: string;
  type: FinanceEntryType;
  amount: number;
  currency: CurrencyCode;
  category: string;
  description: string;
  date: string; // YYYY-MM-DD
  isSample?: boolean;
  createdAt: string;
}

export interface FinanceBudget {
  id: string;
  category: string;
  monthlyLimit: number;
  currency: CurrencyCode;
}

export interface BusinessMemoryItem {
  id: string;
  title: string;
  content: string;
  category: 'negocio' | 'precios' | 'proveedores' | 'estilo' | 'general';
  updatedAt: string;
}

export type AutomationTrigger = 'low_stock' | 'task_overdue' | 'budget_exceeded' | 'new_document';
export type AutomationActionType = 'create_task' | 'create_note' | 'notify';

export interface AutomationRule {
  id: string;
  name: string;
  enabled: boolean;
  trigger: AutomationTrigger;
  actionType: AutomationActionType;
  threshold?: number;
  actionTemplate: string;
  requiresServer: boolean;
  createdAt: string;
}

export interface AutomationLog {
  id: string;
  ruleId: string;
  ruleName: string;
  trigger: AutomationTrigger;
  detail: string;
  status: 'ok' | 'skipped' | 'error';
  createdAt: string;
}

export interface UsageRecord {
  id: string;
  modelId: string;
  mode: ChatMode;
  durationMs: number;
  estimatedTokens: number;
  toolCalls: number;
  status: 'ok' | 'error' | 'aborted';
  errorMessage?: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actor: 'agente' | 'usuario';
  summary: string;
  detail?: string;
  toolName?: string;
  action?: string;
  undoSnapshot?: WorkspaceCoreSnapshot;
  undone?: boolean;
  createdAt: string;
}

export interface WorkspaceCoreSnapshot {
  tasks: TaskItem[];
  notes: NoteItem[];
  inventory: ProductItem[];
  documents: GeneratedDocument[];
  transactions?: FinanceTransaction[];
  budgets?: FinanceBudget[];
  movements?: InventoryMovement[];
  codeFiles?: CodeFileItem[];
}

export interface BusinessProfile {
  name: string;
  nit?: string;
  email?: string;
  phone?: string;
  address?: string;
  logoDataUrl?: string;
}

export type ThemeId = 'nebulosa' | 'lunar' | 'aurora' | 'minimal';
export type LocaleId = 'es' | 'en';
export type UserRole = 'admin' | 'empleado' | 'lectura';
export type AutonomyLevel = 'always_ask' | 'ask_changes' | 'auto';
export type AgentWorkMode = 'general' | 'finanzas' | 'redactor' | 'inventario' | 'planificador';

export type NavSection =
  | 'inicio'
  | 'chat'
  | 'carpetas'
  | 'prompts'
  | 'tareas'
  | 'notas'
  | 'finanzas'
  | 'documentos'
  | 'inventario'
  | 'automatizaciones'
  | 'historial'
  | 'precios'
  | 'mi_plan'
  | 'ajustes'
  | 'ayuda'
  | 'privacidad';

export interface AppSettings {
  theme: ThemeId;
  locale: LocaleId;
  currency: CurrencyCode;
  reduceMotion: boolean;
  autonomy: AutonomyLevel;
  workMode: AgentWorkMode;
  enableWebSearch: boolean;
  role: UserRole;
  dailySoftLimit: number;
  tutorialCompleted: boolean;
  businessProfile: BusinessProfile;
}

export interface WorkspaceState {
  tasks: TaskItem[];
  notes: NoteItem[];
  inventory: ProductItem[];
  documents: GeneratedDocument[];
  transactions: FinanceTransaction[];
  budgets: FinanceBudget[];
  movements: InventoryMovement[];
  memories: BusinessMemoryItem[];
  automations: AutomationRule[];
  automationLogs: AutomationLog[];
  auditLogs: AuditLogEntry[];
  usageRecords: UsageRecord[];
  folders: FolderItem[];
  codeFiles: CodeFileItem[];
  prompts: PromptTemplateItem[];
  sharedLinks: SharedLinkItem[];
  paymentHistory: PaymentRecord[];
}

export interface ProjectItem {
  id: string;
  name: string;
  description: string;
  instructions: string;
  createdAt: string;
}

export type ActivityKind =
  | 'plan'
  | 'thought'
  | 'tool_call'
  | 'tool_result'
  | 'summary'
  | 'error'
  | 'confirm';

export type ActivityStatus = 'pending' | 'running' | 'completed' | 'error';

export interface ActivityEntry {
  id: string;
  runId: string;
  kind: ActivityKind;
  title: string;
  detail?: string;
  toolName?: string;
  callId?: string;
  action?: string;
  args?: Record<string, unknown>;
  result?: Record<string, unknown>;
  status: ActivityStatus;
  durationMs?: number;
  iteration?: number;
  timestamp: string;
}

export interface ToolCallSummary {
  id: string;
  name: string;
  action?: string;
  status: 'pending' | 'running' | 'completed' | 'error';
  summaryText: string;
  durationMs?: number;
  args?: Record<string, unknown>;
  result?: Record<string, unknown>;
}

export interface AttachmentItem {
  id: string;
  name: string;
  size: number;
  content: string;
  type: string;
  kind?: 'text' | 'image' | 'pdf';
  dataBase64?: string;
}

export interface WebSourceCitation {
  title?: string;
  url: string;
}

export interface PendingConfirmation {
  id: string;
  toolName: string;
  action: string;
  summary: string;
  args: Record<string, unknown>;
  isDestructive: boolean;
}

export type ChatMode = 'chat' | 'agent';
export type ThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';
export type ModelId =
  | 'gemini-3.5-flash-lite'
  | 'gemini-3.8-flash'
  | 'gemini-4-carbon'
  | 'gemini-helium'
  | 'gemini-4-hydrogen'
  | 'pollinations:openai-fast'
  | 'pollinations:gpt-oss-20b'
  | 'pollinations:deepseek/deepseek-v4.1-flash-1017'
  | 'pollinations:meta/llama-4-maverick'
  | 'pollinations:mistralai/mistral-large-4'
  | 'pollinations:z-ai/glm-5.3-flash'
  | 'pollinations:community/AkshayCoder48/qwen3-coder-480b'
  | 'openrouter:z-ai/glm-5.3:free'
  | 'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free'
  | 'openrouter:nvidia/nemotron-3.5-lightning:free'
  | 'openrouter:google/gemma-4-31b-it:free';

export interface RunContextInfo {
  modelId: ModelId;
  modelLabel: string;
  /** Modelo solicitado por el usuario (puede diferir si se usó respaldo automático). */
  requestedModelId?: ModelId;
  requestedModelLabel?: string;
  fallbackUsed?: boolean;
  /** Ventana de contexto nominal del modelo (tokens). */
  windowTokens: number;
  /** Presupuesto máximo de entrada que Órbita envía al modelo (tokens). */
  maxInputTokens: number;
  /** Tokens de entrada usados realmente en la solicitud (estimado). */
  usedTokens: number;
  historyTokens: number;
  historyMessagesIncluded: number;
  historyMessagesTotal: number;
  compactedMessages: number;
  truncatedMessages: number;
  contextChars: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  toolCalls?: ToolCallSummary[];
  sources?: WebSourceCitation[];
  attachments?: Array<{ name: string; size: number; kind?: 'text' | 'image' | 'pdf' }>;
  isError?: boolean;
  errorModelId?: ModelId;
  mode?: ChatMode;
  workMode?: AgentWorkMode;
  modelId?: ModelId;
  thinkingLevel?: ThinkingLevel;
  durationMs?: number;
  iterations?: number;
  editedAt?: string;
  /** La respuesta se cortó por longitud (finish_reason = length). */
  truncated?: boolean;
  finishReason?: string | null;
  /** Resumen del contexto largo usado para generar esta respuesta. */
  contextInfo?: RunContextInfo;
  tokensIn?: number;
  tokensOut?: number;
}

export interface ConversationThread {
  id: string;
  title: string;
  folder?: string;
  folderId?: string | null;
  deletedAt?: string | null;
  branchedFromId?: string | null;
  branchedFromMessageId?: string | null;
  pinned?: boolean;
  projectId?: string | null;
  isPrivate?: boolean;
  messages: ChatMessage[];
  activity: ActivityEntry[];
  createdAt: string;
  updatedAt: string;
}

export type RightPanelTab = 'activity' | 'tasks' | 'documents' | 'inventory';
export type SplitPanelTab = 'task' | 'browser';

export interface AgentPlanStep {
  id: string;
  label: string;
  toolName?: string;
  status: 'pending' | 'running' | 'completed' | 'error';
  detail?: string;
}

export interface AgentRunRequest {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  workspace: Partial<WorkspaceState>;
  mode?: ChatMode;
  workMode?: AgentWorkMode;
  autonomy?: AutonomyLevel;
  currency?: CurrencyCode;
  enableWebSearch?: boolean;
  modelId?: ModelId;
  thinkingLevel?: ThinkingLevel;
  projectInstructions?: string;
  folderContext?: string;
  /** Carpeta activa para acotar los archivos que el agente gratuito puede leer y escribir. */
  codeFolderId?: string | null;
  attachments?: Array<{
    name: string;
    content: string;
    type?: string;
    kind?: 'text' | 'image' | 'pdf';
    dataBase64?: string;
  }>;
  confirmedActionIds?: string[];
  allowPendingTool?: {
    toolName: string;
    action: string;
    args: Record<string, unknown>;
  };
}
