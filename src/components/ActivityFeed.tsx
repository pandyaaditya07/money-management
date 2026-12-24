import {
  Check,
  Coffee,
  Database,
  Home,
  Pencil,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNow } from '../hooks/useNow.ts';
import type { BucketType, Transaction } from '../types/budget.ts';
import { formatINR, parseAmountInput } from '../utils/budgetEngine.ts';
import {
  combineDateAndTimeToIso,
  formatDisplayDate,
  formatShortMonthYear,
  getLocalDateKey,
  getTransactionDateKey,
  getTransactionTime24,
  isFutureDateKey,
  isValidTime24,
} from '../utils/dateUtils.ts';

export type ActivityFilter = 'all' | BucketType;

interface ActivityFeedProps {
  transactions: readonly Transaction[];
  selectedMonth: string;
  selectedDate: string | null;
  activeFilter: ActivityFilter;
  onChangeFilter: (filter: ActivityFilter) => void;
  onClearSelectedDate: () => void;
  onUpdateTransaction: (updated: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onLoadDemoData: () => void;
  onClearAllData: () => void;
  onBlockedFutureDate: () => void;
  onValidationError: (message: string) => void;
  onEditingChange?: (isEditing: boolean) => void;
}

const DESCRIPTION_REQUIRED_MESSAGE =
  'Please enter a description or place before adding an entry.';

const BUCKET_BADGE_STYLE: Record<BucketType, { label: string; classes: string }> = {
  needs: {
    label: 'Needs',
    classes: 'bg-[#351722] text-[#FB7185] border border-[#F43F5E]/20',
  },
  wants: {
    label: 'Wants',
    classes: 'bg-[#0D2E27] text-[#34D399] border border-[#10B981]/20',
  },
  savings: {
    label: 'Savings',
    classes: 'bg-[#1D2242] text-[#818CF8] border border-[#6366F1]/25',
  },
};

const ICON_CONTAINER_STYLE: Record<BucketType, string> = {
  needs: 'bg-[#25151E] text-[#FB7185] border border-[#F43F5E]/20',
  wants: 'bg-[#102722] text-[#34D399] border border-[#10B981]/20',
  savings: 'bg-[#191D38] text-[#818CF8] border border-[#6366F1]/20',
};

function TransactionIcon({ tx }: { tx: Transaction }) {
  const haystack = `${tx.title} ${tx.category}`.toLowerCase();

  if (tx.bucket === 'savings') {
    return <TrendingUp className="h-4 w-4" />;
  }
  if (/(rent|housing|electricity|utility|utilities|home|flat)/.test(haystack)) {
    return <Home className="h-4 w-4" />;
  }
  if (/(grocer|milk|commute|household|mart|supermarket)/.test(haystack)) {
    return <ShoppingCart className="h-4 w-4" />;
  }
  if (/(coffee|dinner|lunch|dining|cafe|restaurant|food)/.test(haystack)) {
    return <Coffee className="h-4 w-4" />;
  }
  if (/(sneaker|stream|lifestyle|shop|cloth|subscription)/.test(haystack)) {
    return <ShoppingBag className="h-4 w-4" />;
  }
  return <Wallet className="h-4 w-4" />;
}

export function ActivityFeed({
  transactions,
  selectedMonth,
  selectedDate,
  activeFilter,
  onChangeFilter,
  onClearSelectedDate,
  onUpdateTransaction,
  onDeleteTransaction,
  onLoadDemoData,
  onClearAllData,
  onBlockedFutureDate,
  onValidationError,
  onEditingChange,
}: ActivityFeedProps) {
  const now = useNow();
  const todayKey = getLocalDateKey(now);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftAmount, setDraftAmount] = useState('');
  const [draftCategory, setDraftCategory] = useState('');
  const [draftBucket, setDraftBucket] = useState<BucketType>('needs');
  const [draftDate, setDraftDate] = useState('');
  const [draftTime, setDraftTime] = useState('12:00');

  const filteredTransactions =
    activeFilter === 'all'
      ? transactions
      : transactions.filter((tx) => tx.bucket === activeFilter);

  const filterTabs: readonly { value: ActivityFilter; label: string }[] = [
    { value: 'all', label: `All (${transactions.length})` },
    { value: 'needs', label: 'Needs' },
    { value: 'wants', label: 'Wants' },
    { value: 'savings', label: 'Savings' },
  ];

  function startEditing(tx: Transaction) {
    setEditingId(tx.id);
    setDraftTitle(tx.title);
    setDraftAmount(String(tx.amount));
    setDraftCategory(tx.category);
    setDraftBucket(tx.bucket);
    setDraftDate(getTransactionDateKey(tx));
    setDraftTime(getTransactionTime24(tx) ?? '12:00');
    onEditingChange?.(true);
  }

  function cancelEditing() {
    setEditingId(null);
    onEditingChange?.(false);
  }

  function saveEditing(event: FormEvent, originalTx: Transaction) {
    event.preventDefault();
    const parsedAmount = parseAmountInput(draftAmount);
    const trimmedTitle = draftTitle.trim();
    const trimmedCategory = draftCategory.trim() || originalTx.category;
    const safeDate = draftDate || getTransactionDateKey(originalTx);
    const safeTime = isValidTime24(draftTime) ? draftTime.trim() : getTransactionTime24(originalTx) ?? '12:00';

    if (isFutureDateKey(safeDate, now)) {
      onBlockedFutureDate();
      return;
    }

    if (!trimmedTitle) {
      onValidationError(DESCRIPTION_REQUIRED_MESSAGE);
      return;
    }

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return;
    }

    onUpdateTransaction({
      ...originalTx,
      title: trimmedTitle,
      amount: parsedAmount,
      category: trimmedCategory,
      bucket: draftBucket,
      date: combineDateAndTimeToIso(safeDate, safeTime),
    });
    setEditingId(null);
  }

  const scopeLabel = selectedDate
    ? `on ${selectedDate}`
    : `in ${formatShortMonthYear(selectedMonth)}`;

  return (
    <section
      id="recent-activity"
      aria-label="Recent activity"
      className="rounded-[20px] border border-white/[0.08] bg-[#12151E] p-5 shadow-[0_14px_34px_rgba(0,0,0,0.35)] sm:p-6"
    >
      {/* Header & Filter Pills */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2 className="text-lg font-semibold text-white">Recent Activity</h2>
          <span className="text-sm text-[#8A94A6] tabular-nums">
            {transactions.length} {transactions.length === 1 ? 'entry' : 'entries'} {scopeLabel}
          </span>
          {selectedDate && (
            <button
              type="button"
              onClick={onClearSelectedDate}
              className="rounded-full border border-[#3B82F6]/35 bg-[#1B2A4A] px-2.5 py-0.5 text-xs font-medium text-[#60A5FA] transition hover:bg-[#233760] cursor-pointer"
            >
              Show full month
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {filterTabs.map((tab) => {
              const isActive = activeFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => onChangeFilter(tab.value)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold tabular-nums transition cursor-pointer ${
                    isActive
                      ? 'border border-[#3B82F6]/45 bg-[#1B2A4A] text-[#60A5FA]'
                      : 'border border-transparent text-[#8A94A6] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="ml-1 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onLoadDemoData}
              title="Load ₹60,000 December 2026 sample budget and 5 reference entries"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-transparent px-3 py-1.5 text-xs font-medium text-[#8A94A6] transition hover:border-[#3B82F6]/40 hover:text-white cursor-pointer"
            >
              <Database className="h-3 w-3" />
              <span>Load Demo Data</span>
            </button>
            <button
              type="button"
              onClick={onClearAllData}
              title="Reset monthly income to ₹0 and clear all entries"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-transparent px-3 py-1.5 text-xs font-medium text-[#8A94A6] transition hover:border-[#FB7185]/40 hover:text-[#FB7185] cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              <span>Clear All Data</span>
            </button>
          </div>
        </div>
      </div>

      {/* Activity Rows */}
      <div className="mt-4 divide-y divide-white/[0.06]">
        {filteredTransactions.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#8A94A6]">
            {transactions.length === 0
              ? selectedDate
                ? `No entries logged on ${selectedDate}. Log an entry above or view all entries for ${formatShortMonthYear(selectedMonth)}.`
                : `No entries logged in ${formatShortMonthYear(selectedMonth)} yet. Set your monthly income above and log an expense, or click Load Demo Data.`
              : 'No entries in this category yet. Use the quick logger above to add one.'}
          </div>
        ) : (
          filteredTransactions.map((tx) => {
            const badge = BUCKET_BADGE_STYLE[tx.bucket];
            const isEditing = editingId === tx.id;
            const time24 = getTransactionTime24(tx);

            if (isEditing) {
              return (
                <form
                  key={tx.id}
                  onSubmit={(e) => saveEditing(e, tx)}
                  className="grid grid-cols-1 gap-2.5 py-4 sm:grid-cols-12 sm:items-center"
                >
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    aria-label="Edit title"
                    className="sm:col-span-3 rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-1.5 text-sm text-white outline-none focus:border-[#3B82F6]"
                  />
                  <input
                    type="text"
                    value={draftCategory}
                    onChange={(e) => setDraftCategory(e.target.value)}
                    aria-label="Edit category"
                    className="sm:col-span-2 rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-1.5 text-sm text-white outline-none focus:border-[#3B82F6]"
                  />
                  <input
                    type="date"
                    max={todayKey}
                    value={draftDate}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      if (isFutureDateKey(nextDate, now)) {
                        onBlockedFutureDate();
                        e.currentTarget.value = draftDate;
                        return;
                      }
                      setDraftDate(nextDate);
                    }}
                    aria-label="Edit date"
                    className="sm:col-span-2 rounded-lg border border-white/10 bg-[#0B0D14] px-2 py-1.5 text-xs text-white tabular-nums outline-none focus:border-[#3B82F6] [color-scheme:dark]"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    value={draftTime}
                    onChange={(e) => setDraftTime(e.target.value)}
                    aria-label="Edit 24-hour time"
                    placeholder="16:50"
                    className="sm:col-span-1 rounded-lg border border-white/10 bg-[#0B0D14] px-2 py-1.5 text-center text-xs text-white tabular-nums outline-none focus:border-[#3B82F6]"
                  />
                  <select
                    value={draftBucket}
                    onChange={(e) => setDraftBucket(e.target.value as BucketType)}
                    aria-label="Edit bucket"
                    className="sm:col-span-1 rounded-lg border border-white/10 bg-[#0B0D14] px-2 py-1.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                  >
                    <option value="needs">Needs</option>
                    <option value="wants">Wants</option>
                    <option value="savings">Savings</option>
                  </select>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="19.235"
                    value={draftAmount}
                    onChange={(e) => setDraftAmount(e.target.value)}
                    aria-label="Edit amount"
                    className="sm:col-span-2 rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-1.5 text-right text-sm font-semibold text-white tabular-nums outline-none focus:border-[#3B82F6]"
                  />
                  <div className="flex items-center justify-end gap-1 sm:col-span-1">
                    <button
                      type="submit"
                      aria-label="Save transaction"
                      className="rounded-lg p-1.5 text-[#34D399] transition hover:bg-white/5 cursor-pointer"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelEditing}
                      aria-label="Cancel editing"
                      className="rounded-lg p-1.5 text-[#8A94A6] transition hover:bg-white/5 hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              );
            }

            return (
              <div
                key={tx.id}
                className="group flex flex-col gap-3 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${ICON_CONTAINER_STYLE[tx.bucket]}`}
                  >
                    <TransactionIcon tx={tx} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[15px] font-semibold text-white">{tx.title}</div>
                    <div className="mt-0.5 text-xs text-[#8A94A6] tabular-nums">
                      {formatDisplayDate(tx)}
                      {time24 ? ` • ${time24}` : ''} • {tx.category}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 pl-13 sm:justify-end sm:pl-0">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${badge.classes}`}
                  >
                    {badge.label}
                  </span>

                  <div className="flex items-center gap-2.5">
                    <span
                      className={`min-w-[84px] text-right text-[15px] font-bold tabular-nums ${
                        tx.bucket === 'savings' ? 'text-[#7C8CFF]' : 'text-white'
                      }`}
                    >
                      {formatINR(tx.amount)}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEditing(tx)}
                        aria-label={`Edit ${tx.title}`}
                        className="rounded-lg p-1.5 text-[#6B7280] transition hover:bg-white/5 hover:text-white cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTransaction(tx.id)}
                        aria-label={`Delete ${tx.title}`}
                        className="rounded-lg p-1.5 text-[#6B7280] transition hover:bg-[#351722] hover:text-[#FB7185] opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
