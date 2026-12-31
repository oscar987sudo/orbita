import React, { useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Archive,
  Check,
  Code2,
  Download,
  Eye,
  FileCode2,
  Folder,
  FolderPlus,
  GitCompare,
  History,
  MessageSquare,
  Plus,
  RotateCcw,
  Save,
  Search,
  StickyNote,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CodeFileItem,
  ConversationThread,
  FolderItem,
  NoteItem,
} from '../types';
import { buildSingleBlockPreview, isPreviewableLang, normalizeLang } from '../lib/codePreview';
import { computeLineDiff, renderHighlightedCode } from '../lib/highlight';
import { downloadTextFile } from '../lib/utils';
import { ConfirmDialog } from './ConfirmDialog';

interface FoldersWorkspaceProps {
  folders: FolderItem[];
  codeFiles: CodeFileItem[];
  threads: ConversationThread[];
  notes: NoteItem[];
  foldersLimit: number | null;
  activeFolderId: string | null;
  onSelectFolder: (id: string | null) => void;
  onCreateFolder: (name: string, parentId: string | null, color: string) => boolean;
  onUpdateFolder: (id: string, patch: Partial<FolderItem>) => void;
  onTrashFolder: (id: string) => void;
  onRestoreFolder: (id: string) => void;
  onDeleteFolderForever: (id: string) => void;
  onSaveCodeFile: (payload: {
    id?: string;
    folderId: string | null;
    name: string;
    language: string;
    content: string;
    label?: string;
  }) => CodeFileItem;
  onToggleFileContext: (id: string, enabled: boolean) => void;
  onTrashFile: (id: string) => void;
  onRestoreFile: (id: string) => void;
  onDeleteFileForever: (id: string) => void;
  onRestoreThread: (id: string) => void;
  onDeleteThreadForever: (id: string) => void;
  onOpenThread: (id: string) => void;
  onStartChatInFolder: (folderId: string) => void;
  onRestoreNote: (id: string) => void;
  onDeleteNoteForever: (id: string) => void;
  onToast: (message: string) => void;
  onUpgradeClick: () => void;
}

const FOLDER_COLORS = ['#6366f1', '#22d3ee', '#10b981', '#f59e0b', '#f43f5e', '#a855f7'];
const TEXT_EXTENSIONS = /\.(js|ts|tsx|jsx|py|html|htm|css|scss|json|sql|sh|xml|svg|yml|yaml|md|txt|csv)$/i;

export function FoldersWorkspace({
  folders,
  codeFiles,
  threads,
  notes,
  foldersLimit,
  activeFolderId,
  onSelectFolder,
  onCreateFolder,
  onUpdateFolder,
  onTrashFolder,
  onRestoreFolder,
  onDeleteFolderForever,
  onSaveCodeFile,
  onToggleFileContext,
  onTrashFile,
  onRestoreFile,
  onDeleteFileForever,
  onRestoreThread,
  onDeleteThreadForever,
  onOpenThread,
  onStartChatInFolder,
  onRestoreNote,
  onDeleteNoteForever,
  onToast,
  onUpgradeClick,
}: FoldersWorkspaceProps) {
  const [tab, setTab] = useState<'files' | 'chats' | 'notes' | 'trash'>('files');
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState(FOLDER_COLORS[0]);
  const [showNewFolder, setShowNewFolder] = useState(false);

  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [editorMode, setEditorMode] = useState<'edit' | 'highlight' | 'preview' | 'diff'>('edit');
  const [draftName, setDraftName] = useState('');
  const [draftLang, setDraftLang] = useState('html');
  const [draftContent, setDraftContent] = useState('');
  const [fileSearch, setFileSearch] = useState('');
  const [compareVersionId, setCompareVersionId] = useState<string>('');
  const [creatingNewFile, setCreatingNewFile] = useState(false);
  const [permanentTarget, setPermanentTarget] = useState<{ kind: 'folder' | 'file' | 'thread' | 'note'; id: string; label: string } | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const activeFolders = useMemo(() => folders.filter((f) => !f.deletedAt), [folders]);
  const trashedFolders = useMemo(() => folders.filter((f) => Boolean(f.deletedAt)), [folders]);
  const trashedFiles = useMemo(() => codeFiles.filter((f) => Boolean(f.deletedAt)), [codeFiles]);
  const trashedThreads = useMemo(() => threads.filter((t) => Boolean(t.deletedAt)), [threads]);
  const trashedNotes = useMemo(() => notes.filter((n) => Boolean(n.deletedAt)), [notes]);

  const currentFolder = useMemo(
    () => activeFolders.find((f) => f.id === activeFolderId) ?? null,
    [activeFolders, activeFolderId]
  );

  const folderFiles = useMemo(
    () =>
      codeFiles.filter(
        (f) => !f.deletedAt && (activeFolderId === null ? f.folderId === null : f.folderId === activeFolderId)
      ),
    [codeFiles, activeFolderId]
  );

  const folderThreads = useMemo(
    () =>
      threads.filter(
        (t) => !t.deletedAt && (activeFolderId === null ? !t.folderId : t.folderId === activeFolderId)
      ),
    [threads, activeFolderId]
  );

  const folderNotes = useMemo(
    () =>
      notes.filter(
        (n) => !n.deletedAt && (activeFolderId === null ? !n.folderId : n.folderId === activeFolderId)
      ),
    [notes, activeFolderId]
  );

  const selectedFile = useMemo(
    () => codeFiles.find((f) => f.id === selectedFileId && !f.deletedAt) ?? null,
    [codeFiles, selectedFileId]
  );

  const selectFileForEdit = (file: CodeFileItem) => {
    setCreatingNewFile(false);
    setSelectedFileId(file.id);
    setDraftName(file.name);
    setDraftLang(file.language);
    setDraftContent(file.content);
    setEditorMode('edit');
    setCompareVersionId(file.versions[file.versions.length - 1]?.id ?? '');
  };

  const startNewFile = () => {
    setCreatingNewFile(true);
    setSelectedFileId(null);
    setDraftName('index.html');
    setDraftLang('html');
    setDraftContent('<!doctype html>\n<html lang="es">\n<head>\n  <meta charset="UTF-8" />\n  <title>Demo Órbita</title>\n</head>\n<body>\n  <h1>Hola desde Órbita</h1>\n</body>\n</html>');
    setEditorMode('edit');
  };

  const handleCreateFolderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    const ok = onCreateFolder(trimmed, activeFolderId, newFolderColor);
    if (ok) {
      setNewFolderName('');
      setShowNewFolder(false);
    }
  };

  const handleSaveEditor = () => {
    if (!draftName.trim()) {
      onToast('Escribe un nombre para el archivo.');
      return;
    }
    const saved = onSaveCodeFile({
      id: creatingNewFile ? undefined : selectedFile?.id,
      folderId: activeFolderId,
      name: draftName.trim(),
      language: draftLang,
      content: draftContent,
      label: selectedFile ? `Versión ${(selectedFile.versions.length || 0) + 1}` : 'Versión inicial',
    });
    setCreatingNewFile(false);
    setSelectedFileId(saved.id);
    onToast(`Archivo "${saved.name}" guardado.`);
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = '';
    for (const file of fileList) {
      if (!TEXT_EXTENSIONS.test(file.name) && !file.type.startsWith('text/')) {
        onToast(`"${file.name}" no es un archivo de texto/código compatible.`);
        continue;
      }
      const text = await file.text();
      const ext = file.name.split('.').pop()?.toLowerCase() ?? 'txt';
      onSaveCodeFile({
        folderId: activeFolderId,
        name: file.name,
        language: normalizeLang(ext) || 'txt',
        content: text,
        label: 'Subido desde equipo',
      });
    }
    if (fileList.length > 0) {
      onToast(`${fileList.length} archivo(s) agregado(s) a la carpeta.`);
    }
  };

  const handleExportFolderZip = async () => {
    const zip = new JSZip();
    const targetName = currentFolder?.name || 'orbita-raiz';

    const collectIntoZip = (zipFolder: JSZip, parentId: string | null) => {
      const filesHere = codeFiles.filter((f) => !f.deletedAt && f.folderId === parentId);
      for (const file of filesHere) {
        zipFolder.file(file.name, file.content);
      }
      const notesHere = notes.filter((n) => !n.deletedAt && (parentId === null ? !n.folderId : n.folderId === parentId));
      for (const note of notesHere) {
        const safeName = note.title.replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ _-]/g, '').trim() || note.id;
        zipFolder.file(`notas/${safeName}.md`, `# ${note.title}\n\n${note.content}`);
      }
      if (parentId !== null) {
        const children = activeFolders.filter((f) => f.parentId === parentId);
        for (const child of children) {
          const sub = zipFolder.folder(child.name.replace(/[\\/]/g, '-'));
          if (sub) collectIntoZip(sub, child.id);
        }
      }
    };

    collectIntoZip(zip, activeFolderId);
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${targetName.toLowerCase().replace(/\s+/g, '-')}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onToast(`Carpeta "${targetName}" descargada en ZIP.`);
  };

  const searchMatches = useMemo(() => {
    const q = fileSearch.trim().toLowerCase();
    if (!q || !draftContent) return 0;
    return draftContent.toLowerCase().split(q).length - 1;
  }, [fileSearch, draftContent]);

  const highlightedCode = useMemo(() => {
    if (editorMode !== 'highlight') return null;
    return renderHighlightedCode(draftContent, draftLang);
  }, [editorMode, draftContent, draftLang]);

  const previewArtifact = useMemo(() => {
    const norm = normalizeLang(draftLang);
    if (editorMode !== 'preview' || !isPreviewableLang(norm)) return null;
    return buildSingleBlockPreview(draftContent, norm, []);
  }, [editorMode, draftContent, draftLang]);

  const diffLines = useMemo(() => {
    if (editorMode !== 'diff' || !selectedFile) return [];
    const oldVer = selectedFile.versions.find((v) => v.id === compareVersionId);
    if (!oldVer) return [];
    return computeLineDiff(oldVer.content, draftContent);
  }, [editorMode, selectedFile, compareVersionId, draftContent]);

  const lineCount = draftContent.split('\n').length;
  const trashCount =
    trashedFolders.length + trashedFiles.length + trashedThreads.length + trashedNotes.length;

  const renderFolderTree = (parentId: string | null, depth = 0): React.ReactNode => {
    const children = activeFolders.filter((f) => f.parentId === parentId);
    return children.map((folder) => {
      const selected = activeFolderId === folder.id && tab !== 'trash';
      return (
        <div key={folder.id}>
          <button
            type="button"
            onClick={() => {
              onSelectFolder(folder.id);
              setTab('files');
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-[var(--bg-hover)]"
            style={{
              paddingLeft: `${10 + depth * 14}px`,
              backgroundColor: selected ? 'var(--accent-soft)' : undefined,
              color: selected ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: folder.color }} />
            <span className="truncate font-medium">{folder.name}</span>
          </button>
          {renderFolderTree(folder.id, depth + 1)}
        </div>
      );
    });
  };

  const folderLimitReached =
    foldersLimit !== null && activeFolders.length >= foldersLimit;

  return (
    <div className="flex h-full min-h-0 w-full flex-col md:flex-row">
      {/* Left folder tree */}
      <aside
        className="flex w-full shrink-0 flex-col gap-3 border-b p-3 md:w-64 md:border-b-0 md:border-r"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Carpetas ({activeFolders.length}/{foldersLimit ?? '∞'})
          </span>
          <button
            type="button"
            onClick={() => {
              if (folderLimitReached) {
                onToast('Alcanzaste el límite de 3 carpetas del plan Gratis.');
                onUpgradeClick();
                return;
              }
              setShowNewFolder((v) => !v);
            }}
            className="rounded-lg p-1 hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--accent)' }}
            title="Nueva carpeta"
            aria-label="Nueva carpeta"
          >
            <FolderPlus className="h-4 w-4" />
          </button>
        </div>

        {showNewFolder && (
          <form
            onSubmit={handleCreateFolderSubmit}
            className="space-y-2 rounded-xl border p-2.5"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
          >
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder={currentFolder ? `Subcarpeta en ${currentFolder.name}` : 'Nombre de carpeta'}
              className="focus-ring w-full rounded-lg border px-2.5 py-1.5 text-xs"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
              autoFocus
            />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                {FOLDER_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setNewFolderColor(color)}
                    className="h-4 w-4 rounded-full border-2"
                    style={{
                      backgroundColor: color,
                      borderColor: newFolderColor === color ? 'var(--text-primary)' : 'transparent',
                    }}
                    aria-label={`Color ${color}`}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                Crear
              </button>
            </div>
          </form>
        )}

        <div className="flex-1 space-y-0.5 overflow-y-auto">
          <button
            type="button"
            onClick={() => {
              onSelectFolder(null);
              setTab('files');
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-[var(--bg-hover)]"
            style={{
              backgroundColor: activeFolderId === null && tab !== 'trash' ? 'var(--accent-soft)' : undefined,
              color: activeFolderId === null && tab !== 'trash' ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            <Code2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>Raíz (todos sueltos)</span>
          </button>

          {renderFolderTree(null)}
        </div>

        <button
          type="button"
          onClick={() => setTab('trash')}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium hover:bg-[var(--bg-hover)]"
          style={{
            backgroundColor: tab === 'trash' ? 'var(--accent-soft)' : undefined,
            color: tab === 'trash' ? 'var(--text-primary)' : 'var(--text-secondary)',
          }}
        >
          <span className="flex items-center gap-2">
            <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--danger)' }} />
            Papelera
          </span>
          {trashCount > 0 && (
            <span className="rounded px-1.5 py-0.5 text-[10px]" style={{ backgroundColor: 'var(--bg-inset)' }}>
              {trashCount}
            </span>
          )}
        </button>
      </aside>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {tab === 'trash' ? (
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            <div>
              <h1 className="font-editorial text-2xl font-medium" style={{ color: 'var(--text-primary)' }}>
                Papelera recuperable
              </h1>
              <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                Restaura carpetas, archivos, chats o notas borrados, o elimínalos definitivamente.
              </p>
            </div>

            {trashCount === 0 ? (
              <div
                className="rounded-2xl border border-dashed p-10 text-center text-sm"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                La papelera está vacía.
              </div>
            ) : (
              <div className="space-y-4">
                {trashedFolders.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between rounded-xl border px-4 py-3 text-xs"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center gap-2">
                      <Folder className="h-4 w-4" style={{ color: f.color }} />
                      <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                        Carpeta: {f.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onRestoreFolder(f.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--ok)' }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Restaurar
                      </button>
                      <button
                        type="button"
                        onClick={() => setPermanentTarget({ kind: 'folder', id: f.id, label: f.name })}
                        className="rounded-lg px-2.5 py-1 hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--danger)' }}
                      >
                        Borrar
                      </button>
                    </div>
                  </div>
                ))}

                {trashedFiles.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between rounded-xl border px-4 py-3 text-xs"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center gap-2">
                      <FileCode2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                      <span style={{ color: 'var(--text-primary)' }}>Archivo: {f.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onRestoreFile(f.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--ok)' }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Restaurar
                      </button>
                      <button
                        type="button"
                        onClick={() => setPermanentTarget({ kind: 'file', id: f.id, label: f.name })}
                        className="rounded-lg px-2.5 py-1 hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--danger)' }}
                      >
                        Borrar
                      </button>
                    </div>
                  </div>
                ))}

                {trashedThreads.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-xl border px-4 py-3 text-xs"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center gap-2">
                      <MessageSquare className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                      <span style={{ color: 'var(--text-primary)' }}>Chat: {t.title}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onRestoreThread(t.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--ok)' }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Restaurar
                      </button>
                      <button
                        type="button"
                        onClick={() => setPermanentTarget({ kind: 'thread', id: t.id, label: t.title })}
                        className="rounded-lg px-2.5 py-1 hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--danger)' }}
                      >
                        Borrar
                      </button>
                    </div>
                  </div>
                ))}

                {trashedNotes.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-center justify-between rounded-xl border px-4 py-3 text-xs"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center gap-2">
                      <StickyNote className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                      <span style={{ color: 'var(--text-primary)' }}>Nota: {n.title}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onRestoreNote(n.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--ok)' }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Restaurar
                      </button>
                      <button
                        type="button"
                        onClick={() => setPermanentTarget({ kind: 'note', id: n.id, label: n.title })}
                        className="rounded-lg px-2.5 py-1 hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--danger)' }}
                      >
                        Borrar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Folder header */}
            <div
              className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                {currentFolder ? (
                  <>
                    <Folder className="h-5 w-5 shrink-0" style={{ color: currentFolder.color }} />
                    <input
                      type="text"
                      value={currentFolder.name}
                      onChange={(e) => onUpdateFolder(currentFolder.id, { name: e.target.value })}
                      className="min-w-0 rounded-lg bg-transparent px-1 py-0.5 text-base font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      style={{ color: 'var(--text-primary)' }}
                    />
                  </>
                ) : (
                  <h1 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Archivos y chats en raíz
                  </h1>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {currentFolder && (
                  <>
                    <button
                      type="button"
                      onClick={() => onStartChatInFolder(currentFolder.id)}
                      className="press-pop inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Chatear con esta carpeta
                    </button>
                    <button
                      type="button"
                      onClick={() => onTrashFolder(currentFolder.id)}
                      className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)]"
                      style={{ color: 'var(--danger)' }}
                      title="Mover carpeta a papelera"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => void handleExportFolderZip()}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  <Archive className="h-3.5 w-3.5" />
                  ZIP
                </button>

                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Subir
                </button>
                <input
                  ref={uploadInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => void handleUploadFiles(e)}
                />

                <button
                  type="button"
                  onClick={startNewFile}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
                  style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nuevo archivo
                </button>
              </div>
            </div>

            {/* Per-folder instructions */}
            {currentFolder && (
              <div
                className="border-b px-5 py-2.5"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-inset)' }}
              >
                <label className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  Instrucciones propias de esta carpeta (se envían como contexto pasivo al chatear aquí):
                </label>
                <input
                  type="text"
                  value={currentFolder.instructions}
                  onChange={(e) => onUpdateFolder(currentFolder.id, { instructions: e.target.value })}
                  placeholder="Ej.: Responde con TypeScript estricto y comentarios breves en español."
                  className="focus-ring w-full rounded-lg border px-3 py-1.5 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
            )}

            {/* Tabs */}
            <div className="flex items-center gap-1 border-b px-5 pt-2 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
              {([
                { id: 'files', label: `Archivos (${folderFiles.length})` },
                { id: 'chats', label: `Chats (${folderThreads.length})` },
                { id: 'notes', label: `Notas (${folderNotes.length})` },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className="border-b-2 px-3 py-2 font-medium transition-colors"
                  style={{
                    borderColor: tab === t.id ? 'var(--accent)' : 'transparent',
                    color: tab === t.id ? 'var(--text-primary)' : 'var(--text-muted)',
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Tab Body */}
            {tab === 'files' && (
              <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[260px_1fr]">
                {/* File list */}
                <div
                  className="space-y-1.5 overflow-y-auto border-b p-3 lg:border-b-0 lg:border-r"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {folderFiles.length === 0 ? (
                    <div className="px-2 py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      No hay archivos aquí. Crea uno o usa «Guardar en carpeta» desde cualquier bloque de código en el chat.
                    </div>
                  ) : (
                    folderFiles.map((file) => {
                      const active = selectedFileId === file.id && !creatingNewFile;
                      return (
                        <div
                          key={file.id}
                          className="group rounded-xl border p-2.5 text-xs transition-colors"
                          style={{
                            backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                            borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => selectFileForEdit(file)}
                            className="flex w-full items-center gap-2 text-left"
                          >
                            <FileCode2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                            <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                              {file.name}
                            </span>
                          </button>
                          <div className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                            <label className="flex cursor-pointer items-center gap-1">
                              <input
                                type="checkbox"
                                checked={Boolean(file.useAsContext)}
                                onChange={(e) => onToggleFileContext(file.id, e.target.checked)}
                              />
                              <span>Contexto IA</span>
                            </label>
                            <span>v{Math.max(1, file.versions.length)}</span>
                            <button
                              type="button"
                              onClick={() => onTrashFile(file.id)}
                              className="opacity-70 hover:opacity-100"
                              style={{ color: 'var(--danger)' }}
                              title="Mover a papelera"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Code Studio Editor */}
                {selectedFile || creatingNewFile ? (
                  <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                    <div
                      className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs"
                      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          className="rounded-lg border px-2 py-1 font-mono text-xs"
                          style={{
                            backgroundColor: 'var(--bg-inset)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        />
                        <input
                          type="text"
                          value={draftLang}
                          onChange={(e) => setDraftLang(e.target.value)}
                          className="w-20 rounded-lg border px-2 py-1 font-mono text-xs"
                          style={{
                            backgroundColor: 'var(--bg-inset)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                          placeholder="lang"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        {(['edit', 'highlight', 'preview', 'diff'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setEditorMode(m)}
                            disabled={m === 'diff' && (!selectedFile || selectedFile.versions.length === 0)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium disabled:opacity-40"
                            style={
                              editorMode === m
                                ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }
                                : { color: 'var(--text-secondary)' }
                            }
                          >
                            {m === 'edit' && <Code2 className="h-3 w-3" />}
                            {m === 'highlight' && <Check className="h-3 w-3" />}
                            {m === 'preview' && <Eye className="h-3 w-3" />}
                            {m === 'diff' && <GitCompare className="h-3 w-3" />}
                            {m === 'edit' ? 'Editar' : m === 'highlight' ? 'Resaltado' : m === 'preview' ? 'Vista previa' : 'Diff'}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => downloadTextFile(draftName || 'archivo.txt', draftContent, 'text/plain')}
                          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)]"
                          style={{ color: 'var(--text-secondary)' }}
                          title="Descargar archivo"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveEditor}
                          className="press-pop inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                          style={{ backgroundColor: 'var(--ok)', color: '#fff' }}
                        >
                          <Save className="h-3 w-3" />
                          Guardar versión
                        </button>
                      </div>
                    </div>

                    {/* Internal search bar */}
                    <div
                      className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]"
                      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-inset)' }}
                    >
                      <div className="relative flex items-center">
                        <Search className="pointer-events-none absolute left-2 h-3 w-3" style={{ color: 'var(--text-muted)' }} />
                        <input
                          type="text"
                          value={fileSearch}
                          onChange={(e) => setFileSearch(e.target.value)}
                          placeholder="Buscar dentro del archivo…"
                          className="w-52 rounded-md border py-1 pl-7 pr-2 text-[11px]"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        />
                        {fileSearch && (
                          <span className="ml-2" style={{ color: 'var(--text-muted)' }}>
                            {searchMatches} coincidencia(s)
                          </span>
                        )}
                      </div>

                      {selectedFile && selectedFile.versions.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <History className="h-3 w-3" style={{ color: 'var(--text-muted)' }} />
                          <select
                            value={compareVersionId}
                            onChange={(e) => setCompareVersionId(e.target.value)}
                            className="rounded-md border px-2 py-0.5 text-[11px]"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            {selectedFile.versions.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.label} ({new Date(v.savedAt).toLocaleDateString('es-CO')})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Editor body */}
                    <div className="min-h-0 flex-1 overflow-auto" style={{ backgroundColor: 'var(--bg-inset)' }}>
                      {editorMode === 'edit' && (
                        <div className="flex min-h-full font-mono text-[12.5px] leading-6">
                          <div
                            className="select-none border-r px-3 py-3 text-right"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-muted)',
                              backgroundColor: 'var(--bg-surface)',
                            }}
                          >
                            {Array.from({ length: lineCount }, (_, idx) => (
                              <div key={idx}>{idx + 1}</div>
                            ))}
                          </div>
                          <textarea
                            value={draftContent}
                            onChange={(e) => setDraftContent(e.target.value)}
                            spellCheck={false}
                            className="min-h-full flex-1 resize-none bg-transparent p-3 font-mono text-[12.5px] leading-6 focus:outline-none"
                            style={{ color: 'var(--text-primary)' }}
                          />
                        </div>
                      )}

                      {editorMode === 'highlight' && (
                        <pre className="p-4 font-mono text-[12.5px] leading-6" style={{ color: 'var(--text-primary)' }}>
                          <code>{highlightedCode}</code>
                        </pre>
                      )}

                      {editorMode === 'preview' && (
                        previewArtifact ? (
                          <iframe
                            title={draftName}
                            srcDoc={previewArtifact.srcDoc}
                            sandbox="allow-scripts"
                            referrerPolicy="no-referrer"
                            className="h-full min-h-[380px] w-full border-0 bg-white"
                          />
                        ) : (
                          <div className="p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                            La vista previa aislada está disponible para archivos HTML, CSS, JS y SVG.
                          </div>
                        )
                      )}

                      {editorMode === 'diff' && (
                        <div className="font-mono text-xs leading-6">
                          {diffLines.map((line, i) => (
                            <div
                              key={i}
                              className="flex gap-3 px-3"
                              style={{
                                backgroundColor:
                                  line.type === 'added'
                                    ? 'rgba(16, 185, 129, 0.16)'
                                    : line.type === 'removed'
                                      ? 'rgba(244, 63, 94, 0.16)'
                                      : undefined,
                                color:
                                  line.type === 'added'
                                    ? 'var(--ok)'
                                    : line.type === 'removed'
                                      ? 'var(--danger)'
                                      : 'var(--text-secondary)',
                              }}
                            >
                              <span className="w-8 shrink-0 text-right opacity-60">
                                {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : line.oldLine}
                              </span>
                              <span className="whitespace-pre-wrap break-all">{line.text || ' '}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
                    <Code2 className="h-8 w-8" style={{ color: 'var(--text-muted)' }} />
                    <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                      Selecciona un archivo para editarlo, resaltarlo, ver su historial de versiones o previsualizar HTML/CSS/JS aislado.
                    </p>
                  </div>
                )}
              </div>
            )}

            {tab === 'chats' && (
              <div className="flex-1 space-y-2 overflow-y-auto p-5">
                {folderThreads.length === 0 ? (
                  <div className="rounded-xl border border-dashed p-8 text-center text-xs" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                    No hay conversaciones guardadas en esta carpeta.
                  </div>
                ) : (
                  folderThreads.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onOpenThread(t.id)}
                      className="flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm hover:bg-[var(--bg-hover)]"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    >
                      <span className="truncate font-medium">{t.title}</span>
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {t.messages.length} msg
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}

            {tab === 'notes' && (
              <div className="flex-1 space-y-2 overflow-y-auto p-5">
                {folderNotes.length === 0 ? (
                  <div className="rounded-xl border border-dashed p-8 text-center text-xs" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                    No hay notas asignadas a esta carpeta.
                  </div>
                ) : (
                  folderNotes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-xl border p-4"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                    >
                      <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {n.title}
                      </h3>
                      <p className="mt-1 whitespace-pre-wrap text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {n.content}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(permanentTarget)}
        title="¿Eliminar definitivamente?"
        description={`"${permanentTarget?.label ?? ''}" se borrará de forma permanente y no podrá recuperarse.`}
        confirmLabel="Eliminar definitivamente"
        destructive
        onCancel={() => setPermanentTarget(null)}
        onConfirm={() => {
          if (permanentTarget) {
            if (permanentTarget.kind === 'folder') onDeleteFolderForever(permanentTarget.id);
            if (permanentTarget.kind === 'file') onDeleteFileForever(permanentTarget.id);
            if (permanentTarget.kind === 'thread') onDeleteThreadForever(permanentTarget.id);
            if (permanentTarget.kind === 'note') onDeleteNoteForever(permanentTarget.id);
          }
          setPermanentTarget(null);
        }}
      />
    </div>
  );
}
