import React, { useEffect, useState } from 'react';
import { Cpu, Gauge, Timer, X } from 'lucide-react';
import type { BuilderCredits } from '../lib/agentBuilderApi';

const STORAGE_KEY = 'orbita_agent_credits_cache_v1';

function loadCached(): BuilderCredits | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as BuilderCredits) : null;
  } catch {
    return null;
  }
}

export function cacheAgentCredits(credits: BuilderCredits | null | undefined) {
  if (!credits) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(credits));
    window.dispatchEvent(new CustomEvent('orbita:agent-credits', { detail: credits }));
  } catch {
    // almacenamiento no disponible
  }
}

function pct(used: number, limit: number | null | undefined): number {
  if (!limit || limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
}

function toneFor(p: number): string {
  if (p >= 100) return 'var(--danger)';
  if (p >= 80) return 'var(--warn)';
  return 'var(--accent)';
}

function formatCompact(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(Math.round(value));
}

export function AgentCreditMeter({ variant = 'inline' }: { variant?: 'inline' | 'bar' }) {
  const [credits, setCredits] = useState<BuilderCredits | null>(() => loadCached());
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          setCredits(JSON.parse(e.newValue) as BuilderCredits);
        } catch {
          // ignore
        }
      }
    };
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<BuilderCredits>).detail;
      if (detail) setCredits(detail);
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('orbita:agent-credits', onCustom as EventListener);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('orbita:agent-credits', onCustom as EventListener);
    };
  }, []);

  if (!credits) return null;

  const tokenCredits = credits.creditsUsed || credits.tokensIn + credits.tokensOut;
  const creditPct = pct(tokenCredits, credits.creditsLimit);
  const minutePct = pct(credits.sandboxMinutes, credits.sandboxMinutesLimit);
  const color = toneFor(Math.max(creditPct, minutePct));
  const plan = credits.planId.toUpperCase();

  if (variant === 'bar') {
    return (
      <div className="flex items-center gap-2 px-1 pb-1.5 text-[10px] text-[var(--text-muted)]">
        <Gauge className="h-3 w-3 shrink-0" style={{ color }} />
        <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--bg-inset)]">
          <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(4, creditPct)}%`, backgroundColor: color }} />
        </div>
        <span className="shrink-0 font-mono tabular-nums">
          {formatCompact(tokenCredits)}
          {credits.creditsLimit ? `/${formatCompact(credits.creditsLimit)}` : ''} · {plan}
        </span>
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Créditos y minutos del agente de apps"
        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[10.5px] font-semibold text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
      >
        <Cpu className="h-3 w-3" style={{ color }} />
        <span className="hidden md:inline">
          {formatCompact(tokenCredits)}
          {credits.creditsLimit ? ` / ${formatCompact(credits.creditsLimit)}` : ''}
        </span>
        <span className="md:hidden">{creditPct}%</span>
        <Timer className="h-3 w-3" style={{ color: toneFor(minutePct) }} />
        <span className="hidden lg:inline font-mono tabular-nums">
          {credits.sandboxMinutes.toFixed(0)}
          {credits.sandboxMinutesLimit ? `/${credits.sandboxMinutesLimit}m` : 'm'}
        </span>
      </button>

      {open && (
        <>
          <button type="button" aria-label="Cerrar créditos" className="fixed inset-0 z-[85] cursor-default" onClick={() => setOpen(false)} />
          <div className="animate-float-in absolute right-0 top-full z-[90] mt-2 w-[min(92vw,330px)] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-4 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-semibold">Créditos del agente</p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">Plan {plan} · medición real de tokens y sandbox.</p>
              </div>
              <button onClick={() => setOpen(false)} className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-inset)]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <Meter label="Créditos / tokens" used={tokenCredits} limit={credits.creditsLimit} percent={creditPct} color={toneFor(creditPct)} />
              <Meter
                label="Minutos sandbox"
                used={Math.round(credits.sandboxMinutes * 10) / 10}
                limit={credits.sandboxMinutesLimit}
                percent={minutePct}
                color={toneFor(minutePct)}
                suffix="min"
              />
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg-inset)] p-3 text-[11px]">
                <div>
                  <p className="text-[var(--text-muted)]">Entrada</p>
                  <p className="font-mono font-semibold">{formatCompact(credits.tokensIn)}</p>
                </div>
                <div>
                  <p className="text-[var(--text-muted)]">Salida</p>
                  <p className="font-mono font-semibold">{formatCompact(credits.tokensOut)}</p>
                </div>
              </div>
              <p className="text-[10.5px] leading-relaxed text-[var(--text-muted)]">
                Los créditos del constructor se miden en Neon y son separados de los mensajes del chat. Los límites Pro/Ultra
                pueden ajustarse desde el panel /admin.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Meter({ label, used, limit, percent, color, suffix }: { label: string; used: number; limit: number | null; percent: number; color: string; suffix?: string }) {
  return (
    <div>
      <div className="flex justify-between text-[11px]">
        <span className="font-medium text-[var(--text-secondary)]">{label}</span>
        <span className="font-mono text-[var(--text-primary)]">
          {formatCompact(used)}
          {limit ? ` / ${formatCompact(limit)}${suffix ? ` ${suffix}` : ''}` : suffix ? ` ${suffix}` : ' ilimitado'}
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--bg-inset)]">
        <div className="h-full rounded-full" style={{ width: `${Math.max(3, percent)}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}
