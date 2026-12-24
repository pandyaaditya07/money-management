import { formatCompactINR } from './businessAnalytics.ts';

export type BusinessChartKey = 'income' | 'spending' | 'netProfit';

export interface BusinessChartSeriesConfig {
  key: BusinessChartKey;
  label: string;
  color: string;
}

export interface BusinessChartPoint {
  label: string;
  income: number;
  spending: number;
  netProfit: number;
}

export interface BusinessChartImage {
  dataUrl: string;
  width: number;
  height: number;
}

export const BUSINESS_CHART_SERIES: readonly BusinessChartSeriesConfig[] = [
  { key: 'income', label: 'Income', color: '#34D399' },
  { key: 'spending', label: 'Spending', color: '#FB7185' },
  { key: 'netProfit', label: 'Net Profit', color: '#38BDF8' },
] as const;

function niceBound(value: number): number {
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

/**
 * Renders the business Income / Spending / Net Profit chart to an offscreen canvas
 * and returns a PNG data URL for direct jsPDF embedding (no new browser tab).
 * Mirrors the dark palette and compact ₹ axis labels of `reportChartImage.ts`.
 */
export function renderBusinessChartImage(options: {
  title: string;
  subtitle: string;
  points: readonly BusinessChartPoint[];
  kind: 'line' | 'bar';
  series?: readonly BusinessChartSeriesConfig[];
}): BusinessChartImage {
  const { title, subtitle, points, kind } = options;
  const series = options.series ?? BUSINESS_CHART_SERIES;

  const width = 1400;
  const height = 620;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for report chart rendering.');
  }

  ctx.fillStyle = '#12151E';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);

  const left = 110;
  const right = 36;
  const top = 90;
  const bottom = 86;
  const plotW = width - left - right;
  const plotH = height - top - bottom;

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  ctx.fillText(title, left, 38);
  ctx.fillStyle = '#8A94A6';
  ctx.font = '400 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  ctx.fillText(subtitle, left, 62);

  // Legend
  let legendX = left;
  const legendY = height - 28;
  ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  for (const cfg of series) {
    ctx.fillStyle = cfg.color;
    ctx.fillRect(legendX, legendY - 9, 10, 10);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText(cfg.label, legendX + 16, legendY);
    legendX += ctx.measureText(cfg.label).width + 48;
  }

  const values = points.flatMap((p) => series.map((s) => p[s.key]));
  const rawMax = Math.max(0, ...values);
  const rawMin = Math.min(0, ...values);
  const yMax = niceBound(rawMax * 1.12);
  const yMin = rawMin < 0 ? -niceBound(Math.abs(rawMin) * 1.12) : 0;
  const yForValue = (v: number): number =>
    top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;

  const tickCount = 4;
  ctx.font = '400 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  for (let i = 0; i <= tickCount; i += 1) {
    const value = yMin + ((yMax - yMin) / tickCount) * i;
    const yy = yForValue(value);
    ctx.strokeStyle = Math.abs(value) < 0.0001 ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.06)';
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

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.strokeRect(left, top, plotW, plotH);

  const pointCount = points.length;
  if (pointCount === 0) {
    return { dataUrl: canvas.toDataURL('image/png'), width, height };
  }

  const xForIndex = (i: number): number => {
    if (kind === 'bar') {
      const slot = plotW / pointCount;
      return left + slot * (i + 0.5);
    }
    if (pointCount <= 1) return left + plotW / 2;
    return left + (i * plotW) / (pointCount - 1);
  };

  // X labels (sparse)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#8A94A6';
  const maxLabels = 12;
  const labelEvery = Math.max(1, Math.ceil(pointCount / maxLabels));
  for (let i = 0; i < pointCount; i += 1) {
    if (i % labelEvery !== 0 && i !== pointCount - 1) continue;
    const label = points[i].label;
    ctx.fillText(label.length > 14 ? `${label.slice(0, 14)}…` : label, xForIndex(i), top + plotH + 10);
  }

  const zeroY = yForValue(0);

  if (kind === 'bar') {
    const slot = plotW / pointCount;
    const groupW = Math.min(slot * 0.72, 76);
    const barW = groupW / series.length;
    for (let i = 0; i < pointCount; i += 1) {
      const centerX = xForIndex(i);
      series.forEach((cfg, sIdx) => {
        const value = points[i][cfg.key];
        const yVal = yForValue(value);
        const bx = centerX - groupW / 2 + sIdx * barW;
        ctx.fillStyle = cfg.color;
        ctx.fillRect(bx + 1, Math.min(zeroY, yVal), Math.max(1, barW - 2), Math.max(1, Math.abs(yVal - zeroY)));
      });
    }
  } else {
    for (const cfg of series) {
      const coords = points.map((p, i) => ({ x: xForIndex(i), y: yForValue(p[cfg.key]) }));
      ctx.save();
      ctx.strokeStyle = cfg.color;
      ctx.lineWidth = cfg.key === 'netProfit' ? 2.75 : 2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      coords.forEach((c, i) => {
        if (i === 0) ctx.moveTo(c.x, c.y);
        else ctx.lineTo(c.x, c.y);
      });
      ctx.stroke();
      ctx.restore();

      for (const c of coords) {
        ctx.fillStyle = cfg.color;
        ctx.beginPath();
        ctx.arc(c.x, c.y, cfg.key === 'netProfit' ? 3.5 : 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#12151E';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  return { dataUrl: canvas.toDataURL('image/png'), width, height };
}
