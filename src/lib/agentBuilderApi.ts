export interface ConnectionCheckItem {
  key: 'GEMINI_API_KEY' | 'E2B' | 'VERCEL' | 'GITHUB' | 'DATABASE_URL';
  label: string;
  present: boolean;
  connected: boolean;
  httpStatus?: number;
  message: string;
}

export interface ConnectionsReport {
  checkedAt: string;
  allConnected: boolean;
  items: ConnectionCheckItem[];
  templateSpec?: {
    templateName: string;
    baseImage: string;
    memoryMB: number;
    cpuCount: number;
    description: string;
    dockerfile: string;
  };
}

export interface BuilderFile {
  path: string;
  content: string;
}

export interface SandboxInfo {
  sandboxId: string;
  provider: 'e2b';
  status: 'running' | 'stopped';
  previewUrl: string | null;
  memoryMB: number;
  cpuCount: number;
  startedAt: string;
  lastActiveAt: string;
}

export interface BuilderProject {
  id: string;
  ownerUid: string;
  ownerEmail: string;
  name: string;
  description: string;
  folderId: string | null;
  files: BuilderFile[];
  fileCount?: number;
  activeSandboxId: string | null;
  previewUrl: string | null;
  sandbox?: SandboxInfo | null;
  createdAt: string;
  updatedAt: string;
}

export interface BuilderVersion {
  id: string;
  projectId: string;
  label: string;
  summary: string;
  filesCount: number;
  createdAt: string;
}

export interface BuilderCredits {
  ownerUid: string;
  planId: 'gratis' | 'pro' | 'ultra';
  creditsLimit: number | null;
  creditsUsed: number;
  tokensIn: number;
  tokensOut: number;
  sandboxMinutes: number;
  sandboxMinutesLimit: number | null;
  updatedAt: string;
}

export interface BuilderStatus {
  authenticated: boolean;
  user?: { uid: string; email: string; displayName: string; isAdmin: boolean };
  allowed: boolean;
  isAdmin: boolean;
  planId: 'gratis' | 'pro' | 'ultra';
  reason: string | null;
  credits: BuilderCredits | null;
  dbError?: string | null;
  templateSpec?: ConnectionsReport['templateSpec'];
}

export interface BuilderLog {
  id: string;
  level: 'info' | 'warn' | 'error';
  source: string;
  message: string;
  createdAt: string;
}

export interface ProposedPlan {
  summary: string;
  steps: Array<{ id: string; title: string; detail: string }>;
  filesToTouch: string[];
  packagesToInstall: string[];
}

export interface FileDiffSummary {
  path: string;
  action: 'create' | 'edit' | 'delete';
  added: number;
  removed: number;
  preview: string;
}

const LOCAL_ADMIN_TOKEN_KEY = 'orbita_admin_token';
const LOCAL_USER_TOKEN_KEY = 'orbita_user_token_v1';

function getStoredToken(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

async function getHeaders(clientId: string, extra?: Record<string, string>): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'x-orbita-client': clientId,
    ...extra,
  };
  // La sesión de usuario local es la identidad principal; el token admin
  // permite además exportar/desplegar desde el constructor.
  const userToken = getStoredToken(LOCAL_USER_TOKEN_KEY);
  const adminToken = getStoredToken(LOCAL_ADMIN_TOKEN_KEY);
  const token = adminToken ?? userToken;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function jsonReq<T>(url: string, clientId: string, init?: RequestInit): Promise<T> {
  const headers = await getHeaders(
    clientId,
    init?.body ? { 'Content-Type': 'application/json' } : undefined
  );
  const res = await fetch(url, { ...init, headers: { ...headers, ...(init?.headers as Record<string, string>) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Error HTTP ${res.status}`);
  }
  return data as T;
}

export function fetchConnections(clientId: string) {
  return jsonReq<ConnectionsReport>('/api/agente/connections', clientId);
}

export function fetchBuilderStatus(clientId: string) {
  return jsonReq<BuilderStatus>('/api/agente/status', clientId);
}

export function fetchBuilderProjects(clientId: string) {
  return jsonReq<{ projects: BuilderProject[] }>('/api/agente/projects', clientId);
}

export function createBuilderProject(
  clientId: string,
  payload: { name: string; description?: string; template: 'blank' | 'tasks-auth'; folderId?: string | null }
) {
  return jsonReq<{ project: BuilderProject; sandbox: SandboxInfo | null }>('/api/agente/projects', clientId, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function duplicateBuilderProject(clientId: string, projectId: string) {
  return jsonReq<{ project: BuilderProject }>(`/api/agente/projects/${projectId}/duplicate`, clientId, {
    method: 'POST',
  });
}

export function deleteBuilderProject(clientId: string, projectId: string) {
  return jsonReq<{ ok: boolean }>(`/api/agente/projects/${projectId}`, clientId, {
    method: 'DELETE',
  });
}

export function saveBuilderFile(clientId: string, projectId: string, path: string, content: string) {
  return jsonReq<{ ok: boolean; files: BuilderFile[] }>(`/api/agente/projects/${projectId}/files`, clientId, {
    method: 'PUT',
    body: JSON.stringify({ path, content }),
  });
}

export function deleteBuilderFile(clientId: string, projectId: string, path: string) {
  return jsonReq<{ ok: boolean; files: BuilderFile[] }>(
    `/api/agente/projects/${projectId}/files?path=${encodeURIComponent(path)}`,
    clientId,
    { method: 'DELETE' }
  );
}

export function fetchBuilderVersions(clientId: string, projectId: string) {
  return jsonReq<{ versions: BuilderVersion[] }>(`/api/agente/projects/${projectId}/versions`, clientId);
}

export function restoreBuilderVersion(clientId: string, projectId: string, versionId: string) {
  return jsonReq<{ ok: boolean; project: BuilderProject }>(
    `/api/agente/projects/${projectId}/versions/${versionId}/restore`,
    clientId,
    { method: 'POST' }
  );
}

export function fetchBuilderLogs(clientId: string, projectId: string) {
  return jsonReq<{ logs: BuilderLog[] }>(`/api/agente/projects/${projectId}/logs`, clientId);
}

export function fetchDbOverview(clientId: string) {
  return jsonReq<{
    connected: boolean;
    isolationNotice: string;
    tables: Array<{ name: string; count: number; description: string }>;
  }>('/api/agente/db-overview', clientId);
}

export function startSandbox(clientId: string, projectId: string) {
  return jsonReq<{ sandbox: SandboxInfo; previewUrl: string; log: string; credits?: BuilderCredits | null }>(
    `/api/agente/projects/${projectId}/sandbox/start`,
    clientId,
    { method: 'POST' }
  );
}

export function restartSandbox(clientId: string, projectId: string) {
  return jsonReq<{ sandbox: SandboxInfo; previewUrl: string; log: string; credits?: BuilderCredits | null }>(
    `/api/agente/projects/${projectId}/sandbox/restart`,
    clientId,
    { method: 'POST' }
  );
}

export function stopSandbox(clientId: string, projectId: string) {
  return jsonReq<{ ok: boolean; elapsedMinutes: number; credits: BuilderCredits | null }>(
    `/api/agente/projects/${projectId}/sandbox/stop`,
    clientId,
    { method: 'POST' }
  );
}

export function runSandboxCommand(clientId: string, projectId: string, command: string) {
  return jsonReq<{ exitCode: number; stdout: string; stderr: string; durationMs: number }>(
    `/api/agente/projects/${projectId}/sandbox/command`,
    clientId,
    { method: 'POST', body: JSON.stringify({ command }) }
  );
}

export function requestAppPlan(
  clientId: string,
  projectId: string,
  payload: { prompt: string; imageBase64?: string; imageMimeType?: string }
) {
  return jsonReq<{ plan: ProposedPlan; credits: BuilderCredits | null }>(
    `/api/agente/projects/${projectId}/plan`,
    clientId,
    { method: 'POST', body: JSON.stringify(payload) }
  );
}

export async function runAgentStream(
  clientId: string,
  projectId: string,
  payload: { prompt: string; approvedPlan?: ProposedPlan; imageBase64?: string; imageMimeType?: string },
  signal: AbortSignal,
  onEvent: (event: string, data: Record<string, unknown>) => void
): Promise<void> {
  const headers = await getHeaders(clientId, { 'Content-Type': 'application/json' });
  const res = await fetch(`/api/agente/projects/${projectId}/run`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error || `Error HTTP ${res.status}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let currentEvent = 'message';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.startsWith('event:')) {
        currentEvent = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        const raw = line.slice(5).trim();
        if (!raw) continue;
        try {
          onEvent(currentEvent, JSON.parse(raw) as Record<string, unknown>);
        } catch {
          // ignore malformed chunk
        }
      }
    }
  }
}

export async function downloadProjectZip(clientId: string, projectId: string, fileName: string): Promise<void> {
  const headers = await getHeaders(clientId);
  const res = await fetch(`/api/agente/projects/${projectId}/zip`, { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error || 'No se pudo generar el ZIP.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 48) || 'orbita-app'}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function exportToGitHub(
  clientId: string,
  projectId: string,
  payload: { confirmed: true; repoName: string; isPrivate: boolean }
) {
  return jsonReq<{ ok: boolean; repoUrl: string; fullName: string; fileCount: number }>(
    `/api/agente/projects/${projectId}/export-github`,
    clientId,
    { method: 'POST', body: JSON.stringify(payload) }
  );
}

export function deployToVercel(
  clientId: string,
  projectId: string,
  payload: { confirmed: true; projectName: string }
) {
  return jsonReq<{ ok: boolean; deploymentId: string; url: string; inspectorUrl: string; readyState: string }>(
    `/api/agente/projects/${projectId}/deploy-vercel`,
    clientId,
    { method: 'POST', body: JSON.stringify(payload) }
  );
}
