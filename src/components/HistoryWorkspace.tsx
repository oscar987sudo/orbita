import { useMemo, useState } from 'react';
import { MessageSquare, Pin, Search, Trash2 } from 'lucide-react';
import type { ConversationThread } from '../types';
import { formatShortDate } from '../lib/utils';
import { ConfirmDialog } from './ConfirmDialog';

interface HistoryWorkspaceProps {
  threads: ConversationThread[];
  onSelectThread: (id: string) => void;
  onChangeThreads: (threads: ConversationThread[]) => void;
}

export function HistoryWorkspace({
  threads,
  onSelectThread,
  onChangeThreads,
}: HistoryWorkspaceProps) {
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState('Todas');
  const [pendingDelete, setPendingDelete] = useState<ConversationThread | null>(null);

  const folders = useMemo(() => {
    const s = new Set<string>(['Todas', 'General']);
    for (const t of threads) if (t.folder) s.add(t.folder);
    return Array.from(s);
  }, [threads]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...threads]
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
      .filter((t) => {
        if (folder !== 'Todas' && (t.folder || 'General') !== folder) return false;
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.messages.some((m) => m.content.toLowerCase().includes(q))
        );
      });
  }, [threads, query, folder]);

  return (
    <div className="mx-auto flex h-full w-full max-w-5xl flex-col gap-4 overflow-hidden px-4 py-5 sm:px-6">
      <div>
        <h1 className="font-editorial text-2xl font-medium text-[var(--text-primary)]">Historial</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Busca, organiza en carpetas y fija tus conversaciones importantes
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            aria-label="Buscar conversaciones"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar en títulos o mensajes…"
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)]"
          />
        </div>
        <div className="flex gap-1 overflow-x-auto">
          {folders.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFolder(f)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                folder === f ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-muted)]'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        {filtered.length === 0 ? (
          <p className="py-12 text-center text-xs text-[var(--text-muted)]">
            No se encontraron conversaciones.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {filtered.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--bg-hover)]">
                <button
                  type="button"
                  onClick={() => onSelectThread(t.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <MessageSquare className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--text-primary)]">{t.title}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {t.folder || 'General'} · {t.messages.length} msjs · {formatShortDate(t.updatedAt)}
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    aria-label="Carpeta de conversación"
                    value={t.folder ?? 'General'}
                    onChange={(e) =>
                      onChangeThreads(
                        threads.map((x) => (x.id === t.id ? { ...x, folder: e.target.value } : x))
                      )
                    }
                    className="hidden w-24 rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-1 text-[11px] text-[var(--text-secondary)] sm:block"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onChangeThreads(
                        threads.map((x) => (x.id === t.id ? { ...x, pinned: !x.pinned } : x))
                      )
                    }
                    aria-label={t.pinned ? 'Desfijar' : 'Fijar'}
                    className={`rounded-lg p-1.5 ${
                      t.pinned ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <Pin className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(t)}
                    aria-label="Eliminar conversación"
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="¿Eliminar conversación?"
        description={`Se eliminará "${pendingDelete?.title ?? ''}" del historial local.`}
        confirmLabel="Eliminar"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            onChangeThreads(threads.filter((x) => x.id !== pendingDelete.id));
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
