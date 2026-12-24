import type { BusinessWorkspaceState } from '../types/business.ts';
import { createDefaultBusinessWorkspaceState } from '../types/business.ts';
import { isSupabaseConfigured, supabase } from '../lib/supabase.ts';

const BUSINESS_STORAGE_PREFIX = 'money_management_business_workspace_v1';

function getStorageKey(userId: string): string {
  return `${BUSINESS_STORAGE_PREFIX}:${userId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function normalizeState(raw: unknown): BusinessWorkspaceState {
  const base = createDefaultBusinessWorkspaceState();
  if (!isRecord(raw)) return base;

  const profile = isRecord(raw.profile) ? raw.profile : {};
  const records = Array.isArray(raw.records) ? raw.records : [];
  const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt;

  return {
    version: 1,
    profile: {
      businessName:
        typeof profile.businessName === 'string' ? profile.businessName : base.profile.businessName,
      industry: typeof profile.industry === 'string' ? profile.industry : base.profile.industry,
      notes: typeof profile.notes === 'string' ? profile.notes : base.profile.notes,
    },
    records,
    updatedAt,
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
 * Fallback: localStorage. This keeps Phase 1 functional without requiring a new table.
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
    // If cloud has never been set (default empty) but local has data, prefer local.
    const cloudIsEmpty =
      cloud.records.length === 0 &&
      !cloud.profile.businessName &&
      !cloud.profile.industry &&
      !cloud.profile.notes;
    const localHasData =
      local.records.length > 0 ||
      !!local.profile.businessName ||
      !!local.profile.industry ||
      !!local.profile.notes;

    const resolved = cloudIsEmpty && localHasData ? local : cloud;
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
