import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Sparkles } from 'lucide-react';
import CodeEditor from '@/components/editor/CodeEditor';
import { CopyButton, DownloadButton } from '@/components/editor/ToolbarPrimitives';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff } from '@/lib/handoff';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callCoreWorker } from '@/wasm/client';
import type { DiffOutput } from '@/wasm/types';

const SAMPLE_MODIFIED = `{
  "app": "devforge",
  "cacheTtl": 600,
  "features": {
    "wasmWorker": true,
    "pwa": true,
    "seo": "ssg"
  }
}`;

export default function TextDiffTool() {
  const tool = getToolBySlug('text-diff-checker')!;
  const { state, patch } = usePersistentToolState('text-diff-checker', {
    left: tool.sampleInput,
    right: SAMPLE_MODIFIED,
    mode: 'lines' as 'lines' | 'words' | 'chars',
    ignoreWhitespace: false,
    ignoreCase: false,
    view: 'inline' as 'inline' | 'patch',
  });
  const { left, right, mode, ignoreWhitespace, ignoreCase, view } = state;

  const [diff, setDiff] = useState<DiffOutput | null>(null);

  useEffect(() => {
    const handed = consumeHandoff('text-diff-checker');
    if (handed !== null) patch({ left: handed });
  }, [patch]);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      callCoreWorker<DiffOutput>('diff_compute', {
        left,
        right,
        mode,
        ignoreWhitespace,
        ignoreCase,
      })
        .then((res) => {
          if (!cancelled) setDiff(res);
        })
        .catch(() => {});
    }, 60);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [left, right, mode, ignoreWhitespace, ignoreCase]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-zinc-700 p-0.5 bg-slate-100 dark:bg-zinc-950">
            {(['lines', 'words', 'chars'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => patch({ mode: m })}
                className={`rounded-md px-3 py-1 text-xs font-medium capitalize cursor-pointer ${
                  mode === m ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={ignoreWhitespace}
              onChange={(e) => patch({ ignoreWhitespace: e.target.checked })}
              className="accent-indigo-600"
            />
            Ignore Whitespace
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={ignoreCase}
              onChange={(e) => patch({ ignoreCase: e.target.checked })}
              className="accent-indigo-600"
            />
            Ignore Case
          </label>

          <button
            type="button"
            onClick={() => patch((prev) => ({ left: prev.right, right: prev.left }))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" /> Swap Sides
          </button>

          <button
            type="button"
            onClick={() => patch({ left: tool.sampleInput, right: SAMPLE_MODIFIED })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
            Sample
          </button>
        </div>

        <div className="flex items-center gap-2">
          <CopyButton text={diff?.unified_patch ?? ''} label="Copy .patch" />
          <DownloadButton content={diff?.unified_patch ?? ''} filename="changes.patch" />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-1">
          <div className="px-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
            Original Text
          </div>
          <CodeEditor
            value={left}
            onChange={(val) => patch({ left: val })}
            minHeight="240px"
            maxHeight="340px"
            ariaLabel="Original text"
          />
        </div>
        <div className="space-y-1">
          <div className="px-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
            Modified Text
          </div>
          <CodeEditor
            value={right}
            onChange={(val) => patch({ right: val })}
            minHeight="240px"
            maxHeight="340px"
            ariaLabel="Modified text"
          />
        </div>
      </div>

      {diff && (
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/70 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-4 font-mono">
              <span className="text-emerald-600 dark:text-emerald-400">
                +{diff.stats.insertions} added
              </span>
              <span className="text-rose-600 dark:text-rose-400">
                -{diff.stats.deletions} removed
              </span>
              <span className="text-slate-500 dark:text-zinc-400">
                {diff.stats.unchanged} unchanged
              </span>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-zinc-700 p-0.5">
              <button
                type="button"
                onClick={() => patch({ view: 'inline' })}
                className={`rounded px-2.5 py-0.5 text-xs cursor-pointer ${
                  view === 'inline' ? 'bg-indigo-600 text-white' : 'text-slate-500'
                }`}
              >
                Highlighted Diff
              </button>
              <button
                type="button"
                onClick={() => patch({ view: 'patch' })}
                className={`rounded px-2.5 py-0.5 text-xs cursor-pointer ${
                  view === 'patch' ? 'bg-indigo-600 text-white' : 'text-slate-500'
                }`}
              >
                Unified Patch
              </button>
            </div>
          </div>

          {view === 'patch' ? (
            <pre className="p-4 font-mono text-xs overflow-x-auto text-slate-800 dark:text-zinc-200">
              {diff.unified_patch || 'No differences detected.'}
            </pre>
          ) : mode === 'lines' ? (
            <div className="divide-y divide-slate-100 dark:divide-zinc-900 font-mono text-xs overflow-x-auto">
              {diff.changes.map((c, idx) => (
                <div
                  key={idx}
                  className={`flex items-start px-3 py-1 whitespace-pre-wrap ${
                    c.tag === 'insert'
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : c.tag === 'delete'
                        ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                        : 'text-slate-700 dark:text-zinc-300'
                  }`}
                >
                  <span className="w-10 shrink-0 select-none text-slate-400 dark:text-zinc-500 text-right pr-3">
                    {c.old_index ?? ''}
                  </span>
                  <span className="w-10 shrink-0 select-none text-slate-400 dark:text-zinc-500 text-right pr-3">
                    {c.new_index ?? ''}
                  </span>
                  <span className="w-5 shrink-0 select-none font-bold">
                    {c.tag === 'insert' ? '+' : c.tag === 'delete' ? '-' : ' '}
                  </span>
                  <span className="flex-1 break-all">{c.value.replace(/\n$/, '')}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 font-mono text-xs whitespace-pre-wrap leading-relaxed">
              {diff.changes.map((c, idx) => (
                <span
                  key={idx}
                  className={
                    c.tag === 'insert'
                      ? 'bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 rounded px-0.5'
                      : c.tag === 'delete'
                        ? 'bg-rose-500/25 text-rose-800 dark:text-rose-200 line-through rounded px-0.5'
                        : 'text-slate-700 dark:text-zinc-300'
                  }
                >
                  {c.value}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
