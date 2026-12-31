import path from 'node:path';
import { Sandbox } from 'e2b';
import {
  normalizeProjectPath,
  sanitizeSandboxFileContent,
  type CommandResult,
  type SandboxInfo,
  type SandboxProvider,
  type VirtualFile,
} from './types.ts';

const SANDBOX_ROOT = '/home/user/app';
const DEFAULT_TIMEOUT_MS = 15 * 60 * 1000; // 15 min hard cap
const IDLE_LIMIT_MS = 12 * 60 * 1000; // 12 min idle auto-shutdown
const TARGET_MEMORY_MB = 2048; // >= 2 GB RAM for Next.js
const TARGET_CPU_COUNT = 2;

export const E2B_NEXTJS_TEMPLATE_SPEC = {
  templateName: 'orbita-nextjs-2gb',
  baseImage: 'node:22-bookworm',
  memoryMB: TARGET_MEMORY_MB,
  cpuCount: TARGET_CPU_COUNT,
  workdir: SANDBOX_ROOT,
  port: 3000,
  description: 'Plantilla E2B para Next.js App Router + TypeScript + Tailwind con 2 GB de RAM y sin secretos de Órbita.',
  dockerfile: `FROM node:22-bookworm
WORKDIR /home/user/app
RUN apt-get update && apt-get install -y --no-install-recommends git curl && rm -rf /var/lib/apt/lists/*
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
EXPOSE 3000`,
};

interface ActiveEntry {
  projectId: string;
  ownerUid: string;
  sandbox: Sandbox;
  memoryMB: number;
  cpuCount: number;
  previewUrl: string | null;
  startedAt: number;
  lastActiveAt: number;
}

function getE2BApiKey(): string {
  const key = process.env.E2B?.trim();
  if (!key) {
    throw new Error('El secreto E2B no está configurado en el servidor.');
  }
  return key;
}

function safeRemotePath(relativePath: string): string {
  const normalized = normalizeProjectPath(relativePath);
  const full = path.posix.join(SANDBOX_ROOT, normalized);
  if (full !== SANDBOX_ROOT && !full.startsWith(`${SANDBOX_ROOT}/`)) {
    throw new Error(`Escape de ruta bloqueado: ${relativePath}`);
  }
  return full;
}

function shellEscape(arg: string): string {
  return `'${arg.replace(/'/g, `'\\''`)}'`;
}

export class E2BSandboxProvider implements SandboxProvider {
  readonly name = 'e2b' as const;
  private sessions = new Map<string, ActiveEntry>();
  private creating = new Map<string, Promise<ActiveEntry>>();

  getInfo(projectId: string): SandboxInfo | null {
    const entry = this.sessions.get(projectId);
    if (!entry) return null;
    return {
      sandboxId: entry.sandbox.sandboxId,
      provider: 'e2b',
      status: 'running',
      previewUrl: entry.previewUrl,
      memoryMB: entry.memoryMB,
      cpuCount: entry.cpuCount,
      startedAt: new Date(entry.startedAt).toISOString(),
      lastActiveAt: new Date(entry.lastActiveAt).toISOString(),
    };
  }

  private async getOrFail(projectId: string): Promise<ActiveEntry> {
    const entry = this.sessions.get(projectId);
    if (!entry) {
      throw new Error('El sandbox de este proyecto no está iniciado. Pulsa "Iniciar vista previa" primero.');
    }
    entry.lastActiveAt = Date.now();
    await entry.sandbox.setTimeout(DEFAULT_TIMEOUT_MS).catch(() => undefined);
    return entry;
  }

  async ensureSandbox(projectId: string, ownerUid: string, files: VirtualFile[]): Promise<SandboxInfo> {
    const existing = this.sessions.get(projectId);
    if (existing) {
      try {
        await existing.sandbox.setTimeout(DEFAULT_TIMEOUT_MS);
        existing.lastActiveAt = Date.now();
        return this.getInfo(projectId)!;
      } catch {
        this.sessions.delete(projectId);
      }
    }

    const inflight = this.creating.get(projectId);
    if (inflight) {
      await inflight;
      return this.getInfo(projectId)!;
    }

    const createTask = (async (): Promise<ActiveEntry> => {
      const apiKey = getE2BApiKey();
      const customTemplate = process.env.E2B_NEXTJS_TEMPLATE?.trim();
      let sandbox: Sandbox;
      let memoryMB = TARGET_MEMORY_MB;
      let cpuCount = TARGET_CPU_COUNT;

      // Safe sandbox env: NEVER pass Órbita secrets!
      const safeEnvs: Record<string, string> = {
        NODE_ENV: 'development',
        PORT: '3000',
        HOSTNAME: '0.0.0.0',
        NEXT_TELEMETRY_DISABLED: '1',
      };

      const baseOpts = {
        apiKey,
        timeoutMs: DEFAULT_TIMEOUT_MS,
        envs: safeEnvs,
        metadata: {
          app: 'orbita-builder',
          projectId,
        },
      };

      try {
        sandbox = customTemplate
          ? await Sandbox.create(customTemplate, {
              ...baseOpts,
              memoryMB: TARGET_MEMORY_MB,
              cpuCount: TARGET_CPU_COUNT,
            })
          : await Sandbox.create({
              ...baseOpts,
              memoryMB: TARGET_MEMORY_MB,
              cpuCount: TARGET_CPU_COUNT,
            });
      } catch {
        // Fallback when base template enforces fixed memory/CPU on the account tier
        sandbox = customTemplate
          ? await Sandbox.create(customTemplate, baseOpts)
          : await Sandbox.create(baseOpts);
        try {
          const info = await sandbox.getInfo();
          if (typeof (info as { memoryMB?: number }).memoryMB === 'number') {
            memoryMB = (info as { memoryMB: number }).memoryMB;
          }
          if (typeof (info as { cpuCount?: number }).cpuCount === 'number') {
            cpuCount = (info as { cpuCount: number }).cpuCount;
          }
        } catch {
          memoryMB = TARGET_MEMORY_MB;
          cpuCount = TARGET_CPU_COUNT;
        }
      }

      const now = Date.now();
      const entry: ActiveEntry = {
        projectId,
        ownerUid,
        sandbox,
        memoryMB,
        cpuCount,
        previewUrl: null,
        startedAt: now,
        lastActiveAt: now,
      };
      this.sessions.set(projectId, entry);

      // Prepare project directory and write initial files
      await sandbox.commands.run(`mkdir -p ${shellEscape(SANDBOX_ROOT)}`, { timeoutMs: 20_000 });
      await this.syncFiles(projectId, files);
      return entry;
    })();

    this.creating.set(projectId, createTask);
    try {
      await createTask;
      return this.getInfo(projectId)!;
    } finally {
      this.creating.delete(projectId);
    }
  }

  async syncFiles(projectId: string, files: VirtualFile[]): Promise<void> {
    const entry = await this.getOrFail(projectId);
    const writes: Array<{ path: string; data: string }> = [];
    for (const f of files) {
      const normalized = normalizeProjectPath(f.path);
      const safeContent = sanitizeSandboxFileContent(normalized, f.content);
      writes.push({
        path: safeRemotePath(normalized),
        data: safeContent,
      });
    }
    if (writes.length === 0) return;

    // Ensure parent directories exist cleanly
    const dirs = Array.from(
      new Set(
        writes
          .map((w) => path.posix.dirname(w.path))
          .filter((d) => d && d !== SANDBOX_ROOT)
      )
    );
    if (dirs.length > 0) {
      const mkdirCmd = `mkdir -p ${dirs.map(shellEscape).join(' ')}`;
      await entry.sandbox.commands.run(mkdirCmd, { timeoutMs: 20_000 });
    }

    // Batch upload files via E2B filesystem API
    await entry.sandbox.files.write(writes);
  }

  async listFiles(projectId: string, dir = ''): Promise<string[]> {
    const entry = await this.getOrFail(projectId);
    const targetDir = dir ? safeRemotePath(dir) : SANDBOX_ROOT;
    const res = await entry.sandbox.commands.run(
      `find ${shellEscape(targetDir)} -maxdepth 5 -not -path '*/node_modules*' -not -path '*/.next*' -not -path '*/.git*' -type f | sort`,
      { timeoutMs: 15_000 }
    );
    return res.stdout
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((abs) => abs.replace(`${SANDBOX_ROOT}/`, ''));
  }

  async readFile(projectId: string, relativePath: string): Promise<string> {
    const entry = await this.getOrFail(projectId);
    return entry.sandbox.files.read(safeRemotePath(relativePath));
  }

  async writeFile(projectId: string, relativePath: string, content: string): Promise<void> {
    const entry = await this.getOrFail(projectId);
    const normalized = normalizeProjectPath(relativePath);
    const safeContent = sanitizeSandboxFileContent(normalized, content);
    const full = safeRemotePath(normalized);
    await entry.sandbox.commands.run(`mkdir -p ${shellEscape(path.posix.dirname(full))}`, {
      timeoutMs: 10_000,
    });
    await entry.sandbox.files.write(full, safeContent);
  }

  async deleteFile(projectId: string, relativePath: string): Promise<void> {
    const entry = await this.getOrFail(projectId);
    const full = safeRemotePath(relativePath);
    await entry.sandbox.commands.run(`rm -rf ${shellEscape(full)}`, { timeoutMs: 10_000 });
  }

  async runCommand(projectId: string, command: string, timeoutMs = 120_000): Promise<CommandResult> {
    const entry = await this.getOrFail(projectId);
    const started = Date.now();
    try {
      const res = await entry.sandbox.commands.run(command, {
        cwd: SANDBOX_ROOT,
        timeoutMs: Math.min(timeoutMs, 180_000),
      });
      return {
        exitCode: res.exitCode ?? 0,
        stdout: (res.stdout ?? '').slice(0, 24_000),
        stderr: (res.stderr ?? '').slice(0, 24_000),
        durationMs: Date.now() - started,
      };
    } catch (err) {
      const cmdErr = err as { exitCode?: number; stdout?: string; stderr?: string; message?: string };
      return {
        exitCode: typeof cmdErr.exitCode === 'number' ? cmdErr.exitCode : 1,
        stdout: (cmdErr.stdout ?? '').slice(0, 24_000),
        stderr: (cmdErr.stderr ?? cmdErr.message ?? 'Error al ejecutar comando en sandbox').slice(0, 24_000),
        durationMs: Date.now() - started,
      };
    }
  }

  async installPackages(projectId: string, packages: string[]): Promise<CommandResult> {
    const safePkgs = packages
      .map((p) => p.trim())
      .filter((p) => /^[a-zA-Z0-9@._/-]+$/.test(p));
    if (safePkgs.length === 0) {
      return { exitCode: 0, stdout: 'No hay paquetes válidos para instalar.', stderr: '', durationMs: 0 };
    }
    return this.runCommand(
      projectId,
      `npm install --no-audit --no-fund ${safePkgs.map(shellEscape).join(' ')}`,
      150_000
    );
  }

  async startDevServer(projectId: string): Promise<{ previewUrl: string; log: string }> {
    const entry = await this.getOrFail(projectId);
    // Ensure node_modules exists before starting dev server
    const checkMods = await this.runCommand(
      projectId,
      'test -d node_modules/next && echo OK || echo MISSING',
      15_000
    );
    let log = '';
    if (!checkMods.stdout.includes('OK')) {
      const installRes = await this.runCommand(
        projectId,
        'npm install --no-audit --no-fund',
        180_000
      );
      log += `[npm install] exit=${installRes.exitCode}\n${installRes.stdout}\n${installRes.stderr}\n`;
      if (installRes.exitCode !== 0) {
        throw new Error(`Error instalando dependencias:\n${installRes.stderr || installRes.stdout}`.slice(0, 1200));
      }
    }

    // Stop any previous dev server cleanly
    await this.runCommand(projectId, "pkill -f 'next dev' || true; pkill -f 'next-server' || true", 10_000);

    // Start Next.js dev server detached logging to /tmp/orbita-next.log
    await entry.sandbox.commands.run(
      `cd ${shellEscape(SANDBOX_ROOT)} && nohup env PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1 npm run dev -- --hostname 0.0.0.0 --port 3000 > /tmp/orbita-next.log 2>&1 < /dev/null &`,
      { timeoutMs: 15_000 }
    );

    // Wait up to 45s for localhost:3000 to respond
    let ready = false;
    for (let i = 0; i < 30; i++) {
      const probe = await this.runCommand(
        projectId,
        'curl -s -o /dev/null -w "%{http_code}" --max-time 2 http://127.0.0.1:3000 || echo 000',
        8_000
      );
      const code = probe.stdout.trim();
      if (code && code !== '000' && !code.startsWith('502')) {
        ready = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 1500));
    }

    const tail = await this.runCommand(projectId, 'tail -n 60 /tmp/orbita-next.log || true', 10_000);
    log += tail.stdout;

    const host = entry.sandbox.getHost(3000);
    const previewUrl = `https://${host}`;
    entry.previewUrl = ready ? previewUrl : previewUrl;
    entry.lastActiveAt = Date.now();
    return {
      previewUrl,
      log: ready ? log : `[Aviso: el servidor tardó en responder]\n${log}`,
    };
  }

  async restartDevServer(projectId: string): Promise<{ previewUrl: string; log: string }> {
    return this.startDevServer(projectId);
  }

  async stopSandbox(projectId: string): Promise<{ stopped: boolean; elapsedMinutes: number }> {
    const entry = this.sessions.get(projectId);
    if (!entry) return { stopped: false, elapsedMinutes: 0 };
    this.sessions.delete(projectId);
    const elapsedMinutes = Math.max(0.05, (Date.now() - entry.startedAt) / 60_000);
    await entry.sandbox.kill().catch(() => undefined);
    return { stopped: true, elapsedMinutes: Math.round(elapsedMinutes * 100) / 100 };
  }

  async reapIdleSandboxes(
    maxIdleMs = IDLE_LIMIT_MS
  ): Promise<Array<{ projectId: string; ownerUid: string; elapsedMinutes: number }>> {
    const now = Date.now();
    const reaped: Array<{ projectId: string; ownerUid: string; elapsedMinutes: number }> = [];
    for (const [projectId, entry] of this.sessions.entries()) {
      if (now - entry.lastActiveAt >= maxIdleMs) {
        const res = await this.stopSandbox(projectId);
        if (res.stopped) {
          reaped.push({ projectId, ownerUid: entry.ownerUid, elapsedMinutes: res.elapsedMinutes });
        }
      }
    }
    return reaped;
  }
}

export const sandboxProvider: SandboxProvider = new E2BSandboxProvider();
