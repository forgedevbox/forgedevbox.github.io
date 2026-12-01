import { useEffect, useState } from 'react';
import { ArrowLeftRight, Sparkles } from 'lucide-react';
import CodeEditor from '@/components/editor/CodeEditor';
import { CopyButton, SendToMenu } from '@/components/editor/ToolbarPrimitives';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff } from '@/lib/handoff';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callFormatsWorker } from '@/wasm/client';
import type { CompressionResult, ToolError } from '@/wasm/types';

export default function GzipBrotliTool() {
  const tool = getToolBySlug('gzip-brotli-compressor')!;
  const { state, patch } = usePersistentToolState('gzip-brotli-compressor', {
    mode: 'compress' as 'compress' | 'decompress',
    algorithm: 'gzip',
    encoding: 'base64',
    input: tool.sampleInput,
  });
  const { mode, algorithm, encoding, input } = state;

  const [result, setResult] = useState<CompressionResult | null>(null);
  const [error, setError] = useState<ToolError | null>(null);

  useEffect(() => {
    const handed = consumeHandoff('gzip-brotli-compressor');
    if (handed !== null) {
      patch({
        mode: 'decompress',
        algorithm: 'auto',
        encoding: 'auto',
        input: handed,
      });
    }
  }, [patch]);

  useEffect(() => {
    if (!input) {
      setResult(null);
      setError(null);
      return;
    }
    let cancelled = false;
    const action = mode === 'compress' ? 'payload_compress' : 'payload_decompress';
    callFormatsWorker<CompressionResult>(action, {
      input,
      algorithm: mode === 'compress' && algorithm === 'auto' ? 'gzip' : algorithm,
      encoding: mode === 'compress' && encoding === 'auto' ? 'base64' : encoding,
    })
      .then((res) => {
        if (!cancelled) {
          setResult(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err as ToolError);
      });
    return () => {
      cancelled = true;
    };
  }, [input, mode, algorithm, encoding]);

  const swap = () => {
    patch((prev) => {
      const nextMode = prev.mode === 'compress' ? 'decompress' : 'compress';
      return {
        mode: nextMode,
        ...(nextMode === 'compress' && prev.algorithm === 'auto' ? { algorithm: 'gzip' } : {}),
        ...(nextMode === 'compress' && prev.encoding === 'auto' ? { encoding: 'base64' } : {}),
        ...(result && !error ? { input: result.output } : {}),
      };
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-zinc-700 p-0.5 bg-slate-100 dark:bg-zinc-950">
            {(['compress', 'decompress'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  patch((prev) => ({
                    mode: m,
                    ...(m === 'compress' && prev.algorithm === 'auto' ? { algorithm: 'gzip' } : {}),
                    ...(m === 'compress' && prev.encoding === 'auto' ? { encoding: 'base64' } : {}),
                  }));
                }}
                className={`rounded-md px-3 py-1 text-xs font-medium capitalize cursor-pointer ${
                  mode === m ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <select
            aria-label="Compression algorithm"
            value={algorithm}
            onChange={(e) => patch({ algorithm: e.target.value })}
            className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
          >
            {mode === 'decompress' && <option value="auto">Auto (Gzip/Zlib)</option>}
            <option value="gzip">Gzip</option>
            <option value="brotli">Brotli</option>
            <option value="zlib">Zlib</option>
            <option value="deflate">Raw Deflate</option>
          </select>

          <select
            aria-label="Payload encoding"
            value={encoding}
            onChange={(e) => patch({ encoding: e.target.value })}
            className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
          >
            {mode === 'decompress' && <option value="auto">Auto (Base64/Hex)</option>}
            <option value="base64">Base64</option>
            <option value="hex">Hex</option>
          </select>

          <button
            type="button"
            onClick={swap}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" /> Swap
          </button>

          <button
            type="button"
            onClick={() =>
              patch({
                mode: 'compress',
                algorithm: 'gzip',
                encoding: 'base64',
                input: tool.sampleInput,
              })
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" /> Sample
          </button>
        </div>

        <div className="flex items-center gap-2">
          <CopyButton text={result?.output ?? ''} />
          <SendToMenu content={result?.output ?? ''} excludeSlug="gzip-brotli-compressor" />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-500">
          <strong>{error.code}:</strong> {error.message}
        </div>
      )}

      {result && !error && (
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-mono text-emerald-700 dark:text-emerald-300">
          <span>Algorithm: {result.detected_algorithm.toUpperCase()}</span>
          <span>Raw: {result.raw_bytes} B</span>
          <span>Compressed: {result.compressed_bytes} B</span>
          <span>Savings: {result.ratio_percent}%</span>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <CodeEditor
          value={input}
          onChange={(val) => patch({ input: val })}
          minHeight="340px"
          maxHeight="520px"
          ariaLabel="Compression input"
        />
        <CodeEditor
          value={result?.output ?? ''}
          readOnly
          minHeight="340px"
          maxHeight="520px"
          ariaLabel="Compression output"
        />
      </div>
    </div>
  );
}
