export type QrEcLevel = 'L' | 'M' | 'Q' | 'H';
export type QrPresetMode = 'raw' | 'wifi' | 'vcard' | 'email';

export interface WifiConfig {
  ssid: string;
  password: string;
  encryption: 'WPA' | 'WEP' | 'nopass';
  hidden: boolean;
}

export interface VCardConfig {
  fullName: string;
  org: string;
  title: string;
  phone: string;
  email: string;
  url: string;
}

export interface EmailConfig {
  to: string;
  subject: string;
  body: string;
}

export function escapeWifiField(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

export function buildWifiPayload(cfg: WifiConfig): string {
  const ssid = escapeWifiField(cfg.ssid.trim());
  const enc = cfg.encryption;
  const pass = enc === 'nopass' ? '' : escapeWifiField(cfg.password);
  const parts = [`T:${enc}`, `S:${ssid}`];
  if (pass) {
    parts.push(`P:${pass}`);
  }
  if (cfg.hidden) {
    parts.push('H:true');
  }
  return `WIFI:${parts.join(';')};;`;
}

export function buildVCardPayload(cfg: VCardConfig): string {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
  const fn = cfg.fullName.trim();
  if (fn) {
    lines.push(`FN:${fn}`);
  }
  if (cfg.org.trim()) lines.push(`ORG:${cfg.org.trim()}`);
  if (cfg.title.trim()) lines.push(`TITLE:${cfg.title.trim()}`);
  if (cfg.phone.trim()) lines.push(`TEL;TYPE=CELL:${cfg.phone.trim()}`);
  if (cfg.email.trim()) lines.push(`EMAIL:${cfg.email.trim()}`);
  if (cfg.url.trim()) lines.push(`URL:${cfg.url.trim()}`);
  lines.push('END:VCARD');
  return lines.join('\n');
}

export function buildEmailPayload(cfg: EmailConfig): string {
  const params = new URLSearchParams();
  if (cfg.subject.trim()) params.set('subject', cfg.subject.trim());
  if (cfg.body.trim()) params.set('body', cfg.body.trim());
  const qs = params.toString().replace(/\+/g, '%20');
  const to = encodeURIComponent(cfg.to.trim());
  return qs ? `mailto:${to}?${qs}` : `mailto:${to}`;
}

export function svgToDataUri(svg: string): string {
  const bytes = new TextEncoder().encode(svg);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

/**
 * Returns true when a hex color (#RGB or #RRGGBB) has dark perceived luminance,
 * so transparent-background previews stay legible against a light checkerboard.
 */
export function isDarkHexColor(hex: string): boolean {
  const clean = hex.trim().replace(/^#/, '');
  let r = 0;
  let g = 0;
  let b = 0;
  if (clean.length === 3 || clean.length === 4) {
    r = parseInt(clean[0] + clean[0], 16);
    g = parseInt(clean[1] + clean[1], 16);
    b = parseInt(clean[2] + clean[2], 16);
  } else if (clean.length === 6 || clean.length === 8) {
    r = parseInt(clean.slice(0, 2), 16);
    g = parseInt(clean.slice(2, 4), 16);
    b = parseInt(clean.slice(4, 6), 16);
  } else {
    return true;
  }
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return true;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.55;
}

export interface PngRenderOptions {
  modules: string;
  moduleCount: number;
  quietZone: number;
  pixelSize: number;
  fgColor: string;
  bgColor: string;
}

/**
 * Rasterize a QR boolean module string to an exact square crisp-edge PNG Blob
 * using OffscreenCanvas (with HTMLCanvasElement fallback).
 */
export async function renderQrToPngBlob(options: PngRenderOptions): Promise<Blob> {
  const { modules, moduleCount, quietZone, pixelSize, fgColor, bgColor } = options;
  const size = Math.max(64, Math.min(4096, Math.round(pixelSize)));
  const totalModules = moduleCount + quietZone * 2;

  const cellSize = Math.max(1, Math.floor(size / totalModules));
  const drawnSize = cellSize * totalModules;
  const offset = Math.floor((size - drawnSize) / 2);

  const draw = (
    ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
  ) => {
    if (bgColor !== 'transparent') {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, size, size);
    } else {
      ctx.clearRect(0, 0, size, size);
    }

    ctx.fillStyle = fgColor;
    for (let y = 0; y < moduleCount; y++) {
      const rowStart = y * moduleCount;
      for (let x = 0; x < moduleCount; x++) {
        if (modules[rowStart + x] === '1') {
          ctx.fillRect(
            offset + (x + quietZone) * cellSize,
            offset + (y + quietZone) * cellSize,
            cellSize,
            cellSize
          );
        }
      }
    }
  };

  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(size, size);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize OffscreenCanvas 2D context');
    draw(ctx);
    return canvas.convertToBlob({ type: 'image/png' });
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize HTMLCanvasElement 2D context');
  draw(ctx);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Canvas PNG export returned null'));
    }, 'image/png');
  });
}
