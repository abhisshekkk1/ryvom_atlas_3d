/**
 * Daily-quiz date helpers shared by the app shell (popup) and the lazy
 * quiz engine. Kept dependency-free so importing them in App does not
 * pull the whole quiz engine into the startup bundle.
 */

/** YYYY-MM-DD in Asia/Kolkata, regardless of the device timezone. */
export function istDateKey(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now);
  return parts; // en-CA gives YYYY-MM-DD
}

/** Day #1 of the Daily Body Quiz (IST). Archive reaches back to here. */
export const DAILY_EPOCH = '2026-11-24';

export function dailyDayNumber(dateKey: string): number {
  const toMs = (k: string) => {
    const [y, m, d] = k.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toMs(dateKey) - toMs(DAILY_EPOCH)) / 86400000) + 1;
}
