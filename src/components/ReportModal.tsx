import { FileDown, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { NOTO_SANS_REPORT_BASE64 } from '../assets/NotoSans-Report.base64.ts';
import type { MultiMonthBudgetState } from '../types/budget.ts';
import { buildCumulativeMonthSeries } from '../utils/analyticsUtils.ts';
import {
  calculateAllBucketSummaries,
  calculateAvailableBalance,
  formatINR,
} from '../utils/budgetEngine.ts';
import { renderCumulativeTrendChartImage } from '../utils/reportChartImage.ts';
import {
  MONTHS_FULL,
  compareTransactionsDesc,
  formatMonthYearLabel,
  formatOrdinalDate,
  getLocalTime24,
  getTransactionDateKey,
  getTransactionMonthKey,
  getTransactionTime24,
  getYearOptions,
  MIN_SELECTABLE_YEAR,
} from '../utils/dateUtils.ts';

interface ReportModalProps {
  isOpen: boolean;
  selectedMonth: string;
  workspaceState: MultiMonthBudgetState;
  userName: string | null;
  onClose: () => void;
  onEmptyMonth: (message: string) => void;
}

const BUCKET_LABELS = {
  needs: 'Needs',
  wants: 'Wants',
  savings: 'Savings & Investments',
} as const;

function formatEntryDateTime(dateKey: string, time: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const safeDate = new Date(y || 0, (m || 1) - 1, d || 1);
  return `${formatOrdinalDate(safeDate)} ${time}`;
}

function safeFilePart(value: string): string {
  return value.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function registerReportFont(doc: jsPDF): string {
  // Embed a Unicode font so the ₹ (U+20B9) glyph and en-IN text render correctly.
  // The same regular face is registered as bold to prevent jsPDF from falling back
  // to core fonts (which do not include ₹).
  const fileName = 'NotoSans-Report.ttf';
  const family = 'NotoSansReport';
  doc.addFileToVFS(fileName, NOTO_SANS_REPORT_BASE64);
  doc.addFont(fileName, family, 'normal');
  doc.addFont(fileName, family, 'bold');
  doc.setFont(family, 'normal');
  return family;
}

export function ReportModal({
  isOpen,
  selectedMonth,
  workspaceState,
  userName,
  onClose,
  onEmptyMonth,
}: ReportModalProps) {
  const [year, setYear] = useState<number>(() => {
    const [y] = selectedMonth.split('-').map(Number);
    return Number.isFinite(y) ? y : new Date().getFullYear();
  });
  const [monthIndex, setMonthIndex] = useState<number>(() => {
    const [, m] = selectedMonth.split('-').map(Number);
    return Number.isFinite(m) ? Math.max(0, Math.min(11, m - 1)) : new Date().getMonth();
  });

  const yearOptions = useMemo(() => getYearOptions(MIN_SELECTABLE_YEAR), []);
  const targetMonth = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

  if (!isOpen) return null;

  function handleGenerate(event: FormEvent) {
    event.preventDefault();

    const config = workspaceState.budgetsByMonth[targetMonth];
    const monthTransactions = workspaceState.transactions
      .filter((tx) => getTransactionMonthKey(tx) === targetMonth)
      .sort(compareTransactionsDesc);

    if (monthTransactions.length === 0) {
      onEmptyMonth(`No entries found for ${formatMonthYearLabel(targetMonth)}. PDF was not generated.`);
      return;
    }

    const monthlyIncome = config?.monthlyIncome ?? { amount: 0, currency: 'INR' as const };
    const splitRule = config?.splitRule ?? { needs: 50, wants: 20, savings: 30 };
    const breakdown = calculateAllBucketSummaries(monthlyIncome, splitRule, monthTransactions);
    const availableCash = calculateAvailableBalance(monthlyIncome, monthTransactions);
    const totalOutflow = breakdown.needs.actual + breakdown.wants.actual + breakdown.savings.actual;
    const savingsExtra = Math.max(0, breakdown.savings.actual - breakdown.savings.target);
    const debt = Math.max(0, -availableCash);

    const statusRows: string[] = [];
    (['needs', 'wants'] as const).forEach((bucket) => {
      const b = breakdown[bucket];
      if (b.isOverBudget) {
        statusRows.push(
          `${BUCKET_LABELS[bucket]}: Over by ${formatINR(b.overage)} (actual ${formatINR(b.actual)} / target ${formatINR(b.target)})`,
        );
      } else {
        statusRows.push(
          `${BUCKET_LABELS[bucket]}: Within limit (${formatINR(b.actual)} / ${formatINR(b.target)}, remaining ${formatINR(b.remaining)})`,
        );
      }
    });
    const savings = breakdown.savings;
    statusRows.push(
      savingsExtra > 0
        ? `Savings & Investments: ${formatINR(savingsExtra)} above target (actual ${formatINR(savings.actual)} / target ${formatINR(savings.target)})`
        : `Savings & Investments: ${formatINR(savings.actual)} / target ${formatINR(savings.target)} (${savings.remaining > 0 ? `${formatINR(savings.remaining)} remaining to target` : 'target met'})`,
    );
    statusRows.push(
      debt > 0
        ? `Dear ${userName ?? 'User'}, you are in dept of ${formatINR(debt)}`
        : `Available Cash: ${formatINR(availableCash)} (no debt).`,
    );

    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const font = registerReportFont(doc);
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 40;
    const contentWidth = pageWidth - margin * 2;
    let y = 44;

    const ensureSpace = (needed: number) => {
      const pageHeight = doc.internal.pageSize.getHeight();
      if (y + needed > pageHeight - 40) {
        doc.addPage();
        doc.setFont(font, 'normal');
        y = 40;
      }
    };

    // Header
    doc.setFont(font, 'bold');
    doc.setFontSize(18);
    doc.setTextColor(17, 24, 39);
    doc.text('Money Management Report', margin, y);
    y += 20;

    doc.setFont(font, 'normal');
    doc.setFontSize(11);
    doc.setTextColor(75, 85, 99);
    doc.text(formatMonthYearLabel(targetMonth), margin, y);
    y += 16;

    const generatedAt = `${formatOrdinalDate(new Date())} ${getLocalTime24(new Date())}`;
    const metaLines = [
      `Generated for: ${userName ?? 'User'}`,
      `Generated on: ${generatedAt}`,
      `Selected period: ${formatMonthYearLabel(targetMonth)}`,
    ];
    doc.setFontSize(9);
    metaLines.forEach((line) => {
      doc.text(line, margin, y);
      y += 13;
    });

    y += 8;
    doc.setDrawColor(229, 231, 235);
    doc.line(margin, y, pageWidth - margin, y);
    y += 18;

    // Summary KPIs
    doc.setFont(font, 'bold');
    doc.setFontSize(12);
    doc.setTextColor(17, 24, 39);
    doc.text('Summary', margin, y);
    y += 10;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: { font, fontSize: 9, cellPadding: 6, textColor: [31, 41, 55], lineColor: [229, 231, 235] },
      headStyles: { fillColor: [243, 244, 246], textColor: [55, 65, 81], fontStyle: 'bold' },
      head: [['Metric', 'Value']],
      body: [
        ['Monthly Income', formatINR(monthlyIncome.amount)],
        ['Unallocated Cash / Available Balance', formatINR(availableCash)],
        ['Total Outflow', formatINR(totalOutflow)],
        ['Active Split Rule', `${splitRule.needs} / ${splitRule.wants} / ${splitRule.savings}`],
      ],
      columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === 1 && data.column.index === 1 && availableCash < 0) {
          data.cell.styles.textColor = [220, 38, 38];
        }
      },
    });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;

    // Targets vs Actuals
    ensureSpace(120);
    doc.setFont(font, 'bold');
    doc.setFontSize(12);
    doc.setTextColor(17, 24, 39);
    doc.text('Targets vs Actuals', margin, y);
    y += 10;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: { font, fontSize: 9, cellPadding: 6, textColor: [31, 41, 55], lineColor: [229, 231, 235] },
      headStyles: { fillColor: [243, 244, 246], textColor: [55, 65, 81], fontStyle: 'bold' },
      head: [['Bucket', 'Target', 'Actual', 'Difference (Target - Actual)']],
      body: [
        ['Needs', formatINR(breakdown.needs.target), formatINR(breakdown.needs.actual), formatINR(breakdown.needs.remaining)],
        ['Wants', formatINR(breakdown.wants.target), formatINR(breakdown.wants.actual), formatINR(breakdown.wants.remaining)],
        ['Savings & Investments', formatINR(breakdown.savings.target), formatINR(breakdown.savings.actual), formatINR(breakdown.savings.remaining)],
      ],
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right', fontStyle: 'bold' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 3) {
          const buckets = [breakdown.needs, breakdown.wants, breakdown.savings] as const;
          const b = buckets[data.row.index];
          if (b && b.remaining < 0) data.cell.styles.textColor = [220, 38, 38];
        }
      },
    });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;

    // Analytics chart (cumulative trend) for the selected month
    const seriesData = buildCumulativeMonthSeries(targetMonth, monthTransactions);
    if (seriesData.length > 0) {
      ensureSpace(90);
      doc.setFont(font, 'bold');
      doc.setFontSize(12);
      doc.setTextColor(17, 24, 39);
      doc.text('Cumulative Spending & Allocation Trend (Analytics)', margin, y);
      y += 10;

      try {
        const chart = renderCumulativeTrendChartImage({
          seriesData,
          monthlyIncome,
          breakdown,
          monthLabel: formatMonthYearLabel(targetMonth),
        });
        const renderWidth = contentWidth;
        const renderHeight = (chart.height / chart.width) * renderWidth;
        ensureSpace(renderHeight + 20);
        doc.addImage(chart.dataUrl, 'PNG', margin, y, renderWidth, renderHeight, undefined, 'FAST');
        y += renderHeight + 18;
      } catch {
        // Chart rendering is best-effort; the rest of the report remains downloadable.
        doc.setFont(font, 'normal');
        doc.setFontSize(9);
        doc.setTextColor(107, 114, 128);
        doc.text('Chart could not be rendered for this report.', margin, y + 10);
        y += 24;
      }
    }

    // Overspend / Savings Status
    ensureSpace(90);
    doc.setFont(font, 'bold');
    doc.setFontSize(12);
    doc.setTextColor(17, 24, 39);
    doc.text('Overspend / Savings Status', margin, y);
    y += 14;
    doc.setFont(font, 'normal');
    doc.setFontSize(9);
    doc.setTextColor(31, 41, 55);
    statusRows.forEach((line) => {
      const wrapped = doc.splitTextToSize(`• ${line}`, contentWidth) as string[];
      ensureSpace(wrapped.length * 12 + 4);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 12 + 4;
    });

    y += 10;

    // Logged Entries
    ensureSpace(80);
    doc.setFont(font, 'bold');
    doc.setFontSize(12);
    doc.setTextColor(17, 24, 39);
    doc.text(`Logged Entries (${monthTransactions.length})`, margin, y);
    y += 10;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: { font, fontSize: 8.5, cellPadding: 5, textColor: [31, 41, 55], lineColor: [229, 231, 235], overflow: 'linebreak' },
      headStyles: { fillColor: [243, 244, 246], textColor: [55, 65, 81], fontStyle: 'bold' },
      head: [['Date & Time', 'Description / Place', 'Bucket', 'Category', 'Amount']],
      body: monthTransactions.map((tx) => {
        const dateKey = getTransactionDateKey(tx);
        const time = getTransactionTime24(tx) || '00:00';
        return [
          formatEntryDateTime(dateKey, time),
          tx.title,
          BUCKET_LABELS[tx.bucket],
          tx.category || 'Uncategorized',
          formatINR(tx.amount),
        ];
      }),
      columnStyles: {
        0: { cellWidth: 120 },
        4: { halign: 'right', cellWidth: 75 },
      },
    });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 16;

    ensureSpace(24);
    doc.setFont(font, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(107, 114, 128);
    doc.text(
      'Amounts shown in INR (₹) with Indian number formatting. Difference = target − actual (negative means over target/outflow).',
      margin,
      y,
    );

    const monthLabel = formatMonthYearLabel(targetMonth);
    const fileName = `Money-Management-Report-${safeFilePart(monthLabel)}.pdf`;
    doc.save(fileName);
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Generate report"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-[22px] border border-white/10 bg-[#12151E] p-6 shadow-[0_28px_80px_rgba(0,0,0,0.75)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold tracking-[0.1em] text-[#60A5FA] uppercase">
              PDF Report
            </div>
            <h2 className="mt-1 text-lg font-bold text-white">Generate Report</h2>
            <p className="mt-1 text-xs text-[#8A94A6]">
              Select a month and year to export a clean PDF summary.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report modal"
            className="rounded-lg p-1.5 text-[#8A94A6] transition hover:bg-white/5 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleGenerate} className="mt-5 space-y-4">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0B0D14] p-4">
            <div className="text-[10px] font-semibold tracking-[0.1em] text-[#6B7280] uppercase">
              Report Period
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#9CA3AF]">Month</span>
                <select
                  value={monthIndex}
                  onChange={(e) => setMonthIndex(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#12151E] px-3 py-2.5 text-sm text-white outline-none focus:border-[#3B82F6]"
                >
                  {MONTHS_FULL.map((label, idx) => (
                    <option key={label} value={idx}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#9CA3AF]">Year</span>
                <select
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#12151E] px-3 py-2.5 text-sm text-white tabular-nums outline-none focus:border-[#3B82F6]"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="mt-3 text-[11px] text-[#8A94A6] tabular-nums">
              Selected:{' '}
              <span className="font-medium text-[#CBD5E1]">{formatMonthYearLabel(targetMonth)}</span>
            </p>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2.5 text-xs font-semibold text-[#9CA3AF] transition hover:bg-white/5 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_24px_rgba(37,99,235,0.35)] transition hover:bg-[#1D4ED8] cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Generate PDF</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
