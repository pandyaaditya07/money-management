import { ChevronLeft, ChevronRight, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { useNow } from '../hooks/useNow.ts';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  BudgetBreakdown,
  MonthlyIncome,
  OverspendAlert,
  OverspendScope,
  Transaction,
} from '../types/budget.ts';
import { buildCumulativeMonthSeries, type CumulativeTrendPoint } from '../utils/analyticsUtils.ts';
import { formatINR } from '../utils/budgetEngine.ts';
import { OverspendAlertBanner } from './OverspendAlertBanner.tsx';
import { PositiveSavingsBanner } from './PositiveSavingsBanner.tsx';
import {
  formatMonthYearLabel,
  getMonthYearKey,
  getYearOptions,
  isFutureMonthKey,
  MIN_SELECTABLE_YEAR,
  MONTHS_FULL,
  parseMonthYearKey,
  shiftMonthYear,
} from '../utils/dateUtils.ts';

type SeriesKey = 'overall' | 'needs' | 'wants' | 'savings';

interface SeriesConfig {
  key: SeriesKey;
  label: string;
  color: string;
  strokeWidth: number;
}

const SERIES_CONFIGS: readonly SeriesConfig[] = [
  { key: 'overall', label: 'Overall Net', color: '#38BDF8', strokeWidth: 2.75 },
  { key: 'needs', label: 'Needs', color: '#FB7185', strokeWidth: 2 },
  { key: 'wants', label: 'Wants', color: '#34D399', strokeWidth: 2 },
  { key: 'savings', label: 'Savings & Investments', color: '#818CF8', strokeWidth: 2 },
];

/** Over-limit series color drawn from the dark rose/red over-budget styling. */
const OVER_BUDGET_SERIES_COLOR = '#F43F5E';
/** Matches the over-budget pill styling in `BucketSummaryGrid.tsx`. */
const OVER_BUDGET_PILL_CLASSES = 'border-[#FB7185]/35 bg-[#2A1520] text-[#FB7185]';

interface AnalyticsViewProps {
  selectedMonth: string;
  monthlyIncome: MonthlyIncome;
  breakdown: BudgetBreakdown;
  availableCash: number;
  monthTransactions: readonly Transaction[];
  alerts: readonly OverspendAlert[];
  onSelectMonth: (monthYear: string) => void;
  onBlockedFutureDate: () => void;
  onInspectBucket: (scope: OverspendScope) => void;
}

function formatCompactINR(value: number): string {
  if (value >= 100000) {
    const lakhs = value / 100000;
    return `₹${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)}L`;
  }
  if (value >= 1000) {
    const k = value / 1000;
    return `₹${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `₹${value}`;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: readonly {
    dataKey?: string;
    value?: number;
    payload?: CumulativeTrendPoint;
  }[];
  visibleSeries: Record<SeriesKey, boolean>;
  seriesColors: Record<SeriesKey, string>;
}

function CumulativeTooltip({
  active,
  payload,
  visibleSeries,
  seriesColors,
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const point = payload[0]?.payload;
  if (!point) {
    return null;
  }

  return (
    <div className="min-w-[230px] rounded-2xl border border-white/15 bg-[#0D1018]/95 p-3.5 text-xs shadow-[0_18px_45px_rgba(0,0,0,0.75)] backdrop-blur-md">
      <div className="font-semibold text-white tabular-nums">{point.fullDateTime}</div>

      {point.entryTitle && point.entryAmount !== null && (
        <div className="mt-1 border-b border-white/[0.08] pb-2 text-[11px] text-[#9CA3AF]">
          <span className="text-[#E5E7EB]">{point.entryTitle}</span>{' '}
          <span className="font-semibold text-[#60A5FA] tabular-nums">
            (+{formatINR(point.entryAmount)})
          </span>
        </div>
      )}

      <div className="mt-2 space-y-1.5">
        {SERIES_CONFIGS.filter((cfg) => visibleSeries[cfg.key]).map((cfg) => (
          <div key={cfg.key} className="flex items-center justify-between gap-4 tabular-nums">
            <div className="flex items-center gap-2 text-[#CBD5E1]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: seriesColors[cfg.key] }}
              />
              <span>{cfg.label}</span>
            </div>
            <span className="font-bold text-white">{formatINR(point[cfg.key])}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AnalyticsView({
  selectedMonth,
  monthlyIncome,
  breakdown,
  availableCash,
  monthTransactions,
  alerts,
  onSelectMonth,
  onBlockedFutureDate,
  onInspectBucket,
}: AnalyticsViewProps) {
  const [visibleSeries, setVisibleSeries] = useState<Record<SeriesKey, boolean>>({
    overall: true,
    needs: true,
    wants: true,
    savings: true,
  });

  const now = useNow();
  const currentMonthKey = getMonthYearKey(now);
  const currentYear = now.getFullYear();
  const currentMonthIndex = now.getMonth();
  const { year, monthIndex } = parseMonthYearKey(selectedMonth);
  const yearOptions = getYearOptions(MIN_SELECTABLE_YEAR, now);
  const nextMonthKey = shiftMonthYear(selectedMonth, 1);
  const isNextMonthLocked = isFutureMonthKey(nextMonthKey, now);
  const seriesData = buildCumulativeMonthSeries(selectedMonth, monthTransactions);
  const labelById = new Map(seriesData.map((pt) => [pt.id, pt.shortLabel]));

  const overallTotal =
    breakdown.needs.actual + breakdown.wants.actual + breakdown.savings.actual;

  const seriesColors: Record<SeriesKey, string> = {
    overall: '#38BDF8',
    needs: breakdown.needs.isOverBudget ? OVER_BUDGET_SERIES_COLOR : '#FB7185',
    wants: breakdown.wants.isOverBudget ? OVER_BUDGET_SERIES_COLOR : '#34D399',
    savings: breakdown.savings.isOverBudget ? OVER_BUDGET_SERIES_COLOR : '#818CF8',
  };

  function toggleSeries(key: SeriesKey) {
    setVisibleSeries((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  function handlePreviousMonth() {
    onSelectMonth(shiftMonthYear(selectedMonth, -1));
  }

  function handleNextMonth() {
    if (isNextMonthLocked) {
      onBlockedFutureDate();
      return;
    }
    onSelectMonth(nextMonthKey);
  }

  function handleMonthSelect(newMonthIndex: number) {
    const targetMonth = `${year}-${String(newMonthIndex + 1).padStart(2, '0')}`;
    if (isFutureMonthKey(targetMonth, now)) {
      onBlockedFutureDate();
      return;
    }
    onSelectMonth(targetMonth);
  }

  function handleYearSelect(newYear: number) {
    const safeMonthIndex =
      newYear === currentYear && monthIndex > currentMonthIndex ? currentMonthIndex : monthIndex;
    const targetMonth = `${newYear}-${String(safeMonthIndex + 1).padStart(2, '0')}`;
    if (isFutureMonthKey(targetMonth, now)) {
      onBlockedFutureDate();
      return;
    }
    onSelectMonth(targetMonth);
  }

  return (
    <div className="space-y-6">
      {/* Synced Month Controls + Cumulative Summary Strip */}
      <section
        aria-label="Analytics month summary"
        className="flex flex-col gap-4 rounded-[20px] border border-white/[0.08] bg-[#12151E] p-5 shadow-[0_14px_34px_rgba(0,0,0,0.35)] sm:flex-row sm:items-center sm:justify-between sm:p-6"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handlePreviousMonth}
            aria-label="Previous month"
            className="rounded-xl border border-white/[0.08] bg-[#0B0D14] p-2 text-[#9CA3AF] transition hover:border-white/20 hover:text-white cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <select
            aria-label="Select analytics month"
            value={monthIndex}
            onChange={(e) => handleMonthSelect(Number(e.target.value))}
            className="rounded-xl border border-white/[0.08] bg-[#0B0D14] px-3 py-2 text-sm font-medium text-white outline-none focus:border-[#3B82F6]"
          >
            {MONTHS_FULL.map((label, idx) => {
              const isLocked = year === currentYear && idx > currentMonthIndex;
              return (
                <option
                  key={label}
                  value={idx}
                  className={isLocked ? 'text-white/30' : 'text-white'}
                  style={isLocked ? { color: 'rgba(255, 255, 255, 0.3)' } : undefined}
                >
                  {label}
                </option>
              );
            })}
          </select>

          <select
            aria-label="Select analytics year"
            value={year}
            onChange={(e) => handleYearSelect(Number(e.target.value))}
            className="rounded-xl border border-white/[0.08] bg-[#0B0D14] px-3 py-2 text-sm font-medium text-white tabular-nums outline-none focus:border-[#3B82F6]"
          >
            {yearOptions.map((optionYear) => (
              <option key={optionYear} value={optionYear}>
                {optionYear}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Next month"
            className={`rounded-xl border border-white/[0.08] bg-[#0B0D14] p-2 transition ${
              isNextMonthLocked
                ? 'text-white/30 hover:border-white/10'
                : 'text-[#9CA3AF] hover:border-white/20 hover:text-white'
            } cursor-pointer`}
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          {selectedMonth !== currentMonthKey && (
            <button
              type="button"
              onClick={() => onSelectMonth(currentMonthKey)}
              className="rounded-xl border border-[#3B82F6]/30 bg-[#142038] px-3 py-2 text-xs font-semibold text-[#60A5FA] transition hover:bg-[#1B2A4A] cursor-pointer"
            >
              Current Month
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4 text-xs tabular-nums sm:flex sm:items-center sm:gap-6">
          <div>
            <div className="text-[10px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Overall Net
            </div>
            <div className="mt-0.5 text-sm font-bold text-[#38BDF8]">
              {formatINR(overallTotal)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Needs
            </div>
            <div className="mt-0.5 text-sm font-bold text-[#FB7185]">
              {formatINR(breakdown.needs.actual)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Wants
            </div>
            <div className="mt-0.5 text-sm font-bold text-[#34D399]">
              {formatINR(breakdown.wants.actual)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Savings
            </div>
            <div className="mt-0.5 text-sm font-bold text-[#818CF8]">
              {formatINR(breakdown.savings.actual)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Unallocated Cash
            </div>
            <div
              className={`mt-0.5 text-sm font-bold tabular-nums ${
                availableCash < 0 ? 'text-[#FB7185]' : 'text-[#34D399]'
              }`}
            >
              {formatINR(availableCash)}
            </div>
          </div>
        </div>
      </section>

      <PositiveSavingsBanner savings={breakdown.savings} />

      <OverspendAlertBanner alerts={alerts} onInspectBucket={onInspectBucket} />

      {/* Graph 1 — Within-Month Cumulative Slope Chart */}
      <section
        aria-label="Cumulative spending and allocation trend chart"
        className="rounded-[20px] border border-white/[0.08] bg-[#12151E] p-5 shadow-[0_14px_34px_rgba(0,0,0,0.35)] sm:p-6"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#3B82F6]/30 bg-[#142038] text-[#38BDF8]">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white sm:text-lg">
                Cumulative Spending &amp; Allocation Trend (Selected Month)
              </h2>
              <p className="mt-0.5 text-xs text-[#8A94A6] tabular-nums">
                Chronological cumulative totals for {formatMonthYearLabel(selectedMonth)} •{' '}
                {monthTransactions.length}{' '}
                {monthTransactions.length === 1 ? 'entry' : 'entries'}
                {monthlyIncome.amount > 0
                  ? ` • Income target ${formatINR(monthlyIncome.amount)}`
                  : ''}
              </p>
            </div>
          </div>

          {/* Interactive Legend Toggles */}
          <div
            role="group"
            aria-label="Toggle cumulative chart series"
            className="flex flex-wrap items-center gap-2"
          >
            {SERIES_CONFIGS.map((cfg) => {
              const isVisible = visibleSeries[cfg.key];
              const isOverBudget = cfg.key !== 'overall' && breakdown[cfg.key].isOverBudget;
              const overage = cfg.key !== 'overall' ? breakdown[cfg.key].overage : 0;
              const visibleClasses = isOverBudget
                ? OVER_BUDGET_PILL_CLASSES
                : 'border-white/15 bg-[#0B0D14] text-white';
              return (
                <button
                  key={cfg.key}
                  type="button"
                  aria-pressed={isVisible}
                  onClick={() => toggleSeries(cfg.key)}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                    isVisible
                      ? visibleClasses
                      : 'border-white/[0.05] bg-transparent text-[#6B7280] opacity-55 hover:opacity-85'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: seriesColors[cfg.key] }}
                  />
                  <span>{cfg.label}</span>
                  {isOverBudget && overage > 0 && (
                    <span className="font-semibold tabular-nums">-{formatINR(overage)}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {seriesData.length === 0 ? (
          <div className="mt-6 flex h-72 flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-[#0B0D14]/60 px-4 text-center">
            <p className="text-sm font-medium text-[#CBD5E1]">
              No entries logged for {formatMonthYearLabel(selectedMonth)}
            </p>
            <p className="mt-1 text-xs text-[#8A94A6]">
              Switch to another month above or log an entry in the Dashboard tab to plot the
              cumulative slope.
            </p>
          </div>
        ) : (
          <div className="mt-6 h-[360px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={seriesData}
                margin={{ top: 12, right: 16, left: 4, bottom: 8 }}
              >
                <defs>
                  <linearGradient id="overallNetGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.0} />
                  </linearGradient>
                </defs>

                <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />

                <XAxis
                  dataKey="id"
                  tickFormatter={(id: string) => labelById.get(id) ?? ''}
                  stroke="#6B7280"
                  tick={{ fill: '#8A94A6', fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                  minTickGap={24}
                />

                <YAxis
                  tickFormatter={formatCompactINR}
                  stroke="#6B7280"
                  tick={{ fill: '#8A94A6', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={56}
                />

                <Tooltip
                  content={
                    <CumulativeTooltip
                      visibleSeries={visibleSeries}
                      seriesColors={seriesColors}
                    />
                  }
                  cursor={{ stroke: 'rgba(255,255,255,0.18)', strokeWidth: 1 }}
                />

                {monthlyIncome.amount > 0 && (
                  <ReferenceLine
                    y={monthlyIncome.amount}
                    stroke="rgba(255,255,255,0.22)"
                    strokeDasharray="4 4"
                    label={{
                      value: `Income ${formatINR(monthlyIncome.amount)}`,
                      position: 'insideTopRight',
                      fill: '#9CA3AF',
                      fontSize: 11,
                    }}
                  />
                )}

                {visibleSeries.overall && (
                  <Area
                    type="monotone"
                    dataKey="overall"
                    name="Overall Net"
                    stroke="#38BDF8"
                    strokeWidth={2.75}
                    fill="url(#overallNetGradient)"
                    dot={{ r: 3.5, fill: '#38BDF8', stroke: '#090A0F', strokeWidth: 1.5 }}
                    activeDot={{ r: 5.5, fill: '#38BDF8', stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                )}

                {visibleSeries.needs && (
                  <Area
                    type="monotone"
                    dataKey="needs"
                    name="Needs"
                    stroke={seriesColors.needs}
                    strokeWidth={2}
                    fillOpacity={0}
                    fill="transparent"
                    dot={{ r: 3, fill: seriesColors.needs, stroke: '#090A0F', strokeWidth: 1.5 }}
                    activeDot={{
                      r: 5,
                      fill: seriesColors.needs,
                      stroke: '#FFFFFF',
                      strokeWidth: 2,
                    }}
                  />
                )}

                {visibleSeries.wants && (
                  <Area
                    type="monotone"
                    dataKey="wants"
                    name="Wants"
                    stroke={seriesColors.wants}
                    strokeWidth={2}
                    fillOpacity={0}
                    fill="transparent"
                    dot={{ r: 3, fill: seriesColors.wants, stroke: '#090A0F', strokeWidth: 1.5 }}
                    activeDot={{
                      r: 5,
                      fill: seriesColors.wants,
                      stroke: '#FFFFFF',
                      strokeWidth: 2,
                    }}
                  />
                )}

                {visibleSeries.savings && (
                  <Area
                    type="monotone"
                    dataKey="savings"
                    name="Savings & Investments"
                    stroke={seriesColors.savings}
                    strokeWidth={2}
                    fillOpacity={0}
                    fill="transparent"
                    dot={{ r: 3, fill: seriesColors.savings, stroke: '#090A0F', strokeWidth: 1.5 }}
                    activeDot={{
                      r: 5,
                      fill: seriesColors.savings,
                      stroke: '#FFFFFF',
                      strokeWidth: 2,
                    }}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
