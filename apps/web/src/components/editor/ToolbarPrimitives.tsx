import React, { useState } from 'react';
import { ArrowRight, Check, Copy, Download, Upload } from 'lucide-react';
import { handoffToTool } from '@/lib/handoff';

export function CopyButton({
  text,
  label = 'Copy',
  className = '',
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={!text}
      className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors cursor-pointer ${className}`}
    >
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
      <span>{copied ? 'Copied!' : label}</span>
    </button>
  );
}

export function DownloadButton({
  content,
  filename,
  mimeType = 'text/plain;charset=utf-8',
  label = 'Download',
}: {
  content: string;
  filename: string;
  mimeType?: string;
  label?: string;
}) {
  const handleDownload = () => {
    if (!content) return;
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={!content}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors cursor-pointer"
    >
      <Download className="w-3.5 h-3.5" />
      <span>{label}</span>
    </button>
  );
}

export function FileUploadButton({
  onFileText,
  accept = '*',
  label = 'Open File',
}: {
  onFileText: (text: string, file: File) => void;
  accept?: string;
  label?: string;
}) {
  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onFileText(text, file);
    e.target.value = '';
  };

  return (
    <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer">
      <Upload className="w-3.5 h-3.5" />
      <span>{label}</span>
      <input type="file" accept={accept} onChange={handleChange} className="sr-only" />
    </label>
  );
}

const CHAIN_TARGETS = [
  { slug: 'json-formatter', label: 'JSON Formatter' },
  { slug: 'data-format-converter', label: 'Format Converter (YAML/TOML/XML)' },
  { slug: 'json-to-code', label: 'JSON → Code & Schema' },
  { slug: 'jwt-decoder', label: 'JWT Decoder' },
  { slug: 'base64-encoder-decoder', label: 'Base64 / Hex Tool' },
  { slug: 'gzip-brotli-compressor', label: 'Gzip / Brotli Compressor' },
  { slug: 'url-encoder-decoder', label: 'URL Parser' },
  { slug: 'hash-generator', label: 'Hash Generator' },
  { slug: 'text-diff-checker', label: 'Diff Checker' },
  { slug: 'case-string-utilities', label: 'Case & String Utils' },
];

export function SendToMenu({
  content,
  excludeSlug,
}: {
  content: string;
  excludeSlug?: string;
}) {
  const options = CHAIN_TARGETS.filter((t) => t.slug !== excludeSlug);

  return (
    <div className="inline-flex items-center gap-1.5">
      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
      <select
        aria-label="Send output to another tool"
        disabled={!content}
        defaultValue=""
        onChange={(e) => {
          const slug = e.target.value;
          if (slug && content) {
            handoffToTool(slug, content);
          }
          e.target.value = '';
        }}
        className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 disabled:opacity-40 cursor-pointer"
      >
        <option value="" disabled>
          Send output to...
        </option>
        {options.map((opt) => (
          <option key={opt.slug} value={opt.slug}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
