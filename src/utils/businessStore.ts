import type {
  BusinessOwnerDrawEntry,
  BusinessPurchaseEntry,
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

function normalizeState(raw: unknown): BusinessWorkspaceState {
  const base = createDefaultBusinessWorkspaceState();
  if (!isRecord(raw)) return base;

  const profile = isRecord(raw.profile) ? raw.profile : {};
  // Migrate v1 placeholder records (unknown[]) by ignoring them; v2 uses typed arrays.
  const sales = normalizeSales(raw.sales);
  const purchases = normalizePurchases(raw.purchases);
  const ownerDraws = normalizeOwnerDraws(raw.ownerDraws);
  const salaryPayments = Array.isArray(raw.salaryPayments)
    ? raw.salaryPayments
        .filter(isRecord)
        .map((s) => ({
          id: asString(s.id),
          amount: asNonNegativeNumber(s.amount),
          date: asString(s.date),
          note: asString(s.note).trim() || undefined,
          createdAt: asString(s.createdAt) || asString(s.date),
        }))
        .filter((s) => s.id && s.date)
    : [];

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
    const cloudHasData =
      cloud.sales.length > 0 ||
      cloud.purchases.length > 0 ||
      cloud.ownerDraws.length > 0 ||
      cloud.salaryPayments.length > 0 ||
      cloud.profile.openingCashBalance > 0 ||
      !!cloud.profile.businessName ||
      !!cloud.profile.industry ||
      !!cloud.profile.notes;
    const localHasData =
      local.sales.length > 0 ||
      local.purchases.length > 0 ||
      local.ownerDraws.length > 0 ||
      local.salaryPayments.length > 0 ||
      local.profile.openingCashBalance > 0 ||
      !!local.profile.businessName ||
      !!local.profile.industry ||
      !!local.profile.notes;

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
