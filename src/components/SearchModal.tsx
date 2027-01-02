import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckSquare,
  Code2,
  Compass,
  FileText,
  Folder,
  MessageSquare,
  Search,
  Sparkles,
  StickyNote,
  X,
} from 'lucide-react';
import type { ConversationThread, LocaleId, NavSection, WorkspaceState } from '../types';
import { getDict } from '../lib/i18n';
import { SLASH_SKILLS } from '../lib/skills';

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
  locale: LocaleId;
  threads: ConversationThread[];
  workspace: WorkspaceState;
  onSelectThread: (id: string) => void;
  onNavigate: (section: NavSection) => void;
  onRunPrompt: (prompt: string) => void;
}

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  meta?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

const NAV_SECTIONS: NavSection[] = [
  'chat',
  'carpetas',
  'prompts',
  'tareas',
  'notas',
  'documentos',
  'precios',
  'mi_plan',
  'ajustes',
  'ayuda',
  'privacidad',
];

export function SearchModal({
  open,
  onClose,
  locale,
  threads,
  workspace,
  onSelectThread,
  onNavigate,
  onRunPrompt,
}: SearchModalProps) {
  const dict = getDict(locale);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteItem[] = [];

    // Navigation pages
    for (const section of NAV_SECTIONS) {
      const label = dict.nav[section];
      if (!q || label.toLowerCase().includes(q) || section.includes(q)) {
        list.push({
          id: `nav-${section}`,
          group: 'Ir a sección',
          label,
          meta: section,
          icon: Compass,
          onSelect: () => {
            onNavigate(section);
            onClose();
          },
        });
      }
    }

    // Slash skills
    for (const skill of SLASH_SKILLS.filter(
      (s) =>
        !q ||
        s.command.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
    ).slice(0, 4)) {
      list.push({
        id: `skill-${skill.id}`,
        group: 'Habilidades rápidas',
        label: skill.title,
        meta: skill.command,
        icon: Sparkles,
        onSelect: () => {
          onNavigate('chat');
          onRunPrompt(skill.promptTemplate);
          onClose();
        },
      });
    }

    // Conversations
    for (const t of threads
      .filter(
        (th) =>
          !th.isPrivate &&
          (!q ||
            th.title.toLowerCase().includes(q) ||
            th.messages.some((m) => m.content.toLowerCase().includes(q)))
      )
      .slice(0, 5)) {
      list.push({
        id: `thr-${t.id}`,
        group: 'Conversaciones',
        label: t.title,
        meta: t.folder || undefined,
        icon: MessageSquare,
        onSelect: () => {
          onSelectThread(t.id);
          onClose();
        },
      });
    }

    // Folders
    for (const f of workspace.folders
      .filter((fl) => !fl.deletedAt && (!q || fl.name.toLowerCase().includes(q)))
      .slice(0, 5)) {
      list.push({
        id: `fld-${f.id}`,
        group: 'Carpetas',
        label: f.name,
        icon: Folder,
        onSelect: () => {
          onNavigate('carpetas');
          onClose();
        },
      });
    }

    // Code files
    for (const file of workspace.codeFiles
      .filter(
        (cf) =>
          !cf.deletedAt &&
          (!q ||
            cf.name.toLowerCase().includes(q) ||
            cf.language.toLowerCase().includes(q) ||
            cf.content.toLowerCase().includes(q))
      )
      .slice(0, 5)) {
      list.push({
        id: `cod-${file.id}`,
        group: 'Archivos de código',
        label: file.name,
        meta: file.language,
        icon: Code2,
        onSelect: () => {
          onNavigate('carpetas');
          onClose();
        },
      });
    }

    // Notes
    for (const note of workspace.notes
      .filter(
        (n) =>
          !n.deletedAt &&
          (!q || n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q) || n.tag.toLowerCase().includes(q))
      )
      .slice(0, 5)) {
      list.push({
        id: `note-${note.id}`,
        group: 'Notas',
        label: note.title,
        meta: note.tag,
        icon: StickyNote,
        onSelect: () => {
          onNavigate('notas');
          onClose();
        },
      });
    }

    // Tasks
    for (const task of workspace.tasks
      .filter(
        (t) =>
          !q ||
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
      )
      .slice(0, 5)) {
      list.push({
        id: `task-${task.id}`,
        group: 'Tareas',
        label: task.title,
        meta: task.completed ? 'Completada' : task.priority,
        icon: CheckSquare,
        onSelect: () => {
          onNavigate('tareas');
          onClose();
        },
      });
    }

    // Documents
    for (const doc of workspace.documents
      .filter(
        (d) =>
          !q ||
          d.title.toLowerCase().includes(q) ||
          (d.content ?? '').toLowerCase().includes(q) ||
          d.format.toLowerCase().includes(q) ||
          d.category.toLowerCase().includes(q)
      )
      .slice(0, 4)) {
      list.push({
        id: `doc-${doc.id}`,
        group: 'Documentos',
        label: doc.title,
        meta: doc.format,
        icon: FileText,
        onSelect: () => {
          onNavigate('documentos');
          onClose();
        },
      });
    }

    // Prompts
    for (const pr of workspace.prompts
      .filter(
        (p) =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          p.content.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      )
      .slice(0, 4)) {
      list.push({
        id: `prm-${pr.id}`,
        group: 'Biblioteca de prompts',
        label: pr.title,
        meta: pr.category,
        icon: BookOpen,
        onSelect: () => {
          onNavigate('chat');
          onRunPrompt(pr.content);
          onClose();
        },
      });
    }

    return list;
  }, [dict.nav, onClose, onNavigate, onRunPrompt, onSelectThread, query, threads, workspace]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, items, onClose, open]);

  if (!open) return null;

  const grouped = items.reduce<Array<{ group: string; entries: Array<{ item: PaletteItem; index: number }> }>>(
    (acc, item, index) => {
      let bucket = acc.find((b) => b.group === item.group);
      if (!bucket) {
        bucket = { group: item.group, entries: [] };
        acc.push(bucket);
      }
      bucket.entries.push({ item, index });
      return acc;
    },
    []
  );

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 px-4 pt-16 backdrop-blur-xs sm:pt-20"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Paleta de comandos y búsqueda en Órbita"
        onClick={(e) => e.stopPropagation()}
        className="animate-step-in flex max-h-[74vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar chats, carpetas, archivos de código, prompts o /comandos…"
            className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <kbd className="hidden rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)] sm:inline">
            Esc
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar búsqueda"
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 text-xs">
          {grouped.length === 0 ? (
            <p className="px-3 py-8 text-center text-[var(--text-muted)]">
              Sin resultados para «{query}».
            </p>
          ) : (
            grouped.map((section) => (
              <div key={section.group} className="mb-3 last:mb-0">
                <p className="px-2 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
                  {section.group}
                </p>
                <div className="flex flex-col gap-0.5">
                  {section.entries.map(({ item, index }) => {
                    const Icon = item.icon;
                    const active = index === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={item.onSelect}
                        className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                          active
                            ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-inset)]'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon
                            className={`h-3.5 w-3.5 shrink-0 ${
                              active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                            }`}
                          />
                          <span className="truncate font-medium">{item.label}</span>
                        </span>
                        {item.meta && (
                          <span className="shrink-0 font-mono text-[10.5px] text-[var(--text-muted)]">
                            {item.meta}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
