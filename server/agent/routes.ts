import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import { normalizeProjectPath, sanitizeSandboxFileContent, type VirtualFile } from '../sandbox/types.ts';
import { E2B_NEXTJS_TEMPLATE_SPEC, sandboxProvider } from '../sandbox/e2bProvider.ts';
import { getRequestUser, requireAdmin, requireAuth, type VerifiedUser } from './auth.ts';
import { verifyAllConnections } from './connections.ts';
import {
  addAgentUsage,
  appendAgentLog,
  createProject,
  createVersionSnapshot,
  deleteProject,
  getAgentPlanLimits,
  getDbOverviewForUser,
  getOrCreateCredits,
  getProjectForUser,
  getVersionFiles,
  listAgentLogs,
  listProjectsForUser,
  listVersions,
  recordExportEvent,
  updateProjectFiles,
} from './neonDb.ts';
import { buildBlankNextjsFiles, buildTasksAuthAppFiles } from './templates.ts';
import { buildProjectZipBuffer, deployProjectToVercel, exportProjectToGitHub } from './exports.ts';
import { generateAppPlan, runBuilderAgent, type ProposedPlan } from './builder.ts';
import { buildUsageSnapshot } from '../plans.ts';

function writeSse(res: Response, event: string, data: Record<string, unknown>): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function resolveUserPlan(user: VerifiedUser): 'gratis' | 'pro' | 'ultra' {
  // Las cuentas locales usan usr_... como clave de cuotas; los clientes
  // heredados orb_... conservan client:<id>.
  const userKey = user.uid.startsWith('usr_')
    ? `user:${user.uid}`
    : user.uid.startsWith('ip_')
      ? user.uid
      : `client:${user.uid}`;
  const snap = buildUsageSnapshot(userKey);
  return snap.planId;
}

// Background reaper to shut down idle sandboxes and meter minutes in Neon
let reaperStarted = false;
function ensureReaper(): void {
  if (reaperStarted) return;
  reaperStarted = true;
  setInterval(async () => {
    try {
      const reaped = await sandboxProvider.reapIdleSandboxes();
      for (const r of reaped) {
        await addAgentUsage({ ownerUid: r.ownerUid, sandboxMinutesDelta: r.elapsedMinutes }).catch(() => undefined);
        await appendAgentLog({
          projectId: r.projectId,
          ownerUid: r.ownerUid,
          level: 'info',
          source: 'sandbox',
          message: `Sandbox apagado automáticamente por inactividad (${r.elapsedMinutes} min registrados).`,
        });
      }
    } catch {
      // non-fatal background reaper
    }
  }, 120_000).unref();
}

export function createAgenteRouter() {
  ensureReaper();
  const router = express.Router();

  // Safe non-secret-leaking connection check
  router.get('/connections', async (_req: Request, res: Response) => {
    const report = await verifyAllConnections();
    res.json({
      ...report,
      templateSpec: E2B_NEXTJS_TEMPLATE_SPEC,
    });
  });

  // Current user access, separate Pro/Ultra credits and metering
  router.get('/status', async (req: Request, res: Response) => {
    const user = await getRequestUser(req);
    if (!user) {
      res.json({
        authenticated: false,
        allowed: false,
        isAdmin: false,
        planId: 'gratis',
        reason: 'Inicia sesión con tu correo y contraseña para acceder a /agente.',
        credits: null,
        templateSpec: E2B_NEXTJS_TEMPLATE_SPEC,
      });
      return;
    }

    const planId = resolveUserPlan(user);
    const limits = getAgentPlanLimits(planId);
    const allowed = user.isAdmin || planId === 'pro' || planId === 'ultra';
    let credits = null;
    let dbError: string | null = null;
    try {
      credits = await getOrCreateCredits(user.uid, planId);
      credits.creditsLimit = user.isAdmin ? null : limits.credits;
      credits.sandboxMinutesLimit = user.isAdmin ? null : limits.sandboxMinutes;
    } catch (err) {
      dbError = err instanceof Error ? err.message : 'Neon PostgreSQL no disponible.';
    }

    res.json({
      authenticated: true,
      user: {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        isAdmin: user.isAdmin,
      },
      allowed,
      isAdmin: user.isAdmin,
      planId,
      reason: allowed
        ? null
        : 'El agente creador de apps está disponible únicamente en los planes Pro y Ultra con créditos separados del chat.',
      credits,
      dbError,
      templateSpec: E2B_NEXTJS_TEMPLATE_SPEC,
    });
  });

  // Safe read-only DB overview for Órbita's own tables (never exposes credentials or other users)
  router.get('/db-overview', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    try {
      const overview = await getDbOverviewForUser(user.uid);
      res.json(overview);
    } catch (err) {
      res.status(500).json({
        connected: false,
        error: err instanceof Error ? err.message : 'Error consultando base de datos Neon.',
      });
    }
  });

  // List projects
  router.get('/projects', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    try {
      const projects = await listProjectsForUser(user.uid);
      res.json({
        projects: projects.map((p) => ({
          ...p,
          fileCount: p.files.length,
          sandbox: sandboxProvider.getInfo(p.id),
        })),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Error cargando proyectos.' });
    }
  });

  // Create project
  router.post('/projects', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const planId = resolveUserPlan(user);
    if (!user.isAdmin && planId === 'gratis') {
      res.status(403).json({
        error: 'El agente creador de apps requiere plan Pro o Ultra (con créditos separados).',
      });
      return;
    }

    const schema = z.object({
      name: z.string().trim().min(2).max(100),
      description: z.string().max(500).optional(),
      template: z.enum(['blank', 'tasks-auth']).default('blank'),
      folderId: z.string().max(120).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Nombre o plantilla inválida.' });
      return;
    }

    try {
      const files =
        parsed.data.template === 'tasks-auth'
          ? buildTasksAuthAppFiles(parsed.data.name)
          : buildBlankNextjsFiles(parsed.data.name);

      const created = await createProject({
        ownerUid: user.uid,
        ownerEmail: user.email,
        name: parsed.data.name,
        description: parsed.data.description,
        folderId: parsed.data.folderId ?? null,
        files,
      });
      res.status(201).json({ project: created, sandbox: null });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Error creando proyecto.' });
    }
  });

  // Get single project
  router.get('/projects/:id', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const project = await getProjectForUser(String(req.params.id), user.uid);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    res.json({ project, sandbox: sandboxProvider.getInfo(project.id) });
  });

  // Update metadata
  router.patch('/projects/:id', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const project = await getProjectForUser(String(req.params.id), user.uid);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const schema = z.object({
      name: z.string().trim().min(1).max(100).optional(),
      description: z.string().max(500).optional(),
      folderId: z.string().max(120).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos inválidos.' });
      return;
    }
    const updated = await updateProjectFiles(project.id, user.uid, project.files, parsed.data);
    res.json({ project: updated });
  });

  // Delete project
  router.delete('/projects/:id', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const id = String(req.params.id);
    const stopped = await sandboxProvider.stopSandbox(id).catch(() => ({ stopped: false, elapsedMinutes: 0 }));
    if (stopped.elapsedMinutes > 0) {
      await addAgentUsage({ ownerUid: user.uid, sandboxMinutesDelta: stopped.elapsedMinutes }).catch(() => undefined);
    }
    const deleted = await deleteProject(id, user.uid);
    if (!deleted) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    res.json({ ok: true });
  });

  // Duplicate project
  router.post('/projects/:id/duplicate', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const orig = await getProjectForUser(String(req.params.id), user.uid);
    if (!orig) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const copy = await createProject({
      ownerUid: user.uid,
      ownerEmail: user.email,
      name: `${orig.name} (copia)`,
      description: orig.description,
      folderId: orig.folderId,
      files: orig.files,
    });
    res.status(201).json({ project: copy });
  });

  // Save single file (editor)
  router.put('/projects/:id/files', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const project = await getProjectForUser(String(req.params.id), user.uid);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const schema = z.object({
      path: z.string().min(1).max(240),
      content: z.string().max(400_000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Archivo inválido.' });
      return;
    }
    try {
      const cleanPath = normalizeProjectPath(parsed.data.path);
      const safeContent = sanitizeSandboxFileContent(cleanPath, parsed.data.content);
      const nextFiles: VirtualFile[] = project.files.some((f) => f.path === cleanPath)
        ? project.files.map((f) => (f.path === cleanPath ? { path: cleanPath, content: safeContent } : f))
        : [...project.files, { path: cleanPath, content: safeContent }];

      await updateProjectFiles(project.id, user.uid, nextFiles);
      if (sandboxProvider.getInfo(project.id)) {
        await sandboxProvider.writeFile(project.id, cleanPath, safeContent);
      }
      res.json({ ok: true, path: cleanPath, files: nextFiles });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error guardando archivo.' });
    }
  });

  // Delete single file
  router.delete('/projects/:id/files', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const project = await getProjectForUser(String(req.params.id), user.uid);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const rawPath = typeof req.query.path === 'string' ? req.query.path : '';
    try {
      const cleanPath = normalizeProjectPath(rawPath);
      const nextFiles = project.files.filter((f) => f.path !== cleanPath);
      await updateProjectFiles(project.id, user.uid, nextFiles);
      if (sandboxProvider.getInfo(project.id)) {
        await sandboxProvider.deleteFile(project.id, cleanPath).catch(() => undefined);
      }
      res.json({ ok: true, files: nextFiles });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Ruta inválida.' });
    }
  });

  // Versions & restore points
  router.get('/projects/:id/versions', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const versions = await listVersions(String(req.params.id), user.uid);
    res.json({ versions });
  });

  router.post('/projects/:id/versions/:versionId/restore', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const project = await getProjectForUser(String(req.params.id), user.uid);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const files = await getVersionFiles(project.id, String(req.params.versionId), user.uid);
    if (!files) {
      res.status(404).json({ error: 'Versión no encontrada.' });
      return;
    }
    await createVersionSnapshot({
      projectId: project.id,
      ownerUid: user.uid,
      label: 'Respaldo previo a restaurar',
      summary: `Guardado automático antes de restaurar ${req.params.versionId}.`,
      files: project.files,
    });
    const updated = await updateProjectFiles(project.id, user.uid, files);
    if (sandboxProvider.getInfo(project.id)) {
      await sandboxProvider.syncFiles(project.id, files).catch(() => undefined);
    }
    res.json({ ok: true, project: updated });
  });

  // Logs
  router.get('/projects/:id/logs', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const logs = await listAgentLogs(String(req.params.id), user.uid);
    res.json({ logs });
  });

  // Sandbox lifecycle
  router.post('/projects/:id/sandbox/start', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const project = await getProjectForUser(String(req.params.id), user.uid);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    try {
      const sb = await sandboxProvider.ensureSandbox(project.id, user.uid, project.files);
      const started = await sandboxProvider.startDevServer(project.id);
      await updateProjectFiles(project.id, user.uid, project.files, {
        activeSandboxId: sb.sandboxId,
        previewUrl: started.previewUrl,
      });
      await appendAgentLog({
        projectId: project.id,
        ownerUid: user.uid,
        level: 'info',
        source: 'sandbox',
        message: `Vista previa iniciada en ${started.previewUrl} (${sb.memoryMB} MB RAM).`,
      });
      res.json({
        sandbox: sandboxProvider.getInfo(project.id),
        previewUrl: started.previewUrl,
        log: started.log,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error iniciando sandbox E2B.';
      await appendAgentLog({
        projectId: project.id,
        ownerUid: user.uid,
        level: 'error',
        source: 'sandbox',
        message: msg,
      });
      res.status(500).json({ error: msg });
    }
  });

  router.post('/projects/:id/sandbox/restart', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const project = await getProjectForUser(String(req.params.id), user.uid);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    try {
      await sandboxProvider.ensureSandbox(project.id, user.uid, project.files);
      await sandboxProvider.syncFiles(project.id, project.files);
      const started = await sandboxProvider.restartDevServer(project.id);
      res.json({
        sandbox: sandboxProvider.getInfo(project.id),
        previewUrl: started.previewUrl,
        log: started.log,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Error reiniciando servidor.' });
    }
  });

  router.post('/projects/:id/sandbox/stop', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const id = String(req.params.id);
    const project = await getProjectForUser(id, user.uid);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const stopped = await sandboxProvider.stopSandbox(id);
    let credits = null;
    if (stopped.elapsedMinutes > 0) {
      credits = await addAgentUsage({
        ownerUid: user.uid,
        sandboxMinutesDelta: stopped.elapsedMinutes,
      }).catch(() => null);
    }
    await updateProjectFiles(id, user.uid, project.files, { activeSandboxId: null, previewUrl: null });
    res.json({ ok: true, ...stopped, credits });
  });

  router.post('/projects/:id/sandbox/command', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const project = await getProjectForUser(String(req.params.id), user.uid);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const schema = z.object({ command: z.string().trim().min(1).max(600) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Comando inválido.' });
      return;
    }
    try {
      const result = await sandboxProvider.runCommand(project.id, parsed.data.command, 120_000);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error ejecutando comando.' });
    }
  });

  // Step 1: Plan proposal
  router.post('/projects/:id/plan', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const project = await getProjectForUser(String(req.params.id), user.uid);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const schema = z.object({
      prompt: z.string().trim().min(3).max(8000),
      imageBase64: z.string().max(6_000_000).optional(),
      imageMimeType: z.string().max(60).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Describe qué deseas construir.' });
      return;
    }
    try {
      const out = await generateAppPlan({
        project,
        prompt: parsed.data.prompt,
        imageBase64: parsed.data.imageBase64,
        imageMimeType: parsed.data.imageMimeType,
      });
      const credits = await addAgentUsage({
        ownerUid: user.uid,
        tokensInDelta: out.tokensIn,
        tokensOutDelta: out.tokensOut,
      }).catch(() => null);
      res.json({ plan: out.plan, credits });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Error generando el plan.' });
    }
  });

  // Step 2: Execute agent loop via SSE
  router.post('/projects/:id/run', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const planId = resolveUserPlan(user);
    if (!user.isAdmin && planId === 'gratis') {
      res.status(403).json({
        error: 'El agente creador de apps requiere plan Pro o Ultra (con créditos separados).',
      });
      return;
    }
    const credits = await getOrCreateCredits(user.uid, planId).catch(() => null);
    if (credits?.creditsLimit !== null && credits && credits.creditsUsed >= credits.creditsLimit) {
      res.status(402).json({
        error: 'Límite de créditos del agente alcanzado. Revisa tu plan Pro/Ultra o contacta al administrador.',
        code: 'AGENT_CREDIT_LIMIT',
        credits,
      });
      return;
    }
    if (credits?.sandboxMinutesLimit !== null && credits && credits.sandboxMinutes >= credits.sandboxMinutesLimit) {
      res.status(402).json({
        error: 'Límite de minutos de sandbox alcanzado para tu plan.',
        code: 'SANDBOX_MINUTE_LIMIT',
        credits,
      });
      return;
    }
    const project = await getProjectForUser(String(req.params.id), user.uid);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }

    const schema = z.object({
      prompt: z.string().trim().min(2).max(8000),
      approvedPlan: z.record(z.string(), z.unknown()).optional(),
      imageBase64: z.string().max(6_000_000).optional(),
      imageMimeType: z.string().max(60).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Solicitud inválida.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      await runBuilderAgent({
        project,
        ownerUid: user.uid,
        prompt: parsed.data.prompt,
        approvedPlan: parsed.data.approvedPlan as ProposedPlan | undefined,
        imageBase64: parsed.data.imageBase64,
        imageMimeType: parsed.data.imageMimeType,
        signal: abortController.signal,
        emit: (event, data) => writeSse(res, event, data),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error inesperado en el agente.';
      writeSse(res, 'error', { message: msg });
    } finally {
      res.end();
    }
  });

  // Download ZIP
  router.get('/projects/:id/zip', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const project = await getProjectForUser(String(req.params.id), user.uid);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    try {
      const buffer = await buildProjectZipBuffer(project.files);
      await recordExportEvent({ projectId: project.id, ownerUid: user.uid, target: 'zip', status: 'ok' });
      const safeFile = project.name.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 50) || 'orbita-app';
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFile}.zip"`);
      res.send(buffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Error creando ZIP.' });
    }
  });

  // Export to GitHub (ADMIN-ONLY + EXPLICIT CONFIRMATION)
  router.post('/projects/:id/export-github', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const project = await getProjectForUser(String(req.params.id), admin.uid);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const schema = z.object({
      confirmed: z.literal(true),
      repoName: z.string().trim().min(2).max(80).optional(),
      isPrivate: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Se requiere confirmación explícita para exportar a GitHub.' });
      return;
    }
    try {
      const exported = await exportProjectToGitHub({
        repoName: parsed.data.repoName || project.name,
        description: project.description,
        isPrivate: parsed.data.isPrivate,
        files: project.files,
      });
      await recordExportEvent({
        projectId: project.id,
        ownerUid: admin.uid,
        target: 'github',
        targetUrl: exported.repoUrl,
        status: 'ok',
      });
      await appendAgentLog({
        projectId: project.id,
        ownerUid: admin.uid,
        level: 'info',
        source: 'exportacion',
        message: `Exportado a GitHub: ${exported.repoUrl} (${exported.fileCount} archivos).`,
      });
      res.json({ ok: true, ...exported });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error exportando a GitHub.';
      await recordExportEvent({ projectId: project.id, ownerUid: admin.uid, target: 'github', status: 'error' });
      res.status(500).json({ error: msg });
    }
  });

  // Deploy to Vercel (ADMIN-ONLY + EXPLICIT CONFIRMATION)
  router.post('/projects/:id/deploy-vercel', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const project = await getProjectForUser(String(req.params.id), admin.uid);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const schema = z.object({
      confirmed: z.literal(true),
      projectName: z.string().trim().min(2).max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Se requiere confirmación explícita para publicar en Vercel.' });
      return;
    }
    try {
      const deployed = await deployProjectToVercel({
        projectName: parsed.data.projectName || project.name,
        files: project.files,
      });
      await recordExportEvent({
        projectId: project.id,
        ownerUid: admin.uid,
        target: 'vercel',
        targetUrl: deployed.url,
        status: 'ok',
      });
      await appendAgentLog({
        projectId: project.id,
        ownerUid: admin.uid,
        level: 'info',
        source: 'exportacion',
        message: `Publicación iniciada en Vercel: ${deployed.url} (${deployed.readyState}).`,
      });
      res.json({ ok: true, ...deployed });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error publicando en Vercel.';
      await recordExportEvent({ projectId: project.id, ownerUid: admin.uid, target: 'vercel', status: 'error' });
      res.status(500).json({ error: msg });
    }
  });

  return router;
}
