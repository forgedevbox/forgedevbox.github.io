import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { handoffToTool } from '@/lib/handoff';
import {
  blobToDataUri,
  compressImageBlob,
  createSamplePngFile,
  FORMAT_MIME_MAP,
  formatBytes,
  outputFilename,
  type CompressedImageResult,
  type ImageCompressOptions,
  type OutputImageFormat,
  type ResizeMode,
} from '@/lib/imageCompressor';
import { usePersistentToolState } from '@/lib/toolStorage';

interface ImageEntry {
  id: string;
  file: File;
  originalUrl: string;
  compressedUrl: string | null;
  result: CompressedImageResult | null;
  error: string | null;
  processing: boolean;
}

type PersistedImageState = ImageCompressOptions & {
  previewMode: 'split' | 'compressed';
};

const CHECKERBOARD_STYLE = {
  backgroundImage:
    'linear-gradient(45deg, rgba(148,163,184,0.16) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.16) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.16) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.16) 75%)',
  backgroundSize: '16px 16px',
  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
};

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ImageCompressorTool() {
  const { state, hydrated, patch } = usePersistentToolState<PersistedImageState>(
    'image-compressor',
    {
      format: 'webp',
      quality: 82,
      resizeMode: 'original',
      maxWidth: 1920,
      maxHeight: 1080,
      scalePercent: 100,
      jpegBackground: '#ffffff',
      previewMode: 'split',
    }
  );

  const {
    format,
    quality,
    resizeMode,
    maxWidth,
    maxHeight,
    scalePercent,
    jpegBackground,
    previewMode,
  } = state;

  const [entries, setEntries] = useState<ImageEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const entriesRef = useRef<ImageEntry[]>(entries);
  entriesRef.current = entries;

  const sampleLoadedRef = useRef(false);
  const runSeqRef = useRef(0);

  const revokeEntryUrls = (entry: ImageEntry) => {
    URL.revokeObjectURL(entry.originalUrl);
    if (entry.compressedUrl) URL.revokeObjectURL(entry.compressedUrl);
  };

  useEffect(() => {
    return () => {
      for (const entry of entriesRef.current) {
        revokeEntryUrls(entry);
      }
    };
  }, []);

  const addFiles = useCallback((files: FileList | File[], replaceExisting = false) => {
    const incoming = Array.from(files).filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|avif|bmp)$/i.test(f.name)
    );
    if (incoming.length === 0) return;

    const created: ImageEntry[] = incoming.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      originalUrl: URL.createObjectURL(file),
      compressedUrl: null,
      result: null,
      error: null,
      processing: true,
    }));

    setEntries((prev) => {
      if (replaceExisting) {
        for (const old of prev) revokeEntryUrls(old);
        return created;
      }
      // Replace auto-generated sample when user drops their own files
      const onlySample = prev.length === 1 && prev[0].file.name === 'forgedevbox-sample.png';
      if (onlySample) {
        for (const old of prev) revokeEntryUrls(old);
        return created;
      }
      return [...prev, ...created];
    });
    setSelectedId(created[0].id);
  }, []);

  const loadSample = useCallback(async () => {
    try {
      const sample = await createSamplePngFile();
      addFiles([sample], true);
    } catch {
      // ignore if canvas unavailable
    }
  }, [addFiles]);

  useEffect(() => {
    if (!hydrated || sampleLoadedRef.current) return;
    sampleLoadedRef.current = true;
    if (entriesRef.current.length === 0) {
      loadSample();
    }
  }, [hydrated, loadSample]);

  // Re-compress whenever input files or options change
  const filesSignature = entries.map((e) => e.id).join(',');
  useEffect(() => {
    if (!hydrated || entriesRef.current.length === 0) return;
    const seq = ++runSeqRef.current;

    const options: ImageCompressOptions = {
      format,
      quality,
      resizeMode,
      maxWidth,
      maxHeight,
      scalePercent,
      jpegBackground,
    };

    const timer = setTimeout(async () => {
      const snapshot = entriesRef.current;
      for (const item of snapshot) {
        if (seq !== runSeqRef.current) return;
        try {
          const result = await compressImageBlob(item.file, options);
          if (seq !== runSeqRef.current) return;
          const compressedUrl = URL.createObjectURL(result.blob);
          setEntries((prev) =>
            prev.map((e) => {
              if (e.id !== item.id) return e;
              if (e.compressedUrl) URL.revokeObjectURL(e.compressedUrl);
              return {
                ...e,
                compressedUrl,
                result,
                error: null,
                processing: false,
              };
            })
          );
        } catch (err) {
          if (seq !== runSeqRef.current) return;
          setEntries((prev) =>
            prev.map((e) =>
              e.id === item.id
                ? {
                    ...e,
                    error: err instanceof Error ? err.message : 'Failed to process image.',
                    processing: false,
                  }
                : e
            )
          );
        }
      }
    }, 60);

    return () => clearTimeout(timer);
  }, [
    hydrated,
    filesSignature,
    format,
    quality,
    resizeMode,
    maxWidth,
    maxHeight,
    scalePercent,
    jpegBackground,
  ]);

  const removeEntry = (id: string) => {
    setEntries((prev) => {
      const target = prev.find((e) => e.id === id);
      if (target) revokeEntryUrls(target);
      const next = prev.filter((e) => e.id !== id);
      if (selectedId === id) {
        setSelectedId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const clearAll = () => {
    for (const entry of entriesRef.current) {
      revokeEntryUrls(entry);
    }
    setEntries([]);
    setSelectedId(null);
  };

  const handleCopyDataUri = async (entry: ImageEntry) => {
    if (!entry.result) return;
    try {
      const uri = await blobToDataUri(entry.result.blob);
      await navigator.clipboard.writeText(uri);
      setCopiedId(entry.id);
      setTimeout(() => setCopiedId((curr) => (curr === entry.id ? null : curr)), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSendToBase64 = async (entry: ImageEntry) => {
    if (!entry.result) return;
    const uri = await blobToDataUri(entry.result.blob);
    handoffToTool('base64-encoder-decoder', uri);
  };

  const downloadAll = () => {
    for (const entry of entries) {
      if (entry.result) {
        triggerBlobDownload(entry.result.blob, outputFilename(entry.file.name, format));
      }
    }
  };

  const totalOriginal = entries.reduce((sum, e) => sum + e.file.size, 0);
  const totalCompressed = entries.reduce(
    (sum, e) => sum + (e.result ? e.result.compressedBytes : e.file.size),
    0
  );
  const totalSavedPct =
    totalOriginal > 0
      ? Number((((totalOriginal - totalCompressed) / totalOriginal) * 100).toFixed(1))
      : 0;

  const activeEntry = entries.find((e) => e.id === selectedId) ?? entries[0] ?? null;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-zinc-700 p-0.5 bg-slate-100 dark:bg-zinc-950">
            {(['webp', 'jpeg', 'png'] as OutputImageFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => patch({ format: fmt })}
                className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                  format === fmt
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                {FORMAT_MIME_MAP[fmt].label}
              </button>
            ))}
          </div>

          {format !== 'png' ? (
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300">
              <span className="font-medium">Quality</span>
              <input
                type="range"
                min={10}
                max={100}
                value={quality}
                aria-label="Compression quality"
                onChange={(e) => patch({ quality: Number(e.target.value) })}
                className="w-24 accent-indigo-600 cursor-pointer"
              />
              <span className="w-9 font-mono text-right text-indigo-600 dark:text-indigo-400">
                {quality}%
              </span>
            </label>
          ) : (
            <span className="rounded-md bg-slate-100 dark:bg-zinc-800 px-2 py-1 text-[11px] font-mono text-slate-500 dark:text-zinc-400">
              Lossless PNG
            </span>
          )}

          {format === 'jpeg' && (
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-300">
              <span>Alpha BG</span>
              <input
                type="color"
                value={jpegBackground}
                aria-label="JPEG background fill color"
                onChange={(e) => patch({ jpegBackground: e.target.value })}
                className="h-7 w-8 rounded border border-slate-200 dark:border-zinc-700 bg-transparent cursor-pointer"
              />
            </label>
          )}

          <select
            aria-label="Resize mode"
            value={resizeMode}
            onChange={(e) => patch({ resizeMode: e.target.value as ResizeMode })}
            className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
          >
            <option value="original">Original Size</option>
            <option value="max-dimension">Max Width / Height</option>
            <option value="percentage">Scale %</option>
          </select>

          {resizeMode === 'max-dimension' && (
            <div className="inline-flex items-center gap-1.5 text-xs">
              <input
                type="number"
                min={16}
                max={16384}
                value={maxWidth}
                aria-label="Maximum width in pixels"
                onChange={(e) => patch({ maxWidth: Math.max(16, Number(e.target.value) || 1920) })}
                className="w-20 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2 py-1 font-mono text-xs"
              />
              <span className="text-slate-400">×</span>
              <input
                type="number"
                min={16}
                max={16384}
                value={maxHeight}
                aria-label="Maximum height in pixels"
                onChange={(e) => patch({ maxHeight: Math.max(16, Number(e.target.value) || 1080) })}
                className="w-20 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2 py-1 font-mono text-xs"
              />
              <span className="text-slate-400">px</span>
            </div>
          )}

          {resizeMode === 'percentage' && (
            <div className="inline-flex items-center gap-1 text-xs">
              <input
                type="number"
                min={5}
                max={200}
                value={scalePercent}
                aria-label="Scale percentage"
                onChange={(e) =>
                  patch({ scalePercent: Math.min(200, Math.max(5, Number(e.target.value) || 100)) })
                }
                className="w-16 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2 py-1 font-mono text-xs"
              />
              <span className="text-slate-400">%</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadSample}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
            Sample
          </button>

          {entries.length > 0 && (
            <>
              <button
                type="button"
                onClick={downloadAll}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {entries.length > 1 ? `Download All (${entries.length})` : 'Download'}
              </button>
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-zinc-300 hover:text-rose-500 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            </>
          )}
        </div>
      </div>

      {/* Dropzone */}
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (e.dataTransfer.files?.length) {
            addFiles(e.dataTransfer.files);
          }
        }}
        className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
          dragActive
            ? 'border-indigo-500 bg-indigo-500/10'
            : 'border-slate-300 dark:border-zinc-700 hover:border-indigo-500 bg-slate-50/70 dark:bg-zinc-900/40'
        }`}
      >
        <Upload className="w-6 h-6 text-indigo-500 mb-2" />
        <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-zinc-200">
          Drop PNG, JPEG, WebP, SVG, GIF, or AVIF images here — or click to browse (batch supported)
        </span>
        <span className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          Processed locally via browser Canvas · EXIF &amp; GPS metadata stripped automatically
        </span>
        <input
          type="file"
          multiple
          accept="image/*"
          onChange={(e) => {
            if (e.target.files?.length) addFiles(e.target.files);
            e.target.value = '';
          }}
          className="sr-only"
        />
      </label>

      {/* Summary Bar */}
      {entries.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-emerald-700 dark:text-emerald-300 font-medium">
            <span className="inline-flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4" />
              {entries.length} image{entries.length === 1 ? '' : 's'} · EXIF Stripped
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
            <span>
              Total: {formatBytes(totalOriginal)} → {formatBytes(totalCompressed)}
            </span>
            <span className="font-semibold">
              {totalSavedPct >= 0
                ? `${totalSavedPct}% smaller`
                : `${Math.abs(totalSavedPct)}% larger`}
            </span>
          </div>
        </div>
      )}

      {/* Batch Queue List */}
      {entries.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 divide-y divide-slate-100 dark:divide-zinc-800">
          {entries.map((entry) => {
            const isSelected = activeEntry?.id === entry.id;
            const outName = outputFilename(entry.file.name, format);
            return (
              <div
                key={entry.id}
                onClick={() => setSelectedId(entry.id)}
                className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 cursor-pointer transition-colors ${
                  isSelected ? 'bg-indigo-500/8' : 'hover:bg-slate-50 dark:hover:bg-zinc-800/40'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={entry.compressedUrl ?? entry.originalUrl}
                    alt={entry.file.name}
                    className="h-11 w-11 rounded-lg border border-slate-200 dark:border-zinc-700 object-cover shrink-0 bg-slate-100 dark:bg-zinc-950"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-900 dark:text-zinc-100">
                      {entry.file.name} → <span className="text-indigo-500">{outName}</span>
                    </div>
                    {entry.error ? (
                      <div className="text-xs text-rose-500 mt-0.5">{entry.error}</div>
                    ) : entry.result ? (
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                        <span>
                          {entry.result.srcWidth}×{entry.result.srcHeight} → {entry.result.width}×
                          {entry.result.height}
                        </span>
                        <span>·</span>
                        <span>
                          {formatBytes(entry.result.originalBytes)} →{' '}
                          {formatBytes(entry.result.compressedBytes)}
                        </span>
                        <span
                          className={
                            entry.result.savedPercent >= 0
                              ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                              : 'text-amber-600 dark:text-amber-400 font-semibold'
                          }
                        >
                          ({entry.result.savedPercent >= 0 ? '-' : '+'}
                          {Math.abs(entry.result.savedPercent)}%)
                        </span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400 mt-0.5">Compressing...</div>
                    )}
                  </div>
                </div>

                <div
                  className="flex flex-wrap items-center gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    disabled={!entry.result}
                    onClick={() => handleCopyDataUri(entry)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                  >
                    {copiedId === entry.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Data URI
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={!entry.result}
                    onClick={() => handleSendToBase64(entry)}
                    title="Send Data URI to Base64 tool"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                  >
                    <span>Base64</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>

                  <button
                    type="button"
                    disabled={!entry.result}
                    onClick={() =>
                      entry.result && triggerBlobDownload(entry.result.blob, outName)
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Save
                  </button>

                  <button
                    type="button"
                    onClick={() => removeEntry(entry.id)}
                    aria-label={`Remove ${entry.file.name}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Visual Comparison Preview */}
      {activeEntry && (
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Visual Preview — {activeEntry.file.name}
            </span>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-zinc-700 p-0.5 bg-slate-100 dark:bg-zinc-950">
              <button
                type="button"
                onClick={() => patch({ previewMode: 'split' })}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  previewMode === 'split'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                Side-by-Side
              </button>
              <button
                type="button"
                onClick={() => patch({ previewMode: 'compressed' })}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  previewMode === 'compressed'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                Compressed Only
              </button>
            </div>
          </div>

          <div
            className={`grid gap-4 ${previewMode === 'split' ? 'lg:grid-cols-2' : 'grid-cols-1'}`}
          >
            {previewMode === 'split' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
                  <span>Original</span>
                  <span className="font-mono">
                    {activeEntry.result
                      ? `${activeEntry.result.srcWidth}×${activeEntry.result.srcHeight} · `
                      : ''}
                    {formatBytes(activeEntry.file.size)}
                  </span>
                </div>
                <div
                  style={CHECKERBOARD_STYLE}
                  className="flex items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-800 p-3 min-h-[240px] max-h-[420px] overflow-hidden"
                >
                  <img
                    src={activeEntry.originalUrl}
                    alt={`Original ${activeEntry.file.name}`}
                    className="max-h-[380px] max-w-full object-contain rounded"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
                <span>
                  Compressed ({FORMAT_MIME_MAP[format].label}
                  {format !== 'png' ? ` · ${quality}%` : ''})
                </span>
                <span className="font-mono">
                  {activeEntry.result
                    ? `${activeEntry.result.width}×${activeEntry.result.height} · ${formatBytes(
                        activeEntry.result.compressedBytes
                      )}`
                    : 'Processing...'}
                </span>
              </div>
              <div
                style={CHECKERBOARD_STYLE}
                className="flex items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-800 p-3 min-h-[240px] max-h-[420px] overflow-hidden"
              >
                {activeEntry.compressedUrl ? (
                  <img
                    src={activeEntry.compressedUrl}
                    alt={`Compressed ${activeEntry.file.name}`}
                    className="max-h-[380px] max-w-full object-contain rounded"
                  />
                ) : (
                  <span className="text-xs text-slate-400">Encoding preview...</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
