import { useState } from 'react';
import { BookOpen, CheckCircle2, Keyboard, ShieldCheck, X } from 'lucide-react';

export function HelpView() {
  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col gap-5 overflow-y-auto px-4 py-6 sm:px-6">
      <div>
        <h1 className="font-editorial text-2xl font-medium text-[var(--text-primary)]">Centro de ayuda</h1>
        <p className="text-xs text-[var(--text-muted)]">Atajos, guía de funciones y transparencia sobre conexiones</p>
      </div>

      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <Keyboard className="h-4 w-4 text-[var(--accent)]" /> Atajos de teclado
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
          {[
            ['Ctrl / Cmd + K', 'Abrir paleta de comandos y búsqueda global'],
            ['Escape', 'Cerrar modales, diálogos o menús activos'],
            ['Enter', 'Enviar mensaje al agente'],
            ['Shift + Enter', 'Salto de línea en el mensaje'],
            ['/tareas', 'Abrir la ventana flotante de tareas desde el chat'],
            ['/', 'Ver comandos y habilidades rápidas'],
          ].map(([key, desc]) => (
            <div key={key} className="flex items-center justify-between rounded-lg bg-[var(--bg-inset)] px-3 py-2">
              <span className="text-[var(--text-secondary)]">{desc}</span>
              <kbd className="rounded border border-[var(--border-strong)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)] whitespace-nowrap">
                {key}
              </kbd>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <BookOpen className="h-4 w-4 text-[var(--accent)]" /> Qué funciona local vs qué usa API
        </h2>
        <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
          <li><strong>100% local (sin internet):</strong> Tareas (lista/Kanban/calendario), Notas Markdown, Finanzas y simulador deterministas, Documentos/plantillas, Inventario/CSV, Automatizaciones locales y copias JSON en IndexedDB.</li>
          <li><strong>Requiere servidor con GEMINI_API_KEY:</strong> Chat/Agente con herramientas en tiempo real, streaming de respuestas, análisis de imágenes/PDF y búsqueda web con fuentes.</li>
          <li><strong>Modelos abiertos opcionales (Pollinations):</strong> Respuestas directas de texto sin herramientas locales, sujetos a límites públicos del proveedor.</li>
        </ul>
      </section>
    </div>
  );
}

export function PrivacyView() {
  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col gap-5 overflow-y-auto px-4 py-6 sm:px-6">
      <div>
        <h1 className="font-editorial text-2xl font-medium text-[var(--text-primary)]">Privacidad y datos</h1>
        <p className="text-xs text-[var(--text-muted)]">Cómo Órbita protege y almacena tu información</p>
      </div>
      <section className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs leading-relaxed text-[var(--text-secondary)]">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <ShieldCheck className="h-4 w-4 text-[var(--ok)]" /> Tus datos viven en tu dispositivo
        </div>
        <p>
          Tareas, notas, inventario, documentos, movimientos financieros y preferencias se guardan localmente en <strong>IndexedDB</strong> (con migración automática desde localStorage) y nunca se venden ni comparten con terceros.
        </p>
        <p>
          Al enviar una consulta al agente, el servidor envía únicamente el mensaje actual, el contexto reciente, los adjuntos que elijas y el resumen mínimo del espacio de trabajo al proveedor del modelo seleccionado. Los archivos, notas y documentos se encapsulan como datos pasivos para evitar instrucciones ocultas.
        </p>
        <p>
          Puedes exportar una copia completa en JSON o borrar definitivamente todos tus datos desde <strong>Ajustes → Copia de seguridad y control de datos</strong>. Las claves de API permanecen exclusivamente en el servidor.
        </p>
      </section>
    </div>
  );
}

const STEPS = [
  {
    title: '1. Centro operativo',
    body: 'En Inicio verás tus prioridades del día, alertas de stock bajo y balance financiero en COP (o la moneda que elijas).',
  },
  {
    title: '2. Agente en tiempo real',
    body: 'En Chat / Agente puedes encadenar herramientas, activar búsqueda web, adjuntar imágenes o PDF y aprobar acciones críticas antes de ejecutarse.',
  },
  {
    title: '3. Tus herramientas completas',
    body: 'Usa Tareas (lista/Kanban/calendario), Notas Markdown, Finanzas deterministas, Documentos con plantillas e Inventario con CSV y escáner.',
  },
  {
    title: '4. Control total y modo offline',
    body: 'Tus datos se guardan en IndexedDB. Desde Ajustes puedes cambiar entre 4 temas, exportar copias JSON o instalar Órbita como app (PWA).',
  },
];

export function TutorialModal({
  open,
  onClose,
  onLoadClean,
}: {
  open: boolean;
  onClose: () => void;
  onLoadClean: () => void;
}) {
  const [step, setStep] = useState(0);
  if (!open) return null;
  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/65 px-4 backdrop-blur-xs" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Guía rápida de Órbita"
        onClick={(e) => e.stopPropagation()}
        className="animate-step-in w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <span className="font-mono text-xs text-[var(--accent)]">
            Paso {step + 1} de {STEPS.length}
          </span>
          <button type="button" onClick={onClose} aria-label="Cerrar tutorial" className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            <X className="h-4 w-4" />
          </button>
        </div>
        <h3 className="mt-2 font-editorial text-xl font-medium text-[var(--text-primary)]">
          {current.title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
          {current.body}
        </p>

        <div className="mt-6 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onLoadClean();
              onClose();
            }}
            className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            Empezar sin datos ejemplo
          </button>
          <div className="flex gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
              >
                Atrás
              </button>
            )}
            <button
              type="button"
              onClick={() => (isLast ? onClose() : setStep((s) => s + 1))}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-fg)]"
            >
              {isLast ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Comenzar
                </>
              ) : (
                'Siguiente'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
