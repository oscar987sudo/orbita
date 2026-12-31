import React, { useState } from 'react';
import { Check, Copy, Link2, ShieldOff, X } from 'lucide-react';
import type { ConversationThread, SharedLinkItem } from '../types';

interface ShareThreadModalProps {
  open: boolean;
  thread: ConversationThread | null;
  sharedLinks: SharedLinkItem[];
  onClose: () => void;
  onCreateShareLink: (thread: ConversationThread) => SharedLinkItem;
  onRevokeShareLink: (id: string) => void;
}

export function ShareThreadModal({
  open,
  thread,
  sharedLinks,
  onClose,
  onCreateShareLink,
  onRevokeShareLink,
}: ShareThreadModalProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!open || !thread) return null;

  const threadLinks = sharedLinks.filter((l) => l.threadId === thread.id);

  const buildUrl = (token: string) => {
    if (typeof window === 'undefined') return `?share=${token}`;
    return `${window.location.origin}${window.location.pathname}?share=${token}`;
  };

  const handleCopy = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleCreate = () => {
    const created = onCreateShareLink(thread);
    void handleCopy(created.id, buildUrl(created.token));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Compartir conversación"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-float-in w-full max-w-lg rounded-2xl border p-5 shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Link2 className="h-5 w-5" style={{ color: 'var(--accent)' }} />
            <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              Compartir conversación
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-4 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Crea una copia de solo lectura de <strong style={{ color: 'var(--text-primary)' }}>{thread.title}</strong> con enlace revocable. En el modo local, el enlace y la copia quedan guardados en este navegador; puedes exportar la conversación a Markdown para conservarla o compartirla fuera de Órbita.
        </p>

        <button
          type="button"
          onClick={handleCreate}
          className="press-pop mb-4 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
        >
          <Link2 className="h-4 w-4" />
          Generar y copiar nuevo enlace revocable
        </button>

        {threadLinks.length === 0 ? (
          <div
            className="rounded-xl border border-dashed px-4 py-6 text-center text-xs"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            Aún no hay enlaces compartidos para este chat.
          </div>
        ) : (
          <div className="max-h-60 space-y-2 overflow-y-auto">
            {threadLinks.map((link) => {
              const url = buildUrl(link.token);
              const revoked = Boolean(link.revokedAt);
              return (
                <div
                  key={link.id}
                  className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-inset)',
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div
                      className={`truncate font-mono text-[11px] ${revoked ? 'line-through opacity-60' : ''}`}
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {url}
                    </div>
                    <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {revoked
                        ? `Revocado el ${new Date(link.revokedAt!).toLocaleDateString('es-CO')}`
                        : `Activo · ${link.messages.length} mensaje(s)`}
                    </div>
                  </div>
                  {!revoked && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleCopy(link.id, url)}
                        className="rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--text-secondary)' }}
                        title="Copiar enlace"
                      >
                        {copiedId === link.id ? (
                          <Check className="h-3.5 w-3.5" style={{ color: 'var(--ok)' }} />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRevokeShareLink(link.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--danger)' }}
                        title="Revocar enlace"
                      >
                        <ShieldOff className="h-3.5 w-3.5" />
                        <span>Revocar</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
