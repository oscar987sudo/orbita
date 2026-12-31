import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  Check,
  Columns3,
  List,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  SubTaskItem,
  TaskItem,
  TaskPriority,
  TaskRecurrence,
  TaskStatus,
} from '../types';
import { parseNaturalTask } from '../lib/nlpTask';
import { formatShortDate, isOverdue, makeClientId } from '../lib/utils';
import { ConfirmDialog } from './ConfirmDialog';

interface TasksWorkspaceProps {
  tasks: TaskItem[];
  readOnly?: boolean;
  onChangeTasks: (tasks: TaskItem[]) => void;
}

const PRIORITY_TEXT: Record<TaskPriority, string> = {
  alta: 'text-[var(--danger)]',
  media: 'text-[var(--warn)]',
  baja: 'text-[var(--text-muted)]',
};

function getTaskStatus(task: TaskItem): TaskStatus {
  if (task.completed) return 'completada';
  return task.status === 'en_curso' ? 'en_curso' : 'pendiente';
}

export function TasksWorkspace({ tasks, readOnly = false, onChangeTasks }: TasksWorkspaceProps) {
  const [view, setView] = useState<'list' | 'kanban' | 'calendar'>('list');
  const [filter, setFilter] = useState<'todas' | 'pendientes' | 'vencidas' | 'completadas'>('todas');
  const [search, setSearch] = useState('');
  const [naturalInput, setNaturalInput] = useState('');
  const [newPriority, setNewPriority] = useState<TaskPriority>('media');
  const [newDue, setNewDue] = useState('');
  const [newRecurrence, setNewRecurrence] = useState<TaskRecurrence>('ninguna');
  const [newTag, setNewTag] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [subtaskDraft, setSubtaskDraft] = useState('');
  const [pendingDelete, setPendingDelete] = useState<TaskItem | null>(null);

  const overdueCount = useMemo(
    () => tasks.filter((t) => isOverdue(t.dueDate, t.completed)).length,
    [tasks]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (filter === 'pendientes' && t.completed) return false;
      if (filter === 'completadas' && !t.completed) return false;
      if (filter === 'vencidas' && !isOverdue(t.dueDate, t.completed)) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.tags ?? []).some((tg) => tg.toLowerCase().includes(q))
      );
    });
  }, [tasks, filter, search]);

  const parsedPreview = naturalInput.trim() ? parseNaturalTask(naturalInput) : null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !naturalInput.trim()) return;
    const parsed = parseNaturalTask(naturalInput);
    const task: TaskItem = {
      id: makeClientId('tsk'),
      title: parsed.title,
      description: '',
      priority: newPriority !== 'media' ? newPriority : parsed.priority,
      category: parsed.category,
      completed: false,
      status: 'pendiente',
      dueDate: newDue || parsed.dueDate,
      dueTime: parsed.dueTime,
      recurrence: newRecurrence !== 'ninguna' ? newRecurrence : parsed.recurrence,
      tags: newTag
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      subtasks: [],
      createdAt: new Date().toISOString(),
    };
    onChangeTasks([task, ...tasks]);
    setNaturalInput('');
    setNewDue('');
    setNewTag('');
    setNewPriority('media');
    setNewRecurrence('ninguna');
  };

  const setTaskStatus = (id: string, nextStatus: TaskStatus) => {
    if (readOnly) return;
    const now = new Date().toISOString();
    onChangeTasks(
      tasks.map((t) =>
        t.id === id
          ? {
              ...t,
              status: nextStatus,
              completed: nextStatus === 'completada',
              completedAt: nextStatus === 'completada' ? now : undefined,
            }
          : t
      )
    );
  };

  const addSubtask = (taskId: string) => {
    if (readOnly || !subtaskDraft.trim()) return;
    const sub: SubTaskItem = {
      id: makeClientId('sub'),
      title: subtaskDraft.trim(),
      completed: false,
    };
    onChangeTasks(
      tasks.map((t) => (t.id === taskId ? { ...t, subtasks: [...(t.subtasks ?? []), sub] } : t))
    );
    setSubtaskDraft('');
  };

  const toggleSubtask = (taskId: string, subId: string) => {
    if (readOnly) return;
    onChangeTasks(
      tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: (t.subtasks ?? []).map((s) =>
                s.id === subId ? { ...s, completed: !s.completed } : s
              ),
            }
          : t
      )
    );
  };

  // Current month calendar grid
  const calendarDays = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const firstDow = (new Date(year, month, 1).getDay() + 6) % 7; // Monday start
    const cells: Array<{ date?: string; day?: number; items: TaskItem[] }> = [];
    for (let i = 0; i < firstDow; i++) cells.push({ items: [] });
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        date: iso,
        day: d,
        items: filtered.filter((t) => t.dueDate === iso),
      });
    }
    return {
      label: new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric' }).format(now),
      cells,
    };
  }, [filtered]);

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col gap-4 overflow-hidden px-4 py-5 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl font-medium text-[var(--text-primary)]">Tareas</h1>
          <p className="text-xs text-[var(--text-muted)] tabular-nums">
            {tasks.filter((t) => !t.completed).length} pendiente(s) · {overdueCount} vencida(s) ·{' '}
            {tasks.filter((t) => t.completed).length} completada(s)
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-inset)] p-1">
          {[
            { id: 'list', label: 'Lista', icon: List },
            { id: 'kanban', label: 'Kanban', icon: Columns3 },
            { id: 'calendar', label: 'Calendario', icon: CalendarIcon },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setView(tab.id as 'list' | 'kanban' | 'calendar')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  view === tab.id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Overdue alert */}
      {overdueCount > 0 && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-[var(--danger)]/35 bg-[var(--danger)]/10 px-4 py-2.5 text-xs text-[var(--text-primary)]"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-[var(--danger)]" />
            Tienes <strong>{overdueCount}</strong> tarea(s) vencida(s).
          </span>
          <button
            type="button"
            onClick={() => setFilter('vencidas')}
            className="font-semibold text-[var(--danger)] hover:underline whitespace-nowrap"
          >
            Filtrar vencidas
          </button>
        </div>
      )}

      {/* Natural-language task creator */}
      {!readOnly && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Sparkles className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--accent)]" />
              <input
                type="text"
                aria-label="Nueva tarea en lenguaje natural"
                value={naturalInput}
                onChange={(e) => setNaturalInput(e.target.value)}
                placeholder='Ej: "Llamar al proveedor el viernes a las 3 urgente"'
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!naturalInput.trim()}
              className="press-pop inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] disabled:opacity-40 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Agregar
            </button>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Prioridad"
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-[var(--text-primary)]"
            >
              <option value="media">Prioridad media</option>
              <option value="alta">Prioridad alta</option>
              <option value="baja">Prioridad baja</option>
            </select>
            <input
              type="date"
              aria-label="Fecha límite"
              value={newDue}
              onChange={(e) => setNewDue(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-[var(--text-primary)]"
            />
            <select
              aria-label="Repetición"
              value={newRecurrence}
              onChange={(e) => setNewRecurrence(e.target.value as TaskRecurrence)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-[var(--text-primary)]"
            >
              <option value="ninguna">Sin repetición</option>
              <option value="diaria">Diaria</option>
              <option value="semanal">Semanal</option>
              <option value="mensual">Mensual</option>
            </select>
            <input
              type="text"
              aria-label="Etiquetas separadas por coma"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="Etiquetas (coma)"
              className="min-w-[140px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-[var(--text-primary)] placeholder-[var(--text-muted)]"
            />
          </div>
          {parsedPreview && (parsedPreview.dueDate || parsedPreview.dueTime || parsedPreview.priority === 'alta') && (
            <p className="mt-2 text-[11px] text-[var(--accent)]">
              Detectado: {parsedPreview.category} · Prioridad {parsedPreview.priority}
              {parsedPreview.dueDate ? ` · Fecha ${parsedPreview.dueDate}` : ''}
              {parsedPreview.dueTime ? ` · Hora ${parsedPreview.dueTime}` : ''}
              {parsedPreview.recurrence !== 'ninguna' ? ` · ${parsedPreview.recurrence}` : ''}
            </p>
          )}
        </form>
      )}

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['todas', 'pendientes', 'vencidas', 'completadas'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize whitespace-nowrap ${
                filter === f
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <input
          type="text"
          aria-label="Buscar tareas"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filtrar por texto o etiqueta…"
          className="w-full max-w-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
        />
      </div>

      {/* Views */}
      <div className="min-h-0 flex-1 overflow-y-auto pb-4">
        {view === 'list' && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {filtered.length === 0 ? (
              <p className="py-12 text-center text-sm text-[var(--text-muted)]">
                No hay tareas en este filtro.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((task) => {
                  const late = isOverdue(task.dueDate, task.completed);
                  const expanded = expandedId === task.id;
                  const subs = task.subtasks ?? [];
                  return (
                    <li key={task.id} className="p-4">
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={() =>
                            setTaskStatus(task.id, task.completed ? 'pendiente' : 'completada')
                          }
                          aria-label={task.completed ? 'Marcar como pendiente' : 'Completar tarea'}
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                            task.completed
                              ? 'border-[var(--ok)] bg-[var(--ok)] text-white'
                              : 'border-[var(--border-strong)] hover:border-[var(--accent)]'
                          }`}
                        >
                          {task.completed && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                        </button>
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => setExpandedId(expanded ? null : task.id)}
                            className={`text-left text-sm font-medium leading-snug ${
                              task.completed
                                ? 'text-[var(--text-muted)] line-through'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {task.title}
                          </button>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                            <span className={`font-medium capitalize ${PRIORITY_TEXT[task.priority]}`}>
                              {task.priority}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{task.category}</span>
                            {task.dueDate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className={`font-mono tabular-nums ${late ? 'text-[var(--danger)] font-semibold' : ''}`}>
                                  {late ? 'Vencida ' : ''}{formatShortDate(task.dueDate)}
                                  {task.dueTime ? ` ${task.dueTime}` : ''}
                                </span>
                              </>
                            )}
                            {task.recurrence && task.recurrence !== 'ninguna' && (
                              <span className="inline-flex items-center gap-1">
                                <Repeat className="h-3 w-3" /> {task.recurrence}
                              </span>
                            )}
                            {subs.length > 0 && (
                              <span className="font-mono tabular-nums">
                                {subs.filter((s) => s.completed).length}/{subs.length} subtareas
                              </span>
                            )}
                          </div>
                        </div>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => setPendingDelete(task)}
                            aria-label={`Eliminar tarea ${task.title}`}
                            className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--danger)]/10 hover:text-[var(--danger)]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      {expanded && (
                        <div className="mt-3 ml-8 space-y-2 border-t border-[var(--border-subtle)] pt-3">
                          {task.description && (
                            <p className="text-xs text-[var(--text-secondary)]">{task.description}</p>
                          )}
                          <ul className="space-y-1.5">
                            {subs.map((sub) => (
                              <li key={sub.id} className="flex items-center gap-2 text-xs">
                                <button
                                  type="button"
                                  disabled={readOnly}
                                  onClick={() => toggleSubtask(task.id, sub.id)}
                                  className={`flex h-4 w-4 items-center justify-center rounded border ${
                                    sub.completed
                                      ? 'border-[var(--ok)] bg-[var(--ok)] text-white'
                                      : 'border-[var(--border-strong)]'
                                  }`}
                                >
                                  {sub.completed && <Check className="h-3 w-3" />}
                                </button>
                                <span
                                  className={
                                    sub.completed
                                      ? 'text-[var(--text-muted)] line-through'
                                      : 'text-[var(--text-secondary)]'
                                  }
                                >
                                  {sub.title}
                                </span>
                              </li>
                            ))}
                          </ul>
                          {!readOnly && (
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={subtaskDraft}
                                onChange={(e) => setSubtaskDraft(e.target.value)}
                                placeholder="Añadir subtarea…"
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    addSubtask(task.id);
                                  }
                                }}
                                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                              />
                              <button
                                type="button"
                                onClick={() => addSubtask(task.id)}
                                className="rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-3 py-1 text-xs text-[var(--text-primary)]"
                              >
                                Añadir
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {view === 'kanban' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {([
              { id: 'pendiente', label: 'Pendiente' },
              { id: 'en_curso', label: 'En curso' },
              { id: 'completada', label: 'Completada' },
            ] as const).map((col) => {
              const items = filtered.filter((t) => getTaskStatus(t) === col.id);
              return (
                <div
                  key={col.id}
                  className="flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
                >
                  <div className="mb-3 flex items-center justify-between px-1">
                    <h2 className="text-xs font-semibold text-[var(--text-primary)]">{col.label}</h2>
                    <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                      {items.length}
                    </span>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    {items.length === 0 ? (
                      <p className="py-6 text-center text-xs text-[var(--text-muted)]">Vacío</p>
                    ) : (
                      items.map((task) => (
                        <div
                          key={task.id}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"
                        >
                          <p className="text-sm font-medium text-[var(--text-primary)]">
                            {task.title}
                          </p>
                          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                            {task.category} ·{' '}
                            <span className={PRIORITY_TEXT[task.priority]}>{task.priority}</span>
                          </p>
                          {!readOnly && (
                            <div className="mt-2.5 flex flex-wrap gap-1">
                              {(['pendiente', 'en_curso', 'completada'] as const)
                                .filter((s) => s !== col.id)
                                .map((next) => (
                                  <button
                                    key={next}
                                    type="button"
                                    onClick={() => setTaskStatus(task.id, next)}
                                    className="rounded border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                                  >
                                    → {next === 'pendiente' ? 'Pendiente' : next === 'en_curso' ? 'En curso' : 'Hecha'}
                                  </button>
                                ))}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {view === 'calendar' && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <h2 className="mb-3 text-sm font-semibold capitalize text-[var(--text-primary)]">
              {calendarDays.label}
            </h2>
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[var(--text-muted)]">
              {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => (
                <div key={d} className="py-1">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.cells.map((cell, idx) => (
                <div
                  key={cell.date ?? `empty-${idx}`}
                  className={`min-h-[76px] rounded-lg border p-1.5 text-[11px] ${
                    cell.day
                      ? 'border-[var(--border-subtle)] bg-[var(--bg-inset)]'
                      : 'border-transparent bg-transparent'
                  }`}
                >
                  {cell.day && (
                    <>
                      <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                        {cell.day}
                      </span>
                      <div className="mt-1 flex flex-col gap-1">
                        {cell.items.slice(0, 2).map((item) => (
                          <div
                            key={item.id}
                            className={`truncate rounded px-1 py-0.5 text-[10px] ${
                              item.completed
                                ? 'bg-[var(--ok)]/15 text-[var(--ok)] line-through'
                                : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            }`}
                            title={item.title}
                          >
                            {item.title}
                          </div>
                        ))}
                        {cell.items.length > 2 && (
                          <span className="text-[10px] text-[var(--text-muted)]">
                            +{cell.items.length - 2} más
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="¿Eliminar tarea?"
        description={`Se eliminará "${pendingDelete?.title ?? ''}". Podrás usar Deshacer desde la notificación si cambias de opinión.`}
        confirmLabel="Eliminar"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            onChangeTasks(tasks.filter((t) => t.id !== pendingDelete.id));
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
