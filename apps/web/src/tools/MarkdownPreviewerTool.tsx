import React, { useEffect, useRef, useState } from 'react';
import { Eye, FileCode2, ListTree, Printer, Sparkles } from 'lucide-react';
import CodeEditor from '@/components/editor/CodeEditor';
import {
  CopyButton,
  DownloadButton,
  FileUploadButton,
} from '@/components/editor/ToolbarPrimitives';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff } from '@/lib/handoff';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callMarkdownWorker } from '@/wasm/client';
import type { MarkdownRenderOutput } from '@/wasm/types';

type ViewMode = 'split' | 'editor' | 'preview' | 'html' | 'toc';

export default function MarkdownPreviewerTool() {
  const tool = getToolBySlug('markdown-previewer')!;
  const { state, patch } = usePersistentToolState('markdown-previewer', {
    markdown: tool.sampleInput,
    viewMode: 'split' as ViewMode,
  });
  const { markdown, viewMode } = state;

  const [rendered, setRendered] = useState<MarkdownRenderOutput | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const reqSeq = useRef(0);

  useEffect(() => {
    const handed = consumeHandoff('markdown-previewer');
    if (handed !== null) patch({ markdown: handed });
  }, [patch]);

  useEffect(() => {
    const current = ++reqSeq.current;
    const timer = setTimeout(() => {
      callMarkdownWorker<MarkdownRenderOutput>(markdown)
        .then((res) => {
          if (current === reqSeq.current) setRendered(res);
        })
        .catch(() => {});
    }, 50);

    return () => clearTimeout(timer);
  }, [markdown]);

  // Lazy-load KaTeX and Mermaid only when document contains math or mermaid blocks
  useEffect(() => {
    const root = previewRef.current;
    if (!root || !rendered) return;

    let cancelled = false;

    if (rendered.stats.has_math) {
      Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([katexMod]) => {
        if (cancelled) return;
        const katex = katexMod.default;
        root.querySelectorAll<HTMLElement>('[data-math]').forEach((el) => {
          const displayMode = el.getAttribute('data-math') === 'display';
          const tex = el.textContent ?? '';
          try {
            el.innerHTML = katex.renderToString(tex, {
              displayMode,
              throwOnError: false,
            });
          } catch {
            // Leave fallback text
          }
        });
      });
    }

    if (rendered.stats.has_mermaid) {
      import('mermaid').then(async (mermaidMod) => {
        if (cancelled) return;
        const mermaid = mermaidMod.default;
        const isDark = document.documentElement.classList.contains('dark');
        mermaid.initialize({
          startOnLoad: false,
          theme: isDark ? 'dark' : 'default',
          securityLevel: 'strict',
        });

        const blocks = root.querySelectorAll<HTMLElement>('pre[data-lang="mermaid"]');
        for (let i = 0; i < blocks.length; i++) {
          const pre = blocks[i];
          const code = pre.textContent ?? '';
          try {
            const { svg } = await mermaid.render(`df-mermaid-${Date.now()}-${i}`, code);
            if (!cancelled) {
              const wrapper = document.createElement('div');
              wrapper.className = 'my-4 flex justify-center overflow-x-auto';
              wrapper.innerHTML = svg;
              pre.replaceWith(wrapper);
            }
          } catch {
            // Keep code block on diagram syntax error
          }
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [rendered, viewMode]);

  const standaloneHtml = rendered
    ? `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>ForgeDevBox Markdown Export</title>
  <style>body{max-width:820px;margin:2rem auto;padding:0 1rem;font-family:system-ui,sans-serif;line-height:1.65;color:#0f172a}pre{background:#0f172a;color:#e2e8f0;padding:1rem;border-radius:8px;overflow:auto}table{border-collapse:collapse;width:100%}th,td{border:1px solid #cbd5e1;padding:6px 10px}</style>
</head>
<body>
${rendered.html}
</body>
</html>`
    : '';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-zinc-700 p-0.5 bg-slate-100 dark:bg-zinc-950">
            {(
              [
                ['split', 'Split'],
                ['editor', 'Editor'],
                ['preview', 'Preview'],
                ['html', 'Sanitized HTML'],
                ['toc', 'TOC'],
              ] as Array<[ViewMode, string]>
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => patch({ viewMode: m })}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === m
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => patch({ markdown: tool.sampleInput })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
            Sample
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FileUploadButton accept=".md,.markdown,.txt" onFileText={(txt) => patch({ markdown: txt })} />
          <CopyButton text={rendered?.html ?? ''} label="Copy HTML" />
          <DownloadButton content={markdown} filename="document.md" mimeType="text/markdown" label="Save .md" />
          <DownloadButton content={standaloneHtml} filename="document.html" mimeType="text/html" label="Export .html" />
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      {rendered && (
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 px-4 py-2 text-xs font-mono text-slate-600 dark:text-zinc-400">
          <span>Words: {rendered.stats.words.toLocaleString()}</span>
          <span>Chars: {rendered.stats.chars.toLocaleString()}</span>
          <span>Lines: {rendered.stats.lines.toLocaleString()}</span>
          <span>Read time: ~{rendered.stats.reading_minutes} min</span>
          <span className="text-emerald-600 dark:text-emerald-400">
            XSS Sanitized (Rust ammonia)
          </span>
        </div>
      )}

      <div
        className={`grid gap-4 ${viewMode === 'split' ? 'lg:grid-cols-2' : 'grid-cols-1'}`}
      >
        {(viewMode === 'split' || viewMode === 'editor') && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 px-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
              <FileCode2 className="w-3.5 h-3.5" />
              <span>Markdown Source</span>
            </div>
            <CodeEditor
              value={markdown}
              onChange={(val) => patch({ markdown: val })}
              language="markdown"
              minHeight="480px"
              maxHeight="660px"
              ariaLabel="Markdown source editor"
            />
          </div>
        )}

        {(viewMode === 'split' || viewMode === 'preview') && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 px-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
              <Eye className="w-3.5 h-3.5" />
              <span>Live Sanitized Preview</span>
            </div>
            <div
              ref={previewRef}
              className="df-markdown min-h-[480px] max-h-[660px] overflow-auto rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6"
              dangerouslySetInnerHTML={{ __html: rendered?.html ?? '' }}
            />
          </div>
        )}

        {viewMode === 'html' && (
          <CodeEditor
            value={rendered?.html ?? ''}
            readOnly
            language="html"
            minHeight="480px"
            maxHeight="660px"
            ariaLabel="Sanitized HTML output"
          />
        )}

        {viewMode === 'toc' && (
          <div className="min-h-[320px] rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6">
            <div className="flex items-center gap-2 text-sm font-semibold mb-4">
              <ListTree className="w-4 h-4 text-indigo-500" />
              <span>Extracted Table of Contents</span>
            </div>
            {rendered && rendered.toc.length > 0 ? (
              <ul className="space-y-2 text-sm">
                {rendered.toc.map((entry) => (
                  <li
                    key={entry.id}
                    style={{ paddingLeft: `${(entry.level - 1) * 16}px` }}
                    className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-900 pb-1.5"
                  >
                    <span className="text-slate-800 dark:text-zinc-200">{entry.text}</span>
                    <code className="text-xs text-indigo-500">#{entry.id}</code>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400">No headings found in document.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
