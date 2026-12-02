import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Mail,
  QrCode as QrCodeIcon,
  RotateCcw,
  Send,
  ShieldCheck,
  Type,
  UserSquare2,
  Wifi,
} from 'lucide-react';
import { getToolBySlug } from '@/data/tools';
import { consumeHandoff, handoffToTool } from '@/lib/handoff';
import {
  buildEmailPayload,
  buildVCardPayload,
  buildWifiPayload,
  isDarkHexColor,
  renderQrToPngBlob,
  svgToDataUri,
  type EmailConfig,
  type QrEcLevel,
  type QrPresetMode,
  type VCardConfig,
  type WifiConfig,
} from '@/lib/qrHelpers';
import { usePersistentToolState } from '@/lib/toolStorage';
import { callUtilsWorker } from '@/wasm/client';
import type { QrCodeResult, ToolError } from '@/wasm/types';

type QrPersistentState = {
  mode: QrPresetMode;
  rawText: string;
  wifi: WifiConfig;
  vcard: VCardConfig;
  emailCfg: EmailConfig;
  ecLevel: QrEcLevel;
  quietZone: number;
  pixelSize: number;
  fgColor: string;
  bgColor: string;
  transparentBg: boolean;
};

const EC_LABELS: Record<QrEcLevel, string> = {
  L: 'L (7%)',
  M: 'M (15%)',
  Q: 'Q (25%)',
  H: 'H (30%)',
};

const MODE_TABS: Array<{ id: QrPresetMode; label: string; Icon: typeof Type }> = [
  { id: 'raw', label: 'URL / Text', Icon: Type },
  { id: 'wifi', label: 'Wi-Fi', Icon: Wifi },
  { id: 'vcard', label: 'vCard', Icon: UserSquare2 },
  { id: 'email', label: 'Email', Icon: Mail },
];

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function QrCodeGeneratorTool() {
  const tool = getToolBySlug('qr-code-generator')!;
  const defaults = useMemo<QrPersistentState>(
    () => ({
      mode: 'raw',
      rawText: tool.sampleInput,
      wifi: {
        ssid: 'ForgeDevBox-Lab',
        password: 'offline-wasm-password',
        encryption: 'WPA',
        hidden: false,
      },
      vcard: {
        fullName: 'Ada Lovelace',
        org: 'ForgeDevBox',
        title: 'Systems Engineer',
        phone: '+1-555-0142',
        email: 'ada@example.com',
        url: 'https://forgedevbox.github.io/',
      },
      emailCfg: {
        to: 'security@example.com',
        subject: 'Offline QR Handoff',
        body: 'Generated 100% locally via Rust WASM.',
      },
      ecLevel: 'M',
      quietZone: 4,
      pixelSize: 512,
      fgColor: '#0f172a',
      bgColor: '#ffffff',
      transparentBg: false,
    }),
    [tool.sampleInput]
  );

  const { state, patch, reset } = usePersistentToolState<QrPersistentState>(
    'qr-code-generator',
    defaults
  );
  const {
    mode,
    rawText,
    wifi,
    vcard,
    emailCfg,
    ecLevel,
    quietZone,
    pixelSize,
    fgColor,
    bgColor,
    transparentBg,
  } = state;

  const [result, setResult] = useState<QrCodeResult | null>(null);
  const [error, setError] = useState<ToolError | null>(null);
  const [copiedAction, setCopiedAction] = useState<'svg' | 'png' | 'uri' | null>(null);

  useEffect(() => {
    const handed = consumeHandoff('qr-code-generator');
    if (handed !== null) {
      patch({ mode: 'raw', rawText: handed });
    }
  }, [patch]);

  const effectivePayload = useMemo(() => {
    switch (mode) {
      case 'wifi':
        return buildWifiPayload(wifi);
      case 'vcard':
        return buildVCardPayload(vcard);
      case 'email':
        return buildEmailPayload(emailCfg);
      default:
        return rawText;
    }
  }, [mode, rawText, wifi, vcard, emailCfg]);

  useEffect(() => {
    let cancelled = false;
    callUtilsWorker<QrCodeResult>('qr_generate', {
      input: effectivePayload,
      ecLevel,
      quietZone,
      minSizePx: pixelSize,
      fgColor,
      bgColor: transparentBg ? 'transparent' : bgColor,
    })
      .then((res) => {
        if (!cancelled) {
          setResult(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setResult(null);
          setError(err as ToolError);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [effectivePayload, ecLevel, quietZone, pixelSize, fgColor, bgColor, transparentBg]);

  const svgDataUri = useMemo(() => (result ? svgToDataUri(result.svg) : null), [result]);

  const markCopied = (kind: 'svg' | 'png' | 'uri') => {
    setCopiedAction(kind);
    setTimeout(() => setCopiedAction((curr) => (curr === kind ? null : curr)), 1600);
  };

  const handleCopySvg = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result.svg);
    markCopied('svg');
  };

  const handleDownloadSvg = () => {
    if (!result) return;
    triggerDownload(new Blob([result.svg], { type: 'image/svg+xml;charset=utf-8' }), 'qrcode.svg');
  };

  const generatePng = async (): Promise<Blob | null> => {
    if (!result) return null;
    return renderQrToPngBlob({
      modules: result.modules,
      moduleCount: result.module_count,
      quietZone: result.quiet_zone,
      pixelSize,
      fgColor,
      bgColor: transparentBg ? 'transparent' : bgColor,
    });
  };

  const handleDownloadPng = async () => {
    const blob = await generatePng();
    if (blob) triggerDownload(blob, `qrcode-${pixelSize}px.png`);
  };

  const handleCopyPng = async () => {
    const blob = await generatePng();
    if (!blob || typeof ClipboardItem === 'undefined') return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      markCopied('png');
    } catch {
      // Fallback: ignore if browser denies binary image clipboard
    }
  };

  const handleCopyDataUri = async () => {
    if (!svgDataUri) return;
    await navigator.clipboard.writeText(svgDataUri);
    markCopied('uri');
  };

  const handleSendToBase64 = () => {
    if (!svgDataUri) return;
    handoffToTool('base64-encoder-decoder', svgDataUri);
  };

  return (
    <div className="space-y-4">
      {/* Mode Selector + Quick Actions Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="QR payload type">
          {MODE_TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              onClick={() => patch({ mode: id })}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                mode === id
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'border border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
        </div>
      </div>

      {/* Main Split: Left Config & Payload, Right Crisp QR Preview & Exports */}
      <div className="grid gap-4 lg:grid-cols-12 items-start">
        {/* Left Column: Payload & Styling Controls */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-3">
            {mode === 'raw' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="qr-raw-input"
                    className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400"
                  >
                    URL, Text, Token, or Arbitrary Payload
                  </label>
                  <button
                    type="button"
                    onClick={() => patch({ rawText: tool.sampleInput })}
                    className="text-xs text-indigo-500 hover:underline cursor-pointer"
                  >
                    Load Sample URL
                  </button>
                </div>
                <textarea
                  id="qr-raw-input"
                  value={rawText}
                  onChange={(e) => patch({ rawText: e.target.value })}
                  rows={5}
                  placeholder="https://example.com/auth?code=..."
                  className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 p-3 font-mono text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}

            {mode === 'wifi' && (
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Wi-Fi Network Credentials
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="wifi-ssid" className="block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1">
                      Network Name (SSID)
                    </label>
                    <input
                      id="wifi-ssid"
                      type="text"
                      value={wifi.ssid}
                      onChange={(e) => patch({ wifi: { ...wifi, ssid: e.target.value } })}
                      className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="wifi-enc" className="block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1">
                      Security
                    </label>
                    <select
                      id="wifi-enc"
                      value={wifi.encryption}
                      onChange={(e) =>
                        patch({
                          wifi: { ...wifi, encryption: e.target.value as WifiConfig['encryption'] },
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs"
                    >
                      <option value="WPA">WPA / WPA2 / WPA3</option>
                      <option value="WEP">WEP</option>
                      <option value="nopass">Open (No Password)</option>
                    </select>
                  </div>
                </div>
                {wifi.encryption !== 'nopass' && (
                  <div>
                    <label htmlFor="wifi-pass" className="block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1">
                      Password
                    </label>
                    <input
                      id="wifi-pass"
                      type="text"
                      value={wifi.password}
                      onChange={(e) => patch({ wifi: { ...wifi, password: e.target.value } })}
                      className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                )}
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wifi.hidden}
                    onChange={(e) => patch({ wifi: { ...wifi, hidden: e.target.checked } })}
                    className="rounded border-slate-300 accent-indigo-600"
                  />
                  Hidden network SSID
                </label>
              </div>
            )}

            {mode === 'vcard' && (
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Contact vCard 3.0
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="vcard-fn" className="block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1">
                      Full Name
                    </label>
                    <input
                      id="vcard-fn"
                      type="text"
                      value={vcard.fullName}
                      onChange={(e) => patch({ vcard: { ...vcard, fullName: e.target.value } })}
                      className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="vcard-org" className="block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1">
                      Organization
                    </label>
                    <input
                      id="vcard-org"
                      type="text"
                      value={vcard.org}
                      onChange={(e) => patch({ vcard: { ...vcard, org: e.target.value } })}
                      className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="vcard-phone" className="block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1">
                      Phone
                    </label>
                    <input
                      id="vcard-phone"
                      type="text"
                      value={vcard.phone}
                      onChange={(e) => patch({ vcard: { ...vcard, phone: e.target.value } })}
                      className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="vcard-email" className="block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1">
                      Email
                    </label>
                    <input
                      id="vcard-email"
                      type="email"
                      value={vcard.email}
                      onChange={(e) => patch({ vcard: { ...vcard, email: e.target.value } })}
                      className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="vcard-url" className="block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1">
                    Website URL
                  </label>
                  <input
                    id="vcard-url"
                    type="url"
                    value={vcard.url}
                    onChange={(e) => patch({ vcard: { ...vcard, url: e.target.value } })}
                    className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>
            )}

            {mode === 'email' && (
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Mailto Email QR
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="mail-to" className="block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1">
                      Recipient
                    </label>
                    <input
                      id="mail-to"
                      type="email"
                      value={emailCfg.to}
                      onChange={(e) => patch({ emailCfg: { ...emailCfg, to: e.target.value } })}
                      className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="mail-sub" className="block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1">
                      Subject
                    </label>
                    <input
                      id="mail-sub"
                      type="text"
                      value={emailCfg.subject}
                      onChange={(e) => patch({ emailCfg: { ...emailCfg, subject: e.target.value } })}
                      className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="mail-body" className="block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1">
                    Body
                  </label>
                  <textarea
                    id="mail-body"
                    rows={3}
                    value={emailCfg.body}
                    onChange={(e) => patch({ emailCfg: { ...emailCfg, body: e.target.value } })}
                    className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}

            {mode !== 'raw' && (
              <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  Encoded Payload Preview
                </span>
                <pre className="rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 p-2.5 font-mono text-[11px] text-slate-600 dark:text-zinc-300 overflow-x-auto whitespace-pre-wrap break-all">
                  {effectivePayload}
                </pre>
              </div>
            )}
          </div>

          {/* Encoding & Style Parameters */}
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-300">
                  Error Correction Level
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['L', 'M', 'Q', 'H'] as QrEcLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => patch({ ecLevel: lvl })}
                      className={`rounded-lg py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                        ecLevel === lvl
                          ? 'bg-indigo-600 text-white'
                          : 'border border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {EC_LABELS[lvl]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="qr-export-size"
                    className="block text-xs font-semibold text-slate-600 dark:text-zinc-300"
                  >
                    Export Size
                  </label>
                  <select
                    id="qr-export-size"
                    value={pixelSize}
                    onChange={(e) => patch({ pixelSize: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
                  >
                    <option value={256}>256 × 256 px</option>
                    <option value={512}>512 × 512 px</option>
                    <option value={1024}>1024 × 1024 px</option>
                    <option value={2048}>2048 × 2048 px</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="qr-quiet-zone"
                    className="block text-xs font-semibold text-slate-600 dark:text-zinc-300"
                  >
                    Margin ({quietZone} mod)
                  </label>
                  <input
                    id="qr-quiet-zone"
                    type="range"
                    min={0}
                    max={8}
                    step={1}
                    value={quietZone}
                    onChange={(e) => patch({ quietZone: Number(e.target.value) })}
                    className="w-full accent-indigo-600 cursor-pointer mt-2"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100 dark:border-zinc-800">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-300">
                <input
                  type="color"
                  aria-label="Foreground color"
                  value={fgColor}
                  onChange={(e) => patch({ fgColor: e.target.value })}
                  className="h-8 w-10 rounded border border-slate-200 dark:border-zinc-700 bg-transparent cursor-pointer"
                />
                <span>Foreground</span>
                <span className="font-mono text-[11px] text-slate-400">{fgColor}</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-300">
                <input
                  type="color"
                  aria-label="Background color"
                  value={bgColor}
                  disabled={transparentBg}
                  onChange={(e) => patch({ bgColor: e.target.value })}
                  className="h-8 w-10 rounded border border-slate-200 dark:border-zinc-700 bg-transparent cursor-pointer disabled:opacity-40"
                />
                <span>Background</span>
                <span className="font-mono text-[11px] text-slate-400">
                  {transparentBg ? 'transparent' : bgColor}
                </span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer ml-auto">
                <input
                  type="checkbox"
                  checked={transparentBg}
                  onChange={(e) => patch({ transparentBg: e.target.checked })}
                  className="rounded border-slate-300 accent-indigo-600"
                />
                Transparent BG
              </label>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-mono font-semibold mr-1.5">{error.code}:</span>
                <span>{error.message}</span>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Live QR Preview + Exports */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 space-y-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-zinc-200">
              <QrCodeIcon className="w-4 h-4 text-indigo-500" />
              Live Preview
            </span>
            {result && (
              <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                V{result.version} · {result.module_count}×{result.module_count} · EC {result.ec_level} · {result.byte_length} B
              </span>
            )}
          </div>

          <div
            data-testid="qr-preview-frame"
            className="flex items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-800 p-6 min-h-[280px]"
            style={
              transparentBg
                ? (() => {
                    const useLightBackdrop = isDarkHexColor(fgColor);
                    const tileColor = useLightBackdrop
                      ? 'rgba(148, 163, 184, 0.25)'
                      : 'rgba(148, 163, 184, 0.18)';
                    return {
                      backgroundColor: useLightBackdrop ? '#f8fafc' : '#09090b',
                      backgroundImage: `linear-gradient(45deg, ${tileColor} 25%, transparent 25%), linear-gradient(-45deg, ${tileColor} 25%, transparent 25%), linear-gradient(45deg, transparent 75%, ${tileColor} 75%), linear-gradient(-45deg, transparent 75%, ${tileColor} 75%)`,
                      backgroundSize: '16px 16px',
                      backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                    };
                  })()
                : undefined
            }
          >
            {svgDataUri ? (
              <img
                src={svgDataUri}
                alt="Generated QR code"
                className="w-60 h-60 sm:w-64 sm:h-64 object-contain rounded-lg shadow-xs"
              />
            ) : (
              <div className="text-xs text-slate-400 dark:text-zinc-500 text-center">
                Enter content on the left to generate a QR code.
              </div>
            )}
          </div>

          {/* Download & Clipboard Buttons */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!result}
              onClick={handleDownloadSvg}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 px-3 py-2 text-xs font-medium text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download SVG
            </button>
            <button
              type="button"
              disabled={!result}
              onClick={handleDownloadPng}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-zinc-100 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-40 px-3 py-2 text-xs font-medium text-white dark:text-zinc-950 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download PNG ({pixelSize}px)
            </button>

            <button
              type="button"
              disabled={!result}
              onClick={handleCopySvg}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-40 px-3 py-1.5 text-xs text-slate-700 dark:text-zinc-200 cursor-pointer"
            >
              {copiedAction === 'svg' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedAction === 'svg' ? 'SVG Copied' : 'Copy SVG'}
            </button>
            <button
              type="button"
              disabled={!result}
              onClick={handleCopyPng}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-40 px-3 py-1.5 text-xs text-slate-700 dark:text-zinc-200 cursor-pointer"
            >
              {copiedAction === 'png' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedAction === 'png' ? 'PNG Copied' : 'Copy PNG'}
            </button>

            <button
              type="button"
              disabled={!svgDataUri}
              onClick={handleCopyDataUri}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-40 px-3 py-1.5 text-xs text-slate-700 dark:text-zinc-200 cursor-pointer"
            >
              {copiedAction === 'uri' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedAction === 'uri' ? 'URI Copied' : 'Copy Data URI'}
            </button>
            <button
              type="button"
              disabled={!svgDataUri}
              onClick={handleSendToBase64}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-40 px-3 py-1.5 text-xs text-slate-700 dark:text-zinc-200 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-indigo-500" />
              Base64 →
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            Encoded locally by the Rust `qrcode` WASM engine · Zero telemetry or server calls.
          </div>
        </div>
      </div>
    </div>
  );
}
