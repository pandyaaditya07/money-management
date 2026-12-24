import { BriefcaseBusiness, IndianRupee, Plus, ReceiptIndianRupee, ShoppingCart, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { BusinessWorkspaceState } from '../types/business.ts';
import { calculateBusinessMetrics, getBusinessProductNames } from '../utils/businessEngine.ts';
import { formatINR, parseAmountInput } from '../utils/budgetEngine.ts';
import { combineDateAndTimeToIso, getLocalDateKey, getLocalTime24, getMonthYearKey } from '../utils/dateUtils.ts';

type BusinessTab = 'sales' | 'purchases';

interface Props {
  username: string | null;
  workspace: BusinessWorkspaceState;
  onChange: (next: BusinessWorkspaceState) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `b_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function nowIsoForDate(dateKey: string, time: string): string {
  return combineDateAndTimeToIso(dateKey, time);
}

function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return d.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
}

export function BusinessDashboard({ username, workspace, onChange, onDirtyChange }: Props) {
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

  // Purchase form
  const [purDesc, setPurDesc] = useState('');
  const [purCost, setPurCost] = useState('');
  const [purDate, setPurDate] = useState(getLocalDateKey());
  const [purTime, setPurTime] = useState(getLocalTime24());
  const [purNotes, setPurNotes] = useState('');
  const [purError, setPurError] = useState<string | null>(null);

  // Owner draw form
  const [drawAmount, setDrawAmount] = useState('');
  const [drawDate, setDrawDate] = useState(getLocalDateKey());
  const [drawTime, setDrawTime] = useState(getLocalTime24());
  const [drawNote, setDrawNote] = useState('');
  const [drawError, setDrawError] = useState<string | null>(null);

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
    (isOwnerDrawOpen && (drawAmount.trim() !== '' || drawNote.trim() !== ''));

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  function push(next: BusinessWorkspaceState) {
    onChange({ ...next, updatedAt: new Date().toISOString() });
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
    const entry = {
      id: uid(),
      productName,
      sellPrice,
      costPrice,
      date: nowIsoForDate(saleDate, saleTime || '12:00'),
      notes: saleNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    push({ ...workspace, sales: [entry, ...workspace.sales] });
    setSaleProduct(''); setSaleSell(''); setSaleCost(''); setSaleNotes('');
    setSaleDate(getLocalDateKey()); setSaleTime(getLocalTime24());
  }

  function submitPurchase(e: FormEvent) {
    e.preventDefault();
    setPurError(null);
    const itemDescription = purDesc.trim();
    const costAmount = parseAmountInput(purCost);
    if (!itemDescription) { setPurError('Item / material description is required.'); return; }
    if (Number.isNaN(costAmount) || costAmount < 0) { setPurError('Enter a valid cost amount.'); return; }
    if (!purDate) { setPurError('Date is required.'); return; }
    const entry = {
      id: uid(),
      itemDescription,
      costAmount,
      date: nowIsoForDate(purDate, purTime || '12:00'),
      notes: purNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    push({ ...workspace, purchases: [entry, ...workspace.purchases] });
    setPurDesc(''); setPurCost(''); setPurNotes('');
    setPurDate(getLocalDateKey()); setPurTime(getLocalTime24());
  }

  function submitOwnerDraw(e: FormEvent) {
    e.preventDefault();
    setDrawError(null);
    const amount = parseAmountInput(drawAmount);
    if (Number.isNaN(amount) || amount <= 0) { setDrawError('Enter a valid amount greater than 0.'); return; }
    if (!drawDate) { setDrawError('Date is required.'); return; }
    const entry = {
      id: uid(),
      amount,
      date: nowIsoForDate(drawDate, drawTime || '12:00'),
      note: drawNote.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    push({ ...workspace, ownerDraws: [entry, ...workspace.ownerDraws] });
    setDrawAmount(''); setDrawNote(''); setDrawDate(getLocalDateKey()); setDrawTime(getLocalTime24());
    setIsOwnerDrawOpen(false);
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
            <h2 className="mt-4 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {username ? `${username}'s Business Dashboard` : 'Business Dashboard'}
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#9CA3AF]">
              Cash &amp; Net Profit = <span className="text-[#E5E7EB]">Sales Revenue − Raw Material / Import Purchases − Salaries Paid</span>.
              Item cost price is shown as informational margin only (never double-counted).
            </p>
          </div>
          <button
            type="button"
            onClick={() => { setDrawError(null); setIsOwnerDrawOpen(true); }}
            className="inline-flex items-center gap-2 rounded-xl border border-[#F59E0B]/35 bg-[#2A1F0C] px-4 py-2.5 text-sm font-semibold text-[#FCD34D] transition hover:border-[#F59E0B]/60 cursor-pointer"
          >
            <Wallet className="h-4 w-4" /> Owner Draw
          </button>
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
          No double-counting: sale revenue adds to cash/net profit; item cost price is only used to show margin. Raw material/import purchases reduce cash/net profit. Owner draws reduce cash only.
        </p>
      </section>

      <section className="rounded-2xl border border-white/[0.08] bg-[#12151E] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#090A0F] p-1">
            <button type="button" onClick={() => setTab('sales')} className={`rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${tab === 'sales' ? 'bg-[#153226] text-[#34D399]' : 'text-[#9CA3AF] hover:text-white'}`}>Income / Sales</button>
            <button type="button" onClick={() => setTab('purchases')} className={`rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${tab === 'purchases' ? 'bg-[#351722] text-[#FB7185]' : 'text-[#9CA3AF] hover:text-white'}`}>Raw Material / Imports</button>
          </div>
          <p className="text-xs text-[#8A94A6]">{tab === 'sales' ? 'Sales add revenue to cash & net profit.' : 'Purchases immediately reduce cash & net profit.'}</p>
        </div>

        {tab === 'sales' ? (
          <div className="mt-5 grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
            <form onSubmit={submitSale} className="space-y-3 rounded-2xl border border-white/[0.07] bg-[#090A0F] p-4">
              <h3 className="text-sm font-semibold text-white">Add Sale / Income</h3>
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
              <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15803D] cursor-pointer"><Plus className="h-4 w-4" />Add Sale</button>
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
                        <div className="text-right">
                          <p className="text-sm font-semibold text-[#34D399]">+{formatINR(s.sellPrice)}</p>
                          <p className="text-[11px] text-[#93C5FD]">Margin (info): {formatINR(margin)}</p>
                        </div>
                      </div>
                      <p className="mt-2 text-[11px] text-[#6B7280]">Cost price (info only): {formatINR(s.costPrice)} • Not subtracted again from business cash/net profit.</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
            <form onSubmit={submitPurchase} className="space-y-3 rounded-2xl border border-white/[0.07] bg-[#090A0F] p-4">
              <h3 className="text-sm font-semibold text-white">Add Raw Material / Import</h3>
              <Field label="Item / material description *"><input value={purDesc} onChange={(e) => setPurDesc(e.target.value)} className={inputCls} placeholder="e.g. Rubber import batch" /></Field>
              <Field label="Cost amount (₹) *"><input value={purCost} onChange={(e) => setPurCost(e.target.value)} className={inputCls} placeholder="300000" inputMode="decimal" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Date *"><input type="date" value={purDate} onChange={(e) => setPurDate(e.target.value)} className={inputCls} /></Field>
                <Field label="Time *"><input type="time" value={purTime} onChange={(e) => setPurTime(e.target.value)} className={inputCls} /></Field>
              </div>
              <Field label="Notes (optional)"><input value={purNotes} onChange={(e) => setPurNotes(e.target.value)} className={inputCls} placeholder="Supplier / note" /></Field>
              {purError && <p className="text-xs text-[#FB7185]">{purError}</p>}
              <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#DC2626] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#B91C1C] cursor-pointer"><Plus className="h-4 w-4" />Add Purchase</button>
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
                      <p className="text-sm font-semibold text-[#FB7185]">-{formatINR(p.costAmount)}</p>
                    </div>
                    <p className="mt-2 text-[11px] text-[#6B7280]">Reduces business cash and net profit immediately.</p>
                  </div>
                ))}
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
              <div className="text-right">
                <p className="text-sm font-semibold text-[#FBBF24]">-{formatINR(d.amount)}</p>
                <p className="text-[11px] text-[#8A94A6]">Cash only</p>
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
              <button type="button" onClick={() => setIsOwnerDrawOpen(false)} className="rounded-lg px-2 py-1 text-sm text-[#9CA3AF] hover:bg-white/5 hover:text-white cursor-pointer">Close</button>
            </div>
            <form onSubmit={submitOwnerDraw} className="mt-4 space-y-3">
              <Field label="Amount (₹) *"><input value={drawAmount} onChange={(e) => setDrawAmount(e.target.value)} className={inputCls} placeholder="50000" inputMode="decimal" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Date *"><input type="date" value={drawDate} onChange={(e) => setDrawDate(e.target.value)} className={inputCls} /></Field>
                <Field label="Time *"><input type="time" value={drawTime} onChange={(e) => setDrawTime(e.target.value)} className={inputCls} /></Field>
              </div>
              <Field label="Note (optional)"><input value={drawNote} onChange={(e) => setDrawNote(e.target.value)} className={inputCls} placeholder="Personal withdrawal note" /></Field>
              {drawError && <p className="text-xs text-[#FB7185]">{drawError}</p>}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button type="button" onClick={() => setIsOwnerDrawOpen(false)} className="rounded-xl px-4 py-2 text-sm font-medium text-[#9CA3AF] hover:bg-white/5 hover:text-white cursor-pointer">Cancel</button>
                <button type="submit" className="rounded-xl bg-[#D97706] px-4 py-2 text-sm font-semibold text-white hover:bg-[#B45309] cursor-pointer">Save Owner Draw</button>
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
