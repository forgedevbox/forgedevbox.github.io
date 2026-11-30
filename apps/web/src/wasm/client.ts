import type { ToolError } from '@/wasm/types';

interface PendingCall {
  resolve: (value: unknown) => void;
  reject: (err: ToolError) => void;
}

class WorkerRpcClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingCall>();

  constructor(private readonly factory: () => Worker) {}

  private getWorker(): Worker {
    if (!this.worker) {
      this.worker = this.factory();
      this.worker.onmessage = (
        event: MessageEvent<{
          id: number;
          ok: boolean;
          result?: unknown;
          error?: ToolError;
        }>
      ) => {
        const { id, ok, result, error } = event.data;
        const entry = this.pending.get(id);
        if (!entry) return;
        this.pending.delete(id);
        if (ok) {
          entry.resolve(result);
        } else {
          entry.reject(error ?? { code: 'UNKNOWN', message: 'Worker execution failed' });
        }
      };
      this.worker.onerror = (event) => {
        const err: ToolError = {
          code: 'WORKER_CRASH',
          message: event.message || 'Web Worker encountered an unexpected error',
        };
        for (const entry of this.pending.values()) {
          entry.reject(err);
        }
        this.pending.clear();
        this.worker?.terminate();
        this.worker = null;
      };
    }
    return this.worker;
  }

  call<T>(message: Record<string, unknown>): Promise<T> {
    const id = this.nextId++;
    const worker = this.getWorker();
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: (v) => resolve(v as T),
        reject,
      });
      worker.postMessage({ ...message, id });
    });
  }

  terminate() {
    this.worker?.terminate();
    this.worker = null;
    this.pending.clear();
  }
}

let coreClient: WorkerRpcClient | null = null;
let markdownClient: WorkerRpcClient | null = null;
let regexClient: WorkerRpcClient | null = null;
let formatsClient: WorkerRpcClient | null = null;
let utilsClient: WorkerRpcClient | null = null;

export function callCoreWorker<T>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  if (!coreClient) {
    coreClient = new WorkerRpcClient(
      () =>
        new Worker(new URL('../workers/core.worker.ts', import.meta.url), {
          type: 'module',
        })
    );
  }
  return coreClient.call<T>({ action, payload });
}

export function callMarkdownWorker<T>(input: string): Promise<T> {
  if (!markdownClient) {
    markdownClient = new WorkerRpcClient(
      () =>
        new Worker(new URL('../workers/markdown.worker.ts', import.meta.url), {
          type: 'module',
        })
    );
  }
  return markdownClient.call<T>({ input });
}

export function callRegexWorker<T>(
  pattern: string,
  text: string,
  flags: string,
  replacement?: string
): Promise<T> {
  if (!regexClient) {
    regexClient = new WorkerRpcClient(
      () =>
        new Worker(new URL('../workers/regex.worker.ts', import.meta.url), {
          type: 'module',
        })
    );
  }
  return regexClient.call<T>({ pattern, text, flags, replacement });
}

export function callFormatsWorker<T>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  if (!formatsClient) {
    formatsClient = new WorkerRpcClient(
      () =>
        new Worker(new URL('../workers/formats.worker.ts', import.meta.url), {
          type: 'module',
        })
    );
  }
  return formatsClient.call<T>({ action, payload });
}

export function callUtilsWorker<T>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  if (!utilsClient) {
    utilsClient = new WorkerRpcClient(
      () =>
        new Worker(new URL('../workers/utils.worker.ts', import.meta.url), {
          type: 'module',
        })
    );
  }
  return utilsClient.call<T>({ action, payload });
}

let nextStreamId = 1;

export async function hashFileStreaming(
  file: File,
  algorithm: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  const streamId = nextStreamId++;
  const chunkSize = 2 * 1024 * 1024;
  await callCoreWorker('hash_stream_start', { streamId, algorithm });

  let offset = 0;
  while (offset < file.size) {
    const slice = file.slice(offset, offset + chunkSize);
    const buf = new Uint8Array(await slice.arrayBuffer());
    await callCoreWorker('hash_stream_chunk', { streamId, chunk: buf });
    offset += buf.byteLength;
    onProgress?.(file.size === 0 ? 100 : Math.min(100, Math.round((offset / file.size) * 100)));
  }

  return callCoreWorker<string>('hash_stream_finish', { streamId });
}
