import { useEffect, useState } from 'react';
import { CheckCircle2, Sparkles, XCircle } from 'lucide-react';
import CodeEditor, { type EditorLanguage } from '@/components/editor/CodeEditor';
import { CopyButton, DownloadButton } from '@/components/editor/ToolbarPrimitives';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff } from '@/lib/handoff';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callFormatsWorker } from '@/wasm/client';
import type { SchemaValidationResult, ToolError } from '@/wasm/types';

type CodeTarget = 'typescript' | 'zod' | 'rust' | 'go' | 'python' | 'json-schema';

const SAMPLE_SCHEMA = `{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "required": ["userId", "username", "isAdmin"],
  "properties": {
    "userId": { "type": "integer", "minimum": 1 },
    "username": { "type": "string", "minLength": 2 },
    "isAdmin": { "type": "boolean" },
    "tags": { "type": "array", "items": { "type": "string" } }
  }
}`;

export default function JsonToCodeTool() {
  const tool = getToolBySlug('json-to-code')!;
  const { state, patch } = usePersistentToolState('json-to-code', {
    tab: 'codegen' as 'codegen' | 'validate',
    jsonInput: tool.sampleInput,
    target: 'typescript' as CodeTarget,
    rootName: 'UserResponse',
    schemaInput: SAMPLE_SCHEMA,
  });
  const { tab, jsonInput, target, rootName, schemaInput } = state;

  const [codeOutput, setCodeOutput] = useState('');
  const [error, setError] = useState<ToolError | null>(null);
  const [validation, setValidation] = useState<SchemaValidationResult | null>(null);

  useEffect(() => {
    const handed = consumeHandoff('json-to-code');
    if (handed !== null) patch({ jsonInput: handed });
  }, [patch]);

  useEffect(() => {
    if (tab !== 'codegen' || !jsonInput.trim()) return;
    let cancelled = false;
    callFormatsWorker<string>('json_codegen', {
      jsonInput,
      target,
      rootName,
    })
      .then((res) => {
        if (!cancelled) {
          setCodeOutput(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err as ToolError);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, jsonInput, target, rootName]);

  useEffect(() => {
    if (tab !== 'validate' || !jsonInput.trim() || !schemaInput.trim()) return;
    let cancelled = false;
    callFormatsWorker<SchemaValidationResult>('json_validate_schema', {
      instance: jsonInput,
      schema: schemaInput,
    })
      .then((res) => {
        if (!cancelled) {
          setValidation(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err as ToolError);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, jsonInput, schemaInput]);

  const outLang: EditorLanguage =
    target === 'json-schema'
      ? 'json'
      : target === 'typescript' || target === 'zod'
        ? 'javascript'
        : 'plain';

  const targetLabel: Record<CodeTarget, string> = {
    typescript: 'TypeScript',
    zod: 'Zod Schema',
    rust: 'Rust (serde)',
    go: 'Go Structs',
    python: 'Python (Pydantic)',
    'json-schema': 'JSON Schema',
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-zinc-700 p-0.5 bg-slate-100 dark:bg-zinc-950">
            <button
              type="button"
              onClick={() => patch({ tab: 'codegen' })}
              className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                tab === 'codegen' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              Generate Types / Schema
            </button>
            <button
              type="button"
              onClick={() => patch({ tab: 'validate' })}
              className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                tab === 'validate' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              JSON Schema Validator
            </button>
          </div>

          {tab === 'codegen' && (
            <>
              <select
                aria-label="Target language"
                value={target}
                onChange={(e) => patch({ target: e.target.value as CodeTarget })}
                className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-1.5 text-xs font-medium"
              >
                <option value="typescript">TypeScript Interfaces</option>
                <option value="zod">Zod Schema</option>
                <option value="rust">Rust (serde)</option>
                <option value="go">Go Structs</option>
                <option value="python">Python (Pydantic)</option>
                <option value="json-schema">JSON Schema (2020-12)</option>
              </select>

              <input
                type="text"
                value={rootName}
                onChange={(e) => patch({ rootName: e.target.value })}
                placeholder="Root Type Name"
                aria-label="Root type name"
                className="w-36 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs"
              />
            </>
          )}

          <button
            type="button"
            onClick={() => patch({ jsonInput: tool.sampleInput })}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" /> Sample
          </button>
        </div>

        {tab === 'codegen' && (
          <div className="flex items-center gap-2">
            <CopyButton text={codeOutput} label="Copy Code" />
            <DownloadButton content={codeOutput} filename={`${rootName || 'types'}.txt`} />
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-300">
          <strong>{error.code}:</strong> {error.message}
        </div>
      )}

      {tab === 'validate' && validation && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs ${
            validation.valid
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            {validation.valid ? (
              <>
                <CheckCircle2 className="w-4 h-4" /> JSON document matches the schema!
              </>
            ) : (
              <>
                <XCircle className="w-4 h-4" /> Found {validation.errors.length} schema validation
                issue(s):
              </>
            )}
          </div>
          {!validation.valid && (
            <ul className="mt-2 space-y-1 font-mono list-disc pl-5">
              {validation.errors.map((e, i) => (
                <li key={i}>
                  <span className="font-semibold">{e.path}</span>: {e.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-1.5">
          <div className="px-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
            JSON Payload
          </div>
          <CodeEditor
            value={jsonInput}
            onChange={(val) => patch({ jsonInput: val })}
            language="json"
            minHeight="400px"
            maxHeight="580px"
            ariaLabel="Sample JSON payload"
          />
        </div>

        <div className="space-y-1.5">
          <div className="px-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
            {tab === 'codegen' ? `Generated ${targetLabel[target]}` : 'JSON Schema'}
          </div>
          {tab === 'codegen' ? (
            <CodeEditor
              value={codeOutput}
              readOnly
              language={outLang}
              minHeight="400px"
              maxHeight="580px"
              ariaLabel="Generated types output"
            />
          ) : (
            <CodeEditor
              value={schemaInput}
              onChange={(val) => patch({ schemaInput: val })}
              language="json"
              minHeight="400px"
              maxHeight="580px"
              ariaLabel="JSON Schema editor"
            />
          )}
        </div>
      </div>
    </div>
  );
}
