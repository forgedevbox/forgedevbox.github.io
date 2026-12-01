import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import CodeEditor from '@/components/editor/CodeEditor';
import {
  CopyButton,
  DownloadButton,
  FileUploadButton,
} from '@/components/editor/ToolbarPrimitives';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff } from '@/lib/handoff';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callUtilsWorker } from '@/wasm/client';

export default function SqlFormatterTool() {
  const tool = getToolBySlug('sql-formatter')!;
  const { state, patch } = usePersistentToolState('sql-formatter', {
    input: tool.sampleInput,
    indentType: '2' as '2' | '4' | 'tab',
    uppercase: true,
  });
  const { input, indentType, uppercase } = state;

  const [output, setOutput] = useState('');

  useEffect(() => {
    const handed = consumeHandoff('sql-formatter');
    if (handed !== null) patch({ input: handed });
  }, [patch]);

  useEffect(() => {
    if (!input.trim()) {
      setOutput('');
      return;
    }
    let cancelled = false;
    callUtilsWorker<string>('sql_format', {
      input,
      indent: indentType === '4' ? 4 : 2,
      useTabs: indentType === 'tab',
      uppercase,
    })
      .then((res) => {
        if (!cancelled) setOutput(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [input, indentType, uppercase]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="SQL Indentation"
            value={indentType}
            onChange={(e) => patch({ indentType: e.target.value as '2' | '4' | 'tab' })}
            className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
          >
            <option value="2">2 Spaces</option>
            <option value="4">4 Spaces</option>
            <option value="tab">Tabs</option>
          </select>

          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={uppercase}
              onChange={(e) => patch({ uppercase: e.target.checked })}
              className="accent-indigo-600"
            />
            UPPERCASE Keywords
          </label>

          <button
            type="button"
            onClick={() => patch({ input: tool.sampleInput })}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" /> Sample
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FileUploadButton accept=".sql,.txt" onFileText={(txt) => patch({ input: txt })} />
          <CopyButton text={output} label="Copy SQL" />
          <DownloadButton content={output} filename="query.sql" />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-1.5">
          <div className="px-1 text-xs font-medium text-slate-500 dark:text-zinc-400">Raw SQL</div>
          <CodeEditor
            value={input}
            onChange={(val) => patch({ input: val })}
            minHeight="380px"
            maxHeight="540px"
            ariaLabel="Raw SQL input"
          />
        </div>
        <div className="space-y-1.5">
          <div className="px-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
            Formatted SQL
          </div>
          <CodeEditor
            value={output}
            readOnly
            minHeight="380px"
            maxHeight="540px"
            ariaLabel="Formatted SQL output"
          />
        </div>
      </div>
    </div>
  );
}
