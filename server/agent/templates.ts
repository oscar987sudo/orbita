import type { VirtualFile } from '../sandbox/types.ts';

/**
 * Plantilla base Next.js App Router + TypeScript + Tailwind (aislada, sin secretos de Órbita).
 */
export function buildBlankNextjsFiles(appName: string): VirtualFile[] {
  const safeName = appName.trim() || 'Mi App Next.js';
  return [
    {
      path: 'package.json',
      content: JSON.stringify(
        {
          name: 'orbita-nextjs-app',
          version: '0.1.0',
          private: true,
          scripts: {
            dev: 'next dev',
            build: 'next build',
            start: 'next start',
            lint: 'tsc --noEmit',
          },
          dependencies: {
            next: '15.2.4',
            react: '^19.0.0',
            'react-dom': '^19.0.0',
            zod: '^3.24.2',
          },
          devDependencies: {
            '@types/node': '^22.10.0',
            '@types/react': '^19.0.0',
            '@types/react-dom': '^19.0.0',
            autoprefixer: '^10.4.20',
            postcss: '^8.4.49',
            tailwindcss: '^3.4.17',
            typescript: '^5.7.3',
          },
        },
        null,
        2
      ),
    },
    {
      path: 'tsconfig.json',
      content: JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2022',
            lib: ['dom', 'dom.iterable', 'esnext'],
            allowJs: false,
            skipLibCheck: true,
            strict: true,
            noEmit: true,
            esModuleInterop: true,
            module: 'esnext',
            moduleResolution: 'bundler',
            resolveJsonModule: true,
            isolatedModules: true,
            jsx: 'preserve',
            incremental: true,
            plugins: [{ name: 'next' }],
            paths: { '@/*': ['./src/*'] },
          },
          include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts'],
          exclude: ['node_modules'],
        },
        null,
        2
      ),
    },
    {
      path: 'next.config.mjs',
      content: `/** @type {import('next').NextConfig} */\nconst nextConfig = {\n  reactStrictMode: true,\n};\nexport default nextConfig;\n`,
    },
    {
      path: 'postcss.config.mjs',
      content: `export default {\n  plugins: {\n    tailwindcss: {},\n    autoprefixer: {},\n  },\n};\n`,
    },
    {
      path: 'tailwind.config.ts',
      content: `import type { Config } from 'tailwindcss';\n\nconst config: Config = {\n  content: ['./src/**/*.{ts,tsx,mdx}'],\n  theme: {\n    extend: {},\n  },\n  plugins: [],\n};\nexport default config;\n`,
    },
    {
      path: '.env.example',
      content: `# Configura tu PROPIA base de datos PostgreSQL para esta aplicación.\n# Nunca reutilices las credenciales internas de Órbita.\nDATABASE_URL="postgresql://usuario:clave@host/mi_base?sslmode=require"\nSESSION_SECRET="cambia-esta-clave-por-un-valor-aleatorio-largo"\n`,
    },
    {
      path: 'src/app/globals.css',
      content: `@tailwind base;\n@tailwind components;\n@tailwind utilities;\n\nbody {\n  font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;\n}\n`,
    },
    {
      path: 'src/app/layout.tsx',
      content: `import type { Metadata } from 'next';\nimport './globals.css';\n\nexport const metadata: Metadata = {\n  title: ${JSON.stringify(safeName)},\n  description: 'Aplicación creada con Next.js, TypeScript y Tailwind.',\n};\n\nexport default function RootLayout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang="es">\n      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">{children}</body>\n    </html>\n  );\n}\n`,
    },
    {
      path: 'src/app/page.tsx',
      content: `export default function HomePage() {\n  return (\n    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-6 text-center">\n      <h1 className="text-4xl font-semibold tracking-tight text-white">${safeName.replace(/</g, '')}</h1>\n      <p className="mt-3 text-slate-400">Listo para construir tu aplicación fullstack con Next.js App Router, TypeScript y Tailwind.</p>\n    </main>\n  );\n}\n`,
    },
    {
      path: 'README.md',
      content: `# ${safeName}\n\nAplicación Next.js (App Router + TypeScript + Tailwind CSS).\n\n## Desarrollo local\n\`\`\`bash\nnpm install\nnpm run dev\n\`\`\`\n\n## Base de datos propia\nCopia \`.env.example\` a \`.env.local\` y define tu propia \`DATABASE_URL\` de PostgreSQL.\n`,
    },
  ];
}

/**
 * App de prueba completa: Gestor de Tareas con inicio de sesión real (scrypt + sesión firmada HttpOnly + validación zod).
 * Almacenamiento aislado (archivo local en el sandbox o tu propia DATABASE_URL PostgreSQL con migración SQL incluida).
 * NUNCA toca la base de datos de Órbita.
 */
export function buildTasksAuthAppFiles(appName = 'Tareas Claras'): VirtualFile[] {
  const base = buildBlankNextjsFiles(appName);
  const byPath = new Map(base.map((f) => [f.path, f.content]));

  byPath.set('package.json', JSON.stringify(
    {
      name: 'orbita-tareas-auth',
      version: '0.1.0',
      private: true,
      scripts: {
        dev: 'next dev',
        build: 'next build',
        start: 'next start',
        lint: 'tsc --noEmit',
      },
      dependencies: {
        next: '15.2.4',
        react: '^19.0.0',
        'react-dom': '^19.0.0',
        zod: '^3.24.2',
        pg: '^8.13.1',
      },
      devDependencies: {
        '@types/node': '^22.10.0',
        '@types/pg': '^8.11.10',
        '@types/react': '^19.0.0',
        '@types/react-dom': '^19.0.0',
        autoprefixer: '^10.4.20',
        postcss: '^8.4.49',
        tailwindcss: '^3.4.17',
        typescript: '^5.7.3',
      },
    },
    null,
    2
  ));

  byPath.set('db/migrations/001_init.sql', `-- Esquema SQL independiente para esta app de tareas (NO usa la BD de Órbita)
CREATE TABLE IF NOT EXISTS app_users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_tasks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  done BOOLEAN NOT NULL DEFAULT FALSE,
  priority TEXT NOT NULL DEFAULT 'media',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_app_tasks_user ON app_tasks(user_id, created_at DESC);
`);

  byPath.set('src/lib/auth.ts', `import crypto from 'node:crypto';
import { cookies } from 'next/headers';

export const SESSION_COOKIE = 'tareas_session';

function getSecret(): string {
  // Se recomienda configurar SESSION_SECRET en producción (.env.local)
  return process.env.SESSION_SECRET || 'dev-ephemeral-local-secret-change-in-prod';
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return \`\${salt}:\${hash}\`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(keyHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  exp: number;
}

export function signSession(payload: Omit<SessionPayload, 'exp'>): string {
  const full: SessionPayload = { ...payload, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 };
  const encoded = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(encoded).digest('base64url');
  return \`\${encoded}.\${sig}\`;
}

export function verifySessionToken(token?: string | null): SessionPayload | null {
  if (!token) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', getSecret()).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.userId || !parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getCurrentSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}
`);

  byPath.set('src/lib/store.ts', `import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { hashPassword } from './auth';

export interface AppUser {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: string;
}

export interface AppTask {
  id: string;
  userId: string;
  title: string;
  done: boolean;
  priority: 'alta' | 'media' | 'baja';
  createdAt: string;
}

interface LocalDbData {
  users: AppUser[];
  tasks: AppTask[];
}

const DATA_FILE = path.join(process.cwd(), '.data', 'tasks-db.json');
let pgPool: Pool | null = null;
let pgReady = false;

function hasExternalPg(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().startsWith('postgres'));
}

async function getPg(): Promise<Pool> {
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: true },
      max: 4,
    });
  }
  if (!pgReady) {
    await pgPool.query(\`
      CREATE TABLE IF NOT EXISTS app_users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS app_tasks (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        done BOOLEAN NOT NULL DEFAULT FALSE,
        priority TEXT NOT NULL DEFAULT 'media',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    \`);
    pgReady = true;
  }
  return pgPool;
}

function readLocal(): LocalDbData {
  if (!fs.existsSync(DATA_FILE)) {
    const demoId = 'usr_demo';
    const seed: LocalDbData = {
      users: [
        {
          id: demoId,
          email: 'demo@tareas.local',
          name: 'Usuario Demo',
          passwordHash: hashPassword('demo12345'),
          createdAt: new Date().toISOString(),
        },
      ],
      tasks: [
        {
          id: 'tsk_1',
          userId: demoId,
          title: 'Probar creación y filtrado de tareas',
          done: false,
          priority: 'alta',
          createdAt: new Date().toISOString(),
        },
        {
          id: 'tsk_2',
          userId: demoId,
          title: 'Configurar mi propia DATABASE_URL al desplegar',
          done: true,
          priority: 'media',
          createdAt: new Date().toISOString(),
        },
      ],
    };
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as LocalDbData;
}

function writeLocal(data: LocalDbData): void {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

export function getStorageMode(): 'postgres' | 'local-aislado' {
  return hasExternalPg() ? 'postgres' : 'local-aislado';
}

export async function findUserByEmail(email: string): Promise<AppUser | null> {
  const norm = email.trim().toLowerCase();
  if (hasExternalPg()) {
    const db = await getPg();
    const res = await db.query('SELECT * FROM app_users WHERE email = $1 LIMIT 1', [norm]);
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      email: r.email,
      name: r.name,
      passwordHash: r.password_hash,
      createdAt: new Date(r.created_at).toISOString(),
    };
  }
  return readLocal().users.find((u) => u.email === norm) ?? null;
}

export async function createUser(email: string, name: string, password: string): Promise<AppUser> {
  const norm = email.trim().toLowerCase();
  const id = \`usr_\${crypto.randomBytes(6).toString('hex')}\`;
  const passwordHash = hashPassword(password);
  const createdAt = new Date().toISOString();

  if (hasExternalPg()) {
    const db = await getPg();
    await db.query(
      'INSERT INTO app_users (id, email, name, password_hash) VALUES ($1, $2, $3, $4)',
      [id, norm, name.trim(), passwordHash]
    );
    return { id, email: norm, name: name.trim(), passwordHash, createdAt };
  }
  const db = readLocal();
  const user: AppUser = { id, email: norm, name: name.trim(), passwordHash, createdAt };
  db.users.push(user);
  writeLocal(db);
  return user;
}

export async function listTasks(userId: string): Promise<AppTask[]> {
  if (hasExternalPg()) {
    const db = await getPg();
    const res = await db.query(
      'SELECT * FROM app_tasks WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );
    return res.rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      title: r.title,
      done: Boolean(r.done),
      priority: r.priority,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }
  return readLocal().tasks.filter((t) => t.userId === userId);
}

export async function createTask(
  userId: string,
  title: string,
  priority: 'alta' | 'media' | 'baja'
): Promise<AppTask> {
  const task: AppTask = {
    id: \`tsk_\${crypto.randomBytes(6).toString('hex')}\`,
    userId,
    title: title.trim(),
    done: false,
    priority,
    createdAt: new Date().toISOString(),
  };
  if (hasExternalPg()) {
    const db = await getPg();
    await db.query(
      'INSERT INTO app_tasks (id, user_id, title, done, priority) VALUES ($1, $2, $3, $4, $5)',
      [task.id, task.userId, task.title, task.done, task.priority]
    );
    return task;
  }
  const db = readLocal();
  db.tasks.unshift(task);
  writeLocal(db);
  return task;
}

export async function toggleTask(userId: string, taskId: string, done: boolean): Promise<AppTask | null> {
  if (hasExternalPg()) {
    const db = await getPg();
    const res = await db.query(
      'UPDATE app_tasks SET done = $3 WHERE id = $1 AND user_id = $2 RETURNING *',
      [taskId, userId, done]
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      userId: r.user_id,
      title: r.title,
      done: Boolean(r.done),
      priority: r.priority,
      createdAt: new Date(r.created_at).toISOString(),
    };
  }
  const db = readLocal();
  const target = db.tasks.find((t) => t.id === taskId && t.userId === userId);
  if (!target) return null;
  target.done = done;
  writeLocal(db);
  return target;
}

export async function removeTask(userId: string, taskId: string): Promise<boolean> {
  if (hasExternalPg()) {
    const db = await getPg();
    const res = await db.query('DELETE FROM app_tasks WHERE id = $1 AND user_id = $2', [taskId, userId]);
    return (res.rowCount ?? 0) > 0;
  }
  const db = readLocal();
  const before = db.tasks.length;
  db.tasks = db.tasks.filter((t) => !(t.id === taskId && t.userId === userId));
  writeLocal(db);
  return db.tasks.length < before;
}
`);

  byPath.set('src/app/api/auth/register/route.ts', `import { NextResponse } from 'next/server';
import { z } from 'zod';
import { SESSION_COOKIE, signSession } from '@/lib/auth';
import { createUser, findUserByEmail } from '@/lib/store';

const RegisterSchema = z.object({
  name: z.string().trim().min(2).max(60),
  email: z.string().trim().email().max(120),
  password: z.string().min(6).max(100),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Datos inválidos. Verifica nombre, correo y clave (mín. 6 caracteres).' }, { status: 400 });
    }
    const existing = await findUserByEmail(parsed.data.email);
    if (existing) {
      return NextResponse.json({ error: 'Ya existe una cuenta con ese correo.' }, { status: 409 });
    }
    const user = await createUser(parsed.data.email, parsed.data.name, parsed.data.password);
    const token = signSession({ userId: user.id, email: user.email, name: user.name });
    const res = NextResponse.json({ user: { id: user.id, email: user.email, name: user.name } });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  } catch {
    return NextResponse.json({ error: 'No se pudo crear la cuenta.' }, { status: 500 });
  }
}
`);

  byPath.set('src/app/api/auth/login/route.ts', `import { NextResponse } from 'next/server';
import { z } from 'zod';
import { SESSION_COOKIE, signSession, verifyPassword } from '@/lib/auth';
import { findUserByEmail } from '@/lib/store';

const LoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Ingresa un correo y contraseña válidos.' }, { status: 400 });
    }
    const user = await findUserByEmail(parsed.data.email);
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return NextResponse.json({ error: 'Correo o contraseña incorrectos.' }, { status: 401 });
    }
    const token = signSession({ userId: user.id, email: user.email, name: user.name });
    const res = NextResponse.json({ user: { id: user.id, email: user.email, name: user.name } });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  } catch {
    return NextResponse.json({ error: 'Error al iniciar sesión.' }, { status: 500 });
  }
}
`);

  byPath.set('src/app/api/auth/logout/route.ts', `import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/auth';

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  return res;
}
`);

  byPath.set('src/app/api/auth/me/route.ts', `import { NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/auth';
import { getStorageMode } from '@/lib/store';

export async function GET() {
  const session = await getCurrentSession();
  return NextResponse.json({
    user: session ? { id: session.userId, email: session.email, name: session.name } : null,
    storageMode: getStorageMode(),
  });
}
`);

  byPath.set('src/app/api/tasks/route.ts', `import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentSession } from '@/lib/auth';
import { createTask, listTasks } from '@/lib/store';

const CreateTaskSchema = z.object({
  title: z.string().trim().min(1).max(160),
  priority: z.enum(['alta', 'media', 'baja']).default('media'),
});

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  const tasks = await listTasks(session.userId);
  return NextResponse.json({ tasks });
}

export async function POST(req: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  const parsed = CreateTaskSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: 'Título o prioridad inválidos.' }, { status: 400 });
  }
  const task = await createTask(session.userId, parsed.data.title, parsed.data.priority);
  return NextResponse.json({ task }, { status: 201 });
}
`);

  byPath.set('src/app/api/tasks/[id]/route.ts', `import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentSession } from '@/lib/auth';
import { removeTask, toggleTask } from '@/lib/store';

const PatchSchema = z.object({
  done: z.boolean(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  const { id } = await context.params;
  const parsed = PatchSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: 'Estado inválido.' }, { status: 400 });
  const updated = await toggleTask(session.userId, id, parsed.data.done);
  if (!updated) return NextResponse.json({ error: 'Tarea no encontrada.' }, { status: 404 });
  return NextResponse.json({ task: updated });
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  const { id } = await context.params;
  const ok = await removeTask(session.userId, id);
  if (!ok) return NextResponse.json({ error: 'Tarea no encontrada.' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
`);

  byPath.set('src/app/page.tsx', `'use client';

import { useEffect, useState, type FormEvent } from 'react';

interface UserInfo {
  id: string;
  email: string;
  name: string;
}

interface TaskItem {
  id: string;
  title: string;
  done: boolean;
  priority: 'alta' | 'media' | 'baja';
  createdAt: string;
}

export default function HomePage() {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [storageMode, setStorageMode] = useState<string>('local-aislado');
  const [loading, setLoading] = useState(true);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('demo@tareas.local');
  const [password, setPassword] = useState('demo12345');
  const [error, setError] = useState('');

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [priority, setPriority] = useState<'alta' | 'media' | 'baja'>('media');
  const [filter, setFilter] = useState<'todas' | 'pendientes' | 'hechas'>('todas');

  const fetchTasks = async () => {
    const res = await fetch('/api/tasks');
    if (res.ok) {
      const data = await res.json();
      setTasks(data.tasks || []);
    }
  };

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then(async (data) => {
        setStorageMode(data.storageMode || 'local-aislado');
        if (data.user) {
          setUser(data.user);
          await fetchTasks();
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleAuth = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const endpoint = authTab === 'login' ? '/api/auth/login' : '/api/auth/register';
    const payload = authTab === 'login' ? { email, password } : { name, email, password };
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Error de autenticación.');
      return;
    }
    setUser(data.user);
    await fetchTasks();
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setTasks([]);
  };

  const handleAddTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: newTitle.trim(), priority }),
    });
    if (res.ok) {
      const data = await res.json();
      setTasks((prev) => [data.task, ...prev]);
      setNewTitle('');
    }
  };

  const handleToggle = async (task: TaskItem) => {
    const res = await fetch(\`/api/tasks/\${task.id}\`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ done: !task.done }),
    });
    if (res.ok) {
      const data = await res.json();
      setTasks((prev) => prev.map((t) => (t.id === task.id ? data.task : t)));
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(\`/api/tasks/\${id}\`, { method: 'DELETE' });
    if (res.ok) {
      setTasks((prev) => prev.filter((t) => t.id !== id));
    }
  };

  const visibleTasks = tasks.filter((t) => {
    if (filter === 'pendientes') return !t.done;
    if (filter === 'hechas') return t.done;
    return true;
  });

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        Cargando…
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-7 shadow-xl">
          <h1 className="text-2xl font-semibold text-white">Tareas Claras</h1>
          <p className="mt-1 text-sm text-slate-400">
            Inicia sesión o regístrate para gestionar tus tareas privadas.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-950 p-1 text-sm">
            <button
              type="button"
              onClick={() => setAuthTab('login')}
              className={\`rounded-md py-1.5 font-medium transition \${authTab === 'login' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}\`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => setAuthTab('register')}
              className={\`rounded-md py-1.5 font-medium transition \${authTab === 'register' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}\`}
            >
              Crear cuenta
            </button>
          </div>

          <form onSubmit={handleAuth} className="mt-5 space-y-3.5">
            {authTab === 'register' && (
              <div>
                <label className="text-xs font-medium text-slate-300">Nombre</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="Tu nombre"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>
            )}
            <div>
              <label className="text-xs font-medium text-slate-300">Correo</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-300">Contraseña</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
              />
            </div>

            {error && <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</p>}

            <button
              type="submit"
              className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              {authTab === 'login' ? 'Entrar' : 'Registrarme'}
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-slate-500">
            Almacenamiento: {storageMode === 'postgres' ? 'PostgreSQL propio' : 'Base local aislada en sandbox'}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-6 py-10">
      <header className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Mis tareas</h1>
          <p className="text-xs text-slate-400">
            {user.name} ({user.email}) · {tasks.filter((t) => !t.done).length} pendientes
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
        >
          Cerrar sesión
        </button>
      </header>

      <form onSubmit={handleAddTask} className="mt-6 flex flex-wrap gap-2">
        <input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="¿Qué necesitas completar hoy?"
          className="min-w-[220px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
        />
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value as 'alta' | 'media' | 'baja')}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-200 outline-none"
        >
          <option value="alta">Alta</option>
          <option value="media">Media</option>
          <option value="baja">Baja</option>
        </select>
        <button
          type="submit"
          className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          Agregar
        </button>
      </form>

      <div className="mt-5 flex gap-2 text-xs">
        {(['todas', 'pendientes', 'hechas'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={\`rounded-md px-3 py-1.5 capitalize transition \${filter === f ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'}\`}
          >
            {f}
          </button>
        ))}
      </div>

      <ul className="mt-4 space-y-2">
        {visibleTasks.length === 0 ? (
          <li className="rounded-xl border border-dashed border-slate-800 py-10 text-center text-sm text-slate-500">
            No hay tareas en esta vista.
          </li>
        ) : (
          visibleTasks.map((task) => (
            <li
              key={task.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3"
            >
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={task.done}
                  onChange={() => handleToggle(task)}
                  className="h-4 w-4 accent-indigo-500"
                />
                <span className={\`truncate text-sm \${task.done ? 'text-slate-500 line-through' : 'text-slate-100'}\`}>
                  {task.title}
                </span>
              </label>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] capitalize text-slate-300">
                {task.priority}
              </span>
              <button
                type="button"
                onClick={() => handleDelete(task.id)}
                className="text-xs text-rose-400 hover:text-rose-300"
              >
                Borrar
              </button>
            </li>
          ))
        )}
      </ul>
    </main>
  );
}
`);

  return Array.from(byPath.entries()).map(([path, content]) => ({ path, content }));
}
