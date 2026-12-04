import { useEffect, useRef, useState } from 'react';
import { ActivityFeed, type ActivityFilter } from './components/ActivityFeed.tsx';
import { BucketSummaryGrid } from './components/BucketSummaryGrid.tsx';
import { HeaderControls } from './components/HeaderControls.tsx';
import { OverspendAlertBanner } from './components/OverspendAlertBanner.tsx';
import { QuickExpenseLogger } from './components/QuickExpenseLogger.tsx';
import type {
  BudgetState,
  OverspendScope,
  SplitRule,
  Transaction,
} from './types/budget.ts';
import {
  calculateAllBucketSummaries,
  generateOverspendAlerts,
  getDefaultSeedData,
  loadBudgetState,
  saveBudgetState,
} from './utils/budgetEngine.ts';

function createTransactionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function App() {
  const [budgetState, setBudgetState] = useState<BudgetState>(() => loadBudgetState());
  const [activeFilter, setActiveFilter] = useState<ActivityFilter>('all');
  const activityContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    saveBudgetState(budgetState);
  }, [budgetState]);

  const breakdown = calculateAllBucketSummaries(
    budgetState.monthlyIncome,
    budgetState.splitRule,
    budgetState.transactions,
  );

  const alerts = generateOverspendAlerts(
    budgetState.monthlyIncome,
    budgetState.splitRule,
    budgetState.transactions,
  );

  function handleUpdateIncome(amount: number) {
    setBudgetState((prev) => ({
      ...prev,
      monthlyIncome: {
        ...prev.monthlyIncome,
        amount,
      },
    }));
  }

  function handleUpdateSplitRule(splitRule: SplitRule) {
    setBudgetState((prev) => ({
      ...prev,
      splitRule,
    }));
  }

  function handleAddTransaction(newTx: Omit<Transaction, 'id'>) {
    const entry: Transaction = {
      ...newTx,
      id: createTransactionId(),
    };
    setBudgetState((prev) => ({
      ...prev,
      transactions: [entry, ...prev.transactions],
    }));
  }

  function handleUpdateTransaction(updated: Transaction) {
    setBudgetState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((tx) => (tx.id === updated.id ? updated : tx)),
    }));
  }

  function handleDeleteTransaction(id: string) {
    setBudgetState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((tx) => tx.id !== id),
    }));
  }

  function handleResetSampleData() {
    setBudgetState(getDefaultSeedData());
    setActiveFilter('all');
  }

  function handleInspectBucket(scope: OverspendScope) {
    setActiveFilter(scope === 'total' ? 'all' : scope);
    activityContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="min-h-screen bg-[#090A0F] text-[#F3F4F6]">
      <main className="mx-auto max-w-[1120px] space-y-6 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <HeaderControls
          monthlyIncome={budgetState.monthlyIncome}
          splitRule={budgetState.splitRule}
          onUpdateIncome={handleUpdateIncome}
          onUpdateSplitRule={handleUpdateSplitRule}
        />

        <BucketSummaryGrid breakdown={breakdown} splitRule={budgetState.splitRule} />

        <OverspendAlertBanner alerts={alerts} onInspectBucket={handleInspectBucket} />

        <QuickExpenseLogger
          splitRule={budgetState.splitRule}
          onAddTransaction={handleAddTransaction}
        />

        <div ref={activityContainerRef} className="scroll-mt-6">
          <ActivityFeed
            transactions={budgetState.transactions}
            activeFilter={activeFilter}
            onChangeFilter={setActiveFilter}
            onUpdateTransaction={handleUpdateTransaction}
            onDeleteTransaction={handleDeleteTransaction}
            onResetSampleData={handleResetSampleData}
          />
        </div>
      </main>
    </div>
  );
}

export default App;
