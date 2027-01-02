import { GoogleGenAI, Type, type FunctionDeclaration, type Content, type Part } from '@google/genai';
import {
  normalizeProjectPath,
  sanitizeSandboxFileContent,
  type VirtualFile,
} from '../sandbox/types.ts';
import { sandboxProvider } from '../sandbox/e2bProvider.ts';
import {
  addAgentUsage,
  appendAgentLog,
  createVersionSnapshot,
  updateProjectFiles,
  type AgentProjectRecord,
} from './neonDb.ts';

export interface ProposedPlan {
  summary: string;
  steps: Array<{
    id: string;
    title: string;
    detail: string;
  }>;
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

const BUILDER_MODEL = 'gemini-3.8-flash';
const MAX_AGENT_TURNS = 18;
const MAX_COMPILE_FIX_ATTEMPTS = 5;
const PREVIEW_VERIFY_ATTEMPTS = 20;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY no está configurada en el servidor.');
  }
  return new GoogleGenAI({ apiKey });
}

export function computeSimpleDiff(path: string, before: string | null, after: string | null): FileDiffSummary {
  if (before === null && after !== null) {
    const lines = after.split('\n');
    return {
      path,
      action: 'create',
      added: lines.length,
      removed: 0,
      preview: lines.slice(0, 40).map((l) => `+ ${l}`).join('\n'),
    };
  }
  if (before !== null && after === null) {
    const lines = before.split('\n');
    return {
      path,
      action: 'delete',
      added: 0,
      removed: lines.length,
      preview: lines.slice(0, 40).map((l) => `- ${l}`).join('\n'),
    };
  }
  const oldLines = (before ?? '').split('\n');
  const newLines = (after ?? '').split('\n');
  const oldSet = new Set(oldLines);
  const newSet = new Set(newLines);
  const removedLines = oldLines.filter((l) => !newSet.has(l));
  const addedLines = newLines.filter((l) => !oldSet.has(l));
  const preview = [
    ...removedLines.slice(0, 20).map((l) => `- ${l}`),
    ...addedLines.slice(0, 25).map((l) => `+ ${l}`),
  ].join('\n');
  return {
    path,
    action: 'edit',
    added: addedLines.length,
    removed: removedLines.length,
    preview: preview || '(cambios de formato/orden)',
  };
}

const BUILDER_TOOLS: FunctionDeclaration[] = [
  {
    name: 'list_files',
    description: 'Lista todos los archivos actuales del proyecto Next.js.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'read_file',
    description: 'Lee el contenido completo de un archivo del proyecto.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        path: { type: Type.STRING, description: 'Ruta relativa, ej: src/app/page.tsx' },
      },
      required: ['path'],
    },
  },
  {
    name: 'write_file',
    description: 'Crea o reemplaza un archivo completo en el proyecto y en el sandbox E2B.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        path: { type: Type.STRING, description: 'Ruta relativa, ej: src/app/api/items/route.ts' },
        content: { type: Type.STRING, description: 'Contenido completo del archivo.' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'delete_file',
    description: 'Elimina un archivo del proyecto.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        path: { type: Type.STRING, description: 'Ruta relativa del archivo a borrar.' },
      },
      required: ['path'],
    },
  },
  {
    name: 'install_packages',
    description: 'Instala paquetes npm en el sandbox E2B aislado.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        packages: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Lista de paquetes npm (ej: ["zod", "lucide-react"]).',
        },
      },
      required: ['packages'],
    },
  },
  {
    name: 'run_command',
    description: 'Ejecuta un comando shell dentro del sandbox E2B aislado (nunca en el servidor de Órbita).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        command: { type: Type.STRING, description: 'Comando shell a ejecutar en /home/user/app.' },
      },
      required: ['command'],
    },
  },
  {
    name: 'compile_check',
    description: 'Ejecuta verificación de tipos TypeScript (npx tsc --noEmit) y compilación de Next.js (npm run build) en el sandbox E2B.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'restart_server',
    description: 'Reinicia el servidor Next.js dev en el sandbox E2B para actualizar la vista previa.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
];

const PLANNER_SYSTEM = `Eres el arquitecto de Órbita, un agente creador de apps fullstack con Next.js (App Router, TypeScript, Tailwind CSS).
A partir de la solicitud del usuario (y opcionalmente una captura), genera un PLAN claro en español en formato JSON estricto con esta estructura:
{
  "summary": "Resumen breve en 1-2 frases",
  "steps": [
    { "id": "s1", "title": "Título corto", "detail": "Qué harás exactamente" }
  ],
  "filesToTouch": ["src/app/page.tsx"],
  "packagesToInstall": ["zod"]
}
Reglas:
- NUNCA uses ni pidas credenciales de la base de datos de Órbita. Las apps usan almacenamiento propio/aislado o una DATABASE_URL externa en .env.example.
- Mantén el plan concreto y ejecutable en Next.js App Router.`;

const EXECUTOR_SYSTEM = `Eres el ingeniero fullstack autónomo de Órbita. Construyes y depuras aplicaciones Next.js (App Router, TypeScript, Tailwind CSS) dentro de un sandbox E2B aislado.

REGLAS OBLIGATORIAS:
1. Responde siempre en español claro y conciso.
2. Usa las herramientas reales (list_files, read_file, write_file, delete_file, install_packages, run_command, compile_check, restart_server).
3. Edita solo lo necesario y conserva las funciones existentes que sirvan.
4. NUNCA incluyas secretos, tokens ni credenciales de Órbita en el código ni en archivos .env.
5. Si la app necesita base de datos o autenticación, usa esquema SQL propio (db/migrations/) + .env.example documentado + almacenamiento local aislado como respaldo si no hay DATABASE_URL externa.
6. Valida todas las entradas API con zod y usa consultas SQL parametrizadas y contraseñas hasheadas con scrypt + timingSafeEqual.
7. NUNCA afirmes que la app funciona sin haber ejecutado compile_check, restart_server y comprobado que la vista previa responde. Si falla, corrige el error y vuelve a compilar (máximo ${MAX_COMPILE_FIX_ATTEMPTS} intentos de corrección).
8. Genera una aplicación completa y funcional según el pedido, no una demo estática. Incluye rutas API, validación zod, migraciones SQL, .env.example, README y persistencia aislada.
9. Para bases de datos de las apps generadas, usa DATABASE_URL_PROPIA de esa app o almacenamiento local JSON/SQLite dentro del sandbox; nunca uses DATABASE_URL de Órbita.`;

export async function generateAppPlan(params: {
  project: AgentProjectRecord;
  prompt: string;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<{ plan: ProposedPlan; tokensIn: number; tokensOut: number }> {
  const ai = getGeminiClient();
  const fileList = params.project.files.map((f) => f.path).join('\n');

  const parts: Part[] = [
    {
      text: `Archivos actuales del proyecto "${params.project.name}":\n${fileList || '(vacío)'}\n\nSolicitud del usuario:\n${params.prompt}`,
    },
  ];
  if (params.imageBase64 && params.imageMimeType) {
    parts.push({
      inlineData: {
        data: params.imageBase64,
        mimeType: params.imageMimeType,
      },
    });
  }

  const response = await ai.models.generateContent({
    model: BUILDER_MODEL,
    contents: [{ role: 'user', parts }],
    config: {
      systemInstruction: PLANNER_SYSTEM,
      responseMimeType: 'application/json',
      temperature: 0.2,
    },
  });

  const text = response.text?.trim() || '{}';
  let parsed: Partial<ProposedPlan> = {};
  try {
    parsed = JSON.parse(text) as Partial<ProposedPlan>;
  } catch {
    parsed = {
      summary: 'Plan generado para actualizar la aplicación Next.js.',
      steps: [{ id: 's1', title: 'Implementar cambios solicitados', detail: params.prompt.slice(0, 140) }],
      filesToTouch: ['src/app/page.tsx'],
      packagesToInstall: [],
    };
  }

  const plan: ProposedPlan = {
    summary: typeof parsed.summary === 'string' && parsed.summary.trim()
      ? parsed.summary.trim()
      : 'Implementación y compilación verificada en Next.js.',
    steps: Array.isArray(parsed.steps) && parsed.steps.length > 0
      ? parsed.steps.slice(0, 8).map((s, idx) => ({
          id: typeof s.id === 'string' ? s.id : `s${idx + 1}`,
          title: typeof s.title === 'string' ? s.title : `Paso ${idx + 1}`,
          detail: typeof s.detail === 'string' ? s.detail : '',
        }))
      : [{ id: 's1', title: 'Implementar cambios', detail: params.prompt.slice(0, 140) }],
    filesToTouch: Array.isArray(parsed.filesToTouch)
      ? parsed.filesToTouch.filter((x): x is string => typeof x === 'string').slice(0, 20)
      : [],
    packagesToInstall: Array.isArray(parsed.packagesToInstall)
      ? parsed.packagesToInstall.filter((x): x is string => typeof x === 'string').slice(0, 10)
      : [],
  };

  const usage = response.usageMetadata;
  return {
    plan,
    tokensIn: usage?.promptTokenCount ?? Math.ceil((params.prompt.length + fileList.length) / 4),
    tokensOut: usage?.candidatesTokenCount ?? Math.ceil(text.length / 4),
  };
}

export type BuilderEventEmitter = (event: string, payload: Record<string, unknown>) => void;

export async function runBuilderAgent(params: {
  project: AgentProjectRecord;
  ownerUid: string;
  prompt: string;
  approvedPlan?: ProposedPlan;
  imageBase64?: string;
  imageMimeType?: string;
  signal: AbortSignal;
  emit: BuilderEventEmitter;
}): Promise<void> {
  const { project, ownerUid, signal, emit } = params;
  const ai = getGeminiClient();

  // Save restore point BEFORE any edits
  const filesMap = new Map<string, string>(project.files.map((f) => [f.path, f.content]));
  const restoreVersion = await createVersionSnapshot({
    projectId: project.id,
    ownerUid,
    label: `Antes de: ${params.prompt.slice(0, 48)}`,
    summary: `Punto de restauración automático (${filesMap.size} archivos).`,
    files: project.files,
  });
  emit('version_created', { version: restoreVersion });

  // Ensure E2B sandbox is running if E2B secret exists
  emit('status', { text: 'Iniciando sandbox E2B aislado (2 GB RAM)…' });
  const sbInfo = await sandboxProvider.ensureSandbox(project.id, ownerUid, project.files);
  emit('sandbox', { sandbox: sbInfo });
  await appendAgentLog({
    projectId: project.id,
    ownerUid,
    level: 'info',
    source: 'sandbox',
    message: `Sandbox ${sbInfo.sandboxId} activo (${sbInfo.memoryMB} MB RAM).`,
  });

  const userParts: Part[] = [
    {
      text: [
        `Proyecto: ${project.name}`,
        `Archivos existentes:\n${Array.from(filesMap.keys()).join('\n')}`,
        params.approvedPlan ? `Plan aprobado por el usuario:\n${JSON.stringify(params.approvedPlan, null, 2)}` : '',
        `Instrucción:\n${params.prompt}`,
      ]
        .filter(Boolean)
        .join('\n\n'),
    },
  ];
  if (params.imageBase64 && params.imageMimeType) {
    userParts.push({
      inlineData: { data: params.imageBase64, mimeType: params.imageMimeType },
    });
  }

  const contents: Content[] = [{ role: 'user', parts: userParts }];
  let totalTokensIn = 0;
  let totalTokensOut = 0;
  let compileAttempts = 0;
  let previewVerified = false;
  let lastCompileOk: boolean | null = null;
  let finalMessage = '';
  let changedAnyFile = false;

  for (let turn = 1; turn <= MAX_AGENT_TURNS; turn++) {
    if (signal.aborted) {
      emit('stopped', { message: 'Ejecución detenida por el usuario.' });
      return;
    }

    emit('status', { text: `Ejecutando paso ${turn}/${MAX_AGENT_TURNS}…` });
    const response = await ai.models.generateContent({
      model: BUILDER_MODEL,
      contents,
      config: {
        systemInstruction: EXECUTOR_SYSTEM,
        tools: [{ functionDeclarations: BUILDER_TOOLS }],
        temperature: 0.2,
      },
    });

    totalTokensIn += response.usageMetadata?.promptTokenCount ?? 0;
    totalTokensOut += response.usageMetadata?.candidatesTokenCount ?? 0;

    const candidate = response.candidates?.[0];
    if (candidate?.content) {
      contents.push(candidate.content);
    }

    const calls = response.functionCalls ?? [];
    if (calls.length === 0) {
      finalMessage = response.text?.trim() || 'Cambios procesados.';
      // Enforce compile check if files were edited and model didn't compile yet
      if (changedAnyFile && lastCompileOk === null && compileAttempts < MAX_COMPILE_FIX_ATTEMPTS) {
        emit('step', {
          tool: 'compile_check',
          status: 'running',
          summary: 'Verificando compilación obligatoria antes de finalizar…',
        });
        compileAttempts += 1;
        const cRes = await sandboxProvider.runCommand(
          project.id,
          'npx tsc --noEmit && npm run build',
          150_000
        );
        lastCompileOk = cRes.exitCode === 0;
        const outSnippet = `${cRes.stdout}\n${cRes.stderr}`.trim().slice(0, 3000);
        emit('terminal', { command: 'npx tsc --noEmit && npm run build', ...cRes });
        emit('step', {
          tool: 'compile_check',
          status: lastCompileOk ? 'completed' : 'error',
          summary: lastCompileOk ? 'Compilación limpia sin errores.' : 'Errores de compilación detectados.',
          detail: outSnippet,
        });
        await appendAgentLog({
          projectId: project.id,
          ownerUid,
          level: lastCompileOk ? 'info' : 'error',
          source: 'compilador',
          message: lastCompileOk ? 'Compilación Next.js exitosa.' : outSnippet,
        });
        if (!lastCompileOk) {
          contents.push({
            role: 'user',
            parts: [
              {
                text: `La compilación falló (intento ${compileAttempts}/${MAX_COMPILE_FIX_ATTEMPTS}). Corrige estos errores reales y vuelve a ejecutar compile_check:\n\n${outSnippet}`,
              },
            ],
          });
          continue;
        }
        if (lastCompileOk && !previewVerified) {
          const started = await sandboxProvider.restartDevServer(project.id);
          emit('preview', { previewUrl: started.previewUrl, log: started.log });
          const probe = await sandboxProvider.runCommand(
            project.id,
            `for i in $(seq 1 ${PREVIEW_VERIFY_ATTEMPTS}); do code=$(curl -L -s -o /tmp/orbita-preview.html -w "%{http_code}" --max-time 5 http://127.0.0.1:3000 || echo 000); if [ "$code" = "200" ]; then echo "PREVIEW_OK $code"; head -c 300 /tmp/orbita-preview.html; exit 0; fi; sleep 2; done; echo "PREVIEW_FAIL $code"; tail -n 80 /tmp/orbita-next.log 2>/dev/null || true; exit 1`,
            90_000
          );
          previewVerified = probe.exitCode === 0 && /PREVIEW_OK 200/.test(probe.stdout);
          emit('terminal', { command: 'preview_health_check', ...probe });
          emit('step', {
            tool: 'preview_verify',
            status: previewVerified ? 'completed' : 'error',
            summary: previewVerified ? 'La vista previa responde HTTP 200.' : 'La compilación pasó pero la vista previa no responde.',
            detail: `${probe.stdout}\n${probe.stderr}`.slice(0, 3000),
          });
          if (!previewVerified && compileAttempts < MAX_COMPILE_FIX_ATTEMPTS) {
            contents.push({
              role: 'user',
              parts: [
                {
                  text: `La compilación pasó, pero la vista previa no responde. Corrige el runtime/startup y vuelve a compilar/verificar:\n\n${`${probe.stdout}\n${probe.stderr}`.slice(0, 4000)}`,
                },
              ],
            });
            continue;
          }
        }
      }
      break;
    }

    const toolResponseParts: Part[] = [];
    for (const call of calls) {
      if (signal.aborted) {
        emit('stopped', { message: 'Ejecución detenida por el usuario.' });
        return;
      }
      const name = call.name ?? '';
      const args = (call.args ?? {}) as Record<string, unknown>;
      emit('step', {
        tool: name,
        status: 'running',
        summary: `Ejecutando ${name}${typeof args.path === 'string' ? `: ${args.path}` : ''}…`,
      });

      let resultObj: Record<string, unknown> = {};
      try {
        if (name === 'list_files') {
          const list = Array.from(filesMap.keys()).sort();
          resultObj = { files: list };
          emit('step', { tool: name, status: 'completed', summary: `${list.length} archivos en el proyecto.` });
        } else if (name === 'read_file') {
          const rel = normalizeProjectPath(String(args.path ?? ''));
          const content = filesMap.get(rel) ?? (await sandboxProvider.readFile(project.id, rel));
          resultObj = { path: rel, content: content.slice(0, 18_000) };
          emit('step', { tool: name, status: 'completed', summary: `Leído ${rel}` });
        } else if (name === 'write_file') {
          const rel = normalizeProjectPath(String(args.path ?? ''));
          const rawContent = String(args.content ?? '');
          const safeContent = sanitizeSandboxFileContent(rel, rawContent);
          const before = filesMap.get(rel) ?? null;
          await sandboxProvider.writeFile(project.id, rel, safeContent);
          filesMap.set(rel, safeContent);
          changedAnyFile = true;
          lastCompileOk = null;
          const diff = computeSimpleDiff(rel, before, safeContent);
          emit('diff', { diff });
          emit('files_updated', {
            files: Array.from(filesMap.entries()).map(([path, content]) => ({ path, content })),
          });
          resultObj = { ok: true, path: rel, bytes: safeContent.length };
          emit('step', {
            tool: name,
            status: 'completed',
            summary: `${diff.action === 'create' ? 'Creado' : 'Editado'} ${rel} (+${diff.added}/-${diff.removed})`,
          });
        } else if (name === 'delete_file') {
          const rel = normalizeProjectPath(String(args.path ?? ''));
          const before = filesMap.get(rel) ?? null;
          await sandboxProvider.deleteFile(project.id, rel);
          filesMap.delete(rel);
          changedAnyFile = true;
          lastCompileOk = null;
          const diff = computeSimpleDiff(rel, before, null);
          emit('diff', { diff });
          emit('files_updated', {
            files: Array.from(filesMap.entries()).map(([path, content]) => ({ path, content })),
          });
          resultObj = { ok: true, deleted: rel };
          emit('step', { tool: name, status: 'completed', summary: `Eliminado ${rel}` });
        } else if (name === 'install_packages') {
          const pkgs = Array.isArray(args.packages) ? args.packages.map(String) : [];
          const res = await sandboxProvider.installPackages(project.id, pkgs);
          emit('terminal', { command: `npm install ${pkgs.join(' ')}`, ...res });
          resultObj = { exitCode: res.exitCode, stdout: res.stdout.slice(0, 4000), stderr: res.stderr.slice(0, 4000) };
          emit('step', {
            tool: name,
            status: res.exitCode === 0 ? 'completed' : 'error',
            summary: res.exitCode === 0 ? `Instalados: ${pkgs.join(', ')}` : `Falló npm install (exit ${res.exitCode})`,
          });
        } else if (name === 'run_command') {
          const cmd = String(args.command ?? '');
          const res = await sandboxProvider.runCommand(project.id, cmd, 120_000);
          emit('terminal', { command: cmd, ...res });
          resultObj = { exitCode: res.exitCode, stdout: res.stdout.slice(0, 6000), stderr: res.stderr.slice(0, 4000) };
          emit('step', {
            tool: name,
            status: res.exitCode === 0 ? 'completed' : 'error',
            summary: `${cmd.slice(0, 60)} (exit ${res.exitCode})`,
          });
        } else if (name === 'compile_check') {
          compileAttempts += 1;
          const res = await sandboxProvider.runCommand(
            project.id,
            'npx tsc --noEmit && npm run build',
            150_000
          );
          lastCompileOk = res.exitCode === 0;
          previewVerified = false;
          emit('terminal', { command: 'npx tsc --noEmit && npm run build', ...res });
          await appendAgentLog({
            projectId: project.id,
            ownerUid,
            level: lastCompileOk ? 'info' : 'error',
            source: 'compilador',
            message: lastCompileOk ? 'Compilación limpia.' : `${res.stdout}\n${res.stderr}`.slice(0, 3000),
          });
          resultObj = {
            ok: lastCompileOk,
            exitCode: res.exitCode,
            attempt: compileAttempts,
            maxAttempts: MAX_COMPILE_FIX_ATTEMPTS,
            stdout: res.stdout.slice(0, 4000),
            stderr: res.stderr.slice(0, 5000),
          };
          emit('step', {
            tool: name,
            status: lastCompileOk ? 'completed' : 'error',
            summary: lastCompileOk ? 'Compilación verificada sin errores.' : `Error de compilación (intento ${compileAttempts}).`,
          });
        } else if (name === 'restart_server') {
          const started = await sandboxProvider.restartDevServer(project.id);
          const probe = await sandboxProvider.runCommand(
            project.id,
            'curl -L -s -o /tmp/orbita-preview.html -w "%{http_code}" --max-time 8 http://127.0.0.1:3000 || echo 000',
            20_000
          );
          const httpCode = probe.stdout.trim();
          previewVerified = httpCode === '200';
          emit('preview', { previewUrl: started.previewUrl, log: started.log, httpCode });
          resultObj = { ok: true, previewUrl: started.previewUrl, httpCode, previewVerified };
          emit('step', {
            tool: name,
            status: previewVerified ? 'completed' : 'error',
            summary: previewVerified ? 'Servidor reiniciado y vista previa 200.' : `Servidor reiniciado; HTTP ${httpCode}.`,
          });
        } else {
          resultObj = { error: `Herramienta desconocida: ${name}` };
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error ejecutando herramienta.';
        resultObj = { error: msg };
        emit('step', { tool: name, status: 'error', summary: msg });
        await appendAgentLog({
          projectId: project.id,
          ownerUid,
          level: 'error',
          source: 'agente',
          message: `[${name}] ${msg}`,
        });
      }

      toolResponseParts.push({
        functionResponse: {
          name,
          response: resultObj,
        },
      });
    }

    contents.push({ role: 'user', parts: toolResponseParts });
  }

  // Persist updated files + snapshot in Neon PostgreSQL (outside sandbox!)
  const updatedFiles: VirtualFile[] = Array.from(filesMap.entries()).map(([path, content]) => ({ path, content }));
  const currentSb = sandboxProvider.getInfo(project.id);
  await updateProjectFiles(project.id, ownerUid, updatedFiles, {
    activeSandboxId: currentSb?.sandboxId ?? project.activeSandboxId,
    previewUrl: currentSb?.previewUrl ?? project.previewUrl,
  });

  if (changedAnyFile) {
    const afterVersion = await createVersionSnapshot({
      projectId: project.id,
      ownerUid,
      label: previewVerified ? 'App verificada' : lastCompileOk ? 'Compilación OK' : 'Cambios del agente',
      summary: `${params.prompt.slice(0, 120)} · compile=${lastCompileOk === true ? 'ok' : lastCompileOk === false ? 'error' : 'pendiente'} · preview=${previewVerified ? 'ok' : 'pendiente'}`,
      files: updatedFiles,
    });
    emit('version_created', { version: afterVersion });
  }

  const credits = await addAgentUsage({
    ownerUid,
    creditsDelta: 1,
    tokensInDelta: totalTokensIn,
    tokensOutDelta: totalTokensOut,
  });
  emit('credits', { credits });
  const ready = lastCompileOk === true && previewVerified;
  emit('done', {
    message:
      finalMessage ||
      (ready
        ? 'Aplicación completada: compilación y vista previa verificadas.'
        : lastCompileOk === true
          ? 'La compilación pasó, pero la vista previa no respondió correctamente. Revisa la terminal y los registros.'
          : 'Ejecución finalizada con errores de compilación. Revisa la terminal.'),
    compiledOk: lastCompileOk,
    previewVerified,
    ready,
    compileAttempts,
    tokensIn: totalTokensIn,
    tokensOut: totalTokensOut,
  });
}
