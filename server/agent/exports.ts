import JSZip from 'jszip';
import { normalizeProjectPath, sanitizeSandboxFileContent, type VirtualFile } from '../sandbox/types.ts';

export async function buildProjectZipBuffer(files: VirtualFile[]): Promise<Buffer> {
  const zip = new JSZip();
  for (const file of files) {
    const cleanPath = normalizeProjectPath(file.path);
    const lower = cleanPath.toLowerCase();
    // Never include real .env secrets in exported ZIP
    if (lower === '.env' || lower === '.env.local' || lower === '.env.production') {
      continue;
    }
    const safeContent = sanitizeSandboxFileContent(cleanPath, file.content);
    zip.file(cleanPath, safeContent);
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

function slugifyRepoName(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || `orbita-app-${Date.now().toString(36)}`;
}

export async function exportProjectToGitHub(params: {
  repoName: string;
  description?: string;
  isPrivate: boolean;
  files: VirtualFile[];
}): Promise<{ repoUrl: string; fullName: string; fileCount: number }> {
  const token = process.env.GITHUB?.trim();
  if (!token) {
    throw new Error('El secreto GITHUB no está configurado en el servidor.');
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'orbita-app-builder',
    'Content-Type': 'application/json',
  };

  const cleanRepo = slugifyRepoName(params.repoName);

  // 1. Create repository
  const createRes = await fetch('https://api.github.com/user/repos', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: cleanRepo,
      description: (params.description || 'App Next.js generada con Órbita').slice(0, 200),
      private: params.isPrivate,
      auto_init: true,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!createRes.ok) {
    const errBody = await createRes.text().catch(() => '');
    throw new Error(`GitHub rechazó crear el repositorio (HTTP ${createRes.status}): ${errBody.slice(0, 240)}`);
  }

  const repo = (await createRes.json()) as {
    html_url: string;
    full_name: string;
    default_branch?: string;
  };
  const branch = repo.default_branch || 'main';

  // 2. Get HEAD commit + base tree
  const refRes = await fetch(`https://api.github.com/repos/${repo.full_name}/git/ref/heads/${branch}`, {
    headers,
    signal: AbortSignal.timeout(15_000),
  });
  if (!refRes.ok) {
    throw new Error(`No se pudo leer la rama inicial de GitHub (HTTP ${refRes.status}).`);
  }
  const refData = (await refRes.json()) as { object: { sha: string } };
  const baseCommitSha = refData.object.sha;

  const commitRes = await fetch(`https://api.github.com/repos/${repo.full_name}/git/commits/${baseCommitSha}`, {
    headers,
    signal: AbortSignal.timeout(15_000),
  });
  const commitData = (await commitRes.json()) as { tree: { sha: string } };

  // 3. Build Git tree with safe project files
  const safeFiles = params.files.filter((f) => {
    const p = normalizeProjectPath(f.path).toLowerCase();
    return p !== '.env' && p !== '.env.local' && p !== '.env.production';
  });

  const treeEntries = safeFiles.map((f) => ({
    path: normalizeProjectPath(f.path),
    mode: '100644' as const,
    type: 'blob' as const,
    content: sanitizeSandboxFileContent(normalizeProjectPath(f.path), f.content),
  }));

  const treeRes = await fetch(`https://api.github.com/repos/${repo.full_name}/git/trees`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      base_tree: commitData.tree.sha,
      tree: treeEntries,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!treeRes.ok) {
    throw new Error(`Error creando árbol en GitHub (HTTP ${treeRes.status}).`);
  }
  const newTree = (await treeRes.json()) as { sha: string };

  const newCommitRes = await fetch(`https://api.github.com/repos/${repo.full_name}/git/commits`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: 'Exportación inicial desde Órbita',
      tree: newTree.sha,
      parents: [baseCommitSha],
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!newCommitRes.ok) {
    throw new Error(`Error creando commit en GitHub (HTTP ${newCommitRes.status}).`);
  }
  const newCommit = (await newCommitRes.json()) as { sha: string };

  const updateRefRes = await fetch(`https://api.github.com/repos/${repo.full_name}/git/refs/heads/${branch}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ sha: newCommit.sha, force: false }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!updateRefRes.ok) {
    throw new Error(`Error actualizando rama en GitHub (HTTP ${updateRefRes.status}).`);
  }

  return {
    repoUrl: repo.html_url,
    fullName: repo.full_name,
    fileCount: safeFiles.length,
  };
}

export async function deployProjectToVercel(params: {
  projectName: string;
  files: VirtualFile[];
}): Promise<{ deploymentId: string; url: string; inspectorUrl: string; readyState: string }> {
  const token = process.env.VERCEL?.trim();
  if (!token) {
    throw new Error('El secreto VERCEL no está configurado en el servidor.');
  }

  const safeFiles = params.files
    .filter((f) => {
      const p = normalizeProjectPath(f.path).toLowerCase();
      return p !== '.env' && p !== '.env.local' && p !== '.env.production';
    })
    .map((f) => ({
      file: normalizeProjectPath(f.path),
      data: sanitizeSandboxFileContent(normalizeProjectPath(f.path), f.content),
    }));

  const slug = slugifyRepoName(params.projectName);
  const resp = await fetch('https://api.vercel.com/v13/deployments', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: slug,
      files: safeFiles,
      projectSettings: {
        framework: 'nextjs',
      },
      target: 'production',
    }),
    signal: AbortSignal.timeout(30_000),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Vercel rechazó el despliegue (HTTP ${resp.status}): ${errText.slice(0, 260)}`);
  }

  const data = (await resp.json()) as {
    id: string;
    url: string;
    inspectorUrl?: string;
    readyState?: string;
  };
  return {
    deploymentId: data.id,
    url: data.url.startsWith('http') ? data.url : `https://${data.url}`,
    inspectorUrl: data.inspectorUrl || `https://vercel.com`,
    readyState: data.readyState || 'BUILDING',
  };
}
