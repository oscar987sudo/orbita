import React, { useEffect, useState } from 'react';
import { Check, FolderKanban, Plus, Trash2, X } from 'lucide-react';
import type { ProjectItem } from '../types';
import { makeClientId } from '../lib/utils';
import { ConfirmDialog } from './ConfirmDialog';

interface ProjectsModalProps {
  open: boolean;
  onClose: () => void;
  projects: ProjectItem[];
  activeProjectId: string | null;
  readOnly?: boolean;
  onSelectProject: (id: string | null) => void;
  onChangeProjects: (projects: ProjectItem[]) => void;
}

export function ProjectsModal({
  open,
  onClose,
  projects,
  activeProjectId,
  readOnly = false,
  onSelectProject,
  onChangeProjects,
}: ProjectsModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ProjectItem | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pendingDelete) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open, pendingDelete]);

  if (!open) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const trimmedName = name.trim();
    if (!trimmedName) return;
    const item: ProjectItem = {
      id: makeClientId('prj'),
      name: trimmedName,
      description: description.trim(),
      instructions: instructions.trim(),
      createdAt: new Date().toISOString(),
    };
    onChangeProjects([item, ...projects]);
    onSelectProject(item.id);
    setName('');
    setDescription('');
    setInstructions('');
    setShowCreate(false);
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    onChangeProjects(projects.filter((p) => p.id !== pendingDelete.id));
    if (activeProjectId === pendingDelete.id) {
      onSelectProject(null);
    }
    setPendingDelete(null);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 px-4 backdrop-blur-xs"
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Proyectos y contexto"
          onClick={(e) => e.stopPropagation()}
          className="animate-step-in flex max-h-[82vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
            <div className="flex items-center gap-2.5">
              <FolderKanban className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="font-editorial text-lg font-medium text-[var(--text-primary)]">
                Proyectos
              </h3>
            </div>
            <div className="flex items-center gap-2">
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setShowCreate((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] transition-opacity hover:opacity-90"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nuevo proyecto
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar proyectos"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {showCreate && (
              <form
                onSubmit={handleCreate}
                className="mb-4 flex flex-col gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
              >
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nombre del proyecto (ej. Lanzamiento Q2)"
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Descripción breve"
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Contexto persistente para el agente (tono, márgenes, reglas de negocio)…"
                  className="resize-none rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    className="rounded-lg px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-fg)]"
                  >
                    Crear
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  onSelectProject(null);
                  onClose();
                }}
                className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors ${
                  activeProjectId === null
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div>
                  <p className="text-sm font-medium text-[var(--text-primary)]">Espacio general</p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Conversaciones sin instrucciones de proyecto específicas.
                  </p>
                </div>
                {activeProjectId === null && <Check className="h-4 w-4 text-[var(--accent)]" />}
              </button>

              {projects.map((proj) => {
                const active = proj.id === activeProjectId;
                return (
                  <div
                    key={proj.id}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProject(proj.id);
                        onClose();
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="text-sm font-medium text-[var(--text-primary)]">{proj.name}</p>
                      {proj.description && (
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{proj.description}</p>
                      )}
                      {proj.instructions && (
                        <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
                          {proj.instructions}
                        </p>
                      )}
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      {active && <Check className="h-4 w-4 text-[var(--accent)]" />}
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => setPendingDelete(proj)}
                          aria-label={`Eliminar proyecto ${proj.name}`}
                          className="rounded p-1.5 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Eliminar proyecto"
        description={`Se eliminará «${pendingDelete?.name ?? ''}». Tus conversaciones se conservarán en el espacio general.`}
        confirmLabel="Eliminar"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
}
