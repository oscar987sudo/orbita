import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  ListChecks,
  Loader2,
  Maximize2,
  Monitor,
  RotateCw,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import type { ActivityEntry, GeneratedDocument, SplitPanelTab } from '../types';
import type { PreviewArtifact } from '../lib/codePreview';
import { downloadTextFile, formatTime, getActionDisplayLabel, getToolDisplayName, sanitizeSafeUrl } from '../lib/utils';
import { OrbitaMark } from './OrbitaMark';
import { OrbitalVisualizer } from './OrbitalVisualizer';

interface AgentSplitPanelProps {
  activeTab: SplitPanelTab;
  onChangeTab: (tab: SplitPanelTab) => void;
  onClose: () => void;
  entries: ActivityEntry[];
  isRunning: boolean;
  activeStatusText: string;
  onClearActivity: () => void;
  artifacts: PreviewArtifact[];
  activeArtifactId: string | null;
  onSelectArtifact: (id: string) => void;
  recentDocuments: GeneratedDocument[];
  onOpenDocumentPreview: (doc: GeneratedDocument) => void;
  onExpandArtifact: (artifact: PreviewArtifact) => void;
  onOpenWorkspaceModal: (section: 'tasks' | 'inventory' | 'documents') => void;
  browserUrl: string;
  onChangeBrowserUrl: (url: string) => void;
}

function normalizeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('orbita://')) return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(trimmed)
      ? `https://${trimmed}`
      : '';
  if (!candidate) return null;
  return sanitizeSafeUrl(candidate);
}

export function AgentSplitPanel({
  activeTab,
  onChangeTab,
  onClose,
  entries,
  isRunning,
  activeStatusText,
  onClearActivity,
  artifacts,
  activeArtifactId,
  onSelectArtifact,
  recentDocuments,
  onOpenDocumentPreview,
  onExpandArtifact,
  onOpenWorkspaceModal,
  browserUrl,
  onChangeBrowserUrl,
}: AgentSplitPanelProps) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [urlInput, setUrlInput] = useState('');
  const [externalUrl, setExternalUrl] = useState<string | null>(null);
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [browserView, setBrowserView] = useState<'preview' | 'code'>('preview');
  const [reloadKey, setReloadKey] = useState(0);
  const [copied, setCopied] = useState(false);

  const activeArtifact =
    (activeArtifactId ? artifacts.find((a) => a.id === activeArtifactId) : null) ??
    artifacts[artifacts.length - 1] ??
    null;

  // Keep address bar synced when active artifact or external URL changes
  useEffect(() => {
    if (browserUrl && !browserUrl.startsWith('orbita://')) {
      setExternalUrl(browserUrl);
      setUrlInput(browserUrl);
    } else if (activeArtifact) {
      setExternalUrl(null);
      setUrlInput(`orbita://preview/${activeArtifact.filename}`);
      setBrowserView('preview');
    } else {
      setExternalUrl(null);
      setUrlInput('');
    }
  }, [activeArtifact, browserUrl]);

  const handleNavigate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = urlInput.trim();
    if (!cleaned || cleaned.startsWith('orbita://')) {
      setExternalUrl(null);
      onChangeBrowserUrl('');
      setReloadKey((k) => k + 1);
      return;
    }
    const valid = normalizeExternalUrl(cleaned);
    if (valid) {
      setExternalUrl(valid);
      onChangeBrowserUrl(valid);
      setReloadKey((k) => k + 1);
    }
  };

  const handleCopyCode = async () => {
    if (!activeArtifact) return;
    try {
      await navigator.clipboard.writeText(activeArtifact.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleDownload = () => {
    if (!activeArtifact) return;
    const mime =
      activeArtifact.kind === 'html'
        ? 'text/html'
        : activeArtifact.kind === 'svg'
          ? 'image/svg+xml'
          : 'text/plain';
    downloadTextFile(activeArtifact.filename, activeArtifact.code, mime);
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toolCallsCount = entries.filter((e) => e.kind === 'tool_call').length;
  const visibleEntries = entries.filter((e) => e.kind !== 'tool_result' || e.status === 'error' || Boolean(e.title));

  return (
    <aside
      aria-label="Panel dividido del agente"
      className="animate-drawer-in flex h-full w-full flex-col border-l border-white/[0.08] bg-[#0C131F]"
    >
      {/* Clean Preview-First Header: Navegador | Tarea */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0A101B] px-3">
        <div className="flex items-center rounded-lg bg-[#141F32] p-0.5">
          <button
            type="button"
            onClick={() => onChangeTab('browser')}
            className={`press-pop inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              activeTab === 'browser'
                ? 'bg-[#2563EB] text-[#F8FAFC] shadow-sm'
                : 'text-[#8799B3] hover:text-[#E8EEF7]'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Vista previa
            {artifacts.length > 0 && (
              <span className="font-mono text-[10.5px] opacity-85 tabular-nums">
                {artifacts.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('task')}
            className={`press-pop inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              activeTab === 'task'
                ? 'bg-[#2563EB] text-[#F8FAFC] shadow-sm'
                : 'text-[#8799B3] hover:text-[#E8EEF7]'
            }`}
          >
            <ListChecks className="h-3.5 w-3.5" />
            Pasos
            {toolCallsCount > 0 && (
              <span className="font-mono text-[10.5px] opacity-85 tabular-nums">
                {toolCallsCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-1">
          {activeTab === 'task' && entries.length > 0 && !isRunning && (
            <button
              type="button"
              onClick={onClearActivity}
              title="Limpiar pasos"
              aria-label="Limpiar pasos"
              className="press-pop rounded-lg p-1.5 text-[#788BA6] hover:bg-white/[0.06] hover:text-[#F1F5F9]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Ocultar vista previa"
            aria-label="Ocultar panel de vista previa"
            className="press-pop rounded-lg p-1.5 text-[#788BA6] hover:bg-white/[0.06] hover:text-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* TAB 1: TAREA (Simple, clean task execution view) */}
      {activeTab === 'task' && (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4">
          {isRunning && (
            <div className="animate-step-in mb-4 overflow-hidden rounded-xl border border-[var(--accent)]/30 bg-[var(--bg-elevated)] p-3.5">
              <div className="flex items-center gap-2.5">
                <OrbitaMark size={24} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                    {activeStatusText}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">Ejecutando en segundo plano…</p>
                </div>
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--accent)]" />
              </div>
              <div className="mt-2 flex justify-center">
                <OrbitalVisualizer
                  compact
                  isRunning
                  activeToolName={
                    [...entries]
                      .reverse()
                      .find((e) => e.kind === 'tool_call' && e.status === 'running')?.toolName
                  }
                />
              </div>
              <div className="relative mt-2 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]">
                <div className="animate-shimmer-beam h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-[var(--accent)] to-transparent" />
              </div>
            </div>
          )}

          {visibleEntries.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
              <ListChecks className="h-8 w-8 text-[#3E5270]" />
              <p className="mt-3 text-sm font-medium text-[#DCE5F2]">
                Aquí verás los pasos del agente
              </p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#788BA6]">
                Pide crear una app, función o corregir un bug. Aquí verás cada paso y al terminar
                se abrirá la vista previa del código automáticamente.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {visibleEntries.map((entry) => {
                const isExpanded = Boolean(expandedIds[entry.id]);
                const hasDetails =
                  Boolean(entry.detail) ||
                  entry.args !== undefined ||
                  entry.result !== undefined;
                const isCall = entry.kind === 'tool_call';
                const isError = entry.kind === 'error' || entry.status === 'error';
                const isSummary = entry.kind === 'summary';
                const isPlan = entry.kind === 'plan';

                return (
                  <div
                    key={entry.id}
                    className={`animate-step-in rounded-xl border transition-colors ${
                      isError
                        ? 'border-rose-500/30 bg-rose-500/[0.06]'
                        : isSummary
                          ? 'border-emerald-500/20 bg-emerald-500/[0.05]'
                          : isPlan
                            ? 'border-[#3B82F6]/20 bg-[#3B82F6]/[0.05]'
                            : 'border-white/[0.07] bg-[#131D2E]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => hasDetails && toggleExpand(entry.id)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {isError ? (
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                        ) : isSummary ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : isCall && entry.status === 'running' ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#60A5FA]" />
                        ) : isCall ? (
                          <Code2 className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
                        )}

                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-[#E8EEF7]">
                            {isCall
                              ? `${getToolDisplayName(entry.toolName)}${entry.action ? ` · ${getActionDisplayLabel(entry.action)}` : ''}`
                              : entry.title}
                          </p>
                          <p className="mt-0.5 font-mono text-[10.5px] text-[#657994] tabular-nums">
                            {formatTime(entry.timestamp)}
                            {entry.durationMs !== undefined ? ` · ${entry.durationMs} ms` : ''}
                          </p>
                        </div>
                      </div>

                      {hasDetails && (
                        <span className="shrink-0 text-[#657994]">
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </span>
                      )}
                    </button>

                    {isExpanded && hasDetails && (
                      <div className="border-t border-white/[0.06] bg-[#090E17] px-3 py-2.5 text-xs">
                        {entry.detail && (
                          <p className="whitespace-pre-wrap leading-relaxed text-[#BAC9DE]">
                            {entry.detail}
                          </p>
                        )}
                        {(entry.args !== undefined || entry.result !== undefined) && (
                          <pre className="mt-1.5 max-h-48 overflow-auto font-mono text-[11px] leading-relaxed text-[#94A6BF]">
                            {JSON.stringify(isCall ? entry.args : entry.result, null, 2)}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick Preview / Results Shelf */}
          {(artifacts.length > 0 || recentDocuments.length > 0) && (
            <div className="mt-5 border-t border-white/[0.07] pt-4">
              <p className="mb-2 text-xs font-medium text-[#8799B3]">Resultados listos</p>
              <div className="flex flex-col gap-1.5">
                {artifacts.slice(-3).reverse().map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => {
                      onChangeBrowserUrl('');
                      onSelectArtifact(art.id);
                      onChangeTab('browser');
                    }}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#131D2E] px-3 py-2 text-left text-xs text-[#DCE5F2] transition-colors hover:border-[#3B82F6]/40 hover:bg-[#19263C]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Eye className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
                      <span className="truncate">{art.title}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10.5px] text-[#60A5FA]">
                      Abrir →
                    </span>
                  </button>
                ))}

                {recentDocuments.slice(0, 2).map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onOpenDocumentPreview(doc)}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#131D2E] px-3 py-2 text-left text-xs text-[#DCE5F2] transition-colors hover:border-[#3B82F6]/40 hover:bg-[#19263C]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[#93C5FD]" />
                      <span className="truncate">{doc.title}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10.5px] text-[#8799B3]">
                      Ver doc →
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

        </div>
      )}

      {/* TAB 2: NAVEGADOR (Clean mini browser & live code/doc preview) */}
      {activeTab === 'browser' && (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Browser Toolbar */}
          <div className="flex flex-col gap-2 border-b border-white/[0.08] bg-[#0A101B] px-3 py-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                title="Recargar"
                aria-label="Recargar"
                className="rounded-lg p-1.5 text-[#8799B3] hover:bg-white/[0.06] hover:text-[#F1F5F9]"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>

              <form onSubmit={handleNavigate} className="min-w-0 flex-1">
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="Escribe una URL (https://...) o mira tu vista previa"
                  aria-label="Barra de dirección del navegador"
                  className="w-full rounded-lg border border-white/[0.09] bg-[#131D2E] px-3 py-1.5 font-mono text-[11.5px] text-[#DCE5F2] placeholder-[#5B6F8A] focus:border-[#3B82F6]/60 focus:outline-none"
                />
              </form>

              <div className="flex items-center rounded-lg bg-[#131D2E] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewport('desktop')}
                  title="Escritorio"
                  aria-label="Vista escritorio"
                  className={`rounded p-1 transition-colors ${
                    viewport === 'desktop'
                      ? 'bg-white/[0.12] text-white'
                      : 'text-[#788BA6] hover:text-white'
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewport('mobile')}
                  title="Móvil"
                  aria-label="Vista móvil"
                  className={`rounded p-1 transition-colors ${
                    viewport === 'mobile'
                      ? 'bg-white/[0.12] text-white'
                      : 'text-[#788BA6] hover:text-white'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Secondary action row for generated artifact preview */}
            {!externalUrl && activeArtifact && (
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex min-w-0 items-center gap-1.5">
                  {artifacts.length > 1 ? (
                    <select
                      value={activeArtifact.id}
                      onChange={(e) => onSelectArtifact(e.target.value)}
                      aria-label="Cambiar vista previa"
                      className="max-w-[180px] truncate rounded-md border border-white/[0.08] bg-[#131D2E] px-2 py-1 text-[11px] text-[#DCE5F2] focus:outline-none"
                    >
                      {artifacts.map((art) => (
                        <option key={art.id} value={art.id}>
                          {art.title}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="truncate font-medium text-[#BAC9DE]">
                      {activeArtifact.title}
                    </span>
                  )}

                  <div className="flex items-center rounded-md bg-[#131D2E] p-0.5">
                    <button
                      type="button"
                      onClick={() => setBrowserView('preview')}
                      className={`rounded px-2 py-0.5 transition-colors ${
                        browserView === 'preview'
                          ? 'bg-[#2563EB] text-white'
                          : 'text-[#8799B3] hover:text-white'
                      }`}
                    >
                      Vista
                    </button>
                    <button
                      type="button"
                      onClick={() => setBrowserView('code')}
                      className={`rounded px-2 py-0.5 transition-colors ${
                        browserView === 'code'
                          ? 'bg-white/[0.12] text-white'
                          : 'text-[#8799B3] hover:text-white'
                      }`}
                    >
                      Código
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    title="Copiar código"
                    aria-label="Copiar código"
                    className="rounded p-1 text-[#8799B3] hover:bg-white/[0.06] hover:text-white"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
                    title="Descargar"
                    aria-label="Descargar"
                    className="rounded p-1 text-[#8799B3] hover:bg-white/[0.06] hover:text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onExpandArtifact(activeArtifact)}
                    title="Pantalla completa"
                    aria-label="Expandir vista previa"
                    className="rounded p-1 text-[#8799B3] hover:bg-white/[0.06] hover:text-white"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {externalUrl && (
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#788BA6]">
                <span className="truncate">
                  Si el sitio bloquea vistas integradas, ábrelo aparte.
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {activeArtifact && (
                    <button
                      type="button"
                      onClick={() => {
                        setExternalUrl(null);
                        onChangeBrowserUrl('');
                      }}
                      className="text-[#60A5FA] hover:text-[#93C5FD]"
                    >
                      Volver a preview
                    </button>
                  )}
                  <a
                    href={externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#BFDBFE] hover:underline"
                  >
                    Abrir
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* Browser Canvas */}
          <div className="min-h-0 flex-1 overflow-auto bg-[#070B12]">
            {externalUrl ? (
              <div className="flex h-full w-full justify-center p-0 sm:p-2">
                <iframe
                  key={`${externalUrl}-${reloadKey}`}
                  title={externalUrl}
                  src={externalUrl}
                  sandbox="allow-scripts allow-forms"
                  referrerPolicy="no-referrer"
                  className={`h-full border-0 bg-white transition-all duration-200 ${
                    viewport === 'mobile'
                      ? 'w-[390px] max-w-full rounded-xl border border-white/[0.14]'
                      : 'w-full sm:rounded-lg'
                  }`}
                />
              </div>
            ) : activeArtifact ? (
              browserView === 'preview' ? (
                <div className="flex h-full w-full justify-center p-0 sm:p-2">
                  <iframe
                    key={`${activeArtifact.id}-${reloadKey}`}
                    title={activeArtifact.title}
                    srcDoc={activeArtifact.srcDoc}
                    sandbox="allow-scripts"
                    referrerPolicy="no-referrer"
                    className={`h-full border-0 bg-[#0F172A] transition-all duration-200 ${
                      viewport === 'mobile'
                        ? 'w-[390px] max-w-full rounded-xl border border-white/[0.14] shadow-2xl'
                        : 'w-full sm:rounded-lg sm:border sm:border-white/[0.08]'
                    }`}
                  />
                </div>
              ) : (
                <pre className="p-4 font-mono text-[12px] leading-relaxed text-[#DCE5F2]">
                  <code>{activeArtifact.code}</code>
                </pre>
              )
            ) : (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                <Globe className="h-8 w-8 text-[#3E5270]" />
                <p className="mt-3 text-sm font-medium text-[#DCE5F2]">
                  Vista previa de código y apps
                </p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#788BA6]">
                  Pide al agente crear una página HTML/CSS/JS, componente interactivo o gráfico SVG
                  y aparecerá aquí en vivo. También puedes abrir una URL arriba.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
