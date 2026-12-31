import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileText,
  History,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import type { BusinessProfile, DocumentFormat, GeneratedDocument } from '../types';
import { DOCUMENT_TEMPLATES } from '../lib/documentTemplates';
import {
  downloadDocument,
  downloadWordDocument,
  escapeHtmlBasic,
  formatShortDate,
  makeClientId,
  todayIso,
} from '../lib/utils';
import { MarkdownView } from './MarkdownView';
import { ConfirmDialog } from './ConfirmDialog';

interface DocumentsWorkspaceProps {
  documents: GeneratedDocument[];
  businessProfile: BusinessProfile;
  readOnly?: boolean;
  onChangeDocuments: (docs: GeneratedDocument[]) => void;
}

export function DocumentsWorkspace({
  documents,
  businessProfile,
  readOnly = false,
  onChangeDocuments,
}: DocumentsWorkspaceProps) {
  const [selectedId, setSelectedId] = useState<string | null>(documents[0]?.id ?? null);
  const [viewMode, setViewMode] = useState<'split' | 'preview' | 'edit'>('split');
  const [showTemplates, setShowTemplates] = useState(documents.length === 0);
  const [pendingDelete, setPendingDelete] = useState<GeneratedDocument | null>(null);

  const active = useMemo(
    () => documents.find((d) => d.id === selectedId) ?? documents[0] ?? null,
    [documents, selectedId]
  );

  const createFromTemplate = (templateId: string) => {
    if (readOnly) return;
    const tpl = DOCUMENT_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const now = new Date().toISOString();
    const content = tpl.buildContent(businessProfile, todayIso());
    const doc: GeneratedDocument = {
      id: makeClientId('doc'),
      title: tpl.name,
      format: 'markdown',
      category: tpl.category,
      template: tpl.id,
      content,
      versions: [{ id: makeClientId('ver'), content, savedAt: now, label: 'Creación inicial' }],
      createdAt: now,
      updatedAt: now,
      wordCount: content.split(/\s+/).filter(Boolean).length,
    };
    onChangeDocuments([doc, ...documents]);
    setSelectedId(doc.id);
    setShowTemplates(false);
  };

  const updateActiveContent = (nextContent: string) => {
    if (readOnly || !active) return;
    const now = new Date().toISOString();
    onChangeDocuments(
      documents.map((d) =>
        d.id === active.id
          ? {
              ...d,
              content: nextContent,
              wordCount: nextContent.split(/\s+/).filter(Boolean).length,
              updatedAt: now,
            }
          : d
      )
    );
  };

  const saveVersionSnapshot = () => {
    if (readOnly || !active) return;
    const ver = {
      id: makeClientId('ver'),
      content: active.content,
      savedAt: new Date().toISOString(),
      label: `Versión ${(active.versions?.length ?? 0) + 1}`,
    };
    onChangeDocuments(
      documents.map((d) =>
        d.id === active.id ? { ...d, versions: [ver, ...(d.versions ?? [])].slice(0, 15) } : d
      )
    );
  };

  const restoreVersion = (content: string) => {
    updateActiveContent(content);
  };

  const needsLegalNotice =
    active &&
    (active.template === 'contrato' ||
      active.template === 'factura_no_fiscal' ||
      /contrato|factura/i.test(active.category));

  const headerHtmlForWord = `<strong>${escapeHtmlBasic(businessProfile.name || 'Mi Negocio')}</strong>${
    businessProfile.nit ? ` · NIT: ${escapeHtmlBasic(businessProfile.nit)}` : ''
  }${businessProfile.email ? ` · ${escapeHtmlBasic(businessProfile.email)}` : ''}`;

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col gap-4 overflow-hidden px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl font-medium text-[var(--text-primary)]">Documentos</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Plantillas, vista previa editable, versiones y exportación PDF / Word / Markdown
          </p>
        </div>
        {!readOnly && (
          <button
            type="button"
            onClick={() => setShowTemplates((v) => !v)}
            className="press-pop inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)]"
          >
            <Plus className="h-4 w-4" />
            {showTemplates ? 'Ocultar plantillas' : 'Desde plantilla'}
          </button>
        )}
      </div>

      {showTemplates && !readOnly && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {DOCUMENT_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => createFromTemplate(tpl.id)}
              className="flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-left transition-colors hover:border-[var(--accent)]"
            >
              <span className="text-xs font-semibold text-[var(--text-primary)]">{tpl.name}</span>
              <span className="mt-1 text-[11px] text-[var(--text-muted)]">
                {tpl.requiresReviewNotice ? 'Requiere revisión legal' : tpl.category}
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[240px_1fr]">
        <aside className="flex min-h-0 flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
          <p className="px-2 pb-2 text-[11px] font-medium text-[var(--text-muted)]">
            Guardados ({documents.length})
          </p>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {documents.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-muted)]">Sin documentos aún.</p>
            ) : (
              documents.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setSelectedId(doc.id)}
                  className={`flex w-full flex-col rounded-lg border p-2.5 text-left ${
                    active?.id === doc.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-transparent hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                    {doc.title}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {doc.category} · {doc.wordCount} pal.
                  </span>
                </button>
              ))
            )}
          </div>
        </aside>

        <section className="flex min-h-0 flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          {!active ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center text-xs text-[var(--text-muted)]">
              <FileText className="mb-2 h-8 w-8 opacity-40" />
              Elige una plantilla o pide al agente crear un documento.
            </div>
          ) : (
            <>
              {needsLegalNotice && (
                <div className="mb-3 flex items-center gap-2 rounded-lg border border-[var(--warn)]/40 bg-[var(--warn)]/10 px-3 py-2 text-xs text-[var(--text-primary)]">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--warn)]" />
                  Aviso: los contratos y documentos fiscales son borradores y requieren revisión profesional antes de su uso oficial.
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <input
                  type="text"
                  disabled={readOnly}
                  aria-label="Título del documento"
                  value={active.title}
                  onChange={(e) =>
                    onChangeDocuments(
                      documents.map((d) => (d.id === active.id ? { ...d, title: e.target.value } : d))
                    )
                  }
                  className="min-w-[160px] flex-1 bg-transparent font-editorial text-lg font-medium text-[var(--text-primary)] focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex rounded-lg bg-[var(--bg-inset)] p-0.5 text-[11px]">
                    {(['split', 'edit', 'preview'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setViewMode(m)}
                        className={`rounded-md px-2 py-1 capitalize ${
                          viewMode === m ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {m === 'split' ? 'Dividido' : m === 'edit' ? 'Editar' : 'Vista'}
                      </button>
                    ))}
                  </div>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={saveVersionSnapshot}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <History className="h-3.5 w-3.5" />
                      Guardar versión
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => downloadDocument(active)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <Download className="h-3.5 w-3.5" /> .{active.format === 'markdown' ? 'md' : 'txt'}
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadWordDocument(active, headerHtmlForWord)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    Word
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)]"
                  >
                    <Printer className="h-3.5 w-3.5" /> PDF
                  </button>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => setPendingDelete(active)}
                      aria-label="Eliminar documento"
                      className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-muted)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div
                className={`mt-3 grid min-h-0 flex-1 gap-3 overflow-hidden ${
                  viewMode === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {(viewMode === 'split' || viewMode === 'edit') && (
                  <textarea
                    disabled={readOnly}
                    aria-label="Contenido del documento"
                    value={active.content}
                    onChange={(e) => updateActiveContent(e.target.value)}
                    className="h-full min-h-[240px] w-full resize-none rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                )}
                {(viewMode === 'split' || viewMode === 'preview') && (
                  <div
                    id="orbita-print-area"
                    className="h-full overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-5"
                  >
                    <div className="mb-4 flex items-center gap-3 border-b border-[var(--border-subtle)] pb-3">
                      {businessProfile.logoDataUrl && (
                        <img
                          src={businessProfile.logoDataUrl}
                          alt={businessProfile.name}
                          className="h-10 w-10 rounded-lg object-contain"
                        />
                      )}
                      <div className="text-xs">
                        <p className="font-semibold text-[var(--text-primary)]">{businessProfile.name || 'Mi Negocio'}</p>
                        <p className="text-[var(--text-muted)]">
                          {[businessProfile.nit, businessProfile.email, businessProfile.phone].filter(Boolean).join(' · ') || 'Configura datos del negocio en Ajustes'}
                        </p>
                      </div>
                    </div>
                    <MarkdownView content={active.content} compact />
                  </div>
                )}
              </div>

              {(active.versions?.length ?? 0) > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-[var(--text-muted)]">
                  <span>Versiones:</span>
                  {active.versions!.slice(0, 6).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => restoreVersion(v.content)}
                      className="rounded border border-[var(--border-subtle)] px-2 py-0.5 hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
                    >
                      {v.label} · {formatShortDate(v.savedAt)}
                    </button>
                  ))}
                  <span className="ml-auto">
                    Formato:{' '}
                    <select
                      aria-label="Formato de documento"
                      disabled={readOnly}
                      value={active.format}
                      onChange={(e) =>
                        onChangeDocuments(
                          documents.map((d) =>
                            d.id === active.id ? { ...d, format: e.target.value as DocumentFormat } : d
                          )
                        )
                      }
                      className="bg-transparent text-[var(--text-primary)]"
                    >
                      <option value="markdown">Markdown</option>
                      <option value="txt">Texto</option>
                    </select>
                  </span>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="¿Eliminar documento?"
        description={`Se eliminará "${pendingDelete?.title ?? ''}" y su historial de versiones.`}
        confirmLabel="Eliminar"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            onChangeDocuments(documents.filter((d) => d.id !== pendingDelete.id));
            if (selectedId === pendingDelete.id) setSelectedId(null);
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
