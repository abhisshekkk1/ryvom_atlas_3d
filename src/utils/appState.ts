export interface SavedItemRef {
  kind: 'structure' | 'joint';
  id: string;
}

const PREFIX = 'ryvom-atlas:';

export function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeStored(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Private mode / quota: persistence is best-effort, never break the atlas.
  }
}

/**
 * Local-only analytics: aggregate counts in localStorage, mirrored to
 * window.dataLayer only if the host page already provides one.
 * No network calls, no personal data, no identifiers beyond content ids.
 */
export function trackEvent(event: string, id?: string): void {
  const counts = readStored<Record<string, number>>('analytics-counts', {});
  const key = id ? `${event}:${id}` : event;
  counts[key] = (counts[key] ?? 0) + 1;
  writeStored('analytics-counts', counts);
  const w = window as unknown as { dataLayer?: Array<Record<string, unknown>> };
  if (Array.isArray(w.dataLayer)) {
    w.dataLayer.push({ event: `ryvom_${event}`, content_id: id ?? null });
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
