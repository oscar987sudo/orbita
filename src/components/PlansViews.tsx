import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  CreditCard,
  FolderOpen,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { PaymentRecord, PlanId, ServerUsageSnapshot } from '../types';

function formatCop(amount: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(amount);
}

interface PlanCardDef {
  id: PlanId;
  name: string;
  tagline: string;
  priceCop: number;
  recommended?: boolean;
  cta: string;
  features: string[];
}

const PLAN_CARDS: PlanCardDef[] = [
  {
    id: 'gratis',
    name: 'Gratis',
    tagline: 'Para explorar Órbita y organizar tus ideas diarias.',
    priceCop: 0,
    cta: 'Plan actual inicial',
    features: [
      '30 solicitudes mensuales con Gemini 3.5 Flash-Lite',
      'Hasta 3 carpetas y subcarpetas',
      'Chat de ayuda y agente de código con streaming',
      'Vista previa aislada de HTML/CSS/JS y descarga ZIP',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Para creadores, estudiantes y negocios en crecimiento.',
    priceCop: 59900,
    recommended: true,
    cta: 'Solicitar Pro (modo prueba)',
    features: [
      '400 solicitudes mensuales con Gemini 3.8 Flash',
      'Modelos premium GLM 5.3 y GLM 5.3 Flash con contexto de 1M',
      'Carpetas y subcarpetas ilimitadas',
      'Búsqueda web con fuentes citadas',
      'Historial de versiones y comparación (diff) de código',
      'Archivos adjuntos hasta 4 MB',
    ],
  },
  {
    id: 'ultra',
    name: 'Ultra',
    tagline: 'Máxima capacidad para equipos técnicos y análisis profundo.',
    priceCop: 149900,
    cta: 'Solicitar Ultra (modo prueba)',
    features: [
      '800 solicitudes con Gemini 3.8 Flash al mes',
      '150 solicitudes con Gemini 4 Carbon (razonamiento profundo)',
      'GLM 5.3 y GLM 5.3 Flash incluidos (contexto de 1M)',
      'Dictado por voz y lectura en voz alta',
      'Archivos más grandes (hasta 10 MB)',
      'Todo lo incluido en Pro',
    ],
  },
];

const COMPARISON_ROWS: Array<{ label: string; gratis: string; pro: string; ultra: string }> = [
  { label: 'Precio mensual (COP)', gratis: '$0', pro: '$59.900', ultra: '$149.900' },
  { label: 'Gemini 3.5 Flash-Lite', gratis: '30 / mes', pro: 'Opcional', ultra: 'Opcional' },
  { label: 'Gemini 3.8 Flash', gratis: '—', pro: '400 / mes', ultra: '800 / mes' },
  { label: 'Gemini 4 Carbon', gratis: '—', pro: '—', ultra: '150 / mes' },
  { label: 'GLM 5.3 / GLM 5.3 Flash', gratis: '—', pro: 'Incluidos', ultra: 'Incluidos' },
  { label: 'Carpetas y subcarpetas', gratis: 'Hasta 3', pro: 'Ilimitadas', ultra: 'Ilimitadas' },
  { label: 'Búsqueda web con fuentes', gratis: '—', pro: 'Incluida', ultra: 'Incluida' },
  { label: 'Versiones y diff de código', gratis: '—', pro: 'Incluido', ultra: 'Incluido' },
  { label: 'Dictado y lectura en voz', gratis: '—', pro: '—', ultra: 'Incluido' },
  { label: 'Tamaño máximo por archivo', gratis: '0,5 MB', pro: '4 MB', ultra: '10 MB' },
  { label: 'Pasos máximos por tarea', gratis: '4', pro: '6', ultra: '8' },
];

const FAQS = [
  {
    q: '¿Qué pasa si llego al 100% de mis solicitudes?',
    a: 'Te avisamos al llegar al 80% y bloqueamos nuevas consultas de IA al 100%, pero tus carpetas, archivos de código, prompts y chats guardados siguen 100% accesibles.',
  },
  {
    q: '¿Los pagos ya son reales?',
    a: 'No. Por seguridad, la facturación está en modo de pruebas (sandbox) hasta que elijas una pasarela para Colombia (Wompi, PayU, Mercado Pago o ePayco) y se conecte el webhook con firma verificada en el servidor.',
  },
  {
    q: '¿Puedo cambiar mi propio plan desde el navegador?',
    a: 'No. El plan y los contadores de consumo se controlan únicamente en el servidor y solo se actualizan cuando un pago es confirmado por webhook.',
  },
  {
    q: '¿Los precios incluyen los costos de la pasarela?',
    a: 'Los valores mostrados son en pesos colombianos (COP). Las comisiones oficiales de Wompi, PayU, Mercado Pago y ePayco se liquidan según el convenio que selecciones.',
  },
  {
    q: '¿Los modelos GLM 5.3 siguen disponibles en el plan Gratis?',
    a: 'GLM 5.3 (vía OpenRouter) y GLM 5.3 Flash (vía Pollinations) ahora son modelos premium de Órbita: están incluidos en los planes Pro y Ultra. En el plan Gratis puedes seguir usando Nemotron, DeepSeek, Qwen y Gemini 3.5 Flash-Lite sin consumir cuota. Si tenías GLM seleccionado y tu plan es Gratis, la app te cambia automáticamente a una alternativa gratuita.',
  },
];

interface PricingViewProps {
  currentPlan: PlanId;
  onRequestSandboxUpgrade: (planId: 'pro' | 'ultra', gateway: 'sandbox' | 'wompi' | 'payu' | 'mercadopago' | 'epayco') => Promise<void>;
  onGoToMyPlan: () => void;
}

export function PricingView({ currentPlan, onRequestSandboxUpgrade, onGoToMyPlan }: PricingViewProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [busyPlan, setBusyPlan] = useState<PlanId | null>(null);
  const [selectedGateway, setSelectedGateway] = useState<'wompi' | 'payu' | 'mercadopago' | 'epayco' | 'sandbox'>('wompi');

  const handleUpgrade = async (planId: 'pro' | 'ultra') => {
    setBusyPlan(planId);
    try {
      await onRequestSandboxUpgrade(planId, selectedGateway);
    } finally {
      setBusyPlan(null);
    }
  };

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col gap-8 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-medium" style={{ color: 'var(--text-primary)' }}>
            Planes y precios
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm" style={{ color: 'var(--text-secondary)' }}>
            Valores mensuales en pesos colombianos (COP). El consumo se cuenta en el servidor y nunca bloquea el acceso a tus datos guardados.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToMyPlan}
          className="press-pop rounded-xl border px-3.5 py-2 text-xs font-semibold hover:bg-[var(--bg-hover)]"
          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
        >
          Ver mi plan y consumo
        </button>
      </div>

      {/* Honest sandbox notice */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs"
        style={{
          borderColor: 'var(--warn)',
          backgroundColor: 'var(--bg-surface)',
          color: 'var(--text-secondary)',
        }}
      >
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--warn)' }} />
          <div>
            <strong style={{ color: 'var(--text-primary)' }}>Modo de pruebas activo (sin cobros reales):</strong>{' '}
            al elegir un plan se registra una intención <em>pendiente</em> para pruebas. Ningún plan se activa sin confirmación por webhook firmado.
          </div>
        </div>
        <select
          aria-label="Pasarela preferida"
          value={selectedGateway}
          onChange={(e) => setSelectedGateway(e.target.value as typeof selectedGateway)}
          className="rounded-lg border px-2.5 py-1.5 text-xs"
          style={{
            backgroundColor: 'var(--bg-inset)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <option value="wompi">Wompi (2,65% + $700 + IVA)</option>
          <option value="payu">PayU Latam (3,29% + $300 + IVA)</option>
          <option value="mercadopago">Mercado Pago (3,29% + $800 + IVA)</option>
          <option value="epayco">ePayco (2,64% + $690 + IVA Davi)</option>
          <option value="sandbox">Solo referencia de prueba</option>
        </select>
      </div>

      {/* 3 Plan Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {PLAN_CARDS.map((plan) => {
          const isCurrent = currentPlan === plan.id;
          return (
            <div
              key={plan.id}
              className="relative flex flex-col rounded-2xl border p-6"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: plan.recommended ? 'var(--accent)' : 'var(--border-subtle)',
                boxShadow: plan.recommended ? '0 0 0 1px var(--accent)' : undefined,
              }}
            >
              {plan.recommended && (
                <div
                  className="mb-3 inline-flex w-fit items-center gap-1 rounded-md px-2.5 py-0.5 text-[11px] font-semibold"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  <Sparkles className="h-3 w-3" />
                  Recomendado
                </div>
              )}

              <h2 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                {plan.name}
              </h2>
              <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                {plan.tagline}
              </p>

              <div className="mt-5 flex items-baseline gap-1">
                <span className="font-editorial text-3xl font-medium" style={{ color: 'var(--text-primary)' }}>
                  {formatCop(plan.priceCop)}
                </span>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  / mes
                </span>
              </div>

              <ul className="mt-5 flex-1 space-y-2.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ok)' }} />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                disabled={isCurrent || plan.id === 'gratis' || busyPlan !== null}
                onClick={() => {
                  if (plan.id === 'pro' || plan.id === 'ultra') {
                    void handleUpgrade(plan.id);
                  }
                }}
                className="press-pop mt-6 w-full rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-60"
                style={
                  plan.recommended && !isCurrent
                    ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }
                    : {
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-strong)',
                      }
                }
              >
                {isCurrent
                  ? 'Tu plan actual'
                  : busyPlan === plan.id
                    ? 'Registrando solicitud…'
                    : plan.cta}
              </button>
            </div>
          );
        })}
      </div>

      {/* Comparison Table */}
      <div
        className="overflow-x-auto rounded-2xl border"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <table className="w-full border-collapse text-left text-xs">
          <thead style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}>
            <tr>
              <th className="px-4 py-3 font-semibold">Característica</th>
              <th className="px-4 py-3 font-semibold">Gratis</th>
              <th className="px-4 py-3 font-semibold" style={{ color: 'var(--accent)' }}>Pro</th>
              <th className="px-4 py-3 font-semibold">Ultra</th>
            </tr>
          </thead>
          <tbody style={{ color: 'var(--text-secondary)' }}>
            {COMPARISON_ROWS.map((row) => (
              <tr
                key={row.label}
                className="border-t"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <td className="px-4 py-2.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                  {row.label}
                </td>
                <td className="px-4 py-2.5">{row.gratis}</td>
                <td className="px-4 py-2.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                  {row.pro}
                </td>
                <td className="px-4 py-2.5">{row.ultra}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* FAQ */}
      <div className="space-y-2.5 pb-6">
        <h2 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
          Preguntas frecuentes
        </h2>
        {FAQS.map((item, idx) => {
          const isOpen = openFaq === idx;
          return (
            <div
              key={item.q}
              className="rounded-xl border"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => setOpenFaq(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-medium"
                style={{ color: 'var(--text-primary)' }}
              >
                <span>{item.q}</span>
                {isOpen ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
              </button>
              {isOpen && (
                <p className="border-t px-4 py-3 text-xs leading-relaxed" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  {item.a}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface MyPlanViewProps {
  usage: ServerUsageSnapshot | null;
  foldersCount: number;
  payments: PaymentRecord[];
  onGoToPricing: () => void;
  cloudSyncStatus?: 'idle' | 'syncing' | 'synced' | 'error';
}

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const barColor = pct >= 100 ? 'var(--danger)' : pct >= 80 ? 'var(--warn)' : 'var(--accent)';
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
        <span className="font-mono font-medium" style={{ color: 'var(--text-primary)' }}>
          {used} / {limit} ({pct}%)
        </span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-inset)' }}>
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${pct}%`, backgroundColor: barColor }}
        />
      </div>
    </div>
  );
}

export function MyPlanView({
  usage,
  foldersCount,
  payments,
  onGoToPricing,
}: MyPlanViewProps) {
  const planName =
    usage?.planId === 'ultra' ? 'Ultra' : usage?.planId === 'pro' ? 'Pro' : 'Gratis';

  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col gap-6 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-editorial text-2xl font-medium" style={{ color: 'var(--text-primary)' }}>
            <CreditCard className="h-6 w-6" style={{ color: 'var(--accent)' }} />
            Mi plan
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Resumen sincronizado desde el servidor. No es posible alterar el plan ni las cuotas desde el navegador.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToPricing}
          className="press-pop rounded-xl px-4 py-2 text-xs font-semibold"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
        >
          Ver planes y precios
        </button>
      </div>

      {usage?.warning80 && (
        <div
          className="flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs"
          style={{
            borderColor: usage.limitReached ? 'var(--danger)' : 'var(--warn)',
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-primary)',
          }}
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: usage.limitReached ? 'var(--danger)' : 'var(--warn)' }}
          />
          <div>
            {usage.limitReached
              ? 'Has alcanzado el 100% de tus solicitudes de IA del mes. Tus carpetas, chats y datos locales siguen disponibles.'
              : 'Has superado el 80% de tu cuota mensual de IA. Considera cambiar a Pro o Ultra antes de llegar al límite.'}
          </div>
        </div>
      )}

      {/* Summary card */}
      <div
        className="grid grid-cols-1 gap-4 rounded-2xl border p-5 sm:grid-cols-3"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <div className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Plan actual
          </div>
          <div className="mt-1 text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
            {planName}
          </div>
          <div className="mt-0.5 text-xs capitalize" style={{ color: 'var(--ok)' }}>
            Estado: {usage?.status ?? 'activa'}
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Próxima renovación
          </div>
          <div className="mt-1 text-lg font-medium" style={{ color: 'var(--text-primary)' }}>
            {usage?.periodEnd
              ? new Date(usage.periodEnd).toLocaleDateString('es-CO', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })
              : '—'}
          </div>
          <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
            Ciclo mensual UTC
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Carpetas usadas
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-lg font-medium" style={{ color: 'var(--text-primary)' }}>
            <FolderOpen className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            {foldersCount} / {usage?.foldersLimit ?? '∞'}
          </div>
          <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
            Tokens mes: {((usage?.tokensIn ?? 0) + (usage?.tokensOut ?? 0)).toLocaleString('es-CO')}
          </div>
        </div>
      </div>

      {/* Usage meters */}
      <div
        className="space-y-4 rounded-2xl border p-5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
          Consumo verificado en el servidor
        </h2>
        {(usage?.flashLiteLimit ?? 30) > 0 && (
          <Meter
            label="Gemini 3.5 Flash-Lite"
            used={usage?.flashLiteUsed ?? 0}
            limit={usage?.flashLiteLimit ?? 30}
          />
        )}
        {(usage?.flashLimit ?? 0) > 0 && (
          <Meter
            label="Gemini 3.8 Flash"
            used={usage?.flashUsed ?? 0}
            limit={usage?.flashLimit ?? 0}
          />
        )}
        {(usage?.carbonLimit ?? 0) > 0 && (
          <Meter
            label="Gemini 4 Carbon"
            used={usage?.carbonUsed ?? 0}
            limit={usage?.carbonLimit ?? 0}
          />
        )}
        <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
          Costo estimado de IA en este ciclo: {formatCop(usage?.estimatedCostCop ?? 0)} ({usage?.estimatedCostUsd?.toFixed(4) ?? '0.0000'} USD aprox.).
        </p>
      </div>

      {/* Payment history */}
      <div
        className="overflow-hidden rounded-2xl border"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="border-b px-5 py-3 text-sm font-semibold" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}>
          Historial de pagos y solicitudes de prueba
        </div>
        {payments.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Aún no hay pagos ni solicitudes registradas.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
                <tr>
                  <th className="px-4 py-2.5">Referencia</th>
                  <th className="px-4 py-2.5">Plan</th>
                  <th className="px-4 py-2.5">Monto</th>
                  <th className="px-4 py-2.5">Pasarela</th>
                  <th className="px-4 py-2.5">Estado</th>
                  <th className="px-4 py-2.5">Fecha</th>
                </tr>
              </thead>
              <tbody style={{ color: 'var(--text-primary)' }}>
                {payments.map((pay) => (
                  <tr key={pay.id} className="border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    <td className="px-4 py-2.5 font-mono text-[11px]">{pay.reference}</td>
                    <td className="px-4 py-2.5 capitalize">{pay.planId}</td>
                    <td className="px-4 py-2.5 tabular-nums">{formatCop(pay.amountCop)}</td>
                    <td className="px-4 py-2.5 capitalize">{pay.gateway}</td>
                    <td className="px-4 py-2.5 capitalize">
                      <span
                        className="rounded-md px-2 py-0.5 text-[11px] font-medium"
                        style={{
                          backgroundColor: 'var(--bg-inset)',
                          color: pay.status === 'aprobado' ? 'var(--ok)' : pay.status === 'pendiente' ? 'var(--warn)' : 'var(--danger)',
                        }}
                      >
                        {pay.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5" style={{ color: 'var(--text-muted)' }}>
                      {new Date(pay.createdAt).toLocaleDateString('es-CO')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
