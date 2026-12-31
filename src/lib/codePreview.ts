import type { GeneratedDocument } from '../types';

export type PreviewKind = 'html' | 'svg' | 'js' | 'css' | 'document';

export interface PreviewArtifact {
  id: string;
  title: string;
  filename: string;
  kind: PreviewKind;
  code: string;
  srcDoc: string;
  createdAt: string;
  sourceMessageId?: string;
}

export interface ParsedCodeBlock {
  lang: string;
  code: string;
  index: number;
}

const PREVIEWABLE_LANGS = new Set([
  'html',
  'htm',
  'svg',
  'xml',
  'css',
  'js',
  'javascript',
  'mjs',
]);

export function normalizeLang(raw?: string): string {
  const clean = (raw || '').trim().toLowerCase().split(/\s+/)[0];
  if (clean === 'htm') return 'html';
  if (clean === 'javascript' || clean === 'mjs') return 'js';
  if (clean === 'markdown') return 'md';
  return clean;
}

export function isPreviewableLang(raw?: string): boolean {
  return PREVIEWABLE_LANGS.has(normalizeLang(raw));
}

export function isAutoPreviewLang(raw?: string): boolean {
  const lang = normalizeLang(raw);
  return lang === 'html' || lang === 'svg';
}

export function extensionForLang(raw?: string): string {
  const lang = normalizeLang(raw);
  const map: Record<string, string> = {
    html: 'html',
    svg: 'svg',
    css: 'css',
    js: 'js',
    ts: 'ts',
    tsx: 'tsx',
    jsx: 'jsx',
    json: 'json',
    py: 'py',
    python: 'py',
    sql: 'sql',
    md: 'md',
    bash: 'sh',
    sh: 'sh',
    xml: 'xml',
  };
  return map[lang] || 'txt';
}

export function extractCodeBlocks(markdown: string): ParsedCodeBlock[] {
  const blocks: ParsedCodeBlock[] = [];
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  let blockIndex = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      const lang = normalizeLang(line.trim().slice(3));
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      const code = codeLines.join('\n').trim();
      if (code) {
        blocks.push({ lang, code, index: blockIndex });
        blockIndex += 1;
      }
      continue;
    }
    i += 1;
  }

  return blocks;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function inferTitleFromHtml(html: string): string | null {
  const titleMatch = html.match(/<title[^>]*>([^<]{1,60})<\/title>/i);
  if (titleMatch?.[1]?.trim()) return titleMatch[1].trim();
  const h1Match = html.match(/<h1[^>]*>([^<]{1,60})<\/h1>/i);
  if (h1Match?.[1]?.trim()) return h1Match[1].trim();
  return null;
}

function slugifyFilename(title: string, ext: string): string {
  const base = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return `${base || 'vista-previa'}.${ext}`;
}

const PREVIEW_CSP_META = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none';" />`;

function injectAssetsIntoHtml(html: string, extraCss: string, extraJs: string): string {
  let out = html;
  const hasFullDoc = /<!doctype|<html[\s>]/i.test(html);

  if (hasFullDoc) {
    if (!/http-equiv=["']Content-Security-Policy["']/i.test(out)) {
      if (/<head[\s>]/i.test(out)) {
        out = out.replace(/<head([^>]*)>/i, `<head$1>\n${PREVIEW_CSP_META}`);
      } else {
        out = out.replace(/<html([^>]*)>/i, `<html$1><head>${PREVIEW_CSP_META}</head>`);
      }
    }
    if (extraCss.trim() && !out.includes(extraCss.trim().slice(0, 40))) {
      const styleTag = `<style>\n${extraCss}\n</style>`;
      out = /<\/head>/i.test(out)
        ? out.replace(/<\/head>/i, `${styleTag}\n</head>`)
        : `${styleTag}\n${out}`;
    }
    if (extraJs.trim() && !out.includes(extraJs.trim().slice(0, 40))) {
      const scriptTag = `<script>\n${extraJs}\n</script>`;
      out = /<\/body>/i.test(out)
        ? out.replace(/<\/body>/i, `${scriptTag}\n</body>`)
        : `${out}\n${scriptTag}`;
    }
    return out;
  }

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  ${PREVIEW_CSP_META}
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
      background: #0F172A;
      color: #F1F5F9;
      min-height: 100vh;
    }
    ${extraCss}
  </style>
</head>
<body>
  ${html}
  ${extraJs.trim() ? `<script>\n${extraJs}\n</script>` : ''}
</body>
</html>`;
}

function buildSvgSrcDoc(svg: string): string {
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  ${PREVIEW_CSP_META}
  <style>
    html, body {
      margin: 0;
      height: 100%;
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #0B1220;
      background-image:
        linear-gradient(rgba(148,163,184,0.06) 1px, transparent 1px),
        linear-gradient(90deg, rgba(148,163,184,0.06) 1px, transparent 1px);
      background-size: 24px 24px;
      overflow: auto;
      padding: 20px;
      box-sizing: border-box;
    }
    svg {
      max-width: 100%;
      max-height: 100%;
      height: auto;
    }
  </style>
</head>
<body>${svg}</body>
</html>`;
}

function buildJsRunnerSrcDoc(js: string): string {
  const safeJsonCode = JSON.stringify(js).replace(/<\/script/gi, '<\\/script');
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  ${PREVIEW_CSP_META}
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      font-family: ui-monospace, 'IBM Plex Mono', monospace;
      background: #090E17;
      color: #E2E8F0;
      font-size: 13px;
      line-height: 1.55;
    }
    .header {
      color: #60A5FA;
      font-size: 11px;
      margin-bottom: 10px;
      padding-bottom: 8px;
      border-bottom: 1px solid rgba(255,255,255,0.08);
    }
    .line { padding: 4px 8px; border-radius: 6px; white-space: pre-wrap; word-break: break-word; }
    .log { color: #E2E8F0; }
    .warn { color: #FBBF24; background: rgba(251,191,36,0.08); }
    .err { color: #FB7185; background: rgba(244,63,94,0.10); }
    .ret { color: #60A5FA; border-top: 1px dashed rgba(96,165,250,0.25); margin-top: 6px; padding-top: 6px; }
    .empty { color: #64748B; font-style: italic; }
  </style>
</head>
<body>
  <div class="header">Salida en vivo · JavaScript</div>
  <div id="out"></div>
  <script>
    (function() {
      const out = document.getElementById('out');
      let count = 0;
      const fmt = (v) => {
        if (typeof v === 'string') return v;
        try { return JSON.stringify(v, null, 2); } catch { return String(v); }
      };
      const add = (cls, text) => {
        count++;
        const el = document.createElement('div');
        el.className = 'line ' + cls;
        el.textContent = text;
        out.appendChild(el);
      };
      console.log = (...a) => add('log', a.map(fmt).join(' '));
      console.info = console.log;
      console.warn = (...a) => add('warn', a.map(fmt).join(' '));
      console.error = (...a) => add('err', a.map(fmt).join(' '));
      try {
        const result = (0, eval)(${safeJsonCode});
        if (result !== undefined) {
          add('ret', '↳ ' + fmt(result));
        }
        if (count === 0) {
          add('empty', 'Código ejecutado correctamente (sin salida en consola).');
        }
      } catch (e) {
        add('err', String(e && e.stack ? e.stack : e));
      }
    })();
  </script>
</body>
</html>`;
}

function buildCssPreviewSrcDoc(css: string): string {
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <style>
    body { margin: 0; padding: 24px; font-family: system-ui, sans-serif; background: #0F172A; color: #F1F5F9; }
    .demo-wrap { display: grid; gap: 16px; max-width: 560px; margin: 0 auto; }
    .card { padding: 18px; border-radius: 12px; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); }
    button { cursor: pointer; }
  </style>
  <style>${css}</style>
</head>
<body>
  <div class="demo-wrap">
    <div class="card">
      <h2>Vista previa de estilos</h2>
      <p>Ejemplo interactivo aplicando las reglas CSS generadas.</p>
      <button type="button">Botón de prueba</button>
    </div>
  </div>
</body>
</html>`;
}

export function buildSingleBlockPreview(
  code: string,
  rawLang: string,
  allSiblingBlocks?: ParsedCodeBlock[],
  sourceMessageId?: string
): PreviewArtifact | null {
  const lang = normalizeLang(rawLang);
  if (!isPreviewableLang(lang)) return null;

  const createdAt = new Date().toISOString();

  if (lang === 'html' || lang === 'xml') {
    const siblingCss =
      allSiblingBlocks
        ?.filter((b) => b.lang === 'css')
        .map((b) => b.code)
        .join('\n\n') ?? '';
    const siblingJs =
      allSiblingBlocks
        ?.filter((b) => b.lang === 'js')
        .map((b) => b.code)
        .join('\n\n') ?? '';

    const combined = injectAssetsIntoHtml(code, siblingCss, siblingJs);
    const title = inferTitleFromHtml(code) || 'Vista previa HTML';
    return {
      id: `prev-${sourceMessageId || 'inline'}-${code.length}`,
      title,
      filename: slugifyFilename(title, 'html'),
      kind: 'html',
      code: combined,
      srcDoc: combined,
      createdAt,
      sourceMessageId,
    };
  }

  if (lang === 'svg') {
    return {
      id: `prev-svg-${sourceMessageId || 'inline'}-${code.length}`,
      title: 'Gráfico SVG',
      filename: 'grafico.svg',
      kind: 'svg',
      code,
      srcDoc: buildSvgSrcDoc(code),
      createdAt,
      sourceMessageId,
    };
  }

  if (lang === 'js') {
    return {
      id: `prev-js-${sourceMessageId || 'inline'}-${code.length}`,
      title: 'Ejecución JavaScript',
      filename: 'script.js',
      kind: 'js',
      code,
      srcDoc: buildJsRunnerSrcDoc(code),
      createdAt,
      sourceMessageId,
    };
  }

  if (lang === 'css') {
    return {
      id: `prev-css-${sourceMessageId || 'inline'}-${code.length}`,
      title: 'Vista previa CSS',
      filename: 'estilos.css',
      kind: 'css',
      code,
      srcDoc: buildCssPreviewSrcDoc(code),
      createdAt,
      sourceMessageId,
    };
  }

  return null;
}

export function extractPreviewArtifactsFromMessage(
  messageId: string,
  content: string
): PreviewArtifact[] {
  const blocks = extractCodeBlocks(content);
  if (blocks.length === 0) return [];

  const artifacts: PreviewArtifact[] = [];
  const hasHtml = blocks.some((b) => b.lang === 'html');

  for (const block of blocks) {
    // If HTML already bundles sibling CSS/JS, skip duplicate standalone CSS/JS cards
    if (hasHtml && (block.lang === 'css' || block.lang === 'js')) {
      continue;
    }
    const art = buildSingleBlockPreview(block.code, block.lang, blocks, messageId);
    if (art) {
      artifacts.push({
        ...art,
        id: `${messageId}-b${block.index}`,
      });
    }
  }

  return artifacts;
}

/**
 * Lightweight Markdown-to-HTML renderer strictly escaped for safe sandboxed document preview.
 */
function markdownToCleanHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;

  const inline = (txt: string) =>
    escapeHtml(txt)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      out.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }
    if (line.trim().startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|/.test(lines[i + 1].trim())) {
      const cells = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = cells(line);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        bodyRows.push(cells(lines[i]));
        i += 1;
      }
      out.push(
        `<table><thead><tr>${headers.map((h) => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>${bodyRows
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table>`
      );
      continue;
    }
    const hm = line.match(/^(#{1,3})\s+(.+)$/);
    if (hm) {
      const lvl = hm[1].length;
      out.push(`<h${lvl}>${inline(hm[2])}</h${lvl}>`);
      i += 1;
      continue;
    }
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
        i += 1;
      }
      out.push(`<ul>${items.map((it) => `<li>${inline(it)}</li>`).join('')}</ul>`);
      continue;
    }
    if (!line.trim()) {
      i += 1;
      continue;
    }
    out.push(`<p>${inline(line)}</p>`);
    i += 1;
  }

  return out.join('\n');
}

export function buildDocumentPreviewArtifact(doc: GeneratedDocument): PreviewArtifact {
  const rendered =
    doc.format === 'markdown'
      ? markdownToCleanHtml(doc.content)
      : `<pre style="white-space:pre-wrap;font-family:inherit;background:transparent;border:0;padding:0;">${escapeHtml(doc.content)}</pre>`;

  const srcDoc = `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <style>
    body {
      margin: 0;
      padding: 36px 40px;
      font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
      background: #0F172A;
      color: #E2E8F0;
      line-height: 1.65;
      font-size: 14.5px;
      max-width: 780px;
    }
    h1 { font-size: 26px; font-weight: 600; color: #F8FAFC; margin: 0 0 10px; line-height: 1.25; }
    h2 { font-size: 18px; font-weight: 600; color: #E2E8F0; margin: 26px 0 8px; }
    h3 { font-size: 15px; font-weight: 600; color: #BFDBFE; margin: 20px 0 6px; }
    p { margin: 8px 0; color: #CBD5E1; }
    ul { padding-left: 20px; color: #CBD5E1; }
    li { margin: 5px 0; }
    code { background: rgba(148,163,184,0.16); padding: 2px 6px; border-radius: 5px; font-family: ui-monospace, monospace; font-size: 0.9em; color: #BFDBFE; }
    pre { background: #090E17; border: 1px solid rgba(255,255,255,0.08); padding: 14px; border-radius: 10px; overflow-x: auto; font-size: 12.5px; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13px; }
    th, td { border-bottom: 1px solid rgba(255,255,255,0.08); padding: 8px 10px; text-align: left; }
    th { color: #F8FAFC; background: rgba(255,255,255,0.04); font-weight: 600; }
    .meta { color: #64748B; font-size: 12px; margin-bottom: 24px; padding-bottom: 14px; border-bottom: 1px solid rgba(255,255,255,0.08); }
  </style>
</head>
<body>
  <div class="meta">${escapeHtml(doc.category)} · ${doc.wordCount} palabras · ${doc.format === 'markdown' ? 'Markdown' : 'Texto'}</div>
  ${rendered}
</body>
</html>`;

  return {
    id: `doc-${doc.id}`,
    title: doc.title,
    filename: slugifyFilename(doc.title, doc.format === 'markdown' ? 'md' : 'txt'),
    kind: 'document',
    code: doc.content,
    srcDoc,
    createdAt: doc.createdAt,
  };
}
