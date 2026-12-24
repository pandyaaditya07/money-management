import { AlertCircle, Building2, Loader2, LogOut, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { BusinessProfile } from '../types/business.ts';
import { parseAmountInput } from '../utils/budgetEngine.ts';

interface BusinessProfileModalProps {
  isOpen: boolean;
  /** When true, the card blocks the Business workspace until a business name is saved. */
  blocking?: boolean;
  profile: BusinessProfile;
  onSave: (profile: BusinessProfile) => void | Promise<void>;
  onClose?: () => void;
  onSignOut?: () => void;
}

export function BusinessProfileModal({
  isOpen,
  blocking = false,
  profile,
  onSave,
  onClose,
  onSignOut,
}: BusinessProfileModalProps) {
  const [businessName, setBusinessName] = useState(profile.businessName);
  const [openingCash, setOpeningCash] = useState(String(profile.openingCashBalance ?? 0));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || blocking) return;
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose?.();
    }
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [blocking, isOpen, onClose]);

  if (!isOpen) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    const trimmedName = businessName.trim();
    if (!trimmedName) {
      setErrorMsg('Business name is required. Please enter your business name.');
      return;
    }
    const parsedOpening = openingCash.trim() === '' ? 0 : parseAmountInput(openingCash);
    if (Number.isNaN(parsedOpening) || parsedOpening < 0) {
      setErrorMsg('Opening cash balance must be a valid non-negative amount.');
      return;
    }

    setIsSaving(true);
    try {
      await onSave({
        ...profile,
        businessName: trimmedName,
        openingCashBalance: parsedOpening,
      });
      if (!blocking) onClose?.();
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Unable to save your business profile.',
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={blocking ? 'Complete business profile' : 'Edit business profile'}
      className={
        blocking
          ? 'flex min-h-screen w-full items-center justify-center bg-[#090A0F] px-4 py-8'
          : 'fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm'
      }
      onMouseDown={(e) => {
        if (!blocking && e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full max-w-md rounded-[22px] border border-[#34D399]/25 bg-[#12151E] p-6 shadow-[0_28px_80px_rgba(0,0,0,0.75)] sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#34D399]/30 bg-[#0D241F] text-[#34D399]">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6EE7B7]">
                {blocking ? 'Required setup' : 'Workspace settings'}
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight text-white">
                {blocking ? 'Complete Your Business Profile' : 'Business Profile'}
              </h2>
            </div>
          </div>
          {!blocking && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close business profile"
              className="rounded-lg p-1.5 text-[#8A94A6] transition hover:bg-white/5 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#9CA3AF]">
          {blocking
            ? 'A business name is required before you can open the Business workspace. Add your opening cash balance below to start tracking your cash position.'
            : 'Update your business name and starting cash balance. Changes sync to your saved business workspace immediately.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#9CA3AF]">
              Business Name <span className="text-[#FB7185]">*</span>
            </span>
            <input
              type="text"
              autoFocus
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
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              placeholder="0"
              className="w-full rounded-xl border border-white/[0.1] bg-[#090A0F] px-3.5 py-2.5 text-sm text-white placeholder:text-[#4B5563] outline-none focus:border-[#34D399]/60"
            />
          </label>

          <div className="rounded-xl border border-[#3B82F6]/15 bg-[#0F1726] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#9CA3AF]">
            <span className="font-semibold text-[#BFDBFE]">Cash-only starting balance.</span>{' '}
            Opening cash adds to your Business Cash / Balance only — it{' '}
            <span className="text-[#E5E7EB]">never affects monthly or YTD net profit</span>.
            Defaults to ₹0.
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#F43F5E]/40 bg-[#2A121A] p-3 text-xs text-[#FCA5A5]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FB7185]" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            {blocking && onSignOut ? (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium text-[#9CA3AF] transition hover:text-[#FB7185] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#16A34A] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#15803D] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              {blocking ? 'Save & Continue' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
