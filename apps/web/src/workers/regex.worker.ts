import init, { regex_test } from '../wasm/pkg-regex/devforge_regex.js';

let initialized = false;
async function ensureInit() {
  if (!initialized) {
    await init();
    initialized = true;
  }
}

self.onmessage = async (
  event: MessageEvent<{
    id: number;
    pattern: string;
    text: string;
    flags: string;
    replacement?: string;
  }>
) => {
  const { id, pattern, text, flags, replacement } = event.data;
  try {
    await ensureInit();
    const result = JSON.parse(regex_test(pattern, text, flags, replacement));
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    let parsedError = { code: 'REGEX_ERROR', message: raw };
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
