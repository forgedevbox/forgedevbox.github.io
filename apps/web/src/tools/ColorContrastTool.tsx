import { useEffect, useState } from 'react';
import { ArrowLeftRight, CheckCircle2, XCircle } from 'lucide-react';
import { CopyButton } from '@/components/editor/ToolbarPrimitives';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff } from '@/lib/handoff';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callUtilsWorker } from '@/wasm/client';
import type { ContrastReport, ToolError } from '@/wasm/types';

export default function ColorContrastTool() {
  const tool = getToolBySlug('color-contrast-converter')!;
  const { state, patch } = usePersistentToolState('color-contrast-converter', {
    fg: tool.sampleInput,
    bg: '#09090b',
  });
  const { fg, bg } = state;

  const [report, setReport] = useState<ContrastReport | null>(null);
  const [error, setError] = useState<ToolError | null>(null);

  useEffect(() => {
    const handed = consumeHandoff('color-contrast-converter');
    if (handed !== null) patch({ fg: handed.trim() });
  }, [patch]);

  useEffect(() => {
    let cancelled = false;
    callUtilsWorker<ContrastReport>('color_contrast', { fg, bg })
      .then((res) => {
        if (!cancelled) {
          setReport(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err as ToolError);
      });
    return () => {
      cancelled = true;
    };
  }, [fg, bg]);

  const Badge = ({ ok, label }: { ok: boolean; label: string }) => (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
        ok
          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
          : 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300'
      }`}
    >
      {ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
      {label}
    </span>
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-2">
          <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-300">
            Foreground / Text Color (HEX, RGB, HSL, or OKLCH)
          </label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={report?.fg.hex ?? '#818cf8'}
              onChange={(e) => patch({ fg: e.target.value })}
              aria-label="Foreground color picker"
              className="h-10 w-12 rounded-lg border border-slate-200 dark:border-zinc-700 bg-transparent cursor-pointer"
            />
            <input
              type="text"
              value={fg}
              onChange={(e) => patch({ fg: e.target.value })}
              className="flex-1 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 font-mono text-xs"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-300">
              Background Color
            </label>
            <button
              type="button"
              onClick={() => patch((prev) => ({ fg: prev.bg, bg: prev.fg }))}
              className="inline-flex items-center gap-1 text-xs text-indigo-500 hover:underline cursor-pointer"
            >
              <ArrowLeftRight className="w-3 h-3" /> Swap FG/BG
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={report?.bg.hex ?? '#09090b'}
              onChange={(e) => patch({ bg: e.target.value })}
              aria-label="Background color picker"
              className="h-10 w-12 rounded-lg border border-slate-200 dark:border-zinc-700 bg-transparent cursor-pointer"
            />
            <input
              type="text"
              value={bg}
              onChange={(e) => patch({ bg: e.target.value })}
              className="flex-1 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 font-mono text-xs"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-500">
          {error.message}
        </div>
      )}

      {report && (
        <>
          <div
            style={{ backgroundColor: report.bg.hex, color: report.fg.hex }}
            className="rounded-2xl border border-slate-200 dark:border-zinc-800 p-6 space-y-2"
          >
            <div className="text-xs font-mono opacity-80">
              WCAG 2.1 Contrast Ratio: {report.ratio}:1
            </div>
            <div className="text-2xl font-bold">
              ForgeDevBox Typography Preview — Large Heading (24px Bold)
            </div>
            <p className="text-sm">
              Normal body text preview (14px): All color space math and WCAG relative luminance
              checks compute locally inside Rust WebAssembly.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge ok={report.aa_normal} label="AA Normal (≥4.5:1)" />
            <Badge ok={report.aaa_normal} label="AAA Normal (≥7.0:1)" />
            <Badge ok={report.aa_large} label="AA Large (≥3.0:1)" />
            <Badge ok={report.aaa_large} label="AAA Large (≥4.5:1)" />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 divide-y divide-slate-100 dark:divide-zinc-800 text-xs">
            {(
              [
                ['HEX', report.fg.hex],
                ['RGB', report.fg.rgb],
                ['HSL', report.fg.hsl],
                ['OKLCH', report.fg.oklch],
                ['CMYK', report.fg.cmyk],
                ['Nearest Tailwind', report.fg.tailwind_nearest],
              ] as Array<[string, string]>
            ).map(([label, val]) => (
              <div key={label} className="flex items-center justify-between gap-2 px-4 py-2.5">
                <span className="font-semibold text-slate-500 dark:text-zinc-400">{label}</span>
                <div className="flex items-center gap-2">
                  <code className="font-mono text-slate-900 dark:text-zinc-100">{val}</code>
                  <CopyButton text={val} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
