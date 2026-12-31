import type { CurrencyCode, GeneratedDocument } from '../types';

export function formatCurrency(value: number, currency: CurrencyCode | string = 'COP'): string {
  const safeVal = Number.isFinite(value) ? value : 0;
  const code = (currency || 'COP').toUpperCase();
  const locale = code === 'COP' || code === 'MXN' ? 'es-CO' : code === 'EUR' ? 'es-ES' : 'en-US';
  const maxDigits = code === 'COP' ? 0 : 2;
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: code === 'COP' ? 0 : 2,
      maximumFractionDigits: maxDigits,
    }).format(safeVal);
  } catch {
    return `$${safeVal.toFixed(maxDigits)} ${code}`;
  }
}

export function formatTime(isoString: string): string {
  try {
    return new Intl.DateTimeFormat('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(isoString));
  } catch {
    return '';
  }
}

export function formatShortDate(isoString: string): string {
  try {
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(isoString) ? `${isoString}T12:00:00` : isoString;
    return new Intl.DateTimeFormat('es-CO', {
      day: '2-digit',
      month: 'short',
    }).format(new Date(normalized));
  } catch {
    return isoString;
  }
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function isOverdue(dueDate?: string, completed?: boolean): boolean {
  if (!dueDate || completed) return false;
  return dueDate < todayIso();
}

export function makeClientId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rand}`;
}

export function getToolDisplayName(name?: string): string {
  switch (name) {
    case 'financial_calculator':
      return 'Calculadora financiera';
    case 'task_manager':
      return 'Gestor de tareas y notas';
    case 'document_generator':
      return 'Generador de documentos';
    case 'inventory_manager':
      return 'Gestor de inventario';
    case 'project_list_files':
      return 'Listar archivos del proyecto';
    case 'project_read_file':
      return 'Leer archivo del proyecto';
    case 'project_write_file':
      return 'Escribir archivo del proyecto';
    default:
      return name ?? 'Herramienta';
  }
}

export function getActionDisplayLabel(action?: string): string {
  const labels: Record<string, string> = {
    price_margin: 'Precio y margen',
    discount: 'Descuento',
    break_even: 'Punto de equilibrio',
    roi: 'ROI y retorno',
    compound_interest: 'Interés compuesto',
    loan: 'Préstamo y cuota',
    iva: 'Cálculo de IVA',
    bulk_quote: 'Cotización por lotes',
    evaluate_expression: 'Cálculo aritmético',
    create_task: 'Crear tarea',
    complete_task: 'Completar tarea',
    reopen_task: 'Reabrir tarea',
    delete_task: 'Eliminar tarea',
    list_tasks: 'Listar tareas',
    create_note: 'Guardar nota',
    list_notes: 'Listar notas',
    delete_note: 'Eliminar nota',
    create_document: 'Crear documento',
    list_documents: 'Listar documentos',
    get_document: 'Leer documento',
    delete_document: 'Eliminar documento',
    search_products: 'Buscar productos',
    add_product: 'Agregar producto',
    update_product: 'Actualizar producto',
    adjust_stock: 'Ajustar stock',
    delete_product: 'Eliminar producto',
    inventory_summary: 'Resumen de inventario',
    project_list_files: 'Listar archivos',
    project_read_file: 'Leer archivo',
    project_write_file: 'Crear o actualizar archivo',
  };
  return action ? labels[action] ?? action : 'Ejecutar';
}

export function sanitizeSafeUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return null;
  } catch {
    return null;
  }
}

/**
 * Neutralizes spreadsheet formula injection for exported CSV files.
 */
export function escapeCsvCell(raw: string | number | undefined): string {
  let str = String(raw ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadTextFile(filename: string, content: string, mime?: string): void {
  const safeName = filename.replace(/[<>:"/\\|?*]+/g, '-').slice(0, 120) || 'archivo.txt';
  const resolvedMime =
    mime ||
    (safeName.endsWith('.html')
      ? 'text/html;charset=utf-8'
      : safeName.endsWith('.svg')
        ? 'image/svg+xml;charset=utf-8'
        : safeName.endsWith('.csv')
          ? 'text/csv;charset=utf-8'
          : safeName.endsWith('.json')
            ? 'application/json;charset=utf-8'
            : safeName.endsWith('.md')
              ? 'text/markdown;charset=utf-8'
              : 'text/plain;charset=utf-8');
  const blob = new Blob([content], { type: resolvedMime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function downloadDocument(doc: GeneratedDocument): void {
  const slug = doc.title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  const ext = doc.format === 'markdown' ? 'md' : 'txt';
  downloadTextFile(`${slug || 'documento-orbita'}.${ext}`, doc.content);
}

export function escapeHtmlBasic(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function downloadWordDocument(doc: GeneratedDocument, headerHtml = ''): void {
  const slug = doc.title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

  const safeBody = escapeHtmlBasic(doc.content).replace(/\n/g, '<br/>');
  const html = `<!doctype html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="es">
<head><meta charset="utf-8"><title>${escapeHtmlBasic(doc.title)}</title>
<style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.5;color:#111827;margin:32px;} h1{color:#0f172a;} .hdr{border-bottom:1px solid #cbd5e1;padding-bottom:12px;margin-bottom:20px;}</style>
</head><body>
${headerHtml ? `<div class="hdr">${headerHtml}</div>` : ''}
<h1>${escapeHtmlBasic(doc.title)}</h1>
<div>${safeBody}</div>
</body></html>`;
  downloadTextFile(`${slug || 'documento-orbita'}.doc`, html, 'application/msword;charset=utf-8');
}
