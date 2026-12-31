import React, { useMemo, useState } from 'react';
import { FolderPlus, X } from 'lucide-react';
import type { FolderItem } from '../types';
import { extensionForLang, normalizeLang } from '../lib/codePreview';

interface SaveToFolderModalProps {
  open: boolean;
  code: string;
  lang: string;
  folders: FolderItem[];
  onClose: () => void;
  onSave: (payload: { folderId: string | null; name: string; language: string; content: string }) => void;
  onGoToFolders?: () => void;
}

const LANG_OPTIONS = [
  'html',
  'css',
  'js',
  'ts',
  'tsx',
  'jsx',
  'python',
  'json',
  'sql',
  'bash',
  'markdown',
  'svg',
  'txt',
];

export function SaveToFolderModal({
  open,
  code,
  lang,
  folders,
  onClose,
  onSave,
  onGoToFolders,
}: SaveToFolderModalProps) {
  const normalized = normalizeLang(lang) || 'txt';
  const ext = extensionForLang(normalized);
  const [name, setName] = useState(`fragmento.${ext}`);
  const [language, setLanguage] = useState(normalized);
  const [folderId, setFolderId] = useState<string>('root');

  const activeFolders = useMemo(() => folders.filter((f) => !f.deletedAt), [folders]);

  React.useEffect(() => {
    if (open) {
      const nextLang = normalizeLang(lang) || 'txt';
      const nextExt = extensionForLang(nextLang);
      setLanguage(nextLang);
      setName(`fragmento.${nextExt}`);
      setFolderId(activeFolders[0]?.id ?? 'root');
    }
  }, [open, lang, activeFolders]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) return;
    onSave({
      folderId: folderId === 'root' ? null : folderId,
      name: cleaned,
      language,
      content: code,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Guardar código en carpeta"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-float-in w-full max-w-md rounded-2xl border p-5 shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderPlus className="h-5 w-5" style={{ color: 'var(--accent)' }} />
            <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              Guardar en carpeta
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Nombre del archivo
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="mi-componente.html"
              required
              className="focus-ring w-full rounded-xl border px-3 py-2 text-sm"
              style={{
                backgroundColor: 'var(--bg-inset)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Lenguaje
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="focus-ring w-full rounded-xl border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {LANG_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Carpeta destino
              </label>
              <select
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="focus-ring w-full rounded-xl border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="root">Raíz (sin carpeta)</option>
                {activeFolders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activeFolders.length === 0 && onGoToFolders && (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Aún no tienes carpetas. Puedes guardarlo en la raíz o{' '}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToFolders();
                }}
                className="underline"
                style={{ color: 'var(--accent)' }}
              >
                crear una carpeta primero
              </button>
              .
            </p>
          )}

          <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            Si ya existe un archivo con ese nombre en la carpeta, se guardará como una nueva versión para poder comparar cambios.
          </p>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="press-pop rounded-xl px-4 py-2 text-xs font-semibold"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              Guardar archivo
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
