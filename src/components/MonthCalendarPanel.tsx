import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useNow } from '../hooks/useNow.ts';
import type { Transaction } from '../types/budget.ts';
import { formatINR } from '../utils/budgetEngine.ts';
import {
  formatShortMonthYear,
  getDaysInMonth,
  getFirstWeekdayOfMonth,
  getLocalDateKey,
  getMonthYearKey,
  getTransactionDateKey,
  getYearOptions,
  isFutureDateKey,
  isFutureMonthKey,
  MIN_SELECTABLE_YEAR,
  MONTHS_FULL,
  parseMonthYearKey,
  shiftMonthYear,
} from '../utils/dateUtils.ts';

interface MonthCalendarPanelProps {
  selectedMonth: string;
  selectedDate: string | null;
  monthTransactions: readonly Transaction[];
  onSelectMonth: (monthYear: string) => void;
  onSelectDate: (dateKey: string | null) => void;
  onBlockedFutureDate: () => void;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

export function MonthCalendarPanel({
  selectedMonth,
  selectedDate,
  monthTransactions,
  onSelectMonth,
  onSelectDate,
  onBlockedFutureDate,
}: MonthCalendarPanelProps) {
  const now = useNow();
  const { year, monthIndex } = parseMonthYearKey(selectedMonth);
  const daysInMonth = getDaysInMonth(selectedMonth);
  const firstWeekday = getFirstWeekdayOfMonth(selectedMonth);
  const todayKey = getLocalDateKey(now);
  const currentMonthKey = getMonthYearKey(now);
  const currentYear = now.getFullYear();
  const currentMonthIndex = now.getMonth();
  const yearOptions = getYearOptions(MIN_SELECTABLE_YEAR, now);
  const nextMonthKey = shiftMonthYear(selectedMonth, 1);
  const isNextMonthLocked = isFutureMonthKey(nextMonthKey, now);

  const dailyStats = new Map<string, { count: number; total: number }>();
  for (const tx of monthTransactions) {
    const dateKey = getTransactionDateKey(tx);
    const existing = dailyStats.get(dateKey);
    if (existing) {
      existing.count += 1;
      existing.total += tx.amount;
    } else {
      dailyStats.set(dateKey, { count: 1, total: tx.amount });
    }
  }

  const selectedDayStats = selectedDate ? dailyStats.get(selectedDate) : null;

  function handleMonthSelect(newMonthIndex: number) {
    const padded = String(newMonthIndex + 1).padStart(2, '0');
    const targetMonth = `${year}-${padded}`;
    if (isFutureMonthKey(targetMonth, now)) {
      onBlockedFutureDate();
      return;
    }
    onSelectMonth(targetMonth);
  }

  function handleYearSelect(newYear: number) {
    const safeMonthIndex =
      newYear === currentYear && monthIndex > currentMonthIndex ? currentMonthIndex : monthIndex;
    const padded = String(safeMonthIndex + 1).padStart(2, '0');
    const targetMonth = `${newYear}-${padded}`;
    if (isFutureMonthKey(targetMonth, now)) {
      onBlockedFutureDate();
      return;
    }
    onSelectMonth(targetMonth);
  }

  function handlePreviousMonth() {
    onSelectMonth(shiftMonthYear(selectedMonth, -1));
  }

  function handleNextMonth() {
    if (isNextMonthLocked) {
      onBlockedFutureDate();
      return;
    }
    onSelectMonth(nextMonthKey);
  }

  const leadingBlanks = Array.from({ length: firstWeekday }, (_, idx) => idx);
  const dayNumbers = Array.from({ length: daysInMonth }, (_, idx) => idx + 1);

  return (
    <section
      aria-label="Month selector and interactive calendar"
      className="rounded-[20px] border border-white/[0.08] bg-[#12151E] p-5 shadow-[0_14px_34px_rgba(0,0,0,0.35)] sm:p-6"
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        {/* Left: Month/Year Controls & Day Drilldown Status */}
        <div className="space-y-4 lg:max-w-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#3B82F6]/30 bg-[#142038] text-[#60A5FA]">
              <CalendarDays className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Monthly Calendar & Rollover</h2>
              <p className="text-xs text-[#8A94A6]">
                Switch months or click a highlighted date to inspect entries
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePreviousMonth}
              aria-label="Previous month"
              className="rounded-xl border border-white/[0.08] bg-[#0B0D14] p-2 text-[#9CA3AF] transition hover:border-white/20 hover:text-white cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <select
              aria-label="Select month"
              value={monthIndex}
              onChange={(e) => handleMonthSelect(Number(e.target.value))}
              className="rounded-xl border border-white/[0.08] bg-[#0B0D14] px-3 py-2 text-sm font-medium text-white outline-none focus:border-[#3B82F6]"
            >
              {MONTHS_FULL.map((label, idx) => {
                const isLocked = year === currentYear && idx > currentMonthIndex;
                return (
                  <option
                    key={label}
                    value={idx}
                    className={isLocked ? 'text-white/30' : 'text-white'}
                    style={isLocked ? { color: 'rgba(255, 255, 255, 0.3)' } : undefined}
                  >
                    {label}
                  </option>
                );
              })}
            </select>

            <select
              aria-label="Select year"
              value={year}
              onChange={(e) => handleYearSelect(Number(e.target.value))}
              className="rounded-xl border border-white/[0.08] bg-[#0B0D14] px-3 py-2 text-sm font-medium text-white tabular-nums outline-none focus:border-[#3B82F6]"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className={`rounded-xl border border-white/[0.08] bg-[#0B0D14] p-2 transition ${
                isNextMonthLocked
                  ? 'text-white/30 hover:border-white/10'
                  : 'text-[#9CA3AF] hover:border-white/20 hover:text-white'
              } cursor-pointer`}
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {(selectedMonth !== currentMonthKey || selectedDate !== null) && (
              <button
                type="button"
                onClick={() => {
                  onSelectMonth(currentMonthKey);
                  onSelectDate(null);
                }}
                className="rounded-xl border border-[#3B82F6]/30 bg-[#142038] px-3 py-2 text-xs font-semibold text-[#60A5FA] transition hover:bg-[#1B2A4A] cursor-pointer"
              >
                Current Month
              </button>
            )}
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-[#0B0D14]/80 p-3.5 text-xs">
            {selectedDate ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5 tabular-nums">
                  <div className="font-semibold text-white">Inspecting {selectedDate}</div>
                  <div className="text-[#8A94A6]">
                    {selectedDayStats
                      ? `${selectedDayStats.count} ${
                          selectedDayStats.count === 1 ? 'entry' : 'entries'
                        } • ${formatINR(selectedDayStats.total)}`
                      : 'No transactions logged on this date'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectDate(null)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#3B82F6]/35 bg-[#1B2A4A] px-3 py-1 text-xs font-semibold text-[#60A5FA] transition hover:bg-[#233760] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  <span>View all {formatShortMonthYear(selectedMonth)}</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 tabular-nums">
                <span className="text-[#8A94A6]">
                  Showing all entries for{' '}
                  <span className="font-semibold text-white">
                    {formatShortMonthYear(selectedMonth)}
                  </span>
                </span>
                <span className="rounded-full bg-[#171B26] px-2.5 py-0.5 font-semibold text-[#CBD5E1]">
                  {dailyStats.size} active {dailyStats.size === 1 ? 'day' : 'days'}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Compact Monthly Calendar Grid */}
        <div className="w-full rounded-2xl border border-white/[0.06] bg-[#0B0D14]/90 p-3.5 lg:max-w-[380px]">
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[#6B7280]">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-1">
                {day}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1">
            {leadingBlanks.map((blank) => (
              <div key={`blank-${blank}`} className="h-9" />
            ))}

            {dayNumbers.map((dayNum) => {
              const dayStr = String(dayNum).padStart(2, '0');
              const dateKey = `${selectedMonth}-${dayStr}`;
              const stats = dailyStats.get(dateKey);
              const hasEntries = Boolean(stats && stats.count > 0);
              const isSelected = selectedDate === dateKey;
              const isToday = todayKey === dateKey;
              const isFuture = isFutureDateKey(dateKey, now);

              let buttonClasses =
                'relative flex h-9 flex-col items-center justify-center rounded-xl border text-xs font-medium tabular-nums transition ';

              if (isFuture) {
                buttonClasses +=
                  'border-transparent text-white/30 cursor-not-allowed hover:border-white/10 hover:bg-white/[0.03]';
              } else if (isSelected) {
                buttonClasses +=
                  'border-[#60A5FA] bg-[#2563EB] text-white font-semibold shadow-[0_0_16px_rgba(37,99,235,0.45)] cursor-pointer';
              } else if (hasEntries) {
                buttonClasses +=
                  'border-[#3B82F6]/35 bg-[#142038]/85 text-white hover:border-[#60A5FA]/60 hover:bg-[#1B2A4A] cursor-pointer';
              } else if (isToday) {
                buttonClasses +=
                  'border-white/25 bg-[#151926] text-white hover:border-white/40 cursor-pointer';
              } else {
                buttonClasses +=
                  'border-transparent text-[#8A94A6] hover:border-white/10 hover:bg-white/5 hover:text-white cursor-pointer';
              }

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => {
                    if (isFuture) {
                      onBlockedFutureDate();
                      return;
                    }
                    onSelectDate(isSelected ? null : dateKey);
                  }}
                  title={
                    isFuture
                      ? `${dateKey}: future dates are locked`
                      : stats
                        ? `${dateKey}: ${stats.count} ${stats.count === 1 ? 'entry' : 'entries'} (${formatINR(stats.total)})`
                        : dateKey
                  }
                  aria-pressed={isFuture ? false : isSelected}
                  aria-disabled={isFuture}
                  className={buttonClasses}
                >
                  <span>{dayNum}</span>
                  {hasEntries && !isFuture && (
                    <span
                      className={`mt-0.5 h-1 w-1 rounded-full ${
                        isSelected ? 'bg-white' : 'bg-[#60A5FA]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
