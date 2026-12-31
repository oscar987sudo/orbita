import type { TaskPriority, TaskRecurrence } from '../types';

export interface ParsedTaskInput {
  title: string;
  dueDate?: string;
  dueTime?: string;
  priority: TaskPriority;
  category: string;
  recurrence: TaskRecurrence;
}

const WEEKDAYS: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  miércoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
  sábado: 6,
};

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Parses natural-language Spanish task prompts like:
 * "llamar al proveedor el viernes a las 3 pm urgente"
 */
export function parseNaturalTask(raw: string, now = new Date()): ParsedTaskInput {
  let clean = raw.trim();
  let dueDate: string | undefined;
  let dueTime: string | undefined;
  let priority: TaskPriority = 'media';
  let category = 'General';
  let recurrence: TaskRecurrence = 'ninguna';

  const lower = clean.toLowerCase();

  // Priority detection
  if (/\b(urgente|alta|crítico|critico|importante|ya)\b/i.test(lower)) {
    priority = 'alta';
  } else if (/\b(baja|después|despues|opcional)\b/i.test(lower)) {
    priority = 'baja';
  }

  // Category detection
  if (/\b(factura|iva|pago|banco|precio|margen|presupuesto|cotizaci[oó]n)\b/i.test(lower)) {
    category = 'Finanzas';
  } else if (/\b(stock|inventario|proveedor|pedido|reposici[oó]n|sku)\b/i.test(lower)) {
    category = 'Inventario';
  } else if (/\b(cliente|venta|propuesta|llamada|llamar|reuni[oó]n)\b/i.test(lower)) {
    category = 'Comercial';
  }

  // Recurrence detection
  if (/\b(todos los d[ií]as|diario|diaria)\b/i.test(lower)) {
    recurrence = 'diaria';
  } else if (/\b(cada semana|semanal|todos los lunes|todos los viernes)\b/i.test(lower)) {
    recurrence = 'semanal';
  } else if (/\b(cada mes|mensual)\b/i.test(lower)) {
    recurrence = 'mensual';
  }

  // Date detection
  const isoMatch = lower.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    dueDate = isoMatch[1];
  } else if (/\bpasado ma[ñn]ana\b/.test(lower)) {
    const d = new Date(now);
    d.setDate(d.getDate() + 2);
    dueDate = toIsoDate(d);
  } else if (/\bma[ñn]ana\b/.test(lower)) {
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    dueDate = toIsoDate(d);
  } else if (/\bhoy\b/.test(lower)) {
    dueDate = toIsoDate(now);
  } else {
    for (const [dayName, targetDow] of Object.entries(WEEKDAYS)) {
      if (new RegExp(`\\b${dayName}\\b`, 'i').test(lower)) {
        const d = new Date(now);
        const currentDow = d.getDay();
        let diff = (targetDow - currentDow + 7) % 7;
        if (diff === 0) diff = 7;
        d.setDate(d.getDate() + diff);
        dueDate = toIsoDate(d);
        break;
      }
    }
  }

  // Time detection: "a las 3", "a las 15:30", "a las 3 pm"
  const timeMatch = lower.match(/\ba las\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|de la ma[ñn]ana|de la tarde|de la noche)?/i);
  if (timeMatch) {
    let h = Number(timeMatch[1]);
    const mins = timeMatch[2] ? Number(timeMatch[2]) : 0;
    const meridiem = (timeMatch[3] || '').toLowerCase();
    if ((meridiem === 'pm' || meridiem.includes('tarde') || meridiem.includes('noche')) && h < 12) {
      h += 12;
    } else if (!meridiem && h >= 1 && h <= 7) {
      // Conversational default in Spanish business tasks ("a las 3" -> 15:00)
      h += 12;
    }
    if (h >= 0 && h <= 23 && mins >= 0 && mins <= 59) {
      dueTime = `${String(h).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
    }
  }

  clean = clean.replace(/\s+/g, ' ').trim();
  return {
    title: clean.charAt(0).toUpperCase() + clean.slice(1),
    dueDate,
    dueTime,
    priority,
    category,
    recurrence,
  };
}
