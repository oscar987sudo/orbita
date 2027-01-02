import crypto from 'node:crypto';
import { Pool } from 'pg';
import type { VirtualFile } from '../sandbox/types.ts';

export interface AgentProjectRecord {
  id: string;
  ownerUid: string;
  ownerEmail: string;
  name: string;
  description: string;
  folderId: string | null;
  files: VirtualFile[];
  activeSandboxId: string | null;
  previewUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AgentVersionRecord {
  id: string;
  projectId: string;
  ownerUid: string;
  label: string;
  summary: string;
  filesCount: number;
  createdAt: string;
  files?: VirtualFile[];
}

export interface AgentCreditsRecord {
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

export const AGENT_PLAN_LIMITS = {
  pro: { credits: 2_000_000, sandboxMinutes: 600 },
  ultra: { credits: 8_000_000, sandboxMinutes: 2_400 },
} as const;

export function getAgentPlanLimits(planId: 'gratis' | 'pro' | 'ultra') {
  if (planId === 'ultra') return AGENT_PLAN_LIMITS.ultra;
  if (planId === 'pro') return AGENT_PLAN_LIMITS.pro;
  return { credits: 0, sandboxMinutes: 0 };
}

export interface AgentLogRecord {
  id: string;
  projectId: string;
  ownerUid: string;
  level: 'info' | 'warn' | 'error';
  source: 'agente' | 'sandbox' | 'compilador' | 'exportacion' | 'bd';
  message: string;
  createdAt: string;
}

let pool: Pool | null = null;
let initialized = false;
let initPromise: Promise<void> | null = null;

function getPool(): Pool {
  if (pool) return pool;
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error('DATABASE_URL no está configurada en el servidor.');
  }
  pool = new Pool({
    connectionString,
    ssl:
      connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: true },
    max: 6,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  return pool;
}

export async function ensureAgentSchema(): Promise<void> {
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const db = getPool();
    await db.query(`
      CREATE TABLE IF NOT EXISTS orbita_agent_projects (
        id TEXT PRIMARY KEY,
        owner_uid TEXT NOT NULL,
        owner_email TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        folder_id TEXT NULL,
        files_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        active_sandbox_id TEXT NULL,
        preview_url TEXT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_orbita_agent_projects_owner ON orbita_agent_projects (owner_uid, updated_at DESC);

      CREATE TABLE IF NOT EXISTS orbita_agent_versions (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES orbita_agent_projects(id) ON DELETE CASCADE,
        owner_uid TEXT NOT NULL,
        label TEXT NOT NULL,
        summary TEXT NOT NULL DEFAULT '',
        files_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_orbita_agent_versions_project ON orbita_agent_versions (project_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS orbita_agent_credits (
        owner_uid TEXT PRIMARY KEY,
        plan_id TEXT NOT NULL DEFAULT 'gratis',
        credits_limit INTEGER NULL,
        credits_used INTEGER NOT NULL DEFAULT 0,
        tokens_in BIGINT NOT NULL DEFAULT 0,
        tokens_out BIGINT NOT NULL DEFAULT 0,
        sandbox_minutes DOUBLE PRECISION NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS orbita_agent_logs (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES orbita_agent_projects(id) ON DELETE CASCADE,
        owner_uid TEXT NOT NULL,
        level TEXT NOT NULL,
        source TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_orbita_agent_logs_project ON orbita_agent_logs (project_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS orbita_agent_exports (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES orbita_agent_projects(id) ON DELETE CASCADE,
        owner_uid TEXT NOT NULL,
        target TEXT NOT NULL,
        target_url TEXT NULL,
        status TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    initialized = true;
  })().finally(() => {
    initPromise = null;
  });

  return initPromise;
}

function mapProjectRow(row: Record<string, unknown>): AgentProjectRecord {
  const filesRaw = Array.isArray(row.files_json) ? row.files_json : [];
  const files: VirtualFile[] = filesRaw
    .filter((f): f is { path: string; content: string } => Boolean(f && typeof f === 'object' && typeof (f as { path?: unknown }).path === 'string'))
    .map((f) => ({ path: f.path, content: typeof f.content === 'string' ? f.content : '' }));

  return {
    id: String(row.id),
    ownerUid: String(row.owner_uid),
    ownerEmail: String(row.owner_email),
    name: String(row.name),
    description: String(row.description ?? ''),
    folderId: row.folder_id ? String(row.folder_id) : null,
    files,
    activeSandboxId: row.active_sandbox_id ? String(row.active_sandbox_id) : null,
    previewUrl: row.preview_url ? String(row.preview_url) : null,
    createdAt: new Date(row.created_at as string).toISOString(),
    updatedAt: new Date(row.updated_at as string).toISOString(),
  };
}

export async function listProjectsForUser(ownerUid: string): Promise<AgentProjectRecord[]> {
  await ensureAgentSchema();
  const res = await getPool().query(
    `SELECT * FROM orbita_agent_projects WHERE owner_uid = $1 ORDER BY updated_at DESC LIMIT 60`,
    [ownerUid]
  );
  return res.rows.map(mapProjectRow);
}

export async function getProjectForUser(projectId: string, ownerUid: string): Promise<AgentProjectRecord | null> {
  await ensureAgentSchema();
  const res = await getPool().query(
    `SELECT * FROM orbita_agent_projects WHERE id = $1 AND owner_uid = $2 LIMIT 1`,
    [projectId, ownerUid]
  );
  return res.rows[0] ? mapProjectRow(res.rows[0]) : null;
}

export async function createProject(params: {
  ownerUid: string;
  ownerEmail: string;
  name: string;
  description?: string;
  folderId?: string | null;
  files: VirtualFile[];
}): Promise<AgentProjectRecord> {
  await ensureAgentSchema();
  const id = `prj_${crypto.randomBytes(6).toString('hex')}`;
  const res = await getPool().query(
    `INSERT INTO orbita_agent_projects (id, owner_uid, owner_email, name, description, folder_id, files_json)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
     RETURNING *`,
    [
      id,
      params.ownerUid,
      params.ownerEmail,
      params.name.slice(0, 100),
      (params.description ?? '').slice(0, 600),
      params.folderId ?? null,
      JSON.stringify(params.files),
    ]
  );
  await createVersionSnapshot({
    projectId: id,
    ownerUid: params.ownerUid,
    label: 'Inicio del proyecto',
    summary: `Plantilla inicial con ${params.files.length} archivos.`,
    files: params.files,
  });
  return mapProjectRow(res.rows[0]);
}

export async function updateProjectFiles(
  projectId: string,
  ownerUid: string,
  files: VirtualFile[],
  meta?: { name?: string; description?: string; folderId?: string | null; activeSandboxId?: string | null; previewUrl?: string | null }
): Promise<AgentProjectRecord | null> {
  await ensureAgentSchema();
  const existing = await getProjectForUser(projectId, ownerUid);
  if (!existing) return null;

  const res = await getPool().query(
    `UPDATE orbita_agent_projects
     SET name = $3,
         description = $4,
         folder_id = $5,
         files_json = $6::jsonb,
         active_sandbox_id = $7,
         preview_url = $8,
         updated_at = NOW()
     WHERE id = $1 AND owner_uid = $2
     RETURNING *`,
    [
      projectId,
      ownerUid,
      (meta?.name ?? existing.name).slice(0, 100),
      (meta?.description ?? existing.description).slice(0, 600),
      meta?.folderId !== undefined ? meta.folderId : existing.folderId,
      JSON.stringify(files),
      meta?.activeSandboxId !== undefined ? meta.activeSandboxId : existing.activeSandboxId,
      meta?.previewUrl !== undefined ? meta.previewUrl : existing.previewUrl,
    ]
  );
  return res.rows[0] ? mapProjectRow(res.rows[0]) : null;
}

export async function deleteProject(projectId: string, ownerUid: string): Promise<boolean> {
  await ensureAgentSchema();
  const res = await getPool().query(
    `DELETE FROM orbita_agent_projects WHERE id = $1 AND owner_uid = $2`,
    [projectId, ownerUid]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function createVersionSnapshot(params: {
  projectId: string;
  ownerUid: string;
  label: string;
  summary: string;
  files: VirtualFile[];
}): Promise<AgentVersionRecord> {
  await ensureAgentSchema();
  const id = `ver_${crypto.randomBytes(6).toString('hex')}`;
  const res = await getPool().query(
    `INSERT INTO orbita_agent_versions (id, project_id, owner_uid, label, summary, files_json)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)
     RETURNING id, project_id, owner_uid, label, summary, jsonb_array_length(files_json) AS files_count, created_at`,
    [
      id,
      params.projectId,
      params.ownerUid,
      params.label.slice(0, 120),
      params.summary.slice(0, 400),
      JSON.stringify(params.files),
    ]
  );
  const row = res.rows[0];
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    ownerUid: String(row.owner_uid),
    label: String(row.label),
    summary: String(row.summary ?? ''),
    filesCount: Number(row.files_count ?? 0),
    createdAt: new Date(row.created_at as string).toISOString(),
  };
}

export async function listVersions(projectId: string, ownerUid: string): Promise<AgentVersionRecord[]> {
  await ensureAgentSchema();
  const res = await getPool().query(
    `SELECT id, project_id, owner_uid, label, summary, jsonb_array_length(files_json) AS files_count, created_at
     FROM orbita_agent_versions
     WHERE project_id = $1 AND owner_uid = $2
     ORDER BY created_at DESC
     LIMIT 40`,
    [projectId, ownerUid]
  );
  return res.rows.map((row) => ({
    id: String(row.id),
    projectId: String(row.project_id),
    ownerUid: String(row.owner_uid),
    label: String(row.label),
    summary: String(row.summary ?? ''),
    filesCount: Number(row.files_count ?? 0),
    createdAt: new Date(row.created_at as string).toISOString(),
  }));
}

export async function getVersionFiles(
  projectId: string,
  versionId: string,
  ownerUid: string
): Promise<VirtualFile[] | null> {
  await ensureAgentSchema();
  const res = await getPool().query(
    `SELECT files_json FROM orbita_agent_versions WHERE id = $1 AND project_id = $2 AND owner_uid = $3 LIMIT 1`,
    [versionId, projectId, ownerUid]
  );
  if (!res.rows[0]) return null;
  const raw = res.rows[0].files_json;
  return Array.isArray(raw) ? (raw as VirtualFile[]) : [];
}

export async function appendAgentLog(params: {
  projectId: string;
  ownerUid: string;
  level: 'info' | 'warn' | 'error';
  source: 'agente' | 'sandbox' | 'compilador' | 'exportacion' | 'bd';
  message: string;
}): Promise<void> {
  try {
    await ensureAgentSchema();
    const id = `log_${crypto.randomBytes(5).toString('hex')}`;
    await getPool().query(
      `INSERT INTO orbita_agent_logs (id, project_id, owner_uid, level, source, message)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, params.projectId, params.ownerUid, params.level, params.source, params.message.slice(0, 4000)]
    );
  } catch {
    // non-fatal log error
  }
}

export async function listAgentLogs(projectId: string, ownerUid: string): Promise<AgentLogRecord[]> {
  await ensureAgentSchema();
  const res = await getPool().query(
    `SELECT id, project_id, owner_uid, level, source, message, created_at
     FROM orbita_agent_logs
     WHERE project_id = $1 AND owner_uid = $2
     ORDER BY created_at DESC
     LIMIT 120`,
    [projectId, ownerUid]
  );
  return res.rows.map((row) => ({
    id: String(row.id),
    projectId: String(row.project_id),
    ownerUid: String(row.owner_uid),
    level: (row.level === 'error' || row.level === 'warn' ? row.level : 'info'),
    source: String(row.source) as AgentLogRecord['source'],
    message: String(row.message),
    createdAt: new Date(row.created_at as string).toISOString(),
  }));
}

export async function recordExportEvent(params: {
  projectId: string;
  ownerUid: string;
  target: 'github' | 'vercel' | 'zip';
  targetUrl?: string | null;
  status: 'ok' | 'error';
}): Promise<void> {
  try {
    await ensureAgentSchema();
    const id = `exp_${crypto.randomBytes(5).toString('hex')}`;
    await getPool().query(
      `INSERT INTO orbita_agent_exports (id, project_id, owner_uid, target, target_url, status)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, params.projectId, params.ownerUid, params.target, params.targetUrl ?? null, params.status]
    );
  } catch {
    // non-fatal
  }
}

export async function getOrCreateCredits(ownerUid: string, defaultPlan: 'gratis' | 'pro' | 'ultra'): Promise<AgentCreditsRecord> {
  await ensureAgentSchema();
  const existing = await getPool().query(
    `SELECT * FROM orbita_agent_credits WHERE owner_uid = $1 LIMIT 1`,
    [ownerUid]
  );
  if (existing.rows[0]) {
    const r = existing.rows[0];
    const planId = (r.plan_id === 'pro' || r.plan_id === 'ultra' ? r.plan_id : 'gratis') as 'gratis' | 'pro' | 'ultra';
    return {
      ownerUid: String(r.owner_uid),
      planId,
      creditsLimit: r.credits_limit === null || r.credits_limit === undefined ? getAgentPlanLimits(planId).credits : Number(r.credits_limit),
      creditsUsed: Number(r.credits_used ?? 0),
      tokensIn: Number(r.tokens_in ?? 0),
      tokensOut: Number(r.tokens_out ?? 0),
      sandboxMinutes: Math.round(Number(r.sandbox_minutes ?? 0) * 100) / 100,
      sandboxMinutesLimit: getAgentPlanLimits(planId).sandboxMinutes,
      updatedAt: new Date(r.updated_at as string).toISOString(),
    };
  }
  const inserted = await getPool().query(
    `INSERT INTO orbita_agent_credits (owner_uid, plan_id, credits_limit, credits_used, tokens_in, tokens_out, sandbox_minutes)
     VALUES ($1, $2, $3, 0, 0, 0, 0)
     RETURNING *`,
    [ownerUid, defaultPlan, getAgentPlanLimits(defaultPlan).credits]
  );
  const r = inserted.rows[0];
  return {
    ownerUid: String(r.owner_uid),
    planId: (r.plan_id === 'pro' || r.plan_id === 'ultra' ? r.plan_id : 'gratis'),
    creditsLimit: getAgentPlanLimits(defaultPlan).credits,
    creditsUsed: 0,
    tokensIn: 0,
    tokensOut: 0,
    sandboxMinutes: 0,
    sandboxMinutesLimit: getAgentPlanLimits(defaultPlan).sandboxMinutes,
    updatedAt: new Date(r.updated_at as string).toISOString(),
  };
}

export async function addAgentUsage(params: {
  ownerUid: string;
  creditsDelta?: number;
  tokensInDelta?: number;
  tokensOutDelta?: number;
  sandboxMinutesDelta?: number;
}): Promise<AgentCreditsRecord> {
  await ensureAgentSchema();
  const res = await getPool().query(
    `INSERT INTO orbita_agent_credits (owner_uid, plan_id, credits_limit, credits_used, tokens_in, tokens_out, sandbox_minutes)
     VALUES ($1, 'gratis', NULL, $2, $3, $4, $5)
     ON CONFLICT (owner_uid) DO UPDATE SET
       credits_used = orbita_agent_credits.credits_used + EXCLUDED.credits_used,
       tokens_in = orbita_agent_credits.tokens_in + EXCLUDED.tokens_in,
       tokens_out = orbita_agent_credits.tokens_out + EXCLUDED.tokens_out,
       sandbox_minutes = orbita_agent_credits.sandbox_minutes + EXCLUDED.sandbox_minutes,
       updated_at = NOW()
     RETURNING *`,
    [
      params.ownerUid,
      Math.max(0, Math.round(params.creditsDelta ?? 0)),
      Math.max(0, Math.round(params.tokensInDelta ?? 0)),
      Math.max(0, Math.round(params.tokensOutDelta ?? 0)),
      Math.max(0, Number(params.sandboxMinutesDelta ?? 0)),
    ]
  );
  const r = res.rows[0];
  const planId = (r.plan_id === 'pro' || r.plan_id === 'ultra' ? r.plan_id : 'gratis') as 'gratis' | 'pro' | 'ultra';
  return {
    ownerUid: String(r.owner_uid),
    planId,
    creditsLimit: r.credits_limit === null || r.credits_limit === undefined ? getAgentPlanLimits(planId).credits : Number(r.credits_limit),
    creditsUsed: Number(r.credits_used ?? 0),
    tokensIn: Number(r.tokens_in ?? 0),
    tokensOut: Number(r.tokens_out ?? 0),
    sandboxMinutes: Math.round(Number(r.sandbox_minutes ?? 0) * 100) / 100,
    sandboxMinutesLimit: getAgentPlanLimits(planId).sandboxMinutes,
    updatedAt: new Date(r.updated_at as string).toISOString(),
  };
}

export async function getDbOverviewForUser(ownerUid: string): Promise<{
  connected: boolean;
  isolationNotice: string;
  tables: Array<{ name: string; count: number; description: string }>;
}> {
  await ensureAgentSchema();
  const db = getPool();
  const [projects, versions, logs, exportsRes] = await Promise.all([
    db.query('SELECT COUNT(*)::int AS c FROM orbita_agent_projects WHERE owner_uid = $1', [ownerUid]),
    db.query('SELECT COUNT(*)::int AS c FROM orbita_agent_versions WHERE owner_uid = $1', [ownerUid]),
    db.query('SELECT COUNT(*)::int AS c FROM orbita_agent_logs WHERE owner_uid = $1', [ownerUid]),
    db.query('SELECT COUNT(*)::int AS c FROM orbita_agent_exports WHERE owner_uid = $1', [ownerUid]),
  ]);
  return {
    connected: true,
    isolationNotice:
      'Las apps generadas nunca reciben DATABASE_URL ni acceso a esta base de datos de Órbita. Cada app incluye su propio .env.example y esquema SQL separado.',
    tables: [
      { name: 'orbita_agent_projects', count: Number(projects.rows[0]?.c ?? 0), description: 'Proyectos y archivos persistidos' },
      { name: 'orbita_agent_versions', count: Number(versions.rows[0]?.c ?? 0), description: 'Puntos de restauración' },
      { name: 'orbita_agent_logs', count: Number(logs.rows[0]?.c ?? 0), description: 'Registros del agente y compilador' },
      { name: 'orbita_agent_exports', count: Number(exportsRes.rows[0]?.c ?? 0), description: 'Exportaciones ZIP, GitHub y Vercel' },
    ],
  };
}
