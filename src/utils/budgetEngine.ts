import {
  DEFAULT_SPLIT_RULE,
  type BudgetBreakdown,
  type BudgetState,
  type BucketSummary,
  type BucketTargets,
  type BucketType,
  type MonthlyIncome,
  type OverspendAlert,
  type OverspendDriver,
  type SplitRule,
  type Transaction,
} from '../types/budget.ts';

/**
 * localStorage key used to persist the user's income, split rule, and transactions.
 */
export const BUDGET_STORAGE_KEY = 'money_management_budget_state_v1';

/**
 * Default monthly income seed value (₹60,000) matching the reference dashboard.
 */
export const DEFAULT_MONTHLY_INCOME: Readonly<MonthlyIncome> = {
  amount: 60000,
  currency: 'INR',
};

/**
 * Default 5 sample transactions matching the reference UI screens.
 */
export const DEFAULT_TRANSACTIONS: readonly Readonly<Transaction>[] = [
  {
    id: 'seed-tx-1',
    title: 'Housing, Rent & Electricity',
    amount: 21500,
    bucket: 'needs',
    category: 'Fixed Essential',
    date: '2026-12-01',
  },
  {
    id: 'seed-tx-2',
    title: 'Nifty 50 Index SIP & Emergency FD',
    amount: 17000,
    bucket: 'savings',
    category: 'Auto-Invest',
    date: '2026-12-02',
  },
  {
    id: 'seed-tx-3',
    title: 'Groceries, Milk & Daily Commute',
    amount: 12000,
    bucket: 'needs',
    category: 'Household',
    date: '2026-12-03',
  },
  {
    id: 'seed-tx-4',
    title: 'Weekend Dinner & Specialty Coffee',
    amount: 4200,
    bucket: 'wants',
    category: 'Dining Out',
    date: '2026-12-03',
  },
  {
    id: 'seed-tx-5',
    title: 'Sneakers & Streaming Subscriptions',
    amount: 5300,
    bucket: 'wants',
    category: 'Lifestyle',
    date: '2026-12-04',
  },
];

const BUCKET_LABELS: Record<BucketType, string> = {
  needs: 'Needs',
  wants: 'Wants',
  savings: 'Savings',
};

const inrFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

/**
 * Formats a numeric rupee amount using Indian numbering separators (e.g., `₹33,500`).
 */
export function formatINR(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  const sign = safeAmount < 0 ? '-' : '';
  return `${sign}₹${inrFormatter.format(Math.abs(safeAmount))}`;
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
 * Finds the single largest transaction within `bucket` and calculates its percentage share
 * of that bucket's total spend.
 */
function findPrimaryDriver(
  bucket: BucketType,
  actualSpend: number,
  transactions: readonly Transaction[],
): OverspendDriver | null {
  if (actualSpend <= 0) {
    return null;
  }

  let topTransaction: Transaction | null = null;

  for (const tx of transactions) {
    if (tx.bucket !== bucket) {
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
 * Generates plain-English rebalance guidance tailored to which discretionary/essential
 * bucket exceeded its ceiling and whether sibling buckets have room to absorb the overage.
 */
function buildRebalanceGuidance(
  bucket: Extract<BucketType, 'needs' | 'wants'>,
  overage: number,
  breakdown: BudgetBreakdown,
  splitRule: SplitRule,
): { headline: string; suggestion: string } {
  const bucketLabel = BUCKET_LABELS[bucket];
  const headline = `Trim ${formatINR(overage)} from ${bucketLabel}`;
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

  // Bucket === 'wants'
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

/**
 * Builds the concise status line summarizing the sibling spending bucket and savings progress.
 */
function buildStatusNote(
  alertBucket: Extract<BucketType, 'needs' | 'wants'>,
  breakdown: BudgetBreakdown,
  splitRule: SplitRule,
): string {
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
    savingsStatus = `Savings is ${formatINR(Math.abs(savings.remaining))} ahead of your ${splitRule.savings}% target.`;
  }

  return `${siblingStatus} • ${savingsStatus}`;
}

/**
 * Generates overspend diagnosis alerts whenever Needs or Wants exceeds its target ceiling.
 * Dynamically computes the exact overage rupee amount, primary expense driver, percentage
 * share of that bucket's spend, and a plain-English rebalance suggestion.
 */
export function generateOverspendAlerts(
  monthlyIncome: MonthlyIncome | number,
  splitRule: SplitRule = DEFAULT_SPLIT_RULE,
  transactions: readonly Transaction[],
): OverspendAlert[] {
  const breakdown = calculateAllBucketSummaries(monthlyIncome, splitRule, transactions);
  const monitoredBuckets: readonly Extract<BucketType, 'needs' | 'wants'>[] = ['needs', 'wants'];
  const alerts: OverspendAlert[] = [];

  for (const bucket of monitoredBuckets) {
    const summary = breakdown[bucket];
    if (!summary.isOverBudget) {
      continue;
    }

    const label = BUCKET_LABELS[bucket];
    const splitPercent = splitRule[bucket];
    const primaryDriver = findPrimaryDriver(bucket, summary.actual, transactions);
    const rebalance = buildRebalanceGuidance(bucket, summary.overage, breakdown, splitRule);

    alerts.push({
      bucket,
      title: `${label} Limit Exceeded`,
      summary: `Your ${splitPercent}% ${label} ceiling is ${formatINR(summary.target)}, but actual ${label} spending reached ${formatINR(summary.actual)}.`,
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
 * Returns a fresh deep-cloned copy of the default seed data (`₹60,000` monthly income,
 * `50 / 20 / 30` rule, and the 5 sample entries from the reference screens).
 */
export function getDefaultSeedData(): BudgetState {
  return {
    monthlyIncome: { ...DEFAULT_MONTHLY_INCOME },
    splitRule: { ...DEFAULT_SPLIT_RULE },
    transactions: DEFAULT_TRANSACTIONS.map((tx) => ({ ...tx })),
  };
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
 * When storage is empty or unparseable, seeds and returns the default `₹60,000` budget
 * and 5 reference transactions.
 */
export function loadBudgetState(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = getSafeLocalStorage(),
): BudgetState {
  if (!storage) {
    return getDefaultSeedData();
  }

  try {
    const raw = storage.getItem(BUDGET_STORAGE_KEY);
    if (!raw) {
      const seed = getDefaultSeedData();
      storage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }

    const parsed: unknown = JSON.parse(raw);
    if (isValidBudgetState(parsed)) {
      return parsed;
    }
  } catch {
    // Fall back to fresh seed data if storage access or JSON parsing fails.
  }

  const fallbackSeed = getDefaultSeedData();
  try {
    storage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(fallbackSeed));
  } catch {
    // Ignore storage write quota/privacy errors.
  }
  return fallbackSeed;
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
