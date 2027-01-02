import type { CodeFileItem } from '../types';

export const PROJECT_MEMORY_FILENAME = 'orbita.project.md';

export interface ProjectStackInfo {
  stack: string[];
  commands: string[];
  summary: string;
}

/**
 * Detecta stack y comandos a partir de archivos del proyecto. Es deliberadamente
 * local y determinista: no ejecuta código ni lee secretos.
 */
export function detectProjectStack(files: CodeFileItem[]): ProjectStackInfo {
  const names = new Set(files.filter((f) => !f.deletedAt).map((f) => f.name.toLowerCase()));
  const stack: string[] = [];
  const commands: string[] = [];

  if (names.has('package.json')) {
    stack.push('Node.js / JavaScript');
    const pkg = files.find((f) => f.name.toLowerCase() === 'package.json');
    if (pkg?.content) {
      try {
        const json = JSON.parse(pkg.content) as {
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
          scripts?: Record<string, string>;
        };
        const deps = { ...json.dependencies, ...json.devDependencies };
        if (deps.react) stack.push('React');
        if (deps.next) stack.push('Next.js');
        if (deps.typescript) stack.push('TypeScript');
        if (deps.vite) stack.push('Vite');
        if (deps.express) stack.push('Express');
        if (deps.tailwindcss) stack.push('Tailwind CSS');
        if (json.scripts?.dev) commands.push('npm run dev');
        if (json.scripts?.build) commands.push('npm run build');
        if (json.scripts?.test) commands.push('npm test');
      } catch {
        // package.json incompleto: se usa detección por nombres.
      }
    }
  }
  if (names.has('requirements.txt') || names.has('pyproject.toml')) {
    stack.push('Python');
    commands.push(names.has('requirements.txt') ? 'pip install -r requirements.txt' : 'pip install -e .');
  }
  if (names.has('dockerfile') || names.has('compose.yml') || names.has('docker-compose.yml')) {
    stack.push('Docker');
    commands.push('docker compose up --build');
  }
  if (names.has('index.html')) stack.push('Web estático');

  const uniqueStack = [...new Set(stack)];
  const summary =
    uniqueStack.length > 0
      ? `Proyecto detectado como ${uniqueStack.join(', ')}.`
      : 'Proyecto sin stack reconocido; revisa la estructura de archivos.';

  return { stack: uniqueStack, commands: [...new Set(commands)], summary };
}

export function buildDefaultProjectMemory(files: CodeFileItem[], projectName?: string): string {
  const info = detectProjectStack(files);
  const visible = files.filter((f) => !f.deletedAt);
  const topFolders = [...new Set(visible.map((f) => f.name.split('/')[0]).filter(Boolean))].slice(0, 12);
  return `# Memoria del proyecto — ${projectName ?? 'Órbita'}

> Este archivo lo lee el agente como contexto del proyecto. No incluyas secretos, tokens ni datos personales sensibles.

## Resumen
${info.summary}

## Stack detectado
${info.stack.length ? info.stack.map((s) => `- ${s}`).join('\n') : '- Sin detectar todavía.'}

## Comandos útiles
${info.commands.length ? info.commands.map((c) => `- \`${c}\``).join('\n') : '- Configura instalación, desarrollo, build y test.'}

## Estructura principal
${topFolders.length ? topFolders.map((f) => `- \`${f}/\``).join('\n') : '- Aún no hay carpetas detectadas.'}

## Reglas de trabajo
- Conserva el estilo existente y responde en español.
- No inventes dependencias: revisa package.json/requirements antes de usarlas.
- No modifiques archivos de entorno, claves ni credenciales.
- Antes de borrar código, explica el impacto y ofrece alternativa.
- Agrega o actualiza pruebas cuando cambies lógica crítica.

## Decisiones del proyecto
- 

## Comandos de prueba / verificación
- \`npm run lint\`
- \`npx tsx --test tests/core.test.ts\`
- \`npm run build\`
`;
}

export function findProjectMemoryFile(files: CodeFileItem[]): CodeFileItem | undefined {
  return files.find(
    (f) => !f.deletedAt && f.name.split('/').pop()?.toLowerCase() === PROJECT_MEMORY_FILENAME
  );
}
