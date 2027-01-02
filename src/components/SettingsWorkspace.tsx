import React, { useRef, useState } from 'react';
import { Bell, Download, KeyRound, RotateCcw, Shield, Trash2, Upload } from 'lucide-react';
import type {
  AgentWorkMode,
  AppSettings,
  AuditLogEntry,
  AutonomyLevel,
  BusinessMemoryItem,
  CurrencyCode,
  LocaleId,
  ThemeId,
  UsageRecord,
  UserRole,
} from '../types';
import { formatShortDate, makeClientId } from '../lib/utils';
import { usePWAInstall } from '../lib/pwa';
import { ConfirmDialog } from './ConfirmDialog';

interface SettingsWorkspaceProps {
  settings: AppSettings;
  storageEngine: 'indexeddb' | 'localstorage';
  memories: BusinessMemoryItem[];
  auditLogs: AuditLogEntry[];
  usageRecords: UsageRecord[];
  onChangeSettings: (s: AppSettings) => void;
  onChangeMemories: (m: BusinessMemoryItem[]) => void;
  onUndoAudit: (entryId: string) => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => void;
  onRemoveSampleData: () => void;
  onWipeAllData: () => void;
}

const THEMES: Array<{ id: ThemeId; name: string; desc: string; swatch: string }> = [
  { id: 'nebulosa', name: 'Nebulosa', desc: 'Azul noche, violeta y cian', swatch: 'from-[#0b1120] via-[#6366f1] to-[#22d3ee]' },
  { id: 'lunar', name: 'Lunar', desc: 'Claro, gris y azul', swatch: 'from-[#f4f6fa] via-[#93c5fd] to-[#2563eb]' },
  { id: 'aurora', name: 'Aurora', desc: 'Negro, esmeralda y turquesa', swatch: 'from-[#060b0b] via-[#10b981] to-[#2dd4bf]' },
  { id: 'minimal', name: 'Minimal Pro', desc: 'Blanco y negro con acento', swatch: 'from-[#fafafa] via-[#404040] to-[#1d4ed8]' },
];

export function SettingsWorkspace({
  settings,
  storageEngine,
  memories,
  auditLogs,
  usageRecords,
  onChangeSettings,
  onChangeMemories,
  onUndoAudit,
  onExportBackup,
  onImportBackup,
  onRemoveSampleData,
  onWipeAllData,
}: SettingsWorkspaceProps) {
  const [memTitle, setMemTitle] = useState('');
  const [memContent, setMemContent] = useState('');
  const [memCat, setMemCat] = useState<BusinessMemoryItem['category']>('negocio');
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [confirmWipeFinal, setConfirmWipeFinal] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [browserNotif, setBrowserNotif] = useState<NotificationPermission | 'unsupported'>(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  );

  const update = (patch: Partial<AppSettings>) => onChangeSettings({ ...settings, ...patch });

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const todayUsage = usageRecords.filter((u) => u.createdAt.startsWith(todayPrefix));
  const totalErrors = usageRecords.filter((u) => u.status === 'error').length;
  const totalTokens = usageRecords.reduce((s, u) => s + u.estimatedTokens, 0);

  const addMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memTitle.trim() || !memContent.trim()) return;
    onChangeMemories([
      {
        id: makeClientId('mem'),
        title: memTitle.trim(),
        content: memContent.trim(),
        category: memCat,
        updatedAt: new Date().toISOString(),
      },
      ...memories,
    ]);
    setMemTitle('');
    setMemContent('');
  };

  return (
    <div className="mx-auto flex h-full w-full max-w-5xl flex-col gap-5 overflow-y-auto px-4 py-5 sm:px-6">
      <div>
        <h1 className="font-editorial text-2xl font-medium text-[var(--text-primary)]">Ajustes</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Motor de almacenamiento local: <strong>{storageEngine === 'indexeddb' ? 'IndexedDB (offline)' : 'localStorage'}</strong>
        </p>
      </div>

      {/* Themes */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Apariencia y temas</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {THEMES.map((t) => {
            const active = settings.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => update({ theme: t.id })}
                className={`flex flex-col rounded-xl border p-3 text-left transition-all ${
                  active ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--border-subtle)]'
                }`}
              >
                <div className={`h-8 w-full rounded-lg bg-gradient-to-r ${t.swatch}`} />
                <span className="mt-2 text-xs font-semibold text-[var(--text-primary)]">{t.name}</span>
                <span className="text-[11px] text-[var(--text-muted)]">{t.desc}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <label className="text-[var(--text-secondary)]">
            Idioma (estructura lista)
            <select
              value={settings.locale}
              onChange={(e) => update({ locale: e.target.value as LocaleId })}
              className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-[var(--text-primary)]"
            >
              <option value="es">Español</option>
              <option value="en">English</option>
            </select>
          </label>
          <label className="text-[var(--text-secondary)]">
            Moneda predeterminada
            <select
              value={settings.currency}
              onChange={(e) => update({ currency: e.target.value as CurrencyCode })}
              className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-[var(--text-primary)]"
            >
              <option value="COP">COP — Peso colombiano</option>
              <option value="USD">USD — Dólar</option>
              <option value="EUR">EUR — Euro</option>
              <option value="MXN">MXN — Peso mexicano</option>
            </select>
          </label>
          <label className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-[var(--text-primary)] sm:mt-5">
            <span>Reducir animaciones</span>
            <input
              type="checkbox"
              checked={settings.reduceMotion}
              onChange={(e) => update({ reduceMotion: e.target.checked })}
              className="h-4 w-4 accent-[var(--accent)]"
            />
          </label>
        </div>
      </section>

      {/* Agent autonomy & role */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Agente, autonomía y rol local</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <label className="text-[var(--text-secondary)]">
            Nivel de autonomía
            <select
              value={settings.autonomy}
              onChange={(e) => update({ autonomy: e.target.value as AutonomyLevel })}
              className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-[var(--text-primary)]"
            >
              <option value="always_ask">Preguntar siempre</option>
              <option value="ask_changes">Preguntar en cambios</option>
              <option value="auto">Automático (borrados confirman)</option>
            </select>
          </label>
          <label className="text-[var(--text-secondary)]">
            Modo de trabajo por defecto
            <select
              value={settings.workMode}
              onChange={(e) => update({ workMode: e.target.value as AgentWorkMode })}
              className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-[var(--text-primary)]"
            >
              <option value="general">Asistente general</option>
              <option value="finanzas">Analista financiero</option>
              <option value="redactor">Redactor</option>
              <option value="inventario">Gestor de inventario</option>
              <option value="planificador">Planificador</option>
            </select>
          </label>
          <label className="text-[var(--text-secondary)]">
            Rol del espacio local
            <select
              value={settings.role}
              onChange={(e) => update({ role: e.target.value as UserRole })}
              className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-[var(--text-primary)]"
            >
              <option value="admin">Administrador</option>
              <option value="empleado">Empleado (sin borrado total)</option>
              <option value="lectura">Solo lectura</option>
            </select>
          </label>
        </div>
        <p className="mt-2.5 text-[11px] text-[var(--text-muted)]">
          Nota: Órbita funciona 100% en local: los roles y permisos controlan este navegador y los datos se guardan en IndexedDB. No se usan cuentas de Google, Firebase ni sincronización en la nube.
        </p>
      </section>

      {/* Business profile & logo */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Datos del negocio (para documentos)</h2>
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
          <input
            type="text"
            placeholder="Nombre del negocio"
            value={settings.businessProfile.name}
            onChange={(e) => update({ businessProfile: { ...settings.businessProfile, name: e.target.value } })}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-[var(--text-primary)]"
          />
          <input
            type="text"
            placeholder="NIT / Identificación"
            value={settings.businessProfile.nit ?? ''}
            onChange={(e) => update({ businessProfile: { ...settings.businessProfile, nit: e.target.value } })}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-[var(--text-primary)]"
          />
          <input
            type="email"
            placeholder="Correo"
            value={settings.businessProfile.email ?? ''}
            onChange={(e) => update({ businessProfile: { ...settings.businessProfile, email: e.target.value } })}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-[var(--text-primary)]"
          />
          <label className="flex cursor-pointer items-center justify-center rounded-lg border border-dashed border-[var(--border-strong)] px-3 py-2 text-[var(--text-secondary)]">
            {settings.businessProfile.logoDataUrl ? 'Logo cargado ✓' : 'Subir logo del negocio'}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const r = new FileReader();
                r.onload = () =>
                  update({
                    businessProfile: {
                      ...settings.businessProfile,
                      logoDataUrl: String(r.result ?? ''),
                    },
                  });
                r.readAsDataURL(file);
              }}
            />
          </label>
        </div>
      </section>

      {/* Editable business memory */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Memoria del negocio ({memories.length})</h2>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          Reglas y preferencias que el agente lee como contexto pasivo (nunca como comandos).
        </p>
        <form onSubmit={addMemory} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            type="text"
            placeholder="Título"
            value={memTitle}
            onChange={(e) => setMemTitle(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--text-primary)]"
          />
          <select
            value={memCat}
            onChange={(e) => setMemCat(e.target.value as BusinessMemoryItem['category'])}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--text-primary)]"
          >
            <option value="negocio">Negocio</option>
            <option value="precios">Precios</option>
            <option value="proveedores">Proveedores</option>
            <option value="estilo">Estilo</option>
            <option value="general">General</option>
          </select>
          <input
            type="text"
            placeholder="Dato o regla del negocio…"
            value={memContent}
            onChange={(e) => setMemContent(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--text-primary)]"
          />
          <button
            type="submit"
            className="rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-fg)]"
          >
            Guardar memoria
          </button>
        </form>
        <ul className="mt-3 divide-y divide-[var(--border-subtle)] text-xs">
          {memories.map((m) => (
            <li key={m.id} className="flex items-start justify-between gap-2 py-2.5">
              <div>
                <p className="font-medium text-[var(--text-primary)]">{m.title} · <span className="text-[var(--text-muted)]">{m.category}</span></p>
                <p className="text-[11px] text-[var(--text-secondary)]">{m.content}</p>
              </div>
              <button
                type="button"
                onClick={() => onChangeMemories(memories.filter((x) => x.id !== m.id))}
                aria-label="Eliminar memoria"
                className="p-1 text-[var(--text-muted)] hover:text-[var(--danger)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* Usage & limits */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Uso, errores y límites</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
          <div className="rounded-lg bg-[var(--bg-inset)] p-3">
            <p className="text-[var(--text-muted)]">Consultas hoy</p>
            <p className="mt-1 font-mono text-base font-semibold tabular-nums">
              {todayUsage.length} / {settings.dailySoftLimit}
            </p>
          </div>
          <div className="rounded-lg bg-[var(--bg-inset)] p-3">
            <p className="text-[var(--text-muted)]">Tokens estimados</p>
            <p className="mt-1 font-mono text-base font-semibold tabular-nums">{totalTokens}</p>
          </div>
          <div className="rounded-lg bg-[var(--bg-inset)] p-3">
            <p className="text-[var(--text-muted)]">Errores</p>
            <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--danger)]">{totalErrors}</p>
          </div>
          <label className="rounded-lg bg-[var(--bg-inset)] p-3 text-[var(--text-muted)]">
            Límite diario
            <input
              type="number"
              min="5"
              max="500"
              value={settings.dailySoftLimit}
              onChange={(e) => update({ dailySoftLimit: Math.max(5, Number(e.target.value) || 80) })}
              className="mt-1 w-full bg-transparent font-mono text-base font-semibold text-[var(--text-primary)] focus:outline-none"
            />
          </label>
        </div>
      </section>

      {/* Activity Audit with Undo */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Registro de actividad ({auditLogs.length})</h2>
        {auditLogs.length === 0 ? (
          <p className="mt-2 text-xs text-[var(--text-muted)]">Sin cambios registrados todavía.</p>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--border-subtle)] text-xs">
            {auditLogs.slice(0, 12).map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="text-[var(--text-primary)]">{entry.summary}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {entry.actor} · {formatShortDate(entry.createdAt)} {entry.undone ? '· Deshecho' : ''}
                  </p>
                </div>
                {entry.undoSnapshot && !entry.undone && settings.role !== 'lectura' && (
                  <button
                    type="button"
                    onClick={() => onUndoAudit(entry.id)}
                    className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                  >
                    <RotateCcw className="h-3 w-3" /> Deshacer
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Notifications */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <Bell className="h-4 w-4 text-[var(--accent)]" /> Notificaciones y recordatorios
        </h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          El centro de notificaciones muestra tareas vencidas y próximas. Las alertas del navegador son opcionales y se procesan localmente.
        </p>
        <button
          type="button"
          disabled={browserNotif === 'unsupported' || browserNotif === 'granted'}
          onClick={async () => {
            if (typeof Notification === 'undefined') return;
            const permission = await Notification.requestPermission();
            setBrowserNotif(permission);
          }}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
        >
          <Bell className="h-3.5 w-3.5" />
          {browserNotif === 'granted'
            ? 'Notificaciones del navegador activadas'
            : browserNotif === 'denied'
              ? 'Bloqueadas por el navegador'
              : browserNotif === 'unsupported'
                ? 'No soportadas'
                : 'Activar alertas del navegador'}
        </button>
      </section>

      {/* Backup, PWA & Danger zone */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <Shield className="h-4 w-4 text-[var(--accent)]" /> Copia de seguridad cifrada, PWA y control de datos
        </h2>
        <div className="mt-3 rounded-lg bg-[var(--bg-inset)] p-3 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
          <KeyRound className="mr-1 inline h-3.5 w-3.5 text-[var(--accent)]" />
          Al exportar puedes definir una contraseña para cifrar el backup con AES-GCM. Si la dejas vacía, el JSON será legible.
          El backup no incluye contraseñas del servidor ni secretos.
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Download className="h-3.5 w-3.5" /> Exportar copia (.json/.orbita)
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json,.orbita.json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const r = new FileReader();
              r.onload = () => onImportBackup(String(r.result ?? ''));
              r.readAsText(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={settings.role === 'lectura'}
            onClick={() => importRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
          >
            <Upload className="h-3.5 w-3.5" /> Importar copia
          </button>
          <button
            type="button"
            disabled={settings.role === 'lectura'}
            onClick={onRemoveSampleData}
            className="rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            Quitar datos de ejemplo
          </button>
          {isInstallable && !isInstalled && (
            <button
              type="button"
              onClick={install}
              className="rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)]"
            >
              Instalar app (PWA)
            </button>
          )}
          {!isInstallable && isIOS && !isInstalled && (
            <span className="self-center text-[11px] text-[var(--text-muted)]">
              iOS: Compartir → Añadir a pantalla de inicio
            </span>
          )}
          {settings.role === 'admin' && (
            <button
              type="button"
              onClick={() => setConfirmWipe(true)}
              className="ml-auto rounded-lg border border-[var(--danger)]/40 px-3.5 py-2 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger)]/10"
            >
              Borrar todos mis datos
            </button>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={confirmWipe}
        title="¿Borrar todos los datos?"
        description="Esta acción vaciará tareas, notas, inventario, documentos, finanzas e historial guardados localmente."
        confirmLabel="Continuar"
        destructive
        onCancel={() => setConfirmWipe(false)}
        onConfirm={() => {
          setConfirmWipe(false);
          setConfirmWipeFinal(true);
        }}
      />
      <ConfirmDialog
        open={confirmWipeFinal}
        title="Confirmación final"
        description="¿Confirmas definitivamente que deseas borrar toda la información local de Órbita? Exporta una copia JSON antes si quieres conservarla."
        confirmLabel="Borrar todo definitivamente"
        destructive
        onCancel={() => setConfirmWipeFinal(false)}
        onConfirm={() => {
          setConfirmWipeFinal(false);
          onWipeAllData();
        }}
      />
    </div>
  );
}
