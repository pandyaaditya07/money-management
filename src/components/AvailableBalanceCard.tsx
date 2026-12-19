import { Wallet } from 'lucide-react';
import type { BudgetBreakdown, MonthlyIncome } from '../types/budget.ts';
import { formatINR } from '../utils/budgetEngine.ts';
import { formatMonthYearLabel } from '../utils/dateUtils.ts';

interface AvailableBalanceCardProps {
  selectedMonth: string;
  monthlyIncome: MonthlyIncome;
  breakdown: BudgetBreakdown;
  availableBalance: number;
  userName: string | null;
}

export function AvailableBalanceCard({
  selectedMonth,
  monthlyIncome,
  breakdown,
  availableBalance,
  userName,
}: AvailableBalanceCardProps) {
  const totalOutflow =
    breakdown.needs.actual + breakdown.wants.actual + breakdown.savings.actual;
  const isNegative = availableBalance < 0;
  const isPositive = availableBalance > 0;

  const badgeStyle = isNegative
    ? 'border-[#F43F5E]/30 bg-[#351722] text-[#FB7185]'
    : isPositive
      ? 'border-[#10B981]/25 bg-[#0D2E27] text-[#34D399]'
      : 'border-white/10 bg-[#181C28] text-[#9CA3AF]';

  const badgeLabel = isNegative
    ? `Over income by ${formatINR(Math.abs(availableBalance))}`
    : isPositive
      ? 'Unallocated cash left'
      : monthlyIncome.amount === 0
        ? 'Set monthly income'
        : 'Fully allocated';

  return (
    <section
      aria-label="Overall available balance"
      className="rounded-[20px] border border-white/[0.08] bg-gradient-to-r from-[#12151E] via-[#131724] to-[#12151E] p-5 shadow-[0_14px_34px_rgba(0,0,0,0.35)] sm:px-6 sm:py-5"
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#3B82F6]/30 bg-[#142038] text-[#60A5FA]">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold tracking-[0.1em] text-[#8A94A6] uppercase">
                Available Balance
              </span>
              <span className="rounded-full border border-white/[0.08] bg-[#0B0D14] px-2.5 py-0.5 text-[11px] font-medium text-[#9CA3AF]">
                {formatMonthYearLabel(selectedMonth)}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${badgeStyle}`}
              >
                {badgeLabel}
              </span>
            </div>

            <div
              className={`mt-1.5 text-3xl font-bold tracking-tight tabular-nums sm:text-[34px] ${
                isNegative ? 'text-[#FB7185]' : 'text-white'
              }`}
            >
              {formatINR(availableBalance)}
            </div>
          </div>
        </div>

        {/* Exact formula breakdown */}
        <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-white/[0.06] bg-[#0B0D14]/80 p-3.5 text-xs tabular-nums sm:grid-cols-4 sm:gap-4">
          <div>
            <div className="text-[10px] font-medium tracking-wider text-[#6B7280] uppercase">
              Income
            </div>
            <div className="mt-0.5 font-semibold text-white">
              {formatINR(monthlyIncome.amount)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-medium tracking-wider text-[#6B7280] uppercase">
              Needs Spent
            </div>
            <div className="mt-0.5 font-semibold text-[#FB7185]">
              −{formatINR(breakdown.needs.actual)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-medium tracking-wider text-[#6B7280] uppercase">
              Wants Spent
            </div>
            <div className="mt-0.5 font-semibold text-[#34D399]">
              −{formatINR(breakdown.wants.actual)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-medium tracking-wider text-[#6B7280] uppercase">
              Savings
            </div>
            <div className="mt-0.5 font-semibold text-[#818CF8]">
              −{formatINR(breakdown.savings.actual)}
            </div>
          </div>
          <div className="col-span-2 border-t border-white/[0.06] pt-2 text-[11px] text-[#8A94A6] sm:col-span-4">
            Total outflow:{' '}
            <span className="font-semibold text-[#E5E7EB]">{formatINR(totalOutflow)}</span>
          </div>
        </div>
      </div>

      {isNegative && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-[#F43F5E]/30 bg-[#351722]/70 px-4 py-3 text-sm font-semibold text-[#FB7185] tabular-nums"
        >
          Dear {userName ?? 'User'}, you are in dept of {formatINR(Math.abs(availableBalance))}
        </div>
      )}
    </section>
  );
}
