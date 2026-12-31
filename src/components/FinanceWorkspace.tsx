import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, Trash2 } from 'lucide-react';
import type { CurrencyCode, FinanceBudget, FinanceEntryType, FinanceTransaction } from '../types';
import {
  calcBreakEven,
  calcCompoundInterest,
  calcDiscount,
  calcIva,
  calcLoan,
  calcPriceMargin,
  calcRoi,
  simulateScenario,
  summarizeCashFlow,
} from '../lib/finance';
import { formatCurrency, makeClientId, todayIso } from '../lib/utils';
import { ConfirmDialog } from './ConfirmDialog';

interface FinanceWorkspaceProps {
  transactions: FinanceTransaction[];
  budgets: FinanceBudget[];
  currency: CurrencyCode;
  readOnly?: boolean;
  onChangeCurrency: (c: CurrencyCode) => void;
  onChangeTransactions: (txs: FinanceTransaction[]) => void;
  onChangeBudgets: (bdgs: FinanceBudget[]) => void;
}

const CHART_COLORS = ['#6366f1', '#22d3ee', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6'];

export function FinanceWorkspace({
  transactions,
  budgets,
  currency,
  readOnly = false,
  onChangeCurrency,
  onChangeTransactions,
  onChangeBudgets,
}: FinanceWorkspaceProps) {
  const [tab, setTab] = useState<'resumen' | 'calculadoras' | 'escenarios' | 'presupuestos'>('resumen');
  const [txType, setTxType] = useState<FinanceEntryType>('ingreso');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('Ventas');
  const [txDesc, setTxDesc] = useState('');
  const [txDate, setTxDate] = useState(todayIso());
  const [pendingDelete, setPendingDelete] = useState<FinanceTransaction | null>(null);

  // Deterministic calculators state
  const [calcKind, setCalcKind] = useState<'margen' | 'equilibrio' | 'prestamo' | 'compuesto' | 'roi' | 'iva' | 'descuento'>('margen');
  const [v1, setV1] = useState('100000');
  const [v2, setV2] = useState('35');
  const [v3, setV3] = useState('19');
  const [v4, setV4] = useState('12');

  // Scenario simulator sliders
  const [salesDelta, setSalesDelta] = useState(-20);
  const [expenseDelta, setExpenseDelta] = useState(0);
  const [priceDelta, setPriceDelta] = useState(0);

  // Budget draft
  const [bdgCat, setBdgCat] = useState('');
  const [bdgLimit, setBdgLimit] = useState('');

  const summary = useMemo(
    () => summarizeCashFlow(transactions, currency),
    [transactions, currency]
  );

  const categoryPie = useMemo(
    () => Object.entries(summary.byCategory).map(([name, value]) => ({ name, value })),
    [summary.byCategory]
  );

  const scenario = useMemo(
    () =>
      simulateScenario({
        baseIncome: summary.income,
        baseExpenses: summary.expenses,
        salesDeltaPct: salesDelta,
        expenseDeltaPct: expenseDelta,
        priceDeltaPct: priceDelta,
      }),
    [summary.income, summary.expenses, salesDelta, expenseDelta, priceDelta]
  );

  const addTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(txAmount);
    if (readOnly || !Number.isFinite(amount) || amount <= 0) return;
    const item: FinanceTransaction = {
      id: makeClientId('tx'),
      type: txType,
      amount,
      currency,
      category: txCategory.trim() || 'General',
      description: txDesc.trim() || (txType === 'ingreso' ? 'Ingreso' : 'Gasto'),
      date: txDate || todayIso(),
      createdAt: new Date().toISOString(),
    };
    onChangeTransactions([item, ...transactions]);
    setTxAmount('');
    setTxDesc('');
  };

  const addBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const limit = Number(bdgLimit);
    if (readOnly || !bdgCat.trim() || !Number.isFinite(limit) || limit <= 0) return;
    onChangeBudgets([
      ...budgets.filter((b) => b.category.toLowerCase() !== bdgCat.trim().toLowerCase()),
      { id: makeClientId('bdg'), category: bdgCat.trim(), monthlyLimit: limit, currency },
    ]);
    setBdgCat('');
    setBdgLimit('');
  };

  const n1 = Number(v1) || 0;
  const n2 = Number(v2) || 0;
  const n3 = Number(v3) || 0;
  const n4 = Number(v4) || 1;

  const calcResult = useMemo(() => {
    if (calcKind === 'margen') return calcPriceMargin({ cost: n1, marginPercent: n2, taxPercent: n3 });
    if (calcKind === 'equilibrio') return calcBreakEven(n1, n2, n3);
    if (calcKind === 'prestamo') return calcLoan(n1, n2, n4);
    if (calcKind === 'compuesto') return calcCompoundInterest(n1, n3, n2, n4);
    if (calcKind === 'roi') return calcRoi(n1, n2, n3);
    if (calcKind === 'iva') return calcIva(n1, n2, false);
    return calcDiscount(n1, n2, n3);
  }, [calcKind, n1, n2, n3, n4]);

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col gap-4 overflow-y-auto px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl font-medium text-[var(--text-primary)]">Finanzas</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Cálculos deterministas en código · Moneda predeterminada: {currency}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Moneda principal"
            value={currency}
            onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
          >
            <option value="COP">COP (Peso colombiano)</option>
            <option value="USD">USD (Dólar)</option>
            <option value="EUR">EUR (Euro)</option>
            <option value="MXN">MXN (Peso mexicano)</option>
          </select>
          <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-inset)] p-1">
            {([
              ['resumen', 'Flujo'],
              ['calculadoras', 'Calculadoras'],
              ['escenarios', 'Escenarios'],
              ['presupuestos', 'Presupuestos'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap ${
                  tab === id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Ingresos totales</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[var(--ok)] tabular-nums">
            {formatCurrency(summary.income, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Gastos totales</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[var(--danger)] tabular-nums">
            {formatCurrency(summary.expenses, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Utilidad neta</p>
          <p
            className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
              summary.net >= 0 ? 'text-[var(--text-primary)]' : 'text-[var(--danger)]'
            }`}
          >
            {formatCurrency(summary.net, currency)}
          </p>
        </div>
      </div>

      {tab === 'resumen' && (
        <div className="flex flex-col gap-4">
          {/* Charts */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">Flujo de caja mensual</h2>
              <div className="h-56 w-full">
                {summary.monthly.length === 0 ? (
                  <p className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                    Registra movimientos para ver la gráfica.
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={summary.monthly}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                      <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} width={64} />
                      <Tooltip />
                      <Bar dataKey="ingresos" name="Ingresos" fill="#10b981" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="gastos" name="Gastos" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">Gastos por categoría</h2>
              <div className="h-56 w-full">
                {categoryPie.length === 0 ? (
                  <p className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                    Aún no hay gastos registrados.
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={categoryPie} dataKey="value" nameKey="name" innerRadius={48} outerRadius={80}>
                        {categoryPie.map((entry, idx) => (
                          <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* Add movement */}
          {!readOnly && (
            <form
              onSubmit={addTransaction}
              className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 sm:grid-cols-6"
            >
              <select
                aria-label="Tipo de movimiento"
                value={txType}
                onChange={(e) => setTxType(e.target.value as FinanceEntryType)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="ingreso">Ingreso</option>
                <option value="gasto">Gasto</option>
              </select>
              <input
                type="number"
                required
                min="1"
                step="any"
                aria-label="Monto"
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                placeholder={`Monto (${currency})`}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 font-mono text-xs text-[var(--text-primary)]"
              />
              <input
                type="text"
                aria-label="Categoría"
                value={txCategory}
                onChange={(e) => setTxCategory(e.target.value)}
                placeholder="Categoría"
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
              />
              <input
                type="text"
                aria-label="Descripción"
                value={txDesc}
                onChange={(e) => setTxDesc(e.target.value)}
                placeholder="Concepto"
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)] sm:col-span-2"
              />
              <div className="flex gap-2">
                <input
                  type="date"
                  aria-label="Fecha"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="hidden"
                />
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-fg)]"
                >
                  <Plus className="h-3.5 w-3.5" /> Registrar
                </button>
              </div>
            </form>
          )}

          {/* Ledger */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <ul className="divide-y divide-[var(--border-subtle)]">
              {transactions.length === 0 ? (
                <li className="py-10 text-center text-xs text-[var(--text-muted)]">
                  Sin movimientos todavía.
                </li>
              ) : (
                transactions.map((tx) => (
                  <li key={tx.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[var(--text-primary)]">{tx.description}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {tx.type === 'ingreso' ? 'Ingreso' : 'Gasto'} · {tx.category} · {tx.date}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          tx.type === 'ingreso' ? 'text-[var(--ok)]' : 'text-[var(--danger)]'
                        }`}
                      >
                        {tx.type === 'ingreso' ? '+' : '-'}
                        {formatCurrency(tx.amount, tx.currency)}
                      </span>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => setPendingDelete(tx)}
                          aria-label="Eliminar movimiento"
                          className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      )}

      {tab === 'calculadoras' && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="mb-4 flex flex-wrap gap-1.5">
            {([
              ['margen', 'Margen'],
              ['equilibrio', 'Punto de equilibrio'],
              ['prestamo', 'Préstamo'],
              ['compuesto', 'Interés compuesto'],
              ['roi', 'ROI'],
              ['iva', 'IVA'],
              ['descuento', 'Descuento'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setCalcKind(id);
                  if (id === 'equilibrio') {
                    setV1('3000000');
                    setV2('150000');
                    setV3('90000');
                  } else if (id === 'prestamo') {
                    setV1('10000000');
                    setV2('18');
                    setV4('24');
                  } else if (id === 'iva') {
                    setV1('500000');
                    setV2('19');
                  } else if (id === 'roi') {
                    setV1('2000000');
                    setV2('3400000');
                    setV3('500000');
                  }
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  calcKind === id
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'bg-[var(--bg-inset)] text-[var(--text-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs text-[var(--text-muted)]">
              {calcKind === 'margen'
                ? 'Costo unitario'
                : calcKind === 'equilibrio'
                  ? 'Costos fijos'
                  : calcKind === 'prestamo' || calcKind === 'compuesto'
                    ? 'Capital inicial'
                    : calcKind === 'roi'
                      ? 'Inversión'
                      : calcKind === 'iva'
                        ? 'Monto base'
                        : 'Precio original'}
              <input
                type="number"
                value={v1}
                onChange={(e) => setV1(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="text-xs text-[var(--text-muted)]">
              {calcKind === 'margen'
                ? 'Margen %'
                : calcKind === 'equilibrio'
                  ? 'Precio venta'
                  : calcKind === 'prestamo' || calcKind === 'compuesto'
                    ? 'Tasa anual %'
                    : calcKind === 'roi'
                      ? 'Ingresos totales'
                      : calcKind === 'iva'
                        ? 'IVA %'
                        : 'Descuento %'}
              <input
                type="number"
                value={v2}
                onChange={(e) => setV2(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
              />
            </label>
            {calcKind !== 'iva' && calcKind !== 'prestamo' && (
              <label className="text-xs text-[var(--text-muted)]">
                {calcKind === 'margen' || calcKind === 'descuento'
                  ? 'IVA %'
                  : calcKind === 'equilibrio'
                    ? 'Costo variable'
                    : calcKind === 'compuesto'
                      ? 'Aporte mensual'
                      : 'Ganancia mensual'}
                <input
                  type="number"
                  value={v3}
                  onChange={(e) => setV3(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
                />
              </label>
            )}
            {(calcKind === 'prestamo' || calcKind === 'compuesto') && (
              <label className="text-xs text-[var(--text-muted)]">
                Meses
                <input
                  type="number"
                  min="1"
                  max="600"
                  value={v4}
                  onChange={(e) => setV4(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
                />
              </label>
            )}
          </div>

          <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4">
            {'error' in calcResult ? (
              <p className="text-sm text-[var(--danger)]">{String(calcResult.error)}</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {Object.entries(calcResult)
                  .filter(([, val]) => typeof val === 'number')
                  .map(([key, val]) => (
                    <div key={key}>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}
                      </p>
                      <p className="font-mono text-base font-semibold text-[var(--text-primary)] tabular-nums">
                        {key.toLowerCase().includes('percent') || key === 'roiPercent'
                          ? `${val}%`
                          : key.toLowerCase().includes('unit') && !key.toLowerCase().includes('profit')
                            ? String(val)
                            : key.toLowerCase().includes('month')
                              ? `${val} m.`
                              : formatCurrency(Number(val), currency)}
                      </p>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'escenarios' && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Simulador de escenarios
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Ajusta los controles para simular impactos inmediatos sobre tu flujo actual ({currency}).
          </p>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="text-xs text-[var(--text-secondary)]">
              Variación de ventas: <strong className="font-mono">{salesDelta > 0 ? `+${salesDelta}` : salesDelta}%</strong>
              <input
                type="range"
                min="-60"
                max="80"
                value={salesDelta}
                onChange={(e) => setSalesDelta(Number(e.target.value))}
                className="mt-2 w-full accent-[var(--accent)]"
              />
            </label>
            <label className="text-xs text-[var(--text-secondary)]">
              Variación de precios: <strong className="font-mono">{priceDelta > 0 ? `+${priceDelta}` : priceDelta}%</strong>
              <input
                type="range"
                min="-40"
                max="60"
                value={priceDelta}
                onChange={(e) => setPriceDelta(Number(e.target.value))}
                className="mt-2 w-full accent-[var(--accent)]"
              />
            </label>
            <label className="text-xs text-[var(--text-secondary)]">
              Variación de gastos: <strong className="font-mono">{expenseDelta > 0 ? `+${expenseDelta}` : expenseDelta}%</strong>
              <input
                type="range"
                min="-50"
                max="60"
                value={expenseDelta}
                onChange={(e) => setExpenseDelta(Number(e.target.value))}
                className="mt-2 w-full accent-[var(--accent)]"
              />
            </label>
          </div>
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4">
              <p className="text-xs text-[var(--text-muted)]">Ingresos proyectados</p>
              <p className="mt-1 font-mono text-lg font-semibold text-[var(--ok)] tabular-nums">
                {formatCurrency(scenario.projectedIncome, currency)}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4">
              <p className="text-xs text-[var(--text-muted)]">Gastos proyectados</p>
              <p className="mt-1 font-mono text-lg font-semibold text-[var(--danger)] tabular-nums">
                {formatCurrency(scenario.projectedExpenses, currency)}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4">
              <p className="text-xs text-[var(--text-muted)]">Utilidad proyectada</p>
              <p className="mt-1 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
                {formatCurrency(scenario.projectedNet, currency)}
              </p>
              <p className="mt-0.5 text-[11px] font-mono text-[var(--text-muted)]">
                Diferencia: {scenario.deltaNet >= 0 ? '+' : ''}
                {formatCurrency(scenario.deltaNet, currency)}
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === 'presupuestos' && (
        <div className="flex flex-col gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          {!readOnly && (
            <form onSubmit={addBudget} className="flex flex-wrap gap-2">
              <input
                type="text"
                required
                value={bdgCat}
                onChange={(e) => setBdgCat(e.target.value)}
                placeholder="Categoría (ej. Proveedores)"
                className="flex-1 min-w-[160px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
              <input
                type="number"
                required
                min="1"
                value={bdgLimit}
                onChange={(e) => setBdgLimit(e.target.value)}
                placeholder={`Límite mensual (${currency})`}
                className="w-48 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
              />
              <button
                type="submit"
                className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)]"
              >
                Guardar presupuesto
              </button>
            </form>
          )}
          <div className="space-y-3">
            {budgets.map((b) => {
              const spent = summary.byCategory[b.category] ?? 0;
              const pct = Math.min(100, Math.round((spent / b.monthlyLimit) * 100));
              const over = spent > b.monthlyLimit;
              return (
                <div key={b.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">{b.category}</span>
                    <span className={`font-mono tabular-nums ${over ? 'text-[var(--danger)] font-semibold' : 'text-[var(--text-secondary)]'}`}>
                      {formatCurrency(spent, currency)} / {formatCurrency(b.monthlyLimit, currency)} ({pct}%)
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                    <div
                      className={`h-full transition-all ${over ? 'bg-[var(--danger)]' : pct > 80 ? 'bg-[var(--warn)]' : 'bg-[var(--ok)]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {over && (
                    <p className="mt-1.5 text-[11px] text-[var(--danger)]">
                      Alerta: presupuesto superado en esta categoría.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="¿Eliminar movimiento?"
        description={`Se eliminará "${pendingDelete?.description ?? ''}".`}
        confirmLabel="Eliminar"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            onChangeTransactions(transactions.filter((t) => t.id !== pendingDelete.id));
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
