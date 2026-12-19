import type { BudgetBreakdown, MonthlyIncome } from '../types/budget.ts';
import { formatINR } from './budgetEngine.ts';
import type { CumulativeTrendPoint } from './analyticsUtils.ts';

type SeriesKey = 'overall' | 'needs' | 'wants' | 'savings';

interface SeriesConfig {
  key: SeriesKey;
  label: string;
  strokeWidth: number;
}

const SERIES_CONFIGS: readonly SeriesConfig[] = [
  { key: 'overall', label: 'Overall Net', strokeWidth: 2.75 },
  { key: 'needs', label: 'Needs', strokeWidth: 2 },
  { key: 'wants', label: 'Wants', strokeWidth: 2 },
  { key: 'savings', label: 'Savings & Investments', strokeWidth: 2 },
];

const OVER_BUDGET_SERIES_COLOR = '#F43F5E';

function formatCompactINR(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 100000) {
    const lakhs = abs / 100000;
    return `${sign}₹${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)}L`;
  }
  if (abs >= 1000) {
    const k = abs / 1000;
    return `${sign}₹${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `${sign}₹${abs}`;
}

function getSeriesColors(breakdown: BudgetBreakdown): Record<SeriesKey, string> {
  return {
    overall: '#38BDF8',
    needs: breakdown.needs.isOverBudget ? OVER_BUDGET_SERIES_COLOR : '#FB7185',
    wants: breakdown.wants.isOverBudget ? OVER_BUDGET_SERIES_COLOR : '#34D399',
    savings: breakdown.savings.isOverBudget ? OVER_BUDGET_SERIES_COLOR : '#818CF8',
  };
}

function niceMax(value: number): number {
  if (value <= 0) return 1000;
  const exponent = Math.floor(Math.log10(value));
  const base = 10 ** exponent;
  const fraction = value / base;
  let niceFraction = 1;
  if (fraction <= 1) niceFraction = 1;
  else if (fraction <= 2) niceFraction = 2;
  else if (fraction <= 5) niceFraction = 5;
  else niceFraction = 10;
  return niceFraction * base;
}

export interface ReportChartImage {
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * Deterministically renders the cumulative trend chart (matching Analytics view)
 * to an offscreen canvas and returns a PNG data URL for jsPDF embedding.
 */
export function renderCumulativeTrendChartImage(options: {
  seriesData: readonly CumulativeTrendPoint[];
  monthlyIncome: MonthlyIncome;
  breakdown: BudgetBreakdown;
  monthLabel: string;
}): ReportChartImage {
  const { seriesData, monthlyIncome, breakdown, monthLabel } = options;
  const colors = getSeriesColors(breakdown);

  const width = 1400;
  const height = 620;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for report chart rendering.');
  }

  // Background / card
  ctx.fillStyle = '#12151E';
  ctx.fillRect(0, 0, width, height);
  // subtle border
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);

  const left = 90;
  const right = 36;
  const top = 86;
  const bottom = 86;
  const plotW = width - left - right;
  const plotH = height - top - bottom;

  // Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  ctx.fillText('Cumulative Spending & Allocation Trend', left, 38);
  ctx.fillStyle = '#8A94A6';
  ctx.font = '400 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  const subtitle = `${monthLabel} • ${Math.max(0, seriesData.length - 1)} ${seriesData.length - 1 === 1 ? 'entry' : 'entries'}${monthlyIncome.amount > 0 ? ` • Income target ${formatINR(monthlyIncome.amount)}` : ''}`;
  ctx.fillText(subtitle, left, 60);

  // Legend
  let legendX = left;
  const legendY = height - 28;
  ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  for (const cfg of SERIES_CONFIGS) {
    ctx.fillStyle = colors[cfg.key];
    ctx.fillRect(legendX, legendY - 9, 10, 10);
    ctx.fillStyle = '#CBD5E1';
    const label = cfg.label;
    ctx.fillText(label, legendX + 16, legendY);
    legendX += ctx.measureText(label).width + 42;
  }

  const maxSeries = Math.max(
    0,
    ...seriesData.flatMap((p) => [p.overall, p.needs, p.wants, p.savings]),
  );
  const yMaxRaw = Math.max(maxSeries, monthlyIncome.amount > 0 ? monthlyIncome.amount : 0);
  const yMax = niceMax(yMaxRaw * 1.12);
  const yMin = 0;

  const pointCount = seriesData.length;
  const xForIndex = (i: number): number => {
    if (pointCount <= 1) return left + plotW / 2;
    return left + (i * plotW) / (pointCount - 1);
  };
  const yForValue = (v: number): number => {
    const ratio = (v - yMin) / (yMax - yMin || 1);
    return top + plotH - ratio * plotH;
  };

  // Grid + Y axis labels
  const tickCount = 4;
  ctx.font = '400 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  for (let i = 0; i <= tickCount; i += 1) {
    const value = (yMax / tickCount) * i;
    const yy = yForValue(value);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left, yy);
    ctx.lineTo(left + plotW, yy);
    ctx.stroke();

    ctx.fillStyle = '#8A94A6';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatCompactINR(value), left - 10, yy);
  }

  // X labels (sparse)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#8A94A6';
  const maxLabels = 6;
  const labelEvery = Math.max(1, Math.ceil(pointCount / maxLabels));
  for (let i = 0; i < pointCount; i += 1) {
    const isLast = i === pointCount - 1;
    if (i % labelEvery !== 0 && !isLast) continue;
    const p = seriesData[i];
    const x = xForIndex(i);
    const label = p.shortLabel.length > 16 ? `${p.shortLabel.slice(0, 16)}…` : p.shortLabel;
    ctx.fillText(label, x, top + plotH + 10);
  }

  // Axes border
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.strokeRect(left, top, plotW, plotH);

  // Income reference line
  if (monthlyIncome.amount > 0) {
    const yIncome = yForValue(monthlyIncome.amount);
    ctx.save();
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(left, yIncome);
    ctx.lineTo(left + plotW, yIncome);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#FBBF24';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    ctx.fillText(`Income ${formatCompactINR(monthlyIncome.amount)}`, left + 8, yIncome - 4);
  }

  const drawSeries = (key: SeriesKey, strokeWidth: number, fillOverall = false) => {
    if (pointCount === 0) return;
    const color = colors[key];
    const coords = seriesData.map((p, i) => ({ x: xForIndex(i), y: yForValue(p[key]) }));

    if (fillOverall && coords.length > 0) {
      ctx.save();
      const gradient = ctx.createLinearGradient(0, top, 0, top + plotH);
      gradient.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
      gradient.addColorStop(1, 'rgba(56, 189, 248, 0.00)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(coords[0].x, yForValue(0));
      for (const c of coords) ctx.lineTo(c.x, c.y);
      ctx.lineTo(coords[coords.length - 1].x, yForValue(0));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = strokeWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    coords.forEach((c, i) => {
      if (i === 0) ctx.moveTo(c.x, c.y);
      else ctx.lineTo(c.x, c.y);
    });
    ctx.stroke();
    ctx.restore();

    // Points
    for (const c of coords) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(c.x, c.y, key === 'overall' ? 3.5 : 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#12151E';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  };

  // Draw in same visual order as analytics (overall first for fill, then others)
  drawSeries('overall', SERIES_CONFIGS[0].strokeWidth, true);
  for (const cfg of SERIES_CONFIGS.slice(1)) {
    drawSeries(cfg.key, cfg.strokeWidth, false);
  }

  return { dataUrl: canvas.toDataURL('image/png'), width, height };
}
