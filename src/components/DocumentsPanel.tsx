import React, { useEffect, useState } from 'react';
import { Check, Code2, Copy, Download, Eye, FileText, Trash2 } from 'lucide-react';
import type { GeneratedDocument } from '../types';
import { downloadDocument, formatShortDate } from '../lib/utils';
import { MarkdownView } from './MarkdownView';

interface DocumentsPanelProps {
  documents: GeneratedDocument[];
  onChangeDocuments: (docs: GeneratedDocument[]) => void;
}

export function DocumentsPanel({ documents, onChangeDocuments }: DocumentsPanelProps) {
  const [selectedId, setSelectedId] = useState<string | null>(documents[0]?.id ?? null);
  const [viewMode, setViewMode] = useState<'preview' | 'source'>('preview');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (documents.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !documents.some((d) => d.id === selectedId)) {
      setSelectedId(documents[0].id);
    }
  }, [documents, selectedId]);

  const activeDoc = documents.find((d) => d.id === selectedId) ?? documents[0] ?? null;

  const handleCopy = async (doc: GeneratedDocument) => {
    try {
      await navigator.clipboard.writeText(doc.content);
      setCopiedId(doc.id);
      setTimeout(() => setCopiedId((curr) => (curr === doc.id ? null : curr)), 1800);
    } catch {
      // ignore
    }
  };

  const handleDelete = (id: string) => {
    const remaining = documents.filter((d) => d.id !== id);
    onChangeDocuments(remaining);
    if (selectedId === id) {
      setSelectedId(remaining[0]?.id ?? null);
    }
  };

  if (documents.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-6 text-center">
        <FileText className="h-7 w-7 text-[#465872]" />
        <p className="mt-3 text-sm font-medium text-[#C6D3E5]">Tu biblioteca está vacía</p>
        <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#657994]">
          Pide al agente crear un documento en Markdown o usa el botón «Guardar .md» bajo cualquier
          respuesta para exportarlo desde aquí.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 overflow-x-auto border-b border-white/[0.07] bg-[#0B121D] px-4 py-2.5">
        {documents.map((doc) => {
          const active = activeDoc?.id === doc.id;
          return (
            <button
              key={doc.id}
              type="button"
              onClick={() => setSelectedId(doc.id)}
              className={`max-w-[180px] truncate rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[#3B82F6]/45 bg-[#3B82F6]/12 text-[#DBEAFE]'
                  : 'border-white/[0.08] bg-[#152033] text-[#94A6BF] hover:text-[#E8EEF7]'
              }`}
            >
              {doc.title}
            </button>
          );
        })}
      </div>

      {activeDoc && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-[#F1F5F9]">{activeDoc.title}</h3>
              <p className="mt-0.5 text-[11px] text-[#657994]">
                <span>{activeDoc.format === 'markdown' ? 'Markdown (.md)' : 'Texto (.txt)'}</span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums">{activeDoc.wordCount} pal.</span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums">{formatShortDate(activeDoc.createdAt)}</span>
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              {activeDoc.format === 'markdown' && (
                <div className="flex items-center rounded-lg bg-[#090E17] p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('preview')}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                      viewMode === 'preview'
                        ? 'bg-white/[0.10] text-[#F1F5F9]'
                        : 'text-[#788BA6] hover:text-white'
                    }`}
                  >
                    <Eye className="h-3 w-3" />
                    Vista
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('source')}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                      viewMode === 'source'
                        ? 'bg-white/[0.10] text-[#F1F5F9]'
                        : 'text-[#788BA6] hover:text-white'
                    }`}
                  >
                    <Code2 className="h-3 w-3" />
                    Fuente
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => handleCopy(activeDoc)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.10] px-2.5 py-1.5 text-xs font-medium text-[#D1DCEA] hover:border-white/[0.2] hover:text-white whitespace-nowrap shrink-0"
              >
                {copiedId === activeDoc.id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copiar
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => downloadDocument(activeDoc)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#3B82F6] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] transition-colors hover:bg-[#3B82F6] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar
              </button>

              <button
                type="button"
                onClick={() => handleDelete(activeDoc.id)}
                aria-label="Eliminar documento"
                className="rounded-lg border border-white/[0.08] p-1.5 text-[#657994] transition-colors hover:border-rose-500/30 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4">
            {activeDoc.format === 'markdown' && viewMode === 'preview' ? (
              <div className="rounded-xl border border-white/[0.07] bg-[#152033] p-4">
                <MarkdownView content={activeDoc.content} compact />
              </div>
            ) : (
              <pre className="whitespace-pre-wrap rounded-xl border border-white/[0.07] bg-[#090E17] p-4 font-mono text-xs leading-relaxed text-[#BAC9DE]">
                {activeDoc.content}
              </pre>
            )}
          </div>
        </>
      )}
    </div>
  );
}
