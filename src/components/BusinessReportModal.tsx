import { FileDown, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import type { BusinessWorkspaceState } from '../types/business.ts';
import {
  countBusinessEntriesInMonth,
  countBusinessEntriesInYear,
  generateBusinessMonthlyPdf,
  generateBusinessYearlyPdf,
} from '../utils/businessReportPdf.ts';
import { formatMonthYearLabel, getYearOptions, MIN_SELECTABLE_YEAR, MONTHS_FULL } from '../utils/dateUtils.ts';

interface BusinessReportModalProps {
  isOpen: boolean;
  workspace: BusinessWorkspaceState;
  userName: string | null;
  onClose: () => void;
  onEmptyPeriod: (message: string) => void;
}

const OWNER_DRAW_EXPLANATION =
  'Owner Draw is money withdrawn by the owner for personal use. It reduces Business cash / balance for personal withdrawals without reducing Business net profit. When included, the PDF adds a dedicated Owner Draw section with dates, notes and totals while keeping Net Profit unchanged.';

function OwnerDrawToggle({
  checked,
  onChange,
  infoOpen,
  onToggleInfo,
  idPrefix,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  infoOpen: boolean;
  onToggleInfo: () => void;
  idPrefix: string;
}) {
  return (
    <div className="rounded-xl border border-[#F59E0B]/20 bg-[#17130C] px-3.5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[#FDE68A]">Include Owner Draw</span>
          <button
            type="button"
            onClick={onToggleInfo}
            aria-expanded={infoOpen}
            aria-label="About Include Owner Draw"
            title="What does Include Owner Draw do?"
            className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#F59E0B]/40 bg-[#2A1F0C] text-[10px] font-bold text-[#FCD34D] transition hover:border-[#F59E0B]/70 cursor-pointer"
          >
            (i)
          </button>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-[11px] font-semibold ${checked ? 'text-[#FCD34D]' : 'text-[#8A94A6]'}`}>
            {checked ? 'On' : 'Off'}
          </span>
          <button
            id={`${idPrefix}-owner-draw-switch`}
            type="button"
            role="switch"
            aria-checked={checked}
            aria-labelledby={`${idPrefix}-owner-draw-label`}
            onClick={() => onChange(!checked)}
            className={`relative inline-flex h-5 w-9 items-center rounded-full border transition cursor-pointer ${
              checked ? 'border-[#F59E0B] bg-[#D97706]' : 'border-white/15 bg-[#0B0D14]'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 transform rounded-full transition ${
                checked ? 'translate-x-[18px] bg-white' : 'translate-x-[3px] bg-[#8A94A6]'
              }`}
            />
          </button>
        </div>
      </div>
      <span id={`${idPrefix}-owner-draw-label`} className="sr-only">
        Include Owner Draw
      </span>
      {infoOpen && (
        <div
          role="note"
          className="mt-2.5 rounded-lg border border-[#F59E0B]/25 bg-[#0B0D14] px-3 py-2.5 text-[11px] leading-relaxed text-[#CBD5E1]"
        >
          <div className="font-semibold text-[#FCD34D]">Owner Draw — cash only</div>
          <p className="mt-1">{OWNER_DRAW_EXPLANATION}</p>
        </div>
      )}
    </div>
  );
}

export function BusinessReportModal({
  isOpen,
  workspace,
  userName,
  onClose,
  onEmptyPeriod,
}: BusinessReportModalProps) {
  const [now] = useState(() => new Date());
  const defaultYear = now.getFullYear();
  const [monthIndex, setMonthIndex] = useState<number>(() => now.getMonth());
  const [monthlyYear, setMonthlyYear] = useState<number>(defaultYear);
  const [yearlyYear, setYearlyYear] = useState<number>(defaultYear);
  const [includeOwnerDrawMonthly, setIncludeOwnerDrawMonthly] = useState(false);
  const [includeOwnerDrawYearly, setIncludeOwnerDrawYearly] = useState(false);
  const [infoOpen, setInfoOpen] = useState<'monthly' | 'yearly' | null>(null);

  const yearOptions = useMemo(() => getYearOptions(MIN_SELECTABLE_YEAR), []);
  const targetMonth = `${monthlyYear}-${String(monthIndex + 1).padStart(2, '0')}`;
  const monthlyLabel = formatMonthYearLabel(targetMonth);

  if (!isOpen) return null;

  function handleGenerateMonthly(event: FormEvent) {
    event.preventDefault();
    if (countBusinessEntriesInMonth(workspace, targetMonth) === 0) {
      onEmptyPeriod(`No entries found for ${monthlyLabel}. PDF was not generated.`);
      return;
    }
    generateBusinessMonthlyPdf({
      workspace,
      userName,
      includeOwnerDraw: includeOwnerDrawMonthly,
      month: targetMonth,
    });
    onClose();
  }

  function handleGenerateYearly(event: FormEvent) {
    event.preventDefault();
    if (countBusinessEntriesInYear(workspace, String(yearlyYear)) === 0) {
      onEmptyPeriod(`No entries found in any month of ${yearlyYear}. PDF was not generated.`);
      return;
    }
    generateBusinessYearlyPdf({
      workspace,
      userName,
      includeOwnerDraw: includeOwnerDrawYearly,
      year: String(yearlyYear),
    });
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Generate business report"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[22px] border border-white/10 bg-[#12151E] p-6 shadow-[0_28px_80px_rgba(0,0,0,0.75)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold tracking-[0.1em] text-[#6EE7B7] uppercase">
              Business PDF Report
            </div>
            <h2 className="mt-1 text-lg font-bold text-white">Generate Report</h2>
            <p className="mt-1 text-xs text-[#8A94A6]">
              Direct PDF download with embedded ₹ font — no new tab.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report modal"
            className="rounded-lg p-1.5 text-[#8A94A6] transition hover:bg-white/5 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {/* Monthly Report section */}
          <form onSubmit={handleGenerateMonthly} className="rounded-2xl border border-white/[0.08] bg-[#0B0D14] p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-semibold tracking-[0.1em] text-[#34D399] uppercase">
                  Monthly Report
                </div>
                <p className="mt-0.5 text-[11px] text-[#8A94A6]">Revenue, costs, salaries, entries &amp; monthly chart.</p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#9CA3AF]">Month</span>
                <select
                  aria-label="Monthly report month"
                  value={monthIndex}
                  onChange={(e) => setMonthIndex(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#12151E] px-3 py-2.5 text-sm text-white outline-none focus:border-[#3B82F6]"
                >
                  {MONTHS_FULL.map((label, idx) => (
                    <option key={label} value={idx}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#9CA3AF]">Year</span>
                <select
                  aria-label="Monthly report year"
                  value={monthlyYear}
                  onChange={(e) => setMonthlyYear(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#12151E] px-3 py-2.5 text-sm text-white tabular-nums outline-none focus:border-[#3B82F6]"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <p className="mt-2.5 text-[11px] text-[#8A94A6] tabular-nums">
              Selected: <span className="font-medium text-[#CBD5E1]">{monthlyLabel}</span>
            </p>

            <div className="mt-3">
              <OwnerDrawToggle
                idPrefix="monthly"
                checked={includeOwnerDrawMonthly}
                onChange={setIncludeOwnerDrawMonthly}
                infoOpen={infoOpen === 'monthly'}
                onToggleInfo={() => setInfoOpen((prev) => (prev === 'monthly' ? null : 'monthly'))}
              />
            </div>

            <button
              type="submit"
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_24px_rgba(22,163,74,0.25)] transition hover:bg-[#15803D] cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Generate Monthly PDF</span>
            </button>
          </form>

          {/* Overall Calendar Year Report section */}
          <form onSubmit={handleGenerateYearly} className="rounded-2xl border border-white/[0.08] bg-[#0B0D14] p-4">
            <div className="text-[10px] font-semibold tracking-[0.1em] text-[#60A5FA] uppercase">
              Overall Calendar Year Report
            </div>
            <p className="mt-0.5 text-[11px] text-[#8A94A6]">Jan–Dec totals, YTD summary, salaries, top products &amp; yearly chart.</p>

            <label className="mt-3 block">
              <span className="mb-1.5 block text-xs font-medium text-[#9CA3AF]">Year</span>
              <select
                aria-label="Yearly report year"
                value={yearlyYear}
                onChange={(e) => setYearlyYear(Number(e.target.value))}
                className="w-full rounded-xl border border-white/[0.1] bg-[#12151E] px-3 py-2.5 text-sm text-white tabular-nums outline-none focus:border-[#3B82F6]"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>

            <div className="mt-3">
              <OwnerDrawToggle
                idPrefix="yearly"
                checked={includeOwnerDrawYearly}
                onChange={setIncludeOwnerDrawYearly}
                infoOpen={infoOpen === 'yearly'}
                onToggleInfo={() => setInfoOpen((prev) => (prev === 'yearly' ? null : 'yearly'))}
              />
            </div>

            <button
              type="submit"
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_24px_rgba(37,99,235,0.3)] transition hover:bg-[#1D4ED8] cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Generate Yearly PDF</span>
            </button>
          </form>

          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-[#9CA3AF] transition hover:bg-white/5 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
