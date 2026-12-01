import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileCheck2, KeyRound, Sparkles, XCircle } from 'lucide-react';
import { CopyButton } from '@/components/editor/ToolbarPrimitives';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff } from '@/lib/handoff';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callCoreWorker, hashFileStreaming } from '@/wasm/client';
import type { HashReport } from '@/wasm/types';

export default function HashGeneratorTool() {
  const tool = getToolBySlug('hash-generator')!;
  // Sensitive Mode: non-secret text & options use sessionStorage (tab-scoped); hmacKey stays strictly in-memory
  const { state, patch } = usePersistentToolState('hash-generator', {
    input: tool.sampleInput,
    uppercase: false,
    expectedHash: '',
    fileAlgo: 'sha256',
  });
  const { input, uppercase, expectedHash, fileAlgo } = state;

  const [hmacKey, setHmacKey] = useState('');
  const [report, setReport] = useState<HashReport | null>(null);

  const [fileProgress, setFileProgress] = useState<number | null>(null);
  const [fileResult, setFileResult] = useState<{
    name: string;
    size: number;
    algo: string;
    digest: string;
  } | null>(null);

  useEffect(() => {
    const handed = consumeHandoff('hash-generator');
    if (handed !== null) patch({ input: handed });
  }, [patch]);

  useEffect(() => {
    let cancelled = false;
    callCoreWorker<HashReport>('hash_compute_text', {
      input,
      hmacKey: hmacKey || undefined,
    })
      .then((res) => {
        if (!cancelled) setReport(res);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [input, hmacKey]);

  const handleLargeFile = async (file: File) => {
    setFileProgress(0);
    setFileResult(null);
    const digest = await hashFileStreaming(file, fileAlgo, (pct) => setFileProgress(pct));
    setFileProgress(100);
    setFileResult({ name: file.name, size: file.size, algo: fileAlgo, digest });
  };

  const formatDigest = (val: string) => (uppercase ? val.toUpperCase() : val);

  const rows = report
    ? ([
        ['MD5 (Legacy)', report.md5],
        ['SHA-1 (Legacy)', report.sha1],
        ['SHA-256', report.sha256],
        ['SHA-384', report.sha384],
        ['SHA-512', report.sha512],
        ['SHA3-256', report.sha3_256],
        ['BLAKE3', report.blake3],
        ['CRC32', report.crc32],
        ...(report.hmac_sha256 ? ([['HMAC-SHA256', report.hmac_sha256]] as Array<[string, string]>) : []),
        ...(report.hmac_sha512 ? ([['HMAC-SHA512', report.hmac_sha512]] as Array<[string, string]>) : []),
      ] as Array<[string, string]>)
    : [];

  const normalizedExpected = expectedHash.trim().toLowerCase();
  const matchedAlgo = normalizedExpected
    ? rows.find(([, v]) => v.toLowerCase() === normalizedExpected)?.[0] ??
      (fileResult && fileResult.digest.toLowerCase() === normalizedExpected
        ? `File (${fileResult.algo.toUpperCase()})`
        : null)
    : null;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Text Input
            </span>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={uppercase}
                  onChange={(e) => patch({ uppercase: e.target.checked })}
                  className="accent-indigo-600"
                />
                Uppercase
              </label>
              <button
                type="button"
                onClick={() => patch({ input: tool.sampleInput })}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-zinc-700 px-2 py-1 text-xs cursor-pointer"
              >
                <Sparkles className="w-3 h-3 text-indigo-500" />
                Sample
              </button>
            </div>
          </div>

          <textarea
            rows={5}
            value={input}
            onChange={(e) => patch({ input: e.target.value })}
            placeholder="Type or paste text to hash..."
            className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 p-3 font-mono text-xs focus:border-indigo-500 focus:outline-none"
          />

          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={hmacKey}
              onChange={(e) => setHmacKey(e.target.value)}
              placeholder="Optional HMAC Secret Key (computes HMAC-SHA256 & HMAC-SHA512)"
              className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Streaming Local File Checksum (Multi-GB Safe)
            </span>
            <select
              aria-label="File hash algorithm"
              value={fileAlgo}
              onChange={(e) => patch({ fileAlgo: e.target.value })}
              className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1 text-xs"
            >
              <option value="sha256">SHA-256</option>
              <option value="blake3">BLAKE3</option>
              <option value="sha512">SHA-512</option>
              <option value="sha3-256">SHA3-256</option>
              <option value="md5">MD5</option>
              <option value="sha1">SHA-1</option>
              <option value="crc32">CRC32</option>
            </select>
          </div>

          <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 dark:border-zinc-700 hover:border-indigo-500 bg-slate-50/70 dark:bg-zinc-950/60 p-6 text-center cursor-pointer transition-colors">
            <FileCheck2 className="w-7 h-7 text-indigo-500 mb-2" />
            <span className="text-xs font-medium text-slate-700 dark:text-zinc-200">
              Click to select any local file (streams in 2 MB chunks via Rust)
            </span>
            <span className="text-[11px] text-slate-400 mt-1">
              Never uploaded · Zero server requests
            </span>
            <input
              type="file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleLargeFile(file);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>

          {fileProgress !== null && fileProgress < 100 && (
            <div className="space-y-1">
              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all"
                  style={{ width: `${fileProgress}%` }}
                />
              </div>
              <div className="text-[11px] font-mono text-slate-500">
                Hashing file... {fileProgress}%
              </div>
            </div>
          )}

          {fileResult && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-emerald-700 dark:text-emerald-300">
                  {fileResult.name} ({fileResult.size.toLocaleString()} bytes)
                </span>
                <CopyButton text={formatDigest(fileResult.digest)} />
              </div>
              <div className="font-mono text-xs break-all text-slate-900 dark:text-zinc-100">
                {fileResult.algo.toUpperCase()}: {formatDigest(fileResult.digest)}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 flex flex-wrap items-center gap-3">
        <span className="text-xs font-medium text-slate-600 dark:text-zinc-300">
          Compare Expected Checksum:
        </span>
        <input
          type="text"
          value={expectedHash}
          onChange={(e) => patch({ expectedHash: e.target.value })}
          placeholder="Paste expected hash to verify match..."
          className="flex-1 min-w-[240px] rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none"
        />
        {normalizedExpected && (
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
              matchedAlgo ? 'text-emerald-500' : 'text-rose-500'
            }`}
          >
            {matchedAlgo ? (
              <>
                <CheckCircle2 className="w-4 h-4" /> Matches {matchedAlgo}
              </>
            ) : (
              <>
                <XCircle className="w-4 h-4" /> Does not match any digest
              </>
            )}
          </span>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 divide-y divide-slate-100 dark:divide-zinc-800">
        {rows.map(([label, digest]) => {
          const display = formatDigest(digest);
          const isMatch =
            Boolean(normalizedExpected) && digest.toLowerCase() === normalizedExpected;
          return (
            <div
              key={label}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 ${
                isMatch ? 'bg-emerald-500/10' : ''
              }`}
            >
              <span className="w-36 shrink-0 text-xs font-semibold text-slate-700 dark:text-zinc-300">
                {label}
              </span>
              <code className="flex-1 font-mono text-xs break-all text-slate-800 dark:text-zinc-200">
                {display}
              </code>
              <CopyButton text={display} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
