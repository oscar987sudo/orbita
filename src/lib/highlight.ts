import React from 'react';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import python from 'highlight.js/lib/languages/python';
import xml from 'highlight.js/lib/languages/xml';
import css from 'highlight.js/lib/languages/css';
import json from 'highlight.js/lib/languages/json';
import sql from 'highlight.js/lib/languages/sql';
import bash from 'highlight.js/lib/languages/bash';
import markdown from 'highlight.js/lib/languages/markdown';

hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('js', javascript);
hljs.registerLanguage('jsx', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('ts', typescript);
hljs.registerLanguage('tsx', typescript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('py', python);
hljs.registerLanguage('html', xml);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('svg', xml);
hljs.registerLanguage('css', css);
hljs.registerLanguage('json', json);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('sh', bash);
hljs.registerLanguage('markdown', markdown);
hljs.registerLanguage('md', markdown);

const SUPPORTED_LANGS = new Set([
  'javascript', 'js', 'jsx', 'typescript', 'ts', 'tsx',
  'python', 'py', 'html', 'xml', 'svg', 'css', 'json',
  'sql', 'bash', 'sh', 'markdown', 'md',
]);

function nodeToReact(node: Node, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType === Node.ELEMENT_NODE) {
    const el = node as Element;
    const className = el.getAttribute('class') ?? undefined;
    const children = Array.from(el.childNodes).map((child, i) =>
      nodeToReact(child, `${key}-${i}`)
    );
    return React.createElement('span', { key, className }, ...children);
  }
  return null;
}

/**
 * Highlights source code safely into React nodes (never uses raw HTML injection).
 */
export function renderHighlightedCode(code: string, lang?: string): React.ReactNode {
  if (typeof DOMParser === 'undefined' || !code) return code;
  const normalized = (lang ?? '').trim().toLowerCase();
  try {
    const highlighted = SUPPORTED_LANGS.has(normalized)
      ? hljs.highlight(code, { language: normalized, ignoreIllegals: true }).value
      : hljs.highlightAuto(code).value;

    const parser = new DOMParser();
    const doc = parser.parseFromString(`<code>${highlighted}</code>`, 'text/html');
    const codeEl = doc.body.firstChild;
    if (!codeEl) return code;
    return Array.from(codeEl.childNodes).map((child, i) => nodeToReact(child, `hl-${i}`));
  } catch {
    return code;
  }
}

/**
 * Computes a compact line-by-line diff between two file versions.
 */
export interface DiffLine {
  type: 'same' | 'added' | 'removed';
  text: string;
  oldLine?: number;
  newLine?: number;
}

export function computeLineDiff(oldText: string, newText: string): DiffLine[] {
  const a = oldText.replace(/\r\n/g, '\n').split('\n');
  const b = newText.replace(/\r\n/g, '\n').split('\n');
  const m = a.length;
  const n = b.length;

  // For very large files fall back to simple index comparison to keep UI snappy
  if (m * n > 200_000) {
    const out: DiffLine[] = [];
    const max = Math.max(m, n);
    for (let i = 0; i < max; i++) {
      if (a[i] === b[i]) out.push({ type: 'same', text: a[i] ?? '', oldLine: i + 1, newLine: i + 1 });
      else {
        if (i < m) out.push({ type: 'removed', text: a[i], oldLine: i + 1 });
        if (i < n) out.push({ type: 'added', text: b[i], newLine: i + 1 });
      }
    }
    return out;
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: 'same', text: a[i], oldLine: i + 1, newLine: j + 1 });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: 'removed', text: a[i], oldLine: i + 1 });
      i += 1;
    } else {
      result.push({ type: 'added', text: b[j], newLine: j + 1 });
      j += 1;
    }
  }
  while (i < m) {
    result.push({ type: 'removed', text: a[i], oldLine: i + 1 });
    i += 1;
  }
  while (j < n) {
    result.push({ type: 'added', text: b[j], newLine: j + 1 });
    j += 1;
  }
  return result;
}
