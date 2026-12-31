import { useMemo, useState } from 'react';
import {
  FileText,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { NoteItem, ProductItem, TaskItem } from '../types';
import { formatShortDate, makeClientId } from '../lib/utils';
import { MarkdownView } from './MarkdownView';
import { ConfirmDialog } from './ConfirmDialog';

interface NotesWorkspaceProps {
  notes: NoteItem[];
  tasks: TaskItem[];
  inventory: ProductItem[];
  readOnly?: boolean;
  onChangeNotes: (notes: NoteItem[]) => void;
  onRunAiAction: (prompt: string) => void;
}

export function NotesWorkspace({
  notes,
  tasks,
  inventory,
  readOnly = false,
  onChangeNotes,
  onRunAiAction,
}: NotesWorkspaceProps) {
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('Todas');
  const [previewMode, setPreviewMode] = useState<'edit' | 'preview'>('edit');
  const [pendingDelete, setPendingDelete] = useState<NoteItem | null>(null);

  const folders = useMemo(() => {
    const set = new Set<string>(['Todas', 'General']);
    for (const n of notes) if (n.folder) set.add(n.folder);
    return Array.from(set);
  }, [notes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...notes]
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
      .filter((n) => {
        if (folderFilter !== 'Todas' && (n.folder || 'General') !== folderFilter) return false;
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.tag.toLowerCase().includes(q)
        );
      });
  }, [notes, search, folderFilter]);

  const active = notes.find((n) => n.id === selectedId) ?? filtered[0] ?? null;

  const createNote = () => {
    if (readOnly) return;
    const now = new Date().toISOString();
    const item: NoteItem = {
      id: makeClientId('not'),
      title: 'Nueva nota',
      content: '',
      tag: 'general',
      folder: folderFilter === 'Todas' ? 'General' : folderFilter,
      pinned: false,
      linkedTaskIds: [],
      linkedProductIds: [],
      createdAt: now,
      updatedAt: now,
    };
    onChangeNotes([item, ...notes]);
    setSelectedId(item.id);
    setPreviewMode('edit');
  };

  const updateActive = (patch: Partial<NoteItem>) => {
    if (readOnly || !active) return;
    onChangeNotes(
      notes.map((n) =>
        n.id === active.id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n
      )
    );
  };

  const toggleLink = (field: 'linkedTaskIds' | 'linkedProductIds', id: string) => {
    if (readOnly || !active) return;
    const current = active[field] ?? [];
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    updateActive({ [field]: next });
  };

  const runNoteAi = (action: 'resumir' | 'mejorar' | 'traducir' | 'tareas') => {
    if (!active) return;
    const instructions = {
      resumir: `Resume de forma ejecutiva esta nota en 5 viñetas claras:\n\nTítulo: ${active.title}\n\n${active.content}`,
      mejorar: `Mejora la redacción y estructura Markdown de esta nota manteniendo todos los datos exactos:\n\n${active.content}`,
      traducir: `Traduce esta nota al inglés profesional conservando el formato Markdown:\n\n${active.content}`,
      tareas: `Extrae las acciones concretas de esta nota y créalas como tareas con task_manager:\n\nTítulo: ${active.title}\n\n${active.content}`,
    };
    onRunAiAction(instructions[action]);
  };

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col gap-4 overflow-hidden px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl font-medium text-[var(--text-primary)]">Notas</h1>
          <p className="text-xs text-[var(--text-muted)]">
            {notes.length} nota(s) · Editor Markdown con vínculos y acciones de IA
          </p>
        </div>
        {!readOnly && (
          <button
            type="button"
            onClick={createNote}
            className="press-pop inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)]"
          >
            <Plus className="h-4 w-4" />
            Nueva nota
          </button>
        )}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[290px_1fr]">
        {/* Sidebar list */}
        <aside className="flex min-h-0 flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              aria-label="Buscar notas"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar notas…"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] py-1.5 pl-8 pr-2.5 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)]"
            />
          </div>
          <div className="mb-2 flex gap-1 overflow-x-auto pb-1">
            {folders.map((folder) => (
              <button
                key={folder}
                type="button"
                onClick={() => setFolderFilter(folder)}
                className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                  folderFilter === folder
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {folder}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="py-10 text-center text-xs text-[var(--text-muted)]">Sin notas.</p>
            ) : (
              filtered.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setSelectedId(n.id)}
                  className={`flex w-full flex-col rounded-lg border p-2.5 text-left transition-colors ${
                    active?.id === n.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-transparent hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text-primary)]">
                    <span className="truncate">{n.title || 'Sin título'}</span>
                    {n.pinned && <Pin className="h-3 w-3 shrink-0 text-[var(--accent)]" />}
                  </span>
                  <span className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                    {n.folder || 'General'} · {n.tag} · {formatShortDate(n.updatedAt)}
                  </span>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Editor */}
        <section className="flex min-h-0 flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          {!active ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center text-xs text-[var(--text-muted)]">
              <FileText className="mb-2 h-8 w-8 opacity-40" />
              Selecciona o crea una nota para comenzar.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <input
                  type="text"
                  disabled={readOnly}
                  aria-label="Título de la nota"
                  value={active.title}
                  onChange={(e) => updateActive({ title: e.target.value })}
                  className="min-w-[160px] flex-1 bg-transparent font-editorial text-xl font-medium text-[var(--text-primary)] focus:outline-none"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreviewMode(previewMode === 'edit' ? 'preview' : 'edit')}
                    className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {previewMode === 'edit' ? 'Vista Markdown' : 'Editar'}
                  </button>
                  {!readOnly && (
                    <>
                      <button
                        type="button"
                        onClick={() => updateActive({ pinned: !active.pinned })}
                        aria-label={active.pinned ? 'Desfijar nota' : 'Fijar nota'}
                        className={`rounded-lg border p-1.5 ${
                          active.pinned
                            ? 'border-[var(--accent)] text-[var(--accent)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(active)}
                        aria-label="Eliminar nota"
                        className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-muted)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="text"
                  disabled={readOnly}
                  aria-label="Carpeta"
                  value={active.folder ?? 'General'}
                  onChange={(e) => updateActive({ folder: e.target.value })}
                  placeholder="Carpeta"
                  className="w-32 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1 text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  disabled={readOnly}
                  aria-label="Etiqueta"
                  value={active.tag}
                  onChange={(e) => updateActive({ tag: e.target.value })}
                  placeholder="Etiqueta"
                  className="w-32 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1 text-[var(--text-primary)]"
                />
                <div className="ml-auto flex flex-wrap items-center gap-1">
                  {(['resumir', 'mejorar', 'traducir', 'tareas'] as const).map((act) => (
                    <button
                      key={act}
                      type="button"
                      onClick={() => runNoteAi(act)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] whitespace-nowrap"
                    >
                      <Sparkles className="h-3 w-3" />
                      {act === 'tareas' ? 'Extraer tareas' : act.charAt(0).toUpperCase() + act.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
                {previewMode === 'edit' ? (
                  <textarea
                    disabled={readOnly}
                    aria-label="Contenido Markdown de la nota"
                    value={active.content}
                    onChange={(e) => updateActive({ content: e.target.value })}
                    placeholder="Escribe en Markdown (títulos, listas, tablas)…"
                    className="h-full min-h-[220px] w-full resize-none rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                ) : (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4">
                    <MarkdownView content={active.content || '*Nota vacía.*'} compact />
                  </div>
                )}
              </div>

              {/* Links to tasks & products */}
              <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
                <span>Vínculos:</span>
                {tasks.slice(0, 3).map((t) => {
                  const linked = (active.linkedTaskIds ?? []).includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => toggleLink('linkedTaskIds', t.id)}
                      className={`rounded border px-2 py-0.5 truncate max-w-[160px] ${
                        linked
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Tarea: {t.title}
                    </button>
                  );
                })}
                {inventory.slice(0, 3).map((p) => {
                  const linked = (active.linkedProductIds ?? []).includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleLink('linkedProductIds', p.id)}
                      className={`rounded border px-2 py-0.5 truncate max-w-[140px] ${
                        linked
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      SKU: {p.sku}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="¿Eliminar nota?"
        description={`Se eliminará "${pendingDelete?.title ?? ''}".`}
        confirmLabel="Eliminar"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            onChangeNotes(notes.filter((n) => n.id !== pendingDelete.id));
            if (selectedId === pendingDelete.id) setSelectedId(null);
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
