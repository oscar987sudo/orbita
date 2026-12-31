import React, { useMemo, useState } from 'react';
import { BookOpen, Edit3, Plus, Search, Send, Trash2, X } from 'lucide-react';
import type { PromptTemplateItem } from '../types';
import { ConfirmDialog } from './ConfirmDialog';

interface PromptsWorkspaceProps {
  prompts: PromptTemplateItem[];
  onSavePrompt: (item: Omit<PromptTemplateItem, 'id' | 'createdAt'>, existingId?: string) => void;
  onDeletePrompt: (id: string) => void;
  onUsePrompt: (content: string) => void;
}

const CATEGORIES: Array<{ id: 'todas' | PromptTemplateItem['category']; label: string }> = [
  { id: 'todas', label: 'Todas' },
  { id: 'general', label: 'General' },
  { id: 'codigo', label: 'Código' },
  { id: 'redaccion', label: 'Redacción' },
  { id: 'estudio', label: 'Estudio' },
  { id: 'negocios', label: 'Negocios' },
  { id: 'ideas', label: 'Ideas' },
];

export function PromptsWorkspace({
  prompts,
  onSavePrompt,
  onDeletePrompt,
  onUsePrompt,
}: PromptsWorkspaceProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'todas' | PromptTemplateItem['category']>('todas');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [promptCat, setPromptCat] = useState<PromptTemplateItem['category']>('general');
  const [content, setContent] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PromptTemplateItem | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return prompts.filter((p) => {
      if (category !== 'todas' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [prompts, query, category]);

  const openCreate = () => {
    setEditingId(null);
    setTitle('');
    setPromptCat('general');
    setContent('');
    setEditorOpen(true);
  };

  const openEdit = (p: PromptTemplateItem) => {
    setEditingId(p.id);
    setTitle(p.title);
    setPromptCat(p.category);
    setContent(p.content);
    setEditorOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    onSavePrompt(
      { title: title.trim(), category: promptCat, content: content.trim(), isCustom: true },
      editingId ?? undefined
    );
    setEditorOpen(false);
  };

  return (
    <div className="mx-auto flex h-full w-full max-w-5xl flex-col gap-5 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-editorial text-2xl font-medium" style={{ color: 'var(--text-primary)' }}>
            <BookOpen className="h-6 w-6" style={{ color: 'var(--accent)' }} />
            Biblioteca de prompts
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Guarda instrucciones reutilizables para redacción, código, estudio y negocios, e insértalas en un clic.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="press-pop inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
        >
          <Plus className="h-4 w-4" />
          Nuevo prompt
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar plantillas…"
            className="focus-ring w-full rounded-xl border py-2 pl-9 pr-3 text-sm"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className="press-pop rounded-lg px-3 py-1.5 text-xs font-medium"
                style={
                  active
                    ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--border-subtle)',
                      }
                }
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed px-6 py-12 text-center text-sm"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
        >
          No encontramos prompts con ese filtro. Crea uno nuevo con el botón superior.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-2xl border p-4 transition-colors"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {p.title}
                  </h3>
                  <span
                    className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium capitalize"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {p.category}
                  </span>
                </div>
                <p
                  className="mt-2 line-clamp-4 whitespace-pre-wrap text-xs leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {p.content}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)]"
                    style={{ color: 'var(--text-muted)' }}
                    title="Editar"
                    aria-label="Editar prompt"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(p)}
                    className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)]"
                    style={{ color: 'var(--danger)' }}
                    title="Eliminar"
                    aria-label="Eliminar prompt"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onUsePrompt(p.content)}
                  className="press-pop inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  <Send className="h-3.5 w-3.5" />
                  Usar en el chat
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Editor Modal */}
      {editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setEditorOpen(false)}
        >
          <div
            className="animate-float-in w-full max-w-lg rounded-2xl border p-5 shadow-2xl"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                {editingId ? 'Editar prompt' : 'Nuevo prompt'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Cerrar"
                className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Título del prompt"
                required
                className="focus-ring w-full rounded-xl border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <select
                value={promptCat}
                onChange={(e) => setPromptCat(e.target.value as PromptTemplateItem['category'])}
                className="focus-ring w-full rounded-xl border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {CATEGORIES.filter((c) => c.id !== 'todas').map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={6}
                required
                placeholder="Escribe la instrucción reutilizable…"
                className="focus-ring w-full rounded-xl border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="rounded-xl px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-hover)]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="press-pop rounded-xl px-4 py-2 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="¿Eliminar prompt?"
        description={`Se eliminará "${deleteTarget?.title ?? ''}" de tu biblioteca.`}
        confirmLabel="Eliminar"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeletePrompt(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
