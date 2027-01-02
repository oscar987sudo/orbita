import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  Bug,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Cpu,
  Crown,
  Download,
  ExternalLink,
  FilePlus2,
  Folder,
  Ghost,
  GitBranch,
  Globe,
  HelpCircle,
  LayoutTemplate,
  Loader2,
  Lock,
  Mic,
  MicOff,
  PanelLeft,
  PanelRight,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Share2,
  ShieldAlert,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type {
  AgentWorkMode,
  AttachmentItem,
  AutonomyLevel,
  ChatMessage,
  ChatMode,
  FolderItem,
  ModelId,
  PendingConfirmation,
  ProjectItem,
  RightPanelTab,
  ServerUsageSnapshot,
  ThinkingLevel,
  ToolCallSummary,
} from '../types';
import {
  AVAILABLE_MODELS,
  getModelOption,
  isModelConfigured,
  isModelLockedForPlan,
  providerLabel,
  type ModelOption,
  type OpenProviderAvailability,
} from '../lib/models';
import { QUICK_CATEGORIES, SLASH_SKILLS, type QuickCategory } from '../lib/skills';
import {
  getActionDisplayLabel,
  getToolDisplayName,
  makeClientId,
  sanitizeSafeUrl,
} from '../lib/utils';
import type { PreviewArtifact } from '../lib/codePreview';
import { MarkdownView } from './MarkdownView';
import { AiUsagePill } from './AiUsagePill';
import { AgentCreditMeter } from './AgentCreditMeter';
import { OrbitaMark } from './OrbitaMark';
import { OrbitalVisualizer } from './OrbitalVisualizer';

interface ChatPanelProps {
  messages: ChatMessage[];
  isRunning: boolean;
  activeStatusText: string;
  runStartedAt: number | null;
  liveToolCalls: ToolCallSummary[];
  streamingMessageId: string | null;
  pendingConfirmation: PendingConfirmation | null;
  userName: string;
  mode: ChatMode;
  workMode: AgentWorkMode;
  autonomy: AutonomyLevel;
  enableWebSearch: boolean;
  modelId: ModelId;
  thinkingLevel: ThinkingLevel;
  reduceMotion: boolean;
  readOnly?: boolean;
  isPrivate: boolean;
  activeProject?: ProjectItem | null;
  activeFolder?: FolderItem | null;
  activeFolderContextCount?: number;
  serverUsage?: ServerUsageSnapshot | null;
  guestMode?: boolean;
  guestMessagesUsed?: number;
  guestMessageLimit?: number;
  onRequireAuth?: () => void;
  sidebarOpen: boolean;
  rightPanelOpen: boolean;
  previewCount: number;
  cloudSyncStatus?: 'idle' | 'syncing' | 'synced' | 'error';
  onChangeMode: (mode: ChatMode) => void;
  onChangeWorkMode: (wm: AgentWorkMode) => void;
  onChangeAutonomy: (level: AutonomyLevel) => void;
  onToggleWebSearch: () => void;
  onChangeModel: (modelId: ModelId) => void;
  onChangeThinkingLevel: (level: ThinkingLevel) => void;
  onTogglePrivate: () => void;
  onOpenSidebar: () => void;
  onToggleRightPanel: () => void;
  onOpenTasksWindow: () => void;
  onSendMessage: (text: string, attachments: AttachmentItem[]) => void;
  onEditUserMessage: (messageId: string, newText: string) => void;
  onApproveConfirmation: (confirmation: PendingConfirmation) => void;
  onCancelConfirmation: () => void;
  onRegenerate: (assistantMessageId: string, overrideModelId?: ModelId) => void;
  onContinueMessage?: (assistantMessageId: string) => void;
  onBranchFromMessage?: (messageId: string) => void;
  onShareThread?: () => void;
  onExportMarkdown?: () => void;
  onSaveCodeBlock?: (payload: { code: string; lang: string }) => void;
  onGoToPricing?: () => void;
  onClearFolder?: () => void;
  onSaveMessageAsDoc: (content: string) => void;
  onStop: () => void;
  onSelectTab: (tab: RightPanelTab) => void;
  onExpandPreview: (artifact: PreviewArtifact) => void;
  onOpenInBrowser: (artifact: PreviewArtifact) => void;
}

const CATEGORY_ICONS: Record<QuickCategory['id'], React.ComponentType<{ className?: string }>> = {
  codigo: Code2,
  debug: Bug,
  ui_web: LayoutTemplate,
  arquitectura: Cpu,
  ayuda: HelpCircle,
};

const CATEGORY_HINTS: Record<QuickCategory['id'], string> = {
  codigo: 'Fragmentos y lógica',
  debug: 'Errores y stack traces',
  ui_web: 'Apps con vista previa',
  arquitectura: 'Diseño de sistemas',
  ayuda: 'Dudas generales',
};

const FEATURED_OPEN_MODEL_IDS: ModelId[] = [
  'pollinations:meta/llama-4-maverick',
  'pollinations:deepseek/deepseek-v4.1-flash-1017',
  'openrouter:nvidia/nemotron-3.5-lightning:free',
  'pollinations:mistralai/mistral-large-4',
  'pollinations:openai-fast',
];

function formatTokenCount(tokens: number): string {
  const n = Math.max(0, Math.round(tokens));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  if (n >= 1_000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

const THINKING_LABELS: Record<ThinkingLevel, { label: string; desc: string }> = {
  minimal: { label: 'Mínimo', desc: 'Instantáneo sin pausa' },
  low: { label: 'Rápido', desc: 'Ágil y directo' },
  medium: { label: 'Medio', desc: 'Equilibrado' },
  high: { label: 'Profundo', desc: 'Análisis detallado' },
};

function toolToTab(_toolName: string): RightPanelTab {
  return 'activity';
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function LiveElapsedTimer({ startedAt }: { startedAt: number | null }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!startedAt) {
      setElapsed(0);
      return;
    }
    const tick = () => setElapsed((Date.now() - startedAt) / 1000);
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [startedAt]);

  return (
    <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
      {elapsed.toFixed(1)}s
    </span>
  );
}

export function ChatPanel({
  messages,
  isRunning,
  activeStatusText,
  runStartedAt,
  liveToolCalls,
  streamingMessageId,
  pendingConfirmation,
  userName,
  mode,
  workMode,
  autonomy,
  enableWebSearch,
  modelId,
  thinkingLevel,
  reduceMotion,
  readOnly = false,
  isPrivate,
  activeProject,
  activeFolder,
  activeFolderContextCount = 0,
  serverUsage,
  guestMode = false,
  guestMessagesUsed = 0,
  guestMessageLimit = 5,
  onRequireAuth,
  sidebarOpen,
  rightPanelOpen,
  previewCount,
  cloudSyncStatus = 'idle',
  onChangeMode,
  onChangeAutonomy,
  onToggleWebSearch,
  onChangeModel,
  onChangeThinkingLevel,
  onTogglePrivate,
  onOpenSidebar,
  onToggleRightPanel,
  onOpenTasksWindow,
  onSendMessage,
  onEditUserMessage,
  onApproveConfirmation,
  onCancelConfirmation,
  onRegenerate,
  onContinueMessage,
  onBranchFromMessage,
  onShareThread,
  onExportMarkdown,
  onSaveCodeBlock,
  onGoToPricing,
  onClearFolder,
  onSaveMessageAsDoc,
  onStop,
  onSelectTab,
  onExpandPreview,
  onOpenInBrowser,
}: ChatPanelProps) {
  const activeModel = getModelOption(modelId);
  const currentPlanId = serverUsage?.planId ?? 'gratis';
  const activeModelPlanLocked = isModelLockedForPlan(activeModel, currentPlanId);
  const geminiModels = AVAILABLE_MODELS.filter((m) => m.provider === 'gemini');
  const freeOpenModels = AVAILABLE_MODELS.filter(
    (m) => m.provider === 'pollinations' && !m.requiresKey
  );
  const openrouterModels = AVAILABLE_MODELS.filter((m) => m.provider === 'openrouter');
  const pollinationsKeyModels = AVAILABLE_MODELS.filter(
    (m) => m.provider === 'pollinations' && Boolean(m.requiresKey)
  );
  const featuredModels = FEATURED_OPEN_MODEL_IDS.map((id) => getModelOption(id)).filter(
    (opt) => !isModelLockedForPlan(opt, currentPlanId)
  );
  const [providerAvailability, setProviderAvailability] =
    useState<OpenProviderAvailability | null>(null);
  const canUseWebSearch = activeModel.provider === 'gemini' && activeModel.supportsTools;
  // El respaldo ante errores respeta el plan: GLM es premium y no se ofrece a Gratis.
  const glmFallbackLocked = isModelLockedForPlan(
    'openrouter:z-ai/glm-5.3:free',
    currentPlanId
  );
  const recommendedOpenFallbackId: ModelId =
    providerAvailability?.openrouter && !glmFallbackLocked
      ? 'openrouter:z-ai/glm-5.3:free'
      : providerAvailability?.openrouter
        ? 'openrouter:nvidia/nemotron-3.5-lightning:free'
        : 'pollinations:openai-fast';

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<QuickCategory['id'] | null>(null);
  const [showThinkingMenu, setShowThinkingMenu] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [expandedToolIds, setExpandedToolIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedDocId, setSavedDocId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');

  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isEmpty = messages.length === 0;

  useEffect(() => {
    if (!isEmpty) {
      endRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'end' });
    }
  }, [messages, isRunning, pendingConfirmation, isEmpty, reduceMotion]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowThinkingMenu(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowThinkingMenu(false);
        setEditingMsgId(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            openProviders?: { pollinationsKey?: boolean; openrouter?: boolean };
          } | null
        ) => {
          if (cancelled || !data?.openProviders) return;
          setProviderAvailability({
            pollinationsKey: Boolean(data.openProviders.pollinationsKey),
            openrouter: Boolean(data.openProviders.openrouter),
          });
        }
      )
      .catch(() => {
        // Si el health check falla se permite intentar cualquier modelo; el servidor validará la clave.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const slashQuery = input.startsWith('/') && !input.includes(' ') ? input.toLowerCase() : null;
  const matchingSkills = useMemo(() => {
    if (slashQuery === null) return [];
    const term = slashQuery.slice(1);
    return SLASH_SKILLS.filter(
      (s) =>
        s.command.toLowerCase().includes(term) ||
        s.title.toLowerCase().includes(term) ||
        s.description.toLowerCase().includes(term)
    );
  }, [slashQuery]);

  useEffect(() => {
    setSlashIndex(0);
  }, [slashQuery]);

  const resizeTextarea = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  };

  const applySkill = (promptTemplate: string, recommendedMode: ChatMode) => {
    setInput(promptTemplate);
    onChangeMode(recommendedMode);
    setTimeout(() => {
      textareaRef.current?.focus();
      resizeTextarea(textareaRef.current);
    }, 0);
  };

  const guestRemaining = Math.max(0, guestMessageLimit - guestMessagesUsed);
  const guestExhausted = guestMode && guestRemaining <= 0;

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isRunning) return;
    if (guestExhausted) {
      onRequireAuth?.();
      return;
    }
    onSendMessage(trimmed, attachments);
    setInput('');
    setAttachments([]);
    setSelectedCategory(null);
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (matchingSkills.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((i) => (i + 1) % matchingSkills.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((i) => (i - 1 + matchingSkills.length) % matchingSkills.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const picked = matchingSkills[slashIndex];
        if (picked) applySkill(picked.promptTemplate, picked.recommendedMode);
        return;
      }
      if (e.key === 'Escape') {
        setInput('');
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    files.slice(0, 4).forEach((file) => {
      const isImage = file.type.startsWith('image/');
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const maxSize = isImage || isPdf ? 4 * 1024 * 1024 : 500 * 1024;
      if (file.size > maxSize) {
        setVoiceNote(`"${file.name}" supera el tamaño máximo permitido.`);
        setTimeout(() => setVoiceNote(null), 3000);
        return;
      }

      const reader = new FileReader();
      if (isImage || isPdf) {
        reader.onload = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          const commaIdx = dataUrl.indexOf(',');
          const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
          if (base64) {
            setAttachments((prev) => [
              ...prev.slice(0, 3),
              {
                id: makeClientId('att'),
                name: file.name,
                size: file.size,
                type: file.type || (isPdf ? 'application/pdf' : 'image/png'),
                kind: isPdf ? 'pdf' : 'image',
                content: '',
                dataBase64: base64,
              },
            ]);
          }
        };
        reader.readAsDataURL(file);
      } else {
        reader.onload = () => {
          const text = typeof reader.result === 'string' ? reader.result : '';
          if (text) {
            setAttachments((prev) => [
              ...prev.slice(0, 3),
              {
                id: makeClientId('att'),
                name: file.name,
                size: file.size,
                type: file.type || 'text/plain',
                kind: 'text',
                content: text,
              },
            ]);
          }
        };
        reader.readAsText(file);
      }
    });
    e.target.value = '';
  };

  const toggleVoice = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNote('Tu navegador no admite dictado por voz directo.');
      setTimeout(() => setVoiceNote(null), 2600);
      return;
    }
    try {
      const recognition = new SpeechRec();
      recognition.lang = 'es-ES';
      recognition.interimResults = false;
      recognition.continuous = false;
      recognition.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript ?? '';
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
          setTimeout(() => resizeTextarea(textareaRef.current), 0);
        }
      };
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);
      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
    }
  };

  const toggleSpeak = (msgId: string, text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setVoiceNote('Tu navegador no admite lectura en voz alta.');
      setTimeout(() => setVoiceNote(null), 2600);
      return;
    }
    if (speakingMsgId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/```[\s\S]*?```/g, ' bloque de código omitido ').replace(/[#*_`]/g, '');
    const utter = new SpeechSynthesisUtterance(cleaned.slice(0, 1800));
    utter.lang = 'es-CO';
    utter.onend = () => setSpeakingMsgId(null);
    utter.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utter);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1600);
    } catch {
      // ignore
    }
  };

  const handleSaveDoc = (id: string, text: string) => {
    onSaveMessageAsDoc(text);
    setSavedDocId(id);
    setTimeout(() => setSavedDocId((c) => (c === id ? null : c)), 2000);
  };

  const greetingText = useMemo(() => {
    const trimmedName = userName.trim();
    return trimmedName ? `Hola, ${trimmedName}` : '¿Qué construimos hoy?';
  }, [userName]);

  const greetingSubtitle = useMemo(() => {
    const trimmedName = userName.trim();
    return trimmedName
      ? '¿Qué construimos hoy? Los agentes abiertos gratuitos tienen contexto largo, razonamiento y archivos del proyecto; también puedes usar Gemini con herramientas locales.'
      : 'Elige un agente abierto gratuito con contexto largo y archivos del proyecto, o Gemini con herramientas locales, y empieza a crear.';
  }, [userName]);

  const activeCategoryObj = QUICK_CATEGORIES.find((c) => c.id === selectedCategory) ?? null;
  const activeToolRunning = [...liveToolCalls].reverse().find((t) => t.status === 'running')?.name;

  const renderModelOption = (opt: ModelOption) => {
    const selected = modelId === opt.id;
    const configured = isModelConfigured(opt, providerAvailability);
    const planLocked = isModelLockedForPlan(opt, currentPlanId);
    const unavailable = !configured;
    return (
      <button
        key={opt.id}
        type="button"
        disabled={unavailable}
        title={
          !configured && opt.requiresKey
            ? `Añade ${opt.requiresKey} al archivo .env del servidor para usar este modelo.`
            : planLocked
              ? `Disponible en el plan ${opt.requiredPlan === 'ultra' ? 'Ultra' : 'Pro'} o superior.`
              : undefined
        }
        onClick={() => {
          if (!configured) return;
          if (planLocked) {
            onGoToPricing?.();
            setShowThinkingMenu(false);
            return;
          }
          onChangeModel(opt.id);
          setShowThinkingMenu(false);
        }}
        className={`flex w-full items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
          selected
            ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
            : unavailable
              ? 'cursor-not-allowed text-[var(--text-secondary)] opacity-55'
              : planLocked
                ? 'text-[var(--text-secondary)] hover:bg-[var(--bg-inset)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-inset)]'
        }`}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-[var(--text-primary)]">{opt.label}</span>
            {opt.badge && (
              <span
                className="rounded-full px-1.5 py-px text-[9.5px] font-semibold"
                style={
                  opt.badge === 'Gratis'
                    ? {
                        backgroundColor: 'color-mix(in srgb, var(--ok) 16%, transparent)',
                        color: 'var(--ok)',
                      }
                    : opt.badge === 'Pro' || opt.badge === 'Ultra'
                      ? {
                          backgroundColor: 'color-mix(in srgb, #f59e0b 18%, transparent)',
                          color: '#b45309',
                        }
                      : opt.badge === 'Abierto'
                        ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
                        : { backgroundColor: 'var(--bg-inset)', color: 'var(--text-muted)' }
                }
              >
                {opt.badge}
              </span>
            )}
            {planLocked && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-px text-[9.5px] font-semibold text-amber-700 dark:text-amber-300">
                <Crown className="h-2.5 w-2.5" /> Premium
              </span>
            )}
            {opt.contextLabel && (
              <span className="text-[10px] text-[var(--text-muted)]">{opt.contextLabel}</span>
            )}
            {opt.provider !== 'gemini' && opt.supportsTools && (
              <span
                title="Puede listar, leer y escribir archivos de tus carpetas de código"
                className="inline-flex items-center gap-0.5 rounded-full bg-[var(--accent-soft)] px-1.5 py-px text-[9.5px] font-medium text-[var(--accent)]"
              >
                <Code2 className="h-2.5 w-2.5" /> Archivos
              </span>
            )}
            {opt.provider !== 'gemini' && opt.supportsThinking && (
              <span
                title="Permite ajustar la profundidad de razonamiento"
                className="inline-flex items-center gap-0.5 rounded-full bg-[var(--bg-inset)] px-1.5 py-px text-[9.5px] font-medium text-[var(--text-secondary)]"
              >
                <Sparkles className="h-2.5 w-2.5" /> Razonamiento
              </span>
            )}
            {!configured && opt.requiresKey && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-inset)] px-1.5 py-px text-[9.5px] font-medium text-[var(--text-muted)]">
                <Lock className="h-2.5 w-2.5" /> Falta {opt.requiresKey}
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] leading-snug text-[var(--text-muted)]">{opt.description}</p>
        </div>
        {selected ? (
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
        ) : planLocked ? (
          <Crown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
        ) : !configured ? (
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
        ) : null}
      </button>
    );
  };

  const composerElement = (
    <form onSubmit={handleSubmit} className="relative w-full">
      {matchingSkills.length > 0 && (
        <div
          role="listbox"
          aria-label="Habilidades y comandos"
          className="animate-step-in absolute bottom-full left-0 right-0 z-30 mb-2 max-h-72 overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1.5 shadow-2xl"
        >
          <p className="px-3 py-1.5 text-[11px] font-medium text-[var(--text-muted)]">
            Habilidades disponibles (Enter para insertar)
          </p>
          {matchingSkills.map((skill, idx) => (
            <button
              key={skill.id}
              type="button"
              onClick={() => applySkill(skill.promptTemplate, skill.recommendedMode)}
              className={`flex w-full items-start gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                idx === slashIndex
                  ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-inset)]'
              }`}
            >
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono font-medium text-[var(--accent)]">{skill.command}</span>
                  <span className="font-medium text-[var(--text-primary)]">{skill.title}</span>
                </div>
                <p className="mt-0.5 truncate text-[11.5px] text-[var(--text-muted)]">
                  {skill.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {activeModelPlanLocked && (
        <div
          role="alert"
          className="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/[0.09] px-3 py-2 text-[11.5px] text-[var(--text-primary)]"
        >
          <Crown className="h-4 w-4 shrink-0 text-amber-500" />
          <span className="min-w-[200px] flex-1 leading-snug">
            <strong>{activeModel.shortLabel}</strong> es un agente premium disponible en Pro y
            Ultra. Puedes cambiar a un agente abierto gratuito o ver los planes.
          </span>
          <button
            type="button"
            onClick={() => onChangeModel('pollinations:openai-fast')}
            className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold hover:border-[var(--accent)]"
          >
            Usar Nemotron gratis
          </button>
          {onGoToPricing && (
            <button
              type="button"
              onClick={onGoToPricing}
              className="rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-fg)]"
            >
              Ver planes
            </button>
          )}
        </div>
      )}

      {guestMode && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
          <span>
            Modo prueba: <strong>{guestRemaining}</strong> de {guestMessageLimit} mensajes gratis.
            El agente, archivos y memoria del chat se activan al crear cuenta.
          </span>
          <button
            type="button"
            onClick={onRequireAuth}
            className="rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-fg)]"
          >
            Iniciar sesión / crear cuenta
          </button>
        </div>
      )}

      {/* Clean mode switcher above composer: Chat de ayuda | Agente de código */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[var(--text-muted)]">
        <div className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 shadow-sm">
          <button
            type="button"
            onClick={() => onChangeMode('chat')}
            className={`inline-flex items-center gap-1.5 rounded-[10px] px-2.5 py-1 text-[11px] font-semibold transition-all ${
              mode === 'chat'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <HelpCircle className="h-3 w-3" />
            Chat de ayuda
          </button>
          <button
            type="button"
            onClick={() => (guestMode ? onRequireAuth?.() : onChangeMode('agent'))}
            title={guestMode ? 'Crea una cuenta para usar el agente de código' : undefined}
            className={`inline-flex items-center gap-1.5 rounded-[10px] px-2.5 py-1 text-[11px] font-semibold transition-all ${
              mode === 'agent' && !guestMode
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Code2 className="h-3 w-3" />
            Agente de código
            {guestMode && <Lock className="h-3 w-3" />}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="hidden items-center gap-1 rounded-lg bg-[var(--bg-surface)] px-2 py-1 text-[10.5px] text-[var(--text-muted)] md:inline-flex">
            {activeModel.provider !== 'gemini' && activeModel.supportsTools ? (
              <>
                <Code2 className="h-3 w-3 text-[var(--accent)]" />
                Archivos activos
              </>
            ) : activeModel.supportsTools ? (
              <>
                <Sparkles className="h-3 w-3 text-[var(--accent)]" />
                Herramientas
              </>
            ) : (
              <>
                <Zap className="h-3 w-3 text-[var(--ok)]" />
                Respuesta directa
              </>
            )}
          </span>
          <AiUsagePill
            planId={currentPlanId}
            serverUsage={serverUsage}
            modelLabel={activeModel.shortLabel}
            contextLabel={activeModel.contextLabel}
            guestMode={guestMode}
            guestUsed={guestMessagesUsed}
            guestLimit={guestMessageLimit}
          />
          {!guestMode && <AgentCreditMeter />}
          <button
            type="button"
            onClick={() => (guestMode ? onRequireAuth?.() : onToggleWebSearch())}
            disabled={!canUseWebSearch && !guestMode}
            title={
              canUseWebSearch
                ? 'Buscar información en la web y mostrar fuentes'
                : 'La búsqueda web está disponible en modelos Gemini'
            }
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-40 ${
              enableWebSearch && canUseWebSearch
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Globe className="h-3 w-3" />
            Web {enableWebSearch && canUseWebSearch ? 'activa' : 'apagada'}
          </button>
        </div>
      </div>

      <div className="composer-glow rounded-[24px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 pt-3.5 pb-2.5 shadow-[var(--shadow-card)] transition-all duration-200 focus-within:border-[var(--accent)]">
        {attachments.length > 0 && (
          <div className="mb-2.5 flex flex-wrap gap-2">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
              >
                <Paperclip className="h-3 w-3 text-[var(--accent)]" />
                <span className="max-w-[160px] truncate">{att.name}</span>
                {att.kind && att.kind !== 'text' && (
                  <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                    {att.kind}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                  aria-label="Quitar archivo"
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          ref={textareaRef}
          rows={isEmpty ? 2 : 1}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            resizeTextarea(e.target);
          }}
          onKeyDown={handleKeyDown}
          disabled={isRunning || readOnly || guestExhausted}
          placeholder={
            guestExhausted
              ? 'Crear cuenta gratuita para continuar…'
              : readOnly
                ? 'Modo solo lectura activo.'
                : mode === 'agent' && !guestMode
                  ? 'Describe la app, función o bug que quieres resolver (escribe / para comandos)…'
                  : 'Pregunta cualquier duda o pega tu código (escribe / para comandos)…'
          }
          aria-label="Escribe tu mensaje"
          className="max-h-44 min-h-[28px] w-full resize-none bg-transparent text-[15px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none disabled:opacity-60"
        />

        {!guestMode && (
          <div className="mt-2">
            <AgentCreditMeter variant="bar" />
          </div>
        )}

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.csv,.json,.log,.pdf,.js,.ts,.tsx,.jsx,.py,.html,.htm,.css,.scss,.sql,.sh,.xml,.svg,.yml,.yaml,image/png,image/jpeg,image/webp"
              multiple
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              onClick={() => (guestMode ? onRequireAuth?.() : fileInputRef.current?.click())}
              disabled={readOnly}
              title={guestMode ? 'Crea una cuenta para adjuntar archivos' : 'Adjuntar código, texto, CSV, JSON, PDF o imagen'}
              aria-label="Adjuntar archivo"
              className="press-pop flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <Plus className="h-[18px] w-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => (guestMode ? onRequireAuth?.() : fileInputRef.current?.click())}
              disabled={readOnly}
              className="hidden items-center gap-1 rounded-lg px-2 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)] sm:inline-flex"
            >
              <Paperclip className="h-3.5 w-3.5" />
              <span>Adjuntar</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => (guestMode ? onRequireAuth?.() : setShowThinkingMenu((v) => !v))}
                aria-haspopup="listbox"
                aria-expanded={showThinkingMenu}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs transition-colors ${
                  showThinkingMenu
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: activeModel.supportsTools
                      ? 'var(--accent)'
                      : 'var(--ok)',
                  }}
                />
                <span className="font-semibold text-[var(--text-primary)]">
                  {activeModel.shortLabel}
                </span>
                {activeModel.supportsThinking ? (
                  <span className="hidden text-[var(--text-muted)] sm:inline">
                    {THINKING_LABELS[thinkingLevel].label}
                  </span>
                ) : (
                  <span className="hidden font-medium text-[var(--ok)] sm:inline">Abierto</span>
                )}
                <ChevronDown
                  className={`h-3 w-3 text-[var(--text-muted)] transition-transform ${
                    showThinkingMenu ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showThinkingMenu && (
                <div
                  role="listbox"
                  aria-label="Seleccionar modelo"
                  className="animate-float-window absolute bottom-full right-0 z-30 mb-2 w-[min(88vw,360px)] overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-[var(--shadow-float)]"
                >
                  <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                      Modelos disponibles
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                      <Zap className="h-2.5 w-2.5" />
                      {providerLabel(activeModel.provider)}
                    </span>
                  </div>
                  <div className="max-h-[min(60vh,420px)] overflow-y-auto p-1.5">
                    <p className="px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)]">
                      Gemini · herramientas y web
                    </p>
                    {geminiModels.map(renderModelOption)}

                    <p className="mt-2 border-t border-[var(--border-subtle)] px-2.5 pt-2 pb-1 text-[11px] font-semibold text-[var(--text-muted)]">
                      Agentes abiertos · OpenRouter (OPENROUTER_API_KEY)
                    </p>
                    <p className="px-2.5 pb-1 text-[10.5px] leading-snug text-[var(--text-muted)]">
                      GLM 5.3 es premium (Pro/Ultra); Nemotron y Gemma siguen gratis con contexto largo y archivos del proyecto.
                    </p>
                    {openrouterModels.map(renderModelOption)}

                    <p className="mt-2 border-t border-[var(--border-subtle)] px-2.5 pt-2 pb-1 text-[11px] font-semibold text-[var(--text-muted)]">
                      Abiertos gratis · sin clave (Pollinations)
                    </p>
                    {freeOpenModels.map(renderModelOption)}

                    <p className="mt-2 border-t border-[var(--border-subtle)] px-2.5 pt-2 pb-1 text-[11px] font-semibold text-[var(--text-muted)]">
                      Abiertos con POLLINATIONS_API_KEY
                    </p>
                    <p className="px-2.5 pb-1 text-[10.5px] leading-snug text-[var(--text-muted)]">
                      DeepSeek y Qwen con contexto largo y archivos; GLM Flash es premium Pro/Ultra (requiere saldo o Quest).
                    </p>
                    {pollinationsKeyModels.map(renderModelOption)}

                    {activeModel.supportsThinking && (
                      <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
                        <p className="px-2.5 pb-1 text-[11px] font-semibold text-[var(--text-muted)]">
                          Profundidad de razonamiento
                        </p>
                        <div className="grid grid-cols-4 gap-1 px-1.5 pb-1">
                          {(['minimal', 'low', 'medium', 'high'] as const).map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => {
                                onChangeThinkingLevel(lvl);
                                setShowThinkingMenu(false);
                              }}
                              className={`rounded-md py-1 text-[11px] font-medium transition-colors ${
                                thinkingLevel === lvl
                                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                  : 'bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {THINKING_LABELS[lvl].label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => (guestMode ? onRequireAuth?.() : toggleVoice())}
              title={guestMode ? 'Crea una cuenta para usar voz' : isListening ? 'Detener dictado' : 'Dictar por voz'}
              aria-label={isListening ? 'Detener dictado por voz' : 'Iniciar dictado por voz'}
              className={`press-pop flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                isListening
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            {isRunning ? (
              <button
                type="button"
                onClick={onStop}
                title="Detener agente"
                aria-label="Detener agente"
                className="btn-primary-touch flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--danger)] text-white"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <button
                type={guestExhausted ? 'button' : 'submit'}
                onClick={guestExhausted ? onRequireAuth : undefined}
                disabled={!guestExhausted && (!input.trim() || readOnly)}
                title={guestExhausted ? 'Crear cuenta para continuar' : 'Enviar mensaje'}
                aria-label={guestExhausted ? 'Crear cuenta para continuar' : 'Enviar mensaje'}
                className="btn-primary-touch flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {guestExhausted ? <Lock className="h-4 w-4" /> : <ArrowUp className="h-4 w-4 stroke-[2.5]" />}
              </button>
            )}
          </div>
        </div>
      </div>

      {voiceNote && (
        <p className="mt-2 text-center text-[11px] text-[var(--accent)]">{voiceNote}</p>
      )}
    </form>
  );

  return (
    <section
      aria-label="Chat de Órbita"
      className="flex h-full min-h-0 flex-1 flex-col bg-[var(--bg-canvas)]"
    >
      {/* Minimal Top Bar */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4">
        <div className="flex items-center gap-2 min-w-0">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={onOpenSidebar}
              title="Mostrar barra lateral"
              aria-label="Mostrar barra lateral"
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
          )}
          {activeProject && (
            <span className="truncate text-xs font-medium text-[var(--text-secondary)]">
              {activeProject.name}
            </span>
          )}
          {activeFolder && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-0.5 text-xs text-[var(--text-primary)]">
              <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: activeFolder.color }} />
              <span className="max-w-[140px] truncate font-medium">{activeFolder.name}</span>
              {activeFolderContextCount > 0 && (
                <span className="text-[10.5px] text-[var(--accent)]">
                  · {activeFolderContextCount} archivo(s)
                </span>
              )}
              {onClearFolder && (
                <button
                  type="button"
                  onClick={onClearFolder}
                  aria-label="Salir del contexto de carpeta"
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          )}
          {isPrivate && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--accent)]">
              <Ghost className="h-3.5 w-3.5" />
              Chat temporal (no se guarda)
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {!isEmpty && onShareThread && (
            <button
              type="button"
              onClick={onShareThread}
              title="Compartir con enlace revocable"
              aria-label="Compartir conversación"
              className="press-pop rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
            >
              <Share2 className="h-4 w-4" />
            </button>
          )}
          {!isEmpty && onExportMarkdown && (
            <button
              type="button"
              onClick={onExportMarkdown}
              title="Exportar conversación a Markdown (.md)"
              aria-label="Exportar a Markdown"
              className="press-pop rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
            >
              <Download className="h-4 w-4" />
            </button>
          )}
          {!isEmpty && (
            <button
              type="button"
              onClick={() => window.print()}
              title="Exportar conversación a PDF"
              aria-label="Exportar a PDF"
              className="press-pop rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
            >
              <Printer className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onTogglePrivate}
            title={
              isPrivate
                ? 'Salir de chat temporal'
                : 'Activar chat temporal (no se guarda en el historial)'
            }
            aria-label="Alternar chat temporal"
            className={`press-pop rounded-lg p-1.5 ${
              isPrivate
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Ghost className="h-4 w-4" />
          </button>

          {(previewCount > 0 || rightPanelOpen) && (
            <button
              type="button"
              onClick={onToggleRightPanel}
              title="Mostrar u ocultar vista previa de app/código"
              aria-label="Mostrar u ocultar vista previa"
              className={`press-pop animate-step-in inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                rightPanelOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent)]/35'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]'
              }`}
            >
              <PanelRight className="h-4 w-4" />
              <span className="hidden sm:inline">Preview</span>
              {previewCount > 0 && (
                <span className="font-mono text-[11px] text-[var(--accent)] tabular-nums">
                  {previewCount}
                </span>
              )}
            </button>
          )}

        </div>
      </div>

      {/* Server quota warning / limit banner (80% / 100%) */}
      {serverUsage?.warning80 && (
        <div
          role="status"
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs"
          style={{
            borderColor: serverUsage.limitReached ? 'var(--danger)' : 'var(--warn)',
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-primary)',
          }}
        >
          <span>
            {serverUsage.limitReached
              ? 'Alcanzaste el 100% de tus solicitudes de IA del mes. Tus carpetas y datos guardados siguen accesibles.'
              : 'Has superado el 80% de tu cuota mensual de IA.'}
          </span>
          {onGoToPricing && (
            <button
              type="button"
              onClick={onGoToPricing}
              className="rounded-lg px-2.5 py-1 text-[11px] font-semibold"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              Ver planes
            </button>
          )}
        </div>
      )}

      {/* Main Content */}
      {isEmpty ? (
        <div className="chat-hero relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-5 pb-12 pt-6">
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <div className="hero-grid" />
            <div className="hero-orb hero-orb-1" />
            <div className="hero-orb hero-orb-2" />
          </div>
          <div className="relative z-10 w-full max-w-[740px]">
            <div className="animate-hero-1 mb-6 flex flex-col items-center text-center">
              <span className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--glass-bg,var(--bg-surface))]/80 px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)] backdrop-blur">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--ok)] opacity-60" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[var(--ok)]" />
                </span>
                Chat y agente de código en español
              </span>
              <div className="flex items-center justify-center gap-4">
                <OrbitaMark size={50} className="shrink-0" animate={!reduceMotion} />
                <h1 className="font-editorial text-balance text-3xl font-normal tracking-tight text-[var(--text-primary)] sm:text-[40px]">
                  {greetingText}
                </h1>
              </div>
              <p className="mt-3 max-w-xl text-balance text-sm leading-relaxed text-[var(--text-secondary)]">
                {greetingSubtitle}
              </p>
            </div>

            <div className="animate-hero-2">{composerElement}</div>

            <div className="animate-hero-3 mt-3.5 flex flex-wrap items-center justify-center gap-1.5">
              <span className="mr-1 text-[11px] font-medium text-[var(--text-muted)]">
                Agentes abiertos gratis:
              </span>
              {featuredModels.map((opt) => {
                const configured = isModelConfigured(opt, providerAvailability);
                const selected = modelId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!configured}
                    title={
                      configured
                        ? opt.description
                        : `Añade ${opt.requiresKey} al servidor para usar este modelo`
                    }
                    onClick={() => onChangeModel(opt.id)}
                    className={`card-touch inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : configured
                          ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                          : 'cursor-not-allowed border-dashed border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)] opacity-70'
                    }`}
                  >
                    {!configured && <Lock className="h-2.5 w-2.5" />}
                    {opt.shortLabel}
                  </button>
                );
              })}
            </div>

            <div className="animate-hero-3 mt-5 flex flex-wrap items-center justify-center gap-2">
              {QUICK_CATEGORIES.map((cat) => {
                const Icon = CATEGORY_ICONS[cat.id];
                const isSelected = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(isSelected ? null : cat.id)}
                    title={CATEGORY_HINTS[cat.id]}
                    className={`card-touch inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-medium ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 ${
                        isSelected ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                      }`}
                    />
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {activeCategoryObj && (
              <div className="animate-float-window mx-auto mt-4 max-w-xl overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-float)]">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                    {activeCategoryObj.label} · sugerencias
                  </span>
                  <span className="text-[10.5px] text-[var(--text-muted)]">
                    {CATEGORY_HINTS[activeCategoryObj.id]}
                  </span>
                </div>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {activeCategoryObj.prompts.map((promptText, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onSendMessage(promptText, attachments)}
                      className="press-pop flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-[13px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
                    >
                      <span className="leading-snug">{promptText}</span>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-8" aria-live="polite">
            <div id="orbita-print-area" className="mx-auto flex max-w-[740px] flex-col gap-6 pb-6">
              {messages.map((msg) => {
                if (msg.role === 'user') {
                  const isEditing = editingMsgId === msg.id;
                  return (
                    <div key={msg.id} className="group animate-step-in flex flex-col items-end">
                      <div className="max-w-[88%] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-[15px] leading-relaxed text-[var(--text-primary)]">
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="mb-2 flex flex-wrap gap-1.5">
                            {msg.attachments.map((a, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 rounded bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]"
                              >
                                <Paperclip className="h-3 w-3 text-[var(--accent)]" />
                                {a.name}
                              </span>
                            ))}
                          </div>
                        )}
                        {isEditing ? (
                          <div className="flex min-w-[240px] flex-col gap-2">
                            <textarea
                              autoFocus
                              rows={3}
                              value={editingDraft}
                              onChange={(e) => setEditingDraft(e.target.value)}
                              className="w-full resize-none rounded-lg border border-[var(--accent)] bg-[var(--bg-inset)] p-2 text-sm text-[var(--text-primary)] focus:outline-none"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingMsgId(null)}
                                className="rounded px-2.5 py-1 text-xs text-[var(--text-muted)]"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (editingDraft.trim()) {
                                    onEditUserMessage(msg.id, editingDraft.trim());
                                  }
                                  setEditingMsgId(null);
                                }}
                                className="rounded bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-[var(--accent-fg)]"
                              >
                                Guardar y reenviar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                        )}
                      </div>
                      {!isEditing && !isRunning && !readOnly && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsgId(msg.id);
                            setEditingDraft(msg.content);
                          }}
                          className="mt-1 inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--text-primary)] group-hover:opacity-100 focus-visible:opacity-100"
                        >
                          <Pencil className="h-3 w-3" /> Editar
                        </button>
                      )}
                    </div>
                  );
                }

                const isTraceOpen = Boolean(expandedToolIds[msg.id]);
                const failedModel = msg.errorModelId ?? modelId;
                const altGeminiId: ModelId =
                  failedModel === 'gemini-3.5-flash-lite'
                    ? 'gemini-helium'
                    : 'gemini-3.5-flash-lite';
                const altGeminiOpt = getModelOption(altGeminiId);
                const isStreamingThis = streamingMessageId === msg.id;

                return (
                  <div key={msg.id} className="animate-step-in flex flex-col items-start">
                    {msg.toolCalls && msg.toolCalls.length > 0 && (
                      <div className="mb-3 w-full">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedToolIds((prev) => ({
                              ...prev,
                              [msg.id]: !prev[msg.id],
                            }))
                          }
                          className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                          <span>
                            {msg.toolCalls.length}{' '}
                            {msg.toolCalls.length === 1
                              ? 'herramienta ejecutada'
                              : 'herramientas ejecutadas'}
                          </span>
                          {msg.durationMs !== undefined && (
                            <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                              · {(msg.durationMs / 1000).toFixed(1)}s
                            </span>
                          )}
                          {isTraceOpen ? (
                            <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          )}
                        </button>

                        {isTraceOpen && (
                          <div className="mt-2 flex flex-col gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-xs">
                            {msg.toolCalls.map((tc) => (
                              <div
                                key={tc.id}
                                className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-inset)]"
                              >
                                <button
                                  type="button"
                                  onClick={() => onSelectTab(toolToTab(tc.name))}
                                  className="flex min-w-0 items-center gap-2 text-left"
                                >
                                  {tc.status === 'error' ? (
                                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[var(--danger)]" />
                                  ) : (
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--ok)]" />
                                  )}
                                  <span className="font-medium text-[var(--text-primary)]">
                                    {getToolDisplayName(tc.name)}
                                  </span>
                                  {tc.action && (
                                    <span className="truncate text-[var(--text-muted)]">
                                      · {getActionDisplayLabel(tc.action)}
                                    </span>
                                  )}
                                </button>
                                <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                                  {tc.durationMs !== undefined ? `${tc.durationMs} ms` : ''}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {msg.isError ? (
                      <div
                        role="alert"
                        className="flex w-full flex-col gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/[0.08] px-4 py-3 text-sm text-[var(--text-primary)]"
                      >
                        <div className="flex items-start gap-2.5">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" />
                          <p className="leading-relaxed">{msg.content}</p>
                        </div>
                        <div className="flex flex-wrap gap-2 pl-6">
                          <button
                            type="button"
                            onClick={() => {
                              onChangeModel(altGeminiId);
                              onRegenerate(msg.id, altGeminiId);
                            }}
                            className="rounded-lg bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-[var(--accent-fg)]"
                          >
                            Probar con {altGeminiOpt.shortLabel}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onChangeModel(recommendedOpenFallbackId);
                              onRegenerate(msg.id, recommendedOpenFallbackId);
                            }}
                            className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium text-[var(--text-primary)]"
                          >
                            Reintentar con {getModelOption(recommendedOpenFallbackId).shortLabel}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="w-full">
                        <MarkdownView
                          content={msg.content}
                          isStreaming={isStreamingThis}
                          sourceMessageId={msg.id}
                          onExpandPreview={onExpandPreview}
                          onOpenInBrowser={onOpenInBrowser}
                          onSaveCodeBlock={onSaveCodeBlock}
                        />
                        {isStreamingThis && (
                          <span aria-hidden="true" className="animate-stream-cursor" />
                        )}

                        {msg.truncated && !isStreamingThis && (
                          <div
                            role="status"
                            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/[0.08] px-3.5 py-2.5 text-xs text-[var(--text-primary)]"
                          >
                            <span className="flex min-w-0 items-start gap-2">
                              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                              <span className="leading-snug">
                                La respuesta se cortó porque alcanzó el límite de salida del modelo
                                {msg.finishReason === 'length' ? ' (finish_reason: length)' : ''}.
                              </span>
                            </span>
                            {onContinueMessage && (
                              <button
                                type="button"
                                onClick={() => onContinueMessage(msg.id)}
                                disabled={isRunning || readOnly}
                                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--accent-fg)] disabled:opacity-40"
                              >
                                <RefreshCw className="h-3 w-3" />
                                Continuar respuesta
                              </button>
                            )}
                          </div>
                        )}

                        {msg.sources && msg.sources.length > 0 && (
                          <div className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                            <p className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                              Fuentes consultadas
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {msg.sources.map((src, idx) => {
                                const safeHref = sanitizeSafeUrl(src.url);
                                if (!safeHref) return null;
                                return (
                                  <a
                                    key={`${src.url}-${idx}`}
                                    href={safeHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-1 text-[11px] text-[var(--accent)] hover:underline"
                                  >
                                    <span className="max-w-[200px] truncate">
                                      {src.title || safeHref}
                                    </span>
                                    <ExternalLink className="h-3 w-3 shrink-0" />
                                  </a>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {!isStreamingThis && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1 text-xs text-[var(--text-muted)]">
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="press-pop inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-[var(--ok)]" />
                                  <span>Copiado</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copiar</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleSpeak(msg.id, msg.content)}
                              className="press-pop inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
                            >
                              {speakingMsgId === msg.id ? (
                                <>
                                  <VolumeX className="h-3.5 w-3.5 text-[var(--accent)]" />
                                  <span>Detener</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="h-3.5 w-3.5" />
                                  <span>Escuchar</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleSaveDoc(msg.id, msg.content)}
                              className="press-pop inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
                            >
                              {savedDocId === msg.id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-[var(--ok)]" />
                                  <span>Guardado</span>
                                </>
                              ) : (
                                <>
                                  <FilePlus2 className="h-3.5 w-3.5" />
                                  <span>Guardar .md</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => onRegenerate(msg.id)}
                              disabled={isRunning || readOnly}
                              className="press-pop inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)] disabled:opacity-40"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              <span>Regenerar</span>
                            </button>

                            {onBranchFromMessage && (
                              <button
                                type="button"
                                onClick={() => onBranchFromMessage(msg.id)}
                                disabled={isRunning}
                                title="Ramificar conversación desde aquí"
                                className="press-pop inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)] disabled:opacity-40"
                              >
                                <GitBranch className="h-3.5 w-3.5" />
                                <span>Ramificar</span>
                              </button>
                            )}

                            {msg.modelId && (
                              <span className="ml-2 text-[11px]">
                                {getModelOption(msg.modelId).shortLabel}
                              </span>
                            )}
                            {msg.durationMs !== undefined && (
                              <span className="font-mono text-[11px] tabular-nums">
                                · {(msg.durationMs / 1000).toFixed(1)}s
                              </span>
                            )}
                            {msg.contextInfo && (
                              <span
                                title={`Contexto enviado: ${msg.contextInfo.usedTokens.toLocaleString('es-CO')} de ${msg.contextInfo.maxInputTokens.toLocaleString('es-CO')} tokens de entrada (ventana ${msg.contextInfo.windowTokens.toLocaleString('es-CO')}). Historial: ${msg.contextInfo.historyMessagesIncluded} de ${msg.contextInfo.historyMessagesTotal} mensajes incluidos; ${msg.contextInfo.compactedMessages} resumidos.`}
                                className="ml-2 inline-flex flex-wrap items-center gap-1 text-[11px] text-[var(--text-muted)]"
                              >
                                <span>
                                  ~{formatTokenCount(msg.contextInfo.usedTokens)} tokens de contexto
                                </span>
                                {msg.contextInfo.fallbackUsed && (
                                  <span className="rounded-full bg-[var(--accent-soft)] px-1.5 py-px text-[10px] font-medium text-[var(--accent)]">
                                    respaldo automático
                                    {msg.contextInfo.requestedModelLabel
                                      ? ` de ${msg.contextInfo.requestedModelLabel}`
                                      : ''}
                                  </span>
                                )}
                                {msg.contextInfo.compactedMessages > 0 && (
                                  <span>· {msg.contextInfo.compactedMessages} mensajes resumidos</span>
                                )}
                                {msg.contextInfo.truncatedMessages > 0 && (
                                  <span>· {msg.contextInfo.truncatedMessages} recortado(s)</span>
                                )}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Pending Confirmation Card */}
              {pendingConfirmation && (
                <div
                  role="alertdialog"
                  aria-label="Confirmar acción del agente"
                  className={`animate-step-in rounded-2xl border p-4 shadow-lg ${
                    pendingConfirmation.isDestructive
                      ? 'border-rose-500/45 bg-rose-500/[0.08]'
                      : 'border-[var(--accent)]/40 bg-[var(--bg-surface)]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <ShieldAlert
                      className={`mt-0.5 h-5 w-5 shrink-0 ${
                        pendingConfirmation.isDestructive
                          ? 'text-[var(--danger)]'
                          : 'text-[var(--accent)]'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        Confirmación requerida
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {pendingConfirmation.summary}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onApproveConfirmation(pendingConfirmation)}
                          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white ${
                            pendingConfirmation.isDestructive
                              ? 'bg-[var(--danger)]'
                              : 'bg-[var(--accent)]'
                          }`}
                        >
                          Aprobar y ejecutar
                        </button>
                        <button
                          type="button"
                          onClick={onCancelConfirmation}
                          className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Live progress card with Orbital visualizer */}
              {isRunning && !streamingMessageId && (
                <div className="animate-step-in overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <OrbitaMark size={28} animate={!reduceMotion} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                            {activeStatusText}
                          </span>
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent)]" />
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {activeModel.label} · {mode === 'agent' ? 'Modo Agente' : 'Modo Chat'}
                        </p>
                      </div>
                    </div>
                    <LiveElapsedTimer startedAt={runStartedAt} />
                  </div>

                  {mode === 'agent' && (
                    <div className="mt-2 flex justify-center">
                      <OrbitalVisualizer
                        compact
                        isRunning
                        reduceMotion={reduceMotion}
                        activeToolName={activeToolRunning}
                      />
                    </div>
                  )}

                  {liveToolCalls.length > 0 && (
                    <div className="mt-3 flex flex-col gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                      {liveToolCalls.map((tc) => (
                        <div
                          key={tc.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            {tc.status === 'running' ? (
                              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent)]" />
                            ) : tc.status === 'error' ? (
                              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[var(--danger)]" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--ok)]" />
                            )}
                            <span className="truncate font-medium text-[var(--text-primary)]">
                              {tc.status === 'running'
                                ? `Ejecutando ${getToolDisplayName(tc.name)}`
                                : tc.summaryText}
                            </span>
                          </div>
                          {tc.durationMs !== undefined && (
                            <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                              {tc.durationMs} ms
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div ref={endRef} />
            </div>
          </div>

          <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 pt-2 pb-4 sm:px-8">
            <div className="mx-auto max-w-[740px]">
              {composerElement}
              <p className="mt-2 text-center text-[11px] text-[var(--text-muted)]">
                Órbita puede cometer errores. Revisa y prueba el código antes de usarlo en producción.
              </p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
