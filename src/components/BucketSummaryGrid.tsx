import type { BudgetBreakdown, BucketType, SplitRule } from '../types/budget.ts';
import { formatINR } from '../utils/budgetEngine.ts';

interface BucketSummaryGridProps {
  breakdown: BudgetBreakdown;
  splitRule: SplitRule;
}

interface BucketCardMeta {
  bucket: BucketType;
  title: string;
  subtitle: string;
  footerSuffix: 'used' | 'allocated';
}

const BUCKET_CARDS: readonly BucketCardMeta[] = [
  {
    bucket: 'needs',
    title: 'Needs',
    subtitle: 'Essential living & bills',
    footerSuffix: 'used',
  },
  {
    bucket: 'wants',
    title: 'Wants',
    subtitle: 'Dining, shopping & lifestyle',
    footerSuffix: 'used',
  },
  {
    bucket: 'savings',
    title: 'Savings & Investments',
    subtitle: 'SIPs, emergency fund & FD',
    footerSuffix: 'allocated',
  },
];

export function BucketSummaryGrid({ breakdown, splitRule }: BucketSummaryGridProps) {
  return (
    <section
      aria-label="Budget bucket summaries"
      className="grid grid-cols-1 gap-5 md:grid-cols-3"
    >
      {BUCKET_CARDS.map((meta) => {
        const summary = breakdown[meta.bucket];
        const splitPercent = splitRule[meta.bucket];
        const barWidth = Math.min(summary.percentUsed, 100);

        let pillText: string;
        let pillClasses: string;
        let barClasses: string;
        let percentClasses = 'text-[#8A94A6]';

        if (summary.isOverBudget) {
          pillText = `Over by ${formatINR(summary.overage)}`;
          pillClasses = 'bg-[#2A1520] text-[#FB7185] border border-[#FB7185]/35';
          barClasses =
            'bg-gradient-to-r from-[#7F1D1D] via-[#B91C1C] to-[#F43F5E] shadow-[0_0_14px_rgba(185,28,28,0.45)]';
          percentClasses = 'text-[#FB7185] font-medium';
        } else if (meta.bucket === 'savings') {
          if (summary.target === 0 && summary.actual === 0) {
            pillText = `${formatINR(0)} to goal`;
            pillClasses = 'bg-[#1D2242] text-[#818CF8] border border-[#6366F1]/25';
          } else if (summary.remaining > 0) {
            pillText = `${formatINR(summary.remaining)} to goal`;
            pillClasses = 'bg-[#1D2242] text-[#818CF8] border border-[#6366F1]/25';
          } else {
            pillText = 'Goal reached';
            pillClasses = 'bg-[#0F312A] text-[#34D399] border border-[#10B981]/25';
          }
          barClasses =
            'bg-gradient-to-r from-[#6366F1] via-[#4F7DF3] to-[#38BDF8] shadow-[0_0_14px_rgba(56,189,248,0.28)]';
        } else if (meta.bucket === 'needs') {
          pillText = `${formatINR(summary.remaining)} left`;
          pillClasses = 'bg-[#351722] text-[#FB7185] border border-[#F43F5E]/20';
          barClasses =
            'bg-gradient-to-r from-[#F43F5E] to-[#FB7185] shadow-[0_0_12px_rgba(244,63,94,0.28)]';
        } else {
          pillText = `${formatINR(summary.remaining)} left`;
          pillClasses = 'bg-[#0D2E27] text-[#34D399] border border-[#10B981]/25';
          barClasses =
            'bg-gradient-to-r from-[#10B981] to-[#34D399] shadow-[0_0_12px_rgba(16,185,129,0.25)]';
        }

        return (
          <article
            key={meta.bucket}
            className="flex flex-col justify-between rounded-[20px] border border-white/[0.08] bg-[#12151E] p-6 shadow-[0_14px_34px_rgba(0,0,0,0.35)]"
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <h2 className="text-base font-semibold leading-snug text-white">{meta.title}</h2>
                <p className="mt-0.5 text-xs text-[#8A94A6]">{meta.subtitle}</p>
              </div>
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${pillClasses}`}
              >
                {pillText}
              </span>
            </div>

            <div className="mt-6">
              <div className="flex items-baseline gap-2 tabular-nums">
                <span className="text-[28px] leading-none font-bold tracking-tight text-white">
                  {formatINR(summary.actual)}
                </span>
                <span className="text-sm text-[#8A94A6]">
                  / {formatINR(summary.target)} target
                </span>
              </div>

              <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#1C212E]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barClasses}`}
                  style={{ width: `${barWidth}%` }}
                />
              </div>

              <div className="mt-3.5 flex items-center justify-between text-xs tabular-nums">
                <span className="text-[#8A94A6]">{splitPercent}% of income</span>
                <span className={percentClasses}>
                  {summary.percentUsed}% {meta.footerSuffix}
                </span>
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}
