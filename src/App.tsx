import type { User } from '@supabase/supabase-js';
import { AlertCircle, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityFeed, type ActivityFilter } from './components/ActivityFeed.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { BucketSummaryGrid } from './components/BucketSummaryGrid.tsx';
import { HeaderControls } from './components/HeaderControls.tsx';
import { OverspendAlertBanner } from './components/OverspendAlertBanner.tsx';
import { QuickExpenseLogger } from './components/QuickExpenseLogger.tsx';
import {
  deleteUserTransaction,
  fetchOrCreateUserBudgetState,
  insertUserTransaction,
  replaceUserBudgetState,
  resolveDisplayUsername,
  updateUserTransaction,
  upsertUserBudgetSettings,
} from './lib/budgetSync.ts';
import { isSupabaseConfigured, supabase } from './lib/supabase.ts';
import type {
  BudgetState,
  OverspendScope,
  SplitRule,
  Transaction,
} from './types/budget.ts';
import {
  calculateAllBucketSummaries,
  clearLocalBudgetState,
  generateOverspendAlerts,
  getDemoSeedData,
  getZeroBudgetState,
  loadBudgetState,
  saveBudgetState,
} from './utils/budgetEngine.ts';

function createTransactionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function App() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(!isSupabaseConfigured);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  const [budgetState, setBudgetState] = useState<BudgetState>(() => loadBudgetState());
  const [activeFilter, setActiveFilter] = useState<ActivityFilter>('all');
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const activityContainerRef = useRef<HTMLDivElement>(null);
  const activeUserIdRef = useRef<string | null>(null);

  const loadCloudStateForUser = useCallback(async (user: User) => {
    activeUserIdRef.current = user.id;
    setIsSyncingCloud(true);
    setSyncError(null);

    try {
      const cloudState = await fetchOrCreateUserBudgetState(user);
      if (activeUserIdRef.current === user.id) {
        setBudgetState(cloudState);
        setActiveFilter('all');
      }
    } catch (error) {
      if (activeUserIdRef.current === user.id) {
        const message =
          error instanceof Error ? error.message : 'Unable to load your saved cloud budget.';
        setSyncError(`Cloud sync error: ${message}`);
      }
    } finally {
      if (activeUserIdRef.current === user.id) {
        setIsSyncingCloud(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      return;
    }

    let isMounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!isMounted) return;
        const user = data.session?.user ?? null;
        setAuthUser(user);
        setIsAuthReady(true);
        if (user) {
          void loadCloudStateForUser(user);
        }
      })
      .catch(() => {
        if (!isMounted) return;
        setIsAuthReady(true);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;
      const nextUser = session?.user ?? null;

      if (event === 'SIGNED_OUT' || !nextUser) {
        activeUserIdRef.current = null;
        setAuthUser(null);
        clearLocalBudgetState();
        setBudgetState(getZeroBudgetState());
        setActiveFilter('all');
        setSyncError(null);
        setIsSyncingCloud(false);
        return;
      }

      if (nextUser.id !== activeUserIdRef.current || event === 'SIGNED_IN') {
        setAuthUser(nextUser);
        void loadCloudStateForUser(nextUser);
      }
    });

    return () => {
      isMounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadCloudStateForUser]);

  // Persist locally ONLY when browsing as an unauthenticated guest.
  useEffect(() => {
    if (!isAuthReady || authUser) {
      return;
    }
    saveBudgetState(budgetState);
  }, [budgetState, authUser, isAuthReady]);

  async function runCloudWrite(task: () => Promise<void>) {
    if (!authUser) return;
    setIsSyncingCloud(true);
    setSyncError(null);
    try {
      await task();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to sync changes to Supabase.';
      setSyncError(`Cloud sync error: ${message}`);
    } finally {
      setIsSyncingCloud(false);
    }
  }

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

  const displayUsername = authUser ? resolveDisplayUsername(authUser) : null;

  function handleUpdateIncome(amount: number) {
    const nextRule = budgetState.splitRule;
    setBudgetState((prev) => ({
      ...prev,
      monthlyIncome: {
        ...prev.monthlyIncome,
        amount,
      },
    }));

    if (authUser) {
      void runCloudWrite(() =>
        upsertUserBudgetSettings(authUser.id, resolveDisplayUsername(authUser), amount, nextRule),
      );
    }
  }

  function handleUpdateSplitRule(splitRule: SplitRule) {
    const nextIncome = budgetState.monthlyIncome.amount;
    setBudgetState((prev) => ({
      ...prev,
      splitRule,
    }));

    if (authUser) {
      void runCloudWrite(() =>
        upsertUserBudgetSettings(authUser.id, resolveDisplayUsername(authUser), nextIncome, splitRule),
      );
    }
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

    if (authUser) {
      void runCloudWrite(() => insertUserTransaction(authUser.id, entry));
    }
  }

  function handleUpdateTransaction(updated: Transaction) {
    setBudgetState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((tx) => (tx.id === updated.id ? updated : tx)),
    }));

    if (authUser) {
      void runCloudWrite(() => updateUserTransaction(authUser.id, updated));
    }
  }

  function handleDeleteTransaction(id: string) {
    setBudgetState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((tx) => tx.id !== id),
    }));

    if (authUser) {
      void runCloudWrite(() => deleteUserTransaction(authUser.id, id));
    }
  }

  function handleLoadDemoData() {
    const demo = getDemoSeedData();
    setBudgetState(demo);
    setActiveFilter('all');

    if (authUser) {
      void runCloudWrite(() =>
        replaceUserBudgetState(authUser.id, resolveDisplayUsername(authUser), demo),
      );
    }
  }

  function handleClearAllData() {
    const zeroState = getZeroBudgetState();
    setBudgetState(zeroState);
    setActiveFilter('all');

    if (authUser) {
      void runCloudWrite(() =>
        replaceUserBudgetState(authUser.id, resolveDisplayUsername(authUser), zeroState),
      );
    }
  }

  async function handleSignOut() {
    activeUserIdRef.current = null;
    setAuthUser(null);
    clearLocalBudgetState();
    setBudgetState(getZeroBudgetState());
    setActiveFilter('all');
    setSyncError(null);

    if (supabase) {
      await supabase.auth.signOut();
    }
  }

  function handleInspectBucket(scope: OverspendScope) {
    setActiveFilter(scope === 'total' ? 'all' : scope);
    activityContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="min-h-screen bg-[#090A0F] text-[#F3F4F6]">
      <main className="mx-auto max-w-[1120px] space-y-6 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <HeaderControls
          monthlyIncome={budgetState.monthlyIncome}
          splitRule={budgetState.splitRule}
          username={displayUsername}
          isSyncing={isSyncingCloud}
          onUpdateIncome={handleUpdateIncome}
          onUpdateSplitRule={handleUpdateSplitRule}
          onOpenAuth={() => setIsAuthModalOpen(true)}
          onSignOut={() => void handleSignOut()}
        />

        {syncError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-2xl border border-[#F43F5E]/30 bg-[#26131C] px-4 py-3 text-xs text-[#FDA4AF]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#FB7185]" />
              <span>{syncError}</span>
            </div>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              aria-label="Dismiss sync error"
              className="rounded-md p-1 text-[#FDA4AF] hover:bg-white/5 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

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
            onLoadDemoData={handleLoadDemoData}
            onClearAllData={handleClearAllData}
          />
        </div>
      </main>

      {isAuthModalOpen && (
        <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
      )}
    </div>
  );
}

export default App;
