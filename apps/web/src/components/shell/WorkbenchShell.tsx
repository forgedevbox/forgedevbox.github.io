import React, { useEffect, useState } from 'react';
import {
  Archive,
  ArrowLeftRight,
  BookOpen,
  Braces,
  CalendarClock,
  CaseSensitive,
  Code2,
  Command,
  Database,
  FileText,
  Fingerprint,
  GitCompare,
  Hash,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Lock,
  Menu,
  Moon,
  Palette,
  QrCode,
  Regex,
  Search,
  ShieldCheck,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { ALL_TOOLS, TOOL_CATEGORIES } from '@/data/tools';
import {
  clearAllToolStates,
  hasAnySavedToolStates,
  STORAGE_CLEARED_EVENT,
  STORAGE_SAVED_EVENT,
} from '@/lib/toolStorage';
import { toolUrl, withBase } from '@/lib/url';
import CommandPalette from './CommandPalette';

interface WorkbenchShellProps {
  activeSlug?: string;
  baseUrl?: string;
  privacySensitive?: boolean;
  children: React.ReactNode;
}

function ToolIcon({ slug, className = 'w-4 h-4' }: { slug: string; className?: string }) {
  switch (slug) {
    case 'json-formatter':
      return <Braces className={className} />;
    case 'data-format-converter':
      return <ArrowLeftRight className={className} />;
    case 'json-to-code':
      return <Code2 className={className} />;
    case 'jwt-decoder':
      return <KeyRound className={className} />;
    case 'hash-generator':
      return <Hash className={className} />;
    case 'uuid-timestamp-converter':
      return <Fingerprint className={className} />;
    case 'markdown-previewer':
      return <FileText className={className} />;
    case 'text-diff-checker':
      return <GitCompare className={className} />;
    case 'regex-tester':
      return <Regex className={className} />;
    case 'case-string-utilities':
      return <CaseSensitive className={className} />;
    case 'sql-formatter':
      return <Database className={className} />;
    case 'base64-encoder-decoder':
      return <Lock className={className} />;
    case 'url-encoder-decoder':
      return <Link2 className={className} />;
    case 'gzip-brotli-compressor':
      return <Archive className={className} />;
    case 'cron-parser':
      return <CalendarClock className={className} />;
    case 'color-contrast-converter':
      return <Palette className={className} />;
    case 'image-compressor':
      return <ImageIcon className={className} />;
    case 'qr-code-generator':
      return <QrCode className={className} />;
    default:
      return <Braces className={className} />;
  }
}

export default function WorkbenchShell({
  activeSlug,
  baseUrl,
  privacySensitive = false,
  children,
}: WorkbenchShellProps) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState(true);
  const [hasSavedData, setHasSavedData] = useState(false);
  const [clearedNotice, setClearedNotice] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
    setHasSavedData(hasAnySavedToolStates());

    const syncSavedFlag = () => setHasSavedData(hasAnySavedToolStates());
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(STORAGE_SAVED_EVENT, syncSavedFlag);
    window.addEventListener(STORAGE_CLEARED_EVENT, syncSavedFlag);
    window.addEventListener('storage', syncSavedFlag);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(STORAGE_SAVED_EVENT, syncSavedFlag);
      window.removeEventListener(STORAGE_CLEARED_EVENT, syncSavedFlag);
      window.removeEventListener('storage', syncSavedFlag);
    };
  }, []);

  const handleClearSavedData = () => {
    clearAllToolStates();
    setHasSavedData(false);
    setClearedNotice(true);
    setTimeout(() => setClearedNotice(false), 2000);
  };

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle('dark', nextDark);
    try {
      localStorage.setItem('devforge-theme', nextDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  };

  const sidebarContent = (
    <nav aria-label="Developer tools navigation" className="space-y-5 p-4">
      {TOOL_CATEGORIES.map((category) => {
        const tools = ALL_TOOLS.filter((t) => t.category === category);
        return (
          <div key={category}>
            <div className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              {category}
            </div>
            <ul className="space-y-1">
              {tools.map((t) => {
                const active = t.slug === activeSlug;
                return (
                  <li key={t.slug}>
                    <a
                      href={toolUrl(t.slug, baseUrl)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                        active
                          ? 'bg-indigo-600/12 text-indigo-600 dark:text-indigo-400 font-medium border border-indigo-500/20'
                          : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800/70 hover:text-slate-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <ToolIcon slug={t.slug} className="w-4 h-4 shrink-0" />
                        <span className="truncate">{t.shortName}</span>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}

      <div className="pt-2 border-t border-slate-200 dark:border-zinc-800 space-y-1">
        <a
          href={withBase('guides/', baseUrl)}
          className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800/70 hover:text-slate-900 dark:hover:text-zinc-100"
        >
          <BookOpen className="w-4 h-4 shrink-0 text-indigo-500" />
          <span>Developer Guides</span>
        </a>

        <button
          type="button"
          onClick={handleClearSavedData}
          disabled={!hasSavedData && !clearedNotice}
          className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-slate-500 dark:text-zinc-400 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" />
          <span>{clearedNotice ? 'Saved data cleared!' : 'Clear saved inputs'}</span>
        </button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md">
        <div className="flex h-14 items-center justify-between px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle tools sidebar"
              className="lg:hidden rounded-lg p-1.5 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <a
              href={withBase('', baseUrl)}
              className="flex items-center gap-2 font-bold text-base tracking-tight text-slate-900 dark:text-zinc-100"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white font-mono text-xs">
                {'</>'}
              </span>
              <span>ForgeDevBox</span>
            </a>

            <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              100% Local · Zero Uploads
            </span>

            {privacySensitive && (
              <span className="hidden md:inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                Sensitive Mode (No Local Storage)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 px-3 py-1.5 text-xs text-slate-500 dark:text-zinc-400 hover:border-indigo-500/50 transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Search 18 tools...</span>
              <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded border border-slate-300 dark:border-zinc-700 px-1.5 py-0.5 font-mono text-[10px]">
                <Command className="w-2.5 h-2.5" />K
              </kbd>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle dark or light theme"
              className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60">
          <div className="sticky top-14 max-h-[calc(100vh-3.5rem)] overflow-y-auto">
            {sidebarContent}
          </div>
        </aside>

        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-40 lg:hidden bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          >
            <aside
              className="w-72 h-full bg-white dark:bg-zinc-950 border-r border-slate-200 dark:border-zinc-800 overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {sidebarContent}
            </aside>
          </div>
        )}

        <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
          {children}
        </main>
      </div>

      <footer className="border-t border-slate-200 dark:border-zinc-800 bg-white/50 dark:bg-zinc-950/50 py-5 px-4 text-xs text-slate-500 dark:text-zinc-500">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <p>
            ForgeDevBox — Open-source, offline-ready developer utilities powered by Rust &amp; WebAssembly.
          </p>
          <div className="flex items-center gap-4">
            <a href={withBase('', baseUrl)} className="hover:text-slate-900 dark:hover:text-zinc-200">
              All Tools
            </a>
            <a
              href={withBase('guides/', baseUrl)}
              className="hover:text-slate-900 dark:hover:text-zinc-200"
            >
              Guides
            </a>
            <a
              href={withBase('privacy/', baseUrl)}
              className="hover:text-slate-900 dark:hover:text-zinc-200"
            >
              Privacy &amp; Security
            </a>
          </div>
        </div>
      </footer>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        baseUrl={baseUrl}
      />
    </div>
  );
}
