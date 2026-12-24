import { Calendar, Clock } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNow } from '../hooks/useNow.ts';
import type { BucketType, SplitRule, Transaction } from '../types/budget.ts';
import { parseAmountInput } from '../utils/budgetEngine.ts';
import {
  combineDateAndTimeToIso,
  getLocalDateKey,
  getLocalTime24,
  getMonthYearKey,
  isFutureDateKey,
  isValidTime24,
} from '../utils/dateUtils.ts';

const DESCRIPTION_REQUIRED_MESSAGE =
  'Please enter a description or place before adding an entry.';

interface QuickExpenseLoggerProps {
  splitRule: SplitRule;
  selectedMonth: string;
  selectedDate: string | null;
  onAddTransaction: (tx: Omit<Transaction, 'id'>) => void;
  onBlockedFutureDate: () => void;
  onEntryLogged: (message: string) => void;
  onValidationError: (message: string) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

const BUCKET_OPTIONS: readonly {
  value: BucketType;
  label: string;
  activeClasses: string;
}[] = [
  {
    value: 'needs',
    label: 'Need',
    activeClasses:
      'border-[#FB7185]/45 bg-[#351722] text-[#FB7185] shadow-[inset_0_0_12px_rgba(244,63,94,0.16)]',
  },
  {
    value: 'wants',
    label: 'Want',
    activeClasses:
      'border-[#34D399]/45 bg-[#0D2E27] text-[#34D399] shadow-[inset_0_0_12px_rgba(16,185,129,0.16)]',
  },
  {
    value: 'savings',
    label: 'Savings',
    activeClasses:
      'border-[#818CF8]/45 bg-[#1D2242] text-[#818CF8] shadow-[inset_0_0_12px_rgba(99,102,241,0.16)]',
  },
];

const BUCKET_CONFIRMATION_LABEL: Record<BucketType, string> = {
  needs: 'Needs',
  wants: 'Wants',
  savings: 'Savings & Investments',
};

const confirmationAmountFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 3,
});

function formatConfirmationAmount(value: number): string {
  return `${confirmationAmountFormatter.format(value)}₹`;
}

function inferCategory(title: string, bucket: BucketType): string {
  const lower = title.toLowerCase();

  if (bucket === 'savings') {
    if (/(sip|nifty|index|mutual|etf|stock)/.test(lower)) return 'Auto-Invest';
    if (/(fd|deposit|emergency|ppf|nps)/.test(lower)) return 'Reserve';
    return 'Investment';
  }

  if (bucket === 'needs') {
    if (/(rent|housing|electricity|water|wifi|internet|bill|emi)/.test(lower)) {
      return 'Fixed Essential';
    }
    if (/(grocer|d-mart|dmart|milk|commute|fuel|metro|med|pharmacy)/.test(lower)) {
      return 'Household';
    }
    return 'Essential';
  }

  if (/(dinner|coffee|cafe|lunch|restaurant|swiggy|zomato|food|brunch)/.test(lower)) {
    return 'Dining Out';
  }
  if (/(movie|netflix|spotify|streaming|sneaker|shop|travel|trip|concert)/.test(lower)) {
    return 'Lifestyle';
  }
  return 'Discretionary';
}

function formatTimeDraft(raw: string): string {
  const digitsAndColon = raw.replace(/[^0-9:]/g, '');
  if (/^\d{4}$/.test(digitsAndColon)) {
    return `${digitsAndColon.slice(0, 2)}:${digitsAndColon.slice(2)}`;
  }
  return digitsAndColon.slice(0, 5);
}

export function QuickExpenseLogger({
  splitRule,
  selectedMonth,
  selectedDate,
  onAddTransaction,
  onBlockedFutureDate,
  onEntryLogged,
  onValidationError,
  onDirtyChange,
}: QuickExpenseLoggerProps) {
  const [amountInput, setAmountInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [bucket, setBucket] = useState<BucketType>('needs');
  const [customDate, setCustomDate] = useState<string | null>(null);
  const [customTime, setCustomTime] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  const isDirty =
    amountInput.trim().length > 0 ||
    titleInput.trim().length > 0 ||
    customDate !== null ||
    customTime !== null;

  // Report dirtiness to parent so mode switching can confirm before discarding.
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const now = useNow();
  const todayKey = getLocalDateKey(now);
  const isViewingCurrentMonth = selectedMonth === getMonthYearKey(now);
  const monthMinDate = `${selectedMonth}-01`;

  const defaultDate =
    selectedDate && selectedDate.startsWith(selectedMonth)
      ? selectedDate
      : isViewingCurrentMonth
        ? getLocalDateKey()
        : monthMinDate;

  const defaultTime = isViewingCurrentMonth ? getLocalTime24() : '12:00';

  const effectiveDate =
    customDate && customDate.startsWith(selectedMonth) ? customDate : defaultDate;
  const effectiveTime = customTime ?? defaultTime;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const parsedAmount = parseAmountInput(amountInput);
    const trimmedTitle = titleInput.trim();
    const trimmedTime = effectiveTime.trim();

    if (isFutureDateKey(effectiveDate, now)) {
      onBlockedFutureDate();
      return;
    }

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage('Enter a valid amount greater than ₹0.');
      amountRef.current?.focus();
      return;
    }

    if (!trimmedTitle) {
      onValidationError(DESCRIPTION_REQUIRED_MESSAGE);
      return;
    }

    if (!effectiveDate.startsWith(selectedMonth)) {
      setErrorMessage(`Please pick a date inside ${selectedMonth}.`);
      return;
    }

    if (!isValidTime24(trimmedTime)) {
      setErrorMessage('Enter a valid 24-hour time in HH:MM format (00:00 – 23:59).');
      return;
    }

    const category = inferCategory(trimmedTitle, bucket);
    onAddTransaction({
      title: trimmedTitle,
      amount: parsedAmount,
      bucket,
      category,
      date: combineDateAndTimeToIso(effectiveDate, trimmedTime),
    });

    onEntryLogged(
      `Entered ${formatConfirmationAmount(parsedAmount)} in ${trimmedTitle} on ${BUCKET_CONFIRMATION_LABEL[bucket]}.`,
    );

    setAmountInput('');
    setTitleInput('');
    setCustomDate(null);
    setCustomTime(null);
    setErrorMessage(null);
    amountRef.current?.focus();
  }

  return (
    <section
      aria-label="Quick expense logger"
      className="rounded-[20px] border border-white/[0.08] bg-[#12151E] p-5 shadow-[0_14px_34px_rgba(0,0,0,0.35)] sm:p-6"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-white">Log Expense or Allocation</h2>
          <p className="mt-0.5 text-xs text-[#8A94A6] tabular-nums">
            Updates your {splitRule.needs}/{splitRule.wants}/{splitRule.savings} limits live
          </p>
        </div>

        <span className="self-start rounded-full border border-white/[0.08] bg-[#171B26] px-3 py-1 text-xs text-[#8A94A6] sm:self-auto">
          ↵ Press Enter to add
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          {/* Amount input */}
          <div className="flex items-center rounded-xl border border-white/[0.08] bg-[#0B0D14] px-3.5 py-2.5 focus-within:border-[#3B82F6]/60 lg:w-40">
            <span className="mr-2 text-sm font-medium text-[#6B7280]">₹</span>
            <input
              ref={amountRef}
              type="text"
              inputMode="decimal"
              placeholder="450"
              aria-label="Amount in rupees"
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              className="w-full bg-transparent text-sm font-semibold text-white tabular-nums placeholder:text-[#4B5563] outline-none"
            />
          </div>

          {/* Description input */}
          <input
            type="text"
            placeholder="Description / place"
            aria-label="Expense or allocation description"
            value={titleInput}
            onChange={(e) => {
              setTitleInput(e.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
            className="flex-1 rounded-xl border border-white/[0.08] bg-[#0B0D14] px-4 py-2.5 text-sm text-white placeholder:text-[#6B7280] outline-none focus:border-[#3B82F6]/60"
          />

          {/* Bucket segmented selector */}
          <div
            role="group"
            aria-label="Budget bucket"
            className="flex items-center rounded-full border border-white/[0.08] bg-[#0B0D14] p-1"
          >
            {BUCKET_OPTIONS.map((option) => {
              const isSelected = bucket === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setBucket(option.value)}
                  className={`flex-1 rounded-full border px-4 py-1.5 text-xs font-semibold transition sm:flex-initial cursor-pointer ${
                    isSelected
                      ? option.activeClasses
                      : 'border-transparent text-[#8A94A6] hover:text-white'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {/* Submit button */}
          <button
            type="submit"
            className="shrink-0 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(37,99,235,0.45)] transition hover:bg-[#1D4ED8] active:scale-[0.99] cursor-pointer"
          >
            + Add Entry
          </button>
        </div>

        {/* Custom Date & 24-Hour Time Picker Row */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0B0D14] px-3 py-1.5 text-[#9CA3AF] focus-within:border-[#3B82F6]/60">
            <Calendar className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span className="text-[11px] font-medium text-[#8A94A6]">Date</span>
            <input
              type="date"
              min={monthMinDate}
              max={todayKey}
              aria-label="Transaction date"
              value={effectiveDate}
              onChange={(e) => {
                const nextDate = e.target.value;
                if (isFutureDateKey(nextDate, now)) {
                  onBlockedFutureDate();
                  e.currentTarget.value = effectiveDate;
                  return;
                }
                setCustomDate(nextDate);
                if (errorMessage) setErrorMessage(null);
              }}
              className="bg-transparent text-xs font-semibold text-white tabular-nums outline-none [color-scheme:dark]"
            />
          </label>

          <label className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0B0D14] px-3 py-1.5 text-[#9CA3AF] focus-within:border-[#3B82F6]/60">
            <Clock className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span className="text-[11px] font-medium text-[#8A94A6]">Time (24h)</span>
            <input
              type="text"
              inputMode="numeric"
              maxLength={5}
              placeholder="16:50"
              aria-label="Transaction 24-hour time"
              value={effectiveTime}
              onChange={(e) => {
                setCustomTime(formatTimeDraft(e.target.value));
                if (errorMessage) setErrorMessage(null);
              }}
              className="w-14 bg-transparent text-center text-xs font-semibold text-white tabular-nums placeholder:text-[#4B5563] outline-none"
            />
          </label>
        </div>
      </form>

      {errorMessage && (
        <p role="alert" className="mt-2.5 text-xs font-medium text-[#FB7185]">
          {errorMessage}
        </p>
      )}
    </section>
  );
}
