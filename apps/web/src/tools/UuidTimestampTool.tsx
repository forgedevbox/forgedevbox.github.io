import { useEffect, useRef, useState } from 'react';
import { Clock, RefreshCw, Search } from 'lucide-react';
import { CopyButton } from '@/components/editor/ToolbarPrimitives';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff } from '@/lib/handoff';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callUtilsWorker } from '@/wasm/client';
import type { IdInspection, ToolError } from '@/wasm/types';

type IdKind = 'uuidv7' | 'uuidv4' | 'ulid' | 'nanoid';

const ZONES = [
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Tokyo',
];

export default function UuidTimestampTool() {
  const tool = getToolBySlug('uuid-timestamp-converter')!;
  const { state, hydrated, patch } = usePersistentToolState('uuid-timestamp-converter', () => ({
    tab: 'ids' as 'ids' | 'time',
    kind: 'uuidv7' as IdKind,
    count: 5,
    nanoidLen: 21,
    inspectInput: tool.sampleInput,
    epochInput: String(Math.floor(Date.now() / 1000)),
    unit: 'auto' as 'auto' | 's' | 'ms' | 'us' | 'ns',
  }));
  const { tab, kind, count, nanoidLen, inspectInput, epochInput, unit } = state;

  const [generated, setGenerated] = useState<string[]>([]);
  const [inspected, setInspected] = useState<IdInspection | null>(null);
  const [inspectErr, setInspectErr] = useState<ToolError | null>(null);
  const mintedOnceRef = useRef(false);

  const mintBatch = async (k: IdKind = kind, c: number = count, len: number = nanoidLen) => {
    const entropy = new Uint8Array(Math.max(64, c * Math.max(32, len)));
    crypto.getRandomValues(entropy);
    const list = await callUtilsWorker<string[]>('ids_generate', {
      kind: k,
      count: c,
      timestampMs: Date.now(),
      entropy,
      nanoidLen: len,
    });
    setGenerated(list);
  };

  useEffect(() => {
    const handed = consumeHandoff('uuid-timestamp-converter');
    if (handed !== null) {
      const t = handed.trim();
      if (/^\d{10,19}$/.test(t)) {
        patch({ tab: 'time', epochInput: t });
      } else {
        patch({ tab: 'ids', inspectInput: t });
      }
    }
  }, [patch]);

  useEffect(() => {
    if (!hydrated || mintedOnceRef.current) return;
    mintedOnceRef.current = true;
    mintBatch(kind, count, nanoidLen);
  }, [hydrated, kind, count, nanoidLen]);

  useEffect(() => {
    if (!inspectInput.trim()) {
      setInspected(null);
      setInspectErr(null);
      return;
    }
    let cancelled = false;
    callUtilsWorker<IdInspection>('ids_inspect', { raw: inspectInput })
      .then((res) => {
        if (!cancelled) {
          setInspected(res);
          setInspectErr(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setInspected(null);
          setInspectErr(err as ToolError);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [inspectInput]);

  const parsedDate = (() => {
    const t = epochInput.trim();
    if (!t) return null;
    if (/^-?\d+$/.test(t)) {
      const n = Number(t);
      let resolvedUnit = unit;
      if (resolvedUnit === 'auto') {
        const len = t.replace('-', '').length;
        resolvedUnit = len >= 18 ? 'ns' : len >= 15 ? 'us' : len >= 12 ? 'ms' : 's';
      }
      const ms =
        resolvedUnit === 's'
          ? n * 1000
          : resolvedUnit === 'ms'
            ? n
            : resolvedUnit === 'us'
              ? n / 1000
              : n / 1_000_000;
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    const d = new Date(t);
    return Number.isNaN(d.getTime()) ? null : d;
  })();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-3">
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-zinc-700 p-0.5 bg-slate-100 dark:bg-zinc-950">
          <button
            type="button"
            onClick={() => patch({ tab: 'ids' })}
            className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              tab === 'ids' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            UUID / ULID / NanoID
          </button>
          <button
            type="button"
            onClick={() => patch({ tab: 'time' })}
            className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              tab === 'time' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            Unix Timestamp Converter
          </button>
        </div>
      </div>

      {tab === 'ids' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="ID format"
                  value={kind}
                  onChange={(e) => {
                    const next = e.target.value as IdKind;
                    patch({ kind: next });
                    mintBatch(next, count, nanoidLen);
                  }}
                  className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs font-medium"
                >
                  <option value="uuidv7">UUID v7 (Time-Ordered)</option>
                  <option value="uuidv4">UUID v4 (Random)</option>
                  <option value="ulid">ULID (Crockford Base32)</option>
                  <option value="nanoid">NanoID</option>
                </select>

                <select
                  aria-label="Batch count"
                  value={count}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    patch({ count: next });
                    mintBatch(kind, next, nanoidLen);
                  }}
                  className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
                >
                  {[1, 5, 10, 25].map((n) => (
                    <option key={n} value={n}>
                      {n} IDs
                    </option>
                  ))}
                </select>

                {kind === 'nanoid' && (
                  <input
                    type="number"
                    min={4}
                    max={64}
                    value={nanoidLen}
                    onChange={(e) => patch({ nanoidLen: Number(e.target.value) })}
                    aria-label="NanoID length"
                    className="w-16 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2 py-1.5 font-mono text-xs"
                  />
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => mintBatch()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Generate
                </button>
                <CopyButton text={generated.join('\n')} label="Copy All" />
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-zinc-800 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950">
              {generated.map((id, i) => (
                <div key={i} className="flex items-center justify-between gap-2 px-3 py-2">
                  <code className="font-mono text-xs text-slate-800 dark:text-zinc-200 break-all">
                    {id}
                  </code>
                  <CopyButton text={id} />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              <Search className="w-3.5 h-3.5 text-indigo-500" />
              <span>UUID / ULID / ObjectId Inspector</span>
            </div>

            <input
              type="text"
              value={inspectInput}
              onChange={(e) => patch({ inspectInput: e.target.value })}
              placeholder="Paste UUID, ULID, or 24-char MongoDB ObjectId..."
              className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
            />

            {inspectErr && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
                {inspectErr.message}
              </div>
            )}

            {inspected && (
              <dl className="space-y-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 p-3.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Type</dt>
                  <dd className="font-mono font-semibold text-indigo-500">{inspected.kind}</dd>
                </div>
                {inspected.variant && (
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Variant</dt>
                    <dd className="font-mono">{inspected.variant}</dd>
                  </div>
                )}
                {inspected.timestamp_ms !== null && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Embedded Time</dt>
                    <dd className="font-mono text-right">
                      <div>{new Date(inspected.timestamp_ms).toISOString()}</div>
                      <div className="text-[11px] text-slate-400">
                        {inspected.timestamp_ms} ms
                      </div>
                    </dd>
                  </div>
                )}
                <div className="pt-1 text-slate-600 dark:text-zinc-400 border-t border-slate-200 dark:border-zinc-800">
                  {inspected.notes}
                </div>
              </dl>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-500" />
              <input
                type="text"
                value={epochInput}
                onChange={(e) => patch({ epochInput: e.target.value })}
                placeholder="Unix epoch (1767225600) or ISO-8601 date string..."
                className="flex-1 min-w-[240px] rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 font-mono text-xs"
              />
              <select
                aria-label="Epoch unit"
                value={unit}
                onChange={(e) => patch({ unit: e.target.value as typeof unit })}
                className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-2 text-xs"
              >
                <option value="auto">Auto Unit</option>
                <option value="s">Seconds</option>
                <option value="ms">Milliseconds</option>
                <option value="us">Microseconds</option>
                <option value="ns">Nanoseconds</option>
              </select>
              <button
                type="button"
                onClick={() => patch({ epochInput: String(Math.floor(Date.now() / 1000)) })}
                className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-2 text-xs font-medium text-white cursor-pointer"
              >
                Now (Unix s)
              </button>
            </div>
          </div>

          {parsedDate ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 divide-y divide-slate-100 dark:divide-zinc-800 text-xs">
                {[
                  ['ISO 8601 (UTC)', parsedDate.toISOString()],
                  ['RFC 2822', parsedDate.toUTCString()],
                  ['Unix Seconds', String(Math.floor(parsedDate.getTime() / 1000))],
                  ['Unix Milliseconds', String(parsedDate.getTime())],
                  ['Local Browser Time', parsedDate.toLocaleString()],
                ].map(([label, val]) => (
                  <div key={label} className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <span className="font-medium text-slate-500 dark:text-zinc-400">{label}</span>
                    <div className="flex items-center gap-2">
                      <code className="font-mono text-slate-900 dark:text-zinc-100">{val}</code>
                      <CopyButton text={val} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 divide-y divide-slate-100 dark:divide-zinc-800 text-xs">
                {ZONES.map((tz) => (
                  <div key={tz} className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <span className="font-mono text-indigo-500">{tz}</span>
                    <span className="font-mono text-slate-800 dark:text-zinc-200">
                      {new Intl.DateTimeFormat('en-US', {
                        timeZone: tz,
                        dateStyle: 'medium',
                        timeStyle: 'medium',
                      }).format(parsedDate)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-500">
              Could not parse timestamp or date string.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
