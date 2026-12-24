import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { NOTO_SANS_REPORT_BASE64 } from '../assets/NotoSans-Report.base64.ts';
import type { BusinessWorkspaceState } from '../types/business.ts';
import {
  buildBusinessMonthlySeries,
  buildTopProducts,
  getYearMonths,
  sumSeries,
} from './businessAnalytics.ts';
import { calculateBusinessMetrics } from './businessEngine.ts';
import { formatINR } from './budgetEngine.ts';
import {
  formatOrdinalDate,
  formatMonthYearLabel,
  getLocalTime24,
  MONTHS_FULL,
} from './dateUtils.ts';
import { renderBusinessChartImage, type BusinessChartPoint } from './businessReportChartImage.ts';

type PdfDoc = jsPDF & { lastAutoTable?: { finalY: number } };

export interface BusinessPdfOptions {
  workspace: BusinessWorkspaceState;
  userName: string | null;
  includeOwnerDraw: boolean;
}

function safeFilePart(value: string): string {
  return value.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function registerReportFont(doc: jsPDF): string {
  // Same embedded NotoSans-Report Unicode font as Job reports and salary slips (renders ₹).
  const fileName = 'NotoSans-Report.ttf';
  const family = 'NotoSansReport';
  doc.addFileToVFS(fileName, NOTO_SANS_REPORT_BASE64);
  doc.addFont(fileName, family, 'normal');
  doc.addFont(fileName, family, 'bold');
  doc.setFont(family, 'normal');
  return family;
}

function createBusinessDoc(): { doc: jsPDF; font: string; margin: number; contentWidth: number; ensureSpace: (needed: number) => void; writeHeading: (title: string) => void; getY: () => number; setY: (y: number) => void } {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const font = registerReportFont(doc);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;
  let y = 44;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 40) {
      doc.addPage();
      doc.setFont(font, 'normal');
      y = 40;
    }
  };

  return {
    doc,
    font,
    margin,
    contentWidth,
    ensureSpace,
    getY: () => y,
    setY: (next: number) => { y = next; },
    writeHeading: (title: string) => {
      ensureSpace(30);
      doc.setFont(font, 'bold');
      doc.setFontSize(12);
      doc.setTextColor(17, 24, 39);
      doc.text(title, margin, y);
      y += 10;
    },
  };
}

function afterTable(doc: jsPDF, fallbackY: number): number {
  return (doc as PdfDoc).lastAutoTable?.finalY ?? fallbackY;
}

function tableStyles(font: string, fontSize = 9) {
  return {
    font,
    fontSize,
    cellPadding: 6,
    textColor: [31, 41, 55] as [number, number, number],
    lineColor: [229, 231, 235] as [number, number, number],
    overflow: 'linebreak' as const,
  };
}

const HEAD_STYLES = {
  fillColor: [243, 244, 246] as [number, number, number],
  textColor: [55, 65, 81] as [number, number, number],
  fontStyle: 'bold' as const,
};

function formatEntryDateTime(dateIso: string): string {
  const date = new Date(dateIso);
  if (Number.isNaN(date.getTime())) return dateIso.slice(0, 10);
  return `${formatOrdinalDate(date)} ${getLocalTime24(date)}`;
}

function resolveEmployeeName(workspace: BusinessWorkspaceState, payment: { slipId?: string; employeeId?: string; note?: string }): string {
  if (payment.slipId) {
    const slip = workspace.salarySlips.find((s) => s.id === payment.slipId);
    if (slip) return slip.employeeSnapshot.employee_name;
  }
  if (payment.employeeId) {
    const employee = workspace.employees.find((e) => e.id === payment.employeeId);
    if (employee) return employee.employee_name;
  }
  const match = payment.note?.match(/Salary slip:\s*([^(]+)/);
  if (match?.[1]) return match[1].trim();
  return 'Unassigned salary payment';
}

function formatShortEntryLabel(dateIso: string): string {
  const date = new Date(dateIso);
  if (Number.isNaN(date.getTime())) return dateIso.slice(5, 10);
  const monthShort = MONTHS_FULL[date.getMonth()]?.slice(0, 3) ?? '';
  return `${date.getDate()} ${monthShort} ${getLocalTime24(date)}`;
}

function buildMonthlyCumulativePoints(workspace: BusinessWorkspaceState, month: string): BusinessChartPoint[] {
  type Event = { sortKey: string; label: string; income: number; spending: number };
  const events: Event[] = [
    ...workspace.sales
      .filter((s) => s.date.slice(0, 7) === month)
      .map((s) => ({ sortKey: s.date, label: formatShortEntryLabel(s.date), income: s.sellPrice, spending: 0 })),
    ...workspace.purchases
      .filter((p) => p.date.slice(0, 7) === month)
      .map((p) => ({ sortKey: p.date, label: formatShortEntryLabel(p.date), income: 0, spending: p.costAmount })),
    ...(workspace.salaryPayments ?? [])
      .filter((s) => s.date.slice(0, 7) === month)
      .map((s) => ({ sortKey: s.date, label: formatShortEntryLabel(s.date), income: 0, spending: s.amount })),
  ].sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  let income = 0;
  let spending = 0;
  const points: BusinessChartPoint[] = [
    { label: 'Start', income: 0, spending: 0, netProfit: 0 },
  ];
  for (const ev of events) {
    income += ev.income;
    spending += ev.spending;
    points.push({ label: ev.label, income, spending, netProfit: income - spending });
  }
  return points;
}

function writeChart(
  ctx: ReturnType<typeof createBusinessDoc>,
  chart: { dataUrl: string; width: number; height: number },
) {
  const renderWidth = ctx.contentWidth;
  const renderHeight = (chart.height / chart.width) * renderWidth;
  ctx.ensureSpace(renderHeight + 20);
  ctx.doc.addImage(chart.dataUrl, 'PNG', ctx.margin, ctx.getY(), renderWidth, renderHeight, undefined, 'FAST');
  ctx.setY(ctx.getY() + renderHeight + 18);
}

function writeOptionalOwnerDrawSection(
  ctx: ReturnType<typeof createBusinessDoc>,
  opts: BusinessPdfOptions,
  periodLabel: string,
) {
  const { doc, font, margin, contentWidth, ensureSpace, writeHeading, getY, setY } = ctx;
  const isMonth = periodLabel.length === 7;
  const draws = opts.workspace.ownerDraws
    .filter((d) => (isMonth ? d.date.slice(0, 7) === periodLabel : d.date.slice(0, 4) === periodLabel))
    .sort((a, b) => b.date.localeCompare(a.date));
  const total = draws.reduce((sum, d) => sum + d.amount, 0);

  ensureSpace(80);
  writeHeading('Owner Draw (Included)');

  autoTable(doc, {
    startY: getY(),
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: tableStyles(font, 9),
    headStyles: HEAD_STYLES,
    head: [['Date & Time', 'Note', 'Amount']],
    body: draws.length === 0
      ? [['No owner draws recorded for this period.', '—', formatINR(0)]]
      : draws.map((d) => [formatEntryDateTime(d.date), d.note || 'Personal withdrawal', formatINR(d.amount)]),
    columnStyles: {
      0: { cellWidth: 140 },
      2: { halign: 'right', fontStyle: 'bold', cellWidth: 100 },
    },
    didParseCell: (data) => {
      if (data.section === 'foot' && data.column.index === 2) data.cell.styles.fontStyle = 'bold';
    },
    foot: [['Total Owner Draws', 'Cash only — does not reduce net profit', formatINR(total)]],
  });
  setY(afterTable(doc, getY()) + 10);

  ensureSpace(24);
  doc.setFont(font, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(107, 114, 128);
  const note = doc.splitTextToSize(
    `Owner Draw of ${formatINR(total)} reduced Business cash for personal withdrawals during this period without reducing Business net profit.`,
    contentWidth,
  ) as string[];
  doc.text(note, margin, getY());
  setY(getY() + note.length * 11 + 8);
}

function writeFooter(ctx: ReturnType<typeof createBusinessDoc>, includeOwnerDraw: boolean) {
  const { doc, font, margin, contentWidth, ensureSpace, getY, setY } = ctx;
  const lines = [
    'Amounts shown in INR (₹) with Indian (en-IN) number formatting.',
    'Net Profit = Sales Revenue − Raw Material / Import Purchases − Salaries Paid. Item cost price is informational margin only (not double-counted).',
    includeOwnerDraw
      ? 'Owner Draw reduces Business cash only; it does not reduce Business net profit.'
      : 'Owner Draw section omitted (toggle was OFF).',
  ];
  for (const line of lines) {
    const wrapped = doc.splitTextToSize(line, contentWidth) as string[];
    ensureSpace(wrapped.length * 11 + 4);
    doc.setFont(font, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(107, 114, 128);
    doc.text(wrapped, margin, getY());
    setY(getY() + wrapped.length * 11 + 2);
  }
}

export function generateBusinessMonthlyPdf(options: BusinessPdfOptions & { month: string }): string {
  const { workspace, userName, includeOwnerDraw, month } = options;
  const ctx = createBusinessDoc();
  const { doc, font, margin, contentWidth, ensureSpace, writeHeading, getY, setY } = ctx;
  const monthLabel = formatMonthYearLabel(month);
  const metrics = calculateBusinessMetrics(workspace, { month });
  const spending = metrics.rawMaterialPurchases + metrics.salariesPaid;
  const sales = workspace.sales.filter((s) => s.date.slice(0, 7) === month).sort((a, b) => b.date.localeCompare(a.date));
  const purchases = workspace.purchases.filter((p) => p.date.slice(0, 7) === month).sort((a, b) => b.date.localeCompare(a.date));
  const salaryPayments = (workspace.salaryPayments ?? []).filter((s) => s.date.slice(0, 7) === month).sort((a, b) => b.date.localeCompare(a.date));
  const businessName = workspace.profile.businessName.trim() || 'Business';

  doc.setFont(font, 'bold');
  doc.setFontSize(18);
  doc.setTextColor(17, 24, 39);
  doc.text(`${businessName} — Monthly Business Report`, margin, getY());
  setY(getY() + 20);

  doc.setFont(font, 'normal');
  doc.setFontSize(11);
  doc.setTextColor(75, 85, 99);
  doc.text(monthLabel, margin, getY());
  setY(getY() + 16);

  const generatedAt = `${formatOrdinalDate(new Date())} ${getLocalTime24(new Date())}`;
  doc.setFontSize(9);
  [
    `Generated for: ${userName ?? 'Owner'}`,
    `Generated on: ${generatedAt}`,
    `Selected period: ${monthLabel}`,
    'Basis: Net Profit = Sales Revenue − Raw Material / Import Costs − Salaries Paid',
  ].forEach((line) => {
    doc.text(line, margin, getY());
    setY(getY() + 13);
  });
  setY(getY() + 6);
  doc.setDrawColor(229, 231, 235);
  doc.line(margin, getY(), margin + contentWidth, getY());
  setY(getY() + 18);

  // Summary
  writeHeading('Summary');
  const summaryBody: string[][] = [
    ['Revenue (Sales)', formatINR(metrics.salesRevenue)],
    ['Raw Material / Import Costs', formatINR(metrics.rawMaterialPurchases)],
    ['Salaries Paid', formatINR(metrics.salariesPaid)],
    ['Total Spending (Raw Materials + Salaries)', formatINR(spending)],
    ['Net Profit', formatINR(metrics.netProfit)],
  ];
  if (includeOwnerDraw) {
    summaryBody.push(['Owner Draws (cash only, not in Net Profit)', formatINR(metrics.ownerDraws)]);
    summaryBody.push(['Net Cash Movement (Net Profit − Owner Draws)', formatINR(metrics.netProfit - metrics.ownerDraws)]);
  }
  autoTable(doc, {
    startY: getY(),
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: tableStyles(font),
    headStyles: HEAD_STYLES,
    head: [['Metric', 'Amount']],
    body: summaryBody,
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold', cellWidth: 140 } },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 1 && data.row.index === 4 && metrics.netProfit < 0) {
        data.cell.styles.textColor = [220, 38, 38];
      }
    },
  });
  setY(afterTable(doc, getY()) + 20);

  // Salaries Paid (by employee)
  ensureSpace(70);
  writeHeading('Salaries Paid (by Employee)');
  autoTable(doc, {
    startY: getY(),
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: tableStyles(font),
    headStyles: HEAD_STYLES,
    head: [['Employee', 'Salary Slip Month', 'Amount']],
    body: salaryPayments.length === 0
      ? [['No salaries paid this month.', '—', formatINR(0)]]
      : salaryPayments.map((p) => {
          const slip = workspace.salarySlips.find((s) => s.id === p.slipId);
          return [resolveEmployeeName(workspace, p), slip?.monthLabel ?? '—', formatINR(p.amount)];
        }),
    foot: [['Total Salaries Paid', '', formatINR(metrics.salariesPaid)]],
    columnStyles: { 2: { halign: 'right', cellWidth: 110 } },
  });
  setY(afterTable(doc, getY()) + 20);

  // Sales / Raw Material entries
  ensureSpace(80);
  writeHeading(`Sales / Raw Material Entries (${sales.length + purchases.length})`);
  const entryRows: string[][] = [
    ...sales.map((s) => ({
      sortKey: s.date,
      row: [
        formatEntryDateTime(s.date),
        'Sale / Income',
        s.productName,
        `+${formatINR(s.sellPrice)}`,
        s.notes || '—',
      ],
    })),
    ...purchases.map((p) => ({
      sortKey: p.date,
      row: [
        formatEntryDateTime(p.date),
        'Raw Material / Import',
        p.itemDescription,
        `-${formatINR(p.costAmount)}`,
        p.notes || '—',
      ],
    })),
  ]
    .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
    .map((x) => x.row);
  autoTable(doc, {
    startY: getY(),
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: tableStyles(font, 8.5),
    headStyles: HEAD_STYLES,
    head: [['Date & Time', 'Type', 'Product / Description', 'Amount', 'Notes']],
    body: entryRows.length === 0 ? [['—', 'No entries', '—', '—', '—']] : entryRows,
    columnStyles: {
      0: { cellWidth: 120 },
      1: { cellWidth: 108 },
      3: { halign: 'right', cellWidth: 95 },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 3) {
        const text = String(data.cell.raw ?? '');
        if (text.startsWith('+')) data.cell.styles.textColor = [5, 150, 105];
        else if (text.startsWith('-')) data.cell.styles.textColor = [220, 38, 38];
      }
    },
  });
  setY(afterTable(doc, getY()) + 20);

  // Monthly analytics chart (cumulative Income, Spending & Net Profit)
  ensureSpace(90);
  writeHeading('Analytics Chart (Income, Spending & Net Profit)');
  try {
    const points = buildMonthlyCumulativePoints(workspace, month);
    const chart = renderBusinessChartImage({
      title: 'Income, Spending & Net Profit Trend',
      subtitle: `${monthLabel} • ${Math.max(0, points.length - 1)} entries (cumulative)`,
      points,
      kind: 'line',
    });
    writeChart(ctx, chart);
  } catch {
    doc.setFont(font, 'normal');
    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    doc.text('Chart could not be rendered for this report.', margin, getY() + 10);
    setY(getY() + 24);
  }

  if (includeOwnerDraw) {
    writeOptionalOwnerDrawSection(ctx, options, month);
  }

  writeFooter(ctx, includeOwnerDraw);

  const monthFile = safeFilePart(monthLabel);
  const namePart = safeFilePart(businessName);
  const fileName = namePart && namePart !== 'Business'
    ? `Business-Monthly-Report-${namePart}-${monthFile}.pdf`
    : `Business-Monthly-Report-${monthFile}.pdf`;
  doc.save(fileName);
  return fileName;
}

export function generateBusinessYearlyPdf(options: BusinessPdfOptions & { year: string }): string {
  const { workspace, userName, includeOwnerDraw, year } = options;
  const ctx = createBusinessDoc();
  const { doc, font, margin, contentWidth, ensureSpace, writeHeading, getY, setY } = ctx;
  const monthlySeries = buildBusinessMonthlySeries(workspace, year);
  const totals = sumSeries(monthlySeries);
  const metrics = calculateBusinessMetrics(workspace, { year });
  const topProducts = buildTopProducts(workspace, year).slice(0, 10);
  const businessName = workspace.profile.businessName.trim() || 'Business';
  const spending = metrics.rawMaterialPurchases + metrics.salariesPaid;

  doc.setFont(font, 'bold');
  doc.setFontSize(18);
  doc.setTextColor(17, 24, 39);
  doc.text(`${businessName} — Calendar Year Business Report`, margin, getY());
  setY(getY() + 20);

  doc.setFont(font, 'normal');
  doc.setFontSize(11);
  doc.setTextColor(75, 85, 99);
  doc.text(`Calendar Year ${year}`, margin, getY());
  setY(getY() + 16);

  const generatedAt = `${formatOrdinalDate(new Date())} ${getLocalTime24(new Date())}`;
  doc.setFontSize(9);
  [
    `Generated for: ${userName ?? 'Owner'}`,
    `Generated on: ${generatedAt}`,
    `Selected period: Calendar Year ${year} (Jan–Dec)`,
    'Basis: Net Profit = Sales Revenue − Raw Material / Import Costs − Salaries Paid',
  ].forEach((line) => {
    doc.text(line, margin, getY());
    setY(getY() + 13);
  });
  setY(getY() + 6);
  doc.setDrawColor(229, 231, 235);
  doc.line(margin, getY(), margin + contentWidth, getY());
  setY(getY() + 18);

  // Jan-Dec Monthly Totals
  writeHeading('Jan–Dec Monthly Totals');
  autoTable(doc, {
    startY: getY(),
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: tableStyles(font, 8.5),
    headStyles: HEAD_STYLES,
    head: [['Month', 'Revenue', 'Raw Material / Import', 'Salaries Paid', 'Spending', 'Net Profit']],
    body: monthlySeries.map((p) => {
      const sal = (workspace.salaryPayments ?? [])
        .filter((s) => s.date.slice(0, 7) === p.month)
        .reduce((a, s) => a + s.amount, 0);
      const rawMat = p.spending - sal;
      return [MONTHS_FULL[Number(p.month.slice(5, 7)) - 1] ?? p.label, formatINR(p.income), formatINR(rawMat), formatINR(sal), formatINR(p.spending), formatINR(p.netProfit)];
    }),
    foot: [['YTD Total', formatINR(totals.income), formatINR(metrics.rawMaterialPurchases), formatINR(metrics.salariesPaid), formatINR(totals.spending), formatINR(totals.netProfit)]],
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 5) {
        const p = monthlySeries[data.row.index];
        if (p && p.netProfit < 0) data.cell.styles.textColor = [220, 38, 38];
      }
    },
  });
  setY(afterTable(doc, getY()) + 20);

  // YTD Summary
  ensureSpace(100);
  writeHeading('YTD Summary');
  const ytdBody: string[][] = [
    ['YTD Revenue', formatINR(totals.income)],
    ['YTD Raw Material / Import Costs', formatINR(metrics.rawMaterialPurchases)],
    ['YTD Salaries Paid', formatINR(metrics.salariesPaid)],
    ['YTD Total Spending (Raw Materials + Salaries)', formatINR(spending)],
    ['YTD Net Profit', formatINR(totals.netProfit)],
  ];
  if (includeOwnerDraw) {
    ytdBody.push(['Owner Draws (cash only, not in Net Profit)', formatINR(metrics.ownerDraws)]);
    ytdBody.push(['Net Cash Movement (YTD Net Profit − Owner Draws)', formatINR(totals.netProfit - metrics.ownerDraws)]);
  }
  autoTable(doc, {
    startY: getY(),
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: tableStyles(font),
    headStyles: HEAD_STYLES,
    head: [['Metric', 'Amount']],
    body: ytdBody,
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold', cellWidth: 140 } },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 1 && data.row.index === 4 && totals.netProfit < 0) {
        data.cell.styles.textColor = [220, 38, 38];
      }
    },
  });
  setY(afterTable(doc, getY()) + 20);

  // Salaries Paid per Employee
  ensureSpace(80);
  writeHeading('Salaries Paid per Employee');
  const byEmployee = new Map<string, { name: string; count: number; total: number }>();
  for (const payment of (workspace.salaryPayments ?? []).filter((s) => s.date.slice(0, 4) === year)) {
    const name = resolveEmployeeName(workspace, payment);
    const prev = byEmployee.get(name) ?? { name, count: 0, total: 0 };
    prev.count += 1;
    prev.total += payment.amount;
    byEmployee.set(name, prev);
  }
  const salaryRows = Array.from(byEmployee.values()).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  autoTable(doc, {
    startY: getY(),
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: tableStyles(font),
    headStyles: HEAD_STYLES,
    head: [['Employee', 'Salary Slips Paid', 'Total Salary Paid']],
    body: salaryRows.length === 0
      ? [['No salaries paid this year.', '0', formatINR(0)]]
      : salaryRows.map((r) => [r.name, String(r.count), formatINR(r.total)]),
    foot: [['Total', String(salaryRows.reduce((a, r) => a + r.count, 0)), formatINR(metrics.salariesPaid)]],
    columnStyles: { 1: { halign: 'right', cellWidth: 110 }, 2: { halign: 'right', fontStyle: 'bold', cellWidth: 130 } },
  });
  setY(afterTable(doc, getY()) + 20);

  // Top products / machines by margin / profit
  ensureSpace(80);
  writeHeading('Top Products / Machines by Margin & Profit');
  autoTable(doc, {
    startY: getY(),
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: tableStyles(font, 8.5),
    headStyles: HEAD_STYLES,
    head: [['Product / Machine', 'Sales Count', 'Revenue', 'Item Margin (Sell − Cost, info)']],
    body: topProducts.length === 0
      ? [['No sales recorded this year.', '0', formatINR(0), formatINR(0)]]
      : topProducts.map((p) => [p.name, String(p.units), formatINR(p.revenue), formatINR(p.margin)]),
    columnStyles: {
      1: { halign: 'right', cellWidth: 80 },
      2: { halign: 'right', cellWidth: 120 },
      3: { halign: 'right', fontStyle: 'bold', cellWidth: 150 },
    },
  });
  setY(afterTable(doc, getY()) + 6);
  doc.setFont(font, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(107, 114, 128);
  doc.text('Item margin is informational (Sell − Cost) and is not deducted again from Business net profit.', margin, getY());
  setY(getY() + 18);

  // Yearly chart (Jan-Dec)
  ensureSpace(90);
  writeHeading('Yearly Chart (Income, Spending & Net Profit)');
  try {
    const chart = renderBusinessChartImage({
      title: `Income, Spending & Net Profit — ${year}`,
      subtitle: `Calendar Year ${year} • Jan–Dec monthly totals`,
      points: monthlySeries,
      kind: 'bar',
    });
    writeChart(ctx, chart);
  } catch {
    doc.setFont(font, 'normal');
    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    doc.text('Chart could not be rendered for this report.', margin, getY() + 10);
    setY(getY() + 24);
  }

  if (includeOwnerDraw) {
    writeOptionalOwnerDrawSection(ctx, options, year);
  }

  writeFooter(ctx, includeOwnerDraw);

  const namePart = safeFilePart(businessName);
  const fileName = namePart && namePart !== 'Business'
    ? `Business-Yearly-Report-${namePart}-${year}.pdf`
    : `Business-Yearly-Report-${year}.pdf`;
  doc.save(fileName);
  return fileName;
}

export function countBusinessEntriesInMonth(workspace: BusinessWorkspaceState, month: string): number {
  return (
    workspace.sales.filter((s) => s.date.slice(0, 7) === month).length +
    workspace.purchases.filter((p) => p.date.slice(0, 7) === month).length +
    (workspace.salaryPayments ?? []).filter((s) => s.date.slice(0, 7) === month).length +
    workspace.ownerDraws.filter((d) => d.date.slice(0, 7) === month).length
  );
}

export function countBusinessEntriesInYear(workspace: BusinessWorkspaceState, year: string): number {
  return getYearMonths(year).reduce((sum, month) => sum + countBusinessEntriesInMonth(workspace, month), 0);
}
