import type { BusinessWorkspaceState } from '../types/business.ts';
import { formatINR } from './budgetEngine.ts';

export interface BusinessMonthlyPoint {
  month: string; // YYYY-MM
  label: string; // Jan etc
  income: number; // sales revenue
  spending: number; // raw material/import purchases + salaries paid
  netProfit: number; // income - spending
}

export interface BusinessProductProfitRow {
  name: string;
  revenue: number;
  margin: number; // informational sell-cost sum
  units: number;
}

function inMonth(iso: string, month: string): boolean {
  return iso.slice(0, 7) === month;
}

function inYear(iso: string, year: string): boolean {
  return iso.slice(0, 4) === year;
}

export function getYearMonths(year: string): string[] {
  return Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
}

export function monthShortLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y || 2000, (m || 1) - 1, 1).toLocaleString('en-IN', { month: 'short' });
}

export function monthLongLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y || 2000, (m || 1) - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
}

export function buildBusinessMonthlySeries(state: BusinessWorkspaceState, year: string): BusinessMonthlyPoint[] {
  const months = getYearMonths(year);
  return months.map((month) => {
    const income = state.sales.filter((s) => inMonth(s.date, month)).reduce((a, s) => a + s.sellPrice, 0);
    const purchases = state.purchases.filter((p) => inMonth(p.date, month)).reduce((a, p) => a + p.costAmount, 0);
    const salaries = (state.salaryPayments ?? []).filter((s) => inMonth(s.date, month)).reduce((a, s) => a + s.amount, 0);
    const spending = purchases + salaries;
    return {
      month,
      label: monthShortLabel(month),
      income,
      spending,
      netProfit: income - spending,
    };
  });
}

export function sumSeries(points: readonly BusinessMonthlyPoint[]): { income: number; spending: number; netProfit: number } {
  return points.reduce(
    (acc, p) => ({
      income: acc.income + p.income,
      spending: acc.spending + p.spending,
      netProfit: acc.netProfit + p.netProfit,
    }),
    { income: 0, spending: 0, netProfit: 0 },
  );
}

export function hasAnyNonZero(points: readonly BusinessMonthlyPoint[]): boolean {
  return points.some((p) => p.income !== 0 || p.spending !== 0 || p.netProfit !== 0);
}

export function buildTopProducts(state: BusinessWorkspaceState, year?: string): BusinessProductProfitRow[] {
  const map = new Map<string, BusinessProductProfitRow>();
  for (const s of state.sales) {
    if (year && !inYear(s.date, year)) continue;
    const name = s.productName.trim() || 'Unnamed product';
    const prev = map.get(name) ?? { name, revenue: 0, margin: 0, units: 0 };
    prev.revenue += s.sellPrice;
    prev.margin += s.sellPrice - s.costPrice;
    prev.units += 1;
    map.set(name, prev);
  }
  return Array.from(map.values()).sort((a, b) => b.margin - a.margin || b.revenue - a.revenue);
}

export function formatCompactINR(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 10000000) {
    const cr = abs / 10000000;
    return `${sign}₹${Number.isInteger(cr) ? cr : cr.toFixed(1)}Cr`;
  }
  if (abs >= 100000) {
    const lakhs = abs / 100000;
    return `${sign}₹${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)}L`;
  }
  if (abs >= 1000) {
    const k = abs / 1000;
    return `${sign}₹${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `${sign}₹${abs}`;
}

export function formatAxisINR(value: number): string {
  // for recharts ticks - compact
  return formatCompactINR(value);
}

export function formatTooltipINR(value: number): string {
  return formatINR(value);
}
