import init, { markdown_render } from '../wasm/pkg-markdown/devforge_markdown.js';

let initialized = false;
async function ensureInit() {
  if (!initialized) {
    await init();
    initialized = true;
  }
}

self.onmessage = async (
  event: MessageEvent<{ id: number; input: string }>
) => {
  const { id, input } = event.data;
  try {
    await ensureInit();
    const result = JSON.parse(markdown_render(input));
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: {
        code: 'MARKDOWN_ERROR',
        message: err instanceof Error ? err.message : String(err),
      },
    });
  }
};
