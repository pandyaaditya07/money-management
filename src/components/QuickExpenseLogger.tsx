import { useRef, useState, type FormEvent } from 'react';
import type { BucketType, SplitRule, Transaction } from '../types/budget.ts';

interface QuickExpenseLoggerProps {
  splitRule: SplitRule;
  onAddTransaction: (tx: Omit<Transaction, 'id'>) => void;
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

function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function QuickExpenseLogger({ splitRule, onAddTransaction }: QuickExpenseLoggerProps) {
  const [amountInput, setAmountInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [bucket, setBucket] = useState<BucketType>('needs');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const parsedAmount = Math.round(Number(amountInput));
    const trimmedTitle = titleInput.trim();

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage('Enter a valid amount greater than ₹0.');
      amountRef.current?.focus();
      return;
    }

    if (!trimmedTitle) {
      setErrorMessage('Enter a short description for this entry.');
      return;
    }

    onAddTransaction({
      title: trimmedTitle,
      amount: parsedAmount,
      bucket,
      category: inferCategory(trimmedTitle, bucket),
      date: getTodayIsoDate(),
    });

    setAmountInput('');
    setTitleInput('');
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

      <form
        onSubmit={handleSubmit}
        className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center"
      >
        {/* Amount input */}
        <div className="flex items-center rounded-xl border border-white/[0.08] bg-[#0B0D14] px-3.5 py-2.5 focus-within:border-[#3B82F6]/60 lg:w-40">
          <span className="mr-2 text-sm font-medium text-[#6B7280]">₹</span>
          <input
            ref={amountRef}
            type="number"
            min={1}
            step={1}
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
          placeholder="D-Mart Weekly Groceries"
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
      </form>

      {errorMessage && (
        <p role="alert" className="mt-2.5 text-xs font-medium text-[#FB7185]">
          {errorMessage}
        </p>
      )}
    </section>
  );
}
