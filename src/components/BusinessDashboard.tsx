import { BriefcaseBusiness, Building2, Download, FileText, IndianRupee, Lock, MapPin, Pencil, Plus, ReceiptIndianRupee, Settings2, ShoppingCart, Trash2, UserRound, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  BusinessEmployee,
  BusinessOwnerDrawEntry,
  BusinessPurchaseEntry,
  BusinessSaleEntry,
  BusinessWorkspaceState,
} from '../types/business.ts';
import { calculateBusinessMetrics, getBusinessProductNames } from '../utils/businessEngine.ts';
import { formatINR, parseAmountInput } from '../utils/budgetEngine.ts';
import { combineDateAndTimeToIso, getLocalDateKey, getLocalTime24, getMonthYearKey } from '../utils/dateUtils.ts';
import {
  calculateTenureLabel,
  downloadSalarySlipPdf,
  generateMonthlySalarySlip,
  getEmployeeSalarySlips,
  getSalarySlipForMonth,
  monthKeyFromDate,
} from '../utils/businessSalary.ts';

type BusinessTab = 'sales' | 'purchases' | 'payroll';

interface Props {
  username: string | null;
  workspace: BusinessWorkspaceState;
  onChange: (next: BusinessWorkspaceState) => void;
  onDirtyChange?: (dirty: boolean) => void;
  onOpenProfile?: () => void;
}

function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `b_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function nowIsoForDate(dateKey: string, time: string): string {
  return combineDateAndTimeToIso(dateKey, time);
}

function splitIsoToDateAndTime(iso: string): { date: string; time: string } {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return { date: getLocalDateKey(), time: getLocalTime24() };
  }
  return { date: getLocalDateKey(parsed), time: getLocalTime24(parsed) };
}

function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return d.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
}

export function BusinessDashboard({ username, workspace, onChange, onDirtyChange, onOpenProfile }: Props) {
  const [tab, setTab] = useState<BusinessTab>('sales');
  const [month, setMonth] = useState(getMonthYearKey());
  const [selectedProduct, setSelectedProduct] = useState<string>('__all__');
  const [isOwnerDrawOpen, setIsOwnerDrawOpen] = useState(false);

  // Sale form
  const [saleProduct, setSaleProduct] = useState('');
  const [saleSell, setSaleSell] = useState('');
  const [saleCost, setSaleCost] = useState('');
  const [saleDate, setSaleDate] = useState(getLocalDateKey());
  const [saleTime, setSaleTime] = useState(getLocalTime24());
  const [saleNotes, setSaleNotes] = useState('');
  const [saleError, setSaleError] = useState<string | null>(null);
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);

  // Purchase form
  const [purDesc, setPurDesc] = useState('');
  const [purCost, setPurCost] = useState('');
  const [purDate, setPurDate] = useState(getLocalDateKey());
  const [purTime, setPurTime] = useState(getLocalTime24());
  const [purNotes, setPurNotes] = useState('');
  const [purError, setPurError] = useState<string | null>(null);
  const [editingPurchaseId, setEditingPurchaseId] = useState<string | null>(null);

  // Owner draw form
  const [drawAmount, setDrawAmount] = useState('');
  const [drawDate, setDrawDate] = useState(getLocalDateKey());
  const [drawTime, setDrawTime] = useState(getLocalTime24());
  const [drawNote, setDrawNote] = useState('');
  const [drawError, setDrawError] = useState<string | null>(null);
  const [editingDrawId, setEditingDrawId] = useState<string | null>(null);

  // Employee / payroll form
  const [empName, setEmpName] = useState('');
  const [empDob, setEmpDob] = useState('');
  const [empJoinDate, setEmpJoinDate] = useState(getLocalDateKey());
  const [empEmail, setEmpEmail] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empAddress, setEmpAddress] = useState('');
  const [empSalary, setEmpSalary] = useState('');
  const [empError, setEmpError] = useState<string | null>(null);
  const [empNotice, setEmpNotice] = useState<string | null>(null);
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);
  const [addressDrafts, setAddressDrafts] = useState<Record<string, string>>({});
  const [slipMonthByEmployee, setSlipMonthByEmployee] = useState<Record<string, string>>({});
  const [slipNotice, setSlipNotice] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [today] = useState(() => new Date());

  const productNames = useMemo(() => getBusinessProductNames(workspace), [workspace]);
  const year = month.slice(0, 4);

  // Business-wide metrics (never product-scoped) for cash/profit cards.
  const overallMetrics = useMemo(() => calculateBusinessMetrics(workspace), [workspace]);
  const monthlyMetricsAll = useMemo(() => calculateBusinessMetrics(workspace, { month }), [workspace, month]);
  const ytdMetrics = useMemo(() => calculateBusinessMetrics(workspace, { year }), [workspace, year]);
  // Product-scoped margin rollup only (informational). Uses sales for selected product.
  const monthlyProductMarginMetrics = useMemo(
    () => calculateBusinessMetrics(workspace, { month, productName: selectedProduct === '__all__' ? null : selectedProduct }),
    [workspace, month, selectedProduct],
  );

  const salesForMonth = useMemo(
    () =>
      workspace.sales
        .filter((s) => s.date.slice(0, 7) === month && (selectedProduct === '__all__' || s.productName === selectedProduct))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [workspace.sales, month, selectedProduct],
  );
  const purchasesForMonth = useMemo(
    () => workspace.purchases.filter((p) => p.date.slice(0, 7) === month).sort((a, b) => b.date.localeCompare(a.date)),
    [workspace.purchases, month],
  );
  const ownerDrawsForMonth = useMemo(
    () => workspace.ownerDraws.filter((d) => d.date.slice(0, 7) === month).sort((a, b) => b.date.localeCompare(a.date)),
    [workspace.ownerDraws, month],
  );

  const isDirty =
    saleProduct.trim() !== '' ||
    saleSell.trim() !== '' ||
    saleCost.trim() !== '' ||
    saleNotes.trim() !== '' ||
    purDesc.trim() !== '' ||
    purCost.trim() !== '' ||
    purNotes.trim() !== '' ||
    (isOwnerDrawOpen && (drawAmount.trim() !== '' || drawNote.trim() !== '')) ||
    editingSaleId !== null ||
    editingPurchaseId !== null ||
    editingDrawId !== null ||
    empName.trim() !== '' ||
    empDob.trim() !== '' ||
    empEmail.trim() !== '' ||
    empPhone.trim() !== '' ||
    empAddress.trim() !== '' ||
    empSalary.trim() !== '' ||
    Object.values(addressDrafts).some((v) => v.trim() !== '') ||
    (editingEmployeeId !== null && (empJoinDate.trim() !== '' || empName.trim() !== ''));

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  function push(next: BusinessWorkspaceState) {
    onChange({ ...next, updatedAt: new Date().toISOString() });
  }

  function resetEmployeeForm() {
    setEmpName('');
    setEmpDob('');
    setEmpJoinDate(getLocalDateKey());
    setEmpEmail('');
    setEmpPhone('');
    setEmpAddress('');
    setEmpSalary('');
    setEmpError(null);
    setEditingEmployeeId(null);
  }

  function beginEditEmployee(emp: BusinessEmployee) {
    setEditingEmployeeId(emp.id);
    setEmpName(emp.employee_name);
    setEmpDob(emp.date_of_birth);
    setEmpJoinDate(emp.join_date);
    setEmpEmail(emp.email_ID);
    setEmpPhone(emp.phone_number);
    setEmpAddress(emp.address || '');
    setEmpSalary(String(emp.salary ?? ''));
    setEmpError(null);
    setEmpNotice(null);
    setTab('payroll');
  }

  function saveEmployeeAddress(employeeId: string) {
    const address = (addressDrafts[employeeId] ?? '').trim();
    if (!address) {
      setSlipNotice({ kind: 'error', message: 'Employee address is required before generating a salary slip.' });
      return;
    }
    const exists = workspace.employees.some((e) => e.id === employeeId);
    if (!exists) return;
    push({
      ...workspace,
      employees: workspace.employees.map((e) =>
        e.id === employeeId ? { ...e, address, updatedAt: new Date().toISOString() } : e,
      ),
    });
    setAddressDrafts((prev) => {
      const next = { ...prev };
      delete next[employeeId];
      return next;
    });
    setSlipNotice({ kind: 'success', message: 'Employee address saved. You can now generate a new salary slip.' });
  }

  function submitEmployee(e: FormEvent) {
    e.preventDefault();
    setEmpError(null);
    setEmpNotice(null);
    const employee_name = empName.trim();
    const date_of_birth = empDob.trim();
    const join_date = empJoinDate.trim();
    const email_ID = empEmail.trim();
    const phone_number = empPhone.trim();
    const address = empAddress.trim();
    const salary = parseAmountInput(empSalary);

    if (!employee_name) { setEmpError('Employee name is required.'); return; }
    if (!date_of_birth) { setEmpError('Date of birth is required.'); return; }
    if (!join_date) { setEmpError('Join date is required.'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(join_date)) { setEmpError('Join date must be in YYYY-MM-DD format.'); return; }
    if (!email_ID) { setEmpError('Email ID is required.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email_ID)) { setEmpError('Enter a valid email ID.'); return; }
    if (!phone_number) { setEmpError('Phone number is required.'); return; }
    if (!address) { setEmpError('Employee address is required.'); return; }
    if (Number.isNaN(salary) || salary < 0) { setEmpError('Enter a valid salary amount.'); return; }

    if (editingEmployeeId) {
      const exists = workspace.employees.some((x) => x.id === editingEmployeeId);
      if (!exists) { setEmpError('Employee not found.'); return; }
      const nextEmployees = workspace.employees.map((x) => x.id === editingEmployeeId ? {
        ...x,
        employee_name,
        date_of_birth,
        join_date,
        email_ID,
        phone_number,
        address,
        salary,
        updatedAt: new Date().toISOString(),
      } : x);
      push({ ...workspace, employees: nextEmployees });
      setEmpNotice('Employee details updated. Existing salary slips remain immutable.');
      resetEmployeeForm();
      return;
    }

    const entry: BusinessEmployee = {
      id: uid(),
      employee_name,
      date_of_birth,
      join_date,
      email_ID,
      phone_number,
      address,
      salary,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    push({ ...workspace, employees: [entry, ...workspace.employees] });
    setEmpNotice('Employee added.');
    resetEmployeeForm();
  }

  function deleteEmployee(id: string) {
    const hasSlips = workspace.salarySlips.some((s) => s.employeeId === id);
    const msg = hasSlips
      ? 'Delete this employee? Their immutable salary slips and salary deduction records will remain for accounting/history.'
      : 'Delete this employee?';
    if (!window.confirm(msg)) return;
    push({ ...workspace, employees: workspace.employees.filter((e) => e.id !== id) });
    if (editingEmployeeId === id) resetEmployeeForm();
  }

  function getSelectedSlipMonth(employeeId: string): string {
    return slipMonthByEmployee[employeeId] || monthKeyFromDate(new Date());
  }

  function setSelectedSlipMonth(employeeId: string, value: string) {
    setSlipMonthByEmployee((prev) => ({ ...prev, [employeeId]: value }));
  }

  function handleGenerateSlip(employee: BusinessEmployee) {
    setSlipNotice(null);
    if (!employee.address?.trim()) {
      setSlipNotice({
        kind: 'error',
        message: `Complete ${employee.employee_name}'s address before generating a new salary slip. Existing immutable slips are unaffected.`,
      });
      return;
    }
    const monthKey = getSelectedSlipMonth(employee.id);
    if (!/^\d{4}-\d{2}$/.test(monthKey)) {
      setSlipNotice({ kind: 'error', message: 'Select a valid month for salary slip generation.' });
      return;
    }
    const result = generateMonthlySalarySlip(workspace, employee, monthKey, new Date());
    if (!result.created) {
      setSlipNotice({
        kind: 'error',
        message: `Conflict: a salary slip for ${employee.employee_name} (${result.slip.monthLabel}) already exists. Historical slips are immutable and cannot be replaced or overwritten — view or re-download it instead.`,
      });
      return;
    }
    // Persist state with appended immutable slip + salary payment ledger entry (immediate deduction).
    onChange({ ...result.state, updatedAt: new Date().toISOString() });
    // Best-effort immediate download of the newly generated slip.
    downloadSalarySlipPdf(result.slip, workspace.profile.businessName);
    setSlipNotice({
      kind: 'success',
      message: `Salary slip generated for ${employee.employee_name} (${result.slip.monthLabel}). ${formatINR(result.slip.amount)} was deducted from business cash and net profit immediately.`,
    });
  }

  function handleDownloadSlip(slipId: string) {
    const slip = workspace.salarySlips.find((s) => s.id === slipId);
    if (!slip) {
      setSlipNotice({ kind: 'error', message: 'Salary slip not found.' });
      return;
    }
    downloadSalarySlipPdf(slip, workspace.profile.businessName);
  }

  function resetSaleForm() {
    setSaleProduct(''); setSaleSell(''); setSaleCost(''); setSaleNotes('');
    setSaleDate(getLocalDateKey()); setSaleTime(getLocalTime24());
    setSaleError(null);
    setEditingSaleId(null);
  }

  function beginEditSale(entry: BusinessSaleEntry) {
    setEditingSaleId(entry.id);
    setSaleProduct(entry.productName);
    setSaleSell(String(entry.sellPrice));
    setSaleCost(String(entry.costPrice));
    const { date, time } = splitIsoToDateAndTime(entry.date);
    setSaleDate(date);
    setSaleTime(time);
    setSaleNotes(entry.notes || '');
    setSaleError(null);
    setTab('sales');
  }

  function deleteSale(id: string) {
    if (!window.confirm('Delete this sale entry? Business cash, net profit and margin rollups will be recalculated immediately.')) return;
    push({ ...workspace, sales: workspace.sales.filter((s) => s.id !== id) });
    if (editingSaleId === id) resetSaleForm();
  }

  function submitSale(e: FormEvent) {
    e.preventDefault();
    setSaleError(null);
    const productName = saleProduct.trim();
    const sellPrice = parseAmountInput(saleSell);
    const costPrice = parseAmountInput(saleCost);
    if (!productName) { setSaleError('Product / machine name is required.'); return; }
    if (Number.isNaN(sellPrice) || sellPrice < 0) { setSaleError('Enter a valid sell price.'); return; }
    if (Number.isNaN(costPrice) || costPrice < 0) { setSaleError('Enter a valid cost price.'); return; }
    if (!saleDate) { setSaleError('Date is required.'); return; }
    const date = nowIsoForDate(saleDate, saleTime || '12:00');
    const notes = saleNotes.trim() || undefined;

    if (editingSaleId) {
      if (!workspace.sales.some((s) => s.id === editingSaleId)) {
        setSaleError('Sale entry not found.');
        return;
      }
      push({
        ...workspace,
        sales: workspace.sales.map((s) =>
          s.id === editingSaleId ? { ...s, productName, sellPrice, costPrice, date, notes } : s,
        ),
      });
      resetSaleForm();
      return;
    }

    const entry: BusinessSaleEntry = {
      id: uid(),
      productName,
      sellPrice,
      costPrice,
      date,
      notes,
      createdAt: new Date().toISOString(),
    };
    push({ ...workspace, sales: [entry, ...workspace.sales] });
    resetSaleForm();
  }

  function resetPurchaseForm() {
    setPurDesc(''); setPurCost(''); setPurNotes('');
    setPurDate(getLocalDateKey()); setPurTime(getLocalTime24());
    setPurError(null);
    setEditingPurchaseId(null);
  }

  function beginEditPurchase(entry: BusinessPurchaseEntry) {
    setEditingPurchaseId(entry.id);
    setPurDesc(entry.itemDescription);
    setPurCost(String(entry.costAmount));
    const { date, time } = splitIsoToDateAndTime(entry.date);
    setPurDate(date);
    setPurTime(time);
    setPurNotes(entry.notes || '');
    setPurError(null);
    setTab('purchases');
  }

  function deletePurchase(id: string) {
    if (!window.confirm('Delete this raw material / import purchase? Business cash and net profit will be recalculated immediately.')) return;
    push({ ...workspace, purchases: workspace.purchases.filter((p) => p.id !== id) });
    if (editingPurchaseId === id) resetPurchaseForm();
  }

  function submitPurchase(e: FormEvent) {
    e.preventDefault();
    setPurError(null);
    const itemDescription = purDesc.trim();
    const costAmount = parseAmountInput(purCost);
    if (!itemDescription) { setPurError('Item / material description is required.'); return; }
    if (Number.isNaN(costAmount) || costAmount < 0) { setPurError('Enter a valid cost amount.'); return; }
    if (!purDate) { setPurError('Date is required.'); return; }
    const date = nowIsoForDate(purDate, purTime || '12:00');
    const notes = purNotes.trim() || undefined;

    if (editingPurchaseId) {
      if (!workspace.purchases.some((p) => p.id === editingPurchaseId)) {
        setPurError('Purchase entry not found.');
        return;
      }
      push({
        ...workspace,
        purchases: workspace.purchases.map((p) =>
          p.id === editingPurchaseId ? { ...p, itemDescription, costAmount, date, notes } : p,
        ),
      });
      resetPurchaseForm();
      return;
    }

    const entry: BusinessPurchaseEntry = {
      id: uid(),
      itemDescription,
      costAmount,
      date,
      notes,
      createdAt: new Date().toISOString(),
    };
    push({ ...workspace, purchases: [entry, ...workspace.purchases] });
    resetPurchaseForm();
  }

  function resetOwnerDrawForm() {
    setDrawAmount(''); setDrawNote('');
    setDrawDate(getLocalDateKey()); setDrawTime(getLocalTime24());
    setDrawError(null);
    setEditingDrawId(null);
    setIsOwnerDrawOpen(false);
  }

  function beginEditOwnerDraw(entry: BusinessOwnerDrawEntry) {
    setEditingDrawId(entry.id);
    setDrawAmount(String(entry.amount));
    const { date, time } = splitIsoToDateAndTime(entry.date);
    setDrawDate(date);
    setDrawTime(time);
    setDrawNote(entry.note || '');
    setDrawError(null);
    setIsOwnerDrawOpen(true);
  }

  function deleteOwnerDraw(id: string) {
    if (!window.confirm('Delete this owner draw? Business cash balance will be recalculated immediately.')) return;
    push({ ...workspace, ownerDraws: workspace.ownerDraws.filter((d) => d.id !== id) });
    if (editingDrawId === id) resetOwnerDrawForm();
  }

  function submitOwnerDraw(e: FormEvent) {
    e.preventDefault();
    setDrawError(null);
    const amount = parseAmountInput(drawAmount);
    if (Number.isNaN(amount) || amount <= 0) { setDrawError('Enter a valid amount greater than 0.'); return; }
    if (!drawDate) { setDrawError('Date is required.'); return; }
    const date = nowIsoForDate(drawDate, drawTime || '12:00');
    const note = drawNote.trim() || undefined;

    if (editingDrawId) {
      if (!workspace.ownerDraws.some((d) => d.id === editingDrawId)) {
        setDrawError('Owner draw entry not found.');
        return;
      }
      push({
        ...workspace,
        ownerDraws: workspace.ownerDraws.map((d) =>
          d.id === editingDrawId ? { ...d, amount, date, note } : d,
        ),
      });
      resetOwnerDrawForm();
      return;
    }

    const entry: BusinessOwnerDrawEntry = {
      id: uid(),
      amount,
      date,
      note,
      createdAt: new Date().toISOString(),
    };
    push({ ...workspace, ownerDraws: [entry, ...workspace.ownerDraws] });
    resetOwnerDrawForm();
  }

  const productMargin = monthlyProductMarginMetrics.itemMarginTotal;
  const allMargin = monthlyMetricsAll.itemMarginTotal;

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-white/[0.08] bg-[#12151E] p-6 shadow-[0_18px_50px_rgba(0,0,0,0.45)] sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#34D399]/25 bg-[#0D241F] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6EE7B7]">
              <BriefcaseBusiness className="h-3.5 w-3.5" /> Business Mode
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <Building2 className="h-6 w-6 text-[#34D399]" />
              <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {workspace.profile.businessName || 'Business Dashboard'}
              </h2>
            </div>
            <p className="mt-1 text-xs font-medium text-[#6EE7B7]">
              Business Dashboard{username ? ` • ${username}` : ''}
            </p>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#9CA3AF]">
              Cash &amp; Net Profit = <span className="text-[#E5E7EB]">Sales Revenue − Raw Material / Import Purchases − Salaries Paid</span>.
              Item cost price is shown as informational margin only (never double-counted).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenProfile && (
              <button
                type="button"
                onClick={onOpenProfile}
                className="inline-flex items-center gap-2 rounded-xl border border-[#34D399]/30 bg-[#0D241F] px-3.5 py-2.5 text-xs font-semibold text-[#6EE7B7] transition hover:border-[#34D399]/60 cursor-pointer"
                title="Edit business name and opening cash balance"
              >
                <Settings2 className="h-4 w-4" /> Business Profile
              </button>
            )}
            <button
              type="button"
              onClick={() => { setDrawError(null); setEditingDrawId(null); setIsOwnerDrawOpen(true); }}
              className="inline-flex items-center gap-2 rounded-xl border border-[#F59E0B]/35 bg-[#2A1F0C] px-4 py-2.5 text-sm font-semibold text-[#FCD34D] transition hover:border-[#F59E0B]/60 cursor-pointer"
            >
              <Wallet className="h-4 w-4" /> Owner Draw
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A94A6]">Month</span>
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value || getMonthYearKey())}
              className="rounded-xl border border-white/[0.1] bg-[#090A0F] px-3 py-2 text-sm text-white outline-none focus:border-[#3B82F6]/60" />
          </label>
          <label className="block min-w-[220px]">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A94A6]">Product / Machine</span>
            <select value={selectedProduct} onChange={(e) => setSelectedProduct(e.target.value)}
              className="w-full rounded-xl border border-white/[0.1] bg-[#090A0F] px-3 py-2 text-sm text-white outline-none focus:border-[#3B82F6]/60">
              <option value="__all__">All products / machines</option>
              {productNames.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <div className="ml-auto rounded-xl border border-white/[0.08] bg-[#090A0F] px-4 py-2 text-xs text-[#9CA3AF]">
            <span className="text-[#8A94A6]">Viewing: </span><span className="font-medium text-[#E5E7EB]">{monthLabel(month)}</span>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Business Cash / Balance" value={formatINR(overallMetrics.cashBalance)} tone={overallMetrics.cashBalance >= 0 ? 'green' : 'red'}
            sub={`Opening ${formatINR(overallMetrics.openingCashBalance)} + Revenue ${formatINR(overallMetrics.salesRevenue)} − Purchases ${formatINR(overallMetrics.rawMaterialPurchases)} − Salaries ${formatINR(overallMetrics.salariesPaid)} − Draws ${formatINR(overallMetrics.ownerDraws)}`} icon={<IndianRupee className="h-4 w-4" />} />
          <MetricCard label={`Monthly Net Profit (${monthLabel(month)})`} value={formatINR(monthlyMetricsAll.netProfit)} tone={monthlyMetricsAll.netProfit >= 0 ? 'green' : 'red'}
            sub={`Revenue ${formatINR(monthlyMetricsAll.salesRevenue)} − Purchases ${formatINR(monthlyMetricsAll.rawMaterialPurchases)} − Salaries ${formatINR(monthlyMetricsAll.salariesPaid)}`} icon={<ReceiptIndianRupee className="h-4 w-4" />} />
          <MetricCard label={`Current Year Net Profit (${year})`} value={formatINR(ytdMetrics.netProfit)} tone={ytdMetrics.netProfit >= 0 ? 'blue' : 'red'}
            sub={`YTD revenue ${formatINR(ytdMetrics.salesRevenue)} − YTD purchases ${formatINR(ytdMetrics.rawMaterialPurchases)} − YTD salaries ${formatINR(ytdMetrics.salariesPaid)}`} icon={<TrendingIcon />} />
          <MetricCard
            label={selectedProduct === '__all__' ? 'Item Margin / Profit (All, month)' : `Item Margin / Profit (${selectedProduct}, month)`}
            value={formatINR(selectedProduct === '__all__' ? allMargin : productMargin)}
            tone="amber"
            sub="Informational only (Sell − Cost). Not deducted from cash/net profit."
            icon={<ShoppingCart className="h-4 w-4" />} />
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-[#6B7280]">
          No double-counting: sale revenue adds to cash/net profit; item cost price is only used to show margin. Raw material/import purchases reduce cash/net profit. Owner draws reduce cash only. Salaries reduce cash/net profit when a monthly salary slip is generated.
        </p>
      </section>

      <section className="rounded-2xl border border-white/[0.08] bg-[#12151E] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#090A0F] p-1">
            <button type="button" onClick={() => setTab('sales')} className={`rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${tab === 'sales' ? 'bg-[#153226] text-[#34D399]' : 'text-[#9CA3AF] hover:text-white'}`}>Income / Sales</button>
            <button type="button" onClick={() => setTab('purchases')} className={`rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${tab === 'purchases' ? 'bg-[#351722] text-[#FB7185]' : 'text-[#9CA3AF] hover:text-white'}`}>Raw Material / Imports</button>
            <button type="button" onClick={() => setTab('payroll')} className={`rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${tab === 'payroll' ? 'bg-[#172554] text-[#93C5FD]' : 'text-[#9CA3AF] hover:text-white'}`}>Employees & Payroll</button>
          </div>
          <p className="text-xs text-[#8A94A6]">
            {tab === 'sales' ? 'Sales add revenue to cash & net profit.' : tab === 'purchases' ? 'Purchases immediately reduce cash & net profit.' : 'Generate immutable monthly salary slips (max 1/employee/month).'}
          </p>
        </div>

        {tab === 'sales' ? (
          <div className="mt-5 grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
            <form onSubmit={submitSale} className="space-y-3 rounded-2xl border border-white/[0.07] bg-[#090A0F] p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">{editingSaleId ? 'Edit Sale / Income' : 'Add Sale / Income'}</h3>
                {editingSaleId && (
                  <button type="button" onClick={resetSaleForm} className="text-[11px] text-[#93C5FD] hover:text-white cursor-pointer">Cancel edit</button>
                )}
              </div>
              <Field label="Product / machine name *"><input value={saleProduct} onChange={(e) => setSaleProduct(e.target.value)} className={inputCls} placeholder="e.g. Wiper Blade" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Sell price (₹) *"><input value={saleSell} onChange={(e) => setSaleSell(e.target.value)} className={inputCls} placeholder="1000000" inputMode="decimal" /></Field>
                <Field label="Cost price (₹) *"><input value={saleCost} onChange={(e) => setSaleCost(e.target.value)} className={inputCls} placeholder="300000" inputMode="decimal" /></Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Date *"><input type="date" value={saleDate} onChange={(e) => setSaleDate(e.target.value)} className={inputCls} /></Field>
                <Field label="Time *"><input type="time" value={saleTime} onChange={(e) => setSaleTime(e.target.value)} className={inputCls} /></Field>
              </div>
              <Field label="Notes (optional)"><input value={saleNotes} onChange={(e) => setSaleNotes(e.target.value)} className={inputCls} placeholder="Customer / batch / note" /></Field>
              {saleSell || saleCost ? (
                <p className="text-[11px] text-[#93C5FD]">Item margin (info): <span className="font-semibold">{formatINR((parseAmountInput(saleSell) || 0) - (parseAmountInput(saleCost) || 0))}</span> — not subtracted from cash/profit.</p>
              ) : null}
              {saleError && <p className="text-xs text-[#FB7185]">{saleError}</p>}
              <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15803D] cursor-pointer">
                {editingSaleId ? <><Pencil className="h-4 w-4" />Save Sale Changes</> : <><Plus className="h-4 w-4" />Add Sale</>}
              </button>
            </form>

            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white">Sales entries <span className="text-[#8A94A6]">({salesForMonth.length})</span></h3>
              <div className="mt-3 space-y-2">
                {salesForMonth.length === 0 ? <EmptyRow text="No sales for this month/filter." /> : salesForMonth.map((s) => {
                  const margin = s.sellPrice - s.costPrice;
                  return (
                    <div key={s.id} className="rounded-xl border border-white/[0.07] bg-[#0D1018] p-3.5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-white">{s.productName}</p>
                          <p className="mt-0.5 text-[11px] text-[#8A94A6]">{new Date(s.date).toLocaleString('en-IN')} {s.notes ? `• ${s.notes}` : ''}</p>
                        </div>
                        <div className="flex flex-col items-end gap-1.5">
                          <div className="text-right">
                            <p className="text-sm font-semibold text-[#34D399]">+{formatINR(s.sellPrice)}</p>
                            <p className="text-[11px] text-[#93C5FD]">Margin (info): {formatINR(margin)}</p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button type="button" onClick={() => beginEditSale(s)} className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] px-2 py-1 text-[11px] font-medium text-[#CBD5E1] hover:bg-white/5 cursor-pointer">
                              <Pencil className="h-3 w-3" /> Edit
                            </button>
                            <button type="button" onClick={() => deleteSale(s.id)} className="inline-flex items-center gap-1 rounded-lg border border-[#F43F5E]/20 px-2 py-1 text-[11px] font-medium text-[#FDA4AF] hover:bg-[#2A1218] cursor-pointer">
                              <Trash2 className="h-3 w-3" /> Delete
                            </button>
                          </div>
                        </div>
                      </div>
                      <p className="mt-2 text-[11px] text-[#6B7280]">Cost price (info only): {formatINR(s.costPrice)} • Not subtracted again from business cash/net profit.</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : tab === 'purchases' ? (
          <div className="mt-5 grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
            <form onSubmit={submitPurchase} className="space-y-3 rounded-2xl border border-white/[0.07] bg-[#090A0F] p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">{editingPurchaseId ? 'Edit Raw Material / Import' : 'Add Raw Material / Import'}</h3>
                {editingPurchaseId && (
                  <button type="button" onClick={resetPurchaseForm} className="text-[11px] text-[#93C5FD] hover:text-white cursor-pointer">Cancel edit</button>
                )}
              </div>
              <Field label="Item / material description *"><input value={purDesc} onChange={(e) => setPurDesc(e.target.value)} className={inputCls} placeholder="e.g. Rubber import batch" /></Field>
              <Field label="Cost amount (₹) *"><input value={purCost} onChange={(e) => setPurCost(e.target.value)} className={inputCls} placeholder="300000" inputMode="decimal" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Date *"><input type="date" value={purDate} onChange={(e) => setPurDate(e.target.value)} className={inputCls} /></Field>
                <Field label="Time *"><input type="time" value={purTime} onChange={(e) => setPurTime(e.target.value)} className={inputCls} /></Field>
              </div>
              <Field label="Notes (optional)"><input value={purNotes} onChange={(e) => setPurNotes(e.target.value)} className={inputCls} placeholder="Supplier / note" /></Field>
              {purError && <p className="text-xs text-[#FB7185]">{purError}</p>}
              <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#DC2626] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#B91C1C] cursor-pointer">
                {editingPurchaseId ? <><Pencil className="h-4 w-4" />Save Purchase Changes</> : <><Plus className="h-4 w-4" />Add Purchase</>}
              </button>
            </form>

            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white">Purchase entries <span className="text-[#8A94A6]">({purchasesForMonth.length})</span></h3>
              <div className="mt-3 space-y-2">
                {purchasesForMonth.length === 0 ? <EmptyRow text="No raw material/import purchases for this month." /> : purchasesForMonth.map((p) => (
                  <div key={p.id} className="rounded-xl border border-white/[0.07] bg-[#0D1018] p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-white">{p.itemDescription}</p>
                        <p className="mt-0.5 text-[11px] text-[#8A94A6]">{new Date(p.date).toLocaleString('en-IN')} {p.notes ? `• ${p.notes}` : ''}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1.5">
                        <p className="text-sm font-semibold text-[#FB7185]">-{formatINR(p.costAmount)}</p>
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={() => beginEditPurchase(p)} className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] px-2 py-1 text-[11px] font-medium text-[#CBD5E1] hover:bg-white/5 cursor-pointer">
                            <Pencil className="h-3 w-3" /> Edit
                          </button>
                          <button type="button" onClick={() => deletePurchase(p.id)} className="inline-flex items-center gap-1 rounded-lg border border-[#F43F5E]/20 px-2 py-1 text-[11px] font-medium text-[#FDA4AF] hover:bg-[#2A1218] cursor-pointer">
                            <Trash2 className="h-3 w-3" /> Delete
                          </button>
                        </div>
                      </div>
                    </div>
                    <p className="mt-2 text-[11px] text-[#6B7280]">Reduces business cash and net profit immediately.</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 grid gap-6 xl:grid-cols-[390px_minmax(0,1fr)]">
            <form onSubmit={submitEmployee} className="space-y-3 rounded-2xl border border-white/[0.07] bg-[#090A0F] p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">{editingEmployeeId ? 'Edit Employee' : 'Add Employee'}</h3>
                {editingEmployeeId && (
                  <button type="button" onClick={resetEmployeeForm} className="text-[11px] text-[#93C5FD] hover:text-white cursor-pointer">Cancel edit</button>
                )}
              </div>
              <Field label="Employee name *"><input value={empName} onChange={(e) => setEmpName(e.target.value)} className={inputCls} placeholder="e.g. Rahul Sharma" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Date of birth *"><input type="date" value={empDob} onChange={(e) => setEmpDob(e.target.value)} className={inputCls} /></Field>
                <Field label="Join date (YYYY-MM-DD) *"><input type="date" value={empJoinDate} onChange={(e) => setEmpJoinDate(e.target.value)} className={inputCls} /></Field>
              </div>
              <Field label="Email ID *"><input type="email" value={empEmail} onChange={(e) => setEmpEmail(e.target.value)} className={inputCls} placeholder="name@company.com" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Phone number *"><input value={empPhone} onChange={(e) => setEmpPhone(e.target.value)} className={inputCls} placeholder="+91 98765 43210" /></Field>
                <Field label="Salary (₹) *"><input value={empSalary} onChange={(e) => setEmpSalary(e.target.value)} className={inputCls} placeholder="50000" inputMode="decimal" /></Field>
              </div>
              <Field label="Address *">
                <textarea value={empAddress} onChange={(e) => setEmpAddress(e.target.value)} rows={2} className={inputCls} placeholder="Flat / street, city, state, PIN code" />
              </Field>
              <div className="rounded-xl border border-[#3B82F6]/15 bg-[#0F1726] px-3 py-2 text-[11px] leading-relaxed text-[#9CA3AF]">
                <span className="font-medium text-[#BFDBFE]">Tenure (derived from join date): </span>
                <span className="text-white">{empJoinDate ? calculateTenureLabel(empJoinDate, today) : '—'}</span>
                <span className="text-[#6B7280]"> (auto-calculated, not manually stored)</span>
              </div>
              {empError && <p className="text-xs text-[#FB7185]">{empError}</p>}
              {empNotice && <p className="text-xs text-[#34D399]">{empNotice}</p>}
              <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer">
                <Plus className="h-4 w-4" />{editingEmployeeId ? 'Save Employee Changes' : 'Add Employee'}
              </button>
              <p className="text-[11px] leading-relaxed text-[#6B7280]">Employee edits do not alter previously generated salary slips (slips are immutable snapshots).</p>
            </form>

            <div className="min-w-0 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">Employees & Monthly Payroll <span className="text-[#8A94A6]">({workspace.employees.length})</span></h3>
                  <p className="mt-1 text-[11px] text-[#8A94A6]">Max 1 salary slip per employee per month. Generating a slip immediately deducts salary from cash and net profit.</p>
                </div>
              </div>

              {slipNotice && (
                <div className={`rounded-xl border px-3 py-2 text-xs ${slipNotice.kind === 'success' ? 'border-[#10B981]/25 bg-[#0D201A] text-[#A7F3D0]' : 'border-[#F59E0B]/25 bg-[#211A0D] text-[#FCD34D]'}`}>
                  {slipNotice.message}
                </div>
              )}

              {workspace.employees.length === 0 ? (
                <EmptyRow text="No employees added yet. Add an employee to generate monthly salary slips." />
              ) : (
                <div className="space-y-3">
                  {workspace.employees.map((emp) => {
                    const slipMonth = getSelectedSlipMonth(emp.id);
                    const existingSlip = getSalarySlipForMonth(workspace, emp.id, slipMonth);
                    const slips = getEmployeeSalarySlips(workspace, emp.id);
                    const tenure = calculateTenureLabel(emp.join_date, today);
                    const hasAddress = !!emp.address?.trim();
                    return (
                      <div key={emp.id} className="rounded-2xl border border-white/[0.08] bg-[#0D1018] p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#172554] text-[#93C5FD]"><UserRound className="h-4 w-4" /></div>
                              <div>
                                <p className="text-sm font-semibold text-white">{emp.employee_name}</p>
                                <p className="text-[11px] text-[#8A94A6]">{emp.email_ID} • {emp.phone_number}</p>
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-semibold text-[#E5E7EB]">{formatINR(emp.salary)}</p>
                            <p className="text-[11px] text-[#8A94A6]">Monthly salary</p>
                          </div>
                        </div>

                        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-[11px]">
                          <div className="rounded-lg border border-white/[0.06] bg-[#090A0F] px-2.5 py-2"><span className="block text-[#6B7280]">DOB</span><span className="text-[#D1D5DB]">{emp.date_of_birth || '—'}</span></div>
                          <div className="rounded-lg border border-white/[0.06] bg-[#090A0F] px-2.5 py-2"><span className="block text-[#6B7280]">Join Date</span><span className="text-[#D1D5DB]">{emp.join_date || '—'}</span></div>
                          <div className="rounded-lg border border-[#3B82F6]/15 bg-[#0C1424] px-2.5 py-2"><span className="block text-[#7DA7E3]">Years of Tenure (derived)</span><span className="font-medium text-white">{tenure}</span></div>
                          <div className="rounded-lg border border-white/[0.06] bg-[#090A0F] px-2.5 py-2"><span className="block text-[#6B7280]">Employee ID</span><span className="text-[#D1D5DB] truncate block" title={emp.id}>{emp.id.slice(0, 8)}…</span></div>
                        </div>

                        <div className={`mt-2 rounded-lg border px-2.5 py-2 text-[11px] ${hasAddress ? 'border-white/[0.06] bg-[#090A0F] text-[#D1D5DB]' : 'border-[#F59E0B]/30 bg-[#211A0D] text-[#FCD34D]'}`}>
                          <div className="flex items-center gap-1.5 font-semibold">
                            <MapPin className="h-3 w-3" /> Address
                          </div>
                          <p className="mt-0.5">{hasAddress ? emp.address : 'Missing — required before generating a new salary slip'}</p>
                        </div>

                        {!hasAddress && (
                          <div className="mt-3 rounded-xl border border-[#F59E0B]/30 bg-[#211A0D] p-3">
                            <p className="text-xs font-semibold text-[#FCD34D]">Complete address for {emp.employee_name}</p>
                            <p className="mt-0.5 text-[11px] text-[#BDAE8A]">
                              Employee address is required before generating a new salary slip. Previously generated slips remain unchanged.
                            </p>
                            <div className="mt-2 flex flex-wrap gap-2">
                              <input
                                type="text"
                                value={addressDrafts[emp.id] ?? ''}
                                onChange={(e) => setAddressDrafts((prev) => ({ ...prev, [emp.id]: e.target.value }))}
                                placeholder="Full residential address"
                                className="min-w-[220px] flex-1 rounded-lg border border-white/[0.1] bg-[#090A0F] px-3 py-2 text-xs text-white placeholder:text-[#6B7280] outline-none focus:border-[#F59E0B]/60"
                              />
                              <button
                                type="button"
                                onClick={() => saveEmployeeAddress(emp.id)}
                                className="rounded-lg bg-[#D97706] px-3 py-2 text-xs font-semibold text-white hover:bg-[#B45309] cursor-pointer"
                              >
                                Save Address
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-white/[0.06] pt-3">
                          <label className="block">
                            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8A94A6]">Salary Slip Month</span>
                            <input type="month" value={slipMonth} onChange={(e) => setSelectedSlipMonth(emp.id, e.target.value || monthKeyFromDate())} className="rounded-lg border border-white/[0.1] bg-[#12151E] px-2.5 py-2 text-xs text-white outline-none focus:border-[#3B82F6]/60" />
                          </label>
                          {existingSlip ? (
                            <>
                              <div className="inline-flex items-center gap-2 rounded-lg border border-[#10B981]/20 bg-[#0D201A] px-3 py-2 text-xs text-[#A7F3D0]">
                                <Lock className="h-3.5 w-3.5" />
                                <span>Slip exists for {existingSlip.monthLabel} (immutable)</span>
                              </div>
                              <button type="button" onClick={() => handleDownloadSlip(existingSlip.id)} className="inline-flex items-center gap-2 rounded-lg border border-white/[0.12] bg-[#151922] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1B2130] cursor-pointer">
                                <Download className="h-3.5 w-3.5" /> View / Re-download PDF
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleGenerateSlip(emp)}
                              title={hasAddress ? undefined : 'Complete the employee address first'}
                              className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${
                                hasAddress
                                  ? 'bg-[#059669] text-white hover:bg-[#047857] cursor-pointer'
                                  : 'cursor-not-allowed bg-[#1F2937] text-[#6B7280]'
                              }`}
                            >
                              <FileText className="h-3.5 w-3.5" /> Generate Slip & Deduct Salary
                            </button>
                          )}
                          <div className="ml-auto flex items-center gap-2">
                            <button type="button" onClick={() => beginEditEmployee(emp)} className="rounded-lg border border-white/[0.1] bg-transparent px-3 py-2 text-xs font-medium text-[#CBD5E1] hover:bg-white/5 cursor-pointer">Edit</button>
                            <button type="button" onClick={() => deleteEmployee(emp.id)} className="rounded-lg border border-[#F43F5E]/20 bg-transparent px-3 py-2 text-xs font-medium text-[#FDA4AF] hover:bg-[#2A1218] cursor-pointer">Delete</button>
                          </div>
                        </div>

                        <div className="mt-3">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8A94A6]">Salary Slips (immutable history)</p>
                          {slips.length === 0 ? (
                            <p className="mt-1 text-[11px] text-[#6B7280]">No salary slips generated yet.</p>
                          ) : (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {slips.map((slip) => (
                                <button key={slip.id} type="button" onClick={() => handleDownloadSlip(slip.id)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#10B981]/20 bg-[#0C1A16] px-2.5 py-1.5 text-[11px] text-[#A7F3D0] hover:bg-[#10231D] cursor-pointer"
                                  title={`Generated ${new Date(slip.generatedAt).toLocaleString('en-IN')}`}>
                                  <Lock className="h-3 w-3" />
                                  <span>{slip.monthLabel}</span>
                                  <span className="text-[#6EE7B7]">• {formatINR(slip.amount)}</span>
                                  <Download className="h-3 w-3 opacity-80" />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="rounded-xl border border-white/[0.07] bg-[#090A0F] p-3 text-[11px] leading-relaxed text-[#8A94A6]">
                <p className="font-medium text-[#CBD5E1]">Payroll rules enforced</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  <li>Employee address is required before generating a new salary slip.</li>
                  <li>Maximum 1 salary slip per employee per month.</li>
                  <li>Once generated, a slip is immutable (no edit, replacement, or overwrite). Existing slips can always be re-downloaded.</li>
                  <li>Generating a slip immediately deducts that salary amount from business cash and YTD/monthly net profit (via the Salaries Paid ledger).</li>
                </ul>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-white/[0.08] bg-[#12151E] p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">Owner Draws</h3>
            <p className="mt-1 text-xs text-[#8A94A6]">Deducts from business cash/balance only. Does <span className="text-[#FCD34D]">not</span> reduce business net profit.</p>
          </div>
          <span className="rounded-full border border-white/[0.08] bg-[#090A0F] px-2.5 py-1 text-[11px] text-[#9CA3AF]">{ownerDrawsForMonth.length} this month</span>
        </div>
        <div className="mt-3 space-y-2">
          {ownerDrawsForMonth.length === 0 ? <EmptyRow text="No owner draws recorded for this month." /> : ownerDrawsForMonth.map((d) => (
            <div key={d.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#F59E0B]/15 bg-[#17130C] p-3.5">
              <div>
                <p className="text-sm font-medium text-[#FDE68A]">Owner Draw</p>
                <p className="mt-0.5 text-[11px] text-[#BDAE8A]">{new Date(d.date).toLocaleString('en-IN')} {d.note ? `• ${d.note}` : ''}</p>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <div className="text-right">
                  <p className="text-sm font-semibold text-[#FBBF24]">-{formatINR(d.amount)}</p>
                  <p className="text-[11px] text-[#8A94A6]">Cash only</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => beginEditOwnerDraw(d)} className="inline-flex items-center gap-1 rounded-lg border border-[#F59E0B]/25 px-2 py-1 text-[11px] font-medium text-[#FDE68A] hover:bg-[#2A1F0C] cursor-pointer">
                    <Pencil className="h-3 w-3" /> Edit
                  </button>
                  <button type="button" onClick={() => deleteOwnerDraw(d.id)} className="inline-flex items-center gap-1 rounded-lg border border-[#F43F5E]/20 px-2 py-1 text-[11px] font-medium text-[#FDA4AF] hover:bg-[#2A1218] cursor-pointer">
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {isOwnerDrawOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Record owner draw">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#12151E] p-6 shadow-[0_24px_70px_rgba(0,0,0,0.7)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-white">Record Owner Draw</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#9CA3AF]">Deducts from business cash/balance but does <span className="text-[#FCD34D]">not</span> reduce net profit.</p>
              </div>
              <button type="button" onClick={resetOwnerDrawForm} className="rounded-lg px-2 py-1 text-sm text-[#9CA3AF] hover:bg-white/5 hover:text-white cursor-pointer">Close</button>
            </div>
            <form onSubmit={submitOwnerDraw} className="mt-4 space-y-3">
              {editingDrawId && (
                <div className="flex items-center justify-between rounded-lg border border-[#F59E0B]/25 bg-[#211A0D] px-3 py-2 text-[11px] text-[#FCD34D]">
                  <span>Editing existing owner draw</span>
                  <button type="button" onClick={resetOwnerDrawForm} className="font-semibold text-[#93C5FD] hover:text-white cursor-pointer">Cancel edit</button>
                </div>
              )}
              <Field label="Amount (₹) *"><input value={drawAmount} onChange={(e) => setDrawAmount(e.target.value)} className={inputCls} placeholder="50000" inputMode="decimal" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Date *"><input type="date" value={drawDate} onChange={(e) => setDrawDate(e.target.value)} className={inputCls} /></Field>
                <Field label="Time *"><input type="time" value={drawTime} onChange={(e) => setDrawTime(e.target.value)} className={inputCls} /></Field>
              </div>
              <Field label="Note (optional)"><input value={drawNote} onChange={(e) => setDrawNote(e.target.value)} className={inputCls} placeholder="Personal withdrawal note" /></Field>
              {drawError && <p className="text-xs text-[#FB7185]">{drawError}</p>}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button type="button" onClick={resetOwnerDrawForm} className="rounded-xl px-4 py-2 text-sm font-medium text-[#9CA3AF] hover:bg-white/5 hover:text-white cursor-pointer">Cancel</button>
                <button type="submit" className="rounded-xl bg-[#D97706] px-4 py-2 text-sm font-semibold text-white hover:bg-[#B45309] cursor-pointer">
                  {editingDrawId ? 'Save Changes' : 'Save Owner Draw'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const inputCls = 'w-full rounded-xl border border-white/[0.1] bg-[#12151E] px-3 py-2.5 text-sm text-white placeholder:text-[#525C6E] outline-none focus:border-[#3B82F6]/60';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1.5 block text-[11px] font-medium text-[#9CA3AF]">{label}</span>{children}</label>;
}

function EmptyRow({ text }: { text: string }) {
  return <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#090A0F] px-4 py-6 text-center text-sm text-[#6B7280]">{text}</div>;
}

function MetricCard({ label, value, sub, tone, icon }: { label: string; value: string; sub: string; tone: 'green' | 'red' | 'blue' | 'amber'; icon: React.ReactNode }) {
  const toneMap = {
    green: 'text-[#34D399] border-[#10B981]/20 bg-[#0D201A]',
    red: 'text-[#FB7185] border-[#F43F5E]/20 bg-[#211218]',
    blue: 'text-[#60A5FA] border-[#3B82F6]/20 bg-[#101A2D]',
    amber: 'text-[#FCD34D] border-[#F59E0B]/20 bg-[#211A0D]',
  } as const;
  return (
    <div className={`rounded-2xl border p-4 ${toneMap[tone]}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A7B0C0]">{label}</p>
        <span className="opacity-90">{icon}</span>
      </div>
      <p className="mt-3 text-2xl font-bold tabular-nums text-white">{value}</p>
      <p className="mt-2 text-[11px] leading-relaxed text-[#9CA3AF]">{sub}</p>
    </div>
  );
}

function TrendingIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 6l-9.5 9.5-5-5L1 18"/><path d="M17 6h6v6"/></svg>;
}
