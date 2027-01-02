import type { TaskItem } from '../types';
import { dayKey } from './aiLimits';

export interface AppNotification {
  id: string;
  kind: 'task' | 'project' | 'usage' | 'system';
  title: string;
  detail: string;
  createdAt: string;
  action?: { label: string; section?: string };
}

const READ_KEY = 'orbita_notifications_read_v1';

export function getReadNotificationIds(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(READ_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

export function markNotificationRead(id: string): void {
  const ids = getReadNotificationIds();
  ids.add(id);
  try {
    localStorage.setItem(READ_KEY, JSON.stringify([...ids].slice(-300)));
  } catch {
    // ignore
  }
}

export function buildTaskNotifications(tasks: TaskItem[]): AppNotification[] {
  const today = dayKey();
  const inThreeDays = new Date();
  inThreeDays.setDate(inThreeDays.getDate() + 3);
  const limit = inThreeDays.toISOString().slice(0, 10);

  return tasks
    .filter((t) => !t.completed && t.dueDate)
    .filter((t) => (t.dueDate ?? '') <= limit)
    .slice(0, 12)
    .map((t) => {
      const overdue = (t.dueDate ?? '') < today;
      return {
        id: `task-${t.id}`,
        kind: 'task' as const,
        title: overdue ? 'Tarea vencida' : 'Tarea próxima a vencer',
        detail: `${t.title} · ${t.dueDate}`,
        createdAt: new Date().toISOString(),
        action: { label: 'Ver tareas', section: 'tareas' },
      };
    });
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission> {
  if (!('Notification' in window)) return 'denied';
  if (Notification.permission === 'default') return Notification.requestPermission();
  return Notification.permission;
}

export function showBrowserNotification(title: string, body: string): void {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body, icon: '/favicon.ico' });
  } catch {
    // Algunos navegadores requieren service worker; el centro interno sigue funcionando.
  }
}
