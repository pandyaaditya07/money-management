/**
 * Business-mode data types (v2.0.0 Phase 1).
 *
 * Intentionally isolated from Job-mode types in `budget.ts`.
 * Phase 2 will extend this model with real business workflows.
 */

export type Profession = 'job' | 'business';

export interface BusinessProfile {
  businessName: string;
  industry: string;
  notes: string;
}

export interface BusinessWorkspaceState {
  /** Schema version for safe future migrations. */
  version: 1;
  profile: BusinessProfile;
  /** Placeholder for Phase 2 records; kept isolated from Job transactions. */
  records: unknown[];
  updatedAt: string;
}

export const DEFAULT_BUSINESS_PROFILE: Readonly<BusinessProfile> = {
  businessName: '',
  industry: '',
  notes: '',
};

export function createDefaultBusinessWorkspaceState(): BusinessWorkspaceState {
  return {
    version: 1,
    profile: { ...DEFAULT_BUSINESS_PROFILE },
    records: [],
    updatedAt: new Date().toISOString(),
  };
}
