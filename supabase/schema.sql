-- Money Management Supabase Schema & Row-Level Security (RLS)
-- Run this script inside the Supabase SQL Editor for your project.

create extension if not exists pgcrypto;

-- 1. Per-user budget settings (income & 50/20/30 split rule)
create table if not exists public.user_budgets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text,
  monthly_income numeric not null default 0 check (monthly_income >= 0),
  needs_pct int not null default 50 check (needs_pct >= 0 and needs_pct <= 100),
  wants_pct int not null default 20 check (wants_pct >= 0 and wants_pct <= 100),
  savings_pct int not null default 30 check (savings_pct >= 0 and savings_pct <= 100),
  updated_at timestamptz not null default now(),
  constraint split_rule_sum_100 check (needs_pct + wants_pct + savings_pct = 100)
);

-- 2. Per-user transactions table
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  amount numeric not null check (amount > 0),
  bucket text not null check (bucket in ('needs', 'wants', 'savings')),
  category text not null default '',
  date text not null,
  created_at timestamptz not null default now()
);

create index if not exists transactions_user_created_idx
  on public.transactions (user_id, created_at desc);

-- 3. Enable strict Row-Level Security on both tables
alter table public.user_budgets enable row level security;
alter table public.transactions enable row level security;

-- Policies for user_budgets: users can only read/write their own row
drop policy if exists "Users can view own budget" on public.user_budgets;
create policy "Users can view own budget"
  on public.user_budgets
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own budget" on public.user_budgets;
create policy "Users can insert own budget"
  on public.user_budgets
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own budget" on public.user_budgets;
create policy "Users can update own budget"
  on public.user_budgets
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own budget" on public.user_budgets;
create policy "Users can delete own budget"
  on public.user_budgets
  for delete
  using (auth.uid() = user_id);

-- Policies for transactions: users can only read/write their own rows
drop policy if exists "Users can view own transactions" on public.transactions;
create policy "Users can view own transactions"
  on public.transactions
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own transactions" on public.transactions;
create policy "Users can insert own transactions"
  on public.transactions
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own transactions" on public.transactions;
create policy "Users can update own transactions"
  on public.transactions
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own transactions" on public.transactions;
create policy "Users can delete own transactions"
  on public.transactions
  for delete
  using (auth.uid() = user_id);
