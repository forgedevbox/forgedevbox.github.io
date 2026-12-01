import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getToolBySlug } from '@/data/tools';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export type StorageTier = 'local' | 'session';

const KEY_PREFIX = 'devforge:tool:';
const STORAGE_VERSION = 1;
const WRITE_DEBOUNCE_MS = 180;
const MAX_SERIALIZED_CHARS = 512 * 1024;
export const STORAGE_CLEARED_EVENT = 'devforge:storage-cleared';
export const STORAGE_SAVED_EVENT = 'devforge:storage-saved';

interface StoredEnvelope<T> {
  v: number;
  updatedAt: number;
  state: Partial<T>;
}

export function storageKeyForTool(slug: string): string {
  return `${KEY_PREFIX}${slug}:v${STORAGE_VERSION}`;
}

export function resolveStorageTier(slug: string, explicitTier?: StorageTier): StorageTier {
  if (explicitTier) return explicitTier;
  return getToolBySlug(slug)?.privacySensitive ? 'session' : 'local';
}

function getStorage(tier: StorageTier): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return tier === 'session' ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

export function loadToolState<T extends Record<string, unknown>>(
  slug: string,
  defaults: T,
  explicitTier?: StorageTier
): T {
  const tier = resolveStorageTier(slug, explicitTier);
  const storage = getStorage(tier);
  if (!storage) return defaults;

  try {
    const raw = storage.getItem(storageKeyForTool(slug));
    if (!raw) return defaults;

    const parsed = JSON.parse(raw) as Partial<StoredEnvelope<T>>;
    if (
      !parsed ||
      parsed.v !== STORAGE_VERSION ||
      !parsed.state ||
      typeof parsed.state !== 'object' ||
      Array.isArray(parsed.state)
    ) {
      return defaults;
    }

    const merged: Record<string, unknown> = { ...defaults };
    for (const key of Object.keys(defaults)) {
      if (Object.prototype.hasOwnProperty.call(parsed.state, key)) {
        const val = (parsed.state as Record<string, unknown>)[key];
        if (val !== undefined) {
          merged[key] = val;
        }
      }
    }
    return merged as T;
  } catch {
    return defaults;
  }
}

export function saveToolState<T extends Record<string, unknown>>(
  slug: string,
  state: T,
  explicitTier?: StorageTier
): boolean {
  const tier = resolveStorageTier(slug, explicitTier);
  const storage = getStorage(tier);
  if (!storage) return false;

  try {
    const envelope: StoredEnvelope<T> = {
      v: STORAGE_VERSION,
      updatedAt: Date.now(),
      state,
    };
    const serialized = JSON.stringify(envelope);
    if (serialized.length > MAX_SERIALIZED_CHARS) {
      return false;
    }
    storage.setItem(storageKeyForTool(slug), serialized);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(STORAGE_SAVED_EVENT, { detail: { slug } }));
    }
    return true;
  } catch {
    return false;
  }
}

export function clearToolState(slug: string): void {
  const key = storageKeyForTool(slug);
  for (const tier of ['local', 'session'] as const) {
    const storage = getStorage(tier);
    if (!storage) continue;
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  }
}

export function clearAllToolStates(): number {
  let removed = 0;
  for (const tier of ['local', 'session'] as const) {
    const storage = getStorage(tier);
    if (!storage) continue;
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k && k.startsWith(KEY_PREFIX)) {
          keysToRemove.push(k);
        }
      }
      for (const k of keysToRemove) {
        storage.removeItem(k);
        removed++;
      }
    } catch {
      // Ignore storage errors
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STORAGE_CLEARED_EVENT));
  }
  return removed;
}

export function hasAnySavedToolStates(): boolean {
  for (const tier of ['local', 'session'] as const) {
    const storage = getStorage(tier);
    if (!storage) continue;
    try {
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k && k.startsWith(KEY_PREFIX)) {
          return true;
        }
      }
    } catch {
      // Ignore storage errors
    }
  }
  return false;
}

export interface PersistentToolStateResult<T extends Record<string, unknown>> {
  state: T;
  hydrated: boolean;
  patch: (updater: Partial<T> | ((prev: T) => Partial<T>)) => void;
  reset: () => void;
}

/**
 * Persists user-editable tool state across sidebar navigation and page reloads.
 * Hydrates in useEffect after initial mount to avoid SSR hydration mismatches.
 */
export function usePersistentToolState<T extends Record<string, unknown>>(
  slug: string,
  defaults: T | (() => T),
  explicitTier?: StorageTier
): PersistentToolStateResult<T> {
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;

  const getDefaults = useCallback((): T => {
    const d = defaultsRef.current;
    return typeof d === 'function' ? (d as () => T)() : d;
  }, []);

  const [state, setState] = useState<T>(() => getDefaults());
  const [hydrated, setHydrated] = useState(false);
  const latestStateRef = useRef<T>(state);
  latestStateRef.current = state;

  const dirtyRef = useRef(false);
  const dirtyKeysRef = useRef<Set<string>>(new Set());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (dirtyRef.current) {
      saveToolState(slug, latestStateRef.current, explicitTier);
      dirtyRef.current = false;
    }
  }, [slug, explicitTier]);

  const scheduleSave = useCallback(() => {
    dirtyRef.current = true;
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (dirtyRef.current) {
        saveToolState(slug, latestStateRef.current, explicitTier);
        dirtyRef.current = false;
      }
    }, WRITE_DEBOUNCE_MS);
  }, [slug, explicitTier]);

  const patch = useCallback(
    (updater: Partial<T> | ((prev: T) => Partial<T>)) => {
      setState((prev) => {
        const delta = typeof updater === 'function' ? updater(prev) : updater;
        for (const k of Object.keys(delta)) {
          dirtyKeysRef.current.add(k);
        }
        const next = { ...prev, ...delta };
        latestStateRef.current = next;
        return next;
      });
      scheduleSave();
    },
    [scheduleSave]
  );

  const reset = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    dirtyRef.current = false;
    dirtyKeysRef.current.clear();
    clearToolState(slug);
    const fresh = getDefaults();
    latestStateRef.current = fresh;
    setState(fresh);
  }, [slug, getDefaults]);

  // Restore saved state synchronously before paint after hydration, preserving any keys already edited
  useIsomorphicLayoutEffect(() => {
    const loaded = loadToolState(slug, getDefaults(), explicitTier);
    setState((prev) => {
      if (dirtyKeysRef.current.size === 0) {
        latestStateRef.current = loaded;
        return loaded;
      }
      const merged = { ...loaded };
      for (const k of dirtyKeysRef.current) {
        (merged as Record<string, unknown>)[k] = (prev as Record<string, unknown>)[k];
      }
      latestStateRef.current = merged;
      return merged;
    });
    setHydrated(true);
  }, [slug, explicitTier, getDefaults]);

  useEffect(() => {
    const onPageHide = () => flush();
    const onBeforeSwap = () => flush();
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flush();
      }
    };
    const onStorageCleared = () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      dirtyRef.current = false;
      dirtyKeysRef.current.clear();
      const fresh = getDefaults();
      latestStateRef.current = fresh;
      setState(fresh);
    };

    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('astro:before-swap', onBeforeSwap);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener(STORAGE_CLEARED_EVENT, onStorageCleared);

    return () => {
      flush();
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('astro:before-swap', onBeforeSwap);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener(STORAGE_CLEARED_EVENT, onStorageCleared);
    };
  }, [flush, getDefaults]);

  return { state, hydrated, patch, reset };
}
