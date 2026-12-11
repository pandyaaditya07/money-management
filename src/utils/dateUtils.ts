import type { Transaction } from '../types/budget.ts';

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** First selectable year across the dashboard calendar and analytics selectors. */
export const MIN_SELECTABLE_YEAR = 2000;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Formats a `Date` as local `YYYY-MM` (e.g., `'2026-12'`).
 */
export function getMonthYearKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

/**
 * Formats a `Date` as local `YYYY-MM-DD` (e.g., `'2026-12-09'`).
 */
export function getLocalDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Returns the ordinal suffix for a day of the month (`1st`, `2nd`, `3rd`, `11th`, ...).
 */
export function getOrdinalDaySuffix(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return 'th';
  }

  switch (day % 10) {
    case 1:
      return 'st';
    case 2:
      return 'nd';
    case 3:
      return 'rd';
    default:
      return 'th';
  }
}

/**
 * Formats a `Date` with an ordinal day, full month name, and 4-digit year
 * (e.g., `'1st January 2027'`, `'21st May 2026'`).
 */
export function formatOrdinalDate(date: Date = new Date()): string {
  const day = date.getDate();
  const month = MONTHS_FULL[date.getMonth()] ?? 'January';
  return `${day}${getOrdinalDaySuffix(day)} ${month} ${date.getFullYear()}`;
}

/**
 * Returns the selectable year range from `startYear` through the live current year.
 */
export function getYearOptions(
  startYear: number = MIN_SELECTABLE_YEAR,
  date: Date = new Date(),
): number[] {
  const currentYear = date.getFullYear();
  const firstYear = Math.min(startYear, currentYear);
  return Array.from({ length: currentYear - firstYear + 1 }, (_, index) => firstYear + index);
}

/**
 * Returns `true` when `monthYear` (`YYYY-MM`) is after the current calendar month.
 */
export function isFutureMonthKey(monthYear: string, date: Date = new Date()): boolean {
  return monthYear > getMonthYearKey(date);
}

/**
 * Returns `true` when `dateKey` (`YYYY-MM-DD`) is after today's local calendar date.
 */
export function isFutureDateKey(dateKey: string, date: Date = new Date()): boolean {
  return dateKey > getLocalDateKey(date);
}

/**
 * Formats a `Date` as local 24-hour `HH:MM` (e.g., `'16:50'`).
 */
export function getLocalTime24(date: Date = new Date()): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/**
 * Formats a `Date` as `DD MMM YYYY • HH:MM:SS` in 24-hour time.
 */
export function formatLiveClockHeader(date: Date): string {
  const day = pad2(date.getDate());
  const month = MONTHS_SHORT[date.getMonth()] ?? 'Jan';
  const year = date.getFullYear();
  const hours = pad2(date.getHours());
  const minutes = pad2(date.getMinutes());
  const seconds = pad2(date.getSeconds());
  return `${day} ${month} ${year} • ${hours}:${minutes}:${seconds}`;
}

/**
 * Parses a `'YYYY-MM'` string into `{ year, monthIndex }` (0-based monthIndex).
 */
export function parseMonthYearKey(monthYear: string): { year: number; monthIndex: number } {
  const [yStr, mStr] = monthYear.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const monthIndex = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
  return { year, monthIndex };
}

/**
 * Returns a human-readable month label such as `'December 2026'`.
 */
export function formatMonthYearLabel(monthYear: string): string {
  const { year, monthIndex } = parseMonthYearKey(monthYear);
  return `${MONTHS_FULL[monthIndex]} ${year}`;
}

/**
 * Returns a short month-year label such as `'Dec 2026'`.
 */
export function formatShortMonthYear(monthYear: string): string {
  const { year, monthIndex } = parseMonthYearKey(monthYear);
  return `${MONTHS_SHORT[monthIndex]} ${year}`;
}

/**
 * Returns the adjacent month `'YYYY-MM'` offset by `deltaMonths` (`-1` or `+1`).
 */
export function shiftMonthYear(monthYear: string, deltaMonths: number): string {
  const { year, monthIndex } = parseMonthYearKey(monthYear);
  const shifted = new Date(year, monthIndex + deltaMonths, 1);
  return getMonthYearKey(shifted);
}

/**
 * Returns the number of calendar days in `monthYear` (`YYYY-MM`).
 */
export function getDaysInMonth(monthYear: string): number {
  const { year, monthIndex } = parseMonthYearKey(monthYear);
  return new Date(year, monthIndex + 1, 0).getDate();
}

/**
 * Returns the weekday index (0 = Sunday .. 6 = Saturday) of the 1st day of `monthYear`.
 */
export function getFirstWeekdayOfMonth(monthYear: string): number {
  const { year, monthIndex } = parseMonthYearKey(monthYear);
  return new Date(year, monthIndex, 1).getDay();
}

/**
 * Extracts the local `'YYYY-MM-DD'` calendar date key from a transaction's `date` string.
 * Supports both legacy `'YYYY-MM-DD'` strings and full ISO-8601 timestamps.
 */
export function getTransactionDateKey(tx: Pick<Transaction, 'date'>): string {
  const raw = tx.date.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw;
  }

  // Naive local ISO without timezone offset
  const naiveMatch = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}/.exec(raw);
  if (naiveMatch && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw)) {
    return naiveMatch[1];
  }

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return getLocalDateKey(parsed);
  }

  return raw.slice(0, 10);
}

/**
 * Extracts `'YYYY-MM'` from a transaction.
 */
export function getTransactionMonthKey(tx: Pick<Transaction, 'date'>): string {
  return getTransactionDateKey(tx).slice(0, 7);
}

/**
 * Extracts a 24-hour `'HH:MM'` time string for display from `tx.date` (or `tx.createdAt`
 * if `tx.date` is a legacy date-only `'YYYY-MM-DD'` string). Returns `null` if unavailable.
 */
export function getTransactionTime24(
  tx: Pick<Transaction, 'date' | 'createdAt'>,
): string | null {
  const raw = tx.date.trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const naiveTimeMatch = /^\d{4}-\d{2}-\d{2}T(\d{2}:\d{2})/.exec(raw);
    if (naiveTimeMatch && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw)) {
      return naiveTimeMatch[1];
    }
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return getLocalTime24(parsed);
    }
  }

  if (tx.createdAt) {
    const created = new Date(tx.createdAt);
    if (!Number.isNaN(created.getTime())) {
      return getLocalTime24(created);
    }
  }

  return null;
}

/**
 * Combines a `'YYYY-MM-DD'` calendar date and `'HH:MM'` 24-hour time into a valid ISO-8601
 * UTC timestamp representing that local date and time.
 */
export function combineDateAndTimeToIso(dateStr: string, time24: string): string {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const [hStr, minStr] = time24.split(':');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const hour = Number(hStr);
  const minute = Number(minStr);

  if (
    Number.isFinite(year) &&
    Number.isFinite(month) &&
    Number.isFinite(day) &&
    Number.isFinite(hour) &&
    Number.isFinite(minute)
  ) {
    return new Date(year, month - 1, day, hour, minute, 0, 0).toISOString();
  }

  return new Date().toISOString();
}

/**
 * Formats `'YYYY-MM-DD'` or full ISO timestamp as `'09 Dec'` (or `'09 Dec 2026'` when `includeYear`).
 */
export function formatDisplayDate(
  tx: Pick<Transaction, 'date'>,
  includeYear = false,
): string {
  const dateKey = getTransactionDateKey(tx);
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const monthIdx = Number(parts[1]) - 1;
  const day = parts[2].padStart(2, '0');
  const monthLabel = MONTHS_SHORT[monthIdx] ?? parts[1];
  return includeYear ? `${day} ${monthLabel} ${parts[0]}` : `${day} ${monthLabel}`;
}

/**
 * Validates strict 24-hour `HH:MM` time strings (`00:00` through `23:59`).
 */
export function isValidTime24(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim());
}

/**
 * Compares two transactions newest-first by their full timestamp (`tx.date`).
 */
export function compareTransactionsDesc(a: Transaction, b: Transaction): number {
  const dateA = getTransactionDateKey(a);
  const dateB = getTransactionDateKey(b);
  if (dateA !== dateB) {
    return dateB.localeCompare(dateA);
  }
  const timeA = getTransactionTime24(a) ?? '00:00';
  const timeB = getTransactionTime24(b) ?? '00:00';
  return timeB.localeCompare(timeA);
}
