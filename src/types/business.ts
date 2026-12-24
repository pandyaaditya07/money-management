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

export interface BusinessEmployee {
  id: string;
  employee_name: string;
  /** Date of birth (YYYY-MM-DD). */
  date_of_birth: string;
  /** Join date (YYYY-MM-DD). */
  join_date: string;
  email_ID: string;
  phone_number: string;
  /** Residential address (required before generating a new salary slip). */
  address: string;
  /** Monthly salary amount (₹). */
  salary: number;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessSalaryPayment {
  id: string;
  amount: number;
  /** ISO date-time of deduction/generation. */
  date: string;
  note?: string;
  createdAt: string;
  /** Links to an immutable salary slip when generated via Payroll. */
  slipId?: string;
  employeeId?: string;
}

export interface BusinessSalarySlip {
  id: string;
  employeeId: string;
  /** Month key for the slip (YYYY-MM). Enforced unique per employee. */
  month: string;
  /** Human label like "December 2026" (for display/PDF). */
  monthLabel: string;
  /** Salary amount deducted at generation time (snapshot). */
  amount: number;
  /** ISO date-time when slip was generated (deduction moment). */
  generatedAt: string;
  /** Immutable snapshot for PDF/rendering even if employee record is later edited. */
  employeeSnapshot: {
    employee_name: string;
    date_of_birth: string;
    join_date: string;
    email_ID: string;
    phone_number: string;
    /** Captured on new slips; legacy slips may not have one. */
    address?: string;
    salary: number;
  };
  /** Business name at generation time; PDF falls back to the current profile name. */
  businessNameSnapshot?: string;
  /** Explicit immutability marker. */
  immutable: true;
}

export interface BusinessWorkspaceState {
  /** Schema version for safe future migrations. */
  version: 2;
  profile: BusinessProfile;
  sales: BusinessSaleEntry[];
  purchases: BusinessPurchaseEntry[];
  ownerDraws: BusinessOwnerDrawEntry[];
  /** Salary payment ledger (deducts from cash/net profit). Slips add entries here. */
  salaryPayments: BusinessSalaryPayment[];
  /** Phase 3: employees master records. */
  employees: BusinessEmployee[];
  /** Phase 3: immutable monthly salary slips (max 1 per employee per month). */
  salarySlips: BusinessSalarySlip[];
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
    employees: [],
    salarySlips: [],
    updatedAt: new Date().toISOString(),
  };
}
