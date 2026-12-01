import { useEffect, useState } from 'react';
import { ArrowLeftRight, Sparkles } from 'lucide-react';
import CodeEditor, { type EditorLanguage } from '@/components/editor/CodeEditor';
import {
  CopyButton,
  DownloadButton,
  FileUploadButton,
  SendToMenu,
} from '@/components/editor/ToolbarPrimitives';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff } from '@/lib/handoff';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callFormatsWorker } from '@/wasm/client';
import type { ToolError } from '@/wasm/types';

type DataFormat = 'json' | 'yaml' | 'toml' | 'xml' | 'csv' | 'env';

const FORMAT_LABELS: Record<DataFormat, string> = {
  json: 'JSON',
  yaml: 'YAML',
  toml: 'TOML',
  xml: 'XML',
  csv: 'CSV',
  env: '.env',
};

function editorLangFor(fmt: DataFormat): EditorLanguage {
  if (fmt === 'json') return 'json';
  if (fmt === 'xml') return 'html';
  return 'plain';
}

export default function DataFormatConverterTool() {
  const tool = getToolBySlug('data-format-converter')!;
  const { state, patch } = usePersistentToolState('data-format-converter', {
    fromFmt: 'json' as DataFormat,
    toFmt: 'yaml' as DataFormat,
    indent: 2,
    input: tool.sampleInput,
  });
  const { fromFmt, toFmt, indent, input } = state;

  const [output, setOutput] = useState('');
  const [error, setError] = useState<ToolError | null>(null);

  useEffect(() => {
    const handed = consumeHandoff('data-format-converter');
    if (handed !== null) {
      const t = handed.trim();
      const detectedFmt: Partial<{ fromFmt: DataFormat }> = t.startsWith('<')
        ? { fromFmt: 'xml' }
        : t.startsWith('{') || t.startsWith('[')
          ? { fromFmt: 'json' }
          : {};
      patch({ ...detectedFmt, input: handed });
    }
  }, [patch]);

  useEffect(() => {
    if (!input.trim()) {
      setOutput('');
      setError(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      callFormatsWorker<string>('formats_convert', {
        input,
        from: fromFmt,
        to: toFmt,
        indent,
      })
        .then((res) => {
          if (!cancelled) {
            setOutput(res);
            setError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) setError(err as ToolError);
        });
    }, 60);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [input, fromFmt, toFmt, indent]);

  const swapFormats = () => {
    patch((prev) => ({
      fromFmt: prev.toFmt,
      toFmt: prev.fromFmt,
      ...(output && !error ? { input: output } : {}),
    }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Input format"
            value={fromFmt}
            onChange={(e) => patch({ fromFmt: e.target.value as DataFormat })}
            className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-1.5 text-xs font-medium"
          >
            {(Object.keys(FORMAT_LABELS) as DataFormat[]).map((f) => (
              <option key={f} value={f}>
                From: {FORMAT_LABELS[f]}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={swapFormats}
            title="Swap input and output formats"
            className="rounded-lg border border-slate-200 dark:border-zinc-700 p-1.5 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </button>

          <select
            aria-label="Output format"
            value={toFmt}
            onChange={(e) => patch({ toFmt: e.target.value as DataFormat })}
            className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-1.5 text-xs font-medium"
          >
            {(Object.keys(FORMAT_LABELS) as DataFormat[]).map((f) => (
              <option key={f} value={f}>
                To: {FORMAT_LABELS[f]}
              </option>
            ))}
          </select>

          <select
            aria-label="Indentation spaces"
            value={indent}
            onChange={(e) => patch({ indent: Number(e.target.value) })}
            className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
          >
            <option value={2}>2 Spaces</option>
            <option value={4}>4 Spaces</option>
          </select>

          <button
            type="button"
            onClick={() => patch({ fromFmt: 'json', input: tool.sampleInput })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
            Sample
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FileUploadButton
            accept=".json,.yaml,.yml,.toml,.xml,.csv,.env,.txt"
            onFileText={(txt) => patch({ input: txt })}
          />
          <CopyButton text={output} label="Copy Output" />
          <DownloadButton content={output} filename={`converted.${toFmt}`} />
          <SendToMenu content={output} excludeSlug="data-format-converter" />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-300">
          <strong>{error.code}:</strong> {error.message}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-1.5">
          <div className="px-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
            Input ({FORMAT_LABELS[fromFmt]})
          </div>
          <CodeEditor
            value={input}
            onChange={(val) => patch({ input: val })}
            language={editorLangFor(fromFmt)}
            minHeight="420px"
            maxHeight="600px"
            ariaLabel="Converter input"
          />
        </div>
        <div className="space-y-1.5">
          <div className="px-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
            Output ({FORMAT_LABELS[toFmt]})
          </div>
          <CodeEditor
            value={output}
            readOnly
            language={editorLangFor(toFmt)}
            minHeight="420px"
            maxHeight="600px"
            ariaLabel="Converter output"
          />
        </div>
      </div>
    </div>
  );
}
