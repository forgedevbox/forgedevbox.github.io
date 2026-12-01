import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronRight, Sparkles, Wrench } from 'lucide-react';
import CodeEditor from '@/components/editor/CodeEditor';
import {
  CopyButton,
  DownloadButton,
  FileUploadButton,
  SendToMenu,
} from '@/components/editor/ToolbarPrimitives';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff } from '@/lib/handoff';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callCoreWorker } from '@/wasm/client';
import type { JsonProcessOutput, ToolError } from '@/wasm/types';

type Mode = 'format' | 'minify' | 'query';
type OutputTab = 'code' | 'tree';

function TreeNode({
  name,
  value,
  path,
  depth,
  onCopyPath,
}: {
  name: string;
  value: unknown;
  path: string;
  depth: number;
  onCopyPath: (path: string) => void;
}) {
  const [expanded, setExpanded] = useState(depth < 2);
  const isObject = value !== null && typeof value === 'object';
  const isArray = Array.isArray(value);

  if (!isObject) {
    let valClass = 'text-amber-600 dark:text-amber-400';
    let formattedVal = String(value);
    if (typeof value === 'string') {
      valClass = 'text-emerald-600 dark:text-emerald-400';
      formattedVal = JSON.stringify(value);
    } else if (typeof value === 'number') {
      valClass = 'text-sky-600 dark:text-sky-400';
    } else if (typeof value === 'boolean') {
      valClass = 'text-violet-600 dark:text-violet-400';
    } else if (value === null) {
      valClass = 'text-slate-400 dark:text-zinc-500';
      formattedVal = 'null';
    }

    return (
      <div className="flex items-start gap-1.5 py-0.5 font-mono text-xs hover:bg-slate-100/80 dark:hover:bg-zinc-800/50 rounded px-1.5">
        <button
          type="button"
          onClick={() => onCopyPath(path)}
          title={`Click to copy path: ${path}`}
          className="text-slate-700 dark:text-zinc-300 hover:text-indigo-500 cursor-pointer text-left"
        >
          {name}:
        </button>
        <span className={`${valClass} break-all`}>{formattedVal}</span>
      </div>
    );
  }

  const entries = isArray
    ? (value as unknown[]).map((v, i) => [String(i), v] as const)
    : Object.entries(value as Record<string, unknown>);

  return (
    <div className="font-mono text-xs">
      <div className="flex items-center gap-1 py-0.5 hover:bg-slate-100/80 dark:hover:bg-zinc-800/50 rounded px-1">
        <button
          type="button"
          onClick={() => setExpanded((p) => !p)}
          className="inline-flex items-center text-slate-500 hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer"
          aria-label={expanded ? 'Collapse node' : 'Expand node'}
        >
          {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => onCopyPath(path)}
          title={`Click to copy path: ${path}`}
          className="text-slate-800 dark:text-zinc-200 font-medium hover:text-indigo-500 cursor-pointer"
        >
          {name}
        </button>
        <span className="text-slate-400 dark:text-zinc-500">
          {isArray ? `[${entries.length}]` : `{${entries.length}}`}
        </span>
      </div>

      {expanded && (
        <div className="ml-4 border-l border-slate-200 dark:border-zinc-800 pl-2">
          {entries.map(([k, v]) => {
            const childPath = isArray
              ? `${path}[${k}]`
              : /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k)
                ? `${path}.${k}`
                : `${path}[${JSON.stringify(k)}]`;
            return (
              <TreeNode
                key={childPath}
                name={k}
                value={v}
                path={childPath}
                depth={depth + 1}
                onCopyPath={onCopyPath}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function JsonFormatterTool() {
  const tool = getToolBySlug('json-formatter')!;
  const { state, patch } = usePersistentToolState('json-formatter', {
    input: tool.sampleInput,
    mode: 'format' as Mode,
    indentType: '2' as '2' | '4' | 'tab',
    sortKeys: false,
    jsonPath: '$.endpoints[*].path',
    outputTab: 'code' as OutputTab,
  });
  const { input, mode, indentType, sortKeys, jsonPath, outputTab } = state;

  const [output, setOutput] = useState<string>('');
  const [stats, setStats] = useState<JsonProcessOutput['stats'] | null>(null);
  const [error, setError] = useState<ToolError | null>(null);
  const [copiedPathNotice, setCopiedPathNotice] = useState<string | null>(null);
  const reqSeq = useRef(0);

  useEffect(() => {
    const handed = consumeHandoff('json-formatter');
    if (handed !== null) patch({ input: handed });
  }, [patch]);

  useEffect(() => {
    if (!input.trim()) {
      setOutput('');
      setStats(null);
      setError(null);
      return;
    }

    const currentSeq = ++reqSeq.current;
    const timer = setTimeout(async () => {
      try {
        if (mode === 'query') {
          const queryRes = await callCoreWorker<string>('json_query', {
            input,
            query: jsonPath,
            indent: indentType === '4' ? 4 : 2,
          });
          if (currentSeq !== reqSeq.current) return;
          setOutput(queryRes);
          setError(null);
        } else if (mode === 'minify') {
          const res = await callCoreWorker<JsonProcessOutput>('json_minify', { input });
          if (currentSeq !== reqSeq.current) return;
          setOutput(res.formatted);
          setStats(res.stats);
          setError(null);
        } else {
          const res = await callCoreWorker<JsonProcessOutput>('json_format', {
            input,
            indent: indentType === '4' ? 4 : 2,
            useTabs: indentType === 'tab',
            sortKeys,
          });
          if (currentSeq !== reqSeq.current) return;
          setOutput(res.formatted);
          setStats(res.stats);
          setError(null);
        }
      } catch (err) {
        if (currentSeq !== reqSeq.current) return;
        setError(err as ToolError);
      }
    }, 60);

    return () => clearTimeout(timer);
  }, [input, mode, indentType, sortKeys, jsonPath]);

  const handleRepair = async () => {
    try {
      const res = await callCoreWorker<JsonProcessOutput>('json_repair', {
        input,
        indent: indentType === '4' ? 4 : 2,
      });
      patch({ input: res.formatted });
      setOutput(res.formatted);
      setStats(res.stats);
      setError(null);
    } catch (err) {
      setError(err as ToolError);
    }
  };

  const parsedTree = useMemo(() => {
    if (outputTab !== 'tree' || !output) return null;
    try {
      return JSON.parse(output) as unknown;
    } catch {
      return null;
    }
  }, [outputTab, output]);

  const copyTreePath = async (p: string) => {
    try {
      await navigator.clipboard.writeText(p);
      setCopiedPathNotice(p);
      setTimeout(() => setCopiedPathNotice(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-zinc-700 p-0.5 bg-slate-100 dark:bg-zinc-950">
            {(['format', 'minify', 'query'] as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => patch({ mode: m })}
                className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors cursor-pointer ${
                  mode === m
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                {m === 'query' ? 'JSONPath' : m}
              </button>
            ))}
          </div>

          {mode !== 'minify' && (
            <select
              aria-label="Indentation"
              value={indentType}
              onChange={(e) => patch({ indentType: e.target.value as '2' | '4' | 'tab' })}
              className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs text-slate-700 dark:text-zinc-200"
            >
              <option value="2">2 Spaces</option>
              <option value="4">4 Spaces</option>
              <option value="tab">Tabs</option>
            </select>
          )}

          {mode === 'format' && (
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={sortKeys}
                onChange={(e) => patch({ sortKeys: e.target.checked })}
                className="accent-indigo-600"
              />
              Sort Keys
            </label>
          )}

          <button
            type="button"
            onClick={handleRepair}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5" />
            Repair JSON
          </button>

          <button
            type="button"
            onClick={() => patch({ input: tool.sampleInput })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
            Sample
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FileUploadButton accept=".json,.jsonc,.txt" onFileText={(txt) => patch({ input: txt })} />
          <CopyButton text={output} label="Copy Output" />
          <DownloadButton content={output} filename="formatted.json" mimeType="application/json" />
          <SendToMenu content={output} excludeSlug="json-formatter" />
        </div>
      </div>

      {mode === 'query' && (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 px-3 py-2">
          <span className="font-mono text-xs font-semibold text-indigo-500">JSONPath</span>
          <input
            type="text"
            value={jsonPath}
            onChange={(e) => patch({ jsonPath: e.target.value })}
            placeholder="e.g. $.endpoints[*].path or $..latencyMs"
            className="w-full bg-transparent font-mono text-xs text-slate-900 dark:text-zinc-100 focus:outline-none"
          />
        </div>
      )}

      {error ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">{error.code}:</span> {error.message}
            {error.line && (
              <span className="ml-2 font-mono">
                (Line {error.line}, Col {error.column ?? 1})
              </span>
            )}
          </div>
        </div>
      ) : (
        stats && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-700 dark:text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span className="font-medium">Valid JSON</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-mono text-[11px]">
              <span>Keys: {stats.keys.toLocaleString()}</span>
              <span>Nodes: {stats.nodes.toLocaleString()}</span>
              <span>Max Depth: {stats.max_depth}</span>
              <span>
                Bytes: {stats.bytes_in.toLocaleString()} → {stats.bytes_out.toLocaleString()}
              </span>
            </div>
          </div>
        )
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
            <span>Input JSON</span>
            <button
              type="button"
              onClick={() => patch({ input: '' })}
              className="hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer"
            >
              Clear
            </button>
          </div>
          <CodeEditor
            value={input}
            onChange={(val) => patch({ input: val })}
            language="json"
            minHeight="420px"
            maxHeight="600px"
            errorLine={error?.line ?? null}
            placeholder="Paste raw or minified JSON here..."
            ariaLabel="Input JSON editor"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => patch({ outputTab: 'code' })}
                className={`rounded px-2 py-0.5 cursor-pointer ${
                  outputTab === 'code'
                    ? 'bg-indigo-600/15 text-indigo-500 font-semibold'
                    : 'hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                Formatted Code
              </button>
              <button
                type="button"
                onClick={() => patch({ outputTab: 'tree' })}
                className={`rounded px-2 py-0.5 cursor-pointer ${
                  outputTab === 'tree'
                    ? 'bg-indigo-600/15 text-indigo-500 font-semibold'
                    : 'hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                Tree Explorer
              </button>
            </div>
            {copiedPathNotice && (
              <span className="font-mono text-[11px] text-emerald-500">
                Copied path: {copiedPathNotice}
              </span>
            )}
          </div>

          {outputTab === 'code' ? (
            <CodeEditor
              value={output}
              readOnly
              language="json"
              minHeight="420px"
              maxHeight="600px"
              ariaLabel="Formatted JSON output"
            />
          ) : (
            <div className="min-h-[420px] max-h-[600px] overflow-auto rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3">
              {parsedTree !== null ? (
                <TreeNode
                  name="$"
                  value={parsedTree}
                  path="$"
                  depth={0}
                  onCopyPath={copyTreePath}
                />
              ) : (
                <div className="text-xs text-slate-400 py-8 text-center">
                  Enter valid JSON to inspect its interactive tree.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
