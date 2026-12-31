import React, { useState } from 'react';
import { Info, Play, Plus, Trash2 } from 'lucide-react';
import type { AutomationActionType, AutomationLog, AutomationRule, AutomationTrigger } from '../types';
import { AUTOMATION_TEMPLATES } from '../lib/automations';
import { formatShortDate, makeClientId } from '../lib/utils';
import { ConfirmDialog } from './ConfirmDialog';

interface AutomationsWorkspaceProps {
  rules: AutomationRule[];
  logs: AutomationLog[];
  readOnly?: boolean;
  onChangeRules: (rules: AutomationRule[]) => void;
  onRunNow: () => void;
}

const TRIGGER_LABELS: Record<AutomationTrigger, string> = {
  low_stock: 'Cuando un producto tenga stock bajo',
  task_overdue: 'Cuando existan tareas vencidas',
  budget_exceeded: 'Cuando se supere un presupuesto',
  new_document: 'Cuando se cree un documento nuevo',
};

const ACTION_LABELS: Record<AutomationActionType, string> = {
  create_task: 'Crear tarea automática',
  create_note: 'Guardar nota de alerta',
  notify: 'Mostrar aviso en pantalla',
};

export function AutomationsWorkspace({
  rules,
  logs,
  readOnly = false,
  onChangeRules,
  onRunNow,
}: AutomationsWorkspaceProps) {
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState<AutomationTrigger>('low_stock');
  const [actionType, setActionType] = useState<AutomationActionType>('create_task');
  const [template, setTemplate] = useState('Revisar {{name}} ({{sku}})');
  const [pendingDelete, setPendingDelete] = useState<AutomationRule | null>(null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !name.trim()) return;
    const rule: AutomationRule = {
      id: makeClientId('auto'),
      name: name.trim(),
      enabled: true,
      trigger,
      actionType,
      actionTemplate: template.trim() || 'Alerta automática',
      requiresServer: false,
      createdAt: new Date().toISOString(),
    };
    onChangeRules([rule, ...rules]);
    setName('');
  };

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col gap-4 overflow-y-auto px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl font-medium text-[var(--text-primary)]">Automatizaciones</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Reglas «Cuando pase X, hacer Y» con registro real de ejecuciones
          </p>
        </div>
        <button
          type="button"
          onClick={onRunNow}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)]"
        >
          <Play className="h-3.5 w-3.5" /> Evaluar ahora
        </button>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-secondary)]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
        <p>
          Las automatizaciones locales se ejecutan <strong>mientras la app está abierta</strong>. Reglas programadas con la aplicación cerrada (por ejemplo, envíos nocturnos o alertas por correo) requieren un servidor/cron externo activo.
        </p>
      </div>

      {!readOnly && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2"
        >
          <input
            type="text"
            required
            placeholder="Nombre de la regla"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--text-primary)]"
          />
          <select
            aria-label="Disparador"
            value={trigger}
            onChange={(e) => setTrigger(e.target.value as AutomationTrigger)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--text-primary)]"
          >
            {Object.entries(TRIGGER_LABELS).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
          <select
            aria-label="Acción"
            value={actionType}
            onChange={(e) => setActionType(e.target.value as AutomationActionType)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--text-primary)]"
          >
            {Object.entries(ACTION_LABELS).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Plantilla de mensaje"
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)]"
            >
              <Plus className="h-3.5 w-3.5" /> Crear
            </button>
          </div>
        </form>
      )}

      {/* Templates */}
      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          {AUTOMATION_TEMPLATES.map((tpl) => (
            <button
              key={tpl.name}
              type="button"
              onClick={() =>
                onChangeRules([
                  { ...tpl, id: makeClientId('auto'), createdAt: new Date().toISOString() },
                  ...rules,
                ])
              }
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[11px] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
            >
              + Plantilla: {tpl.name}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Reglas ({rules.length})
          </h2>
          <ul className="divide-y divide-[var(--border-subtle)] text-xs">
            {rules.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-3 py-3">
                <div>
                  <p className="font-medium text-[var(--text-primary)]">{r.name}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {TRIGGER_LABELS[r.trigger]} → {ACTION_LABELS[r.actionType]} · Requiere app abierta
                  </p>
                </div>
                {!readOnly && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeRules(rules.map((x) => (x.id === r.id ? { ...x, enabled: !x.enabled } : x)))
                      }
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                        r.enabled
                          ? 'bg-[var(--ok)]/15 text-[var(--ok)]'
                          : 'bg-[var(--bg-inset)] text-[var(--text-muted)]'
                      }`}
                    >
                      {r.enabled ? 'Activa' : 'Pausada'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(r)}
                      aria-label={`Eliminar ${r.name}`}
                      className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Registro de ejecuciones ({logs.length})
          </h2>
          {logs.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--text-muted)]">
              Sin ejecuciones todavía. Pulsa «Evaluar ahora».
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] text-xs">
              {logs.slice(0, 30).map((log) => (
                <li key={log.id} className="py-2.5">
                  <p className="font-medium text-[var(--text-primary)]">{log.ruleName}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {log.detail} · {formatShortDate(log.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="¿Eliminar automatización?"
        description={`Se eliminará la regla "${pendingDelete?.name ?? ''}".`}
        confirmLabel="Eliminar"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            onChangeRules(rules.filter((x) => x.id !== pendingDelete.id));
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
