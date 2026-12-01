import React, { useEffect, useState } from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import { CopyButton, SendToMenu } from '@/components/editor/ToolbarPrimitives';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff } from '@/lib/handoff';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callCoreWorker } from '@/wasm/client';
import type { ParsedUrlInfo, ToolError } from '@/wasm/types';

type TabMode = 'inspector' | 'component';

export default function UrlParserTool() {
  const tool = getToolBySlug('url-encoder-decoder')!;
  const { state, patch } = usePersistentToolState('url-encoder-decoder', {
    tab: 'inspector' as TabMode,
    urlInput: tool.sampleInput,
    rawText: 'https://forgedevbox.github.io/search?q=rust & wasm+tools',
    componentAction: 'encode' as 'encode' | 'decode',
    plusAsSpace: true,
  });
  const { tab, urlInput, rawText, componentAction, plusAsSpace } = state;

  const [parsed, setParsed] = useState<ParsedUrlInfo | null>(null);
  const [urlError, setUrlError] = useState<ToolError | null>(null);
  const [componentOutput, setComponentOutput] = useState('');
  const [componentError, setComponentError] = useState<ToolError | null>(null);

  useEffect(() => {
    const handed = consumeHandoff('url-encoder-decoder');
    if (handed !== null) {
      if (handed.trim().startsWith('http://') || handed.trim().startsWith('https://')) {
        patch({ tab: 'inspector', urlInput: handed });
      } else {
        patch({ tab: 'component', componentAction: 'decode', rawText: handed });
      }
    }
  }, [patch]);

  useEffect(() => {
    if (!urlInput.trim()) {
      setParsed(null);
      setUrlError(null);
      return;
    }
    let cancelled = false;
    callCoreWorker<ParsedUrlInfo>('url_parse_info', { input: urlInput })
      .then((res) => {
        if (!cancelled) {
          setParsed(res);
          setUrlError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setParsed(null);
          setUrlError(err as ToolError);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [urlInput]);

  useEffect(() => {
    if (!rawText) {
      setComponentOutput('');
      setComponentError(null);
      return;
    }
    let cancelled = false;
    const action =
      componentAction === 'encode' ? 'url_encode_component' : 'url_decode_component';
    callCoreWorker<string>(action, { input: rawText, plusAsSpace })
      .then((res) => {
        if (!cancelled) {
          setComponentOutput(res);
          setComponentError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setComponentError(err as ToolError);
      });
    return () => {
      cancelled = true;
    };
  }, [rawText, componentAction, plusAsSpace]);

  const rebuildUrlWithParams = (nextParams: Array<{ key: string; value: string }>) => {
    if (!parsed) return;
    try {
      const u = new URL(parsed.normalized);
      u.search = '';
      for (const p of nextParams) {
        if (p.key || p.value) {
          u.searchParams.append(p.key, p.value);
        }
      }
      patch({ urlInput: u.toString() });
    } catch {
      // ignore invalid intermediate URL
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-3">
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-zinc-700 p-0.5 bg-slate-100 dark:bg-zinc-950">
          <button
            type="button"
            onClick={() => patch({ tab: 'inspector' })}
            className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              tab === 'inspector'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            URL &amp; Query Inspector
          </button>
          <button
            type="button"
            onClick={() => patch({ tab: 'component' })}
            className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              tab === 'component'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            Percent Encode / Decode
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => patch({ tab: 'inspector', urlInput: tool.sampleInput })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
            Sample OAuth URL
          </button>
          <CopyButton text={tab === 'inspector' ? urlInput : componentOutput} />
          <SendToMenu
            content={tab === 'inspector' ? JSON.stringify(parsed, null, 2) : componentOutput}
            excludeSlug="url-encoder-decoder"
          />
        </div>
      </div>

      {tab === 'inspector' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-2">
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400">
              Full URL
            </label>
            <textarea
              rows={3}
              value={urlInput}
              onChange={(e) => patch({ urlInput: e.target.value })}
              spellCheck={false}
              className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 p-3 font-mono text-xs text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none"
            />
            {urlError && (
              <div className="text-xs text-rose-500">{urlError.message}</div>
            )}
          </div>

          {parsed && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-3">
                  Parsed URL Components
                </h3>
                <dl className="space-y-2 text-xs">
                  {(
                    [
                      ['Scheme', parsed.scheme],
                      ['Host', parsed.host],
                      ['Port', parsed.port != null ? String(parsed.port) : '(default)'],
                      ['Path', parsed.path],
                      ['Fragment', parsed.fragment || '(none)'],
                    ] as Array<[string, string]>
                  ).map(([k, v]) => (
                    <div
                      key={k}
                      className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-1.5"
                    >
                      <dt className="text-slate-500 dark:text-zinc-400">{k}</dt>
                      <dd className="font-mono text-slate-900 dark:text-zinc-100 break-all">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    Editable Query Parameters ({parsed.params.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      rebuildUrlWithParams([
                        ...parsed.params,
                        { key: 'new_param', value: 'value' },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-zinc-700 px-2 py-1 text-xs hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add
                  </button>
                </div>

                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {parsed.params.map((p, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={p.key}
                        onChange={(e) => {
                          const next = [...parsed.params];
                          next[idx] = { ...p, key: e.target.value };
                          rebuildUrlWithParams(next);
                        }}
                        className="w-1/3 rounded-md border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2 py-1.5 font-mono text-xs"
                        aria-label={`Query parameter key ${idx + 1}`}
                      />
                      <input
                        type="text"
                        value={p.value}
                        onChange={(e) => {
                          const next = [...parsed.params];
                          next[idx] = { ...p, value: e.target.value };
                          rebuildUrlWithParams(next);
                        }}
                        className="flex-1 rounded-md border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2 py-1.5 font-mono text-xs"
                        aria-label={`Query parameter value ${idx + 1}`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = parsed.params.filter((_, i) => i !== idx);
                          rebuildUrlWithParams(next);
                        }}
                        aria-label="Remove query parameter"
                        className="rounded-md p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {parsed.params.length === 0 && (
                    <p className="text-xs text-slate-400">No query parameters in this URL.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-3">
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-zinc-700 p-0.5 bg-slate-100 dark:bg-zinc-950">
              {(['encode', 'decode'] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => patch({ componentAction: a })}
                  className={`rounded-md px-3 py-1 text-xs font-medium capitalize cursor-pointer ${
                    componentAction === a
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-zinc-400'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
            {componentAction === 'decode' && (
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={plusAsSpace}
                  onChange={(e) => patch({ plusAsSpace: e.target.checked })}
                  className="accent-indigo-600"
                />
                Decode &ldquo;+&rdquo; as space
              </label>
            )}
          </div>

          {componentError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
              {componentError.message}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <textarea
              rows={8}
              value={rawText}
              onChange={(e) => patch({ rawText: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 font-mono text-xs focus:border-indigo-500 focus:outline-none"
              placeholder="Enter text to percent-encode or decode..."
            />
            <textarea
              rows={8}
              readOnly
              value={componentOutput}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 p-4 font-mono text-xs focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
