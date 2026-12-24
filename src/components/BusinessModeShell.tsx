import { Building2, Sparkles } from 'lucide-react';
import type { BusinessWorkspaceState } from '../types/business.ts';

interface BusinessModeShellProps {
  username: string | null;
  workspace: BusinessWorkspaceState;
}

export function BusinessModeShell({ username, workspace }: BusinessModeShellProps) {
  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-white/[0.08] bg-[#12151E] p-6 shadow-[0_18px_50px_rgba(0,0,0,0.45)] sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#34D399]/25 bg-[#0D241F] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6EE7B7]">
              <Building2 className="h-3.5 w-3.5" />
              Business Mode
            </div>
            <h2 className="mt-4 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {username ? `${username}'s Business Workspace` : 'Business Workspace'}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#9CA3AF]">
              This is a clean, isolated Business mode shell. Your Job mode budget data stays untouched
              and will appear exactly as before when you switch back.
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#090A0F] px-4 py-3 text-xs text-[#9CA3AF]">
            <p className="font-medium text-[#CBD5E1]">Workspace status</p>
            <p className="mt-1">Phase 1 foundation ready</p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-white/[0.07] bg-[#090A0F] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A94A6]">
              Business Profile
            </p>
            <p className="mt-2 text-sm text-[#E5E7EB]">
              {workspace.profile.businessName || 'No business name yet'}
            </p>
            <p className="mt-1 text-xs text-[#8A94A6]">
              {workspace.profile.industry || 'Industry not set'}
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.07] bg-[#090A0F] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A94A6]">
              Records
            </p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-white">{workspace.records.length}</p>
            <p className="mt-1 text-xs text-[#8A94A6]">Business records (Phase 2)</p>
          </div>
          <div className="rounded-2xl border border-dashed border-[#34D399]/25 bg-[#0B1715] p-4">
            <div className="flex items-center gap-2 text-[#6EE7B7]">
              <Sparkles className="h-4 w-4" />
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em]">Coming in Phase 2</p>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#A7F3D0]">
              Business income/expense tracking, invoices, and business-specific reports will plug into
              this isolated store.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-white/[0.06] bg-[#10131B] p-5">
        <h3 className="text-sm font-semibold text-white">Data isolation</h3>
        <p className="mt-2 text-sm leading-relaxed text-[#9CA3AF]">
          Business mode uses a separate local/cloud workspace (<code className="text-[#CBD5E1]">business_workspace</code>)
          and does not read or modify Job mode&apos;s <code className="text-[#CBD5E1]">budgetsByMonth</code> / transactions state.
        </p>
      </section>
    </div>
  );
}
