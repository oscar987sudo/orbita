import React, { useEffect, useRef, useState } from 'react';
import { CheckSquare, GripHorizontal, Minus, Maximize2, X } from 'lucide-react';
import type { NoteItem, TaskItem } from '../types';
import { TasksPanel } from './TasksPanel';

interface TasksFloatingWindowProps {
  open: boolean;
  minimized: boolean;
  sidebarOpen: boolean;
  tasks: TaskItem[];
  notes: NoteItem[];
  onChangeTasks: (tasks: TaskItem[]) => void;
  onChangeNotes: (notes: NoteItem[]) => void;
  onToggleMinimize: () => void;
  onClose: () => void;
}

export function TasksFloatingWindow({
  open,
  minimized,
  sidebarOpen,
  tasks,
  notes,
  onChangeTasks,
  onChangeNotes,
  onToggleMinimize,
  onClose,
}: TasksFloatingWindowProps) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Reset drag offset if window closes
  useEffect(() => {
    if (!open) {
      setOffset({ x: 0, y: 0 });
    }
  }, [open]);

  if (!open) return null;

  const pendingCount = tasks.filter((t) => !t.completed).length;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const clampedX = Math.max(-220, Math.min(dx + dragRef.current.origX, window.innerWidth - 380));
    const clampedY = Math.max(-(window.innerHeight - 160), Math.min(dy + dragRef.current.origY, 20));
    setOffset({ x: clampedX, y: clampedY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      dragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const dockPositionClass = sidebarOpen ? 'left-3 lg:left-[262px]' : 'left-3 lg:left-4';

  // Minimized floating dock bar
  if (minimized) {
    return (
      <div
        className={`animate-float-window fixed bottom-4 z-40 ${dockPositionClass}`}
      >
        <div className="flex items-center gap-2 rounded-2xl border border-[#3B82F6]/35 bg-[#0C131F]/95 px-3 py-2 shadow-[0_14px_40px_rgba(0,0,0,0.48)] backdrop-blur-md">
          <button
            type="button"
            onClick={onToggleMinimize}
            className="press-pop flex items-center gap-2 text-xs font-medium text-[#F1F5F9]"
          >
            <CheckSquare className="h-4 w-4 text-[#60A5FA]" />
            <span className="font-mono text-[#BFDBFE]">/tareas</span>
            <span className="text-[#788BA6] tabular-nums">· {pendingCount} pendientes</span>
          </button>
          <button
            type="button"
            onClick={onToggleMinimize}
            aria-label="Restaurar ventana de tareas"
            className="press-pop rounded-md p-1 text-[#8799B3] hover:bg-white/[0.08] hover:text-white"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar tareas"
            className="press-pop rounded-md p-1 text-[#8799B3] hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-label="Ventana flotante de tareas"
      style={{
        transform: `translate(${offset.x}px, ${offset.y}px)`,
      }}
      className={`animate-float-window fixed bottom-4 z-40 flex h-[min(560px,calc(100vh-88px))] w-[min(410px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0F1624]/96 shadow-[0_24px_64px_rgba(0,0,0,0.58),0_0_0_1px_rgba(59,130,246,0.16)] backdrop-blur-xl ${dockPositionClass}`}
    >
      {/* Draggable Title Bar */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="flex shrink-0 cursor-grab items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0A101B]/90 px-3.5 py-2.5 select-none active:cursor-grabbing"
      >
        <div className="flex min-w-0 items-center gap-2">
          <GripHorizontal className="h-4 w-4 shrink-0 text-[#4F6482]" />
          <CheckSquare className="h-4 w-4 shrink-0 text-[#60A5FA]" />
          <span className="font-mono text-xs font-medium text-[#BFDBFE]">/tareas</span>
          <span className="text-[11px] text-[#788BA6] tabular-nums">
            · {pendingCount} pendientes
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleMinimize}
            title="Minimizar ventana"
            aria-label="Minimizar tareas"
            className="press-pop rounded-lg p-1 text-[#8799B3] hover:bg-white/[0.08] hover:text-white"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Cerrar ventana"
            aria-label="Cerrar tareas"
            className="press-pop rounded-lg p-1 text-[#8799B3] hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live Tasks & Notes Body */}
      <div className="min-h-0 flex-1">
        <TasksPanel
          tasks={tasks}
          notes={notes}
          onChangeTasks={onChangeTasks}
          onChangeNotes={onChangeNotes}
        />
      </div>
    </div>
  );
}
