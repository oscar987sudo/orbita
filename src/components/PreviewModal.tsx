import React, { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Monitor,
  RotateCw,
  Smartphone,
  X,
} from 'lucide-react';
import type { PreviewArtifact } from '../lib/codePreview';
import { renderHighlightedCode } from '../lib/highlight';
import { downloadTextFile } from '../lib/utils';

interface PreviewModalProps {
  artifact: PreviewArtifact | null;
  onClose: () => void;
}

export function PreviewModal({ artifact, onClose }: PreviewModalProps) {
  const [viewMode, setViewMode] = useState<'preview' | 'code'>('preview');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [copied, setCopied] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const highlighted = useMemo(() => {
    if (!artifact || viewMode !== 'code') return null;
    return renderHighlightedCode(artifact.code, artifact.kind);
  }, [artifact, viewMode]);

  if (!artifact) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleDownload = () => {
    const mime =
      artifact.kind === 'html'
        ? 'text/html'
        : artifact.kind === 'svg'
          ? 'image/svg+xml'
          : 'text/plain';
    downloadTextFile(artifact.filename, artifact.code, mime);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={artifact.title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-step-in flex h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          borderColor: 'var(--border-strong)',
          backgroundColor: 'var(--bg-surface)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-elevated)',
          }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <h2 className="truncate text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              {artifact.title}
            </h2>
            <span
              className="hidden font-mono text-[11px] sm:inline"
              style={{ color: 'var(--text-muted)' }}
            >
              {artifact.filename}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="flex items-center rounded-lg p-0.5 text-xs"
              style={{ backgroundColor: 'var(--bg-inset)' }}
            >
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0"
                style={
                  viewMode === 'preview'
                    ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <Eye className="h-3.5 w-3.5" />
                Vista previa
              </button>
              <button
                type="button"
                onClick={() => setViewMode('code')}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0"
                style={
                  viewMode === 'code'
                    ? { backgroundColor: 'var(--accent-soft)', color: 'var(--text-primary)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <Code2 className="h-3.5 w-3.5" />
                Código
              </button>
            </div>

            {viewMode === 'preview' && (
              <div
                className="hidden items-center rounded-lg p-0.5 sm:flex"
                style={{ backgroundColor: 'var(--bg-inset)' }}
              >
                <button
                  type="button"
                  onClick={() => setViewport('desktop')}
                  title="Vista escritorio"
                  aria-label="Vista escritorio"
                  className="rounded-md p-1.5 transition-colors"
                  style={
                    viewport === 'desktop'
                      ? { backgroundColor: 'var(--accent-soft)', color: 'var(--text-primary)' }
                      : { color: 'var(--text-muted)' }
                  }
                >
                  <Monitor className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewport('mobile')}
                  title="Vista móvil"
                  aria-label="Vista móvil"
                  className="rounded-md p-1.5 transition-colors"
                  style={
                    viewport === 'mobile'
                      ? { backgroundColor: 'var(--accent-soft)', color: 'var(--text-primary)' }
                      : { color: 'var(--text-muted)' }
                  }
                >
                  <Smartphone className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              title="Recargar"
              aria-label="Recargar"
              className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <RotateCw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleCopy}
              title="Copiar código"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" style={{ color: 'var(--ok)' }} />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span className="hidden md:inline">{copied ? 'Copiado' : 'Copiar'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              title="Descargar"
              aria-label="Descargar"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Descargar</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar vista previa"
              className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-auto" style={{ backgroundColor: 'var(--bg-inset)' }}>
          {viewMode === 'preview' ? (
            <div className="flex h-full w-full items-stretch justify-center p-0 sm:p-4">
              <iframe
                key={`${artifact.id}-${reloadKey}`}
                title={artifact.title}
                srcDoc={artifact.srcDoc}
                sandbox="allow-scripts"
                referrerPolicy="no-referrer"
                className={`h-full border-0 bg-white transition-all duration-200 ${
                  viewport === 'mobile'
                    ? 'w-[390px] max-w-full rounded-xl border shadow-2xl'
                    : 'w-full rounded-none sm:rounded-xl sm:border'
                }`}
                style={{ borderColor: 'var(--border-subtle)' }}
              />
            </div>
          ) : (
            <pre
              className="p-5 font-mono text-[13px] leading-relaxed"
              style={{ color: 'var(--text-primary)' }}
            >
              <code>{highlighted}</code>
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
