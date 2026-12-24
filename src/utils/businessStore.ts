import type {
  BusinessEmployee,
  BusinessOwnerDrawEntry,
  BusinessPurchaseEntry,
  BusinessSalaryPayment,
  BusinessSalarySlip,
  BusinessSaleEntry,
  BusinessWorkspaceState,
} from '../types/business.ts';
import { createDefaultBusinessWorkspaceState } from '../types/business.ts';
import { isSupabaseConfigured, supabase } from '../lib/supabase.ts';

const BUSINESS_STORAGE_PREFIX = 'money_management_business_workspace_v1';

function getStorageKey(userId: string): string {
  return `${BUSINESS_STORAGE_PREFIX}:${userId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNonNegativeNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function normalizeSales(raw: unknown): BusinessSaleEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: BusinessSaleEntry[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = asString(item.id).trim();
    const productName = asString(item.productName).trim();
    const date = asString(item.date).trim();
    if (!id || !productName || !date) continue;
    out.push({
      id,
      productName,
      sellPrice: asNonNegativeNumber(item.sellPrice),
      costPrice: asNonNegativeNumber(item.costPrice),
      date,
      notes: asString(item.notes).trim() || undefined,
      createdAt: asString(item.createdAt) || date,
    });
  }
  return out;
}

function normalizePurchases(raw: unknown): BusinessPurchaseEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: BusinessPurchaseEntry[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = asString(item.id).trim();
    const itemDescription = asString(item.itemDescription).trim();
    const date = asString(item.date).trim();
    if (!id || !itemDescription || !date) continue;
    out.push({
      id,
      itemDescription,
      costAmount: asNonNegativeNumber(item.costAmount),
      date,
      notes: asString(item.notes).trim() || undefined,
      createdAt: asString(item.createdAt) || date,
    });
  }
  return out;
}

function normalizeOwnerDraws(raw: unknown): BusinessOwnerDrawEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: BusinessOwnerDrawEntry[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = asString(item.id).trim();
    const date = asString(item.date).trim();
    if (!id || !date) continue;
    out.push({
      id,
      amount: asNonNegativeNumber(item.amount),
      date,
      note: asString(item.note).trim() || undefined,
      createdAt: asString(item.createdAt) || date,
    });
  }
  return out;
}

function normalizeEmployees(raw: unknown): BusinessEmployee[] {
  if (!Array.isArray(raw)) return [];
  const out: BusinessEmployee[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = asString(item.id).trim();
    const employee_name = asString(item.employee_name).trim();
    const join_date = asString(item.join_date).trim();
    if (!id || !employee_name || !join_date) continue;
    out.push({
      id,
      employee_name,
      date_of_birth: asString(item.date_of_birth).trim(),
      join_date,
      email_ID: asString(item.email_ID).trim(),
      phone_number: asString(item.phone_number).trim(),
      address: asString(item.address).trim(),
      salary: asNonNegativeNumber(item.salary),
      createdAt: asString(item.createdAt) || new Date().toISOString(),
      updatedAt: asString(item.updatedAt) || asString(item.createdAt) || new Date().toISOString(),
    });
  }
  return out;
}

function normalizeSalaryPayments(raw: unknown): BusinessSalaryPayment[] {
  if (!Array.isArray(raw)) return [];
  const out: BusinessSalaryPayment[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = asString(item.id).trim();
    const date = asString(item.date).trim();
    if (!id || !date) continue;
    const slipId = asString(item.slipId).trim() || undefined;
    const employeeId = asString(item.employeeId).trim() || undefined;
    out.push({
      id,
      amount: asNonNegativeNumber(item.amount),
      date,
      note: asString(item.note).trim() || undefined,
      createdAt: asString(item.createdAt) || date,
      ...(slipId ? { slipId } : {}),
      ...(employeeId ? { employeeId } : {}),
    });
  }
  return out;
}

function normalizeSalarySlips(raw: unknown): BusinessSalarySlip[] {
  if (!Array.isArray(raw)) return [];
  const out: BusinessSalarySlip[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = asString(item.id).trim();
    const employeeId = asString(item.employeeId).trim();
    const month = asString(item.month).trim();
    const monthLabel = asString(item.monthLabel).trim();
    const generatedAt = asString(item.generatedAt).trim();
    if (!id || !employeeId || !month || !generatedAt) continue;
    const snap = isRecord(item.employeeSnapshot) ? item.employeeSnapshot : {};
    const employee_name = asString(snap.employee_name).trim();
    if (!employee_name) continue;
    out.push({
      id,
      employeeId,
      month,
      monthLabel: monthLabel || month,
      amount: asNonNegativeNumber(item.amount),
      generatedAt,
      employeeSnapshot: {
        employee_name,
        date_of_birth: asString(snap.date_of_birth).trim(),
        join_date: asString(snap.join_date).trim(),
        email_ID: asString(snap.email_ID).trim(),
        phone_number: asString(snap.phone_number).trim(),
        address: asString(snap.address).trim() || undefined,
        salary: asNonNegativeNumber(snap.salary),
      },
      ...(asString(item.businessNameSnapshot).trim()
        ? { businessNameSnapshot: asString(item.businessNameSnapshot).trim() }
        : {}),
      immutable: true,
    });
  }
  return out;
}

function normalizeState(raw: unknown): BusinessWorkspaceState {
  const base = createDefaultBusinessWorkspaceState();
  if (!isRecord(raw)) return base;

  const profile = isRecord(raw.profile) ? raw.profile : {};
  // Migrate v1 placeholder records (unknown[]) by ignoring them; v2 uses typed arrays.
  const sales = normalizeSales(raw.sales);
  const purchases = normalizePurchases(raw.purchases);
  const ownerDraws = normalizeOwnerDraws(raw.ownerDraws);
  const salaryPayments = normalizeSalaryPayments(raw.salaryPayments);
  const employees = normalizeEmployees(raw.employees);
  const salarySlips = normalizeSalarySlips(raw.salarySlips);

  return {
    version: 2,
    profile: {
      businessName: asString(profile.businessName, base.profile.businessName),
      industry: asString(profile.industry, base.profile.industry),
      notes: asString(profile.notes, base.profile.notes),
      openingCashBalance: asNonNegativeNumber(
        profile.openingCashBalance,
        base.profile.openingCashBalance,
      ),
    },
    sales,
    purchases,
    ownerDraws,
    salaryPayments,
    employees,
    salarySlips,
    updatedAt: asString(raw.updatedAt, base.updatedAt),
  };
}

export function loadLocalBusinessWorkspace(userId: string): BusinessWorkspaceState {
  if (typeof window === 'undefined') return createDefaultBusinessWorkspaceState();
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    if (!raw) return createDefaultBusinessWorkspaceState();
    return normalizeState(JSON.parse(raw) as unknown);
  } catch {
    return createDefaultBusinessWorkspaceState();
  }
}

export function saveLocalBusinessWorkspace(userId: string, state: BusinessWorkspaceState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(userId), JSON.stringify(state));
  } catch {
    // Ignore storage write failures; caller may still attempt cloud sync.
  }
}

export function clearLocalBusinessWorkspace(userId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getStorageKey(userId));
  } catch {
    // Ignore.
  }
}

/**
 * Loads business workspace. Primary source: Supabase user metadata key `business_workspace`.
 * Fallback: localStorage. This keeps Phase 2 functional without requiring a new table.
 */
export async function loadBusinessWorkspace(userId: string): Promise<BusinessWorkspaceState> {
  const local = loadLocalBusinessWorkspace(userId);

  if (!supabase || !isSupabaseConfigured) {
    return local;
  }

  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user || data.user.id !== userId) {
      return local;
    }

    const cloud = normalizeState(data.user.user_metadata?.business_workspace);
    // Prefer cloud when it has any business data; otherwise prefer local if local has data.
    const hasData = (s: BusinessWorkspaceState) =>
      s.sales.length > 0 ||
      s.purchases.length > 0 ||
      s.ownerDraws.length > 0 ||
      s.salaryPayments.length > 0 ||
      s.employees.length > 0 ||
      s.salarySlips.length > 0 ||
      s.profile.openingCashBalance > 0 ||
      !!s.profile.businessName ||
      !!s.profile.industry ||
      !!s.profile.notes;
    const cloudHasData = hasData(cloud);
    const localHasData = hasData(local);

    const resolved = cloudHasData ? cloud : localHasData ? local : cloud;
    saveLocalBusinessWorkspace(userId, resolved);
    return resolved;
  } catch {
    return local;
  }
}

/**
 * Persists business workspace to localStorage (always) and Supabase user metadata (when configured).
 * Job-mode workspace/state is never touched.
 */
export async function persistBusinessWorkspace(
  userId: string,
  state: BusinessWorkspaceState,
): Promise<void> {
  const next: BusinessWorkspaceState = {
    ...normalizeState(state),
    updatedAt: new Date().toISOString(),
  };
  saveLocalBusinessWorkspace(userId, next);

  if (!supabase || !isSupabaseConfigured) return;

  const { error } = await supabase.auth.updateUser({
    data: { business_workspace: next },
  });

  if (error) {
    throw error;
  }
}

/**
 * Short-lived local hint for the email-confirmation registration flow.
 * Carries the required Business profile until the user's first verified sign-in,
 * when App.tsx promotes it into the persisted business workspace.
 */
const PENDING_BUSINESS_PROFILE_PREFIX = 'money_management_pending_business_v1';

export interface PendingBusinessProfile {
  businessName: string;
  openingCashBalance: number;
}

function getPendingBusinessKey(email: string): string {
  return `${PENDING_BUSINESS_PROFILE_PREFIX}:${email.trim().toLowerCase()}`;
}

export function savePendingBusinessProfile(
  email: string,
  profile: PendingBusinessProfile,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getPendingBusinessKey(email), JSON.stringify(profile));
  } catch {
    // Ignore local cache failures.
  }
}

export function readPendingBusinessProfile(email: string | null | undefined): PendingBusinessProfile | null {
  if (typeof window === 'undefined' || !email) return null;
  try {
    const raw = window.localStorage.getItem(getPendingBusinessKey(email));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed)) return null;
    const businessName = asString(parsed.businessName).trim();
    if (!businessName) return null;
    return {
      businessName,
      openingCashBalance: asNonNegativeNumber(parsed.openingCashBalance, 0),
    };
  } catch {
    return null;
  }
}

export function clearPendingBusinessProfile(email: string | null | undefined): void {
  if (typeof window === 'undefined' || !email) return;
  try {
    window.localStorage.removeItem(getPendingBusinessKey(email));
  } catch {
    // Ignore.
  }
}
