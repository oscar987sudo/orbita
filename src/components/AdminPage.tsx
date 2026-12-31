import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Coins,
  CreditCard,
  Crown,
  Database,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import type { PlanId } from '../types';

const ADMIN_TOKEN_KEY = 'orbita_admin_token';

type AccountStatus =
  | 'activa'
  | 'prueba'
  | 'pendiente'
  | 'vencida'
  | 'cancelada'
  | 'suspendida';

interface AdminAccount {
  userId: string;
  planId: PlanId;
  status: AccountStatus;
  periodStart: string;
  periodEnd: string;
  flashLiteUsed: number;
  flashUsed: number;
  carbonUsed: number;
  tokensIn: number;
  tokensOut: number;
  estimatedCostUsd: number;
  uid?: string;
  email?: string;
  displayName?: string;
  emailVerified?: boolean;
  authProvider?: string;
  firstSeenAt?: string;
  lastSeenAt?: string;
  lastModelId?: string;
  adminNote?: string;
}

interface AdminPlan {
  id: PlanId;
  name: string;
  tagline: string;
  priceCop: number;
  flashLiteLimit: number;
  flashLimit: number;
  carbonLimit: number;
  defaultModel: string;
  allowedModels: string[];
  foldersLimit: number | null;
  maxStepsPerTask: number;
  maxFileSizeBytes: number;
  maxOutputTokensHint: number;
  features: Record<string, boolean>;
  highlights: string[];
}

interface AdminStats {
  total: number;
  byPlan: Record<PlanId, number>;
  byStatus: Record<AccountStatus, number>;
  monthlyRequests: number;
  tokensIn: number;
  tokensOut: number;
  estimatedCostUsd: number;
}

interface AdminOverview {
  ok: boolean;
  admin: { uid: string; email: string; displayName: string } | null;
  plans: Record<PlanId, AdminPlan>;
  accounts: AdminAccount[];
  stats: AdminStats;
}

const PLAN_LABELS: Record<PlanId, string> = {
  gratis: 'Gratis',
  pro: 'Pro',
  ultra: 'Ultra',
};

const STATUS_LABELS: Record<AccountStatus, string> = {
  activa: 'Activa',
  prueba: 'Prueba',
  pendiente: 'Pendiente',
  vencida: 'Vencida',
  cancelada: 'Cancelada',
  suspendida: 'Suspendida',
};

const STATUS_OPTIONS: AccountStatus[] = [
  'activa',
  'prueba',
  'pendiente',
  'vencida',
  'cancelada',
  'suspendida',
];

function formatDate(value?: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('es-CO', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat('es-CO').format(Math.round(value || 0));
}

function formatCop(value: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function getStoredAdminToken(): string | null {
  try {
    return window.localStorage.getItem(ADMIN_TOKEN_KEY);
  } catch {
    return null;
  }
}

async function adminApi<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredAdminToken();
  if (!token) throw new Error('No hay una sesión de administrador activa.');
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...((init?.headers as Record<string, string> | undefined) ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    const error = new Error(data.error || `Error HTTP ${res.status}`) as Error & {
      status?: number;
    };
    error.status = res.status;
    throw error;
  }
  return data as T;
}

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div
      className="rounded-2xl border p-4"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        <Icon className="h-3.5 w-3.5 text-[var(--accent)]" />
        {label}
      </div>
      <div className="mt-2 text-2xl font-semibold text-[var(--text-primary)]">{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{hint}</div>}
    </div>
  );
}

function AccountCard({
  account,
  busy,
  onPatch,
  onResetUsage,
  onDelete,
}: {
  account: AdminAccount;
  busy: boolean;
  onPatch: (userId: string, patch: { planId?: PlanId; status?: AccountStatus; adminNote?: string }) => Promise<void>;
  onResetUsage: (account: AdminAccount) => Promise<void>;
  onDelete: (account: AdminAccount) => Promise<void>;
}) {
  const [note, setNote] = useState(account.adminNote ?? '');
  const [noteDirty, setNoteDirty] = useState(false);

  useEffect(() => {
    setNote(account.adminNote ?? '');
    setNoteDirty(false);
  }, [account.adminNote, account.userId]);

  const requestCount = account.flashLiteUsed + account.flashUsed + account.carbonUsed;
  const planTone =
    account.planId === 'ultra'
      ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300'
      : account.planId === 'pro'
        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
        : 'bg-[var(--bg-inset)] text-[var(--text-secondary)]';

  return (
    <article
      className="rounded-2xl border p-4"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {account.displayName || account.email || account.userId}
            </h3>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${planTone}`}>
              {PLAN_LABELS[account.planId]}
            </span>
            <span className="rounded-full bg-[var(--bg-inset)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
              {STATUS_LABELS[account.status]}
            </span>
            {account.emailVerified ? (
              <span
                title="Correo verificado"
                className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
              >
                <BadgeCheck className="h-3 w-3" /> Verificado
              </span>
            ) : (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/12 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                <Mail className="h-3 w-3" /> Sin verificar
              </span>
            )}
          </div>
          <p className="mt-1 truncate text-xs text-[var(--text-secondary)]">
            {account.email || 'Sin correo registrado'}
          </p>
          <p className="mt-0.5 truncate font-mono text-[10.5px] text-[var(--text-muted)]">
            {account.userId}
            {account.authProvider ? ` · ${account.authProvider}` : ''}
          </p>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <button
            type="button"
            onClick={() => void onResetUsage(account)}
            disabled={busy}
            title="Reiniciar contadores mensuales"
            className="press-pop inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reiniciar uso
          </button>
          <button
            type="button"
            onClick={() => void onDelete(account)}
            disabled={busy}
            title="Eliminar registro local de uso"
            className="press-pop inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1.5 text-[11px] font-medium text-red-700 hover:bg-red-500/20 disabled:opacity-50 dark:text-red-300"
          >
            <Trash2 className="h-3.5 w-3.5" /> Eliminar
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Plan
          </span>
          <select
            value={account.planId}
            disabled={busy}
            onChange={(event) =>
              void onPatch(account.userId, { planId: event.target.value as PlanId })
            }
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
          >
            <option value="gratis">Gratis</option>
            <option value="pro">Pro</option>
            <option value="ultra">Ultra</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Estado
          </span>
          <select
            value={account.status}
            disabled={busy}
            onChange={(event) =>
              void onPatch(account.userId, { status: event.target.value as AccountStatus })
            }
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
          >
            {STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </label>
        <div className="rounded-lg bg-[var(--bg-inset)] px-2.5 py-1.5">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Peticiones del mes
          </span>
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            {formatNumber(requestCount)}
          </span>
          <span className="ml-1 text-[10px] text-[var(--text-muted)]">
            (L {account.flashLiteUsed} · F {account.flashUsed} · C {account.carbonUsed})
          </span>
        </div>
        <div className="rounded-lg bg-[var(--bg-inset)] px-2.5 py-1.5">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Tokens / costo
          </span>
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            {formatNumber(account.tokensIn + account.tokensOut)}
          </span>
          <span className="ml-1 text-[10px] text-[var(--text-muted)]">
            · ${account.estimatedCostUsd.toFixed(4)} USD
          </span>
        </div>
      </div>

      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <p className="text-[10.5px] text-[var(--text-muted)]">
          Última actividad: <span className="text-[var(--text-secondary)]">{formatDate(account.lastSeenAt)}</span>
        </p>
        <p className="text-[10.5px] text-[var(--text-muted)]">
          Primer acceso: <span className="text-[var(--text-secondary)]">{formatDate(account.firstSeenAt)}</span>
        </p>
      </div>

      <div className="mt-3">
        <label
          htmlFor={`note-${account.userId}`}
          className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
        >
          Nota interna del admin
        </label>
        <div className="flex gap-2">
          <textarea
            id={`note-${account.userId}`}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              setNoteDirty(event.target.value !== (account.adminNote ?? ''));
            }}
            rows={2}
            maxLength={500}
            placeholder="Ej. Pagó por transferencia, revisar comprobante…"
            className="min-h-[38px] flex-1 resize-y rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
          <button
            type="button"
            disabled={busy || !noteDirty}
            onClick={() => void onPatch(account.userId, { adminNote: note })}
            className="press-pop inline-flex h-fit items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-2 text-[11px] font-semibold text-[var(--accent-fg)] disabled:opacity-45"
          >
            <Save className="h-3.5 w-3.5" /> Guardar
          </button>
        </div>
      </div>
    </article>
  );
}

function PlanEditor({
  plan,
  busy,
  onSave,
  onReset,
}: {
  plan: AdminPlan;
  busy: boolean;
  onSave: (planId: PlanId, patch: Partial<AdminPlan>) => Promise<void>;
  onReset: (planId: PlanId) => Promise<void>;
}) {
  const [priceCop, setPriceCop] = useState(String(plan.priceCop));
  const [flashLiteLimit, setFlashLiteLimit] = useState(String(plan.flashLiteLimit));
  const [flashLimit, setFlashLimit] = useState(String(plan.flashLimit));
  const [carbonLimit, setCarbonLimit] = useState(String(plan.carbonLimit));
  const [foldersUnlimited, setFoldersUnlimited] = useState(plan.foldersLimit === null);
  const [foldersLimit, setFoldersLimit] = useState(String(plan.foldersLimit ?? 3));
  const [maxSteps, setMaxSteps] = useState(String(plan.maxStepsPerTask));
  const [maxFileMb, setMaxFileMb] = useState((plan.maxFileSizeBytes / (1024 * 1024)).toFixed(1));
  const [maxOutput, setMaxOutput] = useState(String(plan.maxOutputTokensHint));
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    setPriceCop(String(plan.priceCop));
    setFlashLiteLimit(String(plan.flashLiteLimit));
    setFlashLimit(String(plan.flashLimit));
    setCarbonLimit(String(plan.carbonLimit));
    setFoldersUnlimited(plan.foldersLimit === null);
    setFoldersLimit(String(plan.foldersLimit ?? 3));
    setMaxSteps(String(plan.maxStepsPerTask));
    setMaxFileMb((plan.maxFileSizeBytes / (1024 * 1024)).toFixed(1));
    setMaxOutput(String(plan.maxOutputTokensHint));
  }, [plan]);

  const numberValue = (value: string): number => Number(value);

  const handleSave = () => {
    const price = numberValue(priceCop);
    const lite = numberValue(flashLiteLimit);
    const flash = numberValue(flashLimit);
    const carbon = numberValue(carbonLimit);
    const steps = numberValue(maxSteps);
    const fileMb = Number(maxFileMb);
    const output = numberValue(maxOutput);
    const folders = numberValue(foldersLimit);

    if ([price, lite, flash, carbon, steps, output].some((n) => !Number.isFinite(n) || n < 0)) {
      setLocalError('Revisa que todos los números sean válidos y no negativos.');
      return;
    }
    if (!foldersUnlimited && (!Number.isFinite(folders) || folders < 0)) {
      setLocalError('El límite de carpetas debe ser un número o activa “ilimitadas”.');
      return;
    }
    if (!Number.isFinite(fileMb) || fileMb < 0.1 || fileMb > 100) {
      setLocalError('El tamaño máximo de archivo debe estar entre 0.1 y 100 MB.');
      return;
    }
    setLocalError('');
    void onSave(plan.id, {
      priceCop: Math.round(price),
      flashLiteLimit: Math.round(lite),
      flashLimit: Math.round(flash),
      carbonLimit: Math.round(carbon),
      foldersLimit: foldersUnlimited ? null : Math.round(folders),
      maxStepsPerTask: Math.round(steps),
      maxFileSizeBytes: Math.round(fileMb * 1024 * 1024),
      maxOutputTokensHint: Math.round(output),
    });
  };

  const inputClass =
    'w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none';
  const labelClass = 'mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]';

  return (
    <article
      className="flex flex-col rounded-2xl border p-4"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
            {plan.id === 'ultra' && <Crown className="h-4 w-4 text-purple-500" />}
            {plan.name}
          </h3>
          <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--text-secondary)]">{plan.tagline}</p>
        </div>
        <button
          type="button"
          onClick={() => void onReset(plan.id)}
          disabled={busy}
          className="press-pop inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Restablecer
        </button>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <label className="col-span-2 sm:col-span-1">
          <span className={labelClass}>Precio COP</span>
          <input className={inputClass} inputMode="numeric" value={priceCop} onChange={(e) => setPriceCop(e.target.value)} />
        </label>
        <label className="col-span-2 sm:col-span-1">
          <span className={labelClass}>Pasos máx. agente</span>
          <input className={inputClass} inputMode="numeric" value={maxSteps} onChange={(e) => setMaxSteps(e.target.value)} />
        </label>
        <label>
          <span className={labelClass}>Cuota Flash-Lite</span>
          <input className={inputClass} inputMode="numeric" value={flashLiteLimit} onChange={(e) => setFlashLiteLimit(e.target.value)} />
        </label>
        <label>
          <span className={labelClass}>Cuota Flash</span>
          <input className={inputClass} inputMode="numeric" value={flashLimit} onChange={(e) => setFlashLimit(e.target.value)} />
        </label>
        <label>
          <span className={labelClass}>Cuota Carbon</span>
          <input className={inputClass} inputMode="numeric" value={carbonLimit} onChange={(e) => setCarbonLimit(e.target.value)} />
        </label>
        <label>
          <span className={labelClass}>Tokens salida sugeridos</span>
          <input className={inputClass} inputMode="numeric" value={maxOutput} onChange={(e) => setMaxOutput(e.target.value)} />
        </label>
        <label>
          <span className={labelClass}>Archivo máx. (MB)</span>
          <input className={inputClass} inputMode="decimal" value={maxFileMb} onChange={(e) => setMaxFileMb(e.target.value)} />
        </label>
        <div>
          <span className={labelClass}>Carpetas</span>
          <div className="flex items-center gap-2">
            <input
              className={inputClass}
              inputMode="numeric"
              value={foldersLimit}
              disabled={foldersUnlimited}
              onChange={(e) => setFoldersLimit(e.target.value)}
            />
            <label className="flex shrink-0 items-center gap-1 text-[10.5px] text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={foldersUnlimited}
                onChange={(e) => setFoldersUnlimited(e.target.checked)}
              />
              ∞
            </label>
          </div>
        </div>
      </div>

      <div className="mt-3 rounded-xl bg-[var(--bg-inset)] p-2.5">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Modelos permitidos ({plan.allowedModels.length})
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {plan.allowedModels.map((modelId) => (
            <span
              key={modelId}
              className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[9.5px] text-[var(--text-secondary)]"
            >
              {modelId}
            </span>
          ))}
        </div>
      </div>

      {localError && (
        <p className="mt-2 flex items-start gap-1.5 text-[11px] text-red-600 dark:text-red-400">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {localError}
        </p>
      )}

      <button
        type="button"
        onClick={handleSave}
        disabled={busy}
        className="press-pop mt-3 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-fg)] disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        Guardar plan {plan.name}
      </button>
    </article>
  );
}

export function AdminPage({ onBackToChat }: { onBackToChat: () => void }) {
  const [token, setToken] = useState<string | null>(() => getStoredAdminToken());
  const [password, setPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);
  const [tab, setTab] = useState<'cuentas' | 'planes'>('cuentas');
  const [query, setQuery] = useState('');
  const [planFilter, setPlanFilter] = useState<'todos' | PlanId>('todos');
  const [statusFilter, setStatusFilter] = useState<'todos' | AccountStatus>('todos');
  const [busyAccount, setBusyAccount] = useState<string | null>(null);
  const [busyPlan, setBusyPlan] = useState<PlanId | null>(null);

  const clearSession = useCallback(() => {
    try {
      window.localStorage.removeItem(ADMIN_TOKEN_KEY);
    } catch {
      // ignore
    }
    setToken(null);
    setOverview(null);
    setUnauthorized(true);
  }, []);

  const loadOverview = useCallback(
    async (silent = false) => {
      if (!getStoredAdminToken()) {
        setLoading(false);
        setUnauthorized(true);
        return;
      }
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const data = await adminApi<AdminOverview>('/api/admin/overview');
        setOverview(data);
        setUnauthorized(false);
      } catch (err) {
        const status = (err as Error & { status?: number }).status;
        if (status === 401 || status === 403) clearSession();
        else setError(err instanceof Error ? err.message : 'No se pudo cargar el panel.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [clearSession]
  );

  useEffect(() => {
    if (token) void loadOverview();
    else {
      setLoading(false);
      setOverview(null);
    }
  }, [token, loadOverview]);

  const handleLogin = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (loginBusy) return;
      setLoginBusy(true);
      setLoginError('');
      try {
        const res = await fetch('/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password }),
        });
        const data = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
        if (!res.ok || !data.token) {
          setLoginError(data.error || 'No se pudo iniciar sesión.');
          return;
        }
        window.localStorage.setItem(ADMIN_TOKEN_KEY, data.token);
        setToken(data.token);
        setPassword('');
        setUnauthorized(false);
      } catch {
        setLoginError('Error de red al conectar con el servidor local.');
      } finally {
        setLoginBusy(false);
      }
    },
    [loginBusy, password]
  );

  const handleLogout = useCallback(async () => {
    try {
      await adminApi('/api/admin/logout', { method: 'POST' }).catch(() => undefined);
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const patchAccount = useCallback(
    async (userId: string, patch: { planId?: PlanId; status?: AccountStatus; adminNote?: string }) => {
      setBusyAccount(userId);
      try {
        const result = await adminApi<{ account: AdminAccount }>(
          `/api/admin/accounts/${encodeURIComponent(userId)}`,
          { method: 'PATCH', body: JSON.stringify(patch) }
        );
        setOverview((prev) =>
          prev
            ? {
                ...prev,
                accounts: prev.accounts.map((account) =>
                  account.userId === userId ? result.account : account
                ),
              }
            : prev
        );
      } catch (err) {
        setError((err instanceof Error ? err.message : 'Error inesperado'));
      } finally {
        setBusyAccount(null);
      }
    },
    []
  );

  const resetUsage = useCallback(
    async (account: AdminAccount) => {
      const confirmed = window.confirm(
        `¿Reiniciar los contadores mensuales de ${account.email || account.userId}? Esta acción no borra la cuenta.`
      );
      if (!confirmed) return;
      setBusyAccount(account.userId);
      try {
        const result = await adminApi<{ account: AdminAccount }>(
          `/api/admin/accounts/${encodeURIComponent(account.userId)}/reset-usage`,
          { method: 'POST' }
        );
        setOverview((prev) =>
          prev
            ? {
                ...prev,
                accounts: prev.accounts.map((item) =>
                  item.userId === account.userId ? result.account : item
                ),
              }
            : prev
        );
      } catch (err) {
        setError((err instanceof Error ? err.message : 'Error inesperado'));
      } finally {
        setBusyAccount(null);
      }
    },
    []
  );

  const deleteAccount = useCallback(async (account: AdminAccount) => {
    const confirmed = window.confirm(
      `¿Eliminar el registro local de uso de ${account.email || account.userId}?\n\nEsto solo borra el registro de cuotas del servidor; no borra las conversaciones ni archivos guardados en el navegador.`
    );
    if (!confirmed) return;
    setBusyAccount(account.userId);
    try {
      await adminApi(`/api/admin/accounts/${encodeURIComponent(account.userId)}`, { method: 'DELETE' });
      setOverview((prev) =>
        prev
          ? { ...prev, accounts: prev.accounts.filter((item) => item.userId !== account.userId) }
          : prev
      );
    } catch (err) {
      setError((err instanceof Error ? err.message : 'Error inesperado'));
    } finally {
      setBusyAccount(null);
    }
  }, []);

  const savePlan = useCallback(async (planId: PlanId, patch: Partial<AdminPlan>) => {
    setBusyPlan(planId);
    try {
      const result = await adminApi<{ plan: AdminPlan }>(`/api/admin/plans/${planId}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      setOverview((prev) =>
        prev ? { ...prev, plans: { ...prev.plans, [planId]: result.plan } } : prev
      );
    } catch (err) {
      setError((err instanceof Error ? err.message : 'Error inesperado'));
    } finally {
      setBusyPlan(null);
    }
  }, []);

  const resetPlan = useCallback(async (planId: PlanId) => {
    const confirmed = window.confirm(
      `¿Restablecer el plan ${PLAN_LABELS[planId]} a sus valores de fábrica? Se perderán los ajustes admin de este plan.`
    );
    if (!confirmed) return;
    setBusyPlan(planId);
    try {
      const result = await adminApi<{ plan: AdminPlan }>(`/api/admin/plans/${planId}/reset`, {
        method: 'POST',
      });
      setOverview((prev) =>
        prev ? { ...prev, plans: { ...prev.plans, [planId]: result.plan } } : prev
      );
    } catch (err) {
      setError((err instanceof Error ? err.message : 'Error inesperado'));
    } finally {
      setBusyPlan(null);
    }
  }, []);

  const filteredAccounts = useMemo(() => {
    if (!overview) return [];
    const term = query.trim().toLowerCase();
    return overview.accounts.filter((account) => {
      if (planFilter !== 'todos' && account.planId !== planFilter) return false;
      if (statusFilter !== 'todos' && account.status !== statusFilter) return false;
      if (!term) return true;
      return [account.email, account.displayName, account.userId, account.uid, account.adminNote]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    });
  }, [overview, query, planFilter, statusFilter]);

  return (
    <div
      className="min-h-screen w-full"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <header
        className="sticky top-0 z-40 border-b backdrop-blur"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 88%, transparent)' }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onBackToChat}
            className="press-pop inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" /> Volver a Órbita
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 text-base font-semibold sm:text-lg">
              <ShieldCheck className="h-5 w-5 text-[var(--accent)]" />
              Administración de Órbita
              <span className="hidden rounded-full bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)] sm:inline">
                /admin · ruta secreta
              </span>
            </h1>
            <p className="truncate text-[11px] text-[var(--text-muted)]">
              Planes, cuotas y cuentas locales · acceso protegido con contraseña del servidor.
            </p>
          </div>
          {token && (
            <>
              <button
                type="button"
                onClick={() => void loadOverview(true)}
                disabled={refreshing}
                className="press-pop inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Actualizar
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="press-pop inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--danger)] hover:bg-red-500/10"
              >
                <LogOut className="h-3.5 w-3.5" /> Salir
              </button>
            </>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {loading ? (
          <div className="flex min-h-[55vh] flex-col items-center justify-center gap-3 text-sm text-[var(--text-secondary)]">
            <Loader2 className="h-7 w-7 animate-spin text-[var(--accent)]" />
            Cargando panel local?
          </div>
        ) : !token ? (
          <div className="mx-auto mt-10 max-w-md rounded-3xl border p-8 text-center" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}>
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <KeyRound className="h-6 w-6" />
            </span>
            <h2 className="mt-4 font-editorial text-2xl font-medium">Administraci?n local</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              Esta ruta no aparece en la navegaci?n. Introduce la contrase?a configurada en
              <code className="mx-1 rounded bg-[var(--bg-inset)] px-1.5 py-0.5 text-[11px]">ADMIN_PASSWORD</code>
              del servidor.
            </p>
            <form onSubmit={(e) => void handleLogin(e)} className="mt-6 space-y-3 text-left">
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Contrase?a
                </span>
                <input
                  type="password"
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Contrase?a de administrador"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </label>
              {loginError && (
                <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-[11.5px] text-[var(--text-primary)]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
                  {loginError}
                </p>
              )}
              <button
                type="submit"
                disabled={loginBusy || !password}
                className="press-pop inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-fg)] disabled:opacity-50"
              >
                {loginBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                Entrar al panel
              </button>
            </form>
            <button
              type="button"
              onClick={onBackToChat}
              className="mt-4 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Volver al chat
            </button>
          </div>
        ) : !overview ? (
          <div className="mx-auto mt-10 max-w-md rounded-2xl border p-6 text-center" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
            <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
            <p className="mt-3 text-sm text-[var(--text-secondary)]">{error || 'No se pudo cargar el panel.'}</p>
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="press-pop mt-4 inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Reintentar
            </button>
          </div>
        ) : (
          <>
            {error && (
              <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard icon={Users} label="Cuentas" value={formatNumber(overview.stats.total)} hint={`${overview.stats.byPlan.pro + overview.stats.byPlan.ultra} de pago`} />
              <StatCard icon={Activity} label="Peticiones del mes" value={formatNumber(overview.stats.monthlyRequests)} hint="Gemini + Carbon" />
              <StatCard icon={Database} label="Tokens" value={formatNumber(overview.stats.tokensIn + overview.stats.tokensOut)} hint={`${formatNumber(overview.stats.tokensIn)} entrada · ${formatNumber(overview.stats.tokensOut)} salida`} />
              <StatCard icon={Coins} label="Costo estimado" value={`$${overview.stats.estimatedCostUsd.toFixed(2)}`} hint="USD según tarifas Gemini" />
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
                <button
                  type="button"
                  onClick={() => setTab('cuentas')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${tab === 'cuentas' ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
                >
                  <Users className="h-3.5 w-3.5" /> Cuentas ({overview.accounts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('planes')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${tab === 'planes' ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
                >
                  <CreditCard className="h-3.5 w-3.5" /> Planes
                </button>
              </div>
              <div className="ml-auto flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                {overview.admin?.email}
              </div>
            </div>

            {tab === 'cuentas' ? (
              <section className="mt-4 space-y-3">
                <div className="flex flex-col gap-2 rounded-2xl border p-3 sm:flex-row sm:items-center" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Buscar por correo, nombre, UID o nota…"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <select
                    value={planFilter}
                    onChange={(e) => setPlanFilter(e.target.value as 'todos' | PlanId)}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="todos">Todos los planes</option>
                    <option value="gratis">Gratis</option>
                    <option value="pro">Pro</option>
                    <option value="ultra">Ultra</option>
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'todos' | AccountStatus)}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="todos">Todos los estados</option>
                    {STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>
                        {STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </div>

                {filteredAccounts.length === 0 ? (
                  <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-[var(--text-muted)]" style={{ borderColor: 'var(--border-strong)' }}>
                    No hay cuentas que coincidan con los filtros.
                  </div>
                ) : (
                  <div className="grid gap-3">
                    {filteredAccounts.map((account) => (
                      <AccountCard
                        key={account.userId}
                        account={account}
                        busy={busyAccount === account.userId}
                        onPatch={patchAccount}
                        onResetUsage={resetUsage}
                        onDelete={deleteAccount}
                      />
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <section className="mt-4 grid gap-4 lg:grid-cols-3">
                {(['gratis', 'pro', 'ultra'] as PlanId[]).map((planId) => (
                  <PlanEditor
                    key={planId}
                    plan={overview.plans[planId]}
                    busy={busyPlan === planId}
                    onSave={savePlan}
                    onReset={resetPlan}
                  />
                ))}
              </section>
            )}
          </>
        )}
      </main>

    </div>
  );
}
