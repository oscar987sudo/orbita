import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calculator,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Cloud,
  CreditCard,
  Download,
  FileText,
  Folder,
  FolderOpen,
  HelpCircle,
  Home,
  Loader2,
  LogIn,
  LogOut,
  MailWarning,
  MessageSquare,
  Package,
  PanelLeftClose,
  PanelTopOpen,
  Pin,
  Plus,
  Rocket,
  Search,
  Settings,
  Shield,
  Sparkles,
  StickyNote,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  ConversationThread,
  FolderItem,
  LocaleId,
  NavSection,
  ProjectItem,
  TaskItem,
} from '../types';
import { getDict } from '../lib/i18n';
import { usePWAInstall } from '../lib/pwa';
import { OrbitaMark } from './OrbitaMark';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  activeSection: NavSection;
  locale: LocaleId;
  projects: ProjectItem[];
  activeProjectId: string | null;
  folders: FolderItem[];
  threads: ConversationThread[];
  activeThreadId: string | null;
  activeFolderId: string | null;
  tasks: TaskItem[];
  lowStockCount: number;
  tasksWindowOpen: boolean;
  taskBumpKey: number;
  userName: string;
  onNavigate: (section: NavSection) => void;
  onNewChat: () => void;
  onSelectThread: (id: string) => void;
  onTogglePinThread: (id: string) => void;
  onTrashThread: (id: string) => void;
  onOpenFolder: (id: string | null) => void;
  onOpenSearch: () => void;
  onOpenProjects: () => void;
  onToggleTasksWindow: () => void;
  onOpenAgentBuilder?: () => void;
  onUpdateUserName: (name: string) => void;
  localUser?: { email: string; displayName: string } | null;
  onSignOutLocal?: () => void;
}

const TOOL_NAV_ITEMS: Array<{
  id: NavSection;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'prompts', icon: BookOpen },
  { id: 'precios', icon: Sparkles },
  { id: 'mi_plan', icon: CreditCard },
  { id: 'ajustes', icon: Settings },
];

function groupThreadsByDate(threads: ConversationThread[]) {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 86_400_000;
  const weekStart = todayStart - 7 * 86_400_000;

  const groups: Array<{ label: string; items: ConversationThread[] }> = [
    { label: 'Hoy', items: [] },
    { label: 'Ayer', items: [] },
    { label: 'Últimos 7 días', items: [] },
    { label: 'Anteriores', items: [] },
  ];

  for (const t of threads) {
    const ts = new Date(t.updatedAt || t.createdAt).getTime();
    if (ts >= todayStart) groups[0].items.push(t);
    else if (ts >= yesterdayStart) groups[1].items.push(t);
    else if (ts >= weekStart) groups[2].items.push(t);
    else groups[3].items.push(t);
  }

  return groups.filter((g) => g.items.length > 0);
}

export function Sidebar({
  open,
  onClose,
  activeSection,
  locale,
  projects,
  activeProjectId,
  folders,
  threads,
  activeThreadId,
  activeFolderId,
  tasks,
  lowStockCount,
  tasksWindowOpen,
  taskBumpKey,
  userName,
  onNavigate,
  onNewChat,
  onSelectThread,
  onTogglePinThread,
  onTrashThread,
  onOpenFolder,
  onOpenSearch,
  onOpenProjects,
  onToggleTasksWindow,
  onOpenAgentBuilder,
  onUpdateUserName,
  localUser,
  onSignOutLocal,
}: SidebarProps) {
  const dict = getDict(locale);
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(userName);
  const [toolsOpen, setToolsOpen] = useState(true);

  const pendingCount = tasks.filter((t) => !t.completed).length;
  const displayName = userName.trim() || localUser?.displayName || 'Tu espacio';
  const initial = displayName.charAt(0).toUpperCase();
  const activeProject = projects.find((p) => p.id === activeProjectId);

  const activeFolders = useMemo(
    () => folders.filter((f) => !f.deletedAt && f.parentId === null),
    [folders]
  );

  const visibleThreads = useMemo(
    () =>
      threads
        .filter((t) => !t.deletedAt && !t.isPrivate)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [threads]
  );

  const pinnedThreads = useMemo(() => visibleThreads.filter((t) => t.pinned), [visibleThreads]);
  const unpinnedGroups = useMemo(
    () => groupThreadsByDate(visibleThreads.filter((t) => !t.pinned)),
    [visibleThreads]
  );

  const saveName = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateUserName(nameDraft.trim());
    setEditingName(false);
  };

  if (!open) return null;

  const renderThreadRow = (t: ConversationThread) => {
    const active = activeSection === 'chat' && activeThreadId === t.id;
    return (
      <div
        key={t.id}
        className={`group relative flex items-center gap-1 rounded-xl px-1.5 py-1 transition-colors ${
          active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-inset)]'
        }`}
      >
        {active && (
          <span className="absolute left-0 top-1/2 h-4 w-[2.5px] -translate-y-1/2 rounded-full bg-[var(--accent)]" />
        )}
        <button
          type="button"
          onClick={() => onSelectThread(t.id)}
          className="flex min-w-0 flex-1 items-center gap-2 px-1.5 py-1 text-left text-[12.5px]"
          style={{ color: active ? 'var(--text-primary)' : 'var(--text-secondary)' }}
        >
          <MessageSquare
            className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[var(--accent)]' : 'opacity-60'}`}
          />
          <span className="truncate">{t.title || 'Sin título'}</span>
        </button>
        <button
          type="button"
          onClick={() => onTogglePinThread(t.id)}
          title={t.pinned ? 'Desfijar chat' : 'Fijar chat'}
          aria-label={t.pinned ? 'Desfijar chat' : 'Fijar chat'}
          className={`rounded p-1 hover:bg-[var(--bg-hover)] ${t.pinned ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
          style={{ color: t.pinned ? 'var(--accent)' : 'var(--text-muted)' }}
        >
          <Pin className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={() => onTrashThread(t.id)}
          title="Mover chat a papelera"
          aria-label="Mover chat a papelera"
          className="rounded p-1 opacity-0 hover:bg-[var(--bg-hover)] group-hover:opacity-100"
          style={{ color: 'var(--danger)' }}
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    );
  };

  return (
    <aside
      aria-label="Navegación principal"
      className="sidebar-surface flex h-full w-[276px] shrink-0 flex-col border-r border-[var(--border-subtle)] text-[var(--text-secondary)]"
    >
      {/* Brand header */}
      <div className="flex h-14 items-center justify-between px-4">
        <button
          type="button"
          onClick={() => onNavigate('chat')}
          className="press-pop inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] shadow-inner">
            <OrbitaMark size={22} />
          </span>
          <span className="flex flex-col items-start leading-none">
            <span className="font-editorial text-[19px] font-medium tracking-tight text-[var(--text-primary)]">
              {dict.appName}
            </span>
            <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
              Código & IA
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={onClose}
          title="Ocultar barra lateral"
          aria-label="Ocultar barra lateral"
          className="press-pop rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Primary actions */}
      <div className="flex flex-col gap-2 px-3 pt-1 pb-3">
        <button
          type="button"
          onClick={onNewChat}
          className="btn-primary-touch press-pop flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 py-2.5 text-[12.5px] font-semibold text-[var(--accent-fg)]"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>Nuevo chat</span>
        </button>
        {onOpenAgentBuilder && (
          <button
            type="button"
            onClick={onOpenAgentBuilder}
            className="card-touch group flex w-full items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-left hover:border-[var(--accent)]/60"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
              <Rocket className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                Agente de Apps
                <span className="rounded bg-[var(--bg-surface)] px-1 py-px font-mono text-[9px] font-normal text-[var(--text-muted)]">
                  /agente
                </span>
              </span>
              <span className="mt-0.5 block truncate text-[10.5px] text-[var(--text-muted)]">
                Crea apps Next.js con vista previa
              </span>
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSearch}
          className="press-pop flex w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span>{dict.common.search}</span>
          </span>
          <kbd className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Scrollable sidebar body */}
      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-2">
        {/* Carpetas quick section */}
        <div>
          <div className="mb-1 flex items-center justify-between px-2">
            <button
              type="button"
              onClick={() => onNavigate('carpetas')}
              className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>Carpetas</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('carpetas')}
              className="text-[11px] text-[var(--accent)] hover:underline"
            >
              Ver todo
            </button>
          </div>
          {activeFolders.length === 0 ? (
            <button
              type="button"
              onClick={() => onNavigate('carpetas')}
              className="w-full rounded-lg px-2 py-1.5 text-left text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
            >
              + Crear carpeta o guardar código
            </button>
          ) : (
            <div className="space-y-0.5">
              {activeFolders.slice(0, 6).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onOpenFolder(f.id)}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[12.5px] transition-colors hover:bg-[var(--bg-inset)]"
                  style={{
                    backgroundColor:
                      activeSection === 'carpetas' && activeFolderId === f.id
                        ? 'var(--accent-soft)'
                        : undefined,
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: f.color }}
                  />
                  <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: f.color }} />
                  <span className="truncate">{f.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Pinned chats */}
        {pinnedThreads.length > 0 && (
          <div className="space-y-0.5">
            <p className="px-2 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
              Fijados
            </p>
            {pinnedThreads.map(renderThreadRow)}
          </div>
        )}

        {/* Date-grouped chat history */}
        {unpinnedGroups.map((group) => (
          <div key={group.label} className="space-y-0.5">
            <p className="px-2 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
              {group.label}
            </p>
            {group.items.slice(0, 12).map(renderThreadRow)}
          </div>
        ))}

        {/* Collapsible tools & workspace links */}
        <div className="border-t border-[var(--border-subtle)] pt-2">
          <button
            type="button"
            onClick={() => setToolsOpen((v) => !v)}
            className="mb-1.5 flex w-full items-center justify-between px-2 py-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <span>Espacio y planes</span>
            {toolsOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          </button>

          {toolsOpen && (
            <div className="flex flex-col gap-0.5 text-[12.5px]">
              {TOOL_NAV_ITEMS.map(({ id, icon: Icon }) => {
                const active = activeSection === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onNavigate(id)}
                    aria-current={active ? 'page' : undefined}
                    className={`press-pop flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      active
                        ? 'bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                      }`}
                    />
                    <span className="truncate">{dict.nav[id]}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={onOpenProjects}
                className="flex items-center justify-between rounded-xl px-2.5 py-2 text-left text-[12.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
              >
                <span className="truncate">{activeProject ? activeProject.name : 'Instrucciones'}</span>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">{projects.length}</span>
              </button>
            </div>
          )}
        </div>

        {/* Help & Privacy */}
        <div className="flex flex-col gap-0.5 border-t border-[var(--border-subtle)] pt-2 text-xs">
          <button
            type="button"
            onClick={() => onNavigate('ayuda')}
            className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>{dict.nav.ayuda}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('privacidad')}
            className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
          >
            <Shield className="h-3.5 w-3.5" />
            <span>{dict.nav.privacidad}</span>
          </button>
          {isInstallable && !isInstalled && (
            <button
              type="button"
              onClick={() => void install()}
              className="mt-1 flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-[var(--accent)] hover:bg-[var(--accent-soft)]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{dict.common.installApp}</span>
            </button>
          )}
        </div>
      </nav>

      {/* Account & Profile Footer */}
      <div className="space-y-2 border-t border-[var(--border-subtle)] px-3 py-3">
        {localUser && (
          <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-1.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xs font-semibold text-[var(--accent-fg)]">
              {(localUser.displayName || localUser.email || 'U').charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12px] font-medium text-[var(--text-primary)]">
                {localUser.displayName || displayName}
              </div>
              <div className="truncate text-[10px] text-[var(--text-muted)]">{localUser.email}</div>
            </div>
            {onSignOutLocal && (
              <button
                type="button"
                onClick={onSignOutLocal}
                title="Cerrar sesión local"
                aria-label="Cerrar sesión local"
                className="press-pop rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--danger)]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
        <>
          {editingName ? (
            <form onSubmit={saveName} className="flex items-center">
              <input
                autoFocus
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={saveName}
                placeholder="Tu nombre"
                className="w-full rounded-md border border-[var(--accent)] bg-[var(--bg-inset)] px-2.5 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setNameDraft(userName);
                setEditingName(true);
              }}
              title="Editar tu nombre"
              className="press-pop flex w-full items-center gap-2.5 rounded-xl px-1.5 py-1.5 text-left hover:bg-[var(--bg-inset)]"
            >
              <span
                className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-[var(--accent-fg)] shadow-sm"
                style={{ backgroundImage: "var(--accent-gradient)" }}
              >
                {initial}
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg-surface)] bg-[var(--ok)]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-[var(--text-primary)]">
                  {displayName}
                </span>
                <span className="mt-0.5 block text-[10px] text-[var(--text-muted)]">
                  Datos guardados en este navegador
                </span>
              </span>
            </button>
          )}
        </>
      </div>
    </aside>
  );
}
