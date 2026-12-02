import React, { Suspense, lazy, useEffect, useState } from 'react';
import WorkbenchShell from './WorkbenchShell';

const JsonFormatterTool = lazy(() => import('@/tools/JsonFormatterTool'));
const DataFormatConverterTool = lazy(() => import('@/tools/DataFormatConverterTool'));
const JsonToCodeTool = lazy(() => import('@/tools/JsonToCodeTool'));
const JwtDecoderTool = lazy(() => import('@/tools/JwtDecoderTool'));
const HashGeneratorTool = lazy(() => import('@/tools/HashGeneratorTool'));
const UuidTimestampTool = lazy(() => import('@/tools/UuidTimestampTool'));
const MarkdownPreviewerTool = lazy(() => import('@/tools/MarkdownPreviewerTool'));
const TextDiffTool = lazy(() => import('@/tools/TextDiffTool'));
const RegexTesterTool = lazy(() => import('@/tools/RegexTesterTool'));
const CaseStringUtilsTool = lazy(() => import('@/tools/CaseStringUtilsTool'));
const SqlFormatterTool = lazy(() => import('@/tools/SqlFormatterTool'));
const Base64Tool = lazy(() => import('@/tools/Base64Tool'));
const UrlParserTool = lazy(() => import('@/tools/UrlParserTool'));
const GzipBrotliTool = lazy(() => import('@/tools/GzipBrotliTool'));
const CronParserTool = lazy(() => import('@/tools/CronParserTool'));
const ColorContrastTool = lazy(() => import('@/tools/ColorContrastTool'));
const ImageCompressorTool = lazy(() => import('@/tools/ImageCompressorTool'));
const QrCodeGeneratorTool = lazy(() => import('@/tools/QrCodeGeneratorTool'));

function ToolFallback() {
  return (
    <div className="min-h-[480px] rounded-xl border border-slate-200 dark:border-zinc-800 bg-white/60 dark:bg-zinc-900/40 animate-pulse p-6">
      <div className="h-8 w-64 rounded bg-slate-200 dark:bg-zinc-800 mb-4" />
      <div className="h-96 w-full rounded bg-slate-100 dark:bg-zinc-900" />
    </div>
  );
}

function renderTool(slug: string) {
  switch (slug) {
    case 'json-formatter':
      return <JsonFormatterTool />;
    case 'data-format-converter':
      return <DataFormatConverterTool />;
    case 'json-to-code':
      return <JsonToCodeTool />;
    case 'jwt-decoder':
      return <JwtDecoderTool />;
    case 'hash-generator':
      return <HashGeneratorTool />;
    case 'uuid-timestamp-converter':
      return <UuidTimestampTool />;
    case 'markdown-previewer':
      return <MarkdownPreviewerTool />;
    case 'text-diff-checker':
      return <TextDiffTool />;
    case 'regex-tester':
      return <RegexTesterTool />;
    case 'case-string-utilities':
      return <CaseStringUtilsTool />;
    case 'sql-formatter':
      return <SqlFormatterTool />;
    case 'base64-encoder-decoder':
      return <Base64Tool />;
    case 'url-encoder-decoder':
      return <UrlParserTool />;
    case 'gzip-brotli-compressor':
      return <GzipBrotliTool />;
    case 'cron-parser':
      return <CronParserTool />;
    case 'color-contrast-converter':
      return <ColorContrastTool />;
    case 'image-compressor':
      return <ImageCompressorTool />;
    case 'qr-code-generator':
      return <QrCodeGeneratorTool />;
    default:
      return <div>Tool not found: {slug}</div>;
  }
}

export default function ToolWorkbenchIsland({
  slug,
  baseUrl,
  privacySensitive,
  header,
  children,
}: {
  slug: string;
  baseUrl: string;
  privacySensitive: boolean;
  header?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <WorkbenchShell
      activeSlug={slug}
      baseUrl={baseUrl}
      privacySensitive={privacySensitive}
    >
      {header}
      {mounted ? (
        <Suspense fallback={<ToolFallback />}>{renderTool(slug)}</Suspense>
      ) : (
        <ToolFallback />
      )}
      {children}
    </WorkbenchShell>
  );
}
