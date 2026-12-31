export interface VirtualFile {
  path: string; // normalized relative path inside project root, e.g. "src/app/page.tsx"
  content: string;
}

export interface CommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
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

export interface SandboxProvider {
  readonly name: 'e2b';
  ensureSandbox(projectId: string, ownerUid: string, files: VirtualFile[]): Promise<SandboxInfo>;
  getInfo(projectId: string): SandboxInfo | null;
  syncFiles(projectId: string, files: VirtualFile[]): Promise<void>;
  listFiles(projectId: string, dir?: string): Promise<string[]>;
  readFile(projectId: string, relativePath: string): Promise<string>;
  writeFile(projectId: string, relativePath: string, content: string): Promise<void>;
  deleteFile(projectId: string, relativePath: string): Promise<void>;
  runCommand(projectId: string, command: string, timeoutMs?: number): Promise<CommandResult>;
  installPackages(projectId: string, packages: string[]): Promise<CommandResult>;
  startDevServer(projectId: string): Promise<{ previewUrl: string; log: string }>;
  restartDevServer(projectId: string): Promise<{ previewUrl: string; log: string }>;
  stopSandbox(projectId: string): Promise<{ stopped: boolean; elapsedMinutes: number }>;
  reapIdleSandboxes(maxIdleMs?: number): Promise<Array<{ projectId: string; ownerUid: string; elapsedMinutes: number }>>;
}

export function normalizeProjectPath(raw: string): string {
  const cleaned = raw.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+/g, '/').trim();
  if (!cleaned) {
    throw new Error('Ruta de archivo vacía.');
  }
  const segments = cleaned.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') {
      throw new Error(`Ruta no permitida: ${raw}`);
    }
  }
  if (cleaned.startsWith('.git/') || cleaned === '.git' || cleaned.startsWith('node_modules/')) {
    throw new Error(`Ruta protegida no editable: ${raw}`);
  }
  if (cleaned.length > 240) {
    throw new Error('Ruta demasiado larga.');
  }
  return cleaned;
}

const FORBIDDEN_SECRET_KEYS = ['GEMINI_API_KEY', 'E2B', 'VERCEL', 'GITHUB', 'DATABASE_URL', 'ALLOW_PAID_CARBON'];

export function sanitizeSandboxFileContent(relativePath: string, content: string): string {
  const lower = relativePath.toLowerCase();
  if (lower.endsWith('.env') || lower.endsWith('.env.local') || lower.endsWith('.env.production')) {
    const hasSecretVal = FORBIDDEN_SECRET_KEYS.some((k) => {
      const envVal = process.env[k]?.trim();
      return envVal && envVal.length >= 10 && content.includes(envVal);
    });
    if (hasSecretVal) {
      throw new Error('Bloqueado por seguridad: intento de copiar un secreto de Órbita al sandbox.');
    }
  }
  // Double-check against accidental leak of any server secret value into any file
  for (const k of FORBIDDEN_SECRET_KEYS) {
    const envVal = process.env[k]?.trim();
    if (envVal && envVal.length >= 12 && content.includes(envVal)) {
      throw new Error(`Bloqueado por seguridad: el archivo ${relativePath} contiene un secreto del servidor.`);
    }
  }
  return content;
}
