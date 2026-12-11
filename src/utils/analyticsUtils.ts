import type { BucketType, Transaction } from '../types/budget.ts';
import {
  formatDisplayDate,
  formatShortMonthYear,
  getTransactionDateKey,
  getTransactionTime24,
} from './dateUtils.ts';

export interface CumulativeTrendPoint {
  id: string;
  shortLabel: string;
  fullDateTime: string;
  entryTitle: string | null;
  entryAmount: number | null;
  entryBucket: BucketType | null;
  overall: number;
  needs: number;
  wants: number;
  savings: number;
}

/**
 * Compares two transactions chronologically ascending (oldest first) by date,
 * 24-hour time, and creation timestamp.
 */
function compareTransactionsAsc(a: Transaction, b: Transaction): number {
  const dateA = getTransactionDateKey(a);
  const dateB = getTransactionDateKey(b);
  if (dateA !== dateB) {
    return dateA.localeCompare(dateB);
  }

  const timeA = getTransactionTime24(a) ?? '00:00';
  const timeB = getTransactionTime24(b) ?? '00:00';
  if (timeA !== timeB) {
    return timeA.localeCompare(timeB);
  }

  const createdA = a.createdAt ?? '';
  const createdB = b.createdAt ?? '';
  if (createdA !== createdB) {
    return createdA.localeCompare(createdB);
  }

  return a.id.localeCompare(b.id);
}

/**
 * Builds chronological cumulative spending & allocation data points within `selectedMonth`
 * for all 4 series: Overall Net (`needs + wants + savings`), Needs, Wants, and Savings.
 * Prepends a `₹0` month-start baseline so even single-entry months render a clear slope.
 */
export function buildCumulativeMonthSeries(
  selectedMonth: string,
  monthTransactions: readonly Transaction[],
): CumulativeTrendPoint[] {
  if (monthTransactions.length === 0) {
    return [];
  }

  const sortedAsc = [...monthTransactions].sort(compareTransactionsAsc);

  const points: CumulativeTrendPoint[] = [
    {
      id: 'month-baseline',
      shortLabel: 'Start',
      fullDateTime: `${formatShortMonthYear(selectedMonth)} • Month Start`,
      entryTitle: null,
      entryAmount: null,
      entryBucket: null,
      overall: 0,
      needs: 0,
      wants: 0,
      savings: 0,
    },
  ];

  let needs = 0;
  let wants = 0;
  let savings = 0;

  for (const tx of sortedAsc) {
    const amount = Number.isFinite(tx.amount) && tx.amount > 0 ? tx.amount : 0;

    if (tx.bucket === 'needs') {
      needs += amount;
    } else if (tx.bucket === 'wants') {
      wants += amount;
    } else {
      savings += amount;
    }

    const overall = needs + wants + savings;
    const shortDate = formatDisplayDate(tx, false);
    const fullDate = formatDisplayDate(tx, true);
    const time24 = getTransactionTime24(tx);

    points.push({
      id: tx.id,
      shortLabel: time24 ? `${shortDate} ${time24}` : shortDate,
      fullDateTime: time24 ? `${fullDate} • ${time24}` : fullDate,
      entryTitle: tx.title,
      entryAmount: amount,
      entryBucket: tx.bucket,
      overall,
      needs,
      wants,
      savings,
    });
  }

  return points;
}
