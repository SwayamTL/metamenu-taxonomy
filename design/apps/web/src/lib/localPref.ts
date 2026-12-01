import { useCallback, useMemo, useSyncExternalStore } from 'react';

/**
 * Per-viewer preferences in localStorage (sidebar switches, expanded tree nodes).
 * Storage can be missing, full or blocked (private windows), so every access is guarded and the
 * app works without it. Components using the same key stay in sync.
 */
const PREFIX = 'metamenu.';
const listeners = new Map<string, Set<() => void>>();

function read(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(PREFIX + key) ?? null;
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) globalThis.localStorage?.removeItem(PREFIX + key);
    else globalThis.localStorage?.setItem(PREFIX + key, value);
  } catch {
    // Not persisted; the in-memory value below still updates the screen.
  }
}

// Values written this session, so the UI updates even when storage refuses the write.
const memory = new Map<string, string | null>();

function subscribe(key: string, listener: () => void) {
  const set = listeners.get(key) ?? new Set();
  set.add(listener);
  listeners.set(key, set);
  return () => set.delete(listener);
}

export function useLocalPref<T>(key: string, defaultValue: T): [T, (value: T) => void] {
  const raw = useSyncExternalStore(
    useCallback((l: () => void) => subscribe(key, l), [key]),
    () => (memory.has(key) ? memory.get(key)! : read(key)),
  );

  // Parse once per stored string, so arrays and objects keep their identity between renders.
  const value = useMemo(() => {
    if (raw === null) return defaultValue;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return defaultValue;
    }
  }, [raw, defaultValue]);

  const setValue = useCallback(
    (next: T) => {
      const serialized = JSON.stringify(next);
      memory.set(key, serialized);
      write(key, serialized);
      listeners.get(key)?.forEach((l) => l());
    },
    [key],
  );

  return [value, setValue];
}

/** Forget every preference (tests). */
export function resetLocalPrefs() {
  memory.clear();
  try {
    Object.keys(globalThis.localStorage ?? {})
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => globalThis.localStorage.removeItem(k));
  } catch {
    // nothing stored
  }
}
