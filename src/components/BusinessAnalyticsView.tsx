import { ChevronLeft, ChevronRight, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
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
import { useNow } from '../hooks/useNow.ts';
import type { BusinessWorkspaceState } from '../types/business.ts';
import {
  buildBusinessMonthlySeries,
  formatCompactINR,
  formatTooltipINR,
  monthLongLabel,
  sumSeries,
  type BusinessMonthlyPoint,
} from '../utils/businessAnalytics.ts';
import { calculateBusinessMetrics } from '../utils/businessEngine.ts';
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

type AnalyticsViewMode = 'combined' | 'income' | 'spending' | 'netProfit';
type SeriesKey = 'income' | 'spending' | 'netProfit';

interface SeriesConfig {
  key: SeriesKey;
  label: string;
  description: string;
  color: string;
  strokeWidth: number;
}

const SERIES_CONFIGS: readonly SeriesConfig[] = [
  { key: 'income', label: 'Income', description: 'Sales revenue', color: '#34D399', strokeWidth: 2.25 },
  { key: 'spending', label: 'Spending', description: 'Raw Materials + Salaries Paid', color: '#FB7185', strokeWidth: 2.25 },
  { key: 'netProfit', label: 'Net Profit', description: 'Income − Spending', color: '#38BDF8', strokeWidth: 2.75 },
];

const VIEW_TABS: readonly { key: AnalyticsViewMode; label: string }[] = [
  { key: 'combined', label: 'Combined' },
  { key: 'income', label: 'Income' },
  { key: 'spending', label: 'Spending' },
  { key: 'netProfit', label: 'Net Profit' },
];

interface BusinessAnalyticsViewProps {
  workspace: BusinessWorkspaceState;
  onBlockedFutureDate?: () => void;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: readonly { payload?: BusinessMonthlyPoint }[];
  visibleSeries: Record<SeriesKey, boolean>;
}

function BusinessChartTooltip({ active, payload, visibleSeries }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="min-w-[220px] rounded-2xl border border-white/15 bg-[#0D1018]/95 p-3.5 text-xs shadow-[0_18px_45px_rgba(0,0,0,0.75)] backdrop-blur-md">
      <div className="font-semibold text-white tabular-nums">{monthLongLabel(point.month)}</div>
      <div className="mt-2 space-y-1.5">
        {SERIES_CONFIGS.filter((cfg) => visibleSeries[cfg.key]).map((cfg) => (
          <div key={cfg.key} className="flex items-center justify-between gap-4 tabular-nums">
            <div className="flex items-center gap-2 text-[#CBD5E1]">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: cfg.color }} />
              <span>{cfg.label}</span>
            </div>
            <span className="font-bold text-white">{formatTooltipINR(point[cfg.key])}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BusinessAnalyticsView({ workspace, onBlockedFutureDate }: BusinessAnalyticsViewProps) {
  const now = useNow();
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getMonthYearKey(now));
  const [view, setView] = useState<AnalyticsViewMode>('combined');
  const [visibleSeries, setVisibleSeries] = useState<Record<SeriesKey, boolean>>({
    income: true,
    spending: true,
    netProfit: true,
  });
  const [futureNotice, setFutureNotice] = useState<string | null>(null);

  const currentMonthKey = getMonthYearKey(now);
  const currentYear = now.getFullYear();
  const currentMonthIndex = now.getMonth();
  const { year, monthIndex } = parseMonthYearKey(selectedMonth);
  const yearOptions = useMemo(() => getYearOptions(MIN_SELECTABLE_YEAR, now), [now]);
  const nextMonthKey = shiftMonthYear(selectedMonth, 1);
  const isNextMonthLocked = isFutureMonthKey(nextMonthKey, now);

  const seriesData = useMemo(() => buildBusinessMonthlySeries(workspace, String(year)), [workspace, year]);
  const monthMetrics = useMemo(() => calculateBusinessMetrics(workspace, { month: selectedMonth }), [workspace, selectedMonth]);
  const yearMetrics = useMemo(() => calculateBusinessMetrics(workspace, { year: String(year) }), [workspace, year]);
  const yearTotals = useMemo(() => sumSeries(seriesData), [seriesData]);

  const activeSeries: Record<SeriesKey, boolean> =
    view === 'combined'
      ? visibleSeries
      : { income: view === 'income', spending: view === 'spending', netProfit: view === 'netProfit' };

  const selectedMonthLabel = formatMonthYearLabel(selectedMonth);
  const selectedMonthShort = seriesData[monthIndex]?.label ?? '';
  const activeViewConfig = VIEW_TABS.find((t) => t.key === view) ?? VIEW_TABS[0];

  function blockFuture() {
    const message = 'Future months are locked. Select the current or an earlier month.';
    setFutureNotice(message);
    onBlockedFutureDate?.();
  }

  function handleMonthSelect(newMonthIndex: number) {
    setFutureNotice(null);
    const target = `${year}-${String(newMonthIndex + 1).padStart(2, '0')}`;
    if (isFutureMonthKey(target, now)) {
      blockFuture();
      return;
    }
    setSelectedMonth(target);
  }

  function handleYearSelect(newYear: number) {
    setFutureNotice(null);
    const safeMonthIndex = newYear === currentYear && monthIndex > currentMonthIndex ? currentMonthIndex : monthIndex;
    const target = `${newYear}-${String(safeMonthIndex + 1).padStart(2, '0')}`;
    if (isFutureMonthKey(target, now)) {
      blockFuture();
      return;
    }
    setSelectedMonth(target);
  }

  return (
    <div className="space-y-6">
      <section
        aria-label="Business analytics month summary"
        className="flex flex-col gap-4 rounded-[20px] border border-white/[0.08] bg-[#12151E] p-5 shadow-[0_14px_34px_rgba(0,0,0,0.35)] sm:flex-row sm:items-center sm:justify-between sm:p-6"
      >
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#34D399]/25 bg-[#0D241F] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6EE7B7]">
            <TrendingUp className="h-3.5 w-3.5" /> Business Analytics
          </div>
          <h2 className="mt-2 text-xl font-bold text-white">Income, Spending &amp; Net Profit</h2>
          <p className="mt-1 text-xs text-[#8A94A6]">
            Spending = Raw Material / Import Purchases + Salaries Paid. Owner Draws affect cash only, never net profit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => { setFutureNotice(null); setSelectedMonth(shiftMonthYear(selectedMonth, -1)); }}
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
            onClick={() => {
              if (isNextMonthLocked) { blockFuture(); return; }
              setFutureNotice(null);
              setSelectedMonth(nextMonthKey);
            }}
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
              onClick={() => { setFutureNotice(null); setSelectedMonth(currentMonthKey); }}
              className="rounded-xl border border-[#3B82F6]/30 bg-[#142038] px-3 py-2 text-xs font-semibold text-[#60A5FA] transition hover:bg-[#1B2A4A] cursor-pointer"
            >
              Current Month
            </button>
          )}
        </div>
      </section>

      {futureNotice && (
        <div role="status" className="rounded-xl border border-[#F59E0B]/25 bg-[#211A0D] px-4 py-2.5 text-xs text-[#FCD34D]">
          {futureNotice}
        </div>
      )}

      {/* Required Summary KPIs */}
      <section aria-label="Net Profit KPIs" className="grid gap-4 sm:grid-cols-2">
        <div className={`rounded-2xl border p-5 ${monthMetrics.netProfit >= 0 ? 'border-[#10B981]/25 bg-[#0D201A]' : 'border-[#F43F5E]/25 bg-[#211218]'}`}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A7B0C0]">
              Monthly Net Profit ({selectedMonthLabel})
            </p>
            <TrendingUp className={`h-4 w-4 ${monthMetrics.netProfit >= 0 ? 'text-[#34D399]' : 'text-[#FB7185]'}`} />
          </div>
          <p className={`mt-3 text-3xl font-bold tabular-nums ${monthMetrics.netProfit >= 0 ? 'text-[#34D399]' : 'text-[#FB7185]'}`}>
            {formatTooltipINR(monthMetrics.netProfit)}
          </p>
          <p className="mt-2 text-[11px] tabular-nums text-[#9CA3AF]">
            Income {formatTooltipINR(monthMetrics.salesRevenue)} − Spending {formatTooltipINR(monthMetrics.rawMaterialPurchases + monthMetrics.salariesPaid)}
          </p>
        </div>

        <div className={`rounded-2xl border p-5 ${yearMetrics.netProfit >= 0 ? 'border-[#3B82F6]/25 bg-[#101A2D]' : 'border-[#F43F5E]/25 bg-[#211218]'}`}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A7B0C0]">
              Current Year Net Profit ({year})
            </p>
            <TrendingUp className={`h-4 w-4 ${yearMetrics.netProfit >= 0 ? 'text-[#60A5FA]' : 'text-[#FB7185]'}`} />
          </div>
          <p className={`mt-3 text-3xl font-bold tabular-nums ${yearMetrics.netProfit >= 0 ? 'text-[#60A5FA]' : 'text-[#FB7185]'}`}>
            {formatTooltipINR(yearMetrics.netProfit)}
          </p>
          <p className="mt-2 text-[11px] tabular-nums text-[#9CA3AF]">
            YTD Income {formatTooltipINR(yearMetrics.salesRevenue)} − YTD Spending {formatTooltipINR(yearMetrics.rawMaterialPurchases + yearMetrics.salariesPaid)}
          </p>
        </div>
      </section>

      <section aria-label="Business chart" className="rounded-[20px] border border-white/[0.08] bg-[#12151E] p-5 shadow-[0_14px_34px_rgba(0,0,0,0.35)] sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#090A0F] p-1">
              {VIEW_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setView(tab.key)}
                  aria-pressed={view === tab.key}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                    view === tab.key ? 'bg-[#1B2A4A] text-[#60A5FA]' : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-[#8A94A6]">
              {view === 'combined'
                ? 'Combined view: Income, Spending (Raw Materials + Salaries Paid) and Net Profit for Jan–Dec.'
                : `${activeViewConfig.label} view: ${SERIES_CONFIGS.find((c) => c.key === view)?.description} for Jan–Dec ${year}.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {SERIES_CONFIGS.map((cfg) => {
              const enabled = activeSeries[cfg.key];
              return (
                <button
                  key={cfg.key}
                  type="button"
                  disabled={view !== 'combined'}
                  onClick={() => setVisibleSeries((prev) => ({ ...prev, [cfg.key]: !prev[cfg.key] }))}
                  aria-pressed={view === 'combined' ? enabled : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    view === 'combined' ? 'cursor-pointer' : 'cursor-default opacity-70'
                  } ${enabled ? 'border-white/15 bg-[#0B0D14] text-[#E5E7EB]' : 'border-white/[0.06] bg-transparent text-[#6B7280]'}`}
                  title={cfg.description}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: enabled ? cfg.color : '#4B5563' }} />
                  {cfg.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={seriesData} margin={{ top: 10, right: 14, left: 4, bottom: 4 }}>
              <defs>
                {SERIES_CONFIGS.map((cfg) => (
                  <linearGradient key={cfg.key} id={`businessFill-${cfg.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={cfg.color} stopOpacity={0.3} />
                    <stop offset="100%" stopColor={cfg.color} stopOpacity={0.02} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="label" stroke="#6B7280" tick={{ fill: '#9CA3AF', fontSize: 11 }} tickLine={false} axisLine={{ stroke: 'rgba(255,255,255,0.12)' }} />
              <YAxis
                stroke="#6B7280"
                tickFormatter={formatCompactINR}
                tick={{ fill: '#9CA3AF', fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                width={66}
              />
              <Tooltip content={<BusinessChartTooltip visibleSeries={activeSeries} />} />
              <ReferenceLine y={0} stroke="rgba(255,255,255,0.2)" />
              {selectedMonthShort && (
                <ReferenceLine x={selectedMonthShort} stroke="#FBBF24" strokeDasharray="4 4" strokeOpacity={0.65} />
              )}
              {SERIES_CONFIGS.filter((cfg) => activeSeries[cfg.key]).map((cfg) => (
                <Area
                  key={cfg.key}
                  type="monotone"
                  dataKey={cfg.key}
                  name={cfg.label}
                  stroke={cfg.color}
                  strokeWidth={cfg.strokeWidth}
                  fill={`url(#businessFill-${cfg.key})`}
                  dot={{ r: 3, fill: cfg.color, stroke: '#12151E', strokeWidth: 1 }}
                  activeDot={{ r: 5, fill: cfg.color, stroke: '#12151E', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <p className="mt-2 text-[11px] text-[#6B7280] tabular-nums">
          {year} totals — Income: <span className="text-[#34D399]">{formatTooltipINR(yearTotals.income)}</span> • Spending:{' '}
          <span className="text-[#FB7185]">{formatTooltipINR(yearTotals.spending)}</span> • Net Profit:{' '}
          <span className="text-[#38BDF8]">{formatTooltipINR(yearTotals.netProfit)}</span>
        </p>
      </section>

      <section aria-label="Monthly breakdown table" className="rounded-[20px] border border-white/[0.08] bg-[#12151E] p-5 sm:p-6">
        <h3 className="text-sm font-semibold text-white">Jan–Dec Breakdown ({year})</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8A94A6]">
                <th className="py-2 pr-3">Month</th>
                <th className="py-2 px-3 text-right">Income</th>
                <th className="py-2 px-3 text-right">Spending</th>
                <th className="py-2 pl-3 text-right">Net Profit</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {seriesData.map((p) => (
                <tr
                  key={p.month}
                  className={`border-b border-white/[0.04] ${p.month === selectedMonth ? 'bg-[#1B2A4A]/35' : ''}`}
                >
                  <td className="py-2 pr-3 font-medium text-[#E5E7EB]">{monthLongLabel(p.month)}</td>
                  <td className="py-2 px-3 text-right text-[#34D399]">{formatTooltipINR(p.income)}</td>
                  <td className="py-2 px-3 text-right text-[#FB7185]">{formatTooltipINR(p.spending)}</td>
                  <td className={`py-2 pl-3 text-right font-semibold ${p.netProfit >= 0 ? 'text-[#38BDF8]' : 'text-[#FB7185]'}`}>
                    {formatTooltipINR(p.netProfit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
