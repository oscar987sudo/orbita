import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Calculator,
  CheckSquare,
  FileText,
  FolderOpen,
  MessageSquare,
  Package,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { CurrencyCode, NavSection, WorkspaceState } from '../types';
import { summarizeCashFlow } from '../lib/finance';
import { formatCurrency, formatShortDate, isOverdue, todayIso } from '../lib/utils';
import { OrbitalVisualizer } from './OrbitalVisualizer';

interface HomeDashboardProps {
  userName: string;
  currency: CurrencyCode;
  workspace: WorkspaceState;
  reduceMotion: boolean;
  showTutorialHint: boolean;
  onNavigate: (section: NavSection) => void;
  onQuickPrompt: (prompt: string) => void;
  onStartTutorial: () => void;
}

export function HomeDashboard({
  userName,
  currency,
  workspace,
  reduceMotion,
  showTutorialHint,
  onNavigate,
  onQuickPrompt,
  onStartTutorial,
}: HomeDashboardProps) {
  const today = todayIso();
  const pendingTasks = workspace.tasks.filter((t) => !t.completed);
  const dueTodayOrOverdue = pendingTasks.filter(
    (t) => !t.dueDate || t.dueDate <= today
  );
  const overdueTasks = pendingTasks.filter((t) => isOverdue(t.dueDate, t.completed));
  const lowStockItems = workspace.inventory.filter((p) => p.stock <= p.minStock);
  const inventoryValue = workspace.inventory.reduce((sum, p) => sum + p.stock * p.price, 0);
  const cashFlow = summarizeCashFlow(workspace.transactions, currency);
  const activeFolders = workspace.folders.filter((f) => !f.deletedAt).length;

  const greetingName = userName.trim() ? `, ${userName.trim()}` : '';

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col gap-6 overflow-y-auto px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
      {/* Hero strip */}
      <section className="relative overflow-hidden rounded-[28px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)] sm:p-8">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="hero-orb hero-orb-1 opacity-70" />
          <div className="hero-orb hero-orb-2 opacity-70" />
        </div>

        <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
              <Sparkles className="h-3 w-3 text-[var(--accent)]" />
              Tu espacio de trabajo
            </span>
            <h1 className="mt-4 font-editorial text-[30px] font-normal leading-[1.08] tracking-tight text-[var(--text-primary)] sm:text-[38px]">
              Resumen operativo{greetingName}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
              {pendingTasks.length} tarea(s) pendientes · {lowStockItems.length} alerta(s) de stock bajo ·{' '}
              {workspace.documents.length} documento(s) guardados · {activeFolders} carpeta(s)
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('chat')}
                className="btn-primary-touch press-pop inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-semibold text-[var(--accent-fg)]"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Abrir agente
              </button>
              <button
                type="button"
                onClick={() =>
                  onQuickPrompt(
                    'Revisa el inventario con stock bajo, calcula el costo de reposición para duplicar el stock mínimo y crea una orden de compra.'
                  )
                }
                className="press-pop inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs font-medium text-[var(--text-primary)] shadow-sm transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                Plan de reposición IA
              </button>
              {showTutorialHint && (
                <button
                  type="button"
                  onClick={onStartTutorial}
                  className="press-pop inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] px-3 py-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  Ver guía rápida (4 pasos)
                </button>
              )}
            </div>
          </div>

          <div className="hidden shrink-0 lg:block">
            <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-inset)]/60 p-3 backdrop-blur-sm">
              <OrbitalVisualizer compact reduceMotion={reduceMotion} />
            </div>
          </div>
        </div>
      </section>

      {/* KPI summary row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('finanzas')}
          className="surface-card-interactive group flex flex-col rounded-2xl p-4 text-left sm:p-5"
        >
          <span className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--text-muted)]">
              Balance neto ({currency})
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <TrendingUp className="h-4 w-4" />
            </span>
          </span>
          <span
            className={`mt-2 font-mono text-lg font-semibold tabular-nums sm:text-2xl ${
              cashFlow.net >= 0 ? 'text-[var(--ok)]' : 'text-[var(--danger)]'
            }`}
          >
            {formatCurrency(cashFlow.net, currency)}
          </span>
          <span className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
            <span>Ingresos {formatCurrency(cashFlow.income, currency)}</span>
            <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tareas')}
          className="surface-card-interactive group flex flex-col rounded-2xl p-4 text-left sm:p-5"
        >
          <span className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--text-muted)]">
              Tareas activas
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <CheckSquare className="h-4 w-4" />
            </span>
          </span>
          <span className="mt-2 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums sm:text-2xl">
            {pendingTasks.length}
          </span>
          <span
            className={`mt-1.5 text-[11px] ${
              overdueTasks.length > 0 ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]'
            }`}
          >
            {overdueTasks.length > 0 ? `${overdueTasks.length} vencida(s)` : 'Sin vencidas'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inventario')}
          className="surface-card-interactive group flex flex-col rounded-2xl p-4 text-left sm:p-5"
        >
          <span className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--text-muted)]">
              Valor inventario
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Package className="h-4 w-4" />
            </span>
          </span>
          <span className="mt-2 truncate font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums sm:text-2xl">
            {formatCurrency(inventoryValue, currency)}
          </span>
          <span className="mt-1.5 text-[11px] text-[var(--text-muted)]">
            {workspace.inventory.length} SKU registrados
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inventario')}
          className="surface-card-interactive group flex flex-col rounded-2xl p-4 text-left sm:p-5"
        >
          <span className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--text-muted)]">
              Alertas stock bajo
            </span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                lowStockItems.length > 0
                  ? 'bg-[color-mix(in_srgb,var(--warn)_16%,transparent)] text-[var(--warn)]'
                  : 'bg-[var(--accent-soft)] text-[var(--ok)]'
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </span>
          </span>
          <span
            className={`mt-2 font-mono text-lg font-semibold tabular-nums sm:text-2xl ${
              lowStockItems.length > 0 ? 'text-[var(--warn)]' : 'text-[var(--ok)]'
            }`}
          >
            {lowStockItems.length}
          </span>
          <span className="mt-1.5 text-[11px] text-[var(--text-muted)]">
            {lowStockItems.length > 0 ? 'Requiere reposición' : 'Stock saludable'}
          </span>
        </button>
      </div>

      {/* Main two-column operational overview */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3.5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <CheckSquare className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Prioridades de hoy
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tareas')}
              className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Ver todas <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {dueTodayOrOverdue.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-9 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bg-inset)] text-[var(--text-muted)]">
                <CheckSquare className="h-4 w-4" />
              </span>
              <p className="text-xs text-[var(--text-muted)]">
                No tienes tareas pendientes para hoy.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {dueTodayOrOverdue.slice(0, 5).map((task) => {
                const late = isOverdue(task.dueDate, task.completed);
                return (
                  <li key={task.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          task.priority === 'alta'
                            ? 'bg-[var(--danger)]'
                            : task.priority === 'media'
                              ? 'bg-[var(--warn)]'
                              : 'bg-[var(--text-muted)]'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {task.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {task.category} · Prioridad {task.priority}
                          {task.dueDate && ` · ${late ? 'Vencida ' : ''}${formatShortDate(task.dueDate)}`}
                        </p>
                      </div>
                    </div>
                    {late && (
                      <span className="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] px-2 py-0.5 text-[10px] font-semibold text-[var(--danger)]">
                        Vencida
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3.5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--warn)_16%,transparent)] text-[var(--warn)]">
                <Package className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Productos por reponer
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventario')}
              className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Abrir inventario <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {lowStockItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-9 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bg-inset)] text-[var(--ok)]">
                <Package className="h-4 w-4" />
              </span>
              <p className="text-xs text-[var(--text-muted)]">
                Todos los SKUs están por encima del mínimo.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {lowStockItems.slice(0, 5).map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                      {item.name}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                      {item.sku} · {item.supplier}
                    </p>
                  </div>
                  <div className="shrink-0 text-right font-mono text-xs tabular-nums">
                    <span className="font-semibold text-[var(--warn)]">{item.stock} uds</span>
                    <p className="text-[11px] text-[var(--text-muted)]">mín. {item.minStock}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('finanzas')}
          className="surface-card-interactive group flex items-center gap-3 rounded-2xl p-4 text-left"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Calculator className="h-4.5 w-4.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[var(--text-primary)]">
              Calculadoras y escenarios
            </span>
            <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
              Margen, IVA, préstamos y flujo
            </span>
          </span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('documentos')}
          className="surface-card-interactive group flex items-center gap-3 rounded-2xl p-4 text-left"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <FileText className="h-4.5 w-4.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[var(--text-primary)]">
              Crear desde plantilla
            </span>
            <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
              Cotización, orden o contrato
            </span>
          </span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('carpetas')}
          className="surface-card-interactive group flex items-center gap-3 rounded-2xl p-4 text-left"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <FolderOpen className="h-4.5 w-4.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[var(--text-primary)]">
              Carpetas de código
            </span>
            <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
              {activeFolders} carpeta(s) · {workspace.codeFiles.length} archivo(s)
            </span>
          </span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('automatizaciones')}
          className="surface-card-interactive group flex items-center gap-3 rounded-2xl p-4 text-left"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Sparkles className="h-4.5 w-4.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[var(--text-primary)]">
              Reglas automáticas
            </span>
            <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
              {workspace.automations.filter((a) => a.enabled).length} activa(s)
            </span>
          </span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]" />
        </button>
      </div>
    </div>
  );
}
