// SPDX-License-Identifier: AGPL-3.0-only
// Dates in the UI language.

export function formatDate(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(new Date(iso));
}

export function formatDateTime(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  );
}

export function formatNumber(value: number, language: string): string {
  return new Intl.NumberFormat(language).format(value);
}

const pad = (value: number) => String(value).padStart(2, '0');

/** The value of a datetime-local input for a date, in local time ("2026-12-03T09:30"). */
export function toLocalInput(date: Date): string {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/** A datetime-local value (local time) as an ISO instant, or null when it is not a date. */
export function fromLocalInput(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** First and last day (YYYY-MM-DD, UTC) of a dex period, relative to `now`. */
export function periodRange(
  period: 'all' | 'year' | 'month',
  now: Date,
): { from?: string; to?: string } {
  const day = (date: Date) => date.toISOString().slice(0, 10);
  if (period === 'year') return { from: `${now.getUTCFullYear()}-01-01`, to: day(now) };
  if (period === 'month') {
    return { from: day(new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000)), to: day(now) };
  }
  return {};
}

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** "in 5 days", "yesterday", "3 hours ago": the unit follows the distance from `now`. */
export function formatRelative(iso: string, language: string, now = new Date()): string {
  const format = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });
  const diff = new Date(iso).getTime() - now.getTime();
  if (Math.abs(diff) < HOUR_MS) return format.format(Math.round(diff / MINUTE_MS), 'minute');
  if (Math.abs(diff) < DAY_MS) return format.format(Math.round(diff / HOUR_MS), 'hour');
  return format.format(Math.round(diff / DAY_MS), 'day');
}

/** "±30 m", "±1 km": the precision of a location. */
export function formatPrecision(metres: number, language: string): string {
  const km = metres >= 1000;
  const value = new Intl.NumberFormat(language, {
    style: 'unit',
    unit: km ? 'kilometer' : 'meter',
    maximumFractionDigits: km ? 1 : 0,
  }).format(km ? metres / 1000 : metres);
  return `±${value}`;
}

/** Parts of a date for a date box: "01", "May", and "2026 · 08:15". */
export function dateParts(iso: string, language: string) {
  const date = new Date(iso);
  return {
    day: new Intl.DateTimeFormat(language, { day: '2-digit' }).format(date),
    month: new Intl.DateTimeFormat(language, { month: 'short' }).format(date).replace('.', ''),
    yearTime: `${String(date.getFullYear())} · ${new Intl.DateTimeFormat(language, {
      timeStyle: 'short',
    }).format(date)}`,
  };
}
