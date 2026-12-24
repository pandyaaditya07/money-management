import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { NOTO_SANS_REPORT_BASE64 } from '../assets/NotoSans-Report.base64.ts';
import type { BusinessEmployee, BusinessSalarySlip, BusinessWorkspaceState } from '../types/business.ts';
import { formatINR } from './budgetEngine.ts';

export function monthKeyFromDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function monthLabelFromKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y || 1970, (m || 1) - 1, 1);
  return d.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
}

export function getSalarySlipForMonth(
  state: BusinessWorkspaceState,
  employeeId: string,
  monthKey: string,
): BusinessSalarySlip | undefined {
  return state.salarySlips.find((s) => s.employeeId === employeeId && s.month === monthKey);
}

export function getEmployeeSalarySlips(
  state: BusinessWorkspaceState,
  employeeId: string,
): BusinessSalarySlip[] {
  return state.salarySlips
    .filter((s) => s.employeeId === employeeId)
    .sort((a, b) => b.month.localeCompare(a.month) || b.generatedAt.localeCompare(a.generatedAt));
}

export function calculateTenureLabel(joinDateIso: string, asOf: Date = new Date()): string {
  const [y, m, d] = joinDateIso.split('-').map(Number);
  if (!y || !m || !d) return '—';
  const join = new Date(y, m - 1, d);
  if (Number.isNaN(join.getTime())) return '—';
  if (join > asOf) return '0 years 0 months';

  let years = asOf.getFullYear() - join.getFullYear();
  let months = asOf.getMonth() - join.getMonth();
  let days = asOf.getDate() - join.getDate();
  if (days < 0) {
    months -= 1;
    // borrow days from previous month (not shown, but keeps month calc stable)
    const prevMonth = new Date(asOf.getFullYear(), asOf.getMonth(), 0).getDate();
    days += prevMonth;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years < 0) return '0 years 0 months';
  const yLabel = `${years} ${years === 1 ? 'year' : 'years'}`;
  const mLabel = `${months} ${months === 1 ? 'month' : 'months'}`;
  return `${yLabel} ${mLabel}`;
}

export function calculateTenureYearsDecimal(joinDateIso: string, asOf: Date = new Date()): number {
  const [y, m, d] = joinDateIso.split('-').map(Number);
  if (!y || !m || !d) return 0;
  const join = new Date(y, m - 1, d);
  if (Number.isNaN(join.getTime()) || join > asOf) return 0;
  const msPerYear = 365.2425 * 24 * 60 * 60 * 1000;
  return Math.max(0, (asOf.getTime() - join.getTime()) / msPerYear);
}

function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `bs_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

export interface GenerateSalarySlipResult {
  state: BusinessWorkspaceState;
  slip: BusinessSalarySlip;
  created: boolean; // false means an existing immutable slip was returned (no mutation)
  error?: string;
}

/**
 * Generates an immutable monthly salary slip for an employee.
 * STRICT RULES enforced here (single source of truth for generation):
 * - Max 1 slip per employee per month (employeeId + monthKey).
 * - If slip exists: return it unchanged (view/re-download only). No overwrite, no new deduction.
 * - If new: create slip snapshot + append salary payment ledger entry (immediate cash/net profit deduction via engine).
 */
export function generateMonthlySalarySlip(
  state: BusinessWorkspaceState,
  employee: BusinessEmployee,
  monthKey: string,
  now: Date = new Date(),
): GenerateSalarySlipResult {
  const existing = getSalarySlipForMonth(state, employee.id, monthKey);
  if (existing) {
    return { state, slip: existing, created: false };
  }

  const amount = Number.isFinite(employee.salary) && employee.salary >= 0 ? employee.salary : 0;
  const generatedAt = now.toISOString();
  // Deduction date is attributed to the selected salary month so monthly/YTD net profit
  // and cash impact align with "that month's" salary slip. (Generation timestamp remains recorded.)
  const [my, mm] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(my || now.getFullYear(), mm || (now.getMonth() + 1), 0).getDate();
  const day = Math.min(now.getDate(), daysInMonth || 28);
  const deductionDate = new Date(my || now.getFullYear(), (mm || (now.getMonth() + 1)) - 1, day, 12, 0, 0, 0).toISOString();
  const slipId = uid();
  const slip: BusinessSalarySlip = {
    id: slipId,
    employeeId: employee.id,
    month: monthKey,
    monthLabel: monthLabelFromKey(monthKey),
    amount,
    generatedAt,
    employeeSnapshot: {
      employee_name: employee.employee_name,
      date_of_birth: employee.date_of_birth,
      join_date: employee.join_date,
      email_ID: employee.email_ID,
      phone_number: employee.phone_number,
      address: employee.address?.trim() || '',
      salary: amount,
    },
    businessNameSnapshot: state.profile.businessName.trim() || undefined,
    immutable: true,
  };

  const payment = {
    id: uid(),
    amount,
    date: deductionDate,
    note: `Salary slip: ${employee.employee_name} (${slip.monthLabel})`,
    createdAt: generatedAt,
    slipId,
    employeeId: employee.id,
  };

  // Append-only: never mutate or replace existing slips/payments.
  const next: BusinessWorkspaceState = {
    ...state,
    salarySlips: [...state.salarySlips, slip],
    salaryPayments: [...state.salaryPayments, payment],
    updatedAt: generatedAt,
  };

  return { state: next, slip, created: true };
}

function safeFilePart(value: string): string {
  return value.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'Slip';
}

function registerReportFont(doc: jsPDF): string {
  const fileName = 'NotoSans-Report.ttf';
  const family = 'NotoSansReport';
  doc.addFileToVFS(fileName, NOTO_SANS_REPORT_BASE64);
  doc.addFont(fileName, family, 'normal');
  doc.addFont(fileName, family, 'bold');
  doc.setFont(family, 'normal');
  return family;
}

export function downloadSalarySlipPdf(slip: BusinessSalarySlip, businessName?: string): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const font = registerReportFont(doc);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;
  const emp = slip.employeeSnapshot;
  // Prefer the current profile name; fall back to the name captured when the slip was generated.
  const resolvedBusinessName =
    businessName?.trim() || slip.businessNameSnapshot?.trim() || '—';

  // Formal payslip header band
  doc.setFillColor(17, 24, 39);
  doc.rect(0, 0, pageWidth, 116, 'F');
  doc.setFillColor(16, 185, 129);
  doc.rect(0, 116, pageWidth, 4, 'F');

  doc.setFont(font, 'bold');
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  const nameLines = doc.splitTextToSize(resolvedBusinessName, contentWidth - 170) as string[];
  doc.text(nameLines, margin, 42);

  const afterNameY = 42 + (nameLines.length - 1) * 21;
  doc.setFont(font, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(110, 231, 183);
  doc.text('SALARY SLIP / PAYSLIP', margin, afterNameY + 20);
  doc.setFont(font, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text('Statement of Pay • Immutable Record', margin, afterNameY + 36);

  doc.setFont(font, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(156, 163, 175);
  doc.text('PAY PERIOD', pageWidth - margin, 42, { align: 'right' });
  doc.setFont(font, 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text(slip.monthLabel, pageWidth - margin, 58, { align: 'right' });
  doc.setFont(font, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(156, 163, 175);
  doc.text(`Slip ID: ${slip.id.slice(0, 18)}`, pageWidth - margin, 78, { align: 'right' });
  doc.text(`Generated: ${new Date(slip.generatedAt).toLocaleDateString('en-IN')}`, pageWidth - margin, 92, { align: 'right' });

  let y = 138;

  // Document meta strip
  doc.setFillColor(249, 250, 251);
  doc.setDrawColor(229, 231, 235);
  doc.roundedRect(margin, y, contentWidth, 44, 6, 6, 'FD');
  doc.setFont(font, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(75, 85, 99);
  doc.text(`Business: ${resolvedBusinessName}`, margin + 12, y + 17);
  doc.text(`Generated on: ${new Date(slip.generatedAt).toLocaleString('en-IN')}`, margin + 12, y + 33);
  doc.setFont(font, 'bold');
  doc.setTextColor(5, 150, 105);
  doc.text('STATUS: FINAL / IMMUTABLE', pageWidth - margin - 12, y + 26, { align: 'right' });
  y += 62;

  function sectionTitle(title: string) {
    doc.setFillColor(16, 185, 129);
    doc.rect(margin, y - 10, 3, 14, 'F');
    doc.setFont(font, 'bold');
    doc.setFontSize(11);
    doc.setTextColor(17, 24, 39);
    doc.text(title, margin + 11, y);
    y += 14;
  }

  sectionTitle('Employee Details');
  const tenure = calculateTenureLabel(emp.join_date, new Date(slip.generatedAt));

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { font, fontSize: 9, cellPadding: 6, textColor: [31, 41, 55], lineColor: [229, 231, 235] },
    headStyles: { fillColor: [243, 244, 246], textColor: [55, 65, 81], fontStyle: 'bold' },
    head: [['Field', 'Details']],
    body: [
      ['Employee Name', emp.employee_name],
      ['Employee Address', emp.address?.trim() || '—'],
      ['Date of Birth', emp.date_of_birth || '—'],
      ['Join Date', emp.join_date || '—'],
      ['Years of Tenure (as of slip generation)', tenure],
      ['Email ID', emp.email_ID || '—'],
      ['Phone Number', emp.phone_number || '—'],
    ],
    columnStyles: { 0: { cellWidth: 190, fontStyle: 'bold' } },
  });

  // @ts-expect-error jspdf-autotable extends doc
  y = (doc.lastAutoTable?.finalY ?? y) + 24;

  sectionTitle('Earnings & Deductions');
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { font, fontSize: 9, cellPadding: 6, textColor: [31, 41, 55], lineColor: [229, 231, 235] },
    headStyles: { fillColor: [17, 24, 39], textColor: [255, 255, 255], fontStyle: 'bold' },
    head: [['Particulars', 'Earnings', 'Deductions']],
    body: [
      [`Monthly Salary (${slip.monthLabel})`, formatINR(slip.amount), formatINR(0)],
      ['Total', formatINR(slip.amount), formatINR(0)],
    ],
    columnStyles: {
      0: { cellWidth: 250 },
      1: { halign: 'right' },
      2: { halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === 1) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [249, 250, 251];
      }
    },
  });

  // @ts-expect-error jspdf-autotable extends doc
  y = (doc.lastAutoTable?.finalY ?? y) + 18;

  // Net pay callout
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(1);
  doc.roundedRect(margin, y, contentWidth, 56, 8, 8, 'FD');
  doc.setFont(font, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(6, 95, 70);
  doc.text('NET PAY PAYABLE', margin + 14, y + 23);
  doc.setFont(font, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(75, 85, 99);
  doc.text(`Pay period: ${slip.monthLabel} • Amount in INR (₹)`, margin + 14, y + 41);
  doc.setFont(font, 'bold');
  doc.setFontSize(18);
  doc.setTextColor(6, 95, 70);
  doc.text(formatINR(slip.amount), pageWidth - margin - 14, y + 35, { align: 'right' });
  y += 74;

  // Footer note
  doc.setDrawColor(229, 231, 235);
  doc.setLineWidth(0.7);
  doc.line(margin, y, pageWidth - margin, y);
  y += 16;

  doc.setFont(font, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(107, 114, 128);
  const footer = [
    'This salary slip is an immutable final record, generated once for the selected employee and pay period. Existing slips are never modified or deleted.',
    'The salary amount was deducted from business cash and net profit at generation time via the Salaries Paid ledger.',
    'All amounts are shown in INR (₹) using Indian number formatting. This is a computer-generated payslip.',
  ];
  for (const line of footer) {
    const wrapped = doc.splitTextToSize(line, contentWidth) as string[];
    if (y + wrapped.length * 10 > pageHeight - 36) break;
    doc.text(wrapped, margin, y);
    y += wrapped.length * 10 + 3;
  }

  const fileName = `Salary-Slip-${safeFilePart(emp.employee_name)}-${safeFilePart(slip.monthLabel)}.pdf`;
  doc.save(fileName);
}
