/**
 * Budget allocation bucket representing the 50/20/30 rule categories.
 */
export type BucketType = 'needs' | 'wants' | 'savings';

/**
 * Represents the user's monthly take-home income configuration.
 */
export interface MonthlyIncome {
  /** Monthly income amount in INR (₹). */
  amount: number;
  /** Optional ISO currency code (defaults to 'INR'). */
  currency?: 'INR';
}

/**
 * Percentage split across the three budget buckets.
 * The percentages are expected to sum to 100 (default: 50 / 20 / 30).
 */
export interface SplitRule {
  needs: number;
  wants: number;
  savings: number;
}

/**
 * Default 50 / 20 / 30 allocation split rule.
 */
export const DEFAULT_SPLIT_RULE: SplitRule = {
  needs: 50,
  wants: 20,
  savings: 30,
};

/**
 * Single expense or savings allocation entry.
 */
export interface Transaction {
  id: string;
  title: string;
  amount: number;
  bucket: BucketType;
  category: string;
  /** ISO calendar date ('YYYY-MM-DD') or full ISO-8601 timestamp ('YYYY-MM-DDTHH:MM:SS.sssZ'). */
  date: string;
  /** Optional database creation timestamp used as time fallback for legacy date-only rows. */
  createdAt?: string;
}

/**
 * Target rupee ceilings calculated from monthly income and split rule.
 */
export interface BucketTargets {
  needsTarget: number;
  wantsTarget: number;
  savingsTarget: number;
}

/**
 * Computed spending or allocation progress for a single budget bucket.
 */
export interface BucketSummary {
  bucket: BucketType;
  target: number;
  actual: number;
  /** Target minus actual; negative when spending exceeds the target ceiling. */
  remaining: number;
  /** Rounded percentage of target consumed or allocated (0+ integer). */
  percentUsed: number;
  isOverBudget: boolean;
  /** Positive rupee amount over target (0 when within budget). */
  overage: number;
}

/**
 * Per-bucket budget summaries keyed by BucketType.
 */
export type BudgetBreakdown = Record<BucketType, BucketSummary>;

/**
 * Highest-impact transaction driving spend inside an overspent bucket.
 */
export interface OverspendDriver {
  transactionId: string;
  title: string;
  category: string;
  amount: number;
  /** Rounded percentage share of that bucket's total actual spend. */
  sharePercent: number;
}

/**
 * Scope of an overspend alert: an individual budget bucket or total monthly outflow.
 */
export type OverspendScope = BucketType | 'total';

/**
 * Actionable overspend diagnosis generated when Needs, Wants, Savings & Investments,
 * or total combined outflow exceeds its ceiling.
 */
export interface OverspendAlert {
  bucket: OverspendScope;
  title: string;
  summary: string;
  target: number;
  actual: number;
  overage: number;
  primaryDriver: OverspendDriver | null;
  rebalanceHeadline: string;
  rebalanceSuggestion: string;
  statusNote: string;
}

/**
 * Per-month income and split rule settings keyed by `YYYY-MM` (e.g., `'2026-12'`).
 */
export interface MonthlyBudgetConfig {
  monthlyIncome: MonthlyIncome;
  splitRule: SplitRule;
}

/**
 * Single-month budget snapshot used by calculation helpers.
 */
export interface BudgetState {
  monthlyIncome: MonthlyIncome;
  splitRule: SplitRule;
  transactions: Transaction[];
}

/**
 * Multi-month persisted application state storing budgets per `YYYY-MM` and all transactions.
 */
export interface MultiMonthBudgetState {
  budgetsByMonth: Record<string, MonthlyBudgetConfig>;
  transactions: Transaction[];
}
