import { useEffect, useState } from 'react';
import { CalendarClock, Sparkles } from 'lucide-react';
import { CopyButton } from '@/components/editor/ToolbarPrimitives';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff } from '@/lib/handoff';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callUtilsWorker } from '@/wasm/client';
import type { CronAnalysis, ToolError } from '@/wasm/types';

const CRON_PRESETS = [
  { label: 'Every 5 min', expr: '*/5 * * * *' },
  { label: 'Workdays 9–5 (15m)', expr: '*/15 9-17 * * 1-5' },
  { label: 'Daily Midnight UTC', expr: '0 0 * * *' },
  { label: 'Every Monday 08:30', expr: '30 8 * * 1' },
  { label: 'Every 10 sec (6-field)', expr: '*/10 * * * * *' },
];

export default function CronParserTool() {
  const tool = getToolBySlug('cron-parser')!;
  const { state, patch } = usePersistentToolState('cron-parser', {
    expr: tool.sampleInput,
    count: 12,
  });
  const { expr, count } = state;

  const [analysis, setAnalysis] = useState<CronAnalysis | null>(null);
  const [error, setError] = useState<ToolError | null>(null);

  useEffect(() => {
    const handed = consumeHandoff('cron-parser');
    if (handed !== null) patch({ expr: handed.trim() });
  }, [patch]);

  useEffect(() => {
    if (!expr.trim()) {
      setAnalysis(null);
      setError(null);
      return;
    }
    let cancelled = false;
    callUtilsWorker<CronAnalysis>('cron_analyze', {
      expr,
      nowMs: Date.now(),
      count,
    })
      .then((res) => {
        if (!cancelled) {
          setAnalysis(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setAnalysis(null);
          setError(err as ToolError);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [expr, count]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {CRON_PRESETS.map((p) => (
              <button
                key={p.expr}
                type="button"
                onClick={() => patch({ expr: p.expr })}
                className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1 text-xs hover:border-indigo-500 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Number of upcoming runs"
              value={count}
              onChange={(e) => patch({ count: Number(e.target.value) })}
              className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
            >
              {[5, 12, 25].map((n) => (
                <option key={n} value={n}>
                  Next {n} runs
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => patch({ expr: tool.sampleInput })}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-500" /> Sample
            </button>
            <CopyButton text={expr} />
          </div>
        </div>

        <input
          type="text"
          value={expr}
          onChange={(e) => patch({ expr: e.target.value })}
          spellCheck={false}
          placeholder="* * * * *"
          aria-label="Cron expression"
          className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-4 py-3 font-mono text-lg font-semibold text-center tracking-wider text-indigo-600 dark:text-indigo-400 focus:border-indigo-500 focus:outline-none"
        />

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
            <strong>{error.code}:</strong> {error.message}
          </div>
        )}
      </div>

      {analysis && (
        <>
          <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-500">
                Human Schedule Summary ({analysis.field_count}-field cron)
              </div>
              <div className="text-base font-semibold text-slate-900 dark:text-zinc-100 mt-0.5">
                {analysis.description}
              </div>
            </div>
            <code className="rounded-lg border border-indigo-500/20 bg-white/80 dark:bg-zinc-950/80 px-3 py-1.5 font-mono text-xs text-slate-700 dark:text-zinc-300">
              Normalized: {analysis.normalized}
            </code>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 overflow-hidden">
            <div className="flex items-center gap-2 border-b border-slate-200 dark:border-zinc-800 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              <CalendarClock className="w-4 h-4 text-indigo-500" />
              <span>Upcoming Scheduled Execution Times</span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-zinc-800 text-xs font-mono">
              {analysis.next_runs.map((run, idx) => (
                <div
                  key={idx}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-4 py-2.5"
                >
                  <span className="text-slate-400">#{idx + 1}</span>
                  <span className="text-slate-900 dark:text-zinc-100">{run.iso_utc}</span>
                  <span className="text-slate-500 dark:text-zinc-400">
                    Local: {new Date(run.epoch_ms).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
