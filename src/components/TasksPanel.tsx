import React, { useState } from 'react';
import { Check, Plus, StickyNote, Trash2 } from 'lucide-react';
import type { NoteItem, TaskItem, TaskPriority } from '../types';
import { formatShortDate, makeClientId } from '../lib/utils';

interface TasksPanelProps {
  tasks: TaskItem[];
  notes: NoteItem[];
  onChangeTasks: (tasks: TaskItem[]) => void;
  onChangeNotes: (notes: NoteItem[]) => void;
}

const PRIORITY_STYLE: Record<TaskPriority, string> = {
  alta: 'text-rose-400',
  media: 'text-amber-400',
  baja: 'text-[#94A6BF]',
};

export function TasksPanel({ tasks, notes, onChangeTasks, onChangeNotes }: TasksPanelProps) {
  const [subTab, setSubTab] = useState<'tasks' | 'notes'>('tasks');
  const [statusFilter, setStatusFilter] = useState<'todas' | 'pendientes' | 'completadas'>('todas');

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('media');
  const [newTaskCategory, setNewTaskCategory] = useState('General');

  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteContent, setNewNoteContent] = useState('');
  const [newNoteTag, setNewNoteTag] = useState('notas');

  const pendingCount = tasks.filter((t) => !t.completed).length;
  const completedCount = tasks.filter((t) => t.completed).length;

  const filteredTasks = tasks.filter((t) => {
    if (statusFilter === 'pendientes') return !t.completed;
    if (statusFilter === 'completadas') return t.completed;
    return true;
  });

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTaskTitle.trim();
    if (!title) return;
    const item: TaskItem = {
      id: makeClientId('tsk'),
      title,
      description: '',
      priority: newTaskPriority,
      category: newTaskCategory.trim() || 'General',
      completed: false,
      createdAt: new Date().toISOString(),
    };
    onChangeTasks([item, ...tasks]);
    setNewTaskTitle('');
  };

  const toggleTask = (id: string) => {
    onChangeTasks(
      tasks.map((t) =>
        t.id === id
          ? {
              ...t,
              completed: !t.completed,
              completedAt: !t.completed ? new Date().toISOString() : undefined,
            }
          : t
      )
    );
  };

  const deleteTask = (id: string) => {
    onChangeTasks(tasks.filter((t) => t.id !== id));
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newNoteTitle.trim();
    const content = newNoteContent.trim();
    if (!title && !content) return;
    const now = new Date().toISOString();
    const note: NoteItem = {
      id: makeClientId('not'),
      title: title || 'Nota rápida',
      content,
      tag: newNoteTag.trim() || 'General',
      createdAt: now,
      updatedAt: now,
    };
    onChangeNotes([note, ...notes]);
    setNewNoteTitle('');
    setNewNoteContent('');
  };

  const deleteNote = (id: string) => {
    onChangeNotes(notes.filter((n) => n.id !== id));
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-2.5">
        <div className="flex items-center rounded-lg bg-[#090E17] p-0.5">
          <button
            type="button"
            onClick={() => setSubTab('tasks')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'tasks'
                ? 'bg-white/[0.10] text-[#F1F5F9]'
                : 'text-[#788BA6] hover:text-[#D1DCEA]'
            }`}
          >
            Tareas ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('notes')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'notes'
                ? 'bg-white/[0.10] text-[#F1F5F9]'
                : 'text-[#788BA6] hover:text-[#D1DCEA]'
            }`}
          >
            Notas ({notes.length})
          </button>
        </div>

        {subTab === 'tasks' && (
          <div className="flex items-center gap-2 text-[11px]">
            {(['todas', 'pendientes', 'completadas'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`capitalize transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === status
                    ? 'font-semibold text-[#60A5FA]'
                    : 'text-[#657994] hover:text-[#D1DCEA]'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        )}
      </div>

      {subTab === 'tasks' ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <form
            onSubmit={handleAddTask}
            className="flex flex-col gap-2 border-b border-white/[0.06] bg-[#0B121D] px-4 py-3"
          >
            <input
              type="text"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="Nueva tarea rápida..."
              className="w-full rounded-lg border border-white/[0.10] bg-[#162135] px-3 py-1.5 text-xs text-[#F1F5F9] placeholder-[#657994] focus:border-[#3B82F6]/60 focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <select
                aria-label="Prioridad"
                value={newTaskPriority}
                onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
                className="rounded-lg border border-white/[0.10] bg-[#162135] px-2.5 py-1.5 text-xs text-[#D1DCEA] focus:border-[#3B82F6]/60 focus:outline-none"
              >
                <option value="alta">Alta</option>
                <option value="media">Media</option>
                <option value="baja">Baja</option>
              </select>
              <input
                type="text"
                aria-label="Categoría"
                value={newTaskCategory}
                onChange={(e) => setNewTaskCategory(e.target.value)}
                placeholder="Área"
                className="min-w-0 flex-1 rounded-lg border border-white/[0.10] bg-[#162135] px-2.5 py-1.5 text-xs text-[#D1DCEA] placeholder-[#657994] focus:border-[#3B82F6]/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newTaskTitle.trim()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#3B82F6] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] transition-colors hover:bg-[#3B82F6] disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar
              </button>
            </div>
          </form>

          <div className="flex-1 overflow-y-auto px-4 py-2">
            {filteredTasks.length === 0 ? (
              <div className="py-16 text-center text-xs text-[#657994]">
                No hay tareas en este filtro.
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {filteredTasks.map((task) => (
                  <li key={task.id} className="group flex items-start gap-3 py-3">
                    <button
                      type="button"
                      onClick={() => toggleTask(task.id)}
                      aria-label={task.completed ? 'Marcar como pendiente' : 'Completar tarea'}
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                        task.completed
                          ? 'border-emerald-400 bg-emerald-400/20 text-emerald-300'
                          : 'border-white/[0.22] hover:border-[#3B82F6]'
                      }`}
                    >
                      {task.completed && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium leading-snug ${
                          task.completed ? 'text-[#657994] line-through' : 'text-[#E8EEF7]'
                        }`}
                      >
                        {task.title}
                      </p>
                      {task.description && (
                        <p className="mt-0.5 text-xs leading-relaxed text-[#8799B3]">
                          {task.description}
                        </p>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#657994]">
                        <span className={`font-medium capitalize ${PRIORITY_STYLE[task.priority]}`}>
                          Prioridad {task.priority}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{task.category}</span>
                        {task.dueDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Vence {formatShortDate(task.dueDate)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => deleteTask(task.id)}
                      aria-label="Eliminar tarea"
                      className="rounded p-1.5 text-[#657994] opacity-0 transition-all hover:bg-rose-500/10 hover:text-rose-400 group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-white/[0.06] px-4 py-2 text-[11px] text-[#657994] tabular-nums">
            {completedCount} completada(s) · {pendingCount} pendiente(s) · Guardado en localStorage
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <form
            onSubmit={handleAddNote}
            className="flex flex-col gap-2 border-b border-white/[0.06] bg-[#0B121D] px-4 py-3"
          >
            <div className="flex gap-2">
              <input
                type="text"
                value={newNoteTitle}
                onChange={(e) => setNewNoteTitle(e.target.value)}
                placeholder="Título de la nota..."
                className="min-w-0 flex-1 rounded-lg border border-white/[0.10] bg-[#162135] px-3 py-1.5 text-xs text-[#F1F5F9] placeholder-[#657994] focus:border-[#3B82F6]/60 focus:outline-none"
              />
              <input
                type="text"
                value={newNoteTag}
                onChange={(e) => setNewNoteTag(e.target.value)}
                placeholder="Etiqueta"
                className="w-24 rounded-lg border border-white/[0.10] bg-[#162135] px-2.5 py-1.5 text-xs text-[#D1DCEA] placeholder-[#657994] focus:border-[#3B82F6]/60 focus:outline-none"
              />
            </div>
            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={newNoteContent}
                onChange={(e) => setNewNoteContent(e.target.value)}
                placeholder="Contenido o apuntes estratégicos..."
                className="min-w-0 flex-1 resize-none rounded-lg border border-white/[0.10] bg-[#162135] px-3 py-1.5 text-xs text-[#F1F5F9] placeholder-[#657994] focus:border-[#3B82F6]/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newNoteTitle.trim() && !newNoteContent.trim()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#3B82F6] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] transition-colors hover:bg-[#3B82F6] disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Guardar
              </button>
            </div>
          </form>

          <div className="flex-1 overflow-y-auto px-4 py-4">
            {notes.length === 0 ? (
              <div className="py-16 text-center text-xs text-[#657994]">
                <StickyNote className="mx-auto mb-2 h-7 w-7 text-[#465872]" />
                No hay notas guardadas todavía.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {notes.map((note) => (
                  <article
                    key={note.id}
                    className="group rounded-xl border border-white/[0.08] bg-[#152033] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-medium text-[#E8EEF7]">{note.title}</h4>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#657994]">
                          <span>{note.tag}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatShortDate(note.updatedAt)}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteNote(note.id)}
                        aria-label="Eliminar nota"
                        className="rounded p-1 text-[#657994] opacity-0 transition-all hover:bg-rose-500/10 hover:text-rose-400 group-hover:opacity-100 focus-visible:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#BAC9DE]">
                      {note.content}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
