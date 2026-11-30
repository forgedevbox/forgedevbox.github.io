import React, { useEffect, useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { callCoreWorker } from '@/wasm/client';
import type { SmartDetection } from '@/wasm/types';
import { handoffToTool } from '@/lib/handoff';

export default function SmartPasteBanner() {
  const [text, setText] = useState('');
  const [detections, setDetections] = useState<SmartDetection[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = text.trim();
    if (!trimmed) {
      setDetections([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    callCoreWorker<SmartDetection[]>('detect_clipboard', { input: trimmed })
      .then((res) => {
        if (!cancelled) setDetections(res);
      })
      .catch(() => {
        if (!cancelled) setDetections([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [text]);

  return (
    <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-500/10 via-white to-emerald-500/5 dark:from-indigo-950/40 dark:via-zinc-900 dark:to-emerald-950/20 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-500" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
            Smart Paste Auto-Detect
          </h2>
        </div>
        <span className="text-xs text-slate-500 dark:text-zinc-400">
          Paste a JWT, JSON, URL, Base64, Hash, or Regex to open the right tool instantly
        </span>
      </div>

      <textarea
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Paste anything here (e.g. eyJhbGciOi..., {&quot;ok&quot;:true}, https://...?q=1, SGVsbG8=)..."
        className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 font-mono text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
      />

      {loading && (
        <div className="mt-2.5 text-xs text-slate-500 dark:text-zinc-400">
          Inspecting locally in Rust/WASM...
        </div>
      )}

      {!loading && detections.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {detections.map((d) => (
            <button
              key={d.slug}
              type="button"
              onClick={() => handoffToTool(d.slug, text)}
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition-colors cursor-pointer"
            >
              <span>Open in {d.label}</span>
              <span className="rounded bg-white/20 px-1.5 py-0.5 font-mono text-[10px]">
                {d.confidence}%
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
