import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Image as ImageIcon, Sparkles } from 'lucide-react';
import CodeEditor from '@/components/editor/CodeEditor';
import {
  CopyButton,
  DownloadButton,
  SendToMenu,
} from '@/components/editor/ToolbarPrimitives';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff } from '@/lib/handoff';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callCoreWorker } from '@/wasm/client';
import type { ToolError } from '@/wasm/types';

type Codec = 'base64' | 'base32' | 'base58' | 'hex';
type Direction = 'encode' | 'decode';

export default function Base64Tool() {
  const tool = getToolBySlug('base64-encoder-decoder')!;
  const { state, patch } = usePersistentToolState('base64-encoder-decoder', {
    codec: 'base64' as Codec,
    direction: 'encode' as Direction,
    input: tool.sampleInput,
    urlSafe: false,
    noPad: false,
    wrap76: false,
    uppercaseHex: false,
  });
  const { codec, direction, input, urlSafe, noPad, wrap76, uppercaseHex } = state;

  const [output, setOutput] = useState('');
  const [error, setError] = useState<ToolError | null>(null);
  const [dataUriPreview, setDataUriPreview] = useState<string | null>(null);

  useEffect(() => {
    const handed = consumeHandoff('base64-encoder-decoder');
    if (handed !== null) {
      patch({ direction: 'decode', input: handed });
    }
  }, [patch]);

  useEffect(() => {
    const trimmed = input.trim();
    if (
      direction === 'decode' &&
      trimmed.startsWith('data:image/') &&
      trimmed.includes(';base64,')
    ) {
      setDataUriPreview(trimmed);
    } else {
      setDataUriPreview(null);
    }

    if (!input) {
      setOutput('');
      setError(null);
      return;
    }

    let cancelled = false;

    const run = async () => {
      try {
        let res = '';
        if (codec === 'base64') {
          res =
            direction === 'encode'
              ? await callCoreWorker<string>('base64_encode_text', {
                  input,
                  urlSafe,
                  noPad,
                  wrap76,
                })
              : await callCoreWorker<string>('base64_decode_text', { input });
        } else if (codec === 'base32') {
          res =
            direction === 'encode'
              ? await callCoreWorker<string>('base32_encode_text', { input })
              : await callCoreWorker<string>('base32_decode_text', { input });
        } else if (codec === 'base58') {
          res =
            direction === 'encode'
              ? await callCoreWorker<string>('base58_encode_text', { input })
              : await callCoreWorker<string>('base58_decode_text', { input });
        } else {
          res =
            direction === 'encode'
              ? await callCoreWorker<string>('hex_encode_text', {
                  input,
                  uppercase: uppercaseHex,
                })
              : await callCoreWorker<string>('hex_decode_text', { input });
        }
        if (!cancelled) {
          setOutput(res);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err as ToolError);
        }
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [input, codec, direction, urlSafe, noPad, wrap76, uppercaseHex]);

  const handleBinaryFile = async (file: File) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const b64 = await callCoreWorker<string>('base64_encode_bytes', {
      bytes,
      urlSafe,
      noPad,
      wrap76,
    });
    const mime = file.type || 'application/octet-stream';
    patch({
      codec: 'base64',
      direction: 'encode',
      input: `[Binary file: ${file.name} (${bytes.byteLength.toLocaleString()} bytes)]`,
    });
    setOutput(`data:${mime};base64,${b64}`);
    if (mime.startsWith('image/')) {
      setDataUriPreview(`data:${mime};base64,${b64}`);
    }
    setError(null);
  };

  const swapDirection = () => {
    patch((prev) => ({
      direction: prev.direction === 'encode' ? 'decode' : 'encode',
      ...(output && !error ? { input: output } : {}),
    }));
  };

  const sizeInfo = useMemo(() => {
    return `${input.length.toLocaleString()} chars → ${output.length.toLocaleString()} chars`;
  }, [input.length, output.length]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-zinc-700 p-0.5 bg-slate-100 dark:bg-zinc-950">
            {(['base64', 'base32', 'base58', 'hex'] as Codec[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => patch({ codec: c })}
                className={`rounded-md px-3 py-1 text-xs font-medium uppercase cursor-pointer ${
                  codec === c
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-zinc-700 p-0.5 bg-slate-100 dark:bg-zinc-950">
            {(['encode', 'decode'] as Direction[]).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => patch({ direction: dir })}
                className={`rounded-md px-3 py-1 text-xs font-medium capitalize cursor-pointer ${
                  direction === dir
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                {dir}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={swapDirection}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Swap
          </button>

          {codec === 'base64' && direction === 'encode' && (
            <>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={urlSafe}
                  onChange={(e) => patch({ urlSafe: e.target.checked })}
                  className="accent-indigo-600"
                />
                URL-Safe
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={noPad}
                  onChange={(e) => patch({ noPad: e.target.checked })}
                  className="accent-indigo-600"
                />
                No Padding
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wrap76}
                  onChange={(e) => patch({ wrap76: e.target.checked })}
                  className="accent-indigo-600"
                />
                Wrap 76
              </label>
            </>
          )}

          {codec === 'hex' && direction === 'encode' && (
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={uppercaseHex}
                onChange={(e) => patch({ uppercaseHex: e.target.checked })}
                className="accent-indigo-600"
              />
              Uppercase
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer">
            <ImageIcon className="w-3.5 h-3.5" />
            <span>File → Base64 Data URI</span>
            <input
              type="file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleBinaryFile(file);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>
          <button
            type="button"
            onClick={() => patch({ direction: 'encode', input: tool.sampleInput })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
            Sample
          </button>
          <CopyButton text={output} />
          <DownloadButton content={output} filename={`${codec}-${direction}.txt`} />
          <SendToMenu content={output} excludeSlug="base64-encoder-decoder" />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-300">
          <strong>{error.code}:</strong> {error.message}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-1.5">
          <div className="flex justify-between px-1 text-xs text-slate-500 dark:text-zinc-400">
            <span>Input</span>
            <span className="font-mono">{sizeInfo}</span>
          </div>
          <CodeEditor
            value={input}
            onChange={(val) => patch({ input: val })}
            minHeight="320px"
            maxHeight="500px"
            ariaLabel="Encoding input"
          />
        </div>

        <div className="space-y-1.5">
          <div className="px-1 text-xs text-slate-500 dark:text-zinc-400">Output</div>
          <CodeEditor
            value={output}
            readOnly
            minHeight="320px"
            maxHeight="500px"
            ariaLabel="Encoding output"
          />
        </div>
      </div>

      {dataUriPreview && (
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4">
          <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-3">
            Image Data URI Preview
          </div>
          <img
            src={dataUriPreview}
            alt="Decoded Base64 preview"
            className="max-h-64 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-100 dark:bg-zinc-950 object-contain"
          />
        </div>
      )}
    </div>
  );
}
