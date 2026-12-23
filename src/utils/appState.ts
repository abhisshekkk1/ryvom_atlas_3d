export interface SavedItemRef {
  kind: 'structure' | 'joint';
  id: string;
}

const PREFIX = 'ryvom-atlas:';

export function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    // Cap parse size: a multi-MB stored value must not jank every load.
    return raw === null || raw.length > 262144 ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

/* ---- defensive parsing of on-device storage ----
   localStorage is user-editable and can hold corrupt/legacy shapes.
   Nothing read from it may crash the app or inject markup: every value
   is shape-checked, enum-checked and clamped before use. */

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function clampNumber(v: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,127}$/;
export function isSafeId(v: unknown): v is string {
  return typeof v === 'string' && SAFE_ID.test(v);
}

/** Bookmarks/recents: keep only well-formed refs, cap the list. */
export function sanitizeSavedItems(v: unknown, cap = 24): SavedItemRef[] {
  if (!Array.isArray(v)) return [];
  const out: SavedItemRef[] = [];
  for (const item of v) {
    if (out.length >= cap) break;
    if (isRecord(item) && (item.kind === 'structure' || item.kind === 'joint') && isSafeId(item.id)) {
      if (!out.some((x) => x.kind === item.kind && x.id === item.id)) {
        out.push({ kind: item.kind, id: item.id });
      }
    }
  }
  return out;
}

export function sanitizeBoolean(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

export function sanitizeThemePref(v: unknown): ThemePref {
  return v === 'light' || v === 'dark' || v === 'auto' ? v : 'auto';
}

export type QualityPref = 'auto' | 'high' | 'balanced';
export function sanitizeQuality(v: unknown): QualityPref {
  return v === 'high' || v === 'balanced' ? v : 'auto';
}

/** Only https links may ever be rendered as hrefs (blocks javascript:/data:). */
export function safeHttpsUrl(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 2048) return null;
  try {
    const u = new URL(v);
    // Reject embedded credentials (https://user:pass@host phishing shape).
    return u.protocol === 'https:' && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Private mode / quota: persistence is best-effort, never break the atlas.
  }
}

export function pushRecent(list: SavedItemRef[], item: SavedItemRef, cap = 8): SavedItemRef[] {
  return [item, ...list.filter((x) => !(x.kind === item.kind && x.id === item.id))].slice(0, cap);
}

export type ThemePref = 'light' | 'dark' | 'auto';
export type ResolvedTheme = 'light' | 'dark';

/** Light -> Dark -> Auto -> Light. */
export function nextThemePref(pref: ThemePref): ThemePref {
  return pref === 'light' ? 'dark' : pref === 'dark' ? 'auto' : 'light';
}

export function resolveTheme(pref: ThemePref, systemDark: boolean): ResolvedTheme {
  return pref === 'auto' ? (systemDark ? 'dark' : 'light') : pref;
}
