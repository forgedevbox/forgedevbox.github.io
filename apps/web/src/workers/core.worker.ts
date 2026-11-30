import init, {
  base32_decode_text,
  base32_encode_text,
  base58_decode_text,
  base58_encode_text,
  base64_decode_bytes,
  base64_decode_text,
  base64_encode_bytes,
  base64_encode_text,
  detect_clipboard,
  diff_compute,
  hash_compute_bytes,
  hash_compute_text,
  hex_decode_text,
  hex_encode_text,
  json_format,
  json_minify,
  json_query,
  json_repair,
  jwt_decode,
  StreamingHasher,
  url_decode_component,
  url_encode_component,
  url_parse_info,
} from '../wasm/pkg-core/devforge_core.js';

let initialized = false;
async function ensureInit() {
  if (!initialized) {
    await init();
    initialized = true;
  }
}

export interface CoreWorkerRequest {
  id: number;
  action: string;
  payload: Record<string, unknown>;
}

const activeStreams = new Map<number, StreamingHasher>();

self.onmessage = async (event: MessageEvent<CoreWorkerRequest>) => {
  const { id, action, payload } = event.data;
  try {
    await ensureInit();
    let result: unknown;

    switch (action) {
      case 'detect_clipboard':
        result = JSON.parse(detect_clipboard(String(payload.input ?? '')));
        break;
      case 'json_format':
        result = JSON.parse(
          json_format(
            String(payload.input ?? ''),
            Number(payload.indent ?? 2),
            Boolean(payload.useTabs),
            Boolean(payload.sortKeys)
          )
        );
        break;
      case 'json_minify':
        result = JSON.parse(json_minify(String(payload.input ?? '')));
        break;
      case 'json_repair':
        result = JSON.parse(
          json_repair(String(payload.input ?? ''), Number(payload.indent ?? 2))
        );
        break;
      case 'json_query':
        result = json_query(
          String(payload.input ?? ''),
          String(payload.query ?? '$'),
          Number(payload.indent ?? 2)
        );
        break;
      case 'base64_encode_text':
        result = base64_encode_text(
          String(payload.input ?? ''),
          Boolean(payload.urlSafe),
          Boolean(payload.noPad),
          Boolean(payload.wrap76)
        );
        break;
      case 'base64_encode_bytes':
        result = base64_encode_bytes(
          payload.bytes as Uint8Array,
          Boolean(payload.urlSafe),
          Boolean(payload.noPad),
          Boolean(payload.wrap76)
        );
        break;
      case 'base64_decode_text':
        result = base64_decode_text(String(payload.input ?? ''));
        break;
      case 'base64_decode_bytes':
        result = base64_decode_bytes(String(payload.input ?? ''));
        break;
      case 'base32_encode_text':
        result = base32_encode_text(String(payload.input ?? ''));
        break;
      case 'base32_decode_text':
        result = base32_decode_text(String(payload.input ?? ''));
        break;
      case 'base58_encode_text':
        result = base58_encode_text(String(payload.input ?? ''));
        break;
      case 'base58_decode_text':
        result = base58_decode_text(String(payload.input ?? ''));
        break;
      case 'hex_encode_text':
        result = hex_encode_text(String(payload.input ?? ''), Boolean(payload.uppercase));
        break;
      case 'hex_decode_text':
        result = hex_decode_text(String(payload.input ?? ''));
        break;
      case 'url_parse_info':
        result = JSON.parse(url_parse_info(String(payload.input ?? '')));
        break;
      case 'url_encode_component':
        result = url_encode_component(String(payload.input ?? ''));
        break;
      case 'url_decode_component':
        result = url_decode_component(
          String(payload.input ?? ''),
          Boolean(payload.plusAsSpace)
        );
        break;
      case 'jwt_decode':
        result = JSON.parse(jwt_decode(String(payload.token ?? '')));
        break;
      case 'diff_compute':
        result = JSON.parse(
          diff_compute(
            String(payload.left ?? ''),
            String(payload.right ?? ''),
            String(payload.mode ?? 'lines'),
            Boolean(payload.ignoreWhitespace),
            Boolean(payload.ignoreCase)
          )
        );
        break;
      case 'hash_compute_text':
        result = JSON.parse(
          hash_compute_text(
            String(payload.input ?? ''),
            payload.hmacKey ? String(payload.hmacKey) : undefined
          )
        );
        break;
      case 'hash_compute_bytes':
        result = JSON.parse(
          hash_compute_bytes(
            payload.bytes as Uint8Array,
            payload.hmacKey ? String(payload.hmacKey) : undefined
          )
        );
        break;
      case 'hash_stream_start': {
        const streamId = Number(payload.streamId);
        const hasher = new StreamingHasher(String(payload.algorithm ?? 'sha256'));
        activeStreams.set(streamId, hasher);
        result = true;
        break;
      }
      case 'hash_stream_chunk': {
        const streamId = Number(payload.streamId);
        const hasher = activeStreams.get(streamId);
        if (!hasher) throw new Error('Stream session not found');
        hasher.update(payload.chunk as Uint8Array);
        result = true;
        break;
      }
      case 'hash_stream_finish': {
        const streamId = Number(payload.streamId);
        const hasher = activeStreams.get(streamId);
        if (!hasher) throw new Error('Stream session not found');
        activeStreams.delete(streamId);
        result = hasher.finalize_hex();
        break;
      }
      default:
        throw new Error(`Unknown core worker action: ${action}`);
    }

    self.postMessage({ id, ok: true, result });
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    let parsedError = { code: 'WORKER_ERROR', message: raw };
    try {
      const candidate = JSON.parse(raw);
      if (candidate && typeof candidate.message === 'string') {
        parsedError = candidate;
      }
    } catch {
      // keep raw message
    }
    self.postMessage({ id, ok: false, error: parsedError });
  }
};
