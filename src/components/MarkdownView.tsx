import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FolderPlus,
  Maximize2,
  RotateCw,
} from 'lucide-react';
import {
  buildSingleBlockPreview,
  extensionForLang,
  extractCodeBlocks,
  isAutoPreviewLang,
  isPreviewableLang,
  normalizeLang,
  type ParsedCodeBlock,
  type PreviewArtifact,
} from '../lib/codePreview';
import { renderHighlightedCode } from '../lib/highlight';
import { downloadTextFile } from '../lib/utils';

interface MarkdownViewProps {
  content: string;
  compact?: boolean;
  isStreaming?: boolean;
  sourceMessageId?: string;
  onExpandPreview?: (artifact: PreviewArtifact) => void;
  onOpenInBrowser?: (artifact: PreviewArtifact) => void;
  onSaveCodeBlock?: (payload: { code: string; lang: string }) => void;
}

function CodeBlock({
  code,
  lang,
  allBlocks,
  isStreaming = false,
  sourceMessageId,
  onExpandPreview,
  onOpenInBrowser,
  onSaveCodeBlock,
}: {
  code: string;
  lang?: string;
  allBlocks: ParsedCodeBlock[];
  isStreaming?: boolean;
  sourceMessageId?: string;
  onExpandPreview?: (artifact: PreviewArtifact) => void;
  onOpenInBrowser?: (artifact: PreviewArtifact) => void;
  onSaveCodeBlock?: (payload: { code: string; lang: string }) => void;
}) {
  const normalizedLang = normalizeLang(lang);
  const canPreview = isPreviewableLang(normalizedLang);
  const shouldAutoPreview = isAutoPreviewLang(normalizedLang);

  const [viewMode, setViewMode] = useState<'preview' | 'code'>(() =>
    !isStreaming && shouldAutoPreview ? 'preview' : 'code'
  );
  const [copied, setCopied] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!isStreaming && shouldAutoPreview) {
      setViewMode('preview');
    } else if (isStreaming) {
      setViewMode('code');
    }
  }, [isStreaming, shouldAutoPreview]);

  const artifact = useMemo(() => {
    if (!canPreview || isStreaming) return null;
    return buildSingleBlockPreview(code, normalizedLang, allBlocks, sourceMessageId);
  }, [canPreview, isStreaming, code, normalizedLang, allBlocks, sourceMessageId]);

  const highlightedNodes = useMemo(() => {
    if (isStreaming || viewMode !== 'code') return code;
    return renderHighlightedCode(code, normalizedLang);
  }, [code, normalizedLang, isStreaming, viewMode]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleDownload = () => {
    const ext = extensionForLang(normalizedLang);
    const filename = artifact?.filename || `codigo.${ext}`;
    const contentToSave = artifact?.kind === 'html' ? artifact.code : code;
    downloadTextFile(filename, contentToSave, ext === 'html' ? 'text/html' : 'text/plain');
  };

  const hasSiblingAssets =
    normalizedLang === 'html' && allBlocks.some((b) => b.lang === 'css' || b.lang === 'js');

  return (
    <div
      className="my-3.5 overflow-hidden rounded-xl border"
      style={{
        borderColor: 'var(--border-subtle)',
        backgroundColor: 'var(--bg-inset)',
      }}
    >
      {/* Header Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-elevated)',
          color: 'var(--text-muted)',
        }}
      >
        <div className="flex items-center gap-2">
          {canPreview && !isStreaming ? (
            <div
              className="flex items-center rounded-lg p-0.5"
              style={{ backgroundColor: 'var(--bg-inset)' }}
            >
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className="press-pop inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium whitespace-nowrap shrink-0"
                style={
                  viewMode === 'preview'
                    ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <Eye className="h-3 w-3" />
                Vista previa
              </button>
              <button
                type="button"
                onClick={() => setViewMode('code')}
                className="press-pop inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium whitespace-nowrap shrink-0"
                style={
                  viewMode === 'code'
                    ? { backgroundColor: 'var(--accent-soft)', color: 'var(--text-primary)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <Code2 className="h-3 w-3" />
                Código
              </button>
            </div>
          ) : (
            <span className="font-mono" style={{ color: 'var(--text-secondary)' }}>
              {normalizedLang || 'código'}
              {isStreaming && canPreview ? ' · preparando vista previa…' : ''}
            </span>
          )}

          {hasSiblingAssets && viewMode === 'preview' && !isStreaming && (
            <span className="text-[10.5px]" style={{ color: 'var(--accent)' }}>
              HTML + estilos/JS combinados
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {viewMode === 'preview' && artifact && (
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              title="Recargar vista previa"
              aria-label="Recargar vista previa"
              className="press-pop rounded-md p-1 hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <RotateCw className="h-3 w-3" />
            </button>
          )}

          {onSaveCodeBlock && !isStreaming && (
            <button
              type="button"
              onClick={() => onSaveCodeBlock({ code, lang: normalizedLang || 'txt' })}
              title="Guardar en carpeta"
              className="press-pop inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0"
              style={{ color: 'var(--accent)' }}
            >
              <FolderPlus className="h-3 w-3" />
              <span className="hidden sm:inline">Guardar en carpeta</span>
            </button>
          )}

          {artifact && onOpenInBrowser && (
            <button
              type="button"
              onClick={() => onOpenInBrowser(artifact)}
              title="Abrir vista previa en panel lateral"
              className="press-pop inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0"
              style={{ color: 'var(--text-secondary)' }}
            >
              <ExternalLink className="h-3 w-3" />
              <span className="hidden sm:inline">Panel</span>
            </button>
          )}

          {artifact && onExpandPreview && (
            <button
              type="button"
              onClick={() => onExpandPreview(artifact)}
              title="Expandir vista previa"
              aria-label="Expandir vista previa"
              className="press-pop rounded-md p-1 hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Maximize2 className="h-3 w-3" />
            </button>
          )}

          <button
            type="button"
            onClick={handleDownload}
            title="Descargar archivo"
            aria-label="Descargar archivo"
            className="press-pop rounded-md p-1 hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Download className="h-3 w-3" />
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="press-pop inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0"
            style={{ color: 'var(--text-secondary)' }}
          >
            {copied ? (
              <>
                <Check className="animate-icon-pop h-3 w-3" style={{ color: 'var(--ok)' }} />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copiar</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Body: Isolated Live Preview Iframe or Syntax-Highlighted Code */}
      {viewMode === 'preview' && artifact && !isStreaming ? (
        <div style={{ backgroundColor: 'var(--bg-inset)' }}>
          <iframe
            key={`${artifact.id}-${reloadKey}`}
            title={artifact.title}
            srcDoc={artifact.srcDoc}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            className={`w-full border-0 bg-white ${
              artifact.kind === 'svg'
                ? 'h-[260px]'
                : artifact.kind === 'js'
                  ? 'h-[200px]'
                  : artifact.kind === 'css'
                    ? 'h-[220px]'
                    : 'h-[360px]'
            }`}
          />
        </div>
      ) : (
        <pre
          className="max-h-[420px] overflow-auto p-3.5 font-mono text-[12.5px] leading-relaxed"
          style={{ color: 'var(--text-primary)' }}
        >
          <code>{highlightedNodes}</code>
        </pre>
      )}
    </div>
  );
}

function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold" style={{ color: 'var(--text-primary)' }}>
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          className="rounded px-1.5 py-0.5 font-mono text-[0.87em]"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--text-primary)' }}
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      return (
        <em key={idx} className="italic" style={{ color: 'var(--text-secondary)' }}>
          {token.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

export function MarkdownView({
  content,
  compact = false,
  isStreaming = false,
  sourceMessageId,
  onExpandPreview,
  onOpenInBrowser,
  onSaveCodeBlock,
}: MarkdownViewProps) {
  const allBlocks = useMemo(() => extractCodeBlocks(content), [content]);
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        <CodeBlock
          key={`code-${blocks.length}`}
          code={codeLines.join('\n')}
          lang={lang}
          allBlocks={allBlocks}
          isStreaming={isStreaming}
          sourceMessageId={sourceMessageId}
          onExpandPreview={onExpandPreview}
          onOpenInBrowser={onOpenInBrowser}
          onSaveCodeBlock={onSaveCodeBlock}
        />
      );
      continue;
    }

    // Markdown Table
    if (
      line.trim().startsWith('|') &&
      i + 1 < lines.length &&
      /^\|[\s:|-]+\|/.test(lines[i + 1].trim())
    ) {
      const parseRow = (rowLine: string) =>
        rowLine
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());

      const headers = parseRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <div
          key={`tbl-${blocks.length}`}
          className="my-3.5 overflow-x-auto rounded-xl border"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}>
              <tr>
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="border-b px-3 py-2 font-semibold whitespace-nowrap"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody style={{ color: 'var(--text-secondary)' }}>
              {rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className="border-t hover:bg-[var(--bg-hover)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 tabular-nums">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const cls =
        level === 1
          ? compact
            ? 'mt-4 mb-2 font-editorial text-lg font-medium'
            : 'mt-5 mb-2 font-editorial text-xl font-medium'
          : level === 2
            ? 'mt-4 mb-1.5 text-[15.5px] font-semibold'
            : 'mt-3 mb-1 text-[14px] font-semibold';
      blocks.push(
        <h3 key={`h-${blocks.length}`} className={cls} style={{ color: 'var(--text-primary)' }}>
          {renderInline(text)}
        </h3>
      );
      i += 1;
      continue;
    }

    // Blockquote
    if (/^\s*>\s+/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s+/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s+/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`bq-${blocks.length}`}
          className="my-2.5 rounded-lg border px-4 py-2.5 italic"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-inset)',
            color: 'var(--text-secondary)',
          }}
        >
          {renderInline(quoteLines.join(' '))}
        </blockquote>
      );
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(line.trim())) {
      blocks.push(
        <hr
          key={`hr-${blocks.length}`}
          className="my-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        />
      );
      i += 1;
      continue;
    }

    // Unordered list
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul
          key={`ul-${blocks.length}`}
          className="my-2.5 ml-5 list-disc space-y-1.5"
          style={{ color: 'var(--text-primary)' }}
        >
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol
          key={`ol-${blocks.length}`}
          className="my-2.5 ml-5 list-decimal space-y-1.5"
          style={{ color: 'var(--text-primary)' }}
        >
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    if (!line.trim()) {
      i += 1;
      continue;
    }

    const paragraphLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('|') &&
      !/^(#{1,3})\s+/.test(lines[i]) &&
      !/^\s*>\s+/.test(lines[i]) &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^---+$/.test(lines[i].trim())
    ) {
      paragraphLines.push(lines[i]);
      i += 1;
    }

    blocks.push(
      <p
        key={`p-${blocks.length}`}
        className="my-2 leading-[1.68]"
        style={{ color: 'var(--text-primary)' }}
      >
        {renderInline(paragraphLines.join(' '))}
      </p>
    );
  }

  return <div className={compact ? 'text-[13px]' : 'text-[15px]'}>{blocks}</div>;
}
