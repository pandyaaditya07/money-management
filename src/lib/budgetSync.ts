import type { User } from '@supabase/supabase-js';
import {
  DEFAULT_SPLIT_RULE,
  type BucketType,
  type MonthlyBudgetConfig,
  type MultiMonthBudgetState,
  type SplitRule,
  type Transaction,
} from '../types/budget.ts';
import { getZeroMultiMonthState } from '../utils/budgetEngine.ts';
import { getMonthYearKey } from '../utils/dateUtils.ts';
import { supabase } from './supabase.ts';

interface UserBudgetRow {
  user_id: string;
  month_year: string | null;
  username: string | null;
  monthly_income: number | string;
  needs_pct: number;
  wants_pct: number;
  savings_pct: number;
}

interface TransactionRow {
  id: string;
  user_id: string;
  title: string;
  amount: number | string;
  bucket: BucketType;
  category: string | null;
  date: string;
  created_at?: string | null;
}

export function resolveDisplayUsername(user: User | null): string {
  if (!user) return '';
  const metadataName =
    typeof user.user_metadata?.username === 'string'
      ? user.user_metadata.username.trim()
      : '';
  if (metadataName) {
    return metadataName;
  }
  if (user.email) {
    return user.email.split('@')[0] ?? 'User';
  }
  return 'User';
}

/**
 * Loads all monthly budget configurations and transactions for the authenticated user.
 * Preserves existing `'2026-12'` rows and initializes a fresh zero-state month row if
 * this is the user's very first sign-in.
 */
export async function fetchOrCreateUserWorkspaceState(
  user: User,
  defaultMonth: string = getMonthYearKey(),
): Promise<MultiMonthBudgetState> {
  if (!supabase) {
    return getZeroMultiMonthState(defaultMonth);
  }

  const displayName = resolveDisplayUsername(user);

  const { data: budgetRows, error: budgetError } = await supabase
    .from('user_budgets')
    .select('user_id, month_year, username, monthly_income, needs_pct, wants_pct, savings_pct')
    .eq('user_id', user.id)
    .returns<UserBudgetRow[]>();

  if (budgetError) {
    throw budgetError;
  }

  const budgetsByMonth: Record<string, MonthlyBudgetConfig> = {};

  if (!budgetRows || budgetRows.length === 0) {
    const { data: insertedRow, error: insertError } = await supabase
      .from('user_budgets')
      .upsert(
        {
          user_id: user.id,
          month_year: defaultMonth,
          username: displayName,
          monthly_income: 0,
          needs_pct: DEFAULT_SPLIT_RULE.needs,
          wants_pct: DEFAULT_SPLIT_RULE.wants,
          savings_pct: DEFAULT_SPLIT_RULE.savings,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,month_year' },
      )
      .select('user_id, month_year, username, monthly_income, needs_pct, wants_pct, savings_pct')
      .single<UserBudgetRow>();

    if (insertError) {
      throw insertError;
    }

    const parsedIncome = Number(insertedRow.monthly_income);
    budgetsByMonth[insertedRow.month_year || defaultMonth] = {
      monthlyIncome: {
        amount: Number.isFinite(parsedIncome) && parsedIncome >= 0 ? parsedIncome : 0,
        currency: 'INR',
      },
      splitRule: {
        needs: Number(insertedRow.needs_pct) || DEFAULT_SPLIT_RULE.needs,
        wants: Number(insertedRow.wants_pct) || DEFAULT_SPLIT_RULE.wants,
        savings: Number(insertedRow.savings_pct) || DEFAULT_SPLIT_RULE.savings,
      },
    };
  } else {
    for (const row of budgetRows) {
      const monthKey = row.month_year && /^\d{4}-\d{2}$/.test(row.month_year)
        ? row.month_year
        : '2026-12';
      const parsedIncome = Number(row.monthly_income);
      budgetsByMonth[monthKey] = {
        monthlyIncome: {
          amount: Number.isFinite(parsedIncome) && parsedIncome >= 0 ? parsedIncome : 0,
          currency: 'INR',
        },
        splitRule: {
          needs: Number(row.needs_pct ?? DEFAULT_SPLIT_RULE.needs),
          wants: Number(row.wants_pct ?? DEFAULT_SPLIT_RULE.wants),
          savings: Number(row.savings_pct ?? DEFAULT_SPLIT_RULE.savings),
        },
      };
    }
  }

  const { data: txRows, error: txError } = await supabase
    .from('transactions')
    .select('id, user_id, title, amount, bucket, category, date, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .returns<TransactionRow[]>();

  if (txError) {
    throw txError;
  }

  const transactions: Transaction[] = (txRows ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    amount: Number(row.amount) || 0,
    bucket: row.bucket,
    category: row.category ?? '',
    date: row.date,
    createdAt: row.created_at ?? undefined,
  }));

  return {
    budgetsByMonth,
    transactions,
  };
}

export async function upsertUserBudgetSettings(
  userId: string,
  monthYear: string,
  username: string,
  monthlyIncome: number,
  splitRule: SplitRule,
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase.from('user_budgets').upsert(
    {
      user_id: userId,
      month_year: monthYear,
      username,
      monthly_income: monthlyIncome,
      needs_pct: splitRule.needs,
      wants_pct: splitRule.wants,
      savings_pct: splitRule.savings,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,month_year' },
  );

  if (error) {
    throw error;
  }
}

export async function insertUserTransaction(userId: string, tx: Transaction): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase.from('transactions').insert({
    id: tx.id,
    user_id: userId,
    title: tx.title,
    amount: tx.amount,
    bucket: tx.bucket,
    category: tx.category,
    date: tx.date,
  });

  if (error) {
    throw error;
  }
}

export async function updateUserTransaction(userId: string, tx: Transaction): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase
    .from('transactions')
    .update({
      title: tx.title,
      amount: tx.amount,
      bucket: tx.bucket,
      category: tx.category,
      date: tx.date,
    })
    .eq('id', tx.id)
    .eq('user_id', userId);

  if (error) {
    throw error;
  }
}

export async function deleteUserTransaction(userId: string, txId: string): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase
    .from('transactions')
    .delete()
    .eq('id', txId)
    .eq('user_id', userId);

  if (error) {
    throw error;
  }
}

/**
 * Replaces the user's cloud budget & transaction state (used for Load Demo Data / Clear All Data).
 */
export async function replaceUserWorkspaceState(
  userId: string,
  username: string,
  state: MultiMonthBudgetState,
): Promise<void> {
  if (!supabase) return;

  const { error: deleteBudgetsError } = await supabase
    .from('user_budgets')
    .delete()
    .eq('user_id', userId);

  if (deleteBudgetsError) {
    throw deleteBudgetsError;
  }

  const budgetRows = Object.entries(state.budgetsByMonth).map(([monthYear, cfg]) => ({
    user_id: userId,
    month_year: monthYear,
    username,
    monthly_income: cfg.monthlyIncome.amount,
    needs_pct: cfg.splitRule.needs,
    wants_pct: cfg.splitRule.wants,
    savings_pct: cfg.splitRule.savings,
    updated_at: new Date().toISOString(),
  }));

  if (budgetRows.length > 0) {
    const { error: upsertError } = await supabase.from('user_budgets').insert(budgetRows);
    if (upsertError) {
      throw upsertError;
    }
  }

  const { error: deleteTxError } = await supabase
    .from('transactions')
    .delete()
    .eq('user_id', userId);

  if (deleteTxError) {
    throw deleteTxError;
  }

  if (state.transactions.length === 0) {
    return;
  }

  const txRows = state.transactions.map((tx) => ({
    id: tx.id,
    user_id: userId,
    title: tx.title,
    amount: tx.amount,
    bucket: tx.bucket,
    category: tx.category,
    date: tx.date,
  }));

  const { error: insertTxError } = await supabase.from('transactions').insert(txRows);
  if (insertTxError) {
    throw insertTxError;
  }
}
