import type { AutomationLog, AutomationRule, TaskItem, WorkspaceState } from '../types';
import { isOverdue, makeClientId } from './utils';

export const AUTOMATION_TEMPLATES: Array<Omit<AutomationRule, 'id' | 'createdAt'>> = [
  {
    name: 'Stock bajo → Crear tarea de reposición',
    enabled: true,
    trigger: 'low_stock',
    actionType: 'create_task',
    actionTemplate: 'Reponer {{name}} ({{sku}}) — quedan {{stock}} uds (mínimo {{minStock}})',
    requiresServer: false,
  },
  {
    name: 'Tarea vencida → Notificar alerta',
    enabled: true,
    trigger: 'task_overdue',
    actionType: 'notify',
    actionTemplate: 'Hay {{count}} tarea(s) vencida(s) pendientes.',
    requiresServer: false,
  },
  {
    name: 'Presupuesto superado → Guardar nota de alerta',
    enabled: true,
    trigger: 'budget_exceeded',
    actionType: 'create_note',
    actionTemplate: 'Alerta: la categoría {{category}} superó su límite mensual.',
    requiresServer: false,
  },
  {
    name: 'Documento nuevo → Registrar tarea de revisión',
    enabled: false,
    trigger: 'new_document',
    actionType: 'create_task',
    actionTemplate: 'Revisar documento "{{title}}" antes de enviar.',
    requiresServer: false,
  },
];

export interface AutomationRunResult {
  newTasks: TaskItem[];
  newLogs: AutomationLog[];
  notifications: string[];
}

export function evaluateAutomations(
  workspace: WorkspaceState,
  event: 'inventory_change' | 'task_check' | 'budget_check' | 'new_document',
  context?: { docTitle?: string }
): AutomationRunResult {
  const newTasks: TaskItem[] = [];
  const newLogs: AutomationLog[] = [];
  const notifications: string[] = [];
  const now = new Date().toISOString();

  for (const rule of workspace.automations) {
    if (!rule.enabled) continue;

    if (event === 'inventory_change' && rule.trigger === 'low_stock') {
      const lowItems = workspace.inventory.filter((p) => p.stock <= p.minStock);
      for (const item of lowItems.slice(0, 3)) {
        const exists = workspace.tasks.some(
          (t) => !t.completed && t.title.includes(item.sku)
        );
        if (exists) continue;
        const text = rule.actionTemplate
          .replace(/\{\{name\}\}/g, item.name)
          .replace(/\{\{sku\}\}/g, item.sku)
          .replace(/\{\{stock\}\}/g, String(item.stock))
          .replace(/\{\{minStock\}\}/g, String(item.minStock));

        if (rule.actionType === 'create_task') {
          newTasks.push({
            id: makeClientId('tsk'),
            title: text,
            description: `Generada automáticamente por "${rule.name}"`,
            priority: 'alta',
            category: 'Inventario',
            completed: false,
            status: 'pendiente',
            linkedProductId: item.id,
            createdAt: now,
          });
        } else if (rule.actionType === 'notify') {
          notifications.push(text);
        }
        newLogs.push({
          id: makeClientId('alog'),
          ruleId: rule.id,
          ruleName: rule.name,
          trigger: rule.trigger,
          detail: text,
          status: 'ok',
          createdAt: now,
        });
      }
    }

    if (event === 'task_check' && rule.trigger === 'task_overdue') {
      const overdue = workspace.tasks.filter((t) => isOverdue(t.dueDate, t.completed));
      if (overdue.length > 0) {
        const text = rule.actionTemplate.replace(/\{\{count\}\}/g, String(overdue.length));
        notifications.push(text);
        newLogs.push({
          id: makeClientId('alog'),
          ruleId: rule.id,
          ruleName: rule.name,
          trigger: rule.trigger,
          detail: text,
          status: 'ok',
          createdAt: now,
        });
      }
    }

    if (event === 'new_document' && rule.trigger === 'new_document' && context?.docTitle) {
      const text = rule.actionTemplate.replace(/\{\{title\}\}/g, context.docTitle);
      if (rule.actionType === 'create_task') {
        newTasks.push({
          id: makeClientId('tsk'),
          title: text,
          description: `Generada automáticamente al crear el documento.`,
          priority: 'media',
          category: 'Documentos',
          completed: false,
          status: 'pendiente',
          createdAt: now,
        });
      } else {
        notifications.push(text);
      }
      newLogs.push({
        id: makeClientId('alog'),
        ruleId: rule.id,
        ruleName: rule.name,
        trigger: rule.trigger,
        detail: text,
        status: 'ok',
        createdAt: now,
      });
    }
  }

  return { newTasks, newLogs, notifications };
}
