import type {
  BusinessOwnerDrawEntry,
  BusinessPurchaseEntry,
  BusinessSaleEntry,
  BusinessWorkspaceState,
} from '../types/business.ts';
import { formatINR } from './budgetEngine.ts';

export interface BusinessMetrics {
  openingCashBalance: number;
  salesRevenue: number;
  rawMaterialPurchases: number;
  salariesPaid: number; // Phase 3 (default 0)
  ownerDraws: number;
  /** Cash/Net Profit = Sales Revenue - Raw Material/Import Purchases - Salaries Paid */
  netProfit: number;
  /** Cash balance = Opening + Sales Revenue - Raw Material/Import Purchases - Salaries Paid - Owner Draws */
  cashBalance: number;
  itemMarginTotal: number; // informational only (sell-cost), not used in cash/profit
}

function sum(nums: number[]): number {
  return nums.reduce((a, b) => a + b, 0);
}

function inMonth(iso: string, month: string): boolean {
  // month is YYYY-MM
  return iso.slice(0, 7) === month;
}

function inYear(iso: string, year: string): boolean {
  return iso.slice(0, 4) === year;
}

export function calculateBusinessMetrics(
  state: BusinessWorkspaceState,
  opts?: { month?: string; year?: string; productName?: string | null },
): BusinessMetrics {
  const month = opts?.month;
  const year = opts?.year;
  const product = opts?.productName?.trim() || null;

  const sales = state.sales.filter((s) => {
    if (month && !inMonth(s.date, month)) return false;
    if (year && !inYear(s.date, year)) return false;
    if (product && s.productName !== product) return false;
    return true;
  });
  // Purchases/owner draws/salaries are business-level (not per product) unless we later add allocation.
  // For product filter, we only scope sales/margins; cash/profit remain business-wide when no product filter is applied.
  const scopeBusiness = !product;
  const purchases = state.purchases.filter((p) => {
    if (month && !inMonth(p.date, month)) return false;
    if (year && !inYear(p.date, year)) return false;
    return scopeBusiness;
  });
  const ownerDraws = state.ownerDraws.filter((d) => {
    if (month && !inMonth(d.date, month)) return false;
    if (year && !inYear(d.date, year)) return false;
    return scopeBusiness;
  });
  const salaries = (state.salaryPayments ?? []).filter((s) => {
    if (month && !inMonth(s.date, month)) return false;
    if (year && !inYear(s.date, year)) return false;
    return scopeBusiness;
  });

  const salesRevenue = sum(sales.map((s) => s.sellPrice));
  const rawMaterialPurchases = sum(purchases.map((p) => p.costAmount));
  const salariesPaid = sum(salaries.map((s) => s.amount));
  const ownerDrawsTotal = sum(ownerDraws.map((d) => d.amount));
  const itemMarginTotal = sum(sales.map((s) => s.sellPrice - s.costPrice));

  // IMPORTANT: net profit uses sales revenue minus purchases/salaries ONLY.
  // Item cost price is informational margin and MUST NOT be subtracted again.
  const netProfit = salesRevenue - rawMaterialPurchases - salariesPaid;
  const openingCashBalance = state.profile.openingCashBalance || 0;
  const cashBalance = openingCashBalance + salesRevenue - rawMaterialPurchases - salariesPaid - ownerDrawsTotal;

  return {
    openingCashBalance,
    salesRevenue,
    rawMaterialPurchases,
    salariesPaid,
    ownerDraws: ownerDrawsTotal,
    netProfit,
    cashBalance,
    itemMarginTotal,
  };
}

export function getBusinessProductNames(state: BusinessWorkspaceState): string[] {
  const set = new Set<string>();
  for (const s of state.sales) {
    const name = s.productName.trim();
    if (name) set.add(name);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function formatSignedINR(amount: number): string {
  if (amount > 0) return `+${formatINR(amount)}`;
  return formatINR(amount); // formatINR already handles negative sign
}

export function monthKeyFromIso(iso: string): string {
  return iso.slice(0, 7);
}

export function yearFromIso(iso: string): string {
  return iso.slice(0, 4);
}

export type { BusinessSaleEntry, BusinessPurchaseEntry, BusinessOwnerDrawEntry };
