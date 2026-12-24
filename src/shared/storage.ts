/**
 * Small wrapper around localStorage. Storage can be full, disabled or blocked
 * (private mode, embedded frames), so every call fails quietly and the game
 * keeps working without saved stats.
 *
 * The same game can be open in two tabs. Each page remembers what it last read
 * or wrote, and stops saving once another tab has changed any of it, so an old
 * tab can't overwrite newer chips, scores or games.
 */
const PREFIX = "luckbox:";
/** Settings belong to every page, so the last change wins. */
const SHARED_KEY = "settings";

const known = new Map<string, string | null>();
let conflict = false;
let onConflict: (() => void) | undefined;

function read(key: string): string | null {
  const raw = localStorage.getItem(PREFIX + key);
  if (key !== SHARED_KEY) known.set(key, raw);
  return raw;
}

/** True once another tab has changed anything this page has read or saved. */
export function changedElsewhere(): boolean {
  if (conflict) return true;
  try {
    for (const [key, raw] of known) if (localStorage.getItem(PREFIX + key) !== raw) conflict = true;
  } catch {
    // Storage unavailable: nothing is shared between tabs either.
  }
  return conflict;
}

/** Sets what to do when a save is refused because another tab got there first. */
export function onSaveConflict(fn: () => void): void {
  onConflict = fn;
}

function write(key: string, value: string | null): void {
  if (key !== SHARED_KEY && changedElsewhere()) {
    onConflict?.();
    return;
  }
  try {
    if (value === null) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, value);
    if (key !== SHARED_KEY) known.set(key, value);
  } catch {
    // Storage unavailable or full: this just won't persist.
  }
}

export function load<T extends object>(key: string, fallback: T): T {
  const parsed = loadRaw(key);
  const out = { ...fallback };
  if (typeof parsed !== "object" || parsed === null) return out;
  // Keep only known keys whose type matches the fallback, so old or edited data can't break a game.
  for (const k of Object.keys(fallback) as (keyof T)[]) {
    const value = (parsed as Record<keyof T, unknown>)[k];
    if (typeof value === typeof fallback[k] && (typeof value !== "number" || Number.isFinite(value))) {
      out[k] = value as T[keyof T];
    }
  }
  return out;
}

/**
 * Reads saved data as-is for callers that validate it themselves (saved games
 * check every field before use). Returns null if nothing usable is stored.
 */
export function loadRaw(key: string): unknown {
  try {
    const raw = read(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

export function save(key: string, value: object): void {
  write(key, JSON.stringify(value));
}

export function remove(key: string): void {
  write(key, null);
}
