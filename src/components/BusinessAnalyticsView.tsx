import { Building2, Check, ChevronLeft, ChevronRight, MoreVertical, Settings2, TrendingUp } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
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

type ChartMode = 'overlay' | 'single' | 'parallel';
type SeriesKey = 'income' | 'spending' | 'netProfit';

interface SeriesConfig {
  key: SeriesKey;
  label: string;
  description: string;
  color: string;
  strokeWidth: number;
}

const SERIES_CONFIGS: readonly SeriesConfig[] = [
  { key: 'income', label: 'Income', description: 'Sales revenue', color: '#34D399', strokeWidth: 2 },
  { key: 'spending', label: 'Spending', description: 'Raw Materials + Salaries Paid', color: '#FB7185', strokeWidth: 2 },
  { key: 'netProfit', label: 'Net Profit', description: 'Income − Spending', color: '#38BDF8', strokeWidth: 2.75 },
];

/** Matches Recharts' default Job-mode (`AnalyticsView.tsx`) sweep duration & easing. */
const CHART_ANIMATION_DURATION_MS = 1500;
const CHART_ANIMATION_EASING = 'ease' as const;

const SINGLE_SERIES_LABELS: Record<SeriesKey, string> = {
  income: 'Income only',
  spending: 'Spending only',
  netProfit: 'Net Profit only',
};

interface BusinessAnalyticsViewProps {
  workspace: BusinessWorkspaceState;
  onOpenProfile?: () => void;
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

interface SingleSeriesTooltipProps {
  active?: boolean;
  payload?: readonly { payload?: BusinessMonthlyPoint }[];
  seriesKey: SeriesKey;
}

function SingleSeriesTooltip({ active, payload, seriesKey }: SingleSeriesTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;
  const cfg = SERIES_CONFIGS.find((c) => c.key === seriesKey);
  if (!cfg) return null;
  return (
    <div className="min-w-[180px] rounded-2xl border border-white/15 bg-[#0D1018]/95 p-3 text-xs shadow-[0_18px_45px_rgba(0,0,0,0.75)] backdrop-blur-md">
      <div className="font-semibold text-white tabular-nums">{monthLongLabel(point.month)}</div>
      <div className="mt-1.5 flex items-center justify-between gap-4 tabular-nums">
        <div className="flex items-center gap-2 text-[#CBD5E1]">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: cfg.color }} />
          <span>{cfg.label}</span>
        </div>
        <span className="font-bold text-white">{formatTooltipINR(point[cfg.key])}</span>
      </div>
    </div>
  );
}

export function BusinessAnalyticsView({
  workspace,
  onOpenProfile,
  onBlockedFutureDate,
}: BusinessAnalyticsViewProps) {
  const now = useNow();
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getMonthYearKey(now));
  const [chartMode, setChartMode] = useState<ChartMode>('overlay');
  const [singleSeries, setSingleSeries] = useState<SeriesKey>('income');
  const [visibleSeries, setVisibleSeries] = useState<Record<SeriesKey, boolean>>({
    income: true,
    spending: true,
    netProfit: true,
  });
  const [isChartMenuOpen, setIsChartMenuOpen] = useState(false);
  const [futureNotice, setFutureNotice] = useState<string | null>(null);
  const chartMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isChartMenuOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsChartMenuOpen(false);
    }
    function handlePointerDown(event: MouseEvent) {
      if (chartMenuRef.current && !chartMenuRef.current.contains(event.target as Node)) {
        setIsChartMenuOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handlePointerDown);
    };
  }, [isChartMenuOpen]);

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
    chartMode === 'single'
      ? { income: singleSeries === 'income', spending: singleSeries === 'spending', netProfit: singleSeries === 'netProfit' }
      : chartMode === 'parallel'
        ? { income: true, spending: true, netProfit: true }
        : visibleSeries;

  const selectedMonthLabel = formatMonthYearLabel(selectedMonth);
  const selectedMonthShort = seriesData[monthIndex]?.label ?? '';
  const activeSeriesCount = SERIES_CONFIGS.filter((cfg) => visibleSeries[cfg.key]).length;
  const chartModeLabel =
    chartMode === 'parallel'
      ? 'Parallel graphs'
      : chartMode === 'single'
        ? SINGLE_SERIES_LABELS[singleSeries]
        : `Overlay (${activeSeriesCount} ${activeSeriesCount === 1 ? 'series' : 'series'})`;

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

  function toggleOverlaySeries(key: SeriesKey) {
    setChartMode('overlay');
    setVisibleSeries((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function handleLegendClick(key: SeriesKey) {
    if (chartMode === 'single') {
      setSingleSeries(key);
      return;
    }
    if (chartMode === 'parallel') return;
    toggleOverlaySeries(key);
  }

  function renderAreaChart(
    cfg: SeriesConfig,
    visible: Record<SeriesKey, boolean>,
    height: number,
    tooltipMode: 'multi' | 'single',
    chartScopeKey: string,
  ) {
    const shown = SERIES_CONFIGS.filter((item) => visible[item.key]);
    const gradientPrefix = `business-${chartScopeKey}`;

    return (
      <div style={{ height }} className="w-full transition-[height] duration-300 ease-out">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            key={`${chartScopeKey}-${year}`}
            data={seriesData}
            margin={{ top: 12, right: 16, left: 4, bottom: 8 }}
          >
            <defs>
              {SERIES_CONFIGS.map((item) => {
                const topOpacity =
                  tooltipMode === 'multi'
                    ? item.key === 'netProfit'
                      ? 0.26
                      : 0.1
                    : 0.26;
                return (
                  <linearGradient key={item.key} id={`${gradientPrefix}-${item.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={item.color} stopOpacity={topOpacity} />
                    <stop offset="95%" stopColor={item.color} stopOpacity={0} />
                  </linearGradient>
                );
              })}
            </defs>
            <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
            <XAxis
              dataKey="label"
              stroke="#6B7280"
              tick={{ fill: '#8A94A6', fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
              minTickGap={20}
            />
            <YAxis
              stroke="#6B7280"
              tickFormatter={formatCompactINR}
              tick={{ fill: '#8A94A6', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={66}
            />
            <Tooltip
              content={
                tooltipMode === 'multi'
                  ? <BusinessChartTooltip visibleSeries={visible} />
                  : <SingleSeriesTooltip seriesKey={cfg.key} />
              }
              cursor={{ stroke: 'rgba(255,255,255,0.18)', strokeWidth: 1 }}
            />
            <ReferenceLine y={0} stroke="rgba(255,255,255,0.18)" />
            {selectedMonthShort && (
              <ReferenceLine
                x={selectedMonthShort}
                stroke="#FBBF24"
                strokeDasharray="4 4"
                strokeOpacity={0.65}
              />
            )}
            {shown.map((item) => {
              const isPrimary = item.key === 'netProfit' || tooltipMode === 'single';
              return (
                <Area
                  key={item.key}
                  type="monotone"
                  dataKey={item.key}
                  name={item.label}
                  stroke={item.color}
                  strokeWidth={item.strokeWidth}
                  fill={`url(#${gradientPrefix}-${item.key})`}
                  dot={{
                    r: isPrimary ? 3.5 : 3,
                    fill: item.color,
                    stroke: '#090A0F',
                    strokeWidth: 1.5,
                  }}
                  activeDot={{
                    r: isPrimary ? 5.5 : 5,
                    fill: item.color,
                    stroke: '#FFFFFF',
                    strokeWidth: 2,
                  }}
                  isAnimationActive
                  animationBegin={0}
                  animationDuration={CHART_ANIMATION_DURATION_MS}
                  animationEasing={CHART_ANIMATION_EASING}
                />
              );
            })}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    );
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
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <Building2 className="h-5 w-5 text-[#34D399]" />
            <h2 className="text-xl font-bold text-white">
              {workspace.profile.businessName || 'Business Analytics'}
            </h2>
            {onOpenProfile && (
              <button
                type="button"
                onClick={onOpenProfile}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#34D399]/30 bg-[#0D241F] px-2.5 py-1 text-[11px] font-semibold text-[#6EE7B7] transition hover:border-[#34D399]/60 cursor-pointer"
                title="Edit business name and opening cash balance"
              >
                <Settings2 className="h-3.5 w-3.5" /> Business Profile
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-[#8A94A6]">
            Income, Spending &amp; Net Profit. Spending = Raw Material / Import Purchases + Salaries Paid. Owner Draws affect cash only, never net profit.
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
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-white">Business Trends ({year})</h3>
              <span className="rounded-full border border-[#3B82F6]/25 bg-[#142038] px-2.5 py-0.5 text-[11px] font-medium text-[#93C5FD]">
                {chartModeLabel}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[#8A94A6]">
              {chartMode === 'parallel'
                ? 'Parallel view: inspect Income, Spending and Net Profit side-by-side.'
                : chartMode === 'single'
                  ? `Single graph: ${SERIES_CONFIGS.find((c) => c.key === singleSeries)?.description} for Jan–Dec ${year}.`
                  : 'Overlay view: plot multiple series on one graph. Use the 3-dot menu to switch to a single graph or parallel graphs.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Interactive legend toggles (same pattern as Job mode AnalyticsView) */}
            <div
              role="group"
              aria-label="Toggle business chart series"
              className="flex flex-wrap items-center gap-2"
            >
              {SERIES_CONFIGS.map((cfg) => {
                const enabled = activeSeries[cfg.key];
                return (
                  <button
                    key={cfg.key}
                    type="button"
                    onClick={() => handleLegendClick(cfg.key)}
                    aria-pressed={enabled}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                      enabled ? 'border-white/15 bg-[#0B0D14] text-[#E5E7EB]' : 'border-white/[0.06] bg-transparent text-[#6B7280]'
                    }`}
                    title={cfg.description}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: enabled ? cfg.color : '#4B5563' }} />
                    {cfg.label}
                  </button>
                );
              })}
            </div>

            {/* 3-dot chart selector */}
            <div className="relative" ref={chartMenuRef}>
              <button
                type="button"
                onClick={() => setIsChartMenuOpen((prev) => !prev)}
                aria-label="Chart view options"
                aria-expanded={isChartMenuOpen}
                aria-haspopup="menu"
                title="Chart view options"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.1] bg-[#0B0D14] text-[#CBD5E1] transition hover:border-white/25 hover:text-white cursor-pointer"
              >
                <MoreVertical className="h-4 w-4" />
              </button>

              {isChartMenuOpen && (
                <div
                  role="menu"
                  aria-label="Select chart display mode"
                  className="chart-mode-enter absolute right-0 z-30 mt-2 w-64 rounded-2xl border border-white/10 bg-[#12151E] p-2 shadow-[0_24px_60px_rgba(0,0,0,0.7)]"
                >
                  <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A94A6]">
                    Overlay multiple series
                  </p>
                  {SERIES_CONFIGS.map((cfg) => (
                    <button
                      key={`overlay-${cfg.key}`}
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={chartMode === 'overlay' && visibleSeries[cfg.key]}
                      onClick={() => toggleOverlaySeries(cfg.key)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs text-[#E5E7EB] transition hover:bg-white/5 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: cfg.color }} />
                        {cfg.label}
                      </span>
                      {chartMode === 'overlay' && visibleSeries[cfg.key] && <Check className="h-3.5 w-3.5 text-[#34D399]" />}
                    </button>
                  ))}

                  <div className="my-1.5 border-t border-white/[0.08]" />
                  <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A94A6]">
                    Inspect one graph
                  </p>
                  {SERIES_CONFIGS.map((cfg) => (
                    <button
                      key={`single-${cfg.key}`}
                      type="button"
                      role="menuitemradio"
                      aria-checked={chartMode === 'single' && singleSeries === cfg.key}
                      onClick={() => { setChartMode('single'); setSingleSeries(cfg.key); setIsChartMenuOpen(false); }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs text-[#E5E7EB] transition hover:bg-white/5 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: cfg.color }} />
                        {SINGLE_SERIES_LABELS[cfg.key]}
                      </span>
                      {chartMode === 'single' && singleSeries === cfg.key && <Check className="h-3.5 w-3.5 text-[#60A5FA]" />}
                    </button>
                  ))}

                  <div className="my-1.5 border-t border-white/[0.08]" />
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={chartMode === 'parallel'}
                    onClick={() => { setChartMode('parallel'); setIsChartMenuOpen(false); }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#E5E7EB] transition hover:bg-white/5 cursor-pointer"
                  >
                    <span>Parallel graphs (side-by-side)</span>
                    {chartMode === 'parallel' && <Check className="h-3.5 w-3.5 text-[#34D399]" />}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {chartMode === 'parallel' ? (
          <div
            key="mode-parallel"
            className="chart-mode-enter mt-5 grid min-h-[360px] gap-4 md:grid-cols-2 xl:grid-cols-3"
          >
            {SERIES_CONFIGS.map((cfg) => (
              <div
                key={cfg.key}
                className="rounded-2xl border border-white/[0.07] bg-[#0B0D14] p-4 transition-colors duration-200 hover:border-white/15"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: cfg.color }} />
                      <p className="text-xs font-semibold text-white">{cfg.label}</p>
                    </div>
                    <p className="mt-0.5 text-[10px] text-[#8A94A6]">{cfg.description}</p>
                  </div>
                  <p className="text-xs font-bold tabular-nums text-white">{formatTooltipINR(yearTotals[cfg.key])}</p>
                </div>
                <div className="mt-3">
                  {renderAreaChart(
                    cfg,
                    {
                      income: cfg.key === 'income',
                      spending: cfg.key === 'spending',
                      netProfit: cfg.key === 'netProfit',
                    },
                    220,
                    'single',
                    `parallel-${cfg.key}`,
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div key={`mode-${chartMode}-${chartMode === 'single' ? singleSeries : 'all'}`} className="chart-mode-enter mt-5 min-h-[360px]">
            {renderAreaChart(
              SERIES_CONFIGS.find((c) => c.key === singleSeries) ?? SERIES_CONFIGS[0],
              activeSeries,
              360,
              chartMode === 'overlay' ? 'multi' : 'single',
              chartMode === 'overlay' ? 'overlay' : `single-${singleSeries}`,
            )}
          </div>
        )}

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
