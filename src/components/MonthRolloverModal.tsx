import { CalendarPlus, Check, Pencil } from 'lucide-react';
import type { MonthlyBudgetConfig } from '../types/budget.ts';
import { formatINR } from '../utils/budgetEngine.ts';
import { formatMonthYearLabel } from '../utils/dateUtils.ts';

interface MonthRolloverModalProps {
  targetMonth: string;
  previousMonth: string;
  previousConfig: MonthlyBudgetConfig;
  onConfirmSameIncome: () => void;
  onEnterNewIncome: () => void;
}

export function MonthRolloverModal({
  targetMonth,
  previousMonth,
  previousConfig,
  onConfirmSameIncome,
  onEnterNewIncome,
}: MonthRolloverModalProps) {
  const targetLabel = formatMonthYearLabel(targetMonth);
  const previousLabel = formatMonthYearLabel(previousMonth);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="New month income rollover"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-[22px] border border-white/10 bg-[#12151E] p-6 shadow-[0_28px_80px_rgba(0,0,0,0.75)] sm:p-7">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#3B82F6]/35 bg-[#142038] text-[#60A5FA]">
            <CalendarPlus className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold tracking-[0.1em] text-[#60A5FA] uppercase">
              New Month Setup • {targetLabel}
            </div>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-white">
              Is your monthly income the same as last month ({formatINR(previousConfig.monthlyIncome.amount)})?
            </h2>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#8A94A6] tabular-nums">
          No budget is configured yet for <span className="font-semibold text-[#E5E7EB]">{targetLabel}</span>.
          Your previous month (<span className="font-semibold text-[#E5E7EB]">{previousLabel}</span>) used{' '}
          <span className="font-semibold text-white">
            {formatINR(previousConfig.monthlyIncome.amount)}
          </span>{' '}
          with a{' '}
          <span className="font-semibold text-white">
            {previousConfig.splitRule.needs} / {previousConfig.splitRule.wants} /{' '}
            {previousConfig.splitRule.savings}
          </span>{' '}
          split.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onEnterNewIncome}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#0B0D14] px-4 py-2.5 text-xs font-semibold text-[#E5E7EB] transition hover:border-white/25 hover:text-white cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>No, Enter New Income</span>
          </button>

          <button
            type="button"
            onClick={onConfirmSameIncome}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_24px_rgba(37,99,235,0.4)] transition hover:bg-[#1D4ED8] cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Yes, Use {formatINR(previousConfig.monthlyIncome.amount)}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
