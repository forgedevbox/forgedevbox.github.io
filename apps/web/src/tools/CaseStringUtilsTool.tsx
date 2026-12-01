import { useEffect, useState } from 'react';
import { AlertTriangle, Sparkles, Wand2 } from 'lucide-react';
import { CopyButton } from '@/components/editor/ToolbarPrimitives';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff } from '@/lib/handoff';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callUtilsWorker } from '@/wasm/client';
import type { CaseVariants, UnicodeReport } from '@/wasm/types';

type Tab = 'cases' | 'lines' | 'unicode';

export default function CaseStringUtilsTool() {
  const tool = getToolBySlug('case-string-utilities')!;
  const { state, patch } = usePersistentToolState('case-string-utilities', {
    tab: 'cases' as Tab,
    input: tool.sampleInput,
  });
  const { tab, input } = state;

  const [cases, setCases] = useState<CaseVariants | null>(null);
  const [unicode, setUnicode] = useState<UnicodeReport | null>(null);

  useEffect(() => {
    const handed = consumeHandoff('case-string-utilities');
    if (handed !== null) patch({ input: handed });
  }, [patch]);

  useEffect(() => {
    let cancelled = false;
    callUtilsWorker<CaseVariants>('text_cases', { input })
      .then((res) => {
        if (!cancelled) setCases(res);
      })
      .catch(() => {});

    callUtilsWorker<UnicodeReport>('text_unicode_inspect', { input })
      .then((res) => {
        if (!cancelled) setUnicode(res);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [input]);

  const applyLineOp = async (op: string) => {
    const next = await callUtilsWorker<string>('text_line_op', { input, op });
    patch({ input: next });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-3">
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-zinc-700 p-0.5 bg-slate-100 dark:bg-zinc-950">
          {(
            [
              ['cases', 'Case Converter'],
              ['lines', 'Line Operations'],
              ['unicode', 'Unicode & Zero-Width'],
            ] as Array<[Tab, string]>
          ).map(([t, label]) => (
            <button
              key={t}
              type="button"
              onClick={() => patch({ tab: t })}
              className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                tab === t ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {unicode && unicode.invisible_count > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-600 dark:text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5" />
              {unicode.invisible_count} hidden char(s)
            </span>
          )}
          <button
            type="button"
            onClick={() => patch({ input: tool.sampleInput })}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" /> Sample
          </button>
          <CopyButton text={input} label="Copy Text" />
        </div>
      </div>

      <textarea
        rows={6}
        value={input}
        onChange={(e) => patch({ input: e.target.value })}
        placeholder="Paste identifiers, lines, or suspicious text..."
        className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 font-mono text-xs focus:border-indigo-500 focus:outline-none"
      />

      {tab === 'cases' && cases && (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {(
            [
              ['camelCase', cases.camel],
              ['PascalCase', cases.pascal],
              ['snake_case', cases.snake],
              ['SCREAMING_SNAKE', cases.screaming_snake],
              ['kebab-case', cases.kebab],
              ['Title Case', cases.title],
              ['Train-Case', cases.train],
              ['lowercase', cases.lowercase],
              ['UPPERCASE', cases.uppercase],
            ] as Array<[string, string]>
          ).map(([label, val]) => (
            <div
              key={label}
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-500">{label}</span>
                <CopyButton text={val} />
              </div>
              <pre className="font-mono text-xs text-slate-800 dark:text-zinc-200 whitespace-pre-wrap break-all">
                {val}
              </pre>
            </div>
          ))}
        </div>
      )}

      {tab === 'lines' && (
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 flex flex-wrap gap-2">
          {(
            [
              ['sort_asc', 'Sort A → Z'],
              ['sort_desc', 'Sort Z → A'],
              ['sort_len', 'Sort by Length'],
              ['dedupe', 'Deduplicate Lines'],
              ['reverse', 'Reverse Order'],
              ['trim', 'Trim Whitespace'],
              ['remove_empty', 'Remove Empty Lines'],
              ['number', 'Number Lines'],
            ] as const
          ).map(([op, label]) => (
            <button
              key={op}
              type="button"
              onClick={() => applyLineOp(op)}
              className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 hover:border-indigo-500 px-3 py-2 text-xs font-medium cursor-pointer"
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {tab === 'unicode' && unicode && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 px-4 py-3 text-xs">
            <div className="flex flex-wrap gap-4 font-mono">
              <span>Chars: {unicode.total_chars}</span>
              <span>Bytes: {unicode.total_bytes}</span>
              <span>Non-ASCII: {unicode.non_ascii_count}</span>
              <span className="text-amber-500">Invisible/Bidi: {unicode.invisible_count}</span>
            </div>
            <button
              type="button"
              onClick={() => patch({ input: unicode.stripped })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" /> Strip Invisible Characters
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 divide-y divide-slate-100 dark:divide-zinc-800 text-xs">
            {unicode.issues.length === 0 ? (
              <div className="p-4 text-emerald-500">No non-ASCII or invisible characters found.</div>
            ) : (
              unicode.issues.map((issue, idx) => (
                <div key={idx} className="flex items-center justify-between gap-3 px-4 py-2.5 font-mono">
                  <span className="text-indigo-500">{issue.code_point}</span>
                  <span className="flex-1 text-slate-800 dark:text-zinc-200">{issue.name}</span>
                  <span className="text-slate-400">index {issue.index}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
