-- Money Management Supabase Schema, Multi-Month Migration & Row-Level Security (RLS)
-- Safe to run on both a fresh database and an existing single-row user_budgets database.

create extension if not exists pgcrypto;

-- 1. Per-user, per-month budget settings (income & 50/20/30 split rule)
create table if not exists public.user_budgets (
  user_id uuid not null references auth.users(id) on delete cascade,
  month_year text not null default '2026-12',
  username text,
  monthly_income numeric not null default 0 check (monthly_income >= 0),
  needs_pct int not null default 50 check (needs_pct >= 0 and needs_pct <= 100),
  wants_pct int not null default 20 check (wants_pct >= 0 and wants_pct <= 100),
  savings_pct int not null default 30 check (savings_pct >= 0 and savings_pct <= 100),
  updated_at timestamptz not null default now(),
  constraint user_budgets_pkey primary key (user_id, month_year),
  constraint split_rule_sum_100 check (needs_pct + wants_pct + savings_pct = 100)
);

-- Migration for existing deployments that created user_budgets without month_year:
-- Preserves all existing rows under '2026-12' and upgrades the primary key to (user_id, month_year).
alter table public.user_budgets
  add column if not exists month_year text not null default '2026-12';

do $$
begin
  if exists (
    select 1
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.conrelid = 'public.user_budgets'::regclass
      and c.contype = 'p'
    group by c.oid
    having count(*) = 1
  ) then
    alter table public.user_budgets drop constraint user_budgets_pkey;
    alter table public.user_budgets add constraint user_budgets_pkey primary key (user_id, month_year);
  end if;
end $$;

create index if not exists user_budgets_user_month_idx
  on public.user_budgets (user_id, month_year desc);

-- 2. Per-user transactions table (date stores 'YYYY-MM-DD' or full ISO-8601 timestamp)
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

-- Policies for user_budgets: users can only read/write their own rows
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
