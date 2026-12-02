import init, {
  color_contrast,
  cron_analyze,
  ids_generate,
  ids_inspect,
  qr_generate,
  sql_format,
  text_cases,
  text_line_op,
  text_unicode_inspect,
} from '../wasm/pkg-utils/devforge_utils.js';

let initialized = false;
async function ensureInit() {
  if (!initialized) {
    await init();
    initialized = true;
  }
}

self.onmessage = async (
  event: MessageEvent<{ id: number; action: string; payload: Record<string, unknown> }>
) => {
  const { id, action, payload } = event.data;
  try {
    await ensureInit();
    let result: unknown;

    switch (action) {
      case 'sql_format':
        result = sql_format(
          String(payload.input ?? ''),
          Number(payload.indent ?? 2),
          Boolean(payload.useTabs),
          Boolean(payload.uppercase)
        );
        break;
      case 'cron_analyze':
        result = JSON.parse(
          cron_analyze(
            String(payload.expr ?? ''),
            Number(payload.nowMs ?? Date.now()),
            Number(payload.count ?? 12)
          )
        );
        break;
      case 'text_cases':
        result = JSON.parse(text_cases(String(payload.input ?? '')));
        break;
      case 'text_line_op':
        result = text_line_op(String(payload.input ?? ''), String(payload.op ?? 'sort_asc'));
        break;
      case 'text_unicode_inspect':
        result = JSON.parse(text_unicode_inspect(String(payload.input ?? '')));
        break;
      case 'ids_generate':
        result = JSON.parse(
          ids_generate(
            String(payload.kind ?? 'uuidv4'),
            Number(payload.count ?? 5),
            Number(payload.timestampMs ?? Date.now()),
            payload.entropy as Uint8Array,
            Number(payload.nanoidLen ?? 21)
          )
        );
        break;
      case 'ids_inspect':
        result = JSON.parse(ids_inspect(String(payload.raw ?? '')));
        break;
      case 'color_contrast':
        result = JSON.parse(
          color_contrast(String(payload.fg ?? '#4f46e5'), String(payload.bg ?? '#09090b'))
        );
        break;
      case 'qr_generate':
        result = JSON.parse(
          qr_generate(
            String(payload.input ?? ''),
            String(payload.ecLevel ?? 'M'),
            Number(payload.quietZone ?? 4),
            Number(payload.minSizePx ?? 512),
            String(payload.fgColor ?? '#000000'),
            String(payload.bgColor ?? '#ffffff')
          )
        );
        break;
      default:
        throw new Error(`Unknown utils worker action: ${action}`);
    }

    self.postMessage({ id, ok: true, result });
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    let parsedError = { code: 'UTILS_ERROR', message: raw };
    try {
      const candidate = JSON.parse(raw);
      if (candidate && typeof candidate.message === 'string') {
        parsedError = candidate;
      }
    } catch {
      // keep raw
    }
    self.postMessage({ id, ok: false, error: parsedError });
  }
};
