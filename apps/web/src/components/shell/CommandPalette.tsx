import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Command, Search, ShieldAlert, X } from 'lucide-react';
import { WAVE1_TOOLS } from '@/data/tools';
import { navigateTo, toolUrl } from '@/lib/url';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  baseUrl?: string;
}

export default function CommandPalette({ open, onClose, baseUrl }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return WAVE1_TOOLS;
    return WAVE1_TOOLS.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.shortName.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.keywords.some((k) => k.toLowerCase().includes(q))
    );
  }, [query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const navigate = (slug: string) => {
    onClose();
    navigateTo(toolUrl(slug, baseUrl));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      navigate(filtered[activeIndex].slug);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-xs pt-20 px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-slate-200 dark:border-zinc-800 px-4 py-3">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools (e.g. jwt, json, base64, diff, regex, hash)..."
            className="w-full bg-transparent text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-zinc-400">
              No matching tools found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((tool, idx) => (
              <button
                key={tool.slug}
                type="button"
                onClick={() => navigate(tool.slug)}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                  idx === activeIndex
                    ? 'bg-indigo-600/10 text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800/60'
                }`}
              >
                <div className="min-w-0 pr-3">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm">{tool.shortName}</span>
                    <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400">
                      {tool.category}
                    </span>
                    {tool.privacySensitive && (
                      <span title="Sensitive Mode (no localStorage save)">
                        <ShieldAlert className="w-3.5 h-3.5 text-emerald-500" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                    {tool.tagline}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 shrink-0 opacity-60" />
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 px-4 py-2 text-[11px] text-slate-500 dark:text-zinc-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-300 dark:border-zinc-700 px-1.5 py-0.5 font-mono">↑↓</kbd>
              Navigate
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-300 dark:border-zinc-700 px-1.5 py-0.5 font-mono">↵</kbd>
              Open
            </span>
          </div>
          <span className="inline-flex items-center gap-1 font-mono">
            <Command className="w-3 h-3" />K
          </span>
        </div>
      </div>
    </div>
  );
}
