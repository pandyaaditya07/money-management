import type { User } from '@supabase/supabase-js';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityFeed, type ActivityFilter } from './components/ActivityFeed.tsx';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { AvailableBalanceCard } from './components/AvailableBalanceCard.tsx';
import { BucketSummaryGrid } from './components/BucketSummaryGrid.tsx';
import { AppToast, type AppToastNotice } from './components/FutureDateToast.tsx';
import { HeaderControls, type AppTab } from './components/HeaderControls.tsx';
import { MonthCalendarPanel } from './components/MonthCalendarPanel.tsx';
import { MonthRolloverModal } from './components/MonthRolloverModal.tsx';
import { ReportModal } from './components/ReportModal.tsx';
import { OverspendAlertBanner } from './components/OverspendAlertBanner.tsx';
import { PositiveSavingsBanner } from './components/PositiveSavingsBanner.tsx';
import { QuickExpenseLogger } from './components/QuickExpenseLogger.tsx';
import {
  deleteUserTransaction,
  fetchOrCreateUserWorkspaceState,
  insertUserTransaction,
  replaceUserWorkspaceState,
  resolveDisplayUsername,
  updateUserTransaction,
  upsertUserBudgetSettings,
} from './lib/budgetSync.ts';
import { isSupabaseConfigured, supabase } from './lib/supabase.ts';
import {
  DEFAULT_SPLIT_RULE,
  type MonthlyBudgetConfig,
  type MultiMonthBudgetState,
  type OverspendScope,
  type SplitRule,
  type Transaction,
} from './types/budget.ts';
import {
  calculateAllBucketSummaries,
  calculateAvailableBalance,
  clearLocalBudgetState,
  generateOverspendAlerts,
  getDemoMultiMonthState,
  getLastUsedSplitRule,
  getZeroMultiMonthState,
  loadMultiMonthBudgetState,
  saveMultiMonthBudgetState,
} from './utils/budgetEngine.ts';
import {
  compareTransactionsDesc,
  formatOrdinalDate,
  getMonthYearKey,
  getTransactionDateKey,
  getTransactionMonthKey,
  isFutureMonthKey,
  shiftMonthYear,
} from './utils/dateUtils.ts';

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

const FALLBACK_MONTH_CONFIG: MonthlyBudgetConfig = {
  monthlyIncome: { amount: 0, currency: 'INR' },
  splitRule: { ...DEFAULT_SPLIT_RULE },
};

export function App() {
  const initialMonth = getMonthYearKey();

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(!isSupabaseConfigured);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);

  const [workspaceState, setWorkspaceState] = useState<MultiMonthBudgetState>(() =>
    loadMultiMonthBudgetState(initialMonth),
  );
  const [lastUsedRule, setLastUsedRule] = useState<SplitRule>(() =>
    getLastUsedSplitRule(workspaceState.budgetsByMonth),
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(initialMonth);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<ActivityFilter>('all');
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [isEditingIncome, setIsEditingIncome] = useState(false);
  const [rolloverPromptMonth, setRolloverPromptMonth] = useState<string | null>(null);

  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [toastNotice, setToastNotice] = useState<AppToastNotice | null>(null);

  const activityContainerRef = useRef<HTMLDivElement>(null);
  const activeUserIdRef = useRef<string | null>(null);
  const toastNoticeIdRef = useRef(0);
  const promptedIncomeMonthsRef = useRef<Set<string>>(new Set());

  const showFutureDateNotice = useCallback(() => {
    toastNoticeIdRef.current += 1;
    const now = new Date();
    setToastNotice({
      id: toastNoticeIdRef.current,
      variant: 'error',
      message: `You can’t access future, current date is ${formatOrdinalDate(now)}`,
    });
  }, []);

  const showSuccessNotice = useCallback((message: string) => {
    toastNoticeIdRef.current += 1;
    setToastNotice({
      id: toastNoticeIdRef.current,
      variant: 'success',
      message,
    });
  }, []);

  const showWarningNotice = useCallback((message: string) => {
    toastNoticeIdRef.current += 1;
    setToastNotice({
      id: toastNoticeIdRef.current,
      variant: 'error',
      message,
    });
  }, []);

  const dismissToastNotice = useCallback(() => {
    setToastNotice(null);
  }, []);

  const loadCloudStateForUser = useCallback(async (user: User, markReadyOnFinish = false) => {
    activeUserIdRef.current = user.id;

    setIsSyncingCloud(true);
    setSyncError(null);

    try {
      const cloudState = await fetchOrCreateUserWorkspaceState(user, getMonthYearKey());
      if (activeUserIdRef.current === user.id) {
        setWorkspaceState(cloudState);
        setLastUsedRule(getLastUsedSplitRule(cloudState.budgetsByMonth));
        promptedIncomeMonthsRef.current.clear();
        setActiveFilter('all');
        setSelectedDate(null);
        setRolloverPromptMonth(null);
        const cloudRule = getLastUsedSplitRule(cloudState.budgetsByMonth);
        maybePromptIncomeSetup(getMonthYearKey(), cloudState, cloudRule);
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
        if (markReadyOnFinish) {
          setIsAuthReady(true);
        }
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
      .then(async ({ data }) => {
        if (!isMounted) return;
        const user = data.session?.user ?? null;
        setAuthUser(user);
        if (user) {
          await loadCloudStateForUser(user, true);
        } else {
          setIsAuthReady(true);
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
        const currentMonth = getMonthYearKey();
        activeUserIdRef.current = null;
        setAuthUser(null);
        clearLocalBudgetState();
        setWorkspaceState(getZeroMultiMonthState(currentMonth));
        setLastUsedRule({ ...DEFAULT_SPLIT_RULE });
        promptedIncomeMonthsRef.current.clear();
        setSelectedMonth(currentMonth);
        setSelectedDate(null);
        setActiveFilter('all');
        setRolloverPromptMonth(null);
        setIsEditingIncome(false);
        setSyncError(null);
        setIsSyncingCloud(false);
        setIsAuthReady(true);
        return;
      }

      if (nextUser.id !== activeUserIdRef.current || event === 'SIGNED_IN') {
        setAuthUser(nextUser);
        void loadCloudStateForUser(nextUser, true);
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
    saveMultiMonthBudgetState(workspaceState);
  }, [workspaceState, authUser, isAuthReady]);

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

  const currentMonthConfig =
    workspaceState.budgetsByMonth[selectedMonth] ?? FALLBACK_MONTH_CONFIG;

  const monthTransactions = workspaceState.transactions
    .filter((tx) => getTransactionMonthKey(tx) === selectedMonth)
    .sort(compareTransactionsDesc);

  const visibleActivityTransactions = selectedDate
    ? monthTransactions.filter((tx) => getTransactionDateKey(tx) === selectedDate)
    : monthTransactions;

  const breakdown = calculateAllBucketSummaries(
    currentMonthConfig.monthlyIncome,
    currentMonthConfig.splitRule,
    monthTransactions,
  );

  const availableBalance = calculateAvailableBalance(
    currentMonthConfig.monthlyIncome,
    monthTransactions,
  );

  const alerts = generateOverspendAlerts(
    currentMonthConfig.monthlyIncome,
    currentMonthConfig.splitRule,
    monthTransactions,
  );

  const displayUsername = authUser ? resolveDisplayUsername(authUser) : null;

  function getPreviousMonthConfig(
    month: string,
    state: MultiMonthBudgetState = workspaceState,
  ) {
    const previousMonth = shiftMonthYear(month, -1);
    const config = state.budgetsByMonth[previousMonth];
    return config ? { monthYear: previousMonth, config } : null;
  }

  const rolloverPrevious = rolloverPromptMonth
    ? getPreviousMonthConfig(rolloverPromptMonth)
    : null;

  /**
   * Prompts when entering (or starting in) a month that has no income set yet.
   * The prompt compares against the immediately preceding month (`YYYY-MM - 1`).
   */
  function maybePromptIncomeSetup(
    month: string,
    state: MultiMonthBudgetState = workspaceState,
    rule: SplitRule = lastUsedRule,
  ): boolean {
    if (promptedIncomeMonthsRef.current.has(month)) {
      return false;
    }

    const config = state.budgetsByMonth[month];
    if (config && config.monthlyIncome.amount > 0) {
      return false;
    }

    const previous = getPreviousMonthConfig(month, state);
    if (!previous) {
      if (!config) {
        const freshConfig: MonthlyBudgetConfig = {
          monthlyIncome: { amount: 0, currency: 'INR' },
          splitRule: { ...rule },
        };
        setWorkspaceState((prev) => ({
          ...prev,
          budgetsByMonth: { ...prev.budgetsByMonth, [month]: freshConfig },
        }));
      }
      return false;
    }

    promptedIncomeMonthsRef.current.add(month);
    setRolloverPromptMonth(month);
    return true;
  }

  function handleSelectMonth(nextMonth: string) {
    if (isFutureMonthKey(nextMonth)) {
      showFutureDateNotice();
      return;
    }

    setSelectedMonth(nextMonth);
    setSelectedDate(null);
    setActiveFilter('all');
    setIsEditingIncome(false);
    promptedIncomeMonthsRef.current.delete(nextMonth);

    if (maybePromptIncomeSetup(nextMonth)) {
      return;
    }

    setRolloverPromptMonth(null);
  }

  function handleConfirmRolloverSameIncome() {
    if (!rolloverPromptMonth || !rolloverPrevious) {
      setRolloverPromptMonth(null);
      return;
    }

    const copiedConfig: MonthlyBudgetConfig = {
      monthlyIncome: { ...rolloverPrevious.config.monthlyIncome },
      splitRule: { ...lastUsedRule },
    };

    const targetMonth = rolloverPromptMonth;
    setWorkspaceState((prev) => ({
      ...prev,
      budgetsByMonth: {
        ...prev.budgetsByMonth,
        [targetMonth]: copiedConfig,
      },
    }));
    setRolloverPromptMonth(null);

    if (authUser) {
      void runCloudWrite(() =>
        upsertUserBudgetSettings(
          authUser.id,
          targetMonth,
          resolveDisplayUsername(authUser),
          copiedConfig.monthlyIncome.amount,
          copiedConfig.splitRule,
        ),
      );
    }
  }

  function handleRolloverEnterNewIncome() {
    if (!rolloverPromptMonth || !rolloverPrevious) {
      setRolloverPromptMonth(null);
      return;
    }

    const freshConfig: MonthlyBudgetConfig = {
      monthlyIncome: { amount: 0, currency: 'INR' },
      splitRule: { ...lastUsedRule },
    };

    const targetMonth = rolloverPromptMonth;
    setWorkspaceState((prev) => ({
      ...prev,
      budgetsByMonth: {
        ...prev.budgetsByMonth,
        [targetMonth]: freshConfig,
      },
    }));
    setRolloverPromptMonth(null);
    setIsEditingIncome(true);

    if (authUser) {
      void runCloudWrite(() =>
        upsertUserBudgetSettings(
          authUser.id,
          targetMonth,
          resolveDisplayUsername(authUser),
          0,
          freshConfig.splitRule,
        ),
      );
    }
  }

  function handleUpdateIncome(amount: number) {
    const nextRule = currentMonthConfig.splitRule;
    setWorkspaceState((prev) => ({
      ...prev,
      budgetsByMonth: {
        ...prev.budgetsByMonth,
        [selectedMonth]: {
          monthlyIncome: { amount, currency: 'INR' },
          splitRule: nextRule,
        },
      },
    }));

    if (authUser) {
      void runCloudWrite(() =>
        upsertUserBudgetSettings(
          authUser.id,
          selectedMonth,
          resolveDisplayUsername(authUser),
          amount,
          nextRule,
        ),
      );
    }
  }

  function handleUpdateSplitRule(splitRule: SplitRule) {
    const nextIncome = currentMonthConfig.monthlyIncome.amount;
    setLastUsedRule({ ...splitRule });
    setWorkspaceState((prev) => ({
      ...prev,
      budgetsByMonth: {
        ...prev.budgetsByMonth,
        [selectedMonth]: {
          monthlyIncome: { amount: nextIncome, currency: 'INR' },
          splitRule,
        },
      },
    }));

    if (authUser) {
      void runCloudWrite(() =>
        upsertUserBudgetSettings(
          authUser.id,
          selectedMonth,
          resolveDisplayUsername(authUser),
          nextIncome,
          splitRule,
        ),
      );
    }
  }

  function handleAddTransaction(newTx: Omit<Transaction, 'id'>) {
    const entry: Transaction = {
      ...newTx,
      id: createTransactionId(),
    };
    setWorkspaceState((prev) => ({
      ...prev,
      transactions: [entry, ...prev.transactions],
    }));

    if (authUser) {
      void runCloudWrite(() => insertUserTransaction(authUser.id, entry));
    }
  }

  function handleUpdateTransaction(updated: Transaction) {
    setWorkspaceState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((tx) => (tx.id === updated.id ? updated : tx)),
    }));

    if (authUser) {
      void runCloudWrite(() => updateUserTransaction(authUser.id, updated));
    }
  }

  function handleDeleteTransaction(id: string) {
    setWorkspaceState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((tx) => tx.id !== id),
    }));

    if (authUser) {
      void runCloudWrite(() => deleteUserTransaction(authUser.id, id));
    }
  }

  function handleLoadDemoData() {
    const demo = getDemoMultiMonthState();
    setWorkspaceState(demo);
    setLastUsedRule(getLastUsedSplitRule(demo.budgetsByMonth));
    promptedIncomeMonthsRef.current.clear();
    setSelectedMonth('2026-12');
    setSelectedDate(null);
    setActiveFilter('all');
    setRolloverPromptMonth(null);

    if (authUser) {
      void runCloudWrite(() =>
        replaceUserWorkspaceState(authUser.id, resolveDisplayUsername(authUser), demo),
      );
    }
  }

  function handleClearAllData() {
    const currentMonth = getMonthYearKey();
    const zeroState = getZeroMultiMonthState(currentMonth);
    setWorkspaceState(zeroState);
    setLastUsedRule(getLastUsedSplitRule(zeroState.budgetsByMonth));
    promptedIncomeMonthsRef.current.clear();
    setSelectedMonth(currentMonth);
    setSelectedDate(null);
    setActiveFilter('all');
    setRolloverPromptMonth(null);

    if (authUser) {
      void runCloudWrite(() =>
        replaceUserWorkspaceState(authUser.id, resolveDisplayUsername(authUser), zeroState),
      );
    }
  }

  async function handleSignOut() {
    const currentMonth = getMonthYearKey();
    activeUserIdRef.current = null;
    setAuthUser(null);
    clearLocalBudgetState();
    setWorkspaceState(getZeroMultiMonthState(currentMonth));
    setLastUsedRule({ ...DEFAULT_SPLIT_RULE });
    promptedIncomeMonthsRef.current.clear();
    setSelectedMonth(currentMonth);
    setSelectedDate(null);
    setActiveFilter('all');
    setRolloverPromptMonth(null);
    setIsEditingIncome(false);
    setSyncError(null);

    if (supabase) {
      await supabase.auth.signOut();
    }
  }

  function handleInspectBucket(scope: OverspendScope) {
    setActiveFilter(scope === 'total' ? 'all' : scope);
    setSelectedDate(null);
    setActiveTab('dashboard');
    window.setTimeout(() => {
      activityContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  }

  if (!isAuthReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#090A0F] px-4 text-[#F3F4F6]">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/[0.08] bg-[#12151E] px-8 py-6 shadow-[0_20px_60px_rgba(0,0,0,0.6)]">
          <Loader2 className="h-6 w-6 animate-spin text-[#60A5FA]" />
          <p className="text-sm font-medium text-[#CBD5E1]">Restoring your session...</p>
        </div>
      </div>
    );
  }

  // Strict unauthenticated gate: only show the auth screen until the user signs in.
  // Supabase session persistence/auto sign-in is handled by getSession() + onAuthStateChange above.
  if (!authUser) {
    return (
      <>
        <AuthModal
          isOpen
          gateMode
          onClose={() => {
            // Gate mode is non-dismissible.
          }}
        />
        <AppToast notice={toastNotice} onDismiss={dismissToastNotice} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#090A0F] text-[#F3F4F6]">
      <main className="mx-auto max-w-[1120px] space-y-6 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <HeaderControls
          key={`${selectedMonth}-${currentMonthConfig.monthlyIncome.amount}-${lastUsedRule.needs}-${lastUsedRule.wants}-${lastUsedRule.savings}`}
          monthlyIncome={currentMonthConfig.monthlyIncome}
          splitRule={currentMonthConfig.splitRule}
          lastUsedRule={lastUsedRule}
          username={displayUsername}
          isSyncing={isSyncingCloud}
          isEditingIncome={isEditingIncome}
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          onEditingIncomeChange={setIsEditingIncome}
          onUpdateIncome={handleUpdateIncome}
          onUpdateSplitRule={handleUpdateSplitRule}
          onOpenAuth={() => setIsAuthModalOpen(true)}
          onOpenReport={() => setIsReportModalOpen(true)}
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

        {activeTab === 'dashboard' ? (
          <>
            <AvailableBalanceCard
              selectedMonth={selectedMonth}
              monthlyIncome={currentMonthConfig.monthlyIncome}
              breakdown={breakdown}
              availableBalance={availableBalance}
              userName={displayUsername}
            />

            <BucketSummaryGrid
              breakdown={breakdown}
              splitRule={currentMonthConfig.splitRule}
            />

            <PositiveSavingsBanner savings={breakdown.savings} />

            <OverspendAlertBanner alerts={alerts} onInspectBucket={handleInspectBucket} />

            <MonthCalendarPanel
              selectedMonth={selectedMonth}
              selectedDate={selectedDate}
              monthTransactions={monthTransactions}
              onSelectMonth={handleSelectMonth}
              onSelectDate={setSelectedDate}
              onBlockedFutureDate={showFutureDateNotice}
            />

            <QuickExpenseLogger
              splitRule={currentMonthConfig.splitRule}
              selectedMonth={selectedMonth}
              selectedDate={selectedDate}
              onAddTransaction={handleAddTransaction}
              onBlockedFutureDate={showFutureDateNotice}
              onEntryLogged={showSuccessNotice}
              onValidationError={showWarningNotice}
            />

            <div ref={activityContainerRef} className="scroll-mt-6">
              <ActivityFeed
                transactions={visibleActivityTransactions}
                selectedMonth={selectedMonth}
                selectedDate={selectedDate}
                activeFilter={activeFilter}
                onChangeFilter={setActiveFilter}
                onClearSelectedDate={() => setSelectedDate(null)}
                onUpdateTransaction={handleUpdateTransaction}
                onDeleteTransaction={handleDeleteTransaction}
                onLoadDemoData={handleLoadDemoData}
                onClearAllData={handleClearAllData}
                onBlockedFutureDate={showFutureDateNotice}
                onValidationError={showWarningNotice}
              />
            </div>
          </>
        ) : (
          <AnalyticsView
            selectedMonth={selectedMonth}
            monthlyIncome={currentMonthConfig.monthlyIncome}
            breakdown={breakdown}
            availableCash={availableBalance}
            monthTransactions={monthTransactions}
            alerts={alerts}
            onSelectMonth={handleSelectMonth}
            onBlockedFutureDate={showFutureDateNotice}
            onInspectBucket={handleInspectBucket}
          />
        )}
      </main>

      {isAuthModalOpen && (
        <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
      )}

      {isReportModalOpen && (
        <ReportModal
          isOpen={isReportModalOpen}
          selectedMonth={selectedMonth}
          workspaceState={workspaceState}
          userName={displayUsername}
          onClose={() => setIsReportModalOpen(false)}
          onEmptyMonth={showWarningNotice}
        />
      )}

      {rolloverPromptMonth && rolloverPrevious && (
        <MonthRolloverModal
          targetMonth={rolloverPromptMonth}
          previousMonth={rolloverPrevious.monthYear}
          previousConfig={rolloverPrevious.config}
          onConfirmSameIncome={handleConfirmRolloverSameIncome}
          onEnterNewIncome={handleRolloverEnterNewIncome}
        />
      )}

      <AppToast notice={toastNotice} onDismiss={dismissToastNotice} />
    </div>
  );
}

export default App;
