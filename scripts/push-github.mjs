import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Octokit } from '@octokit/rest';

const owner = 'oscar987sudo';
const repo = 'orbita';
const token = process.env.GH_TOKEN;
if (!token) {
  console.error('Falta GH_TOKEN');
  process.exit(1);
}

const octokit = new Octokit({ auth: token });
const root = process.cwd();

const ignorePatterns = [
  /(^|[\\/])node_modules([\\/]|$)/,
  /(^|[\\/])\.git([\\/]|$)/,
  /(^|[\\/])dist([\\/]|$)/,
  /(^|[\\/])\.aistudio([\\/]|$)/,
  /(^|[\\/])data([\\/])server-usage\.json$/,
  /(^|[\\/])data([\\/])local-users\.json$/,
  /(^|[\\/])data([\\/])plan-overrides\.json$/,
  /(^|[\\/])\.env$/,
  /(^|[\\/])\.env\./,
  /(^|[\\/])npm-debug\.log/,
];

function isIgnored(rel) {
  const normalized = rel.replaceAll('\\', '/');
  return ignorePatterns.some((re) => re.test(normalized));
}

function walk(dir, base = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (isIgnored(rel)) continue;
    if (entry.isDirectory()) out.push(...walk(abs, rel));
    else if (entry.isFile()) out.push({ abs, rel: rel.replaceAll('\\', '/') });
  }
  return out;
}

const files = walk(root);
console.log(`Subiendo ${files.length} archivos...`);

// Un repo completamente vacío no acepta blobs/git database hasta tener un commit.
// Se inicializa por Contents API con un README temporal y luego se sobrescribe el árbol completo.
let initialized = false;
try {
  await octokit.rest.repos.getContent({ owner, repo, path: 'README.md' });
  initialized = true;
} catch (error) {
  if (error.status === 404) {
    try {
      await octokit.rest.repos.createOrUpdateFileContents({
        owner,
        repo,
        path: '.init',
        message: 'init',
        content: Buffer.from('init').toString('base64'),
      });
      initialized = true;
      console.log('Repositorio inicializado con commit temporal.');
    } catch (initError) {
      console.error('No se pudo inicializar el repo:', initError.message);
      throw initError;
    }
  } else {
    throw error;
  }
}

const tree = [];
let blobCount = 0;
for (const file of files) {
  const content = fs.readFileSync(file.abs);
  const blob = await octokit.rest.git.createBlob({
    owner,
    repo,
    content: content.toString('base64'),
    encoding: 'base64',
  });
  tree.push({ path: file.rel, mode: '100644', type: 'blob', sha: blob.data.sha });
  blobCount += 1;
  if (blobCount % 25 === 0) console.log(`  ${blobCount}/${files.length} blobs`);
}

const treeResponse = await octokit.rest.git.createTree({
  owner,
  repo,
  tree,
});

let parentSha;
try {
  const ref = await octokit.rest.git.getRef({ owner, repo, ref: 'heads/main' });
  parentSha = ref.data.object.sha;
} catch {
  parentSha = undefined;
}

const commit = await octokit.rest.git.createCommit({
  owner,
  repo,
  message: 'Órbita local: agentes abiertos, GLM premium, admin local y cuentas locales',
  tree: treeResponse.data.sha,
  ...(parentSha ? { parents: [parentSha] } : { parents: [] }),
});

if (parentSha) {
  await octokit.rest.git.updateRef({
    owner,
    repo,
    ref: 'heads/main',
    sha: commit.data.sha,
    force: true,
  });
} else {
  await octokit.rest.git.createRef({
    owner,
    repo,
    ref: 'refs/heads/main',
    sha: commit.data.sha,
  });
}

// El archivo temporal .init desaparece porque el árbol final no lo incluye.
console.log(`Push completado: https://github.com/${owner}/${repo}/commit/${commit.data.sha}`);
