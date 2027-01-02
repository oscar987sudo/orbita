import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  CheckSquare,
  Eye,
  FolderOpen,
  Menu,
  MessageSquare,
  RotateCcw,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  ActivityEntry,
  AgentWorkMode,
  AppSettings,
  AttachmentItem,
  AuditLogEntry,
  AutomationRule,
  AutonomyLevel,
  BusinessMemoryItem,
  ChatMessage,
  ChatMode,
  CodeFileItem,
  ConversationThread,
  CurrencyCode,
  FinanceBudget,
  FinanceTransaction,
  FolderItem,
  GeneratedDocument,
  InventoryMovement,
  ModelId,
  NavSection,
  NoteItem,
  PaymentRecord,
  PendingConfirmation,
  ProductItem,
  ProjectItem,
  PromptTemplateItem,
  RightPanelTab,
  ServerUsageSnapshot,
  SharedLinkItem,
  SplitPanelTab,
  TaskItem,
  ThinkingLevel,
  ToolCallSummary,
  UsageRecord,
  WebSourceCitation,
  WorkspaceCoreSnapshot,
  WorkspaceState,
} from './types';
import {
  AVAILABLE_MODELS,
  DEFAULT_MODEL_ID,
  getModelOption,
  isModelLockedForPlan,
} from './lib/models';
import {
  buildDocumentPreviewArtifact,
  extractPreviewArtifactsFromMessage,
  type PreviewArtifact,
} from './lib/codePreview';
import {
  DEFAULT_SETTINGS,
  buildEmptyWorkspace,
  loadPersistedBundle,
  normalizeWorkspace,
  savePersistedBundle,
  wipeAllPersistedData,
} from './lib/db';
import { evaluateAutomations } from './lib/automations';
import { getDict } from './lib/i18n';
import { useOnlineStatus } from './lib/pwa';
import {
  publishSharedLinkToCloud,
  revokeSharedLinkInCloud,
  syncCodeFileToCloud,
  syncFolderToCloud,
  syncNoteToCloud,
  syncPromptToCloud,
  syncTaskToCloud,
  syncThreadMetaToCloud,
} from './lib/firestoreSync';
import { downloadTextFile, getToolDisplayName, makeClientId, todayIso } from './lib/utils';
import { Sidebar } from './components/Sidebar';
import { AdminPage } from './components/AdminPage';
import { HomeDashboard } from './components/HomeDashboard';
import { ChatPanel } from './components/ChatPanel';
import { AgentSplitPanel } from './components/AgentSplitPanel';
import { FoldersWorkspace } from './components/FoldersWorkspace';
import { PromptsWorkspace } from './components/PromptsWorkspace';
import { MyPlanView, PricingView } from './components/PlansViews';
import { SaveToFolderModal } from './components/SaveToFolderModal';
import { ShareThreadModal } from './components/ShareThreadModal';
import { MarkdownView } from './components/MarkdownView';
import { TasksWorkspace } from './components/TasksWorkspace';
import { NotesWorkspace } from './components/NotesWorkspace';
import { FinanceWorkspace } from './components/FinanceWorkspace';
import { DocumentsWorkspace } from './components/DocumentsWorkspace';
import { InventoryWorkspace } from './components/InventoryWorkspace';
import { AutomationsWorkspace } from './components/AutomationsWorkspace';
import { HistoryWorkspace } from './components/HistoryWorkspace';
import { SettingsWorkspace } from './components/SettingsWorkspace';
import { HelpView, PrivacyView, TutorialModal } from './components/HelpPrivacyViews';
import { PreviewModal } from './components/PreviewModal';
import { TasksFloatingWindow } from './components/TasksFloatingWindow';
import { SearchModal } from './components/SearchModal';
import { ProjectsModal } from './components/ProjectsModal';
import { AgentBuilderPage } from './components/AgentBuilderPage';
import { LocalAuthGate } from './components/LocalAuthGate';
import {
  clearLocalSession,
  getLocalSession,
  logoutLocalAccount,
  type LocalAuthUser,
} from './lib/localAuth';
import {
  decryptJsonBackup,
  encryptJsonBackup,
  isEncryptedBackup,
} from './lib/backupCrypto';
import { incrementLocalAiUsage } from './lib/aiLimits';
import { buildTaskNotifications, showBrowserNotification } from './lib/notifications';
import { buildDefaultProjectMemory, findProjectMemoryFile } from './lib/projectMemory';

function getOrCreateClientId(): string {
  if (typeof window === 'undefined') return 'server_client';
  const key = 'orbita_client_id_v1';
  const existing = window.localStorage.getItem(key);
  if (existing && /^[a-zA-Z0-9_-]{4,80}$/.test(existing)) return existing;
  const fresh = `orb_${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
  window.localStorage.setItem(key, fresh);
  return fresh;
}

interface FloatingToast {
  id: number;
  label: string;
  actionLabel?: string;
  onAction?: () => void;
  kind: 'task' | 'preview' | 'info' | 'error';
}

function makeSnapshot(ws: WorkspaceState): WorkspaceCoreSnapshot {
  return {
    tasks: ws.tasks,
    notes: ws.notes,
    inventory: ws.inventory,
    documents: ws.documents,
    transactions: ws.transactions,
    budgets: ws.budgets,
    movements: ws.movements,
    codeFiles: ws.codeFiles.map((f) => ({ ...f, versions: [...f.versions] })),
  };
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [hydrated, setHydrated] = useState(false);
  const [storageEngine, setStorageEngine] = useState<'indexeddb' | 'localstorage'>('indexeddb');

  const [workspace, setWorkspace] = useState<WorkspaceState>(() => buildEmptyWorkspace());
  const [threads, setThreads] = useState<ConversationThread[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [userName, setUserName] = useState('');

  // Navigation — start cleanly in Chat mode (or /tareas floating overlay if visited)
  const [activeSection, setActiveSection] = useState<NavSection>('chat');
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [isPrivateMode, setIsPrivateMode] = useState(false);

  const [draftMessages, setDraftMessages] = useState<ChatMessage[]>([]);
  const [draftActivity, setDraftActivity] = useState<ActivityEntry[]>([]);

  const [mode, setMode] = useState<ChatMode>('chat');
  const [modelId, setModelId] = useState<ModelId>(() => {
    if (typeof window === 'undefined') return DEFAULT_MODEL_ID;
    const saved = window.localStorage.getItem('orbita_model_v1');
    return saved ? (getModelOption(saved).id as ModelId) : DEFAULT_MODEL_ID;
  });
  const savedModelOnInitRef = useRef(
    typeof window !== 'undefined' && Boolean(window.localStorage.getItem('orbita_model_v1'))
  );
  const modelIdRef = useRef<ModelId>(modelId);
  modelIdRef.current = modelId;
  const [thinkingLevel, setThinkingLevel] = useState<ThinkingLevel>('low');

  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [previewPanelOpen, setPreviewPanelOpen] = useState(false);
  const [splitTab, setSplitTab] = useState<SplitPanelTab>('browser');
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(null);
  const [customArtifacts, setCustomArtifacts] = useState<PreviewArtifact[]>([]);
  const [browserUrl, setBrowserUrl] = useState('');

  // Floating /tareas window synced with URL path /tareas
  const [tasksWindowOpen, setTasksWindowOpen] = useState(
    () => typeof window !== 'undefined' && window.location.pathname === '/tareas'
  );
  const [agentBuilderOpen, setAgentBuilderOpen] = useState(
    () => typeof window !== 'undefined' && window.location.pathname === '/agente'
  );
  const [adminRouteOpen, setAdminRouteOpen] = useState(
    () => typeof window !== 'undefined' && window.location.pathname === '/admin'
  );
  const [tasksMinimized, setTasksMinimized] = useState(false);
  const [taskBumpKey, setTaskBumpKey] = useState(0);
  const [toast, setToast] = useState<FloatingToast | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Modals
  const [searchOpen, setSearchOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [expandedPreview, setExpandedPreview] = useState<PreviewArtifact | null>(null);
  const [saveCodeModal, setSaveCodeModal] = useState<{ code: string; lang: string } | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  // Folders, Server usage & Share link viewer
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [chatFolderId, setChatFolderId] = useState<string | null>(null);
  const [serverUsage, setServerUsage] = useState<ServerUsageSnapshot | null>(null);
  const [localUser, setLocalUser] = useState<LocalAuthUser | null>(() => getLocalSession()?.user ?? null);
  const [guestMessagesUsed, setGuestMessagesUsed] = useState(0);
  const [guestAuthOpen, setGuestAuthOpen] = useState(false);
  const [backupPasswordOpen, setBackupPasswordOpen] = useState<null | 'export' | 'import'>(null);
  const [backupPassword, setBackupPassword] = useState('');
  const [pendingBackupText, setPendingBackupText] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationRead, setNotificationRead] = useState<Record<string, boolean>>({});
  const localTokenRef = useRef<string | null>(getLocalSession()?.token ?? null);
  const clientIdRef = useRef<string>(getOrCreateClientId());
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [cloudSharedLink] = useState<SharedLinkItem | null | undefined>(undefined);
  const [shareToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('share');
  });

  // Agent execution state
  const [isRunning, setIsRunning] = useState(false);
  const [activeStatusText, setActiveStatusText] = useState('Planificando…');
  const [runStartedAt, setRunStartedAt] = useState<number | null>(null);
  const [liveToolCalls, setLiveToolCalls] = useState<ToolCallSummary[]>([]);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const workspaceRef = useRef<WorkspaceState>(workspace);

  const dict = getDict(settings.locale);
  const readOnly = settings.role === 'lectura';

  const showToast = useCallback((next: Omit<FloatingToast, 'id'>) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ ...next, id: Date.now() });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 5000);
  }, []);

  // Load persisted data from IndexedDB (auto-migrates from legacy localStorage)
  useEffect(() => {
    let cancelled = false;
    void loadPersistedBundle().then(({ bundle, migratedFromLocalStorage, storageEngine: eng }) => {
      if (cancelled) return;
      setWorkspace(bundle.workspace);
      workspaceRef.current = bundle.workspace;
      setThreads(bundle.threads);
      setProjects(bundle.projects);
      setSettings(bundle.settings);
      setUserName(bundle.userName);
      setStorageEngine(eng);
      setHydrated(true);
      if (migratedFromLocalStorage) {
        showToast({
          kind: 'info',
          label: 'Tus datos previos fueron migrados a IndexedDB sin pérdidas.',
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  // Apply theme, dark class & reduceMotion on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    const isDark = settings.theme === 'nebulosa' || settings.theme === 'aurora';
    root.classList.toggle('dark', isDark);
    root.dataset.reduceMotion = String(settings.reduceMotion);
  }, [settings.theme, settings.reduceMotion]);

  const effectiveClientId = clientIdRef.current;

  // Modo 100% local: no hay UID de Firebase ni sincronizacion con Firestore.
  const cloudUid: string | null = null;

  const handleLocalAuthenticated = useCallback((user: LocalAuthUser, token: string) => {
    localTokenRef.current = token;
    setLocalUser(user);
    setGuestAuthOpen(false);
    setGuestMessagesUsed(0);
    setUserName((prev) => prev || user.displayName || '');
  }, []);

  const handleGuestAuthRequired = useCallback(() => {
    setGuestAuthOpen(true);
  }, []);

  const handleLocalSignOut = useCallback(async () => {
    await logoutLocalAccount();
    localTokenRef.current = null;
    clearLocalSession();
    setLocalUser(null);
    setServerUsage(null);
  }, []);

  // Consulta uso/cuotas de la cuenta local al iniciar sesión.
  useEffect(() => {
    if (!localUser) return;
    let cancelled = false;
    fetch('/api/usage/me', {
      headers: {
        Authorization: `Bearer ${localTokenRef.current ?? ''}`,
      },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { usage?: ServerUsageSnapshot } | null) => {
        if (!cancelled && data?.usage) setServerUsage(data.usage);
      })
      .catch(() => {
        // Offline: los datos locales siguen disponibles.
      });
    return () => {
      cancelled = true;
    };
  }, [localUser]);

  useEffect(() => {
    if (savedModelOnInitRef.current) return;
    let cancelled = false;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { recommendedModelId?: string } | null) => {
        if (cancelled || !data?.recommendedModelId) return;
        if (modelIdRef.current !== DEFAULT_MODEL_ID) return;
        const option = AVAILABLE_MODELS.find((m) => m.id === data.recommendedModelId);
        if (option) setModelId(option.id);
      })
      .catch(() => {
        // Si falla el health check se mantiene el modelo por defecto.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('orbita_model_v1', modelId);
    }
  }, [modelId]);

  // Si el plan actual no incluye el modelo guardado (p. ej. GLM pasó a premium),
  // cambia a una alternativa segura para no dejar el chat bloqueado.
  useEffect(() => {
    if (!serverUsage || !isModelLockedForPlan(modelId, serverUsage.planId)) return;
    setModelId((current) =>
      current.startsWith('pollinations:') || current.startsWith('openrouter:')
        ? 'pollinations:openai-fast'
        : 'gemini-3.5-flash-lite'
    );
  }, [serverUsage?.planId, modelId, serverUsage]);

  // Save bundle to IndexedDB whenever state changes (debounced gently).
  // Los mensajes de invitado viven solo en memoria y no se persisten.
  useEffect(() => {
    if (!hydrated || !localUser) return;
    workspaceRef.current = workspace;
    const timer = window.setTimeout(() => {
      void savePersistedBundle({
        version: 2,
        workspace,
        threads,
        projects,
        settings,
        userName,
      }).then((res) => {
        if (!res.ok) {
          showToast({
            kind: 'error',
            label: res.error ?? 'Error al guardar en IndexedDB.',
          });
        }
      });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [hydrated, localUser, workspace, threads, projects, settings, userName, showToast]);

  const openTasksWindow = useCallback(() => {
    setTasksWindowOpen(true);
    setTasksMinimized(false);
    if (typeof window !== 'undefined' && window.location.pathname !== '/tareas') {
      window.history.replaceState(null, '', '/tareas');
    }
  }, []);

  const closeTasksWindow = useCallback(() => {
    setTasksWindowOpen(false);
    setTasksMinimized(false);
    if (typeof window !== 'undefined' && window.location.pathname === '/tareas') {
      window.history.replaceState(null, '', '/');
    }
  }, []);

  const toggleTasksWindow = useCallback(() => {
    if (tasksWindowOpen && !tasksMinimized) closeTasksWindow();
    else openTasksWindow();
  }, [tasksWindowOpen, tasksMinimized, openTasksWindow, closeTasksWindow]);

  const openAgentBuilder = useCallback((initialPrompt?: string) => {
    if (initialPrompt && typeof window !== 'undefined') {
      window.sessionStorage.setItem('orbita_agent_initial_prompt', initialPrompt);
    }
    setAgentBuilderOpen(true);
    if (window.location.pathname !== '/agente') {
      window.history.pushState({}, '', '/agente');
    }
  }, []);

  const closeAgentBuilder = useCallback(() => {
    setAgentBuilderOpen(false);
    if (window.location.pathname === '/agente') {
      window.history.pushState({}, '', '/');
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const isTasksRoute = window.location.pathname === '/tareas';
      const isAgentRoute = window.location.pathname === '/agente';
      const isAdminRoute = window.location.pathname === '/admin';
      setTasksWindowOpen(isTasksRoute);
      setAgentBuilderOpen(isAgentRoute);
      setAdminRouteOpen(isAdminRoute);
      if (isTasksRoute) setTasksMinimized(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Global Cmd/Ctrl+K search, Ctrl/Cmd+Shift+N new chat, Escape close modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setActiveThreadId(null);
        setDraftMessages([]);
        setDraftActivity([]);
        setActiveSection('chat');
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setProjectsOpen(false);
        setSaveCodeModal(null);
        setShareModalOpen(false);
        setExpandedPreview(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const activeThread = useMemo(
    () => (activeThreadId ? threads.find((t) => t.id === activeThreadId) ?? null : null),
    [threads, activeThreadId]
  );

  const activeProject = useMemo(
    () => (activeProjectId ? projects.find((p) => p.id === activeProjectId) ?? null : null),
    [projects, activeProjectId]
  );

  const effectiveChatFolderId = activeThread?.folderId ?? chatFolderId;
  const activeChatFolder = useMemo(
    () =>
      effectiveChatFolderId
        ? workspace.folders.find((f) => f.id === effectiveChatFolderId && !f.deletedAt) ?? null
        : null,
    [workspace.folders, effectiveChatFolderId]
  );
  const activeChatFolderFiles = useMemo(
    () =>
      effectiveChatFolderId
        ? workspace.codeFiles.filter(
            (f) => !f.deletedAt && f.folderId === effectiveChatFolderId && f.useAsContext
          )
        : [],
    [workspace.codeFiles, effectiveChatFolderId]
  );

  const currentMessages =
    localUser && activeThread && !isPrivateMode ? activeThread.messages : draftMessages;
  const currentActivity =
    localUser && activeThread && !isPrivateMode ? activeThread.activity : draftActivity;
  const lowStockCount = useMemo(
    () => workspace.inventory.filter((p) => p.stock <= p.minStock).length,
    [workspace.inventory]
  );

  const threadArtifacts = useMemo(() => {
    const extracted: PreviewArtifact[] = [];
    for (const msg of currentMessages) {
      if (msg.role === 'assistant' && !msg.isError && msg.id !== streamingMessageId) {
        extracted.push(...extractPreviewArtifactsFromMessage(msg.id, msg.content));
      }
    }
    const merged = [...extracted];
    for (const custom of customArtifacts) {
      if (!merged.some((m) => m.id === custom.id)) merged.push(custom);
    }
    return merged;
  }, [currentMessages, streamingMessageId, customArtifacts]);

  const navigateTo = useCallback((section: NavSection) => {
    const allowed: NavSection[] = [
      'chat',
      'carpetas',
      'prompts',
      'historial',
      'precios',
      'mi_plan',
      'ajustes',
      'ayuda',
      'privacidad',
    ];
    setActiveSection(allowed.includes(section) ? section : 'chat');
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  }, []);

  const handleUndoAudit = useCallback(
    (entryId: string) => {
      setWorkspace((prev) => {
        const entry = prev.auditLogs.find((e) => e.id === entryId);
        if (!entry || !entry.undoSnapshot || entry.undone) return prev;
        return {
          ...prev,
          tasks: entry.undoSnapshot.tasks,
          notes: entry.undoSnapshot.notes,
          inventory: entry.undoSnapshot.inventory,
          documents: entry.undoSnapshot.documents,
          transactions: entry.undoSnapshot.transactions ?? prev.transactions,
          budgets: entry.undoSnapshot.budgets ?? prev.budgets,
          movements: entry.undoSnapshot.movements ?? prev.movements,
          codeFiles: entry.undoSnapshot.codeFiles ?? prev.codeFiles,
          auditLogs: prev.auditLogs.map((e) => (e.id === entryId ? { ...e, undone: true } : e)),
        };
      });
      showToast({ kind: 'info', label: 'Cambio deshecho correctamente.' });
    },
    [showToast]
  );

  const pushAudit = useCallback(
    (summary: string, actor: 'agente' | 'usuario', snapshot: WorkspaceCoreSnapshot, toolName?: string) => {
      const entry: AuditLogEntry = {
        id: makeClientId('aud'),
        actor,
        summary,
        toolName,
        undoSnapshot: snapshot,
        createdAt: new Date().toISOString(),
      };
      setWorkspace((prev) => ({
        ...prev,
        auditLogs: [entry, ...prev.auditLogs].slice(0, 60),
      }));
      return entry.id;
    },
    []
  );

  const runAutomationCheck = useCallback(
    (
      baseWs: WorkspaceState,
      event: 'inventory_change' | 'task_check' | 'budget_check' | 'new_document',
      context?: { docTitle?: string }
    ) => {
      const res = evaluateAutomations(baseWs, event, context);
      if (res.newTasks.length === 0 && res.newLogs.length === 0 && res.notifications.length === 0) {
        return;
      }
      setWorkspace((prev) => ({
        ...prev,
        tasks: res.newTasks.length > 0 ? [...res.newTasks, ...prev.tasks] : prev.tasks,
        automationLogs: [...res.newLogs, ...prev.automationLogs].slice(0, 80),
      }));
      if (res.notifications.length > 0) {
        showToast({ kind: 'task', label: res.notifications[0] });
      }
    },
    [showToast]
  );

  const handleChangeTasks = useCallback((tasks: TaskItem[]) => {
    const uid = cloudUid;
    if (uid) {
      const prevMap = new Map(workspaceRef.current.tasks.map((t) => [t.id, t]));
      const changed = tasks.filter((t) => prevMap.get(t.id) !== t).slice(0, 5);
      for (const t of changed) {
        void syncTaskToCloud(uid, t).catch(() => setCloudSyncStatus('error'));
      }
    }
    setWorkspace((prev) => {
      if (tasks.length !== prev.tasks.length) setTaskBumpKey((k) => k + 1);
      return { ...prev, tasks };
    });
  }, [cloudUid]);

  const handleChangeNotes = useCallback((notes: NoteItem[]) => {
    const uid = cloudUid;
    if (uid) {
      const prevMap = new Map(workspaceRef.current.notes.map((n) => [n.id, n]));
      const changed = notes.filter((n) => prevMap.get(n.id) !== n).slice(0, 5);
      for (const n of changed) {
        void syncNoteToCloud(uid, n).catch(() => setCloudSyncStatus('error'));
      }
    }
    setWorkspace((prev) => ({ ...prev, notes }));
  }, [cloudUid]);

  const handleChangeInventory = useCallback(
    (inventory: ProductItem[], nextMovements?: InventoryMovement[]) => {
      setWorkspace((prev) => {
        const updated = {
          ...prev,
          inventory,
          movements: nextMovements ?? prev.movements,
        };
        const autoRes = evaluateAutomations(updated, 'inventory_change');
        if (autoRes.newTasks.length > 0 || autoRes.newLogs.length > 0) {
          return {
            ...updated,
            tasks: [...autoRes.newTasks, ...updated.tasks],
            automationLogs: [...autoRes.newLogs, ...updated.automationLogs].slice(0, 80),
          };
        }
        return updated;
      });
    },
    []
  );

  const handleChangeDocuments = useCallback((documents: GeneratedDocument[]) => {
    setWorkspace((prev) => {
      const isAdded = documents.length > prev.documents.length;
      const updated = { ...prev, documents };
      if (isAdded && documents[0]) {
        const autoRes = evaluateAutomations(updated, 'new_document', { docTitle: documents[0].title });
        if (autoRes.newTasks.length > 0 || autoRes.newLogs.length > 0) {
          return {
            ...updated,
            tasks: [...autoRes.newTasks, ...updated.tasks],
            automationLogs: [...autoRes.newLogs, ...updated.automationLogs].slice(0, 80),
          };
        }
      }
      return updated;
    });
  }, []);

  const handleChangeTransactions = useCallback((transactions: FinanceTransaction[]) => {
    setWorkspace((prev) => ({ ...prev, transactions }));
  }, []);

  const handleChangeBudgets = useCallback((budgets: FinanceBudget[]) => {
    setWorkspace((prev) => ({ ...prev, budgets }));
  }, []);

  const handleChangeMemories = useCallback((memories: BusinessMemoryItem[]) => {
    setWorkspace((prev) => ({ ...prev, memories }));
  }, []);

  const handleChangeRules = useCallback((automations: AutomationRule[]) => {
    setWorkspace((prev) => ({ ...prev, automations }));
  }, []);

  const handleNewChat = useCallback(() => {
    if (isRunning) {
      abortRef.current?.abort();
      setIsRunning(false);
    }
    setActiveThreadId(null);
    setDraftMessages([]);
    setDraftActivity([]);
    setCustomArtifacts([]);
    setSelectedArtifactId(null);
    setPendingConfirmation(null);
    setBrowserUrl('');
    setPreviewPanelOpen(false);
    setActiveSection('chat');
    if (typeof window !== 'undefined' && window.innerWidth < 1024) setSidebarOpen(false);
  }, [isRunning]);

  const handleSelectThread = useCallback(
    (id: string) => {
      if (isRunning) {
        abortRef.current?.abort();
        setIsRunning(false);
      }
      setIsPrivateMode(false);
      setActiveThreadId(id);
      setCustomArtifacts([]);
      setSelectedArtifactId(null);
      setPendingConfirmation(null);
      setBrowserUrl('');
      setPreviewPanelOpen(false);
      setActiveSection('chat');
      if (typeof window !== 'undefined' && window.innerWidth < 1024) setSidebarOpen(false);
    },
    [isRunning]
  );

  const handleOpenRightTab = useCallback(
    (tab: RightPanelTab) => {
      if (tab === 'tasks') navigateTo('tareas');
      else if (tab === 'inventory') navigateTo('inventario');
      else if (tab === 'documents') navigateTo('documentos');
      else {
        setSplitTab('task');
        setPreviewPanelOpen(true);
      }
    },
    [navigateTo]
  );

  const handleOpenInBrowser = useCallback((artifact: PreviewArtifact) => {
    setCustomArtifacts((prev) => (prev.some((a) => a.id === artifact.id) ? prev : [...prev, artifact]));
    setSelectedArtifactId(artifact.id);
    setBrowserUrl('');
    setSplitTab('browser');
    setPreviewPanelOpen(true);
  }, []);

  const handleOpenDocumentPreview = useCallback((doc: GeneratedDocument) => {
    const art = buildDocumentPreviewArtifact(doc);
    setCustomArtifacts((prev) => (prev.some((a) => a.id === art.id) ? prev : [...prev, art]));
    setSelectedArtifactId(art.id);
    setBrowserUrl('');
    setSplitTab('browser');
    setPreviewPanelOpen(true);
  }, []);

  const handleTogglePrivate = useCallback(() => {
    setIsPrivateMode((prev) => {
      const next = !prev;
      setActiveThreadId(null);
      setDraftMessages([]);
      setDraftActivity([]);
      setCustomArtifacts([]);
      setSelectedArtifactId(null);
      setPendingConfirmation(null);
      setPreviewPanelOpen(false);
      return next;
    });
  }, []);

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    setIsRunning(false);
    setStreamingMessageId(null);
    setActiveStatusText('Ejecución detenida');
  }, []);

  const handleSaveMessageAsDoc = useCallback(
    (content: string) => {
      const firstLine =
        content
          .split('\n')
          .find((l) => l.trim().length > 0)
          ?.replace(/^#+\s*/, '')
          .slice(0, 48) || 'Nota exportable';
      const wordCount = content.split(/\s+/).filter(Boolean).length;
      const doc: GeneratedDocument = {
        id: makeClientId('doc'),
        title: firstLine,
        format: 'markdown',
        category: 'Conversación',
        template: 'libre',
        content,
        versions: [{ id: makeClientId('ver'), content, savedAt: new Date().toISOString(), label: 'Desde chat' }],
        createdAt: new Date().toISOString(),
        wordCount,
      };
      setWorkspace((prev) => ({ ...prev, documents: [doc, ...prev.documents] }));
      showToast({
        kind: 'info',
        label: 'Documento guardado en Documentos',
        actionLabel: 'Abrir',
        onAction: () => navigateTo('documentos'),
      });
    },
    [navigateTo, showToast]
  );

  const executeRun = useCallback(
    async (
      promptText: string,
      attachments: AttachmentItem[],
      baseHistory: ChatMessage[],
      targetThreadId: string | null,
      options?: {
        overrideMode?: ChatMode;
        overrideModelId?: ModelId;
        skipUserMessage?: boolean;
        allowPendingTool?: { toolName: string; action: string; args: Record<string, unknown> };
      }
    ) => {
      const runMode = localUser ? options?.overrideMode ?? mode : 'chat';
      const runModelId = localUser ? options?.overrideModelId ?? modelId : 'pollinations:openai-fast';
      const now = new Date().toISOString();

      // Daily soft limit warning
      const todayKey = todayIso();
      const todayCalls = workspaceRef.current.usageRecords.filter((r) =>
        r.createdAt.startsWith(todayKey)
      ).length;
      if (todayCalls >= settings.dailySoftLimit) {
        showToast({
          kind: 'info',
          label: `Alcanzaste tu límite diario orientativo (${settings.dailySoftLimit} solicitudes).`,
        });
      }

      const preSnapshot = makeSnapshot(workspaceRef.current);

      const userMessage: ChatMessage = {
        id: makeClientId('msg'),
        role: 'user',
        content: promptText,
        timestamp: now,
        attachments:
          attachments.length > 0
            ? attachments.map((a) => ({ name: a.name, size: a.size, kind: a.kind }))
            : undefined,
        mode: runMode,
        workMode: settings.workMode,
        modelId: runModelId,
        thinkingLevel,
      };

      // Presupuesto largo: conserva hasta 80 turnos recientes; el servidor recorta
      // y resume lo que no quepa en la ventana del modelo elegido.
      const clipHistoryContent = (raw: string): string => {
        const MAX_HISTORY_CHARS = 48_000;
        if (raw.length <= MAX_HISTORY_CHARS) return raw;
        const marker = '\n[…mensaje recortado…]\n';
        const available = MAX_HISTORY_CHARS - marker.length;
        const head = Math.floor(available * 0.7);
        return raw.slice(0, head) + marker + raw.slice(-(available - head));
      };
      const historyPayload = baseHistory
        .filter((m) => !m.isError)
        .slice(-80)
        .map((m) => ({ role: m.role, content: clipHistoryContent(m.content) }));

      let threadId = targetThreadId;

      if (!options?.skipUserMessage) {
        if (!localUser) {
          // Invitados: conversación efímera en memoria, sin hilo ni persistencia.
          setDraftMessages((prev) => [...prev, userMessage]);
        } else if (isPrivateMode) {
          setDraftMessages([...baseHistory, userMessage]);
        } else if (!threadId) {
          threadId = makeClientId('thr');
          const newThread: ConversationThread = {
            id: threadId,
            title: promptText.slice(0, 48),
            folder: activeChatFolder?.name ?? 'General',
            folderId: activeChatFolder?.id ?? null,
            projectId: activeProjectId ?? undefined,
            messages: [userMessage],
            activity: [],
            createdAt: now,
            updatedAt: now,
          };
          setThreads((prev) => [newThread, ...prev]);
          setActiveThreadId(threadId);
        } else {
          const id = threadId;
          setThreads((prev) =>
            prev.map((t) =>
              t.id === id
                ? { ...t, messages: [...baseHistory, userMessage], updatedAt: now }
                : t
            )
          );
        }
      }

      const appendActivity = (entry: ActivityEntry) => {
        if (isPrivateMode) setDraftActivity((prev) => [...prev, entry]);
        else if (threadId) {
          const id = threadId;
          setThreads((prev) =>
            prev.map((t) => (t.id === id ? { ...t, activity: [...t.activity, entry] } : t))
          );
        }
      };

      const upsertAssistantMessage = (msgId: string, updater: (prev: ChatMessage | undefined) => ChatMessage) => {
        if (!localUser || isPrivateMode) {
          setDraftMessages((prev) => {
            const idx = prev.findIndex((m) => m.id === msgId);
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = updater(copy[idx]);
              return copy;
            }
            return [...prev, updater(undefined)];
          });
        } else if (threadId) {
          const id = threadId;
          setThreads((prev) =>
            prev.map((t) => {
              if (t.id !== id) return t;
              const idx = t.messages.findIndex((m) => m.id === msgId);
              if (idx >= 0) {
                const copy = [...t.messages];
                copy[idx] = updater(copy[idx]);
                return { ...t, messages: copy, updatedAt: new Date().toISOString() };
              }
              return { ...t, messages: [...t.messages, updater(undefined)], updatedAt: new Date().toISOString() };
            })
          );
        }
      };

      if (localUser && runMode === 'chat') incrementLocalAiUsage();
      setIsRunning(true);
      setRunStartedAt(Date.now());
      setLiveToolCalls([]);
      setStreamingMessageId(null);
      setPendingConfirmation(null);
      setActiveStatusText(runMode === 'agent' ? 'Planificando tarea…' : 'Pensando respuesta…');

      const controller = new AbortController();
      abortRef.current = controller;
      const collectedToolCalls: ToolCallSummary[] = [];
      let collectedSources: WebSourceCitation[] = [];
      let stateMutated = false;
      const startedMs = Date.now();
      let streamMsgIdLocal: string | null = null;

      const folderContextParts: string[] = [];
      if (activeChatFolder?.instructions?.trim()) {
        folderContextParts.push(
          `Instrucciones de la carpeta "${activeChatFolder.name}":\n${activeChatFolder.instructions.trim()}`
        );
      }
      for (const f of activeChatFolderFiles.slice(0, 8)) {
        const clip =
          f.content.length > 12_000
            ? `${f.content.slice(0, 12_000)}\n[…archivo recortado; usa project_read_file para leer el resto…]`
            : f.content;
        folderContextParts.push(`Archivo "${f.name}" (${f.language}):\n${clip}`);
      }
      if (activeChatFolderFiles.length > 8) {
        folderContextParts.push(
          `[Hay ${activeChatFolderFiles.length - 8} archivo(s) adicionales en contexto; usa project_list_files y project_read_file para consultarlos.]`
        );
      }
      const folderContextString = folderContextParts.join('\n\n---\n\n').slice(0, 180_000);
      const scopedCodeFolderId = activeChatFolder ? effectiveChatFolderId : null;

      try {
        const response = await fetch('/api/agent/run', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(localTokenRef.current
              ? { Authorization: `Bearer ${localTokenRef.current}` }
              : {}),
          },
          body: JSON.stringify({
            message: promptText,
            history: historyPayload,
            workspace: workspaceRef.current,
            mode: runMode,
            workMode: settings.workMode,
            autonomy: settings.autonomy,
            currency: settings.currency,
            enableWebSearch: settings.enableWebSearch,
            modelId: runModelId,
            thinkingLevel,
            projectInstructions: (activeProject?.instructions ?? '').slice(0, 8_000),
            folderContext: folderContextString || undefined,
            codeFolderId: scopedCodeFolderId,
            attachments: attachments.map((a) => ({
              name: a.name,
              content: a.content,
              type: a.type,
              kind: a.kind,
              dataBase64: a.dataBase64,
            })),
            allowPendingTool: options?.allowPendingTool,
          }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          let errMsg = `Error HTTP ${response.status}`;
          let errCode = '';
          try {
            const errData = (await response.json()) as {
              error?: string;
              code?: string;
              usage?: ServerUsageSnapshot;
              guestRemaining?: number;
            };
            if (errData.error) errMsg = errData.error;
            errCode = errData.code ?? '';
            if (typeof errData.guestRemaining === 'number') {
              setGuestMessagesUsed(Math.max(0, 5 - errData.guestRemaining));
            }
            if (errData.usage) setServerUsage(errData.usage);
          } catch {
            // keep default
          }
          if (errCode === 'LOCAL_AUTH_REQUIRED' || errCode === 'GUEST_LIMIT_REACHED') {
            handleGuestAuthRequired();
          }
          throw new Error(errMsg);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        const processEvent = (eventType: string, rawData: string) => {
          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(rawData) as Record<string, unknown>;
          } catch {
            return;
          }

          if (eventType === 'activity') {
            const entry = payload as unknown as ActivityEntry;
            appendActivity(entry);
            if (entry.kind === 'plan') {
              setActiveStatusText(runMode === 'agent' ? 'Planificando pasos…' : 'Analizando…');
            } else if (entry.kind === 'tool_call') {
              setActiveStatusText(`Ejecutando ${getToolDisplayName(entry.toolName)}`);
              collectedToolCalls.push({
                id: entry.callId ?? entry.id,
                name: entry.toolName ?? entry.title,
                action: entry.action,
                status: 'running',
                summaryText: entry.title,
                args: entry.args,
              });
              setLiveToolCalls([...collectedToolCalls]);
            } else if (entry.kind === 'tool_result') {
              const target = collectedToolCalls.find((t) => t.id === (entry.callId ?? ''));
              if (target) {
                target.status = entry.status === 'error' ? 'error' : 'completed';
                target.durationMs = entry.durationMs;
                target.summaryText = entry.title;
                target.result = entry.result;
                setLiveToolCalls([...collectedToolCalls]);
              }
            }
          } else if (eventType === 'confirmation_required') {
            setPendingConfirmation({
              id: String(payload.id ?? makeClientId('cfm')),
              toolName: String(payload.toolName ?? ''),
              action: String(payload.action ?? ''),
              summary: String(payload.summary ?? '¿Deseas aprobar esta acción?'),
              args: (payload.args && typeof payload.args === 'object'
                ? payload.args
                : {}) as Record<string, unknown>,
              isDestructive: Boolean(payload.isDestructive),
            });
          } else if (eventType === 'sources') {
            if (Array.isArray(payload.sources)) {
              collectedSources = payload.sources as WebSourceCitation[];
            }
          } else if (eventType === 'usage') {
            if (payload.usage && typeof payload.usage === 'object') {
              setServerUsage(payload.usage as ServerUsageSnapshot);
            }
          } else if (eventType === 'guest_usage') {
            const used = Number(payload.used ?? 0);
            const remaining = Number(payload.remaining ?? 0);
            setGuestMessagesUsed(Number.isFinite(used) ? used : Math.max(0, 5 - remaining));
            if (remaining <= 0) handleGuestAuthRequired();
          } else if (eventType === 'state_sync') {
            const updated = payload.workspace as Partial<WorkspaceState> | undefined;
            if (updated) {
              stateMutated = true;
              const prevTasks = workspaceRef.current.tasks.length;
              const prevDocs = workspaceRef.current.documents.length;
              setWorkspace((prev) => {
                let nextCodeFiles = prev.codeFiles;
                if (Array.isArray(updated.codeFiles)) {
                  const returned = updated.codeFiles;
                  const returnedIds = new Set(returned.map((f) => f.id));
                  // Conserva archivos locales que el servidor no alcanzó a serializar.
                  nextCodeFiles = [
                    ...returned,
                    ...prev.codeFiles.filter((f) => !returnedIds.has(f.id)),
                  ];
                }
                return {
                  ...prev,
                  tasks: updated.tasks ?? prev.tasks,
                  notes: updated.notes ?? prev.notes,
                  inventory: updated.inventory ?? prev.inventory,
                  documents: updated.documents ?? prev.documents,
                  movements: updated.movements ?? prev.movements,
                  codeFiles: nextCodeFiles,
                };
              });
              if ((updated.tasks?.length ?? 0) !== prevTasks) {
                setTaskBumpKey((k) => k + 1);
                showToast({
                  kind: 'task',
                  label: 'Tareas actualizadas por el agente',
                  actionLabel: 'Abrir /tareas',
                  onAction: openTasksWindow,
                });
              }
              if ((updated.documents?.length ?? 0) > prevDocs && updated.documents?.[0]) {
                const docArt = buildDocumentPreviewArtifact(updated.documents[0]);
                setCustomArtifacts((prev) =>
                  prev.some((a) => a.id === docArt.id) ? prev : [...prev, docArt]
                );
              }
            }
          } else if (eventType === 'assistant_delta') {
            const msgId = String(payload.msgId ?? makeClientId('msg'));
            const delta = String(payload.delta ?? '');
            streamMsgIdLocal = msgId;
            setStreamingMessageId(msgId);
            upsertAssistantMessage(msgId, (prev) => ({
              id: msgId,
              role: 'assistant',
              content: (prev?.content ?? '') + delta,
              timestamp: prev?.timestamp ?? new Date().toISOString(),
              toolCalls: [...collectedToolCalls],
              mode: runMode,
              workMode: settings.workMode,
              modelId: runModelId,
              thinkingLevel,
            }));
          } else if (eventType === 'assistant_message') {
            const serverMsgId =
              typeof payload.msgId === 'string'
                ? payload.msgId
                : streamMsgIdLocal ?? makeClientId('msg');
            const contentText = String(payload.content ?? '');
            const msgSources = Array.isArray(payload.sources)
              ? (payload.sources as WebSourceCitation[])
              : collectedSources;
            const durationMs =
              typeof payload.durationMs === 'number'
                ? payload.durationMs
                : Date.now() - startedMs;
            const finalModelId: ModelId =
              typeof payload.modelId === 'string' ? (payload.modelId as ModelId) : runModelId;
            const contextInfo =
              payload.contextInfo && typeof payload.contextInfo === 'object'
                ? (payload.contextInfo as ChatMessage['contextInfo'])
                : undefined;
            const tokensIn =
              typeof payload.tokensIn === 'number' ? payload.tokensIn : undefined;
            const tokensOut =
              typeof payload.tokensOut === 'number' ? payload.tokensOut : undefined;
            const finishReason =
              typeof payload.finishReason === 'string' || payload.finishReason === null
                ? (payload.finishReason as string | null)
                : undefined;
            const truncated = Boolean(payload.truncated) || finishReason === 'length';

            upsertAssistantMessage(serverMsgId, () => ({
              id: serverMsgId,
              role: 'assistant',
              content: contentText,
              timestamp: new Date().toISOString(),
              toolCalls: [...collectedToolCalls],
              sources: msgSources.length > 0 ? msgSources : undefined,
              mode: runMode,
              workMode: settings.workMode,
              modelId: finalModelId,
              thinkingLevel,
              durationMs,
              iterations: typeof payload.iterations === 'number' ? payload.iterations : undefined,
              finishReason,
              truncated,
              contextInfo,
              tokensIn,
              tokensOut,
            }));
            setStreamingMessageId(null);

            const previews = extractPreviewArtifactsFromMessage(serverMsgId, contentText);
            if (previews.length > 0) {
              const latest = previews[previews.length - 1];
              setSelectedArtifactId(latest.id);
              setBrowserUrl('');
              setSplitTab('browser');
              setPreviewPanelOpen(true);
              showToast({
                kind: 'preview',
                label: `Vista previa lista: ${latest.title}`,
                actionLabel: 'Expandir',
                onAction: () => setExpandedPreview(latest),
              });
            }

            // Record usage metrics
            const usage: UsageRecord = {
              id: makeClientId('use'),
              modelId: finalModelId,
              mode: runMode,
              durationMs,
              estimatedTokens:
                tokensIn !== undefined || tokensOut !== undefined
                  ? (tokensIn ?? 0) + (tokensOut ?? 0)
                  : Math.ceil((promptText.length + contentText.length) / 4),
              toolCalls: collectedToolCalls.length,
              status: 'ok',
              createdAt: new Date().toISOString(),
            };
            setWorkspace((prev) => ({
              ...prev,
              usageRecords: [usage, ...prev.usageRecords].slice(0, 200),
            }));

            // Audit log with undo snapshot if tools mutated workspace
            if (stateMutated) {
              const auditId = pushAudit(
                `${collectedToolCalls.length} acción(es) ejecutadas: ${promptText.slice(0, 50)}`,
                'agente',
                preSnapshot,
                collectedToolCalls[0]?.name
              );
              showToast({
                kind: 'task',
                label: 'Cambios aplicados en tu espacio.',
                actionLabel: 'Deshacer',
                onAction: () => handleUndoAudit(auditId),
              });
            }
          } else if (eventType === 'error') {
            const errText = String(payload.message ?? 'Error al comunicarse con el modelo.');
            const errId = makeClientId('msg');
            upsertAssistantMessage(errId, () => ({
              id: errId,
              role: 'assistant',
              content: errText,
              timestamp: new Date().toISOString(),
              isError: true,
              errorModelId:
                typeof payload.modelId === 'string' ? (payload.modelId as ModelId) : runModelId,
            }));
            setWorkspace((prev) => ({
              ...prev,
              usageRecords: [
                {
                  id: makeClientId('use'),
                  modelId: runModelId,
                  mode: runMode,
                  durationMs: Date.now() - startedMs,
                  estimatedTokens: 0,
                  toolCalls: collectedToolCalls.length,
                  status: 'error' as const,
                  errorMessage: errText,
                  createdAt: new Date().toISOString(),
                },
                ...prev.usageRecords,
              ].slice(0, 200),
            }));
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const chunks = buffer.split('\n\n');
          buffer = chunks.pop() ?? '';
          for (const chunk of chunks) {
            let eventType = 'message';
            const dataLines: string[] = [];
            for (const line of chunk.split('\n')) {
              if (line.startsWith('event:')) eventType = line.slice(6).trim();
              else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
            }
            if (dataLines.length > 0) processEvent(eventType, dataLines.join('\n'));
          }
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        const message = err instanceof Error ? err.message : 'No se pudo completar la solicitud.';
        const errId = makeClientId('msg');
        upsertAssistantMessage(errId, () => ({
          id: errId,
          role: 'assistant',
          content: message,
          timestamp: new Date().toISOString(),
          isError: true,
          errorModelId: runModelId,
        }));
      } finally {
        setIsRunning(false);
        setStreamingMessageId(null);
        setRunStartedAt(null);
        setLiveToolCalls([]);
        abortRef.current = null;
      }
    },
    [
      activeChatFolder,
      activeChatFolderFiles,
      activeProject?.instructions,
      activeProjectId,
      effectiveChatFolderId,
      handleUndoAudit,
      isPrivateMode,
      mode,
      modelId,
      openTasksWindow,
      pushAudit,
      settings.autonomy,
      settings.currency,
      settings.dailySoftLimit,
      settings.enableWebSearch,
      settings.workMode,
      showToast,
      thinkingLevel,
      localUser,
      handleGuestAuthRequired,
    ]
  );

  const handleSendMessage = useCallback(
    (text: string, attachments: AttachmentItem[], options?: { forceAgentBuilder?: boolean }) => {
      const trimmed = text.trim();
      if (!trimmed || isRunning) return;
      if (!localUser && guestMessagesUsed >= 5) {
        handleGuestAuthRequired();
        return;
      }
      const looksLikeAppRequest =
        options?.forceAgentBuilder ||
        /\b(crea|crear|construye|construir|genera|generar|desarrolla|desarrollar|haz|hacer)\b[\s\S]{0,80}\b(app|aplicaci[oó]n|p[aá]gina|sitio|dashboard|panel|tienda|e-?commerce|api|saas|next\.?js)\b/i.test(
          trimmed
        );
      if (localUser && looksLikeAppRequest) {
        openAgentBuilder(trimmed);
        showToast({
          kind: 'info',
          label: 'Abriendo el agente de apps: creará proyecto, archivos, instalación y vista previa.',
        });
        return;
      }
      setActiveSection('chat');
      void executeRun(trimmed, attachments, currentMessages, activeThreadId);
    },
    [activeThreadId, currentMessages, executeRun, guestMessagesUsed, handleGuestAuthRequired, isRunning, localUser, openAgentBuilder, showToast]
  );

  const handleEditUserMessage = useCallback(
    (messageId: string, newText: string) => {
      if (isRunning) return;
      const idx = currentMessages.findIndex((m) => m.id === messageId);
      if (idx < 0) return;
      const historyBefore = currentMessages.slice(0, idx);
      void executeRun(newText, [], historyBefore, activeThreadId);
    },
    [activeThreadId, currentMessages, executeRun, isRunning]
  );

  const handleApproveConfirmation = useCallback(
    (cfm: PendingConfirmation) => {
      setPendingConfirmation(null);
      void executeRun(`Aprobado: ${cfm.summary}`, [], currentMessages, activeThreadId, {
        skipUserMessage: true,
        allowPendingTool: {
          toolName: cfm.toolName,
          action: cfm.action,
          args: cfm.args,
        },
      });
    },
    [activeThreadId, currentMessages, executeRun]
  );

  const handleRegenerate = useCallback(
    (assistantMessageId: string, overrideModelId?: ModelId) => {
      if (isRunning) return;
      const idx = currentMessages.findIndex((m) => m.id === assistantMessageId);
      if (idx <= 0) return;
      const prevUser = currentMessages
        .slice(0, idx)
        .reverse()
        .find((m) => m.role === 'user');
      if (!prevUser) return;
      const userIdx = currentMessages.findIndex((m) => m.id === prevUser.id);
      const historyBefore = currentMessages.slice(0, userIdx);
      void executeRun(prevUser.content, [], historyBefore, activeThreadId, {
        overrideModelId,
      });
    },
    [activeThreadId, currentMessages, executeRun, isRunning]
  );

  const handleContinueMessage = useCallback(
    (assistantMessageId: string) => {
      if (isRunning) return;
      const idx = currentMessages.findIndex((m) => m.id === assistantMessageId);
      if (idx < 0) return;
      const prevAssistant = currentMessages[idx];
      if (!prevAssistant || prevAssistant.role !== 'assistant') return;
      const historyBefore = currentMessages.slice(0, idx + 1);
      const continuationPrompt =
        'Continúa exactamente donde se cortó tu respuesta anterior. No repitas lo ya escrito ni vuelvas a saludar: empieza por el punto exacto de corte y completa el código o la explicación pendiente (cierra los bloques Markdown que hayan quedado abiertos).';
      void executeRun(continuationPrompt, [], historyBefore, activeThreadId, {
        skipUserMessage: true,
        overrideMode: prevAssistant.mode,
        overrideModelId: prevAssistant.modelId,
      });
    },
    [activeThreadId, currentMessages, executeRun, isRunning]
  );

  const backupPayload = useCallback(
    () => ({
      app: 'orbita',
      version: 3,
      encrypted: false,
      exportedAt: new Date().toISOString(),
      localUser: localUser ? { email: localUser.email, displayName: localUser.displayName } : null,
      workspace,
      threads,
      projects,
      settings,
      userName,
    }),
    [localUser, projects, settings, threads, userName, workspace]
  );

  const handleExportBackup = useCallback(() => {
    setBackupPassword('');
    setBackupPasswordOpen('export');
  }, []);

  const performExportBackup = useCallback(
    async (password: string) => {
      const payload = backupPayload();
      if (password.trim().length >= 8) {
        const envelope = await encryptJsonBackup(payload, password);
        downloadTextFile(
          `orbita-backup-cifrado-${todayIso()}.orbita.json`,
          JSON.stringify(envelope, null, 2),
          'application/json'
        );
        showToast({ kind: 'info', label: 'Backup cifrado descargado.' });
      } else {
        downloadTextFile(
          `orbita-backup-${todayIso()}.json`,
          JSON.stringify(payload, null, 2),
          'application/json'
        );
        showToast({ kind: 'info', label: 'Copia de seguridad JSON descargada (sin cifrar).' });
      }
    },
    [backupPayload, showToast]
  );

  const handleImportBackup = useCallback(
    (jsonText: string) => {
      try {
        const parsed = JSON.parse(jsonText) as unknown;
        if (isEncryptedBackup(parsed)) {
          setPendingBackupText(jsonText);
          setBackupPassword('');
          setBackupPasswordOpen('import');
          return;
        }
        const data = parsed as Partial<{
          workspace: Partial<WorkspaceState>;
          threads: ConversationThread[];
          projects: ProjectItem[];
          settings: Partial<AppSettings>;
          userName: string;
        }>;
        if (data.workspace) setWorkspace(normalizeWorkspace(data.workspace));
        if (Array.isArray(data.threads)) setThreads(data.threads);
        if (Array.isArray(data.projects)) setProjects(data.projects);
        if (data.settings) {
          setSettings((prev) => ({
            ...prev,
            ...data.settings,
            businessProfile: {
              ...prev.businessProfile,
              ...(data.settings?.businessProfile ?? {}),
            },
          }));
        }
        if (typeof data.userName === 'string') setUserName(data.userName);
        showToast({ kind: 'info', label: 'Copia de seguridad restaurada con éxito.' });
      } catch {
        showToast({ kind: 'error', label: 'El archivo JSON no es válido.' });
      }
    },
    [showToast]
  );

  const performImportEncrypted = useCallback(
    async (password: string) => {
      if (!pendingBackupText) return;
      try {
        const envelope = JSON.parse(pendingBackupText) as Parameters<typeof decryptJsonBackup>[0];
        const data = await decryptJsonBackup<{
          workspace?: Partial<WorkspaceState>;
          threads?: ConversationThread[];
          projects?: ProjectItem[];
          settings?: Partial<AppSettings>;
          userName?: string;
        }>(envelope, password);
        if (data.workspace) setWorkspace(normalizeWorkspace(data.workspace));
        if (Array.isArray(data.threads)) setThreads(data.threads);
        if (Array.isArray(data.projects)) setProjects(data.projects);
        if (data.settings) {
          setSettings((prev) => ({
            ...prev,
            ...data.settings,
            businessProfile: { ...prev.businessProfile, ...(data.settings?.businessProfile ?? {}) },
          }));
        }
        if (typeof data.userName === 'string') setUserName(data.userName);
        showToast({ kind: 'info', label: 'Backup cifrado restaurado.' });
        setBackupPasswordOpen(null);
        setPendingBackupText(null);
        setBackupPassword('');
      } catch {
        showToast({ kind: 'error', label: 'Contraseña incorrecta o backup dañado.' });
      }
    },
    [pendingBackupText, showToast]
  );

  const projectMemoryEnsuredRef = useRef<string | null>(null);
  useEffect(() => {
    if (!localUser || !hydrated || !activeChatFolder?.id) return;
    const folderId = activeChatFolder.id;
    if (projectMemoryEnsuredRef.current === folderId) return;
    const folderFiles = workspace.codeFiles.filter((f) => f.folderId === folderId);
    if (findProjectMemoryFile(folderFiles)) {
      projectMemoryEnsuredRef.current = folderId;
      return;
    }
    const memory = buildDefaultProjectMemory(folderFiles, activeChatFolder.name);
    const file: CodeFileItem = {
      id: makeClientId('cod'),
      folderId,
      name: 'orbita.project.md',
      language: 'md',
      content: memory,
      versions: [],
      useAsContext: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setWorkspace((prev) => ({ ...prev, codeFiles: [file, ...prev.codeFiles] }));
    projectMemoryEnsuredRef.current = folderId;
  }, [activeChatFolder, hydrated, localUser, workspace.codeFiles]);

  const notifications = useMemo(
    () => buildTaskNotifications(workspace.tasks),
    [workspace.tasks]
  );
  const unreadNotifications = notifications.filter((n) => !notificationRead[n.id]).length;

  useEffect(() => {
    if (!localUser || notifications.length === 0) return;
    const first = notifications[0];
    if (!first || notificationRead[first.id]) return;
    showBrowserNotification(first.title, first.detail);
  }, [localUser, notifications, notificationRead]);

  const handleRemoveSampleData = useCallback(() => {
    setWorkspace((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => !t.isSample),
      notes: prev.notes.filter((n) => !n.isSample),
      inventory: prev.inventory.filter((p) => !p.isSample),
      documents: prev.documents.filter((d) => !d.isSample),
      transactions: prev.transactions.filter((tx) => !tx.isSample),
    }));
    showToast({ kind: 'info', label: 'Datos de ejemplo eliminados.' });
  }, [showToast]);

  const handleWipeAllData = useCallback(async () => {
    await wipeAllPersistedData();
    setWorkspace(buildEmptyWorkspace());
    setThreads([]);
    setProjects([]);
    setSettings(DEFAULT_SETTINGS);
    setUserName('');
    setActiveThreadId(null);
    setDraftMessages([]);
    setDraftActivity([]);
    showToast({ kind: 'info', label: 'Todos los datos locales fueron eliminados.' });
  }, [showToast]);

  const handleTogglePinThread = useCallback((id: string) => {
    const uid = cloudUid;
    setThreads((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const next = { ...t, pinned: !t.pinned };
        if (uid) void syncThreadMetaToCloud(uid, next).catch(() => setCloudSyncStatus('error'));
        return next;
      })
    );
  }, [cloudUid]);

  const handleTrashThread = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      const uid = cloudUid;
      setThreads((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          const next = { ...t, deletedAt: now };
          if (uid) void syncThreadMetaToCloud(uid, next).catch(() => setCloudSyncStatus('error'));
          return next;
        })
      );
      if (activeThreadId === id) {
        setActiveThreadId(null);
        setDraftMessages([]);
      }
      showToast({
        kind: 'info',
        label: 'Chat movido a la papelera.',
        actionLabel: 'Deshacer',
        onAction: () =>
          setThreads((prev) =>
            prev.map((t) => {
              if (t.id !== id) return t;
              const next = { ...t, deletedAt: null };
              if (uid) void syncThreadMetaToCloud(uid, next).catch(() => setCloudSyncStatus('error'));
              return next;
            })
          ),
      });
    },
    [activeThreadId, cloudUid, showToast]
  );

  const handleRestoreThread = useCallback((id: string) => {
    const uid = cloudUid;
    setThreads((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const next = { ...t, deletedAt: null };
        if (uid) void syncThreadMetaToCloud(uid, next).catch(() => setCloudSyncStatus('error'));
        return next;
      })
    );
    showToast({ kind: 'info', label: 'Chat restaurado.' });
  }, [cloudUid, showToast]);

  const handleDeleteThreadForever = useCallback((id: string) => {
    setThreads((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleBranchFromMessage = useCallback(
    (messageId: string) => {
      const idx = currentMessages.findIndex((m) => m.id === messageId);
      if (idx < 0) return;
      const now = new Date().toISOString();
      const branchedId = makeClientId('thr');
      const sliced = currentMessages.slice(0, idx + 1);
      const branched: ConversationThread = {
        id: branchedId,
        title: `Rama · ${(activeThread?.title ?? 'Chat').slice(0, 36)}`,
        folder: activeThread?.folder ?? 'General',
        folderId: activeThread?.folderId ?? chatFolderId ?? null,
        branchedFromId: activeThread?.id ?? null,
        branchedFromMessageId: messageId,
        messages: sliced,
        activity: [],
        createdAt: now,
        updatedAt: now,
      };
      setThreads((prev) => [branched, ...prev]);
      setActiveThreadId(branchedId);
      setIsPrivateMode(false);
      showToast({ kind: 'info', label: 'Conversación ramificada en un nuevo hilo.' });
    },
    [activeThread, chatFolderId, currentMessages, showToast]
  );

  const handleExportThreadMarkdown = useCallback(() => {
    if (currentMessages.length === 0) return;
    const title = activeThread?.title || 'Conversación Órbita';
    const md = [
      `# ${title}`,
      '',
      ...currentMessages.map(
        (m) => `### ${m.role === 'user' ? 'Tú' : 'Órbita'}\n\n${m.content}\n`
      ),
    ].join('\n');
    downloadTextFile(`${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'chat'}.md`, md, 'text/markdown');
    showToast({ kind: 'info', label: 'Conversación exportada a Markdown (.md).' });
  }, [activeThread, currentMessages, showToast]);

  const handleCreateShareLink = useCallback((thread: ConversationThread): SharedLinkItem => {
    const token = `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
    const link: SharedLinkItem = {
      id: makeClientId('shr'),
      token,
      threadId: thread.id,
      title: thread.title,
      messages: thread.messages.map((m) => ({
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
      })),
      createdAt: new Date().toISOString(),
    };
    setWorkspace((prev) => ({ ...prev, sharedLinks: [link, ...prev.sharedLinks] }));
    if (cloudUid) {
      void publishSharedLinkToCloud(cloudUid, link).catch(() => {
        showToast({ kind: 'error', label: 'No se pudo preparar el enlace compartido.' });
      });
    }
    return link;
  }, [cloudUid, showToast]);

  const handleRevokeShareLink = useCallback((id: string) => {
    const now = new Date().toISOString();
    const target = workspaceRef.current.sharedLinks.find((l) => l.id === id);
    setWorkspace((prev) => ({
      ...prev,
      sharedLinks: prev.sharedLinks.map((l) => (l.id === id ? { ...l, revokedAt: now } : l)),
    }));
    if (cloudUid && target?.token) {
      void revokeSharedLinkInCloud(cloudUid, target.token).catch(() => {
        showToast({ kind: 'error', label: 'No se pudo revocar el enlace compartido.' });
      });
    }
    showToast({ kind: 'info', label: 'Enlace compartido revocado.' });
  }, [cloudUid, showToast]);

  const handleCreateFolder = useCallback(
    (name: string, parentId: string | null, color: string): boolean => {
      const limit = serverUsage?.foldersLimit ?? 3;
      const activeCount = workspaceRef.current.folders.filter((f) => !f.deletedAt).length;
      if (limit !== null && activeCount >= limit) {
        showToast({
          kind: 'error',
          label: `El plan Gratis permite hasta ${limit} carpetas.`,
          actionLabel: 'Ver planes',
          onAction: () => navigateTo('precios'),
        });
        return false;
      }
      const now = new Date().toISOString();
      const folder: FolderItem = {
        id: makeClientId('fld'),
        name,
        parentId,
        color,
        instructions: '',
        createdAt: now,
        updatedAt: now,
      };
      setWorkspace((prev) => ({ ...prev, folders: [...prev.folders, folder] }));
      if (cloudUid) {
        void syncFolderToCloud(cloudUid, folder).catch(() => setCloudSyncStatus('error'));
      }
      setActiveFolderId(folder.id);
      showToast({ kind: 'info', label: `Carpeta "${name}" creada.` });
      return true;
    },
    [cloudUid, navigateTo, serverUsage?.foldersLimit, showToast]
  );

  const handleUpdateFolder = useCallback((id: string, patch: Partial<FolderItem>) => {
    const uid = cloudUid;
    setWorkspace((prev) => ({
      ...prev,
      folders: prev.folders.map((f) => {
        if (f.id !== id) return f;
        const next = { ...f, ...patch, updatedAt: new Date().toISOString() };
        if (uid) void syncFolderToCloud(uid, next).catch(() => setCloudSyncStatus('error'));
        return next;
      }),
    }));
  }, [cloudUid]);

  const handleTrashFolder = useCallback((id: string) => {
    const now = new Date().toISOString();
    const uid = cloudUid;
    setWorkspace((prev) => ({
      ...prev,
      folders: prev.folders.map((f) => {
        if (f.id !== id) return f;
        const next = { ...f, deletedAt: now };
        if (uid) void syncFolderToCloud(uid, next).catch(() => setCloudSyncStatus('error'));
        return next;
      }),
    }));
    if (activeFolderId === id) setActiveFolderId(null);
    showToast({ kind: 'info', label: 'Carpeta movida a la papelera.' });
  }, [activeFolderId, cloudUid, showToast]);

  const handleRestoreFolder = useCallback((id: string) => {
    const uid = cloudUid;
    setWorkspace((prev) => ({
      ...prev,
      folders: prev.folders.map((f) => {
        if (f.id !== id) return f;
        const next = { ...f, deletedAt: null };
        if (uid) void syncFolderToCloud(uid, next).catch(() => setCloudSyncStatus('error'));
        return next;
      }),
    }));
    showToast({ kind: 'info', label: 'Carpeta restaurada.' });
  }, [cloudUid, showToast]);

  const handleDeleteFolderForever = useCallback((id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      folders: prev.folders.filter((f) => f.id !== id),
    }));
  }, []);

  const handleSaveCodeFile = useCallback(
    (payload: {
      id?: string;
      folderId: string | null;
      name: string;
      language: string;
      content: string;
      label?: string;
    }): CodeFileItem => {
      const now = new Date().toISOString();
      const existing = payload.id
        ? workspaceRef.current.codeFiles.find((f) => f.id === payload.id)
        : workspaceRef.current.codeFiles.find(
            (f) => !f.deletedAt && f.folderId === payload.folderId && f.name === payload.name
          );
      if (existing) {
        const nextVersions = [
          ...(existing.versions ?? []),
          {
            id: makeClientId('ver'),
            content: existing.content,
            label: payload.label ?? `v${(existing.versions?.length ?? 0) + 1}`,
            savedAt: now,
          },
        ].slice(-25);
        const updated: CodeFileItem = {
          ...existing,
          name: payload.name,
          language: payload.language,
          content: payload.content,
          versions: nextVersions,
          updatedAt: now,
        };
        setWorkspace((prev) => ({
          ...prev,
          codeFiles: prev.codeFiles.map((f) => (f.id === existing.id ? updated : f)),
        }));
        if (cloudUid) {
          void syncCodeFileToCloud(cloudUid, updated).catch(() => setCloudSyncStatus('error'));
        }
        return updated;
      }
      const created: CodeFileItem = {
        id: makeClientId('cod'),
        folderId: payload.folderId,
        name: payload.name,
        language: payload.language,
        content: payload.content,
        versions: [
          {
            id: makeClientId('ver'),
            content: payload.content,
            label: payload.label ?? 'Versión inicial',
            savedAt: now,
          },
        ],
        useAsContext: false,
        createdAt: now,
        updatedAt: now,
      };
      setWorkspace((prev) => ({ ...prev, codeFiles: [created, ...prev.codeFiles] }));
      if (cloudUid) {
        void syncCodeFileToCloud(cloudUid, created).catch(() => setCloudSyncStatus('error'));
      }
      return created;
    },
    [cloudUid]
  );

  const handleToggleFileContext = useCallback((id: string, enabled: boolean) => {
    const uid = cloudUid;
    setWorkspace((prev) => ({
      ...prev,
      codeFiles: prev.codeFiles.map((f) => {
        if (f.id !== id) return f;
        const next = { ...f, useAsContext: enabled };
        if (uid) void syncCodeFileToCloud(uid, next).catch(() => setCloudSyncStatus('error'));
        return next;
      }),
    }));
  }, [cloudUid]);

  const handleTrashFile = useCallback((id: string) => {
    const now = new Date().toISOString();
    const uid = cloudUid;
    setWorkspace((prev) => ({
      ...prev,
      codeFiles: prev.codeFiles.map((f) => {
        if (f.id !== id) return f;
        const next = { ...f, deletedAt: now };
        if (uid) void syncCodeFileToCloud(uid, next).catch(() => setCloudSyncStatus('error'));
        return next;
      }),
    }));
    showToast({ kind: 'info', label: 'Archivo movido a la papelera.' });
  }, [cloudUid, showToast]);

  const handleRestoreFile = useCallback((id: string) => {
    const uid = cloudUid;
    setWorkspace((prev) => ({
      ...prev,
      codeFiles: prev.codeFiles.map((f) => {
        if (f.id !== id) return f;
        const next = { ...f, deletedAt: null };
        if (uid) void syncCodeFileToCloud(uid, next).catch(() => setCloudSyncStatus('error'));
        return next;
      }),
    }));
  }, [cloudUid]);

  const handleDeleteFileForever = useCallback((id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      codeFiles: prev.codeFiles.filter((f) => f.id !== id),
    }));
  }, []);

  const handleRestoreNote = useCallback((id: string) => {
    const uid = cloudUid;
    setWorkspace((prev) => ({
      ...prev,
      notes: prev.notes.map((n) => {
        if (n.id !== id) return n;
        const next = { ...n, deletedAt: null };
        if (uid) void syncNoteToCloud(uid, next).catch(() => setCloudSyncStatus('error'));
        return next;
      }),
    }));
  }, [cloudUid]);

  const handleDeleteNoteForever = useCallback((id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== id),
    }));
  }, []);

  const handleSavePrompt = useCallback(
    (item: Omit<PromptTemplateItem, 'id' | 'createdAt'>, existingId?: string) => {
      if (existingId) {
        const uid = cloudUid;
        setWorkspace((prev) => ({
          ...prev,
          prompts: prev.prompts.map((p) => {
            if (p.id !== existingId) return p;
            const next = { ...p, ...item };
            if (uid) void syncPromptToCloud(uid, next).catch(() => setCloudSyncStatus('error'));
            return next;
          }),
        }));
        showToast({ kind: 'info', label: 'Prompt actualizado.' });
      } else {
        const created: PromptTemplateItem = {
          ...item,
          id: makeClientId('prm'),
          createdAt: new Date().toISOString(),
        };
        setWorkspace((prev) => ({ ...prev, prompts: [created, ...prev.prompts] }));
        if (cloudUid) {
          void syncPromptToCloud(cloudUid, created).catch(() => setCloudSyncStatus('error'));
        }
        showToast({ kind: 'info', label: 'Prompt guardado en tu biblioteca.' });
      }
    },
    [cloudUid, showToast]
  );

  const handleDeletePrompt = useCallback((id: string) => {
    setWorkspace((prev) => ({ ...prev, prompts: prev.prompts.filter((p) => p.id !== id) }));
    showToast({ kind: 'info', label: 'Prompt eliminado.' });
  }, [showToast]);

  const handleRequestSandboxUpgrade = useCallback(
    async (
      planId: 'pro' | 'ultra',
      gateway: 'sandbox' | 'wompi' | 'payu' | 'mercadopago' | 'epayco'
    ) => {
      try {
        const res = await fetch('/api/payments/sandbox-intent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ planId, gateway }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          reference?: string;
          amountCop?: number;
          planId?: 'pro' | 'ultra';
          gateway?: 'sandbox' | 'wompi' | 'payu' | 'mercadopago' | 'epayco';
          message?: string;
          error?: string;
          createdAt?: string;
        };
        if (!res.ok || !data.ok) {
          showToast({ kind: 'error', label: data.error ?? 'No se pudo registrar la solicitud.' });
          return;
        }
        const record: PaymentRecord = {
          id: makeClientId('pay'),
          reference: data.reference ?? 'ORB-SANDBOX',
          planId: data.planId ?? planId,
          amountCop: data.amountCop ?? (planId === 'ultra' ? 149900 : 59900),
          status: 'pendiente',
          gateway: data.gateway ?? gateway,
          createdAt: data.createdAt ?? new Date().toISOString(),
        };
        setWorkspace((prev) => ({ ...prev, paymentHistory: [record, ...prev.paymentHistory] }));
        showToast({
          kind: 'info',
          label: `Solicitud ${record.reference} registrada en modo prueba (pendiente).`,
          actionLabel: 'Ver mi plan',
          onAction: () => navigateTo('mi_plan'),
        });
      } catch {
        showToast({ kind: 'error', label: 'Sin conexión con el servidor para registrar la prueba.' });
      }
    },
    [navigateTo, showToast]
  );

  if (adminRouteOpen) {
    return (
      <AdminPage
        onBackToChat={() => {
          setAdminRouteOpen(false);
          if (window.location.pathname === '/admin') {
            window.history.pushState({}, '', '/');
          }
        }}
      />
    );
  }

  if (!hydrated) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--bg-canvas)] text-sm text-[var(--text-secondary)]">
        Cargando Órbita…
      </div>
    );
  }

  // Read-only shared conversation viewer (?share=<token>)
  if (shareToken) {
    const shared = workspace.sharedLinks.find((l) => l.token === shareToken) ?? cloudSharedLink ?? undefined;
    const stillCheckingCloud = !workspace.sharedLinks.some((l) => l.token === shareToken) && cloudSharedLink === undefined;
    return (
      <div
        className="min-h-screen w-full overflow-y-auto px-4 py-8 sm:px-8"
        style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
      >
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="flex items-center justify-between border-b pb-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <div>
              <h1 className="font-editorial text-2xl font-medium">
                {shared && !shared.revokedAt ? shared.title : 'Enlace compartido'}
              </h1>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Vista de solo lectura · Órbita
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                window.history.replaceState(null, '', window.location.pathname);
                window.location.reload();
              }}
              className="rounded-xl px-3.5 py-2 text-xs font-semibold"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              Volver a Órbita
            </button>
          </div>
          {stillCheckingCloud ? (
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Buscando conversación compartida…
            </p>
          ) : !shared ? (
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              No se encontró esta conversación compartida o fue revocada.
            </p>
          ) : shared.revokedAt ? (
            <p className="text-sm" style={{ color: 'var(--danger)' }}>
              Este enlace fue revocado por su propietario el{' '}
              {new Date(shared.revokedAt).toLocaleDateString('es-CO')}.
            </p>
          ) : (
            <div className="space-y-4">
              {shared.messages.map((m, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border p-4"
                  style={{
                    backgroundColor: m.role === 'user' ? 'var(--bg-elevated)' : 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    {m.role === 'user' ? 'Usuario' : 'Órbita'}
                  </div>
                  <MarkdownView content={m.content} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (agentBuilderOpen) {
    return (
      <AgentBuilderPage
        clientId={clientIdRef.current}
        onBackToChat={closeAgentBuilder}
        onNotify={(label, kind) => showToast({ label, kind: kind === 'error' ? 'error' : 'info' })}
        isDarkTheme={settings.theme !== 'lunar' && settings.theme !== 'minimal'}
      />
    );
  }

  return (
    <div className="app-shell-bg relative flex h-screen w-screen flex-col overflow-hidden text-[var(--text-primary)] lg:flex-row">
      {/* Mobile backdrop for sidebar */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left collapsible Sidebar */}
      <div
        className={`fixed inset-y-0 left-0 z-40 lg:static lg:z-auto ${
          sidebarOpen ? 'block' : 'hidden'
        }`}
      >
        <Sidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          activeSection={activeSection}
          locale={settings.locale}
          projects={projects}
          activeProjectId={activeProjectId}
          folders={workspace.folders}
          threads={threads}
          activeThreadId={activeThreadId}
          activeFolderId={activeFolderId}
          tasks={workspace.tasks}
          lowStockCount={lowStockCount}
          tasksWindowOpen={tasksWindowOpen}
          taskBumpKey={taskBumpKey}
          userName={userName}
          onNavigate={navigateTo}
          onNewChat={handleNewChat}
          onSelectThread={handleSelectThread}
          onTogglePinThread={handleTogglePinThread}
          onTrashThread={handleTrashThread}
          onOpenFolder={(id) => {
            setActiveFolderId(id);
            navigateTo('carpetas');
          }}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenProjects={() => setProjectsOpen(true)}
          onToggleTasksWindow={toggleTasksWindow}
          onOpenAgentBuilder={openAgentBuilder}
          onUpdateUserName={setUserName}
          localUser={localUser}
          onSignOutLocal={() => void handleLocalSignOut()}
        />
      </div>

      {/* Main Content Area */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden pb-14 lg:pb-0">
        {!isOnline && (
          <div
            role="status"
            className="flex shrink-0 items-center justify-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--warn)]"
          >
            <WifiOff className="h-3.5 w-3.5" />
            <span>{dict.common.offlineBanner}</span>
          </div>
        )}

        <div className="pointer-events-none absolute right-3 top-2 z-[65] lg:right-5">
          <div className="pointer-events-auto relative">
            <button
              type="button"
              onClick={() => setNotificationsOpen((v) => !v)}
              title="Notificaciones"
              aria-label="Abrir notificaciones"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[9px] font-bold text-white">
                  {unreadNotifications}
                </span>
              )}
            </button>
            {notificationsOpen && (
              <div className="absolute right-0 mt-2 w-[min(92vw,360px)] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-2 shadow-2xl">
                <div className="flex items-center justify-between px-2 py-1.5">
                  <p className="text-xs font-semibold">Notificaciones</p>
                  <button
                    type="button"
                    onClick={() => setNotificationsOpen(false)}
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-inset)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">
                      No hay recordatorios pendientes.
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setNotificationRead((prev) => ({ ...prev, [n.id]: true }));
                          setNotificationsOpen(false);
                          if (n.action?.section) navigateTo(n.action.section as NavSection);
                        }}
                        className="w-full rounded-xl px-2.5 py-2 text-left hover:bg-[var(--bg-inset)]"
                      >
                        <p className="text-xs font-semibold text-[var(--text-primary)]">{n.title}</p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-secondary)]">{n.detail}</p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <main className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
          {activeSection === 'inicio' && (
            <HomeDashboard
              userName={userName}
              currency={settings.currency}
              workspace={workspace}
              reduceMotion={settings.reduceMotion}
              showTutorialHint={!settings.tutorialCompleted}
              onNavigate={navigateTo}
              onQuickPrompt={(p) => handleSendMessage(p, [])}
              onStartTutorial={() => setTutorialOpen(true)}
            />
          )}

          {activeSection === 'chat' && (
            <>
              <div
                className={`flex min-w-0 flex-col transition-all duration-300 ${
                  previewPanelOpen ? 'w-full lg:w-1/2' : 'w-full flex-1'
                }`}
              >
                <ChatPanel
                  messages={currentMessages}
                  isRunning={isRunning}
                  activeStatusText={activeStatusText}
                  runStartedAt={runStartedAt}
                  liveToolCalls={liveToolCalls}
                  streamingMessageId={streamingMessageId}
                  pendingConfirmation={pendingConfirmation}
                  userName={userName}
                  mode={mode}
                  workMode={settings.workMode}
                  autonomy={settings.autonomy}
                  enableWebSearch={settings.enableWebSearch}
                  modelId={modelId}
                  thinkingLevel={thinkingLevel}
                  reduceMotion={settings.reduceMotion}
                  readOnly={readOnly}
                  isPrivate={isPrivateMode}
                  activeProject={activeProject}
                  activeFolder={activeChatFolder}
                  activeFolderContextCount={activeChatFolderFiles.length}
                  serverUsage={serverUsage}
                  guestMode={!localUser}
                  guestMessagesUsed={guestMessagesUsed}
                  guestMessageLimit={5}
                  onRequireAuth={handleGuestAuthRequired}
                  sidebarOpen={sidebarOpen}
                  rightPanelOpen={previewPanelOpen}
                  previewCount={threadArtifacts.length}
                  onChangeMode={setMode}
                  onChangeWorkMode={(wm: AgentWorkMode) =>
                    setSettings((s) => ({ ...s, workMode: wm }))
                  }
                  onChangeAutonomy={(lvl: AutonomyLevel) =>
                    setSettings((s) => ({ ...s, autonomy: lvl }))
                  }
                  onToggleWebSearch={() =>
                    setSettings((s) => ({ ...s, enableWebSearch: !s.enableWebSearch }))
                  }
                  onChangeModel={setModelId}
                  onChangeThinkingLevel={setThinkingLevel}
                  onTogglePrivate={handleTogglePrivate}
                  onOpenSidebar={() => setSidebarOpen(true)}
                  onToggleRightPanel={() => {
                    setSplitTab('browser');
                    setPreviewPanelOpen((v) => !v);
                  }}
                  onOpenTasksWindow={openTasksWindow}
                  onSendMessage={(text, attachments) => handleSendMessage(text, attachments)}
                  onEditUserMessage={handleEditUserMessage}
                  onApproveConfirmation={handleApproveConfirmation}
                  onCancelConfirmation={() => setPendingConfirmation(null)}
                  onRegenerate={handleRegenerate}
                  onContinueMessage={handleContinueMessage}
                  onBranchFromMessage={handleBranchFromMessage}
                  onShareThread={activeThread ? () => setShareModalOpen(true) : undefined}
                  onExportMarkdown={handleExportThreadMarkdown}
                  onSaveCodeBlock={(payload) => setSaveCodeModal(payload)}
                  onGoToPricing={() => navigateTo('precios')}
                  onClearFolder={() => setChatFolderId(null)}
                  onSaveMessageAsDoc={handleSaveMessageAsDoc}
                  onStop={handleStop}
                  onSelectTab={handleOpenRightTab}
                  onExpandPreview={setExpandedPreview}
                  onOpenInBrowser={handleOpenInBrowser}
                />
              </div>

              {previewPanelOpen && (
                <div className="fixed inset-y-0 right-0 z-40 w-full max-w-[560px] shadow-2xl lg:static lg:z-auto lg:w-1/2 lg:max-w-none lg:shadow-none">
                  <AgentSplitPanel
                    activeTab={splitTab}
                    onChangeTab={setSplitTab}
                    onClose={() => setPreviewPanelOpen(false)}
                    entries={currentActivity}
                    isRunning={isRunning}
                    activeStatusText={activeStatusText}
                    onClearActivity={() => {
                      if (isPrivateMode || !activeThreadId) setDraftActivity([]);
                      else {
                        setThreads((prev) =>
                          prev.map((t) => (t.id === activeThreadId ? { ...t, activity: [] } : t))
                        );
                      }
                    }}
                    artifacts={threadArtifacts}
                    activeArtifactId={selectedArtifactId}
                    onSelectArtifact={setSelectedArtifactId}
                    recentDocuments={workspace.documents}
                    onOpenDocumentPreview={handleOpenDocumentPreview}
                    onExpandArtifact={setExpandedPreview}
                    onOpenWorkspaceModal={(section) => {
                      if (section === 'tasks') openTasksWindow();
                      else if (section === 'inventory') navigateTo('inventario');
                      else navigateTo('documentos');
                    }}
                    browserUrl={browserUrl}
                    onChangeBrowserUrl={setBrowserUrl}
                  />
                </div>
              )}
            </>
          )}

          {activeSection === 'tareas' && (
            <TasksWorkspace
              tasks={workspace.tasks}
              readOnly={readOnly}
              onChangeTasks={handleChangeTasks}
            />
          )}

          {activeSection === 'notas' && (
            <NotesWorkspace
              notes={workspace.notes}
              tasks={workspace.tasks}
              inventory={workspace.inventory}
              readOnly={readOnly}
              onChangeNotes={handleChangeNotes}
              onRunAiAction={(prompt) => handleSendMessage(prompt, [])}
            />
          )}

          {activeSection === 'finanzas' && (
            <FinanceWorkspace
              transactions={workspace.transactions}
              budgets={workspace.budgets}
              currency={settings.currency}
              readOnly={readOnly}
              onChangeCurrency={(currency: CurrencyCode) =>
                setSettings((s) => ({ ...s, currency }))
              }
              onChangeTransactions={handleChangeTransactions}
              onChangeBudgets={handleChangeBudgets}
            />
          )}

          {activeSection === 'documentos' && (
            <DocumentsWorkspace
              documents={workspace.documents}
              businessProfile={settings.businessProfile}
              readOnly={readOnly}
              onChangeDocuments={handleChangeDocuments}
            />
          )}

          {activeSection === 'inventario' && (
            <InventoryWorkspace
              inventory={workspace.inventory}
              movements={workspace.movements}
              currency={settings.currency}
              readOnly={readOnly}
              onChangeInventory={handleChangeInventory}
            />
          )}

          {activeSection === 'automatizaciones' && (
            <AutomationsWorkspace
              rules={workspace.automations}
              logs={workspace.automationLogs}
              readOnly={readOnly}
              onChangeRules={handleChangeRules}
              onRunNow={() => {
                runAutomationCheck(workspaceRef.current, 'inventory_change');
                runAutomationCheck(workspaceRef.current, 'task_check');
                showToast({ kind: 'info', label: 'Automatizaciones evaluadas.' });
              }}
            />
          )}

          {activeSection === 'historial' && (
            <HistoryWorkspace
              threads={threads}
              onSelectThread={handleSelectThread}
              onChangeThreads={setThreads}
            />
          )}

          {activeSection === 'ajustes' && (
            <SettingsWorkspace
              settings={settings}
              storageEngine={storageEngine}
              memories={workspace.memories}
              auditLogs={workspace.auditLogs}
              usageRecords={workspace.usageRecords}
              onChangeSettings={setSettings}
              onChangeMemories={handleChangeMemories}
              onUndoAudit={handleUndoAudit}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onRemoveSampleData={handleRemoveSampleData}
              onWipeAllData={() => void handleWipeAllData()}
            />
          )}

          {activeSection === 'carpetas' && (
            <FoldersWorkspace
              folders={workspace.folders}
              codeFiles={workspace.codeFiles}
              threads={threads}
              notes={workspace.notes}
              foldersLimit={serverUsage?.foldersLimit ?? 3}
              activeFolderId={activeFolderId}
              onSelectFolder={setActiveFolderId}
              onCreateFolder={handleCreateFolder}
              onUpdateFolder={handleUpdateFolder}
              onTrashFolder={handleTrashFolder}
              onRestoreFolder={handleRestoreFolder}
              onDeleteFolderForever={handleDeleteFolderForever}
              onSaveCodeFile={handleSaveCodeFile}
              onToggleFileContext={handleToggleFileContext}
              onTrashFile={handleTrashFile}
              onRestoreFile={handleRestoreFile}
              onDeleteFileForever={handleDeleteFileForever}
              onRestoreThread={handleRestoreThread}
              onDeleteThreadForever={handleDeleteThreadForever}
              onOpenThread={handleSelectThread}
              onStartChatInFolder={(fid) => {
                setActiveThreadId(null);
                setDraftMessages([]);
                setChatFolderId(fid);
                navigateTo('chat');
              }}
              onRestoreNote={handleRestoreNote}
              onDeleteNoteForever={handleDeleteNoteForever}
              onToast={(msg) => showToast({ kind: 'info', label: msg })}
              onUpgradeClick={() => navigateTo('precios')}
            />
          )}

          {activeSection === 'prompts' && (
            <PromptsWorkspace
              prompts={workspace.prompts}
              onSavePrompt={handleSavePrompt}
              onDeletePrompt={handleDeletePrompt}
              onUsePrompt={(content) => handleSendMessage(content, [])}
            />
          )}

          {activeSection === 'precios' && (
            <PricingView
              currentPlan={serverUsage?.planId ?? 'gratis'}
              onRequestSandboxUpgrade={handleRequestSandboxUpgrade}
              onGoToMyPlan={() => navigateTo('mi_plan')}
            />
          )}

          {activeSection === 'mi_plan' && (
            <MyPlanView
              usage={serverUsage}
              foldersCount={workspace.folders.filter((f) => !f.deletedAt).length}
              payments={workspace.paymentHistory}
              onGoToPricing={() => navigateTo('precios')}
            />
          )}

          {activeSection === 'ayuda' && <HelpView />}
          {activeSection === 'privacidad' && <PrivacyView />}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navegación móvil"
        className="glass-bar fixed inset-x-0 bottom-0 z-30 flex h-14 items-center justify-around border-t border-[var(--border-subtle)] px-1 lg:hidden"
      >
        {(
          [
            { id: 'chat', label: 'Chat', icon: MessageSquare },
            { id: 'carpetas', label: 'Carpetas', icon: FolderOpen },
            { id: 'prompts', label: 'Prompts', icon: BookOpen },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigateTo(id)}
              className={`flex min-w-[64px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[10.5px] ${
                active ? 'font-semibold text-[var(--accent)]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span>{label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="flex min-w-[64px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[10.5px] text-[var(--text-muted)]"
        >
          <Menu className="h-4.5 w-4.5" />
          <span>Más</span>
        </button>
      </nav>

      {/* Toast with optional Undo / Action */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          className="animate-toast-in fixed right-4 bottom-18 z-50 flex items-center gap-2.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] shadow-2xl lg:bottom-5"
        >
          {toast.kind === 'task' ? (
            <CheckSquare className="h-4 w-4 shrink-0 text-[var(--accent)]" />
          ) : toast.kind === 'preview' ? (
            <Eye className="h-4 w-4 shrink-0 text-[var(--accent)]" />
          ) : (
            <RotateCcw className="h-4 w-4 shrink-0 text-[var(--accent)]" />
          )}
          <span className="max-w-[230px] truncate">{toast.label}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                toast.onAction?.();
                setToast(null);
              }}
              className="press-pop rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-fg)] whitespace-nowrap shrink-0"
            >
              {toast.actionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Cerrar notificación"
            className="press-pop rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {guestAuthOpen && !localUser && (
        <div className="fixed inset-0 z-[120] overflow-y-auto bg-black/60 backdrop-blur-sm">
          <LocalAuthGate
            onAuthenticated={handleLocalAuthenticated}
            onClose={() => setGuestAuthOpen(false)}
          />
        </div>
      )}

      {backupPasswordOpen && (
        <div className="fixed inset-0 z-[125] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-5 shadow-2xl">
            <h3 className="text-sm font-semibold">
              {backupPasswordOpen === 'export' ? 'Cifrar backup' : 'Abrir backup cifrado'}
            </h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {backupPasswordOpen === 'export'
                ? 'Usa una contraseña de al menos 8 caracteres. Si la dejas vacía se exportará JSON sin cifrar.'
                : 'Introduce la contraseña con la que cifraste esta copia.'}
            </p>
            <input
              autoFocus
              type="password"
              value={backupPassword}
              onChange={(e) => setBackupPassword(e.target.value)}
              placeholder="Contraseña del backup"
              className="mt-3 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setBackupPasswordOpen(null);
                  setPendingBackupText(null);
                  setBackupPassword('');
                }}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (backupPasswordOpen === 'export') {
                    void performExportBackup(backupPassword).then(() => {
                      setBackupPasswordOpen(null);
                      setBackupPassword('');
                    });
                  } else {
                    void performImportEncrypted(backupPassword);
                  }
                }}
                className="rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-fg)]"
              >
                Continuar
              </button>
            </div>
          </div>
        </div>
      )}

      <PreviewModal artifact={expandedPreview} onClose={() => setExpandedPreview(null)} />

      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        locale={settings.locale}
        threads={threads}
        workspace={workspace}
        onSelectThread={handleSelectThread}
        onNavigate={navigateTo}
        onRunPrompt={(prompt) => handleSendMessage(prompt, [])}
      />

      <ProjectsModal
        open={projectsOpen}
        onClose={() => setProjectsOpen(false)}
        projects={projects}
        activeProjectId={activeProjectId}
        readOnly={readOnly}
        onSelectProject={setActiveProjectId}
        onChangeProjects={setProjects}
      />

      <TutorialModal
        open={tutorialOpen}
        onClose={() => {
          setTutorialOpen(false);
          setSettings((s) => ({ ...s, tutorialCompleted: true }));
        }}
        onLoadClean={() => {
          handleRemoveSampleData();
          setSettings((s) => ({ ...s, tutorialCompleted: true }));
        }}
      />

      <SaveToFolderModal
        open={Boolean(saveCodeModal)}
        code={saveCodeModal?.code ?? ''}
        lang={saveCodeModal?.lang ?? 'txt'}
        folders={workspace.folders}
        onClose={() => setSaveCodeModal(null)}
        onGoToFolders={() => navigateTo('carpetas')}
        onSave={(payload) => {
          handleSaveCodeFile(payload);
          showToast({
            kind: 'info',
            label: `Código guardado como "${payload.name}".`,
            actionLabel: 'Abrir',
            onAction: () => {
              setActiveFolderId(payload.folderId);
              navigateTo('carpetas');
            },
          });
        }}
      />

      <ShareThreadModal
        open={shareModalOpen}
        thread={activeThread}
        sharedLinks={workspace.sharedLinks}
        onClose={() => setShareModalOpen(false)}
        onCreateShareLink={handleCreateShareLink}
        onRevokeShareLink={handleRevokeShareLink}
      />
    </div>
  );
}
