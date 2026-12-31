import type {
  CodeFileItem,
  ConversationThread,
  FolderItem,
  NoteItem,
  PlanId,
  PromptTemplateItem,
  SharedLinkItem,
  TaskItem,
} from '../types';

/**
 * Modo 100% local.
 *
 * Antes este módulo sincronizaba con Firestore/Firebase. Ahora Órbita guarda
 * todo en IndexedDB y estas funciones se conservan como compatibilidad vacía
 * para no tocar decenas de puntos de la UI. No realizan ninguna red.
 */

export interface CloudUserProfile {
  uid: string;
  displayName: string;
  photoURL: string | null;
  planId: PlanId;
}

export interface CloudWorkspaceSnapshot {
  folders: FolderItem[];
  codeFiles: CodeFileItem[];
  prompts: PromptTemplateItem[];
  tasks: TaskItem[];
  notes: NoteItem[];
  threadMeta: Array<{
    id: string;
    title: string;
    folderId: string | null;
    pinned: boolean;
    deleted: boolean;
    updatedAt: string;
  }>;
}

const EMPTY_WORKSPACE: CloudWorkspaceSnapshot = {
  folders: [],
  codeFiles: [],
  prompts: [],
  tasks: [],
  notes: [],
  threadMeta: [],
};

export async function ensureUserProfile(): Promise<CloudUserProfile> {
  return { uid: 'local', displayName: '', photoURL: null, planId: 'gratis' };
}

export async function loadCloudWorkspace(): Promise<CloudWorkspaceSnapshot> {
  return EMPTY_WORKSPACE;
}

export async function syncFolderToCloud(_uid: string, _folder: FolderItem): Promise<void> {}
export async function syncCodeFileToCloud(_uid: string, _file: CodeFileItem): Promise<void> {}
export async function syncPromptToCloud(_uid: string, _prompt: PromptTemplateItem): Promise<void> {}
export async function syncTaskToCloud(_uid: string, _task: TaskItem): Promise<void> {}
export async function syncNoteToCloud(_uid: string, _note: NoteItem): Promise<void> {}
export async function syncThreadMetaToCloud(
  _uid: string,
  _thread: ConversationThread
): Promise<void> {}
export async function publishSharedLinkToCloud(
  _uid: string,
  _link: SharedLinkItem
): Promise<void> {}
export async function revokeSharedLinkInCloud(_uid: string, _token: string): Promise<void> {}
export async function fetchSharedLinkFromCloud(_token: string): Promise<SharedLinkItem | null> {
  return null;
}
