import crypto from 'node:crypto';
import { z } from 'zod';
import type {
  AutonomyLevel,
  CurrencyCode,
  DocumentFormat,
  GeneratedDocument,
  InventoryMovement,
  NoteItem,
  ProductItem,
  TaskItem,
  TaskPriority,
  WorkspaceState,
} from '../src/types.ts';

function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Normalizes Spanish/Colombian decimal commas ("10,5" -> "10.5") while
 * preserving thousands separators ("1,200.50" -> "1200.50").
 */
export function normalizeMathNumberStrings(raw: string): string {
  return raw.replace(/\s+/g, '').replace(/\d[\d.,]*\d|\d/g, (token) => {
    const hasComma = token.includes(',');
    const hasDot = token.includes('.');
    if (hasComma && hasDot) {
      // Whichever appears last is the decimal separator
      const lastComma = token.lastIndexOf(',');
      const lastDot = token.lastIndexOf('.');
      if (lastComma > lastDot) {
        return token.replace(/\./g, '').replace(',', '.');
      }
      return token.replace(/,/g, '');
    }
    if (hasComma) {
      // Single comma with 1-2 digits after it -> decimal separator (e.g. "10,5", "10,25")
      if (/^\d+,\d{1,2}$/.test(token)) {
        return token.replace(',', '.');
      }
      // Otherwise treat commas as thousands separators (e.g. "1,200,000")
      return token.replace(/,/g, '');
    }
    return token;
  });
}

/**
 * Safe recursive-descent arithmetic parser (no eval/new Function) with
 * length, recursion-depth, and Spanish decimal-comma protection.
 */
export function evaluateMathExpression(rawExpression: string): number {
  if (rawExpression.length > 240) {
    throw new Error('La expresión es demasiado larga (máximo 240 caracteres).');
  }
  const expr = normalizeMathNumberStrings(rawExpression);
  if (!expr) {
    throw new Error('La expresión matemática está vacía.');
  }
  if (!/^[0-9+\-*/().^%]+$/.test(expr)) {
    throw new Error('La expresión contiene caracteres no permitidos.');
  }

  let index = 0;
  let depth = 0;
  const MAX_DEPTH = 32;

  const peek = () => expr[index] ?? '';
  const consume = () => expr[index++] ?? '';

  function enter() {
    depth += 1;
    if (depth > MAX_DEPTH) throw new Error('Demasiados paréntesis anidados.');
  }
  function leave() {
    depth -= 1;
  }

  function parseExpression(): number {
    enter();
    try {
      let value = parseTerm();
      while (peek() === '+' || peek() === '-') {
        const op = consume();
        const right = parseTerm();
        value = op === '+' ? value + right : value - right;
      }
      return value;
    } finally {
      leave();
    }
  }

  function parseTerm(): number {
    let value = parsePower();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parsePower();
      if (op === '/') {
        if (right === 0) throw new Error('División por cero detectada.');
        value /= right;
      } else {
        value *= right;
      }
    }
    return value;
  }

  function parsePower(): number {
    let base = parseUnary();
    if (peek() === '^') {
      consume();
      const exponent = parsePower();
      if (Math.abs(exponent) > 200) {
        throw new Error('Exponente fuera de rango seguro (-200 a 200).');
      }
      base = Math.pow(base, exponent);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    return parsePercent();
  }

  function parsePercent(): number {
    let value = parsePrimary();
    while (peek() === '%') {
      consume();
      value /= 100;
    }
    return value;
  }

  function parsePrimary(): number {
    if (peek() === '(') {
      consume();
      const val = parseExpression();
      if (consume() !== ')') {
        throw new Error('Paréntesis sin cerrar en la expresión.');
      }
      return val;
    }

    const start = index;
    while (/[0-9.]/.test(peek())) {
      consume();
    }
    const numStr = expr.slice(start, index);
    if (!numStr) {
      throw new Error(`Token inesperado cerca de la posición ${index}.`);
    }
    const parsed = Number(numStr);
    if (!Number.isFinite(parsed)) {
      throw new Error(`Número inválido: ${numStr}`);
    }
    return parsed;
  }

  const result = parseExpression();
  if (index < expr.length) {
    throw new Error(`Caracteres sobrantes cerca de "${expr.slice(index)}".`);
  }
  if (!Number.isFinite(result)) {
    throw new Error('El resultado no es un número finito.');
  }
  return round2(result);
}

// Strict runtime validation schemas for tool arguments
const FinancialArgsSchema = z.object({
  operation: z
    .enum([
      'price_margin',
      'discount',
      'break_even',
      'roi',
      'compound_interest',
      'loan',
      'iva',
      'bulk_quote',
      'evaluate_expression',
    ])
    .default('evaluate_expression'),
  cost: z.coerce.number().finite().min(0).max(1e12).optional(),
  margin_percent: z.coerce.number().finite().min(0).max(99.99).optional(),
  markup_percent: z.coerce.number().finite().min(0).max(10000).optional(),
  tax_percent: z.coerce.number().finite().min(0).max(100).optional(),
  tax_included: z.boolean().optional(),
  amount: z.coerce.number().finite().min(0).max(1e12).optional(),
  units: z.coerce.number().finite().min(1).max(1e7).optional(),
  original_price: z.coerce.number().finite().min(0).max(1e12).optional(),
  discount_percent: z.coerce.number().finite().min(0).max(100).optional(),
  fixed_costs: z.coerce.number().finite().min(0).max(1e12).optional(),
  selling_price: z.coerce.number().finite().min(0).max(1e12).optional(),
  variable_cost: z.coerce.number().finite().min(0).max(1e12).optional(),
  investment: z.coerce.number().finite().min(0).max(1e12).optional(),
  revenue: z.coerce.number().finite().min(0).max(1e12).optional(),
  monthly_profit: z.coerce.number().finite().min(0).max(1e12).optional(),
  principal: z.coerce.number().finite().min(0).max(1e12).optional(),
  monthly_contribution: z.coerce.number().finite().min(0).max(1e12).optional(),
  annual_rate_percent: z.coerce.number().finite().min(0).max(500).optional(),
  months: z.coerce.number().finite().int().min(1).max(600).optional(),
  items: z
    .array(
      z.object({
        name: z.string().max(160).default('Producto'),
        quantity: z.coerce.number().finite().min(0).max(1e6),
        unit_price: z.coerce.number().finite().min(0).max(1e12),
      })
    )
    .max(100)
    .optional(),
  expression: z.string().max(240).optional(),
  currency: z.string().max(6).optional(),
});

const TaskArgsSchema = z.object({
  action: z
    .enum([
      'create_task',
      'complete_task',
      'reopen_task',
      'delete_task',
      'list_tasks',
      'create_note',
      'list_notes',
      'delete_note',
    ])
    .default('list_tasks'),
  id: z.string().max(120).optional(),
  title: z.string().max(300).optional(),
  description: z.string().max(2000).optional(),
  priority: z.enum(['alta', 'media', 'baja']).optional(),
  category: z.string().max(80).optional(),
  due_date: z.string().max(30).optional(),
  due_time: z.string().max(10).optional(),
  tags: z.array(z.string().max(40)).max(12).optional(),
  status_filter: z.enum(['todas', 'pendientes', 'completadas']).optional(),
  content: z.string().max(16000).optional(),
  tag: z.string().max(60).optional(),
  folder: z.string().max(80).optional(),
  query: z.string().max(120).optional(),
});

const DocumentArgsSchema = z.object({
  action: z
    .enum(['create_document', 'list_documents', 'get_document', 'delete_document'])
    .default('list_documents'),
  id: z.string().max(120).optional(),
  title: z.string().max(200).optional(),
  format: z.enum(['markdown', 'txt']).optional(),
  category: z.string().max(80).optional(),
  content: z.string().max(60000).optional(),
});

const InventoryArgsSchema = z.object({
  action: z
    .enum([
      'search_products',
      'add_product',
      'update_product',
      'adjust_stock',
      'delete_product',
      'inventory_summary',
    ])
    .default('search_products'),
  id: z.string().max(120).optional(),
  sku: z.string().max(60).optional(),
  query: z.string().max(120).optional(),
  category: z.string().max(80).optional(),
  low_stock_only: z.boolean().optional(),
  name: z.string().max(200).optional(),
  cost: z.coerce.number().finite().min(0).max(1e12).optional(),
  price: z.coerce.number().finite().min(0).max(1e12).optional(),
  stock: z.coerce.number().finite().min(0).max(1e7).optional(),
  delta: z.coerce.number().finite().min(-1e7).max(1e7).optional(),
  min_stock: z.coerce.number().finite().min(0).max(1e7).optional(),
  supplier: z.string().max(160).optional(),
  location: z.string().max(120).optional(),
  reason: z.string().max(200).optional(),
});

export const AGENT_TOOL_DECLARATIONS = [
  {
    type: 'function' as const,
    name: 'financial_calculator',
    description:
      'Calculadora financiera determinista. Calcula márgenes, markup, IVA, descuentos, punto de equilibrio, ROI, interés compuesto, préstamos/cuotas, cotizaciones por lotes y expresiones matemáticas (soporta coma decimal).',
    parameters: {
      type: 'object',
      properties: {
        operation: {
          type: 'string',
          enum: [
            'price_margin',
            'discount',
            'break_even',
            'roi',
            'compound_interest',
            'loan',
            'iva',
            'bulk_quote',
            'evaluate_expression',
          ],
          description: 'Tipo de cálculo financiero determinista.',
        },
        cost: { type: 'number', description: 'Costo unitario.' },
        margin_percent: { type: 'number', description: 'Margen bruto deseado sobre venta (%).' },
        markup_percent: { type: 'number', description: 'Recargo sobre costo (%).' },
        tax_percent: { type: 'number', description: 'Porcentaje de IVA (ej. 19 en Colombia).' },
        tax_included: { type: 'boolean', description: 'Si el monto ya incluye IVA (para iva).' },
        amount: { type: 'number', description: 'Monto base o total (para iva).' },
        units: { type: 'number', description: 'Cantidad de unidades.' },
        original_price: { type: 'number', description: 'Precio original (para discount).' },
        discount_percent: { type: 'number', description: 'Descuento en % (0 a 100).' },
        fixed_costs: { type: 'number', description: 'Costos fijos totales (para break_even).' },
        selling_price: { type: 'number', description: 'Precio de venta unitario (para break_even).' },
        variable_cost: { type: 'number', description: 'Costo variable unitario (para break_even).' },
        investment: { type: 'number', description: 'Inversión inicial (para roi).' },
        revenue: { type: 'number', description: 'Ingresos totales (para roi).' },
        monthly_profit: { type: 'number', description: 'Ganancia mensual estimada.' },
        principal: { type: 'number', description: 'Capital inicial o monto del préstamo.' },
        monthly_contribution: { type: 'number', description: 'Aporte mensual adicional.' },
        annual_rate_percent: { type: 'number', description: 'Tasa anual en %.' },
        months: { type: 'integer', description: 'Plazo en meses (1 a 600).' },
        items: {
          type: 'array',
          description: 'Partidas para bulk_quote (máx. 100).',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              quantity: { type: 'number' },
              unit_price: { type: 'number' },
            },
            required: ['name', 'quantity', 'unit_price'],
          },
        },
        expression: { type: 'string', description: 'Expresión aritmética segura.' },
        currency: { type: 'string', description: 'Moneda (por defecto COP).' },
      },
      required: ['operation'],
    },
  },
  {
    type: 'function' as const,
    name: 'task_manager',
    description:
      'Gestor de tareas y notas. Para eliminar o modificar siempre usa el ID exacto devuelto por list_tasks / list_notes. Los borrados siempre requieren confirmación del usuario.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'create_task',
            'complete_task',
            'reopen_task',
            'delete_task',
            'list_tasks',
            'create_note',
            'list_notes',
            'delete_note',
          ],
        },
        id: { type: 'string', description: 'ID exacto de la tarea o nota.' },
        title: { type: 'string', description: 'Título de la tarea o nota.' },
        description: { type: 'string', description: 'Detalle de la tarea.' },
        priority: { type: 'string', enum: ['alta', 'media', 'baja'] },
        category: { type: 'string', description: 'Categoría o área.' },
        due_date: { type: 'string', description: 'Fecha YYYY-MM-DD.' },
        due_time: { type: 'string', description: 'Hora HH:MM.' },
        status_filter: { type: 'string', enum: ['todas', 'pendientes', 'completadas'] },
        content: { type: 'string', description: 'Contenido completo de la nota.' },
        tag: { type: 'string', description: 'Etiqueta de la nota.' },
        folder: { type: 'string', description: 'Carpeta de la nota.' },
        query: { type: 'string', description: 'Texto de búsqueda para notas.' },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'document_generator',
    description:
      'Generador de documentos exportables en Markdown (.md) o texto plano (.txt). Los contratos o documentos fiscales deben incluir aviso de revisión profesional.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['create_document', 'list_documents', 'get_document', 'delete_document'],
        },
        id: { type: 'string', description: 'ID exacto del documento.' },
        title: { type: 'string', description: 'Título descriptivo.' },
        format: { type: 'string', enum: ['markdown', 'txt'] },
        category: { type: 'string', description: 'Tipo: cotización, informe, contrato, propuesta, etc.' },
        content: { type: 'string', description: 'Contenido completo y estructurado.' },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'inventory_manager',
    description:
      'Buscador y gestor del inventario editable. Para actualizar, ajustar stock o eliminar usa siempre ID o SKU exacto (nunca coincidencias parciales).',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'search_products',
            'add_product',
            'update_product',
            'adjust_stock',
            'delete_product',
            'inventory_summary',
          ],
        },
        id: { type: 'string', description: 'ID exacto del producto.' },
        sku: { type: 'string', description: 'SKU exacto único.' },
        query: { type: 'string', description: 'Texto de búsqueda.' },
        category: { type: 'string' },
        low_stock_only: { type: 'boolean' },
        name: { type: 'string' },
        cost: { type: 'number' },
        price: { type: 'number' },
        stock: { type: 'number' },
        delta: { type: 'number' },
        min_stock: { type: 'number' },
        supplier: { type: 'string' },
        location: { type: 'string' },
        reason: { type: 'string', description: 'Motivo del movimiento de stock.' },
      },
      required: ['action'],
    },
  },
];

export const DESTRUCTIVE_ACTIONS = new Set<string>([
  'delete_task',
  'delete_note',
  'delete_document',
  'delete_product',
]);

export const MUTATING_ACTIONS = new Set<string>([
  'create_task',
  'complete_task',
  'reopen_task',
  'delete_task',
  'create_note',
  'delete_note',
  'create_document',
  'delete_document',
  'add_product',
  'update_product',
  'adjust_stock',
  'delete_product',
]);

export function checkToolConfirmation(
  toolName: string,
  args: Record<string, unknown>,
  autonomy: AutonomyLevel
): { needsConfirm: boolean; isDestructive: boolean; summary: string; action: string } {
  const action = String(args.action ?? args.operation ?? '');
  const isDestructive = DESTRUCTIVE_ACTIONS.has(action);
  const isMutating = MUTATING_ACTIONS.has(action);

  const label =
    String(args.title ?? args.name ?? args.sku ?? args.id ?? action) || toolName;

  if (isDestructive) {
    return {
      needsConfirm: true,
      isDestructive: true,
      action,
      summary: `Eliminar (${action.replace('delete_', '')}): ${label}`,
    };
  }
  if (autonomy === 'always_ask' && isMutating) {
    return {
      needsConfirm: true,
      isDestructive: false,
      action,
      summary: `Ejecutar ${action} sobre "${label}"`,
    };
  }
  if (autonomy === 'ask_changes' && (action === 'update_product' || action === 'adjust_stock')) {
    return {
      needsConfirm: true,
      isDestructive: false,
      action,
      summary: `Modificar inventario (${action}): ${label}`,
    };
  }
  return { needsConfirm: false, isDestructive: false, action, summary: '' };
}

function findTaskExact(tasks: TaskItem[], id?: string, exactTitle?: string): TaskItem | undefined {
  if (id) return tasks.find((t) => t.id === id);
  if (exactTitle) {
    const q = exactTitle.trim().toLowerCase();
    return tasks.find((t) => t.title.toLowerCase() === q);
  }
  return undefined;
}

function findProductExact(
  inventory: ProductItem[],
  id?: string,
  sku?: string
): ProductItem | undefined {
  if (id) return inventory.find((p) => p.id === id);
  if (sku) {
    const s = sku.trim().toLowerCase();
    return inventory.find((p) => p.sku.toLowerCase() === s);
  }
  return undefined;
}

export interface ToolExecutionResult {
  output: Record<string, unknown>;
  mutatedState: boolean;
  summaryText: string;
}

export function executeTool(
  name: string,
  rawArgs: Record<string, unknown>,
  workspace: WorkspaceState,
  defaultCurrency: CurrencyCode = 'COP'
): ToolExecutionResult {
  const now = new Date().toISOString();

  if (name === 'financial_calculator') {
    const parsed = FinancialArgsSchema.safeParse(rawArgs ?? {});
    if (!parsed.success) {
      return {
        output: { error: `Argumentos inválidos: ${parsed.error.issues[0]?.message ?? 'verifica los números.'}` },
        mutatedState: false,
        summaryText: 'Error de validación en calculadora',
      };
    }
    const args = parsed.data;
    const operation = args.operation;
    const currency = (args.currency ?? defaultCurrency).toUpperCase();

    try {
      if (operation === 'price_margin') {
        const cost = args.cost ?? 0;
        const taxPercent = args.tax_percent ?? 0;
        const units = args.units ?? 1;
        if (cost <= 0) {
          return {
            output: { error: 'El costo unitario debe ser mayor que 0.' },
            mutatedState: false,
            summaryText: 'Error: costo inválido',
          };
        }

        let priceBeforeTax = cost;
        let marginPercent = 30;
        let markupPercent = 0;

        if (args.margin_percent !== undefined) {
          marginPercent = args.margin_percent;
          priceBeforeTax = cost / (1 - marginPercent / 100);
          markupPercent = ((priceBeforeTax - cost) / cost) * 100;
        } else if (args.markup_percent !== undefined) {
          markupPercent = args.markup_percent;
          priceBeforeTax = cost * (1 + markupPercent / 100);
          marginPercent = ((priceBeforeTax - cost) / priceBeforeTax) * 100;
        } else {
          priceBeforeTax = cost / 0.7;
          markupPercent = ((priceBeforeTax - cost) / cost) * 100;
        }

        const taxAmount = priceBeforeTax * (taxPercent / 100);
        const finalPrice = priceBeforeTax + taxAmount;
        const unitProfit = priceBeforeTax - cost;

        return {
          output: {
            operation,
            currency,
            cost: round2(cost),
            price_before_tax: round2(priceBeforeTax),
            tax_percent: round2(taxPercent),
            tax_amount: round2(taxAmount),
            final_price_with_tax: round2(finalPrice),
            unit_profit: round2(unitProfit),
            margin_percent: round2(marginPercent),
            markup_percent: round2(markupPercent),
            units,
            total_cost: round2(cost * units),
            total_revenue_before_tax: round2(priceBeforeTax * units),
            total_revenue_with_tax: round2(finalPrice * units),
            total_profit: round2(unitProfit * units),
          },
          mutatedState: false,
          summaryText: `Precio ${round2(finalPrice)} ${currency} (margen ${round2(marginPercent)}%)`,
        };
      }

      if (operation === 'discount') {
        const original = args.original_price ?? 0;
        const discountPct = args.discount_percent ?? 0;
        const taxPct = args.tax_percent ?? 0;
        const units = args.units ?? 1;
        const savings = original * (discountPct / 100);
        const discounted = original - savings;
        const taxAmount = discounted * (taxPct / 100);
        const finalPrice = discounted + taxAmount;

        return {
          output: {
            operation,
            currency,
            original_price: round2(original),
            discount_percent: round2(discountPct),
            savings_per_unit: round2(savings),
            price_after_discount: round2(discounted),
            tax_percent: round2(taxPct),
            tax_amount: round2(taxAmount),
            final_unit_price: round2(finalPrice),
            units,
            total_savings: round2(savings * units),
            total_payable: round2(finalPrice * units),
          },
          mutatedState: false,
          summaryText: `Final ${round2(finalPrice)} ${currency} (ahorro ${round2(savings * units)} ${currency})`,
        };
      }

      if (operation === 'iva') {
        const baseOrTotal = args.amount ?? args.original_price ?? 0;
        const taxPct = args.tax_percent ?? 19;
        const included = Boolean(args.tax_included);
        if (included) {
          const base = baseOrTotal / (1 + taxPct / 100);
          return {
            output: {
              operation,
              currency,
              tax_included: true,
              tax_percent: taxPct,
              base_amount: round2(base),
              tax_amount: round2(baseOrTotal - base),
              total_amount: round2(baseOrTotal),
            },
            mutatedState: false,
            summaryText: `Base ${round2(base)} + IVA ${round2(baseOrTotal - base)} ${currency}`,
          };
        }
        const taxAmount = baseOrTotal * (taxPct / 100);
        return {
          output: {
            operation,
            currency,
            tax_included: false,
            tax_percent: taxPct,
            base_amount: round2(baseOrTotal),
            tax_amount: round2(taxAmount),
            total_amount: round2(baseOrTotal + taxAmount),
          },
          mutatedState: false,
          summaryText: `Total con IVA ${round2(baseOrTotal + taxAmount)} ${currency}`,
        };
      }

      if (operation === 'loan') {
        const principal = args.principal ?? args.amount ?? 0;
        const annualRate = args.annual_rate_percent ?? 0;
        const months = args.months ?? 12;
        if (principal <= 0) {
          return {
            output: { error: 'El monto del préstamo debe ser mayor que 0.' },
            mutatedState: false,
            summaryText: 'Error: monto inválido',
          };
        }
        const r = annualRate / 100 / 12;
        const payment =
          r === 0 ? principal / months : (principal * (r * Math.pow(1 + r, months))) / (Math.pow(1 + r, months) - 1);
        const totalPaid = payment * months;
        return {
          output: {
            operation,
            currency,
            principal: round2(principal),
            annual_rate_percent: round2(annualRate),
            months,
            monthly_payment: round2(payment),
            total_paid: round2(totalPaid),
            total_interest: round2(totalPaid - principal),
          },
          mutatedState: false,
          summaryText: `Cuota ${round2(payment)} ${currency}/mes (${months} m.)`,
        };
      }

      if (operation === 'break_even') {
        const fixedCosts = args.fixed_costs ?? 0;
        const sellingPrice = args.selling_price ?? 0;
        const variableCost = args.variable_cost ?? 0;
        const contribution = sellingPrice - variableCost;
        if (contribution <= 0) {
          return {
            output: { error: 'El precio de venta debe superar el costo variable unitario.' },
            mutatedState: false,
            summaryText: 'Error: margen de contribución no positivo',
          };
        }
        const exactUnits = fixedCosts / contribution;
        const breakEvenUnits = Math.ceil(exactUnits);
        return {
          output: {
            operation,
            currency,
            fixed_costs: round2(fixedCosts),
            selling_price: round2(sellingPrice),
            variable_cost: round2(variableCost),
            contribution_margin_per_unit: round2(contribution),
            contribution_margin_percent: round2((contribution / sellingPrice) * 100),
            break_even_units_exact: round2(exactUnits),
            break_even_units_rounded_up: breakEvenUnits,
            break_even_revenue: round2(breakEvenUnits * sellingPrice),
          },
          mutatedState: false,
          summaryText: `Equilibrio en ${breakEvenUnits} unidades`,
        };
      }

      if (operation === 'roi') {
        const investment = args.investment ?? args.cost ?? 0;
        const revenue = args.revenue ?? 0;
        const monthlyProfit = args.monthly_profit ?? 0;
        if (investment <= 0) {
          return {
            output: { error: 'La inversión inicial debe ser mayor que 0.' },
            mutatedState: false,
            summaryText: 'Error: inversión inválida',
          };
        }
        const netProfit = revenue - investment;
        const roiPercent = (netProfit / investment) * 100;
        return {
          output: {
            operation,
            currency,
            investment: round2(investment),
            revenue: round2(revenue),
            net_profit: round2(netProfit),
            roi_percent: round2(roiPercent),
            payback_months: monthlyProfit > 0 ? round2(investment / monthlyProfit) : null,
          },
          mutatedState: false,
          summaryText: `ROI ${round2(roiPercent)}%`,
        };
      }

      if (operation === 'compound_interest') {
        const principal = args.principal ?? 0;
        const monthlyContribution = args.monthly_contribution ?? 0;
        const annualRate = args.annual_rate_percent ?? 0;
        const months = args.months ?? 12;
        const r = annualRate / 100 / 12;
        let balance = principal;
        for (let m = 0; m < months; m++) {
          balance = balance * (1 + r) + monthlyContribution;
        }
        const totalContributed = principal + monthlyContribution * months;
        return {
          output: {
            operation,
            currency,
            principal: round2(principal),
            monthly_contribution: round2(monthlyContribution),
            annual_rate_percent: round2(annualRate),
            months,
            total_contributed: round2(totalContributed),
            interest_earned: round2(balance - totalContributed),
            final_balance: round2(balance),
          },
          mutatedState: false,
          summaryText: `Balance final ${round2(balance)} ${currency} (${months} m.)`,
        };
      }

      if (operation === 'bulk_quote') {
        const rawItems = args.items ?? [];
        const discountPct = args.discount_percent ?? 0;
        const taxPct = args.tax_percent ?? 0;
        const lines = rawItems.map((obj) => ({
          name: obj.name,
          quantity: obj.quantity,
          unit_price: round2(obj.unit_price),
          line_total: round2(obj.quantity * obj.unit_price),
        }));
        const subtotal = lines.reduce((acc, l) => acc + l.line_total, 0);
        const discountAmount = subtotal * (discountPct / 100);
        const taxableBase = subtotal - discountAmount;
        const taxAmount = taxableBase * (taxPct / 100);
        return {
          output: {
            operation,
            currency,
            lines,
            subtotal: round2(subtotal),
            discount_percent: discountPct,
            discount_amount: round2(discountAmount),
            taxable_base: round2(taxableBase),
            tax_percent: taxPct,
            tax_amount: round2(taxAmount),
            grand_total: round2(taxableBase + taxAmount),
          },
          mutatedState: false,
          summaryText: `Cotización total ${round2(taxableBase + taxAmount)} ${currency}`,
        };
      }

      const expression = args.expression ?? '';
      const result = evaluateMathExpression(expression);
      return {
        output: { operation: 'evaluate_expression', expression, result },
        mutatedState: false,
        summaryText: `${expression} = ${result}`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error de cálculo';
      return { output: { error: msg }, mutatedState: false, summaryText: `Error: ${msg}` };
    }
  }

  if (name === 'task_manager') {
    const parsed = TaskArgsSchema.safeParse(rawArgs ?? {});
    if (!parsed.success) {
      return {
        output: { error: `Argumentos inválidos: ${parsed.error.issues[0]?.message ?? 'verifica los campos.'}` },
        mutatedState: false,
        summaryText: 'Error de validación en tareas',
      };
    }
    const args = parsed.data;

    if (args.action === 'create_task') {
      const title = (args.title ?? '').trim();
      if (!title) {
        return { output: { error: 'Se requiere un título.' }, mutatedState: false, summaryText: 'Error: falta título' };
      }
      const priority: TaskPriority = args.priority ?? 'media';
      const task: TaskItem = {
        id: generateId('tsk'),
        title,
        description: (args.description ?? '').trim(),
        priority,
        category: (args.category ?? 'General').trim() || 'General',
        completed: false,
        status: 'pendiente',
        dueDate: args.due_date,
        dueTime: args.due_time,
        tags: args.tags,
        createdAt: now,
      };
      workspace.tasks = [task, ...workspace.tasks];
      return {
        output: { status: 'created', task, total_tasks: workspace.tasks.length },
        mutatedState: true,
        summaryText: `Tarea creada: "${task.title}"`,
      };
    }

    if (args.action === 'complete_task' || args.action === 'reopen_task') {
      const target = findTaskExact(workspace.tasks, args.id, args.title);
      if (!target) {
        return {
          output: {
            error: 'No se encontró una tarea con ese ID o título exacto. Ejecuta list_tasks primero.',
          },
          mutatedState: false,
          summaryText: 'Tarea no encontrada (requiere ID exacto)',
        };
      }
      const completing = args.action === 'complete_task';
      target.completed = completing;
      target.status = completing ? 'completada' : 'pendiente';
      target.completedAt = completing ? now : undefined;
      return {
        output: { status: completing ? 'completed' : 'reopened', task: target },
        mutatedState: true,
        summaryText: completing ? `Completada: "${target.title}"` : `Reabierta: "${target.title}"`,
      };
    }

    if (args.action === 'delete_task') {
      if (!args.id) {
        return {
          output: { error: 'Para eliminar una tarea debes indicar su ID exacto.' },
          mutatedState: false,
          summaryText: 'Error: falta ID exacto',
        };
      }
      const target = workspace.tasks.find((t) => t.id === args.id);
      if (!target) {
        return { output: { error: 'Tarea no encontrada.' }, mutatedState: false, summaryText: 'Tarea no encontrada' };
      }
      workspace.tasks = workspace.tasks.filter((t) => t.id !== target.id);
      return {
        output: { status: 'deleted', deleted_task: target, remaining: workspace.tasks.length },
        mutatedState: true,
        summaryText: `Eliminada: "${target.title}"`,
      };
    }

    if (args.action === 'list_tasks') {
      let filtered = [...workspace.tasks];
      if (args.status_filter === 'pendientes') filtered = filtered.filter((t) => !t.completed);
      if (args.status_filter === 'completadas') filtered = filtered.filter((t) => t.completed);
      if (args.priority) filtered = filtered.filter((t) => t.priority === args.priority);
      return {
        output: {
          count: filtered.length,
          pending_total: workspace.tasks.filter((t) => !t.completed).length,
          completed_total: workspace.tasks.filter((t) => t.completed).length,
          tasks: filtered.slice(0, 80),
        },
        mutatedState: false,
        summaryText: `${filtered.length} tarea(s) listadas`,
      };
    }

    if (args.action === 'create_note') {
      const note: NoteItem = {
        id: generateId('not'),
        title: (args.title ?? '').trim() || 'Nota sin título',
        content: (args.content ?? args.description ?? '').trim(),
        tag: (args.tag ?? args.category ?? 'General').trim() || 'General',
        folder: (args.folder ?? 'General').trim() || 'General',
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      workspace.notes = [note, ...workspace.notes];
      return {
        output: { status: 'created', note, total_notes: workspace.notes.length },
        mutatedState: true,
        summaryText: `Nota guardada: "${note.title}"`,
      };
    }

    if (args.action === 'list_notes') {
      const query = (args.query ?? '').trim().toLowerCase();
      const filtered = query
        ? workspace.notes.filter(
            (n) =>
              n.title.toLowerCase().includes(query) ||
              n.content.toLowerCase().includes(query) ||
              n.tag.toLowerCase().includes(query)
          )
        : workspace.notes;
      return {
        output: { count: filtered.length, notes: filtered.slice(0, 60) },
        mutatedState: false,
        summaryText: `${filtered.length} nota(s) encontradas`,
      };
    }

    if (args.action === 'delete_note') {
      if (!args.id) {
        return {
          output: { error: 'Para eliminar una nota debes indicar su ID exacto.' },
          mutatedState: false,
          summaryText: 'Error: falta ID exacto',
        };
      }
      const target = workspace.notes.find((n) => n.id === args.id);
      if (!target) {
        return { output: { error: 'Nota no encontrada.' }, mutatedState: false, summaryText: 'Nota no encontrada' };
      }
      workspace.notes = workspace.notes.filter((n) => n.id !== target.id);
      return {
        output: { status: 'deleted', deleted_note: target },
        mutatedState: true,
        summaryText: `Nota eliminada: "${target.title}"`,
      };
    }
  }

  if (name === 'document_generator') {
    const parsed = DocumentArgsSchema.safeParse(rawArgs ?? {});
    if (!parsed.success) {
      return {
        output: { error: `Argumentos inválidos: ${parsed.error.issues[0]?.message ?? 'verifica el documento.'}` },
        mutatedState: false,
        summaryText: 'Error de validación en documentos',
      };
    }
    const args = parsed.data;

    if (args.action === 'create_document') {
      const content = (args.content ?? '').trim();
      if (!content) {
        return { output: { error: 'El contenido no puede estar vacío.' }, mutatedState: false, summaryText: 'Error: vacío' };
      }
      const format: DocumentFormat = args.format === 'txt' ? 'txt' : 'markdown';
      const doc: GeneratedDocument = {
        id: generateId('doc'),
        title: (args.title ?? '').trim() || 'Documento generado',
        format,
        category: (args.category ?? 'Informe').trim() || 'Informe',
        content,
        versions: [{ id: generateId('ver'), content, savedAt: now, label: 'Versión inicial (agente)' }],
        createdAt: now,
        updatedAt: now,
        wordCount: content.split(/\s+/).filter(Boolean).length,
      };
      workspace.documents = [doc, ...workspace.documents];
      return {
        output: {
          status: 'created',
          document: {
            id: doc.id,
            title: doc.title,
            format: doc.format,
            category: doc.category,
            wordCount: doc.wordCount,
            createdAt: doc.createdAt,
          },
          total_documents: workspace.documents.length,
        },
        mutatedState: true,
        summaryText: `Documento ${format === 'markdown' ? '.md' : '.txt'}: "${doc.title}"`,
      };
    }

    if (args.action === 'list_documents') {
      return {
        output: {
          count: workspace.documents.length,
          documents: workspace.documents.map((d) => ({
            id: d.id,
            title: d.title,
            format: d.format,
            category: d.category,
            wordCount: d.wordCount,
            createdAt: d.createdAt,
          })),
        },
        mutatedState: false,
        summaryText: `${workspace.documents.length} documento(s) disponibles`,
      };
    }

    if (args.action === 'get_document') {
      const target = args.id
        ? workspace.documents.find((d) => d.id === args.id)
        : args.title
          ? workspace.documents.find((d) => d.title.toLowerCase() === args.title!.toLowerCase())
          : undefined;
      if (!target) {
        return { output: { error: 'Documento no encontrado.' }, mutatedState: false, summaryText: 'No encontrado' };
      }
      return { output: { document: target }, mutatedState: false, summaryText: `Leído: "${target.title}"` };
    }

    if (args.action === 'delete_document') {
      if (!args.id) {
        return {
          output: { error: 'Para eliminar un documento debes indicar su ID exacto.' },
          mutatedState: false,
          summaryText: 'Error: falta ID exacto',
        };
      }
      const target = workspace.documents.find((d) => d.id === args.id);
      if (!target) {
        return { output: { error: 'Documento no encontrado.' }, mutatedState: false, summaryText: 'No encontrado' };
      }
      workspace.documents = workspace.documents.filter((d) => d.id !== target.id);
      return {
        output: { status: 'deleted', deleted_id: target.id, title: target.title },
        mutatedState: true,
        summaryText: `Eliminado: "${target.title}"`,
      };
    }
  }

  if (name === 'inventory_manager') {
    const parsed = InventoryArgsSchema.safeParse(rawArgs ?? {});
    if (!parsed.success) {
      return {
        output: { error: `Argumentos inválidos: ${parsed.error.issues[0]?.message ?? 'verifica los datos.'}` },
        mutatedState: false,
        summaryText: 'Error de validación en inventario',
      };
    }
    const args = parsed.data;

    if (args.action === 'search_products') {
      const query = (args.query ?? '').trim().toLowerCase();
      const category = (args.category ?? '').trim().toLowerCase();
      let results = [...workspace.inventory];
      if (query) {
        results = results.filter(
          (p) =>
            p.name.toLowerCase().includes(query) ||
            p.sku.toLowerCase().includes(query) ||
            p.category.toLowerCase().includes(query) ||
            p.supplier.toLowerCase().includes(query)
        );
      }
      if (category) results = results.filter((p) => p.category.toLowerCase().includes(category));
      if (args.low_stock_only) results = results.filter((p) => p.stock <= p.minStock);

      return {
        output: {
          count: results.length,
          products: results.map((p) => ({
            ...p,
            margin_percent: p.price > 0 ? round2(((p.price - p.cost) / p.price) * 100) : 0,
            low_stock: p.stock <= p.minStock,
          })),
        },
        mutatedState: false,
        summaryText: `${results.length} producto(s) encontrados`,
      };
    }

    if (args.action === 'add_product') {
      const nameStr = (args.name ?? '').trim();
      if (!nameStr) {
        return { output: { error: 'Se requiere el nombre del producto.' }, mutatedState: false, summaryText: 'Error: falta nombre' };
      }
      const sku =
        (args.sku ?? '').trim().toUpperCase() ||
        `PRD-${String(workspace.inventory.length + 101).padStart(3, '0')}`;
      if (workspace.inventory.some((p) => p.sku.toLowerCase() === sku.toLowerCase())) {
        return {
          output: { error: `Ya existe un producto con SKU ${sku}.` },
          mutatedState: false,
          summaryText: `SKU ${sku} duplicado`,
        };
      }
      const product: ProductItem = {
        id: generateId('prd'),
        sku,
        name: nameStr,
        category: (args.category ?? 'General').trim() || 'General',
        cost: round2(args.cost ?? 0),
        price: round2(args.price ?? 0),
        stock: Math.round(args.stock ?? 0),
        minStock: Math.round(args.min_stock ?? 5),
        supplier: (args.supplier ?? 'Proveedor directo').trim() || 'Proveedor directo',
        location: args.location?.trim() || undefined,
        updatedAt: now,
      };
      workspace.inventory = [product, ...workspace.inventory];
      if (product.stock > 0) {
        const mv: InventoryMovement = {
          id: generateId('mov'),
          productId: product.id,
          sku: product.sku,
          productName: product.name,
          type: 'entrada',
          delta: product.stock,
          previousStock: 0,
          newStock: product.stock,
          reason: args.reason || 'Alta inicial por agente',
          createdAt: now,
        };
        workspace.movements = [mv, ...(workspace.movements ?? [])].slice(0, 200);
      }
      return {
        output: { status: 'created', product, total_skus: workspace.inventory.length },
        mutatedState: true,
        summaryText: `Agregado: ${product.name} (${product.sku})`,
      };
    }

    if (args.action === 'update_product') {
      const target = findProductExact(workspace.inventory, args.id, args.sku);
      if (!target) {
        return {
          output: { error: 'Usa el ID o SKU exacto del producto para actualizar.' },
          mutatedState: false,
          summaryText: 'Requiere ID o SKU exacto',
        };
      }
      if (args.name?.trim()) target.name = args.name.trim();
      if (args.category?.trim()) target.category = args.category.trim();
      if (args.cost !== undefined) target.cost = round2(args.cost);
      if (args.price !== undefined) target.price = round2(args.price);
      if (args.stock !== undefined) target.stock = Math.round(args.stock);
      if (args.min_stock !== undefined) target.minStock = Math.round(args.min_stock);
      if (args.supplier?.trim()) target.supplier = args.supplier.trim();
      if (args.location !== undefined) target.location = args.location.trim() || undefined;
      target.updatedAt = now;

      return {
        output: {
          status: 'updated',
          product: target,
          warning: target.cost > target.price ? 'Atención: el costo supera al precio de venta.' : undefined,
        },
        mutatedState: true,
        summaryText: `Actualizado: ${target.name} (${target.sku})`,
      };
    }

    if (args.action === 'adjust_stock') {
      const target = findProductExact(workspace.inventory, args.id, args.sku);
      if (!target) {
        return {
          output: { error: 'Usa el ID o SKU exacto del producto para ajustar stock.' },
          mutatedState: false,
          summaryText: 'Requiere ID o SKU exacto',
        };
      }
      const previousStock = target.stock;
      if (args.delta !== undefined) {
        target.stock = Math.max(0, Math.round(target.stock + args.delta));
      } else if (args.stock !== undefined) {
        target.stock = Math.max(0, Math.round(args.stock));
      }
      const actualDelta = target.stock - previousStock;
      target.updatedAt = now;
      if (actualDelta < 0) target.lastSoldAt = now;

      const mv: InventoryMovement = {
        id: generateId('mov'),
        productId: target.id,
        sku: target.sku,
        productName: target.name,
        type: actualDelta > 0 ? 'entrada' : actualDelta < 0 ? 'salida' : 'ajuste',
        delta: actualDelta,
        previousStock,
        newStock: target.stock,
        reason: args.reason || 'Ajuste por agente',
        createdAt: now,
      };
      workspace.movements = [mv, ...(workspace.movements ?? [])].slice(0, 200);

      return {
        output: {
          status: 'stock_adjusted',
          sku: target.sku,
          name: target.name,
          previous_stock: previousStock,
          new_stock: target.stock,
          delta: actualDelta,
          low_stock: target.stock <= target.minStock,
        },
        mutatedState: true,
        summaryText: `Stock ${target.sku}: ${previousStock} → ${target.stock}`,
      };
    }

    if (args.action === 'delete_product') {
      const target = findProductExact(workspace.inventory, args.id, args.sku);
      if (!target) {
        return {
          output: { error: 'Para eliminar un producto debes indicar su ID o SKU exacto.' },
          mutatedState: false,
          summaryText: 'Requiere ID o SKU exacto',
        };
      }
      workspace.inventory = workspace.inventory.filter((p) => p.id !== target.id);
      return {
        output: { status: 'deleted', deleted_product: target, total_skus: workspace.inventory.length },
        mutatedState: true,
        summaryText: `Eliminado: ${target.sku}`,
      };
    }

    if (args.action === 'inventory_summary') {
      let totalUnits = 0;
      let totalCostValue = 0;
      let totalRetailValue = 0;
      let lowStockCount = 0;
      const byCategory: Record<string, { skus: number; units: number; retailValue: number }> = {};
      for (const p of workspace.inventory) {
        totalUnits += p.stock;
        totalCostValue += p.stock * p.cost;
        totalRetailValue += p.stock * p.price;
        if (p.stock <= p.minStock) lowStockCount++;
        const cat = byCategory[p.category] ?? { skus: 0, units: 0, retailValue: 0 };
        cat.skus += 1;
        cat.units += p.stock;
        cat.retailValue = round2(cat.retailValue + p.stock * p.price);
        byCategory[p.category] = cat;
      }
      const potentialProfit = totalRetailValue - totalCostValue;
      return {
        output: {
          currency: defaultCurrency,
          total_skus: workspace.inventory.length,
          total_units: totalUnits,
          total_cost_value: round2(totalCostValue),
          total_retail_value: round2(totalRetailValue),
          potential_gross_profit: round2(potentialProfit),
          weighted_margin_percent: totalRetailValue > 0 ? round2((potentialProfit / totalRetailValue) * 100) : 0,
          low_stock_skus: lowStockCount,
          low_stock_items: workspace.inventory
            .filter((p) => p.stock <= p.minStock)
            .map((p) => ({
              id: p.id,
              sku: p.sku,
              name: p.name,
              stock: p.stock,
              minStock: p.minStock,
              suggestedOrder: Math.max(1, p.minStock * 2 - p.stock),
            })),
          categories: byCategory,
        },
        mutatedState: false,
        summaryText: `${workspace.inventory.length} SKUs · ${totalUnits} uds · ${lowStockCount} stock bajo`,
      };
    }
  }

  return {
    output: { error: `Herramienta o acción desconocida: ${name}` },
    mutatedState: false,
    summaryText: `Acción no soportada: ${name}`,
  };
}
