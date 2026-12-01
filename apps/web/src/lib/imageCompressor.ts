export type OutputImageFormat = 'webp' | 'jpeg' | 'png';
export type ResizeMode = 'original' | 'max-dimension' | 'percentage';

export type ImageCompressOptions = {
  format: OutputImageFormat;
  quality: number; // 1..100 (applies to webp and jpeg)
  resizeMode: ResizeMode;
  maxWidth: number;
  maxHeight: number;
  scalePercent: number;
  jpegBackground: string;
};

export interface CompressedImageResult {
  blob: Blob;
  mimeType: string;
  extension: string;
  srcWidth: number;
  srcHeight: number;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
  savedPercent: number;
}

export const FORMAT_MIME_MAP: Record<OutputImageFormat, { mime: string; ext: string; label: string }> = {
  webp: { mime: 'image/webp', ext: 'webp', label: 'WebP' },
  jpeg: { mime: 'image/jpeg', ext: 'jpg', label: 'JPEG' },
  png: { mime: 'image/png', ext: 'png', label: 'PNG' },
};

export function computeTargetDimensions(
  srcWidth: number,
  srcHeight: number,
  options: Pick<ImageCompressOptions, 'resizeMode' | 'maxWidth' | 'maxHeight' | 'scalePercent'>
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(srcWidth));
  const safeH = Math.max(1, Math.round(srcHeight));

  if (options.resizeMode === 'percentage') {
    const pct = Math.min(200, Math.max(5, Number(options.scalePercent) || 100));
    return {
      width: Math.max(1, Math.round((safeW * pct) / 100)),
      height: Math.max(1, Math.round((safeH * pct) / 100)),
    };
  }

  if (options.resizeMode === 'max-dimension') {
    const maxW = Math.max(1, Math.round(Number(options.maxWidth) || safeW));
    const maxH = Math.max(1, Math.round(Number(options.maxHeight) || safeH));
    const ratio = Math.min(maxW / safeW, maxH / safeH, 1);
    return {
      width: Math.max(1, Math.round(safeW * ratio)),
      height: Math.max(1, Math.round(safeH * ratio)),
    };
  }

  return { width: safeW, height: safeH };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function outputFilename(originalName: string, format: OutputImageFormat): string {
  const ext = FORMAT_MIME_MAP[format].ext;
  const dot = originalName.lastIndexOf('.');
  const base = dot > 0 ? originalName.slice(0, dot) : originalName;
  return `${base}.${ext}`;
}

export function computeSavedPercent(originalBytes: number, compressedBytes: number): number {
  if (originalBytes <= 0) return 0;
  return Number((((originalBytes - compressedBytes) / originalBytes) * 100).toFixed(1));
}

async function decodeViaHtmlImage(blob: Blob): Promise<{
  source: HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image file.'));
      el.src = url;
    });
    const width = img.naturalWidth || img.width || 1;
    const height = img.naturalHeight || img.height || 1;
    return {
      source: img,
      width,
      height,
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

async function decodeImageSource(blob: Blob): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  const isSvg = blob.type === 'image/svg+xml';
  if (!isSvg && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall back to HTMLImageElement for formats/edge cases createImageBitmap rejects
    }
  }
  return decodeViaHtmlImage(blob);
}

async function encodeCanvas(
  canvas: OffscreenCanvas | HTMLCanvasElement,
  mimeType: string,
  qualityNormalized: number
): Promise<Blob> {
  if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) {
    return canvas.convertToBlob({ type: mimeType, quality: qualityNormalized });
  }
  const htmlCanvas = canvas as HTMLCanvasElement;
  return new Promise<Blob>((resolve, reject) => {
    htmlCanvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`Browser could not encode ${mimeType}.`));
      },
      mimeType,
      qualityNormalized
    );
  });
}

export async function compressImageBlob(
  inputBlob: Blob,
  options: ImageCompressOptions
): Promise<CompressedImageResult> {
  const decoded = await decodeImageSource(inputBlob);
  try {
    const { width, height } = computeTargetDimensions(decoded.width, decoded.height, options);
    const { mime, ext } = FORMAT_MIME_MAP[options.format];
    const clampedQuality = Math.min(1, Math.max(0.05, options.quality / 100));

    const canvas: OffscreenCanvas | HTMLCanvasElement =
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(width, height)
        : Object.assign(document.createElement('canvas'), { width, height });

    const ctx = canvas.getContext('2d') as
      | OffscreenCanvasRenderingContext2D
      | CanvasRenderingContext2D
      | null;
    if (!ctx) {
      throw new Error('Could not acquire 2D canvas context.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (options.format === 'jpeg') {
      ctx.fillStyle = options.jpegBackground || '#ffffff';
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.clearRect(0, 0, width, height);
    }

    ctx.drawImage(decoded.source, 0, 0, width, height);

    const outBlob = await encodeCanvas(canvas, mime, clampedQuality);
    return {
      blob: outBlob,
      mimeType: outBlob.type || mime,
      extension: ext,
      srcWidth: decoded.width,
      srcHeight: decoded.height,
      width,
      height,
      originalBytes: inputBlob.size,
      compressedBytes: outBlob.size,
      savedPercent: computeSavedPercent(inputBlob.size, outBlob.size),
    };
  } finally {
    decoded.cleanup();
  }
}

export async function createSamplePngFile(): Promise<File> {
  const width = 960;
  const height = 540;
  const canvas: OffscreenCanvas | HTMLCanvasElement =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement('canvas'), { width, height });

  const ctx = canvas.getContext('2d') as
    | OffscreenCanvasRenderingContext2D
    | CanvasRenderingContext2D
    | null;
  if (!ctx) {
    throw new Error('Canvas unavailable');
  }

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.55, '#312e81');
  grad.addColorStop(1, '#065f46');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative grid & soft shapes so PNG compresses noticeably as WebP/JPEG
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= width; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  const orb = ctx.createRadialGradient(740, 140, 10, 740, 140, 220);
  orb.addColorStop(0, 'rgba(129, 140, 248, 0.55)');
  orb.addColorStop(1, 'rgba(129, 140, 248, 0)');
  ctx.fillStyle = orb;
  ctx.fillRect(480, 0, 480, 400);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText('ForgeDevBox Image Studio', 64, 240);

  ctx.fillStyle = '#a5b4fc';
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText('100% Client-Side Compression · PNG / WebP / JPEG · EXIF Stripped', 64, 294);

  const blob = await encodeCanvas(canvas, 'image/png', 1);
  return new File([blob], 'forgedevbox-sample.png', { type: 'image/png' });
}

export function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image data URI.'));
    reader.readAsDataURL(blob);
  });
}
