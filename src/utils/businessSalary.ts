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
      salary: amount,
    },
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
  const margin = 40;
  let y = 44;

  const emp = slip.employeeSnapshot;

  doc.setFont(font, 'bold');
  doc.setFontSize(18);
  doc.setTextColor(17, 24, 39);
  doc.text('Salary Slip', margin, y);
  y += 20;

  doc.setFont(font, 'normal');
  doc.setFontSize(11);
  doc.setTextColor(75, 85, 99);
  doc.text(slip.monthLabel, margin, y);
  y += 18;

  doc.setFontSize(9);
  const meta = [
    `Business: ${businessName?.trim() || '—'}`,
    `Generated on: ${new Date(slip.generatedAt).toLocaleString('en-IN')}`,
    `Slip ID: ${slip.id}`,
    'Status: Immutable (final)',
  ];
  for (const line of meta) {
    doc.text(line, margin, y);
    y += 13;
  }

  y += 6;
  doc.setDrawColor(229, 231, 235);
  doc.line(margin, y, pageWidth - margin, y);
  y += 16;

  doc.setFont(font, 'bold');
  doc.setFontSize(12);
  doc.setTextColor(17, 24, 39);
  doc.text('Employee Details', margin, y);
  y += 10;

  const tenure = calculateTenureLabel(emp.join_date, new Date(slip.generatedAt));

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { font, fontSize: 9, cellPadding: 6, textColor: [31, 41, 55], lineColor: [229, 231, 235] },
    headStyles: { fillColor: [243, 244, 246], textColor: [55, 65, 81], fontStyle: 'bold' },
    head: [['Field', 'Value']],
    body: [
      ['Employee Name', emp.employee_name],
      ['Date of Birth', emp.date_of_birth || '—'],
      ['Join Date', emp.join_date || '—'],
      ['Years of Tenure (as of slip generation)', tenure],
      ['Email ID', emp.email_ID || '—'],
      ['Phone Number', emp.phone_number || '—'],
    ],
    columnStyles: { 0: { cellWidth: 220, fontStyle: 'bold' } },
  });

  // @ts-expect-error jspdf-autotable extends doc
  y = (doc.lastAutoTable?.finalY ?? y) + 20;

  doc.setFont(font, 'bold');
  doc.setFontSize(12);
  doc.setTextColor(17, 24, 39);
  doc.text('Salary Payment', margin, y);
  y += 10;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { font, fontSize: 9, cellPadding: 6, textColor: [31, 41, 55], lineColor: [229, 231, 235] },
    headStyles: { fillColor: [243, 244, 246], textColor: [55, 65, 81], fontStyle: 'bold' },
    head: [['Description', 'Amount']],
    body: [
      [`Monthly Salary (${slip.monthLabel})`, formatINR(slip.amount)],
      ['Net Salary Payable', formatINR(slip.amount)],
    ],
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  // @ts-expect-error jspdf-autotable extends doc
  y = (doc.lastAutoTable?.finalY ?? y) + 18;

  doc.setFont(font, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(107, 114, 128);
  const footer = [
    'This salary slip is immutable and was generated once for the selected employee and month.',
    'Salary amount was deducted from business cash and net profit at generation time.',
    'Amounts shown in INR (₹) with Indian number formatting.',
  ];
  for (const line of footer) {
    const wrapped = doc.splitTextToSize(line, pageWidth - margin * 2) as string[];
    doc.text(wrapped, margin, y);
    y += wrapped.length * 10 + 2;
  }

  const fileName = `Salary-Slip-${safeFilePart(emp.employee_name)}-${safeFilePart(slip.monthLabel)}.pdf`;
  doc.save(fileName);
}
