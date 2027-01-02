import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FilePlus,
  Github,
  History,
  ImagePlus,
  Laptop,
  Loader2,
  LogIn,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  ScrollText,
  Send,
  ShieldCheck,
  Smartphone,
  Square,
  Tablet,
  Terminal as TerminalIcon,
  Trash2,
  Undo2,
  Wrench,
  X,
} from 'lucide-react';
import {
  createBuilderProject,
  deleteBuilderFile,
  deleteBuilderProject,
  deployToVercel,
  downloadProjectZip,
  duplicateBuilderProject,
  exportToGitHub,
  fetchBuilderLogs,
  fetchBuilderProjects,
  fetchBuilderStatus,
  fetchBuilderVersions,
  fetchConnections,
  fetchDbOverview,
  requestAppPlan,
  restartSandbox,
  restoreBuilderVersion,
  runAgentStream,
  runSandboxCommand,
  saveBuilderFile,
  startSandbox,
  stopSandbox,
  type BuilderCredits,
  type BuilderFile,
  type BuilderLog,
  type BuilderProject,
  type BuilderStatus,
  type BuilderVersion,
  type ConnectionsReport,
  type FileDiffSummary,
  type ProposedPlan,
  type SandboxInfo,
} from '../lib/agentBuilderApi';
import { cacheAgentCredits } from './AgentCreditMeter';

interface AgentBuilderPageProps {
  clientId: string;
  onBackToChat: () => void;
  onNotify: (msg: string, kind?: 'info' | 'error') => void;
  isDarkTheme: boolean;
}

type RightTab = 'preview' | 'code' | 'terminal' | 'database' | 'logs';
type MobilePane = 'chat' | 'code' | 'preview';
type ViewportSize = 'desktop' | 'tablet' | 'mobile';

interface ChatItem {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  compiledOk?: boolean | null;
  timestamp: string;
}

interface StepItem {
  id: string;
  tool: string;
  status: 'running' | 'completed' | 'error';
  summary: string;
}

interface TerminalEntry {
  id: string;
  command: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
}

function getMonacoLanguage(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.tsx') || lower.endsWith('.ts')) return 'typescript';
  if (lower.endsWith('.jsx') || lower.endsWith('.js') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.md')) return 'markdown';
  if (lower.endsWith('.html')) return 'html';
  return 'plaintext';
}

export function AgentBuilderPage({
  clientId,
  onBackToChat,
  onNotify,
  isDarkTheme,
}: AgentBuilderPageProps) {
  const [status, setStatus] = useState<BuilderStatus | null>(null);
  const [credits, setCredits] = useState<BuilderCredits | null>(null);
  const [connections, setConnections] = useState<ConnectionsReport | null>(null);
  const [checkingConn, setCheckingConn] = useState(false);

  const [projects, setProjects] = useState<BuilderProject[]>([]);
  const [activeProject, setActiveProject] = useState<BuilderProject | null>(null);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [sandbox, setSandbox] = useState<SandboxInfo | null>(null);
  const [previewKey, setPreviewKey] = useState(0);

  // Editor state
  const [selectedFilePath, setSelectedFilePath] = useState<string>('src/app/page.tsx');
  const [editorDraft, setEditorDraft] = useState<string>('');
  const [dirty, setDirty] = useState(false);
  const [savingFile, setSavingFile] = useState(false);
  const [newFilePath, setNewFilePath] = useState('');
  const [addingFile, setAddingFile] = useState(false);

  // Agent chat / plan state
  const [chat, setChat] = useState<ChatItem[]>([]);
  const [prompt, setPrompt] = useState('');
  const [attachedImg, setAttachedImg] = useState<{ base64: string; mime: string; name: string } | null>(null);
  const [planning, setPlanning] = useState(false);
  const [pendingPlan, setPendingPlan] = useState<{ prompt: string; plan: ProposedPlan } | null>(null);
  const [running, setRunning] = useState(false);
  const [runStatus, setRunStatus] = useState('');
  const [steps, setSteps] = useState<StepItem[]>([]);
  const [diffs, setDiffs] = useState<FileDiffSummary[]>([]);
  const [lastError, setLastError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Right panel tabs & viewport
  const [rightTab, setRightTab] = useState<RightTab>('preview');
  const [mobilePane, setMobilePane] = useState<MobilePane>('chat');
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [startingSandbox, setStartingSandbox] = useState(false);

  // Terminal / DB / Logs
  const [terminalCmd, setTerminalCmd] = useState('');
  const [terminalRunning, setTerminalRunning] = useState(false);
  const [terminalEntries, setTerminalEntries] = useState<TerminalEntry[]>([]);
  const [dbOverview, setDbOverview] = useState<{
    connected: boolean;
    isolationNotice: string;
    tables: Array<{ name: string; count: number; description: string }>;
  } | null>(null);
  const [logs, setLogs] = useState<BuilderLog[]>([]);

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjTemplate, setNewProjTemplate] = useState<'blank' | 'tasks-auth'>('tasks-auth');
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versions, setVersions] = useState<BuilderVersion[]>([]);
  const [githubModalOpen, setGithubModalOpen] = useState(false);
  const [githubRepoName, setGithubRepoName] = useState('');
  const [githubPrivate, setGithubPrivate] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [vercelModalOpen, setVercelModalOpen] = useState(false);
  const [vercelProjectName, setVercelProjectName] = useState('');
  const [deploying, setDeploying] = useState(false);
  const [lastExportUrl, setLastExportUrl] = useState<{ label: string; url: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadStatusAndProjects = useCallback(async () => {
    setLoadingProjects(true);
    try {
      const st = await fetchBuilderStatus(clientId);
      setStatus(st);
      if (st.credits) {
        setCredits(st.credits);
        cacheAgentCredits(st.credits);
      }
      if (st.authenticated && st.allowed) {
        const res = await fetchBuilderProjects(clientId);
        setProjects(res.projects);
        setActiveProject((prev) => {
          if (prev) {
            const match = res.projects.find((p) => p.id === prev.id);
            if (match) return match;
          }
          return res.projects[0] ?? null;
        });
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error cargando /agente.', 'error');
    } finally {
      setLoadingProjects(false);
    }
  }, [clientId, onNotify]);

  useEffect(() => {
    void loadStatusAndProjects();
  }, [loadStatusAndProjects]);

  const initialPromptHandledRef = useRef(false);
  useEffect(() => {
    if (initialPromptHandledRef.current || loadingProjects || !status?.allowed) return;
    const initialPrompt = window.sessionStorage.getItem('orbita_agent_initial_prompt');
    if (!initialPrompt?.trim()) return;
    initialPromptHandledRef.current = true;
    window.sessionStorage.removeItem('orbita_agent_initial_prompt');

    const start = async () => {
      try {
        let project = projects[0] ?? null;
        if (!project) {
          const created = await createBuilderProject(clientId, {
            name: 'App desde el chat',
            template: 'blank',
            description: initialPrompt.slice(0, 500),
          });
          project = created.project;
          setProjects((prev) => [created.project, ...prev]);
        }
        setActiveProject(project);
        setPrompt(initialPrompt);
        setChat([
          {
            id: `u_${Date.now()}`,
            role: 'user',
            text: initialPrompt,
            timestamp: new Date().toISOString(),
          },
        ]);
        const planRes = await requestAppPlan(clientId, project.id, { prompt: initialPrompt });
        if (planRes.credits) setCredits(planRes.credits);
        setPendingPlan({ prompt: initialPrompt, plan: planRes.plan });
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'No se pudo preparar el agente.', 'error');
      }
    };
    void start();
  }, [clientId, loadingProjects, onNotify, projects, status?.allowed]);

  useEffect(() => {
    if (!activeProject) return;
    setSandbox(activeProject.sandbox ?? null);
    setGithubRepoName(activeProject.name);
    setVercelProjectName(activeProject.name);
    const exists = activeProject.files.some((f) => f.path === selectedFilePath);
    const nextPath = exists
      ? selectedFilePath
      : activeProject.files.find((f) => f.path === 'src/app/page.tsx')?.path ||
        activeProject.files[0]?.path ||
        '';
    setSelectedFilePath(nextPath);
    const file = activeProject.files.find((f) => f.path === nextPath);
    setEditorDraft(file?.content ?? '');
    setDirty(false);
  }, [activeProject?.id]);

  const selectedFile = useMemo(
    () => activeProject?.files.find((f) => f.path === selectedFilePath) ?? null,
    [activeProject, selectedFilePath]
  );

  const selectFile = (file: BuilderFile) => {
    setSelectedFilePath(file.path);
    setEditorDraft(file.content);
    setDirty(false);
  };

  const handleSaveFile = async () => {
    if (!activeProject || !selectedFilePath) return;
    setSavingFile(true);
    try {
      const res = await saveBuilderFile(clientId, activeProject.id, selectedFilePath, editorDraft);
      setActiveProject({ ...activeProject, files: res.files });
      setDirty(false);
      onNotify(`Guardado: ${selectedFilePath}`, 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error guardando archivo.', 'error');
    } finally {
      setSavingFile(false);
    }
  };

  const handleCreateFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !newFilePath.trim()) return;
    try {
      const res = await saveBuilderFile(clientId, activeProject.id, newFilePath.trim(), '');
      setActiveProject({ ...activeProject, files: res.files });
      setSelectedFilePath(newFilePath.trim());
      setEditorDraft('');
      setNewFilePath('');
      setAddingFile(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'No se pudo crear el archivo.', 'error');
    }
  };

  const handleDeleteFile = async (filePath: string) => {
    if (!activeProject) return;
    try {
      const res = await deleteBuilderFile(clientId, activeProject.id, filePath);
      setActiveProject({ ...activeProject, files: res.files });
      if (selectedFilePath === filePath) {
        const next = res.files[0];
        setSelectedFilePath(next?.path ?? '');
        setEditorDraft(next?.content ?? '');
      }
      onNotify(`Eliminado: ${filePath}`, 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error eliminando archivo.', 'error');
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) return;
    try {
      const res = await createBuilderProject(clientId, {
        name: newProjName.trim(),
        template: newProjTemplate,
        description:
          newProjTemplate === 'tasks-auth'
            ? 'App de tareas fullstack con inicio de sesión y almacenamiento aislado.'
            : 'Proyecto Next.js App Router + TypeScript + Tailwind.',
      });
      setProjects((prev) => [res.project, ...prev]);
      setActiveProject(res.project);
      setCreateOpen(false);
      setNewProjName('');
      setChat([
        {
          id: `sys_${Date.now()}`,
          role: 'system',
          text:
            newProjTemplate === 'tasks-auth'
              ? `Proyecto "${res.project.name}" creado con autenticación scrypt, API validada con zod y almacenamiento aislado (demo@tareas.local / demo12345). Pulsa "Iniciar vista previa" para ejecutarlo en E2B.`
              : `Proyecto "${res.project.name}" creado. Describe qué deseas construir o adjunta una captura.`,
          timestamp: new Date().toISOString(),
        },
      ]);
      onNotify('Proyecto creado en Neon PostgreSQL.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error creando proyecto.', 'error');
    }
  };

  const handleDuplicate = async () => {
    if (!activeProject) return;
    try {
      const res = await duplicateBuilderProject(clientId, activeProject.id);
      setProjects((prev) => [res.project, ...prev]);
      setActiveProject(res.project);
      onNotify('Proyecto duplicado.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error duplicando proyecto.', 'error');
    }
  };

  const handleDeleteProject = async () => {
    if (!activeProject) return;
    try {
      await deleteBuilderProject(clientId, activeProject.id);
      const next = projects.filter((p) => p.id !== activeProject.id);
      setProjects(next);
      setActiveProject(next[0] ?? null);
      setSandbox(null);
      onNotify('Proyecto eliminado.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error eliminando proyecto.', 'error');
    }
  };

  const handleStartPreview = async () => {
    if (!activeProject) return;
    setStartingSandbox(true);
    setRightTab('preview');
    try {
      const res = await startSandbox(clientId, activeProject.id);
      setSandbox(res.sandbox);
      if ('credits' in res && res.credits) {
        setCredits(res.credits as BuilderCredits);
        cacheAgentCredits(res.credits as BuilderCredits);
      }
      setActiveProject({ ...activeProject, previewUrl: res.previewUrl, activeSandboxId: res.sandbox.sandboxId });
      setPreviewKey((k) => k + 1);
      if (res.log) {
        setTerminalEntries((prev) => [
          {
            id: `t_${Date.now()}`,
            command: 'npm run dev (E2B sandbox)',
            exitCode: 0,
            stdout: res.log,
            stderr: '',
            durationMs: 0,
          },
          ...prev,
        ]);
      }
      onNotify('Vista previa Next.js activa en E2B.', 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error iniciando vista previa.';
      setLastError(msg);
      onNotify(msg, 'error');
    } finally {
      setStartingSandbox(false);
    }
  };

  const handleRestartPreview = async () => {
    if (!activeProject) return;
    setStartingSandbox(true);
    try {
      const res = await restartSandbox(clientId, activeProject.id);
      setSandbox(res.sandbox);
      if (res.credits) {
        setCredits(res.credits);
        cacheAgentCredits(res.credits);
      }
      setPreviewKey((k) => k + 1);
      onNotify('Servidor Next.js reiniciado.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error reiniciando servidor.', 'error');
    } finally {
      setStartingSandbox(false);
    }
  };

  const handleStopSandbox = async () => {
    if (!activeProject) return;
    try {
      const res = await stopSandbox(clientId, activeProject.id);
      setSandbox(null);
      if (res.credits) {
        setCredits(res.credits);
        cacheAgentCredits(res.credits);
      }
      setActiveProject({ ...activeProject, previewUrl: null, activeSandboxId: null });
      onNotify(`Sandbox apagado (${res.elapsedMinutes} min registrados).`, 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error deteniendo sandbox.', 'error');
    }
  };

  const handleRunTerminal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !terminalCmd.trim()) return;
    const cmd = terminalCmd.trim();
    setTerminalCmd('');
    setTerminalRunning(true);
    try {
      const res = await runSandboxCommand(clientId, activeProject.id, cmd);
      setTerminalEntries((prev) => [{ id: `cmd_${Date.now()}`, command: cmd, ...res }, ...prev]);
      if (res.exitCode !== 0 && res.stderr) {
        setLastError(res.stderr.slice(0, 1200));
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error ejecutando comando.', 'error');
    } finally {
      setTerminalRunning(false);
    }
  };

  const handleRefreshSideTab = async (tab: RightTab) => {
    setRightTab(tab);
    if (tab === 'database') {
      try {
        const overview = await fetchDbOverview(clientId);
        setDbOverview(overview);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Error leyendo BD Neon.', 'error');
      }
    } else if (tab === 'logs' && activeProject) {
      try {
        const res = await fetchBuilderLogs(clientId, activeProject.id);
        setLogs(res.logs);
      } catch {
        // non-fatal
      }
    }
  };

  const handleCheckConnections = async () => {
    setCheckingConn(true);
    try {
      const report = await fetchConnections(clientId);
      setConnections(report);
      onNotify(
        report.allConnected ? 'Las 5 conexiones están activas.' : 'Alguna conexión requiere atención.',
        report.allConnected ? 'info' : 'error'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error verificando conexiones.', 'error');
    } finally {
      setCheckingConn(false);
    }
  };

  const handleAttachImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      onNotify('La captura no puede superar 4 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      if (comma > 0) {
        setAttachedImg({
          base64: result.slice(comma + 1),
          mime: file.type || 'image/png',
          name: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleProposePlan = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeProject || !prompt.trim()) return;
    const text = prompt.trim();
    setPlanning(true);
    setChat((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, role: 'user', text: attachedImg ? `${text}\n[Captura: ${attachedImg.name}]` : text, timestamp: new Date().toISOString() },
    ]);
    try {
      const res = await requestAppPlan(clientId, activeProject.id, {
        prompt: text,
        imageBase64: attachedImg?.base64,
        imageMimeType: attachedImg?.mime,
      });
      if (res.credits) setCredits(res.credits);
      setPendingPlan({ prompt: text, plan: res.plan });
      setPrompt('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'No se pudo generar el plan.', 'error');
    } finally {
      setPlanning(false);
    }
  };

  const executeAgentRun = async (runPrompt: string, approvedPlan?: ProposedPlan) => {
    if (!activeProject) return;
    const ac = new AbortController();
    abortRef.current = ac;
    setRunning(true);
    setRunStatus('Preparando ejecución…');
    setSteps([]);
    setDiffs([]);
    setPendingPlan(null);
    setLastError(null);

    try {
      await runAgentStream(
        clientId,
        activeProject.id,
        {
          prompt: runPrompt,
          approvedPlan,
          imageBase64: attachedImg?.base64,
          imageMimeType: attachedImg?.mime,
        },
        ac.signal,
        (event, data) => {
          if (event === 'status') {
            setRunStatus(String(data.text || ''));
          } else if (event === 'sandbox' && data.sandbox) {
            setSandbox(data.sandbox as SandboxInfo);
          } else if (event === 'step') {
            const tool = String(data.tool || 'tool');
            const st = (data.status === 'completed' || data.status === 'error' ? data.status : 'running') as StepItem['status'];
            const summary = String(data.summary || '');
            setSteps((prev) => {
              const lastIdx = prev.length - 1;
              if (lastIdx >= 0 && prev[lastIdx].tool === tool && prev[lastIdx].status === 'running' && st !== 'running') {
                const copy = [...prev];
                copy[lastIdx] = { ...copy[lastIdx], status: st, summary };
                return copy;
              }
              return [...prev, { id: `st_${Date.now()}_${Math.random()}`, tool, status: st, summary }];
            });
            if (st === 'error' && data.detail) {
              setLastError(String(data.detail));
            }
          } else if (event === 'diff' && data.diff) {
            setDiffs((prev) => [...prev, data.diff as FileDiffSummary]);
          } else if (event === 'files_updated' && Array.isArray(data.files)) {
            const nextFiles = data.files as BuilderFile[];
            setActiveProject((prev) => (prev ? { ...prev, files: nextFiles } : prev));
            const matching = nextFiles.find((f) => f.path === selectedFilePath);
            if (matching) setEditorDraft(matching.content);
          } else if (event === 'terminal') {
            setTerminalEntries((prev) => [
              {
                id: `term_${Date.now()}_${Math.random()}`,
                command: String(data.command || ''),
                exitCode: Number(data.exitCode ?? 0),
                stdout: String(data.stdout ?? ''),
                stderr: String(data.stderr ?? ''),
                durationMs: Number(data.durationMs ?? 0),
              },
              ...prev,
            ]);
            if (Number(data.exitCode ?? 0) !== 0) {
              setLastError(`${String(data.stdout ?? '')}\n${String(data.stderr ?? '')}`.trim().slice(0, 1400));
            }
          } else if (event === 'preview' && typeof data.previewUrl === 'string') {
            setSandbox((prev) => (prev ? { ...prev, previewUrl: String(data.previewUrl) } : prev));
            setPreviewKey((k) => k + 1);
          } else if (event === 'credits' && data.credits) {
            const nextCredits = data.credits as BuilderCredits;
            setCredits(nextCredits);
            cacheAgentCredits(nextCredits);
          } else if (event === 'done') {
            setChat((prev) => [
              ...prev,
              {
                id: `a_${Date.now()}`,
                role: 'assistant',
                text: String(data.message || 'Cambios completados.'),
                compiledOk:
                  data.compiledOk === true ? true : data.compiledOk === false ? false : null,
                timestamp: new Date().toISOString(),
              },
            ]);
            setAttachedImg(null);
          } else if (event === 'error') {
            const msg = String(data.message || 'Error en el agente.');
            setLastError(msg);
            setChat((prev) => [
              ...prev,
              { id: `e_${Date.now()}`, role: 'system', text: `Error: ${msg}`, compiledOk: false, timestamp: new Date().toISOString() },
            ]);
          }
        }
      );
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        const msg = err instanceof Error ? err.message : 'Error ejecutando el agente.';
        setLastError(msg);
        onNotify(msg, 'error');
      }
    } finally {
      setRunning(false);
      setRunStatus('');
      abortRef.current = null;
    }
  };

  const handleStopAgent = () => {
    abortRef.current?.abort();
    setRunning(false);
    setRunStatus('');
    onNotify('Ejecución detenida.', 'info');
  };

  const handleUndoLatest = async () => {
    if (!activeProject) return;
    try {
      const { versions: list } = await fetchBuilderVersions(clientId, activeProject.id);
      if (list.length === 0) {
        onNotify('No hay puntos de restauración aún.', 'info');
        return;
      }
      const target = list.find((v) => v.label.startsWith('Antes de:')) || list[0];
      const res = await restoreBuilderVersion(clientId, activeProject.id, target.id);
      if (res.project) {
        setActiveProject(res.project);
        const f = res.project.files.find((x) => x.path === selectedFilePath) || res.project.files[0];
        if (f) {
          setSelectedFilePath(f.path);
          setEditorDraft(f.content);
        }
      }
      onNotify(`Restaurado: ${target.label}`, 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error al deshacer.', 'error');
    }
  };

  const handleOpenVersions = async () => {
    if (!activeProject) return;
    setVersionsOpen(true);
    try {
      const res = await fetchBuilderVersions(clientId, activeProject.id);
      setVersions(res.versions);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error cargando versiones.', 'error');
    }
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (!activeProject) return;
    try {
      const res = await restoreBuilderVersion(clientId, activeProject.id, versionId);
      if (res.project) {
        setActiveProject(res.project);
      }
      setVersionsOpen(false);
      onNotify('Versión restaurada.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error restaurando versión.', 'error');
    }
  };

  const handleFixError = () => {
    if (!lastError || !activeProject) return;
    void executeAgentRun(
      `Corrige exactamente este error real de compilación/ejecución, vuelve a compilar con compile_check y confirma el resultado:\n\n${lastError}`
    );
  };

  const handleGitHubExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject) return;
    setExporting(true);
    try {
      const res = await exportToGitHub(clientId, activeProject.id, {
        confirmed: true,
        repoName: githubRepoName.trim() || activeProject.name,
        isPrivate: githubPrivate,
      });
      setGithubModalOpen(false);
      setLastExportUrl({ label: `GitHub: ${res.fullName}`, url: res.repoUrl });
      onNotify(`Exportado a GitHub (${res.fileCount} archivos).`, 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error exportando a GitHub.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleVercelDeploy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject) return;
    setDeploying(true);
    try {
      const res = await deployToVercel(clientId, activeProject.id, {
        confirmed: true,
        projectName: vercelProjectName.trim() || activeProject.name,
      });
      setVercelModalOpen(false);
      setLastExportUrl({ label: `Vercel (${res.readyState})`, url: res.url });
      onNotify('Publicación enviada a Vercel.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error publicando en Vercel.', 'error');
    } finally {
      setDeploying(false);
    }
  };

  // Auth / Plan gate
  if (loadingProjects && !status) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-secondary)]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Cargando /agente…
      </div>
    );
  }

  if (status && !status.allowed) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center bg-[var(--bg-canvas)] px-6 text-center">
        <button
          type="button"
          onClick={onBackToChat}
          className="mb-6 inline-flex items-center gap-1.5 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" /> Volver al chat
        </button>
        <div className="max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8">
          <ShieldCheck className="mx-auto h-9 w-9 text-[var(--accent)]" />
          <h1 className="mt-4 font-editorial text-2xl font-medium text-[var(--text-primary)]">
            Disponible en Pro y Ultra
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">{status.reason}</p>
        </div>
      </div>
    );
  }

  const previewWidthClass =
    viewport === 'mobile' ? 'w-[390px]' : viewport === 'tablet' ? 'w-[768px]' : 'w-full';

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Toolbar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onBackToChat}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Chat</span>
          </button>

          <select
            aria-label="Seleccionar proyecto"
            value={activeProject?.id ?? ''}
            onChange={(e) => {
              const found = projects.find((p) => p.id === e.target.value) ?? null;
              setActiveProject(found);
            }}
            className="max-w-[180px] truncate rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] outline-none sm:max-w-[230px]"
          >
            {projects.length === 0 && <option value="">Sin proyectos</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-white hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Nuevo</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          {credits && (
            <div
              title="Medición de créditos separados de /agente (cupo abierto hasta medir costo real)"
              className="hidden items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] lg:inline-flex"
            >
              <span>Tokens: {(credits.tokensIn + credits.tokensOut).toLocaleString('es-CO')}</span>
              <span>·</span>
              <span>Sandbox: {credits.sandboxMinutes} min</span>
            </div>
          )}

          {activeProject && (
            <>
              <button
                type="button"
                onClick={handleDuplicate}
                title="Duplicar proyecto"
                className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-inset)]"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleOpenVersions}
                title="Historial de versiones"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-inset)]"
              >
                <History className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Versiones</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void downloadProjectZip(clientId, activeProject.id, activeProject.name).catch((err) =>
                    onNotify(err instanceof Error ? err.message : 'Error ZIP', 'error')
                  )
                }
                title="Descargar ZIP"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-inset)]"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">ZIP</span>
              </button>

              {status?.isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => setGithubModalOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-inset)]"
                  >
                    <Github className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">GitHub</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVercelModalOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-inset)]"
                  >
                    <Rocket className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Publicar</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={handleDeleteProject}
                title="Eliminar proyecto"
                className="rounded-lg p-1.5 text-[var(--danger)] hover:bg-[var(--bg-inset)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </header>

      {lastExportUrl && (
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--accent-soft)] px-4 py-1.5 text-xs">
          <span className="flex items-center gap-2 text-[var(--text-primary)]">
            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent)]" />
            {lastExportUrl.label}:{' '}
            <a
              href={lastExportUrl.url}
              target="_blank"
              rel="noreferrer"
              className="underline hover:opacity-80"
            >
              {lastExportUrl.url}
            </a>
          </span>
          <button type="button" onClick={() => setLastExportUrl(null)} className="opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Mobile View Switcher */}
      <div className="flex shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] md:hidden">
        {(['chat', 'code', 'preview'] as const).map((pane) => (
          <button
            key={pane}
            type="button"
            onClick={() => {
              setMobilePane(pane);
              if (pane === 'code') setRightTab('code');
              if (pane === 'preview') setRightTab('preview');
            }}
            className={`flex-1 py-2 text-xs font-medium capitalize ${
              mobilePane === pane
                ? 'border-b-2 border-[var(--accent)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            {pane === 'chat' ? 'Chat' : pane === 'code' ? 'Código' : 'Vista previa'}
          </button>
        ))}
      </div>

      {/* Main Workspace */}
      {!activeProject ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <Rocket className="h-10 w-10 text-[var(--accent)]" />
          <h2 className="mt-4 font-editorial text-2xl font-medium">Crea tu primera app Next.js</h2>
          <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
            Cada proyecto corre en un sandbox E2B aislado (2 GB RAM) con archivos guardados fuera del sandbox en Neon PostgreSQL.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setNewProjName('Tareas Claras');
                setNewProjTemplate('tasks-auth');
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-white hover:opacity-90"
            >
              <Plus className="h-4 w-4" />
              App de tareas con inicio de sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setNewProjName('');
                setNewProjTemplate('blank');
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-inset)]"
            >
              Proyecto Next.js en blanco
            </button>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* LEFT: Agent Chat, Plan, Progress & Diffs */}
          <section
            className={`${
              mobilePane === 'chat' ? 'flex' : 'hidden'
            } w-full shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] md:flex md:w-[370px] lg:w-[410px]`}
          >
            <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
              {chat.length === 0 && !pendingPlan && steps.length === 0 && (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 text-xs text-[var(--text-secondary)]">
                  Describe la aplicación que quieres crear o cambiar (o adjunta una captura). Primero propondré un plan para tu aprobación y luego compilaré dentro del sandbox E2B.
                </div>
              )}

              {chat.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    m.role === 'user'
                      ? 'ml-6 bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : m.role === 'system'
                        ? 'border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)]'
                        : 'mr-2 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)]'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.text}</p>
                  {m.compiledOk === true && (
                    <span className="mt-2 inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" /> Compilación verificada
                    </span>
                  )}
                  {m.compiledOk === false && (
                    <span className="mt-2 inline-flex items-center gap-1 rounded bg-rose-500/15 px-2 py-0.5 text-[11px] text-rose-400">
                      <AlertTriangle className="h-3 w-3" /> Compilación con errores
                    </span>
                  )}
                </div>
              ))}

              {/* Proposed Plan */}
              {pendingPlan && (
                <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-canvas)] p-3.5 text-xs">
                  <div className="font-semibold text-[var(--text-primary)]">Plan propuesto</div>
                  <p className="mt-1 text-[var(--text-secondary)]">{pendingPlan.plan.summary}</p>
                  <ol className="mt-2.5 space-y-1.5">
                    {pendingPlan.plan.steps.map((s, idx) => (
                      <li key={s.id} className="rounded-lg bg-[var(--bg-inset)] px-2.5 py-1.5">
                        <div className="font-medium text-[var(--text-primary)]">
                          {idx + 1}. {s.title}
                        </div>
                        {s.detail && <div className="text-[11px] text-[var(--text-muted)]">{s.detail}</div>}
                      </li>
                    ))}
                  </ol>
                  {pendingPlan.plan.packagesToInstall.length > 0 && (
                    <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                      Paquetes: {pendingPlan.plan.packagesToInstall.join(', ')}
                    </p>
                  )}
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => void executeAgentRun(pendingPlan.prompt, pendingPlan.plan)}
                      className="flex-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 font-medium text-white hover:opacity-90"
                    >
                      Aprobar y ejecutar
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingPlan(null)}
                      className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-inset)]"
                    >
                      Descartar
                    </button>
                  </div>
                </div>
              )}

              {/* Live progress steps */}
              {steps.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-[11px]">
                  <div className="flex items-center justify-between font-medium text-[var(--text-secondary)]">
                    <span>Progreso del agente</span>
                    {running && (
                      <span className="inline-flex items-center gap-1 text-[var(--accent)]">
                        <Loader2 className="h-3 w-3 animate-spin" /> {runStatus}
                      </span>
                    )}
                  </div>
                  {steps.map((st) => (
                    <div key={st.id} className="flex items-start gap-2">
                      {st.status === 'running' ? (
                        <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin text-[var(--accent)]" />
                      ) : st.status === 'error' ? (
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-rose-400" />
                      ) : (
                        <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400" />
                      )}
                      <span className="text-[var(--text-primary)]">{st.summary}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Diffs */}
              {diffs.length > 0 && (
                <div className="space-y-1.5">
                  {diffs.map((d, i) => (
                    <details
                      key={`${d.path}-${i}`}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2 text-[11px]"
                    >
                      <summary className="cursor-pointer font-mono text-[var(--text-primary)]">
                        {d.action.toUpperCase()} {d.path}{' '}
                        <span className="text-emerald-400">+{d.added}</span>{' '}
                        <span className="text-rose-400">-{d.removed}</span>
                      </summary>
                      <pre className="mt-1.5 max-h-40 overflow-auto rounded bg-[var(--bg-inset)] p-2 font-mono text-[10px] leading-relaxed text-[var(--text-secondary)]">
                        {d.preview}
                      </pre>
                    </details>
                  ))}
                </div>
              )}
            </div>

            {/* Action buttons: Stop / Undo / Fix Error */}
            <div className="flex items-center gap-1.5 border-t border-[var(--border-subtle)] px-3 py-2">
              {running && (
                <button
                  type="button"
                  onClick={handleStopAgent}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90"
                >
                  <Square className="h-3 w-3" /> Detener
                </button>
              )}
              <button
                type="button"
                disabled={running}
                onClick={handleUndoLatest}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-inset)] disabled:opacity-40"
              >
                <Undo2 className="h-3 w-3" /> Deshacer
              </button>
              {lastError && (
                <button
                  type="button"
                  disabled={running}
                  onClick={handleFixError}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-40"
                >
                  <Wrench className="h-3 w-3" /> Arreglar error
                </button>
              )}
            </div>

            {/* Composer */}
            <form onSubmit={handleProposePlan} className="border-t border-[var(--border-subtle)] p-3">
              {attachedImg && (
                <div className="mb-2 flex items-center justify-between rounded-lg bg-[var(--bg-inset)] px-2.5 py-1 text-[11px]">
                  <span className="truncate">{attachedImg.name}</span>
                  <button type="button" onClick={() => setAttachedImg(null)}>
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleProposePlan();
                  }
                }}
                rows={3}
                placeholder="Describe qué crear o cambiar (ej: agrega filtro por prioridad y edición de tareas)…"
                className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
              <div className="mt-2 flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAttachImage}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Adjuntar captura de pantalla"
                    className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-inset)]"
                  >
                    <ImagePlus className="h-4 w-4" />
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={planning || running || !prompt.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-40"
                >
                  {planning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  {planning ? 'Planificando…' : 'Proponer plan'}
                </button>
              </div>
            </form>
          </section>

          {/* RIGHT: Tabs (Preview, Code, Terminal, Database, Logs) */}
          <section
            className={`${
              mobilePane !== 'chat' ? 'flex' : 'hidden'
            } min-w-0 flex-1 flex-col bg-[var(--bg-canvas)] md:flex`}
          >
            {/* Tab Bar */}
            <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2">
              <div className="flex items-center gap-1 overflow-x-auto">
                {(
                  [
                    { id: 'preview', label: 'Vista previa', icon: Eye },
                    { id: 'code', label: 'Código', icon: Code2 },
                    { id: 'terminal', label: 'Terminal', icon: TerminalIcon },
                    { id: 'database', label: 'Base de datos', icon: Database },
                    { id: 'logs', label: 'Registros', icon: ScrollText },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => void handleRefreshSideTab(id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      rightTab === id
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-inset)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
              </div>

              {rightTab === 'preview' && (
                <div className="hidden items-center gap-1 lg:flex">
                  {(['desktop', 'tablet', 'mobile'] as const).map((v) => {
                    const Icon = v === 'desktop' ? Laptop : v === 'tablet' ? Tablet : Smartphone;
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setViewport(v)}
                        title={v}
                        className={`rounded p-1 ${
                          viewport === v
                            ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    );
                  })}
                  {sandbox?.previewUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPreviewKey((k) => k + 1)}
                        title="Recargar vista previa"
                        className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-inset)]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                      <a
                        href={sandbox.previewUrl}
                        target="_blank"
                        rel="noreferrer"
                        title="Abrir en pestaña nueva"
                        className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-inset)]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* PREVIEW TAB */}
            {rightTab === 'preview' && (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-1.5 text-[11px]">
                  <span className="text-[var(--text-secondary)]">
                    {sandbox
                      ? `E2B activo · ${sandbox.memoryMB} MB RAM · ${sandbox.sandboxId.slice(0, 12)}`
                      : 'Sandbox E2B detenido (se apaga tras 12 min de inactividad)'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {!sandbox ? (
                      <button
                        type="button"
                        disabled={startingSandbox}
                        onClick={handleStartPreview}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 font-medium text-white hover:opacity-90 disabled:opacity-50"
                      >
                        {startingSandbox ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Play className="h-3 w-3" />
                        )}
                        {startingSandbox ? 'Iniciando Next.js…' : 'Iniciar vista previa'}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={startingSandbox}
                          onClick={handleRestartPreview}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[var(--text-primary)] hover:opacity-90"
                        >
                          <RefreshCw className={`h-3 w-3 ${startingSandbox ? 'animate-spin' : ''}`} />
                          Reiniciar
                        </button>
                        <button
                          type="button"
                          onClick={handleStopSandbox}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-rose-300 hover:bg-rose-500/20"
                        >
                          <Square className="h-3 w-3" /> Apagar
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-3">
                  {sandbox?.previewUrl ? (
                    <iframe
                      key={previewKey}
                      title="Vista previa Next.js en E2B"
                      src={sandbox.previewUrl}
                      className={`h-full ${previewWidthClass} rounded-xl border border-[var(--border-subtle)] bg-white shadow-sm`}
                    />
                  ) : (
                    <div className="max-w-sm text-center text-sm text-[var(--text-secondary)]">
                      <Eye className="mx-auto mb-3 h-8 w-8 opacity-40" />
                      <p>Pulsa <strong>Iniciar vista previa</strong> para levantar Next.js en tu sandbox E2B aislado de 2 GB.</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* CODE TAB (File Tree + Monaco Editor) */}
            {rightTab === 'code' && (
              <div className="flex min-h-0 flex-1 overflow-hidden">
                <aside className="flex w-52 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-2.5 py-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    <span>Archivos ({activeProject.files.length})</span>
                    <button
                      type="button"
                      onClick={() => setAddingFile((v) => !v)}
                      title="Nuevo archivo"
                      className="rounded p-0.5 hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]"
                    >
                      <FilePlus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {addingFile && (
                    <form onSubmit={handleCreateFile} className="border-b border-[var(--border-subtle)] p-2">
                      <input
                        autoFocus
                        value={newFilePath}
                        onChange={(e) => setNewFilePath(e.target.value)}
                        placeholder="src/lib/util.ts"
                        className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] outline-none"
                      />
                    </form>
                  )}
                  <div className="flex-1 overflow-y-auto p-1.5">
                    {[...activeProject.files]
                      .sort((a, b) => a.path.localeCompare(b.path))
                      .map((f) => {
                        const active = f.path === selectedFilePath;
                        return (
                          <div
                            key={f.path}
                            className={`group flex items-center justify-between rounded-md px-2 py-1 text-[11.5px] ${
                              active
                                ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-inset)]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => selectFile(f)}
                              className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                            >
                              <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-70" />
                              <span className="truncate font-mono">{f.path}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteFile(f.path)}
                              className="opacity-0 group-hover:opacity-100"
                              title="Eliminar archivo"
                            >
                              <Trash2 className="h-3 w-3 text-rose-400" />
                            </button>
                          </div>
                        );
                      })}
                  </div>
                </aside>

                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs">
                    <span className="truncate font-mono text-[var(--text-primary)]">
                      {selectedFilePath || 'Selecciona un archivo'}
                      {dirty && <span className="ml-2 text-amber-400">● sin guardar</span>}
                    </span>
                    <button
                      type="button"
                      disabled={!dirty || savingFile}
                      onClick={() => void handleSaveFile()}
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-40"
                    >
                      {savingFile ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                      Guardar
                    </button>
                  </div>
                  <div className="min-h-0 flex-1">
                    {selectedFile ? (
                      <Editor
                        height="100%"
                        theme={isDarkTheme ? 'vs-dark' : 'light'}
                        language={getMonacoLanguage(selectedFile.path)}
                        value={editorDraft}
                        onChange={(val) => {
                          setEditorDraft(val ?? '');
                          setDirty(true);
                        }}
                        options={{
                          minimap: { enabled: false },
                          fontSize: 13,
                          wordWrap: 'on',
                          automaticLayout: true,
                          scrollBeyondLastLine: false,
                        }}
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-sm text-[var(--text-muted)]">
                        Selecciona o crea un archivo.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TERMINAL TAB */}
            {rightTab === 'terminal' && (
              <div className="flex min-h-0 flex-1 flex-col p-3">
                <form onSubmit={handleRunTerminal} className="flex gap-2">
                  <input
                    value={terminalCmd}
                    onChange={(e) => setTerminalCmd(e.target.value)}
                    placeholder="Comando en sandbox E2B (ej: npx tsc --noEmit, ls -la, cat package.json)"
                    className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    disabled={terminalRunning || !terminalCmd.trim()}
                    className="rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-white disabled:opacity-40"
                  >
                    {terminalRunning ? 'Ejecutando…' : 'Ejecutar'}
                  </button>
                </form>
                <div className="mt-3 flex-1 space-y-2 overflow-y-auto font-mono text-[11px]">
                  {terminalEntries.length === 0 ? (
                    <p className="text-[var(--text-muted)]">
                      Aún no hay comandos ejecutados. Los comandos corren dentro del sandbox E2B aislado, nunca en el servidor de Órbita.
                    </p>
                  ) : (
                    terminalEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
                      >
                        <div className="flex items-center justify-between text-[var(--text-secondary)]">
                          <span>$ {entry.command}</span>
                          <span className={entry.exitCode === 0 ? 'text-emerald-400' : 'text-rose-400'}>
                            exit {entry.exitCode}
                          </span>
                        </div>
                        {entry.stdout && (
                          <pre className="mt-1.5 max-h-56 overflow-auto whitespace-pre-wrap text-[var(--text-primary)]">
                            {entry.stdout}
                          </pre>
                        )}
                        {entry.stderr && (
                          <pre className="mt-1.5 max-h-40 overflow-auto whitespace-pre-wrap text-rose-300">
                            {entry.stderr}
                          </pre>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* DATABASE TAB */}
            {rightTab === 'database' && (
              <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-[var(--text-primary)]">
                  <div className="flex items-center gap-2 font-semibold">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    Aislamiento de base de datos activo
                  </div>
                  <p className="mt-1 text-[var(--text-secondary)]">
                    {dbOverview?.isolationNotice ||
                      'Las apps generadas nunca reciben DATABASE_URL ni acceso a la base de datos interna de Órbita. Cada app incluye db/migrations/ y su propio .env.example.'}
                  </p>
                </div>

                {dbOverview?.tables && (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {dbOverview.tables.map((t) => (
                      <div
                        key={t.name}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
                      >
                        <div className="font-mono text-[11px] text-[var(--accent)]">{t.name}</div>
                        <div className="mt-1 text-lg font-semibold">{t.count}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">{t.description}</div>
                      </div>
                    ))}
                  </div>
                )}

                {status?.templateSpec && (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                    <div className="font-semibold">
                      Plantilla E2B: {status.templateSpec.templateName} ({status.templateSpec.memoryMB} MB RAM /{' '}
                      {status.templateSpec.cpuCount} vCPU)
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      {status.templateSpec.description}
                    </p>
                    <pre className="mt-2 overflow-auto rounded-lg bg-[var(--bg-inset)] p-2.5 font-mono text-[10.5px] text-[var(--text-primary)]">
                      {status.templateSpec.dockerfile}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {/* LOGS & CONNECTIONS TAB */}
            {rightTab === 'logs' && (
              <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Estado de conexiones (sin mostrar secretos)</span>
                  <button
                    type="button"
                    disabled={checkingConn}
                    onClick={() => void handleCheckConnections()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] hover:bg-[var(--bg-inset)]"
                  >
                    <RefreshCw className={`h-3 w-3 ${checkingConn ? 'animate-spin' : ''}`} />
                    Verificar conexiones
                  </button>
                </div>

                {connections && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {connections.items.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-start justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
                      >
                        <div>
                          <div className="font-mono text-[11px] font-semibold">{item.key}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">{item.message}</div>
                        </div>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            item.connected ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
                          }`}
                        >
                          {item.connected ? 'OK' : 'Error'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="font-semibold">Registros recientes del proyecto</div>
                  {logs.length === 0 ? (
                    <p className="text-[var(--text-muted)]">Sin registros aún.</p>
                  ) : (
                    logs.map((l) => (
                      <div
                        key={l.id}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-[11px]"
                      >
                        <span className="mr-2 uppercase opacity-60">[{l.source}]</span>
                        <span className={l.level === 'error' ? 'text-rose-400' : 'text-[var(--text-primary)]'}>
                          {l.message}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Modal: Create Project */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleCreateProject}
            className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-lg font-medium">Nuevo proyecto Next.js</h3>
              <button type="button" onClick={() => setCreateOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="text-[var(--text-secondary)]">Nombre del proyecto</label>
                <input
                  required
                  value={newProjName}
                  onChange={(e) => setNewProjName(e.target.value)}
                  placeholder="Ej: Tareas Claras"
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 outline-none"
                />
              </div>
              <div>
                <label className="text-[var(--text-secondary)]">Plantilla</label>
                <select
                  value={newProjTemplate}
                  onChange={(e) => setNewProjTemplate(e.target.value as 'blank' | 'tasks-auth')}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 outline-none"
                >
                  <option value="tasks-auth">App de tareas con inicio de sesión (prueba fullstack)</option>
                  <option value="blank">Next.js App Router en blanco</option>
                </select>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5"
              >
                Cancelar
              </button>
              <button type="submit" className="rounded-lg bg-[var(--accent)] px-4 py-1.5 font-medium text-white">
                Crear
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Versions */}
      {versionsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-lg font-medium">Versiones y puntos de restauración</h3>
              <button type="button" onClick={() => setVersionsOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 max-h-80 space-y-2 overflow-y-auto text-xs">
              {versions.length === 0 ? (
                <p className="text-[var(--text-muted)]">No hay versiones guardadas.</p>
              ) : (
                versions.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">{v.label}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {v.filesCount} archivos · {new Date(v.createdAt).toLocaleString('es-CO')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRestoreVersion(v.id)}
                      className="shrink-0 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 hover:bg-[var(--bg-inset)]"
                    >
                      Restaurar
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: GitHub Export (Admin-only + Confirmation) */}
      {githubModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleGitHubExport}
            className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-lg font-medium">Confirmar exportación a GitHub</h3>
              <button type="button" onClick={() => setGithubModalOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">
              Se creará un repositorio nuevo en tu cuenta de GitHub sin incluir archivos <code>.env</code> ni secretos.
            </p>
            <div className="mt-3 space-y-2.5 text-xs">
              <input
                required
                value={githubRepoName}
                onChange={(e) => setGithubRepoName(e.target.value)}
                placeholder="nombre-del-repositorio"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 outline-none"
              />
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={githubPrivate}
                  onChange={(e) => setGithubPrivate(e.target.checked)}
                />
                Repositorio privado
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setGithubModalOpen(false)}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={exporting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-1.5 font-medium text-white disabled:opacity-50"
              >
                {exporting && <Loader2 className="h-3 w-3 animate-spin" />}
                Confirmar y exportar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Vercel Deploy (Admin-only + Confirmation) */}
      {vercelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleVercelDeploy}
            className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-lg font-medium">Confirmar publicación en Vercel</h3>
              <button type="button" onClick={() => setVercelModalOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">
              Esta acción desplegará el proyecto actual en producción en Vercel (solo administrador). No se envían secretos de Órbita.
            </p>
            <input
              required
              value={vercelProjectName}
              onChange={(e) => setVercelProjectName(e.target.value)}
              placeholder="nombre-en-vercel"
              className="mt-3 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs outline-none"
            />
            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setVercelModalOpen(false)}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={deploying}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-1.5 font-medium text-white disabled:opacity-50"
              >
                {deploying && <Loader2 className="h-3 w-3 animate-spin" />}
                Confirmar y publicar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
