/**
 * Business-mode data types (v2.0.0).
 *
 * Intentionally isolated from Job-mode types in `budget.ts`.
 * Phase 2 adds sales/purchases/owner draws. Phase 3 will add salaries.
 */

export type Profession = 'job' | 'business';

export interface BusinessProfile {
  businessName: string;
  industry: string;
  notes: string;
  /** Opening cash/capital balance (₹). Used for cash balance; does not affect net profit. */
  openingCashBalance: number;
}

export interface BusinessSaleEntry {
  id: string;
  /** Product/machine name (required). */
  productName: string;
  /** Sales revenue received (required). */
  sellPrice: number;
  /** Informational item cost (required). NOT subtracted from cash/net profit (no double counting). */
  costPrice: number;
  /** ISO date-time. */
  date: string;
  notes?: string;
  createdAt: string;
}

export interface BusinessPurchaseEntry {
  id: string;
  /** Raw material / import item description (required). */
  itemDescription: string;
  /** Cost amount (required). Reduces cash and net profit. */
  costAmount: number;
  /** ISO date-time. */
  date: string;
  notes?: string;
  createdAt: string;
}

export interface BusinessOwnerDrawEntry {
  id: string;
  /** Amount withdrawn by owner (required). Reduces cash only. */
  amount: number;
  /** ISO date-time. */
  date: string;
  note?: string;
  createdAt: string;
}

export interface BusinessWorkspaceState {
  /** Schema version for safe future migrations. */
  version: 2;
  profile: BusinessProfile;
  sales: BusinessSaleEntry[];
  purchases: BusinessPurchaseEntry[];
  ownerDraws: BusinessOwnerDrawEntry[];
  /** Phase 3 will populate salary payments; kept explicit for formula clarity. */
  salaryPayments: Array<{ id: string; amount: number; date: string; note?: string; createdAt: string }>;
  updatedAt: string;
}

export const DEFAULT_BUSINESS_PROFILE: Readonly<BusinessProfile> = {
  businessName: '',
  industry: '',
  notes: '',
  openingCashBalance: 0,
};

export function createDefaultBusinessWorkspaceState(): BusinessWorkspaceState {
  return {
    version: 2,
    profile: { ...DEFAULT_BUSINESS_PROFILE },
    sales: [],
    purchases: [],
    ownerDraws: [],
    salaryPayments: [],
    updatedAt: new Date().toISOString(),
  };
}
