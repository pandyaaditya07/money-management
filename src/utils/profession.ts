import type { User } from '@supabase/supabase-js';
import type { Profession } from '../types/business.ts';
import { supabase } from '../lib/supabase.ts';

const PROFESSION_STORAGE_PREFIX = 'money_management_profession_v1';
const PENDING_PROFESSION_STORAGE_PREFIX = 'money_management_pending_profession_v1';

export function isProfession(value: unknown): value is Profession {
  return value === 'job' || value === 'business';
}

export function getProfessionStorageKey(userId: string): string {
  return `${PROFESSION_STORAGE_PREFIX}:${userId}`;
}

export function readCachedProfession(userId: string): Profession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getProfessionStorageKey(userId));
    return isProfession(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function cacheProfession(userId: string, profession: Profession): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getProfessionStorageKey(userId), profession);
  } catch {
    // Ignore storage write failures (private mode/quota); Supabase metadata remains source of truth when available.
  }
}

export function clearCachedProfession(userId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getProfessionStorageKey(userId));
  } catch {
    // Ignore.
  }
}

/** Reads profession from Supabase auth user metadata (primary cloud field). */
export function readProfessionFromUser(user: User | null): Profession | null {
  const value = user?.user_metadata?.profession;
  return isProfession(value) ? value : null;
}

/**
 * Resolves profession for an authenticated user.
 * Priority: Supabase user metadata -> localStorage fallback.
 */
export function resolveUserProfession(user: User): Profession | null {
  return readProfessionFromUser(user) ?? readCachedProfession(user.id);
}

/**
 * Persists profession to Supabase user metadata and caches locally.
 * Local cache is written first so reload/offline still works.
 */
export async function persistUserProfession(userId: string, profession: Profession): Promise<void> {
  cacheProfession(userId, profession);

  if (!supabase) return;

  const { error } = await supabase.auth.updateUser({
    data: { profession },
  });

  if (error) {
    throw error;
  }
}

export function professionLabel(profession: Profession): string {
  return profession === 'job' ? 'Job' : 'Business';
}


export function getPendingProfessionStorageKey(email: string): string {
  return `${PENDING_PROFESSION_STORAGE_PREFIX}:${email.trim().toLowerCase()}`;
}

export function readPendingProfession(email: string | null | undefined): Profession | null {
  if (typeof window === 'undefined' || !email) return null;
  try {
    const raw = window.localStorage.getItem(getPendingProfessionStorageKey(email));
    return isProfession(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function clearPendingProfession(email: string | null | undefined): void {
  if (typeof window === 'undefined' || !email) return;
  try {
    window.localStorage.removeItem(getPendingProfessionStorageKey(email));
  } catch {
    // Ignore.
  }
}
