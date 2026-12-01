import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearAllToolStates,
  clearToolState,
  hasAnySavedToolStates,
  loadToolState,
  resolveStorageTier,
  saveToolState,
  storageKeyForTool,
} from '@/lib/toolStorage';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  public throwOnSet = false;

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }

  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    if (this.throwOnSet) {
      throw new DOMException('QuotaExceededError', 'QuotaExceededError');
    }
    this.map.set(key, value);
  }
}

describe('toolStorage persistence helpers', () => {
  let mockLocal: MemoryStorage;
  let mockSession: MemoryStorage;
  const dispatchSpy = vi.fn();

  beforeEach(() => {
    mockLocal = new MemoryStorage();
    mockSession = new MemoryStorage();
    dispatchSpy.mockReset();

    vi.stubGlobal('window', {
      localStorage: mockLocal,
      sessionStorage: mockSession,
      dispatchEvent: dispatchSpy,
    });
    vi.stubGlobal(
      'CustomEvent',
      class MockCustomEvent {
        type: string;
        detail: unknown;
        constructor(type: string, init?: { detail?: unknown }) {
          this.type = type;
          this.detail = init?.detail;
        }
      }
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('routes sensitive tools to sessionStorage and standard tools to localStorage', () => {
    expect(resolveStorageTier('json-formatter')).toBe('local');
    expect(resolveStorageTier('regex-tester')).toBe('local');
    expect(resolveStorageTier('jwt-decoder')).toBe('session');
    expect(resolveStorageTier('hash-generator')).toBe('session');
  });

  it('persists and restores tool state including explicitly cleared empty strings', () => {
    const defaults = { input: '{"sample":true}', sortKeys: false, indent: '2' };
    expect(loadToolState('json-formatter', defaults)).toEqual(defaults);

    const saved = saveToolState('json-formatter', {
      input: '',
      sortKeys: true,
      indent: '4',
    });
    expect(saved).toBe(true);
    expect(mockLocal.getItem(storageKeyForTool('json-formatter'))).not.toBeNull();
    expect(mockSession.length).toBe(0);

    const restored = loadToolState('json-formatter', defaults);
    expect(restored).toEqual({
      input: '',
      sortKeys: true,
      indent: '4',
    });
  });

  it('stores privacy-sensitive tools in sessionStorage and never in localStorage', () => {
    const defaults = { token: 'sample-jwt', secretIsBase64: false };
    saveToolState('jwt-decoder', { token: 'custom.jwt.token', secretIsBase64: true });

    expect(mockLocal.length).toBe(0);
    expect(mockSession.getItem(storageKeyForTool('jwt-decoder'))).not.toBeNull();
    expect(loadToolState('jwt-decoder', defaults)).toEqual({
      token: 'custom.jwt.token',
      secretIsBase64: true,
    });
  });

  it('merges forward-compatible new default fields onto older saved payloads', () => {
    mockLocal.setItem(
      storageKeyForTool('cron-parser'),
      JSON.stringify({ v: 1, updatedAt: 123, state: { expr: '0 0 * * *' } })
    );

    const restored = loadToolState('cron-parser', { expr: '*/15 * * * *', count: 12 });
    expect(restored).toEqual({ expr: '0 0 * * *', count: 12 });
  });

  it('falls back to defaults on malformed JSON or mismatched schema version', () => {
    const defaults = { input: 'default' };
    mockLocal.setItem(storageKeyForTool('sql-formatter'), '{not-valid-json');
    expect(loadToolState('sql-formatter', defaults)).toEqual(defaults);

    mockLocal.setItem(
      storageKeyForTool('sql-formatter'),
      JSON.stringify({ v: 999, updatedAt: 1, state: { input: 'stale' } })
    );
    expect(loadToolState('sql-formatter', defaults)).toEqual(defaults);
  });

  it('skips oversized payloads and handles QuotaExceededError safely', () => {
    const huge = 'x'.repeat(600 * 1024);
    expect(saveToolState('json-formatter', { input: huge })).toBe(false);
    expect(mockLocal.length).toBe(0);

    mockLocal.throwOnSet = true;
    expect(saveToolState('json-formatter', { input: 'small' })).toBe(false);
  });

  it('clears only devforge:tool:* keys and preserves unrelated keys like theme', () => {
    mockLocal.setItem('devforge-theme', 'dark');
    saveToolState('json-formatter', { input: '{"a":1}' });
    saveToolState('jwt-decoder', { token: 'abc' });

    expect(hasAnySavedToolStates()).toBe(true);

    clearToolState('json-formatter');
    expect(mockLocal.getItem(storageKeyForTool('json-formatter'))).toBeNull();
    expect(hasAnySavedToolStates()).toBe(true);

    const removed = clearAllToolStates();
    expect(removed).toBe(1);
    expect(hasAnySavedToolStates()).toBe(false);
    expect(mockLocal.getItem('devforge-theme')).toBe('dark');
  });
});
