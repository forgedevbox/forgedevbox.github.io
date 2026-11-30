import init, {
  formats_convert,
  json_codegen,
  json_validate_schema,
  payload_compress,
  payload_decompress,
} from '../wasm/pkg-formats/devforge_formats.js';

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
      case 'formats_convert':
        result = formats_convert(
          String(payload.input ?? ''),
          String(payload.from ?? 'json'),
          String(payload.to ?? 'yaml'),
          Number(payload.indent ?? 2)
        );
        break;
      case 'json_codegen':
        result = json_codegen(
          String(payload.jsonInput ?? ''),
          String(payload.target ?? 'typescript'),
          String(payload.rootName ?? 'Root')
        );
        break;
      case 'json_validate_schema':
        result = JSON.parse(
          json_validate_schema(
            String(payload.instance ?? ''),
            String(payload.schema ?? '')
          )
        );
        break;
      case 'payload_compress':
        result = JSON.parse(
          payload_compress(
            String(payload.input ?? ''),
            String(payload.algorithm ?? 'gzip'),
            String(payload.encoding ?? 'base64')
          )
        );
        break;
      case 'payload_decompress':
        result = JSON.parse(
          payload_decompress(
            String(payload.input ?? ''),
            String(payload.algorithm ?? 'auto'),
            String(payload.encoding ?? 'auto')
          )
        );
        break;
      default:
        throw new Error(`Unknown formats worker action: ${action}`);
    }

    self.postMessage({ id, ok: true, result });
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    let parsedError = { code: 'FORMATS_ERROR', message: raw };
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
