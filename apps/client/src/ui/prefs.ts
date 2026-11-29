/**
 * Small per-device preferences (call layout, theme). Browser storage can be missing or
 * throw (private mode, native), so it is optional: a failed write only means the choice
 * is not remembered next time.
 */
export function readPref<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = globalThis.localStorage?.getItem(key);
    return allowed.find((x) => x === v) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writePref(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // not persisted; the choice still applies until the app closes
  }
}
