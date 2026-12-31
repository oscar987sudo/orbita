import { Sandbox } from 'e2b';
import { Pool } from 'pg';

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
}

function present(name: string): string | null {
  const raw = process.env[name];
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function checkGemini(): Promise<ConnectionCheckItem> {
  const key = present('GEMINI_API_KEY');
  if (!key) {
    return {
      key: 'GEMINI_API_KEY',
      label: 'Gemini API',
      present: false,
      connected: false,
      message: 'No está definida en el entorno del servidor.',
    };
  }
  try {
    const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {
      headers: { 'x-goog-api-key': key },
      signal: AbortSignal.timeout(8000),
    });
    return {
      key: 'GEMINI_API_KEY',
      label: 'Gemini API',
      present: true,
      connected: resp.ok,
      httpStatus: resp.status,
      message: resp.ok
        ? `Conexión verificada (HTTP ${resp.status}).`
        : `La API rechazó la verificación (HTTP ${resp.status}).`,
    };
  } catch (err) {
    return {
      key: 'GEMINI_API_KEY',
      label: 'Gemini API',
      present: true,
      connected: false,
      message: `No se pudo contactar Gemini API: ${err instanceof Error ? err.name : 'error de red'}.`,
    };
  }
}

async function checkE2B(): Promise<ConnectionCheckItem> {
  const key = present('E2B');
  if (!key) {
    return {
      key: 'E2B',
      label: 'E2B Sandboxes',
      present: false,
      connected: false,
      message: 'No está definida en el entorno del servidor.',
    };
  }
  try {
    // Non-destructive read: list active sandboxes (zero sandbox creation cost)
    const paginator = Sandbox.list({ apiKey: key, limit: 1 });
    await paginator.nextItems();
    return {
      key: 'E2B',
      label: 'E2B Sandboxes',
      present: true,
      connected: true,
      httpStatus: 200,
      message: 'Conexión autenticada con E2B (listado sin costo verificado).',
    };
  } catch (err) {
    const status = (err as { statusCode?: number })?.statusCode;
    return {
      key: 'E2B',
      label: 'E2B Sandboxes',
      present: true,
      connected: false,
      httpStatus: status,
      message: status
        ? `E2B rechazó la autenticación (HTTP ${status}).`
        : `Error al verificar E2B (${err instanceof Error ? err.name : 'desconocido'}).`,
    };
  }
}

async function checkVercel(): Promise<ConnectionCheckItem> {
  const token = present('VERCEL');
  if (!token) {
    return {
      key: 'VERCEL',
      label: 'Vercel Deploy',
      present: false,
      connected: false,
      message: 'No está definida en el entorno del servidor.',
    };
  }
  try {
    const resp = await fetch('https://api.vercel.com/v2/user', {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    });
    return {
      key: 'VERCEL',
      label: 'Vercel Deploy',
      present: true,
      connected: resp.ok,
      httpStatus: resp.status,
      message: resp.ok
        ? `Token de Vercel verificado (HTTP ${resp.status}).`
        : `Vercel rechazó el token (HTTP ${resp.status}).`,
    };
  } catch (err) {
    return {
      key: 'VERCEL',
      label: 'Vercel Deploy',
      present: true,
      connected: false,
      message: `No se pudo contactar Vercel (${err instanceof Error ? err.name : 'error de red'}).`,
    };
  }
}

async function checkGitHub(): Promise<ConnectionCheckItem> {
  const token = present('GITHUB');
  if (!token) {
    return {
      key: 'GITHUB',
      label: 'GitHub Export',
      present: false,
      connected: false,
      message: 'No está definida en el entorno del servidor.',
    };
  }
  try {
    const resp = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'orbita-app-builder',
      },
      signal: AbortSignal.timeout(8000),
    });
    return {
      key: 'GITHUB',
      label: 'GitHub Export',
      present: true,
      connected: resp.ok,
      httpStatus: resp.status,
      message: resp.ok
        ? `Token de GitHub verificado (HTTP ${resp.status}).`
        : `GitHub rechazó el token (HTTP ${resp.status}).`,
    };
  } catch (err) {
    return {
      key: 'GITHUB',
      label: 'GitHub Export',
      present: true,
      connected: false,
      message: `No se pudo contactar GitHub (${err instanceof Error ? err.name : 'error de red'}).`,
    };
  }
}

async function checkDatabase(): Promise<ConnectionCheckItem> {
  const url = present('DATABASE_URL');
  if (!url) {
    return {
      key: 'DATABASE_URL',
      label: 'Neon PostgreSQL',
      present: false,
      connected: false,
      message: 'No está definida en el entorno del servidor.',
    };
  }
  const pool = new Pool({
    connectionString: url,
    ssl: url.includes('localhost') || url.includes('127.0.0.1') ? false : { rejectUnauthorized: true },
    connectionTimeoutMillis: 8000,
    max: 1,
  });
  try {
    const res = await pool.query('SELECT 1 AS ok');
    const ok = res.rows?.[0]?.ok === 1;
    return {
      key: 'DATABASE_URL',
      label: 'Neon PostgreSQL',
      present: true,
      connected: ok,
      message: ok ? 'Conexión TLS verificada (SELECT 1).' : 'Respuesta inesperada de la base de datos.',
    };
  } catch (err) {
    // Never include connection string or driver messages that could leak host/user
    const code = (err as { code?: string })?.code;
    return {
      key: 'DATABASE_URL',
      label: 'Neon PostgreSQL',
      present: true,
      connected: false,
      message: code
        ? `No se pudo conectar a PostgreSQL (código ${code}).`
        : 'No se pudo conectar a PostgreSQL. Verifica TLS y la cadena de conexión.',
    };
  } finally {
    await pool.end().catch(() => undefined);
  }
}

export async function verifyAllConnections(): Promise<ConnectionsReport> {
  const items = await Promise.all([
    checkGemini(),
    checkE2B(),
    checkVercel(),
    checkGitHub(),
    checkDatabase(),
  ]);
  return {
    checkedAt: new Date().toISOString(),
    allConnected: items.every((item) => item.connected),
    items,
  };
}
