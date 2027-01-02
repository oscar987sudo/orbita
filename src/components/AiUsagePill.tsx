import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Gauge, X } from 'lucide-react';
import type { PlanId, ServerUsageSnapshot } from '../types';
import {
  getAiProductLimit,
  getLocalAiRemaining,
  readLocalAiUsage,
} from '../lib/aiLimits';

interface AiUsagePillProps {
  planId?: PlanId;
  serverUsage?: ServerUsageSnapshot | null;
  modelLabel?: string;
  contextLabel?: string;
  guestMode?: boolean;
  guestUsed?: number;
  guestLimit?: number;
}

function pct(used: number, limit: number | null): number {
  if (!limit || limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
}

export function AiUsagePill({
  planId = 'gratis',
  serverUsage,
  modelLabel,
  contextLabel,
  guestMode = false,
  guestUsed = 0,
  guestLimit = 5,
}: AiUsagePillProps) {
  const [open, setOpen] = useState(false);
  const [localUsage, setLocalUsage] = useState(() => readLocalAiUsage());

  useEffect(() => {
    if (!open) return;
    setLocalUsage(readLocalAiUsage());
    const timer = window.setInterval(() => setLocalUsage(readLocalAiUsage()), 1500);
    return () => window.clearInterval(timer);
  }, [open]);

  const limit = useMemo(() => getAiProductLimit(planId), [planId]);
  const remaining = useMemo(() => getLocalAiRemaining(planId), [planId, localUsage]);

  const guestRemaining = Math.max(0, guestLimit - guestUsed);
  const dailyPct = guestMode
    ? pct(guestUsed, guestLimit)
    : pct(remaining.dailyUsed, limit.dailyMessages);
  const monthlyPct = guestMode
    ? dailyPct
    : pct(remaining.monthlyUsed, limit.monthlyMessages);

  const tone = dailyPct >= 100 || monthlyPct >= 100 ? 'danger' : dailyPct >= 80 || monthlyPct >= 80 ? 'warn' : 'ok';
  const toneColor = tone === 'danger' ? 'var(--danger)' : tone === 'warn' ? 'var(--warn)' : 'var(--ok)';

  const dailyLabel = guestMode
    ? `${guestRemaining}/${guestLimit} prueba`
    : limit.dailyMessages === null
      ? 'Ilimitado/día'
      : `${remaining.dailyRemaining}/${limit.dailyMessages} hoy`;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Ver consumo y límites de IA"
        aria-label="Ver consumo y límites de IA"
        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[10.5px] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
      >
        <Activity className="h-3 w-3" style={{ color: toneColor }} />
        <span className="hidden sm:inline">{dailyLabel}</span>
        <span className="sm:hidden">{guestMode ? guestRemaining : dailyPct}%</span>
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Cerrar panel de consumo"
            className="fixed inset-0 z-[85] cursor-default bg-transparent"
            onClick={() => setOpen(false)}
          />
          <div className="animate-float-in absolute right-0 top-full z-[90] mt-2 w-[min(92vw,340px)] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                  <Gauge className="h-4 w-4 text-[var(--accent)]" />
                  Uso de IA
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  {modelLabel ? `Modelo: ${modelLabel}` : 'Modelo activo'}
                  {contextLabel ? ` · ${contextLabel}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-inset)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <UsageBar
                label={guestMode ? 'Mensajes de prueba' : 'Mensajes de hoy'}
                used={guestMode ? guestUsed : remaining.dailyUsed}
                limit={guestMode ? guestLimit : limit.dailyMessages}
                percent={dailyPct}
                color={toneColor}
              />
              {!guestMode && (
                <UsageBar
                  label="Mensajes del mes"
                  used={remaining.monthlyUsed}
                  limit={limit.monthlyMessages}
                  percent={monthlyPct}
                  color={toneColor}
                />
              )}
              {serverUsage && !guestMode && (
                <div className="rounded-xl bg-[var(--bg-inset)] p-3 text-[11px]">
                  <p className="font-semibold text-[var(--text-primary)]">Cuota Gemini del servidor</p>
                  <p className="mt-1 text-[var(--text-secondary)]">
                    Lite {serverUsage.flashLiteUsed}/{serverUsage.flashLiteLimit} · Flash{' '}
                    {serverUsage.flashUsed}/{serverUsage.flashLimit} · Carbon{' '}
                    {serverUsage.carbonUsed}/{serverUsage.carbonLimit}
                  </p>
                  <p className="mt-1 text-[var(--text-muted)]">
                    Tokens {serverUsage.tokensIn.toLocaleString('es-CO')} entradas /{' '}
                    {serverUsage.tokensOut.toLocaleString('es-CO')} salidas
                  </p>
                </div>
              )}
              <div className="rounded-xl border border-[var(--border-subtle)] p-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {guestMode ? (
                  <>
                    Estás en modo prueba. El agente de código, archivos, memoria persistente y proyectos se activan al
                    crear una cuenta local.
                  </>
                ) : (
                  <>
                    Plan <strong className="uppercase">{planId}</strong> · agente hasta {limit.maxAgentSteps} pasos ·{' '}
                    {limit.allowFiles ? 'archivos' : 'sin archivos'} · {limit.allowWeb ? 'web permitida' : 'web limitada'}.
                    Los modelos gratuitos del proveedor pueden tener rate limits externos.
                  </>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function UsageBar({
  label,
  used,
  limit,
  percent,
  color,
}: {
  label: string;
  used: number;
  limit: number | null;
  percent: number;
  color: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-[var(--text-secondary)]">{label}</span>
        <span className="font-mono text-[var(--text-primary)] tabular-nums">
          {limit === null ? `${used} · ilimitado` : `${used}/${limit}`}
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--bg-inset)]">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${percent}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}
