import React, { useEffect, useMemo, useState } from 'react';
import { ShieldCheck, Sparkles } from 'lucide-react';
import CodeEditor, { type HighlightRange } from '@/components/editor/CodeEditor';
import { CopyButton } from '@/components/editor/ToolbarPrimitives';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff } from '@/lib/handoff';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callRegexWorker } from '@/wasm/client';
import type { RegexMatchItem, RegexTestOutput, ToolError } from '@/wasm/types';

const PRESETS = [
  { label: 'Log Line (Custom)', pattern: String.raw`\[(?P<level>[A-Z]+)\]\s+user=(?P<email>[\w.+-]+@[\w.-]+)\s+ip=(?P<ip>\d+\.\d+\.\d+\.\d+)\s+status=(?P<status>\d+)` },
  { label: 'Email', pattern: String.raw`[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}` },
  { label: 'IPv4 Address', pattern: String.raw`\b(?:\d{1,3}\.){3}\d{1,3}\b` },
  { label: 'ISO-8601 Timestamp', pattern: String.raw`\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z` },
  { label: 'SemVer', pattern: String.raw`v?(?P<major>0|[1-9]\d*)\.(?P<minor>0|[1-9]\d*)\.(?P<patch>0|[1-9]\d*)` },
];

function runJsRegex(
  pattern: string,
  text: string,
  flags: string,
  replacement?: string
): RegexTestOutput {
  if (!pattern) {
    return {
      match_count: 0,
      truncated: false,
      matches: [],
      replaced: replacement !== undefined ? text : null,
    };
  }
  const cleanFlags = [...new Set(flags.split('').filter((f) => 'gimsu'.includes(f)))].join('');
  const re = new RegExp(pattern, cleanFlags);
  const matches: RegexMatchItem[] = [];
  let totalCount = 0;
  let truncated = false;

  if (cleanFlags.includes('g')) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      totalCount++;
      if (matches.length < 2000) {
        matches.push({
          index: totalCount - 1,
          value: m[0],
          start_utf16: m.index,
          end_utf16: m.index + m[0].length,
          groups: m.slice(1).map((val, idx) => ({
            index: idx + 1,
            name: null,
            value: val ?? null,
            start_utf16: null,
            end_utf16: null,
          })),
        });
      } else {
        truncated = true;
      }
      if (m[0].length === 0) re.lastIndex++;
    }
  } else {
    const m = re.exec(text);
    if (m) {
      totalCount = 1;
      matches.push({
        index: 0,
        value: m[0],
        start_utf16: m.index,
        end_utf16: m.index + m[0].length,
        groups: m.slice(1).map((val, idx) => ({
          index: idx + 1,
          name: null,
          value: val ?? null,
          start_utf16: null,
          end_utf16: null,
        })),
      });
    }
  }

  return {
    match_count: totalCount,
    truncated,
    matches,
    replaced: replacement !== undefined ? text.replace(re, replacement) : null,
  };
}

export default function RegexTesterTool() {
  const tool = getToolBySlug('regex-tester')!;
  const { state, patch } = usePersistentToolState('regex-tester', {
    pattern: PRESETS[0].pattern,
    flags: 'gm',
    engine: 'rust' as 'rust' | 'js',
    text: tool.sampleInput,
    showReplace: false,
    replacement: '$level -> $email ($status)',
  });
  const { pattern, flags, engine, text, showReplace, replacement } = state;

  const [output, setOutput] = useState<RegexTestOutput | null>(null);
  const [error, setError] = useState<ToolError | null>(null);

  useEffect(() => {
    const handed = consumeHandoff('regex-tester');
    if (handed !== null) {
      const m = /^\/(.*)\/([gimsuvx]*)$/.exec(handed.trim());
      if (m) {
        patch({ pattern: m[1], ...(m[2] ? { flags: m[2] } : {}) });
      } else {
        patch({ text: handed });
      }
    }
  }, [patch]);

  useEffect(() => {
    let cancelled = false;
    const rep = showReplace ? replacement : undefined;

    if (engine === 'js') {
      try {
        const res = runJsRegex(pattern, text, flags, rep);
        setOutput(res);
        setError(null);
      } catch (err) {
        setOutput(null);
        setError({
          code: 'JS_REGEX_SYNTAX',
          message: err instanceof Error ? err.message : String(err),
        });
      }
      return;
    }

    const timer = setTimeout(() => {
      callRegexWorker<RegexTestOutput>(pattern, text, flags, rep)
        .then((res) => {
          if (!cancelled) {
            setOutput(res);
            setError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setOutput(null);
            setError(err as ToolError);
          }
        });
    }, 50);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pattern, text, flags, engine, showReplace, replacement]);

  const toggleFlag = (f: string) => {
    patch((prev) => ({
      flags: prev.flags.includes(f) ? prev.flags.replace(f, '') : `${prev.flags}${f}`,
    }));
  };

  const highlightRanges = useMemo<HighlightRange[]>(() => {
    if (!output) return [];
    return output.matches.map((m) => ({
      from: m.start_utf16,
      to: m.end_utf16,
    }));
  }, [output]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Regex engine"
              value={engine}
              onChange={(e) => patch({ engine: e.target.value as 'rust' | 'js' })}
              className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="rust">Rust regex (ReDoS-Safe Linear Time)</option>
              <option value="js">JS RegExp (Lookarounds / Backrefs)</option>
            </select>

            <select
              aria-label="Load common regex preset"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) patch({ pattern: e.target.value });
              }}
              className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
            >
              <option value="" disabled>
                Presets...
              </option>
              {PRESETS.map((p) => (
                <option key={p.label} value={p.pattern}>
                  {p.label}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showReplace}
                onChange={(e) => patch({ showReplace: e.target.checked })}
                className="accent-indigo-600"
              />
              Replace Mode
            </label>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              {output ? `${output.match_count} matches` : '0 matches'}
            </span>
            <button
              type="button"
              onClick={() => patch({ pattern: PRESETS[0].pattern, text: tool.sampleInput })}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
              Sample
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-1 items-center rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 font-mono text-sm">
            <span className="text-slate-400 mr-1">/</span>
            <input
              type="text"
              value={pattern}
              onChange={(e) => patch({ pattern: e.target.value })}
              spellCheck={false}
              placeholder="Enter regex pattern..."
              className="w-full bg-transparent text-slate-900 dark:text-zinc-100 focus:outline-none"
            />
            <span className="text-slate-400 ml-1">/{flags}</span>
          </div>

          <div className="inline-flex items-center gap-1">
            {(
              [
                ['g', 'Global'],
                ['i', 'Ignore case'],
                ['m', 'Multiline ^/$'],
                ['s', 'Dot matches newline'],
                ['x', 'Verbose whitespace'],
              ] as const
            ).map(([f, title]) => (
              <button
                key={f}
                type="button"
                title={title}
                onClick={() => toggleFlag(f)}
                className={`rounded-md border px-2.5 py-1.5 font-mono text-xs font-semibold cursor-pointer ${
                  flags.includes(f)
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-200 dark:border-zinc-700 text-slate-500'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
            <strong>{error.code}:</strong> {error.message}
          </div>
        )}
      </div>

      {showReplace && (
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600 dark:text-zinc-300">
              Replacement Template
            </span>
            <CopyButton text={output?.replaced ?? ''} label="Copy Replaced" />
          </div>
          <input
            type="text"
            value={replacement}
            onChange={(e) => patch({ replacement: e.target.value })}
            className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 font-mono text-xs"
          />
          <pre className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 p-3 font-mono text-xs whitespace-pre-wrap">
            {output?.replaced ?? ''}
          </pre>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-1.5">
          <div className="px-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
            Test String (Live Match Highlighting)
          </div>
          <CodeEditor
            value={text}
            onChange={(val) => patch({ text: val })}
            minHeight="320px"
            maxHeight="500px"
            highlightRanges={highlightRanges}
            ariaLabel="Regex test string"
          />
        </div>

        <div className="space-y-1.5">
          <div className="px-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
            Matches &amp; Capture Groups
          </div>
          <div className="min-h-[320px] max-h-[500px] overflow-y-auto rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3 space-y-2.5">
            {output && output.matches.length > 0 ? (
              output.matches.map((m) => (
                <div
                  key={m.index}
                  className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/70 p-2.5 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between font-mono">
                    <span className="font-semibold text-indigo-500">Match #{m.index + 1}</span>
                    <span className="text-[11px] text-slate-400">
                      [{m.start_utf16}..{m.end_utf16}]
                    </span>
                  </div>
                  <div className="font-mono text-slate-900 dark:text-zinc-100 break-all bg-white dark:bg-zinc-950 rounded px-2 py-1 border border-slate-200 dark:border-zinc-800">
                    {m.value || '(empty match)'}
                  </div>
                  {m.groups.length > 0 && (
                    <div className="space-y-1 pt-1">
                      {m.groups.map((g) => (
                        <div key={g.index} className="flex items-center justify-between gap-2 font-mono text-[11px]">
                          <span className="text-emerald-600 dark:text-emerald-400">
                            ${g.index}
                            {g.name ? ` (${g.name})` : ''}
                          </span>
                          <span className="text-slate-700 dark:text-zinc-300 truncate">
                            {g.value ?? 'null'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 text-center py-8">No matches yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
