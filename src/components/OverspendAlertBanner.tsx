import { AlertTriangle, ArrowRight } from 'lucide-react';
import type { OverspendAlert, OverspendScope } from '../types/budget.ts';
import { formatINR } from '../utils/budgetEngine.ts';

interface OverspendAlertBannerProps {
  alerts: readonly OverspendAlert[];
  onInspectBucket: (scope: OverspendScope) => void;
}

const SCOPE_COPY: Record<
  OverspendScope,
  { spendLabel: string; actionLabel: string; emptyLabel: string }
> = {
  needs: {
    spendLabel: 'Needs spend',
    actionLabel: 'Inspect Needs Expenses',
    emptyLabel: 'Needs',
  },
  wants: {
    spendLabel: 'Wants spend',
    actionLabel: 'Inspect Wants Expenses',
    emptyLabel: 'Wants',
  },
  savings: {
    spendLabel: 'Savings allocations',
    actionLabel: 'Inspect Savings Expenses',
    emptyLabel: 'Savings & Investments',
  },
  total: {
    spendLabel: 'total outflow',
    actionLabel: 'Inspect All Expenses',
    emptyLabel: 'this month',
  },
};

export function OverspendAlertBanner({ alerts, onInspectBucket }: OverspendAlertBannerProps) {
  if (alerts.length === 0) {
    return null;
  }

  return (
    <section aria-label="Overspend diagnosis alerts" className="space-y-4">
      {alerts.map((alert) => {
        const copy = SCOPE_COPY[alert.bucket];

        return (
          <article
            key={alert.bucket}
            className="rounded-[20px] border border-[#F43F5E]/28 bg-gradient-to-br from-[#19121B] via-[#15121A] to-[#12141E] p-6 shadow-[0_0_45px_rgba(244,63,94,0.08)]"
          >
            {/* Header row */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F43F5E]/30 bg-[#2C1621] text-[#FB7185]">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold tracking-tight text-white">{alert.title}</h2>
                  <p className="mt-0.5 text-sm text-[#9CA3AF] tabular-nums">{alert.summary}</p>
                </div>
              </div>

              <span className="self-start shrink-0 rounded-full border border-[#FB7185]/35 bg-[#2A1520] px-4 py-1.5 text-sm font-semibold text-[#FB7185] tabular-nums">
                +{formatINR(alert.overage)} Over Limit
              </span>
            </div>

            {/* Diagnosis & Rebalance Sub-cards */}
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-white/[0.06] bg-[#191B26]/90 p-4 sm:p-5">
                <div className="text-[11px] font-semibold tracking-[0.09em] text-[#8A94A6] uppercase">
                  Primary Overage Driver
                </div>
                {alert.primaryDriver ? (
                  <>
                    <div className="mt-2 text-base font-semibold text-white tabular-nums">
                      {alert.primaryDriver.title} — {formatINR(alert.primaryDriver.amount)}
                    </div>
                    <p className="mt-1 text-sm text-[#8A94A6] tabular-nums">
                      {alert.bucket === 'total'
                        ? `Accounts for ${alert.primaryDriver.sharePercent}% of ${copy.spendLabel} (${formatINR(alert.actual)}).`
                        : `Accounts for ${alert.primaryDriver.sharePercent}% of total ${copy.spendLabel} (${formatINR(alert.actual)}).`}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-[#8A94A6]">
                    No individual transactions recorded for {copy.emptyLabel}.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-white/[0.06] bg-[#191B26]/90 p-4 sm:p-5">
                <div className="text-[11px] font-semibold tracking-[0.09em] text-[#8A94A6] uppercase">
                  How to Rebalance
                </div>
                <div className="mt-2 text-base font-bold text-[#FBBF24] tabular-nums">
                  {alert.rebalanceHeadline}
                </div>
                <p className="mt-1 text-sm leading-relaxed text-[#9CA3AF] tabular-nums">
                  {alert.rebalanceSuggestion}
                </p>
              </div>
            </div>

            {/* Footer row */}
            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-[#8A94A6] tabular-nums">{alert.statusNote}</p>
              <button
                type="button"
                onClick={() => onInspectBucket(alert.bucket)}
                className="inline-flex items-center justify-center gap-2 self-start rounded-full border border-[#FB7185]/35 bg-[#2A1520] px-5 py-2 text-sm font-semibold text-[#FB7185] transition hover:border-[#FB7185]/60 hover:bg-[#371B2A] sm:self-auto cursor-pointer"
              >
                <span>{copy.actionLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </article>
        );
      })}
    </section>
  );
}
