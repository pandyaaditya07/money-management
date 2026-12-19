import {
  DEFAULT_SPLIT_RULE,
  type BudgetBreakdown,
  type BudgetState,
  type BucketSummary,
  type BucketTargets,
  type BucketType,
  type MonthlyBudgetConfig,
  type MonthlyIncome,
  type MultiMonthBudgetState,
  type OverspendAlert,
  type OverspendDriver,
  type SplitRule,
  type Transaction,
} from '../types/budget.ts';
import { getMonthYearKey } from './dateUtils.ts';

/**
 * localStorage keys used to persist guest budgets (v3 multi-month, v2 legacy single-month).
 */
export const BUDGET_STORAGE_KEY = 'money_management_budget_state_v2';
export const BUDGET_MULTI_MONTH_STORAGE_KEY = 'money_management_budget_state_v3';

/**
 * Default zero-state monthly income (₹0) for newly registered or first-time users.
 */
export const DEFAULT_MONTHLY_INCOME: Readonly<MonthlyIncome> = {
  amount: 0,
  currency: 'INR',
};

/**
 * Demo monthly income value (₹60,000) loaded on demand via "Load Demo Data".
 */
export const DEMO_MONTHLY_INCOME: Readonly<MonthlyIncome> = {
  amount: 60000,
  currency: 'INR',
};

/**
 * 5 sample demo transactions matching the reference UI screens.
 */
export const DEMO_TRANSACTIONS: readonly Readonly<Transaction>[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    title: 'Housing, Rent & Electricity',
    amount: 21500,
    bucket: 'needs',
    category: 'Fixed Essential',
    date: '2026-12-01T09:15:00',
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    title: 'Nifty 50 Index SIP & Emergency FD',
    amount: 17000,
    bucket: 'savings',
    category: 'Auto-Invest',
    date: '2026-12-02T10:30:00',
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    title: 'Groceries, Milk & Daily Commute',
    amount: 12000,
    bucket: 'needs',
    category: 'Household',
    date: '2026-12-03T18:45:00',
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    title: 'Weekend Dinner & Specialty Coffee',
    amount: 4200,
    bucket: 'wants',
    category: 'Dining Out',
    date: '2026-12-03T21:10:00',
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    title: 'Sneakers & Streaming Subscriptions',
    amount: 5300,
    bucket: 'wants',
    category: 'Lifestyle',
    date: '2026-12-04T15:20:00',
  },
];

const BUCKET_LABELS: Record<BucketType, string> = {
  needs: 'Needs',
  wants: 'Wants',
  savings: 'Savings & Investments',
};

const inrFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 3,
});

/**
 * Formats a numeric rupee amount using Indian numbering separators while
 * preserving up to three decimal places (e.g., `₹33,500`, `₹19.235`).
 */
export function formatINR(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const sign = safeAmount < 0 ? '-' : '';
  return `${sign}₹${inrFormatter.format(Math.abs(safeAmount))}`;
}

/**
 * Strips currency symbols, grouping commas, and whitespace from a raw amount
 * entry so only the numeric value remains.
 */
export function sanitizeAmountInput(raw: string): string {
  return raw
    .replace(/(₹|rs\.?|inr|\/-)/gi, '')
    .replace(/,/g, '')
    .replace(/\s+/g, '')
    .trim();
}

/**
 * Parses a raw rupee amount entry (optionally containing symbols or commas)
 * into a finite number. Returns `NaN` for invalid input.
 */
export function parseAmountInput(raw: string): number {
  return Number(sanitizeAmountInput(raw));
}

/**
 * Normalizes either a `MonthlyIncome` object or raw numeric amount into a non-negative rupee figure.
 */
function resolveIncomeAmount(monthlyIncome: MonthlyIncome | number): number {
  const raw = typeof monthlyIncome === 'number' ? monthlyIncome : monthlyIncome.amount;
  if (!Number.isFinite(raw) || raw < 0) {
    return 0;
  }
  return raw;
}

/**
 * Normalizes a transaction or budget amount into a finite, non-negative number.
 */
function sanitizeNonNegative(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return value;
}

/**
 * Calculates the target rupee ceilings (`needsTarget`, `wantsTarget`, `savingsTarget`)
 * from `monthlyIncome` and `splitRule`.
 */
export function calculateBucketTargets(
  monthlyIncome: MonthlyIncome | number,
  splitRule: SplitRule = DEFAULT_SPLIT_RULE,
): BucketTargets {
  const income = resolveIncomeAmount(monthlyIncome);

  return {
    needsTarget: Math.round((income * sanitizeNonNegative(splitRule.needs)) / 100),
    wantsTarget: Math.round((income * sanitizeNonNegative(splitRule.wants)) / 100),
    savingsTarget: Math.round((income * sanitizeNonNegative(splitRule.savings)) / 100),
  };
}

/**
 * Computes actual spent/allocated amount, `remaining` (`target - actual`),
 * and `percentUsed` for a single budget bucket.
 */
export function calculateBucketSummary(
  bucket: BucketType,
  target: number,
  transactions: readonly Transaction[],
): BucketSummary {
  const safeTarget = sanitizeNonNegative(target);
  const actual = transactions.reduce((sum, tx) => {
    if (tx.bucket !== bucket) {
      return sum;
    }
    return sum + sanitizeNonNegative(tx.amount);
  }, 0);

  const remaining = safeTarget - actual;
  const percentUsed =
    safeTarget > 0 ? Math.round((actual / safeTarget) * 100) : actual > 0 ? 100 : 0;
  const overage = Math.max(0, actual - safeTarget);

  return {
    bucket,
    target: safeTarget,
    actual,
    remaining,
    percentUsed,
    isOverBudget: actual > safeTarget,
    overage,
  };
}

/**
 * Computes target ceilings and actual usage summaries across all three buckets
 * (`needs`, `wants`, `savings`).
 */
export function calculateAllBucketSummaries(
  monthlyIncome: MonthlyIncome | number,
  splitRule: SplitRule = DEFAULT_SPLIT_RULE,
  transactions: readonly Transaction[],
): BudgetBreakdown {
  const targets = calculateBucketTargets(monthlyIncome, splitRule);

  return {
    needs: calculateBucketSummary('needs', targets.needsTarget, transactions),
    wants: calculateBucketSummary('wants', targets.wantsTarget, transactions),
    savings: calculateBucketSummary('savings', targets.savingsTarget, transactions),
  };
}

/**
 * Calculates overall Available Balance strictly as:
 * `Monthly Income - (Needs Spent + Wants Spent + Savings & Investments Allocated)`.
 */
export function calculateAvailableBalance(
  monthlyIncome: MonthlyIncome | number,
  transactions: readonly Transaction[],
): number {
  const income = resolveIncomeAmount(monthlyIncome);
  const totalOutflow = transactions.reduce(
    (sum, tx) => sum + sanitizeNonNegative(tx.amount),
    0,
  );
  return income - totalOutflow;
}

/**
 * Finds the single largest transaction within `scope` (`'all'` or a specific bucket)
 * and calculates its percentage share of `actualSpend`.
 */
function findPrimaryDriver(
  scope: BucketType | 'all',
  actualSpend: number,
  transactions: readonly Transaction[],
): OverspendDriver | null {
  if (actualSpend <= 0) {
    return null;
  }

  let topTransaction: Transaction | null = null;

  for (const tx of transactions) {
    if (scope !== 'all' && tx.bucket !== scope) {
      continue;
    }
    const txAmount = sanitizeNonNegative(tx.amount);
    if (txAmount <= 0) {
      continue;
    }
    if (!topTransaction || txAmount > sanitizeNonNegative(topTransaction.amount)) {
      topTransaction = tx;
    }
  }

  if (!topTransaction) {
    return null;
  }

  const topAmount = sanitizeNonNegative(topTransaction.amount);
  const sharePercent = Math.round((topAmount / actualSpend) * 100);

  return {
    transactionId: topTransaction.id,
    title: topTransaction.title,
    category: topTransaction.category,
    amount: topAmount,
    sharePercent,
  };
}

/**
 * Generates plain-English rebalance guidance tailored to whichever bucket exceeded
 * its ceiling and whether sibling buckets have room to absorb the overage.
 */
function buildRebalanceGuidance(
  bucket: BucketType,
  overage: number,
  breakdown: BudgetBreakdown,
  splitRule: SplitRule,
): { headline: string; suggestion: string } {
  const bucketLabel = BUCKET_LABELS[bucket];
  const headline = `Trim ${formatINR(overage)} from ${bucket === 'savings' ? 'Savings' : bucketLabel}`;
  const savingsTargetFormatted = formatINR(breakdown.savings.target);

  if (bucket === 'needs') {
    const wantsActual = breakdown.wants.actual;
    if (wantsActual >= overage) {
      const cappedWants = wantsActual - overage;
      return {
        headline,
        suggestion: `Or cap Wants at ${formatINR(cappedWants)} instead of ${formatINR(wantsActual)} to protect your ${savingsTargetFormatted} savings target.`,
      };
    }

    if (wantsActual > 0) {
      const remainingShortfall = overage - wantsActual;
      return {
        headline,
        suggestion: `Even pausing all ${formatINR(wantsActual)} of Wants leaves ${formatINR(remainingShortfall)} overage—reduce recurring bills or adjust your ${splitRule.needs}/${splitRule.wants}/${splitRule.savings} split.`,
      };
    }

    return {
      headline,
      suggestion: `Wants spending is ${formatINR(0)}, so trim non-essential Needs or adjust your ${savingsTargetFormatted} savings target by ${formatINR(overage)}.`,
    };
  }

  if (bucket === 'wants') {
    const needsRemaining = breakdown.needs.remaining;
    if (needsRemaining >= overage) {
      return {
        headline,
        suggestion: `Pause discretionary spending by ${formatINR(overage)} to stay on plan, or offset from your ${formatINR(needsRemaining)} unused Needs buffer while protecting ${savingsTargetFormatted} in savings.`,
      };
    }

    return {
      headline,
      suggestion: `Pause non-essential dining and lifestyle spending by ${formatINR(overage)} this month to protect your ${savingsTargetFormatted} savings target.`,
    };
  }

  // Bucket === 'savings'
  return {
    headline: `Shift ${formatINR(overage)} back from Savings`,
    suggestion: `Over-allocating to Savings by ${formatINR(overage)} reduces liquid cash flow for Needs and Wants—shift ${formatINR(overage)} back to spending reserves or adjust your ${splitRule.needs}/${splitRule.wants}/${splitRule.savings} split rule.`,
  };
}

/**
 * Builds the concise status line summarizing sibling buckets and overall progress.
 */
function buildStatusNote(
  alertBucket: BucketType,
  breakdown: BudgetBreakdown,
  splitRule: SplitRule,
): string {
  if (alertBucket === 'savings') {
    const needs = breakdown.needs;
    const wants = breakdown.wants;
    const needsState = needs.isOverBudget
      ? `Needs is over by ${formatINR(needs.overage)} (${formatINR(needs.actual)} / ${formatINR(needs.target)})`
      : `Needs is within limit (${formatINR(needs.actual)} / ${formatINR(needs.target)})`;
    const wantsState = wants.isOverBudget
      ? `Wants is over by ${formatINR(wants.overage)} (${formatINR(wants.actual)} / ${formatINR(wants.target)}).`
      : `Wants is within limit (${formatINR(wants.actual)} / ${formatINR(wants.target)}).`;
    return `${needsState} • ${wantsState}`;
  }

  const siblingBucket: Extract<BucketType, 'needs' | 'wants'> =
    alertBucket === 'needs' ? 'wants' : 'needs';
  const sibling = breakdown[siblingBucket];
  const siblingLabel = BUCKET_LABELS[siblingBucket];

  const siblingStatus = sibling.isOverBudget
    ? `${siblingLabel} is also over limit by ${formatINR(sibling.overage)} (${formatINR(sibling.actual)} / ${formatINR(sibling.target)})`
    : `${siblingLabel} is currently within limit (${formatINR(sibling.actual)} / ${formatINR(sibling.target)})`;

  const savings = breakdown.savings;
  let savingsStatus: string;
  if (savings.remaining > 0) {
    savingsStatus = `Savings is ${formatINR(savings.remaining)} below ${splitRule.savings}% target.`;
  } else if (savings.remaining === 0) {
    savingsStatus = `Savings is right on your ${splitRule.savings}% target.`;
  } else {
    savingsStatus = `Savings is ${formatINR(savings.overage)} over your ${splitRule.savings}% target.`;
  }

  return `${siblingStatus} • ${savingsStatus}`;
}

/**
 * Builds rebalance guidance when combined outflow across all buckets exceeds `monthlyIncome`.
 */
function buildTotalIncomeRebalanceGuidance(
  income: number,
  overage: number,
  breakdown: BudgetBreakdown,
): { headline: string; suggestion: string } {
  const headline = `Trim ${formatINR(overage)} from Wants or Savings`;
  const wantsActual = breakdown.wants.actual;
  const savingsActual = breakdown.savings.actual;
  const incomeFormatted = formatINR(income);

  if (wantsActual >= overage) {
    const cappedWants = wantsActual - overage;
    return {
      headline,
      suggestion: `Trim ${formatINR(overage)} from Wants (capping Wants at ${formatINR(cappedWants)} instead of ${formatINR(wantsActual)}) so total outflow stays within your ${incomeFormatted} monthly income.`,
    };
  }

  if (wantsActual > 0 && wantsActual + savingsActual >= overage) {
    const savingsTrim = overage - wantsActual;
    const cappedSavings = savingsActual - savingsTrim;
    return {
      headline,
      suggestion: `Pause ${formatINR(wantsActual)} in Wants and trim ${formatINR(savingsTrim)} from Savings (to ${formatINR(cappedSavings)}) so total outflow stays within ${incomeFormatted}.`,
    };
  }

  if (savingsActual >= overage) {
    const cappedSavings = savingsActual - overage;
    return {
      headline,
      suggestion: `Trim ${formatINR(overage)} from Savings allocations (to ${formatINR(cappedSavings)}) or reduce fixed Needs so total outflow stays within ${incomeFormatted}.`,
    };
  }

  const discretionaryTotal = wantsActual + savingsActual;
  const remainingNeedsTrim = overage - discretionaryTotal;

  if (discretionaryTotal > 0) {
    return {
      headline,
      suggestion: `Even cutting all ${formatINR(wantsActual)} of Wants and ${formatINR(savingsActual)} of Savings leaves ${formatINR(remainingNeedsTrim)} overage—reduce Needs by ${formatINR(remainingNeedsTrim)} to stay within ${incomeFormatted}.`,
    };
  }

  return {
    headline: `Trim ${formatINR(overage)} from Needs`,
    suggestion: `Reduce Needs spending by ${formatINR(overage)} to bring total outflow within your ${incomeFormatted} monthly income.`,
  };
}

/**
 * Generates overspend diagnosis alerts whenever Needs or Wants exceeds its target
 * ceiling, or whenever total combined outflow across all buckets
 * (`needsActual + wantsActual + savingsActual`) exceeds `monthlyIncome`.
 * Extra Savings & Investments allocations are surfaced as a positive banner instead
 * of an overspend alert.
 */
export function generateOverspendAlerts(
  monthlyIncome: MonthlyIncome | number,
  splitRule: SplitRule = DEFAULT_SPLIT_RULE,
  transactions: readonly Transaction[],
): OverspendAlert[] {
  const income = resolveIncomeAmount(monthlyIncome);
  const breakdown = calculateAllBucketSummaries(income, splitRule, transactions);
  const monitoredBuckets: readonly BucketType[] = ['needs', 'wants'];
  const alerts: OverspendAlert[] = [];

  const totalAllocated =
    breakdown.needs.actual + breakdown.wants.actual + breakdown.savings.actual;

  if (totalAllocated > income) {
    const totalOverage = totalAllocated - income;
    const primaryDriver = findPrimaryDriver('all', totalAllocated, transactions);
    const rebalance = buildTotalIncomeRebalanceGuidance(income, totalOverage, breakdown);

    alerts.push({
      bucket: 'total',
      title: 'Monthly Income Exceeded',
      summary: `Your monthly income is ${formatINR(income)}, but combined outflow across all buckets reached ${formatINR(totalAllocated)}.`,
      target: income,
      actual: totalAllocated,
      overage: totalOverage,
      primaryDriver,
      rebalanceHeadline: rebalance.headline,
      rebalanceSuggestion: rebalance.suggestion,
      statusNote: `Needs: ${formatINR(breakdown.needs.actual)} • Wants: ${formatINR(breakdown.wants.actual)} • Savings: ${formatINR(breakdown.savings.actual)}`,
    });
  }

  for (const bucket of monitoredBuckets) {
    const summary = breakdown[bucket];
    if (!summary.isOverBudget) {
      continue;
    }

    const label = BUCKET_LABELS[bucket];
    const splitPercent = splitRule[bucket];
    const primaryDriver = findPrimaryDriver(bucket, summary.actual, transactions);
    const rebalance = buildRebalanceGuidance(bucket, summary.overage, breakdown, splitRule);
    const activityWord = bucket === 'savings' ? 'allocation' : 'spending';

    alerts.push({
      bucket,
      title: `${label} Limit Exceeded`,
      summary: `Your ${splitPercent}% ${label} ceiling is ${formatINR(summary.target)}, but actual ${label} ${activityWord} reached ${formatINR(summary.actual)}.`,
      target: summary.target,
      actual: summary.actual,
      overage: summary.overage,
      primaryDriver,
      rebalanceHeadline: rebalance.headline,
      rebalanceSuggestion: rebalance.suggestion,
      statusNote: buildStatusNote(bucket, breakdown, splitRule),
    });
  }

  return alerts;
}

/**
 * Returns a fresh zero-state budget (`₹0` monthly income, `50 / 20 / 30` rule, and
 * empty transaction list) for first-time or newly registered users.
 */
export function getZeroBudgetState(): BudgetState {
  return {
    monthlyIncome: { ...DEFAULT_MONTHLY_INCOME },
    splitRule: { ...DEFAULT_SPLIT_RULE },
    transactions: [],
  };
}

/**
 * Returns a fresh deep-cloned copy of the ₹60,000 demo dataset (5 sample entries
 * from the reference screens) with unique transaction IDs.
 */
export function getDemoSeedData(): BudgetState {
  return {
    monthlyIncome: { ...DEMO_MONTHLY_INCOME },
    splitRule: { ...DEFAULT_SPLIT_RULE },
    transactions: DEMO_TRANSACTIONS.map((tx) => ({
      ...tx,
      id:
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : tx.id,
    })),
  };
}

/**
 * Alias returning the zero-state default onboarding budget.
 */
export function getDefaultSeedData(): BudgetState {
  return getZeroBudgetState();
}

/**
 * Type guard verifying that parsed JSON conforms to `BudgetState`.
 */
function isValidBudgetState(value: unknown): value is BudgetState {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<BudgetState>;
  const hasValidIncome =
    !!candidate.monthlyIncome &&
    typeof candidate.monthlyIncome === 'object' &&
    typeof candidate.monthlyIncome.amount === 'number' &&
    Number.isFinite(candidate.monthlyIncome.amount);

  const hasValidRule =
    !!candidate.splitRule &&
    typeof candidate.splitRule === 'object' &&
    typeof candidate.splitRule.needs === 'number' &&
    typeof candidate.splitRule.wants === 'number' &&
    typeof candidate.splitRule.savings === 'number';

  const hasValidTransactions =
    Array.isArray(candidate.transactions) &&
    candidate.transactions.every(
      (tx) =>
        !!tx &&
        typeof tx === 'object' &&
        typeof tx.id === 'string' &&
        typeof tx.title === 'string' &&
        typeof tx.amount === 'number' &&
        (tx.bucket === 'needs' || tx.bucket === 'wants' || tx.bucket === 'savings') &&
        typeof tx.category === 'string' &&
        typeof tx.date === 'string',
    );

  return hasValidIncome && hasValidRule && hasValidTransactions;
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Loads budget state from `localStorage` (or an injected storage implementation).
 * When storage is empty or unparseable, initializes and returns the zero-state budget
 * (`₹0` monthly income, `50 / 20 / 30` split, and `[]` transactions).
 */
export function loadBudgetState(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = getSafeLocalStorage(),
): BudgetState {
  if (!storage) {
    return getZeroBudgetState();
  }

  try {
    const raw = storage.getItem(BUDGET_STORAGE_KEY);
    if (!raw) {
      const zeroState = getZeroBudgetState();
      storage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(zeroState));
      return zeroState;
    }

    const parsed: unknown = JSON.parse(raw);
    if (isValidBudgetState(parsed)) {
      return parsed;
    }
  } catch {
    // Fall back to fresh zero state if storage access or JSON parsing fails.
  }

  const fallbackState = getZeroBudgetState();
  try {
    storage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(fallbackState));
  } catch {
    // Ignore storage write quota/privacy errors.
  }
  return fallbackState;
}

/**
 * Clears locally persisted budget state (used on sign-out to prevent cross-user leakage).
 */
export function clearLocalBudgetState(
  storage: Pick<Storage, 'removeItem'> | null = getSafeLocalStorage(),
): void {
  if (!storage) {
    return;
  }

  try {
    storage.removeItem(BUDGET_STORAGE_KEY);
    storage.removeItem(BUDGET_MULTI_MONTH_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

/**
 * Finds the most recent configured month strictly earlier than `targetMonth` (`YYYY-MM`).
 */
export function findPreviousMonthBudget(
  budgetsByMonth: Record<string, MonthlyBudgetConfig>,
  targetMonth: string,
): { monthYear: string; config: MonthlyBudgetConfig } | null {
  const previousKeys = Object.keys(budgetsByMonth)
    .filter((key) => /^\d{4}-\d{2}$/.test(key) && key < targetMonth)
    .sort((a, b) => b.localeCompare(a));

  const latestKey = previousKeys[0];
  if (!latestKey) {
    return null;
  }

  const config = budgetsByMonth[latestKey];
  return config ? { monthYear: latestKey, config } : null;
}

/**
 * Returns the most recently used split rule across all configured months.
 * "Most recent" is determined by the latest `YYYY-MM` key present.
 */
export function getLastUsedSplitRule(
  budgetsByMonth: Record<string, MonthlyBudgetConfig>,
): SplitRule {
  const keys = Object.keys(budgetsByMonth)
    .filter((key) => /^\d{4}-\d{2}$/.test(key))
    .sort((a, b) => b.localeCompare(a));

  const latestKey = keys[0];
  const config = latestKey ? budgetsByMonth[latestKey] : null;
  return config ? { ...config.splitRule } : { ...DEFAULT_SPLIT_RULE };
}

/**
 * Creates a fresh zero-state multi-month workspace initialized for `initialMonth`.
 */
export function getZeroMultiMonthState(
  initialMonth: string = getMonthYearKey(),
): MultiMonthBudgetState {
  return {
    budgetsByMonth: {
      [initialMonth]: {
        monthlyIncome: { ...DEFAULT_MONTHLY_INCOME },
        splitRule: { ...DEFAULT_SPLIT_RULE },
      },
    },
    transactions: [],
  };
}

/**
 * Creates the ₹60,000 December 2026 demo dataset in multi-month format.
 */
export function getDemoMultiMonthState(): MultiMonthBudgetState {
  const demo = getDemoSeedData();
  return {
    budgetsByMonth: {
      '2026-12': {
        monthlyIncome: demo.monthlyIncome,
        splitRule: demo.splitRule,
      },
    },
    transactions: demo.transactions,
  };
}

function isValidMonthlyBudgetConfig(value: unknown): value is MonthlyBudgetConfig {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<MonthlyBudgetConfig>;
  return (
    !!candidate.monthlyIncome &&
    typeof candidate.monthlyIncome === 'object' &&
    typeof candidate.monthlyIncome.amount === 'number' &&
    Number.isFinite(candidate.monthlyIncome.amount) &&
    !!candidate.splitRule &&
    typeof candidate.splitRule === 'object' &&
    typeof candidate.splitRule.needs === 'number' &&
    typeof candidate.splitRule.wants === 'number' &&
    typeof candidate.splitRule.savings === 'number'
  );
}

function isValidMultiMonthBudgetState(value: unknown): value is MultiMonthBudgetState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<MultiMonthBudgetState>;

  if (!candidate.budgetsByMonth || typeof candidate.budgetsByMonth !== 'object') {
    return false;
  }

  const validMonths = Object.entries(candidate.budgetsByMonth).every(
    ([key, cfg]) => /^\d{4}-\d{2}$/.test(key) && isValidMonthlyBudgetConfig(cfg),
  );

  const validTransactions =
    Array.isArray(candidate.transactions) &&
    candidate.transactions.every(
      (tx) =>
        !!tx &&
        typeof tx === 'object' &&
        typeof tx.id === 'string' &&
        typeof tx.title === 'string' &&
        typeof tx.amount === 'number' &&
        (tx.bucket === 'needs' || tx.bucket === 'wants' || tx.bucket === 'savings') &&
        typeof tx.category === 'string' &&
        typeof tx.date === 'string',
    );

  return validMonths && validTransactions;
}

/**
 * Loads multi-month guest state from `localStorage` (migrating legacy v2 single-month
 * state into the current month if present).
 */
export function loadMultiMonthBudgetState(
  initialMonth: string = getMonthYearKey(),
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = getSafeLocalStorage(),
): MultiMonthBudgetState {
  if (!storage) {
    return getZeroMultiMonthState(initialMonth);
  }

  try {
    const rawV3 = storage.getItem(BUDGET_MULTI_MONTH_STORAGE_KEY);
    if (rawV3) {
      const parsed: unknown = JSON.parse(rawV3);
      if (isValidMultiMonthBudgetState(parsed)) {
        return parsed;
      }
    }

    // Migrate legacy v2 single-month local state if available
    const rawV2 = storage.getItem(BUDGET_STORAGE_KEY);
    if (rawV2) {
      const parsedV2: unknown = JSON.parse(rawV2);
      if (isValidBudgetState(parsedV2)) {
        const migrated: MultiMonthBudgetState = {
          budgetsByMonth: {
            [initialMonth]: {
              monthlyIncome: parsedV2.monthlyIncome,
              splitRule: parsedV2.splitRule,
            },
          },
          transactions: parsedV2.transactions,
        };
        storage.setItem(BUDGET_MULTI_MONTH_STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
  } catch {
    // Ignore parse/storage errors and fall back to zero state.
  }

  const zeroState = getZeroMultiMonthState(initialMonth);
  try {
    storage.setItem(BUDGET_MULTI_MONTH_STORAGE_KEY, JSON.stringify(zeroState));
  } catch {
    // Ignore storage write errors.
  }
  return zeroState;
}

/**
 * Persists multi-month guest state to `localStorage`.
 */
export function saveMultiMonthBudgetState(
  state: MultiMonthBudgetState,
  storage: Pick<Storage, 'setItem'> | null = getSafeLocalStorage(),
): void {
  if (!storage) {
    return;
  }

  try {
    storage.setItem(BUDGET_MULTI_MONTH_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage write quota/privacy errors.
  }
}

/**
 * Persists the current budget state to `localStorage` (or an injected storage implementation).
 */
export function saveBudgetState(
  state: BudgetState,
  storage: Pick<Storage, 'setItem'> | null = getSafeLocalStorage(),
): void {
  if (!storage) {
    return;
  }

  try {
    storage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage write quota/privacy errors.
  }
}
