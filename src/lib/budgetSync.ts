import type { User } from '@supabase/supabase-js';
import {
  DEFAULT_SPLIT_RULE,
  type BudgetState,
  type BucketType,
  type SplitRule,
  type Transaction,
} from '../types/budget.ts';
import { getZeroBudgetState } from '../utils/budgetEngine.ts';
import { supabase } from './supabase.ts';

interface UserBudgetRow {
  user_id: string;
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
 * Loads the authenticated user's personal budget & transactions from Supabase.
 * If this is their first sign-in, initializes a fresh `₹0` `50/20/30` row in `user_budgets`.
 */
export async function fetchOrCreateUserBudgetState(user: User): Promise<BudgetState> {
  if (!supabase) {
    return getZeroBudgetState();
  }

  const displayName = resolveDisplayUsername(user);

  const { data: budgetRow, error: budgetError } = await supabase
    .from('user_budgets')
    .select('user_id, username, monthly_income, needs_pct, wants_pct, savings_pct')
    .eq('user_id', user.id)
    .maybeSingle<UserBudgetRow>();

  if (budgetError) {
    throw budgetError;
  }

  let resolvedBudget = budgetRow;

  if (!resolvedBudget) {
    const { data: insertedRow, error: insertError } = await supabase
      .from('user_budgets')
      .upsert(
        {
          user_id: user.id,
          username: displayName,
          monthly_income: 0,
          needs_pct: DEFAULT_SPLIT_RULE.needs,
          wants_pct: DEFAULT_SPLIT_RULE.wants,
          savings_pct: DEFAULT_SPLIT_RULE.savings,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      )
      .select('user_id, username, monthly_income, needs_pct, wants_pct, savings_pct')
      .single<UserBudgetRow>();

    if (insertError) {
      throw insertError;
    }

    resolvedBudget = insertedRow;
  }

  const { data: txRows, error: txError } = await supabase
    .from('transactions')
    .select('id, user_id, title, amount, bucket, category, date')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .returns<TransactionRow[]>();

  if (txError) {
    throw txError;
  }

  const parsedIncome = Number(resolvedBudget.monthly_income);
  const splitRule: SplitRule = {
    needs: Number(resolvedBudget.needs_pct) || DEFAULT_SPLIT_RULE.needs,
    wants: Number(resolvedBudget.wants_pct) || DEFAULT_SPLIT_RULE.wants,
    savings: Number(resolvedBudget.savings_pct) || DEFAULT_SPLIT_RULE.savings,
  };

  const transactions: Transaction[] = (txRows ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    amount: Number(row.amount) || 0,
    bucket: row.bucket,
    category: row.category ?? '',
    date: row.date,
  }));

  return {
    monthlyIncome: {
      amount: Number.isFinite(parsedIncome) && parsedIncome >= 0 ? parsedIncome : 0,
      currency: 'INR',
    },
    splitRule,
    transactions,
  };
}

export async function upsertUserBudgetSettings(
  userId: string,
  username: string,
  monthlyIncome: number,
  splitRule: SplitRule,
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase.from('user_budgets').upsert(
    {
      user_id: userId,
      username,
      monthly_income: monthlyIncome,
      needs_pct: splitRule.needs,
      wants_pct: splitRule.wants,
      savings_pct: splitRule.savings,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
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

export async function replaceUserBudgetState(
  userId: string,
  username: string,
  state: BudgetState,
): Promise<void> {
  if (!supabase) return;

  await upsertUserBudgetSettings(
    userId,
    username,
    state.monthlyIncome.amount,
    state.splitRule,
  );

  const { error: deleteError } = await supabase
    .from('transactions')
    .delete()
    .eq('user_id', userId);

  if (deleteError) {
    throw deleteError;
  }

  if (state.transactions.length === 0) {
    return;
  }

  const rows = state.transactions.map((tx) => ({
    id: tx.id,
    user_id: userId,
    title: tx.title,
    amount: tx.amount,
    bucket: tx.bucket,
    category: tx.category,
    date: tx.date,
  }));

  const { error: insertError } = await supabase.from('transactions').insert(rows);
  if (insertError) {
    throw insertError;
  }
}
