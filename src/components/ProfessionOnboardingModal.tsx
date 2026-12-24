import { Briefcase, Building2, Loader2 } from 'lucide-react';
import { useState } from 'react';
import type { Profession } from '../types/business.ts';
import { parseAmountInput } from '../utils/budgetEngine.ts';

export interface BusinessOnboardingDetails {
  businessName: string;
  openingCashBalance: number;
}

interface ProfessionOnboardingModalProps {
  isSaving: boolean;
  onChoose: (profession: Profession, businessDetails?: BusinessOnboardingDetails) => Promise<void> | void;
}

export function ProfessionOnboardingModal({
  isSaving,
  onChoose,
}: ProfessionOnboardingModalProps) {
  const [selected, setSelected] = useState<Profession | null>(null);
  const [businessName, setBusinessName] = useState('');
  const [openingCashBalance, setOpeningCashBalance] = useState('0');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleContinue() {
    if (!selected || isSaving) return;
    setErrorMsg(null);

    if (selected === 'business') {
      const trimmedName = businessName.trim();
      if (!trimmedName) {
        setErrorMsg('Business name is required. Please enter your business name.');
        return;
      }
      const parsedCash = openingCashBalance.trim() === '' ? 0 : parseAmountInput(openingCashBalance);
      if (Number.isNaN(parsedCash) || parsedCash < 0) {
        setErrorMsg('Opening cash balance must be a valid non-negative amount.');
        return;
      }
      await onChoose('business', { businessName: trimmedName, openingCashBalance: parsedCash });
      return;
    }

    await onChoose('job');
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose your profession"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-[22px] border border-white/10 bg-[#12151E] p-6 shadow-[0_28px_80px_rgba(0,0,0,0.75)] sm:p-7">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#60A5FA]">
          One-time setup
        </p>
        <h2 className="mt-3 text-2xl font-bold tracking-tight text-white">
          Choose how you use Money Management
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#8A94A6]">
          This helps us open the right workspace for you. Your choice is saved to your account and
          can be switched later from the header.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => { setSelected('job'); setErrorMsg(null); }}
            disabled={isSaving}
            aria-pressed={selected === 'job'}
            className={`rounded-2xl border p-4 text-left transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-70 ${
              selected === 'job'
                ? 'border-[#3B82F6]/60 bg-[#142038] shadow-[inset_0_0_0_1px_rgba(59,130,246,0.3)]'
                : 'border-white/[0.08] bg-[#090A0F] hover:border-white/20'
            }`}
          >
            <div className="flex items-center gap-2">
              <Briefcase className={`h-5 w-5 ${selected === 'job' ? 'text-[#60A5FA]' : 'text-[#9CA3AF]'}`} />
              <span className="text-sm font-semibold text-white">Job</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#9CA3AF]">
              Salary-based budgeting, split rules, spending tracking, and reports.
            </p>
          </button>

          <button
            type="button"
            onClick={() => { setSelected('business'); setErrorMsg(null); }}
            disabled={isSaving}
            aria-pressed={selected === 'business'}
            className={`rounded-2xl border p-4 text-left transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-70 ${
              selected === 'business'
                ? 'border-[#34D399]/55 bg-[#0D241F] shadow-[inset_0_0_0_1px_rgba(52,211,153,0.25)]'
                : 'border-white/[0.08] bg-[#090A0F] hover:border-white/20'
            }`}
          >
            <div className="flex items-center gap-2">
              <Building2 className={`h-5 w-5 ${selected === 'business' ? 'text-[#34D399]' : 'text-[#9CA3AF]'}`} />
              <span className="text-sm font-semibold text-white">Business</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#9CA3AF]">
              Sales, raw material purchases, payroll, owner draws, and business reports.
            </p>
          </button>
        </div>

        {selected === 'business' && (
          <div className="mt-5 space-y-3 rounded-2xl border border-[#34D399]/20 bg-[#0B1714] p-4">
            <p className="text-xs font-semibold text-[#A7F3D0]">Business Setup</p>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[#9CA3AF]">
                Business Name <span className="text-[#FB7185]">*</span>
              </span>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Sharma Auto Parts"
                className="w-full rounded-xl border border-white/[0.1] bg-[#090A0F] px-3.5 py-2.5 text-sm text-white placeholder:text-[#4B5563] outline-none focus:border-[#34D399]/60"
                required
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[#9CA3AF]">
                Opening Cash Balance (₹)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={openingCashBalance}
                onChange={(e) => setOpeningCashBalance(e.target.value)}
                placeholder="0"
                className="w-full rounded-xl border border-white/[0.1] bg-[#090A0F] px-3.5 py-2.5 text-sm text-white placeholder:text-[#4B5563] outline-none focus:border-[#34D399]/60"
              />
            </label>
            <p className="text-[11px] leading-relaxed text-[#8A94A6]">
              Cash-only starting balance (defaults to ₹0). It adds to your Business Cash / Balance
              and <span className="text-[#E5E7EB]">never affects net profit</span>.
            </p>
          </div>
        )}

        {errorMsg && (
          <p role="alert" className="mt-3 text-xs font-medium text-[#FB7185]">
            {errorMsg}
          </p>
        )}

        <div className="mt-6 flex items-center justify-end">
          <button
            type="button"
            onClick={() => void handleContinue()}
            disabled={!selected || isSaving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{isSaving ? 'Saving...' : 'Continue'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
