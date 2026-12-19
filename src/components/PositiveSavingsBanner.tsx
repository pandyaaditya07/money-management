import { Sparkles } from 'lucide-react';
import type { BucketSummary } from '../types/budget.ts';
import { formatINR } from '../utils/budgetEngine.ts';

interface PositiveSavingsBannerProps {
  savings: BucketSummary;
}

/**
 * Celebrates savings allocations that exceed the monthly target. Rendered alongside
 * (never instead of) Needs/Wants overspend alerts when both conditions occur.
 */
export function PositiveSavingsBanner({ savings }: PositiveSavingsBannerProps) {
  const extra = savings.actual - savings.target;
  if (extra <= 0) {
    return null;
  }

  return (
    <section
      aria-label="Positive savings and investments banner"
      className="rounded-[20px] border border-[#34D399]/30 bg-gradient-to-r from-[#0D2E27] via-[#10251F] to-[#12151E] p-5 shadow-[0_0_35px_rgba(52,211,153,0.1)] sm:px-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#34D399]/35 bg-[#12342C] text-[#34D399]">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold tracking-tight text-white sm:text-lg">
              Savings &amp; Investments Ahead of Target
            </h2>
            <p className="mt-1 text-sm text-[#9CA3AF] tabular-nums">
              You allocated{' '}
              <span className="font-semibold text-[#34D399]">{formatINR(extra)}</span> more than
              your {formatINR(savings.target)} target this month. Keep it up!
            </p>
          </div>
        </div>

        <span className="self-start shrink-0 rounded-full border border-[#34D399]/35 bg-[#0F312A] px-4 py-1.5 text-sm font-semibold text-[#34D399] tabular-nums sm:self-auto">
          +{formatINR(extra)} Extra
        </span>
      </div>
    </section>
  );
}
