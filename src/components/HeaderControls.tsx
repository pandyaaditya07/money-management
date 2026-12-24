import { Briefcase, Building2, Check, Clock, Cloud, FileDown, LayoutDashboard, LogIn, LogOut, Pencil, TrendingUp, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { DEFAULT_SPLIT_RULE, type MonthlyIncome, type SplitRule } from '../types/budget.ts';
import type { Profession } from '../types/business.ts';
import { calculateBucketTargets, formatINR } from '../utils/budgetEngine.ts';
import { formatLiveClockHeader } from '../utils/dateUtils.ts';

export type AppTab = 'dashboard' | 'analytics';

interface HeaderControlsProps {
  monthlyIncome: MonthlyIncome;
  splitRule: SplitRule;
  lastUsedRule: SplitRule;
  username: string | null;
  profession: Profession;
  isSyncing?: boolean;
  isEditingIncome: boolean;
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  onEditingIncomeChange: (editing: boolean) => void;
  onUpdateIncome: (amount: number) => void;
  onUpdateSplitRule: (rule: SplitRule) => void;
  onSplitRuleEditorOpenChange?: (open: boolean) => void;
  onSwitchProfession: (target: Profession) => void;
  onOpenAuth: () => void;
  onOpenReport: () => void;
  onSignOut: () => void;
}

const RULE_PRESETS: readonly { label: string; rule: SplitRule }[] = [
  { label: '50 / 20 / 30', rule: DEFAULT_SPLIT_RULE },
  { label: '60 / 20 / 20', rule: { needs: 60, wants: 20, savings: 20 } },
  { label: '40 / 20 / 40', rule: { needs: 40, wants: 20, savings: 40 } },
];

export function HeaderControls({
  monthlyIncome,
  splitRule,
  lastUsedRule,
  username,
  profession,
  isSyncing = false,
  isEditingIncome,
  activeTab,
  onChangeTab,
  onEditingIncomeChange,
  onUpdateIncome,
  onUpdateSplitRule,
  onSplitRuleEditorOpenChange,
  onSwitchProfession,
  onOpenAuth,
  onOpenReport,
  onSignOut,
}: HeaderControlsProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [incomeDraft, setIncomeDraft] = useState(String(monthlyIncome.amount));
  const incomeInputRef = useRef<HTMLInputElement>(null);

  const [isRuleOpen, setIsRuleOpen] = useState(false);
  const [draftRule, setDraftRule] = useState<SplitRule>(splitRule);
  const rulePopoverRef = useRef<HTMLDivElement>(null);

  function setRuleOpen(next: boolean) {
    setIsRuleOpen(next);
    onSplitRuleEditorOpenChange?.(next);
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (isEditingIncome) {
      incomeInputRef.current?.focus();
      incomeInputRef.current?.select();
    }
  }, [isEditingIncome]);

  useEffect(() => {
    if (!isRuleOpen) return;

    function closeRuleEditor() {
      setIsRuleOpen(false);
      onSplitRuleEditorOpenChange?.(false);
      setDraftRule(splitRule);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        closeRuleEditor();
      }
    }

    function handlePointerDown(event: MouseEvent) {
      if (rulePopoverRef.current && !rulePopoverRef.current.contains(event.target as Node)) {
        closeRuleEditor();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handlePointerDown);
    };
  }, [isRuleOpen, splitRule, onSplitRuleEditorOpenChange]);

  function commitIncomeEdit() {
    const parsed = Number(incomeDraft.replace(/[^0-9.]/g, ''));
    if (Number.isFinite(parsed) && parsed >= 0) {
      onUpdateIncome(Math.round(parsed));
    } else {
      setIncomeDraft(String(monthlyIncome.amount));
    }
    onEditingIncomeChange(false);
  }

  function handleIncomeSubmit(event: FormEvent) {
    event.preventDefault();
    commitIncomeEdit();
  }

  function cancelIncomeEdit() {
    setIncomeDraft(String(monthlyIncome.amount));
    onEditingIncomeChange(false);
  }

  const ruleTotal = draftRule.needs + draftRule.wants + draftRule.savings;
  const isRuleValid =
    ruleTotal === 100 &&
    draftRule.needs >= 0 &&
    draftRule.wants >= 0 &&
    draftRule.savings >= 0;

  const previewTargets = calculateBucketTargets(monthlyIncome, draftRule);

  function handleRuleFieldChange(field: keyof SplitRule, rawValue: string) {
    const cleaned = rawValue === '' ? 0 : Math.max(0, Math.min(100, Math.round(Number(rawValue))));
    const next = {
      ...draftRule,
      [field]: Number.isFinite(cleaned) ? cleaned : 0,
    };
    setDraftRule(next);
  }

  function handleRuleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!isRuleValid) return;
    const next = { ...draftRule };
    onUpdateSplitRule(next);
    setRuleOpen(false);
  }

  return (
    <header className="space-y-4">
      {/* Top Synced Clock, View Tabs & Account Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          aria-label="Current date and 24-hour time"
          className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#12151E] px-3.5 py-1.5 text-xs font-medium text-[#CBD5E1] tabular-nums"
        >
          <Clock className="h-3.5 w-3.5 text-[#60A5FA]" />
          <span>{formatLiveClockHeader(now)}</span>
        </div>

        {/* Segmented Tab Switcher: Dashboard | Analytics */}
        <nav
          aria-label="Primary view switcher"
          className="order-3 flex w-full items-center rounded-full border border-white/[0.08] bg-[#12151E] p-1 sm:order-2 sm:w-auto"
        >
          <button
            type="button"
            onClick={() => onChangeTab('dashboard')}
            aria-current={activeTab === 'dashboard' ? 'page' : undefined}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition sm:flex-initial cursor-pointer ${
              activeTab === 'dashboard'
                ? 'bg-[#1B2A4A] text-[#60A5FA] shadow-[inset_0_0_0_1px_rgba(59,130,246,0.45)]'
                : 'text-[#8A94A6] hover:text-white'
            }`}
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('analytics')}
            aria-current={activeTab === 'analytics' ? 'page' : undefined}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition sm:flex-initial cursor-pointer ${
              activeTab === 'analytics'
                ? 'bg-[#1B2A4A] text-[#60A5FA] shadow-[inset_0_0_0_1px_rgba(59,130,246,0.45)]'
                : 'text-[#8A94A6] hover:text-white'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            <span>Analytics</span>
          </button>
        </nav>

        <div className="order-2 flex flex-wrap items-center gap-2.5 sm:order-3">
          <button
            type="button"
            onClick={onOpenReport}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-[#12151E] px-3.5 py-1.5 text-xs font-medium text-[#CBD5E1] transition hover:border-[#3B82F6]/40 hover:text-white cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>Generate Report</span>
          </button>

          <button
            type="button"
            onClick={() => onSwitchProfession(profession === 'job' ? 'business' : 'job')}
            title="Switch profession mode"
            aria-label={`Profession: ${profession === 'job' ? 'Job' : 'Business'}. Click to switch mode.`}
            className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] bg-[#12151E] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] transition hover:border-[#3B82F6]/40 hover:text-white cursor-pointer"
          >
            {profession === 'job' ? (
              <Briefcase className="h-3.5 w-3.5 text-[#60A5FA]" />
            ) : (
              <Building2 className="h-3.5 w-3.5 text-[#34D399]" />
            )}
            <span className="text-[#8A94A6]">Profession:</span>
            <span className={profession === 'job' ? 'text-[#93C5FD]' : 'text-[#6EE7B7]'}>
              {profession === 'job' ? 'Job' : 'Business'}
            </span>
          </button>
          {username ? (
            <>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#12151E] px-3.5 py-1.5 text-xs font-medium text-[#E5E7EB]">
                <Cloud
                  className={`h-3.5 w-3.5 ${
                    isSyncing ? 'animate-pulse text-[#60A5FA]' : 'text-[#34D399]'
                  }`}
                />
                <span>Welcome, {username}</span>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-[#12151E] px-3.5 py-1.5 text-xs font-medium text-[#9CA3AF] transition hover:border-[#FB7185]/40 hover:text-[#FB7185] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-2 rounded-full border border-[#3B82F6]/40 bg-[#142038] px-4 py-1.5 text-xs font-semibold text-[#60A5FA] transition hover:border-[#60A5FA]/70 hover:bg-[#1B2A4A] cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign In / Register</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-[34px]">
            Money Management
          </h1>
          <p className="mt-1 text-sm text-[#8A94A6]">
            {profession === 'business' ? 'Business workspace (Phase 1)' : 'Helps to spend money wisely'}
          </p>
        </div>

        {profession === 'job' ? (<div className="flex flex-wrap items-center gap-3">
        {/* Editable Monthly Income Pill */}
        <div className="rounded-2xl border border-[#3B82F6]/35 bg-[#12151E] px-4 py-2.5 shadow-[0_0_24px_rgba(59,130,246,0.12)] transition-colors hover:border-[#3B82F6]/55">
          <div className="text-[10px] font-semibold tracking-[0.12em] text-[#8A94A6] uppercase">
            Monthly Income
          </div>

          {isEditingIncome ? (
            <form onSubmit={handleIncomeSubmit} className="mt-0.5 flex items-center gap-1.5">
              <span className="text-lg font-bold text-[#8A94A6]">₹</span>
              <input
                ref={incomeInputRef}
                type="number"
                min={0}
                step={500}
                aria-label="Monthly Income"
                value={incomeDraft}
                onChange={(e) => setIncomeDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    cancelIncomeEdit();
                  }
                }}
                className="w-28 rounded-lg border border-[#3B82F6]/50 bg-[#090A0F] px-2 py-0.5 text-lg font-bold text-white tabular-nums outline-none focus:border-[#60A5FA]"
              />
              <button
                type="submit"
                aria-label="Save monthly income"
                className="rounded-md p-1 text-[#34D399] transition hover:bg-white/5 cursor-pointer"
              >
                <Check className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={cancelIncomeEdit}
                aria-label="Cancel editing monthly income"
                className="rounded-md p-1 text-[#8A94A6] transition hover:bg-white/5 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setIncomeDraft(String(monthlyIncome.amount));
                onEditingIncomeChange(true);
              }}
              className="mt-0.5 flex items-center gap-3 text-left cursor-pointer group"
              title="Click to edit monthly income"
            >
              <span className="text-xl font-bold text-white tabular-nums">
                {formatINR(monthlyIncome.amount)}
              </span>
              <Pencil className="h-3.5 w-3.5 text-[#60A5FA] transition group-hover:scale-110" />
            </button>
          )}
        </div>

        {/* Interactive Split Rule Pill + Popover */}
        <div className="relative" ref={rulePopoverRef}>
          <button
            type="button"
            onClick={() => {
              setDraftRule(splitRule);
              setRuleOpen(!isRuleOpen);
            }}
            aria-expanded={isRuleOpen}
            className="flex items-center gap-2.5 rounded-full border border-white/[0.09] bg-[#12151E] px-4 py-3 text-sm font-medium text-[#E5E7EB] tabular-nums transition hover:border-white/20 hover:bg-[#171B26] cursor-pointer"
          >
            <span>
              Rule: {splitRule.needs} / {splitRule.wants} / {splitRule.savings}
            </span>
            <Pencil className="h-3.5 w-3.5 text-[#60A5FA]" />
          </button>

          {isRuleOpen && (
            <div
              role="dialog"
              aria-label="Customize budget split rule"
              className="absolute right-0 z-30 mt-3 w-80 rounded-2xl border border-white/10 bg-[#12151E] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">Customize Split Rule</h2>
                  <p className="mt-0.5 text-xs text-[#8A94A6]">
                    Percentages must total exactly 100%
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRuleOpen(false);
                    setDraftRule(splitRule);
                  }}
                  aria-label="Close split rule editor"
                  className="rounded-lg p-1 text-[#8A94A6] transition hover:bg-white/5 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {RULE_PRESETS.map((preset) => {
                  const isActive =
                    draftRule.needs === preset.rule.needs &&
                    draftRule.wants === preset.rule.wants &&
                    draftRule.savings === preset.rule.savings;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        const next = { ...preset.rule };
                        setDraftRule(next);
                      }}
                      className={`rounded-full border px-2.5 py-1 text-xs tabular-nums whitespace-nowrap transition cursor-pointer ${
                        isActive
                          ? 'border-[#3B82F6]/50 bg-[#142038] text-[#60A5FA]'
                          : 'border-white/[0.08] bg-[#090A0F] text-[#9CA3AF] hover:border-[#3B82F6]/40 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleRuleSubmit} className="mt-4 space-y-3">
                <div className="space-y-2.5">
                  <label className="flex items-center justify-between gap-3 text-sm">
                    <div>
                      <span className="font-medium text-[#FB7185]">Needs</span>
                      <span className="ml-2 text-xs text-[#8A94A6] tabular-nums">
                        {formatINR(previewTargets.needsTarget)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={draftRule.needs}
                        onChange={(e) => handleRuleFieldChange('needs', e.target.value)}
                        className="w-16 rounded-lg border border-white/10 bg-[#090A0F] px-2.5 py-1.5 text-right text-sm font-semibold text-white tabular-nums outline-none focus:border-[#FB7185]"
                      />
                      <span className="text-xs text-[#8A94A6]">%</span>
                    </div>
                  </label>

                  <label className="flex items-center justify-between gap-3 text-sm">
                    <div>
                      <span className="font-medium text-[#34D399]">Wants</span>
                      <span className="ml-2 text-xs text-[#8A94A6] tabular-nums">
                        {formatINR(previewTargets.wantsTarget)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={draftRule.wants}
                        onChange={(e) => handleRuleFieldChange('wants', e.target.value)}
                        className="w-16 rounded-lg border border-white/10 bg-[#090A0F] px-2.5 py-1.5 text-right text-sm font-semibold text-white tabular-nums outline-none focus:border-[#34D399]"
                      />
                      <span className="text-xs text-[#8A94A6]">%</span>
                    </div>
                  </label>

                  <label className="flex items-center justify-between gap-3 text-sm">
                    <div>
                      <span className="font-medium text-[#818CF8]">Savings</span>
                      <span className="ml-2 text-xs text-[#8A94A6] tabular-nums">
                        {formatINR(previewTargets.savingsTarget)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={draftRule.savings}
                        onChange={(e) => handleRuleFieldChange('savings', e.target.value)}
                        className="w-16 rounded-lg border border-white/10 bg-[#090A0F] px-2.5 py-1.5 text-right text-sm font-semibold text-white tabular-nums outline-none focus:border-[#818CF8]"
                      />
                      <span className="text-xs text-[#8A94A6]">%</span>
                    </div>
                  </label>
                </div>

                <div className="flex items-center justify-between border-t border-white/[0.08] pt-3 text-xs">
                  <span className="text-[#8A94A6]">Total Allocation</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      isRuleValid ? 'text-[#34D399]' : 'text-[#FB7185]'
                    }`}
                  >
                    {ruleTotal}% {isRuleValid ? '• Valid' : '• Must equal 100%'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  {(() => {
                    const isLastUsedActive =
                      draftRule.needs === lastUsedRule.needs &&
                      draftRule.wants === lastUsedRule.wants &&
                      draftRule.savings === lastUsedRule.savings;
                    return (
                      <button
                        type="button"
                        onClick={() => setDraftRule({ ...lastUsedRule })}
                        className={`rounded-full border px-2.5 py-1 text-[11px] tabular-nums whitespace-nowrap transition cursor-pointer ${
                          isLastUsedActive
                            ? 'border-[#3B82F6]/50 bg-[#142038] text-[#60A5FA]'
                            : 'border-white/[0.08] bg-[#090A0F] text-[#9CA3AF] hover:border-[#3B82F6]/40 hover:text-white'
                        }`}
                        title="Apply last used rule"
                        aria-label={`Apply last used rule ${lastUsedRule.needs} / ${lastUsedRule.wants} / ${lastUsedRule.savings}`}
                      >
                        Last used: {lastUsedRule.needs} / {lastUsedRule.wants} / {lastUsedRule.savings}
                      </button>
                    );
                  })()}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRuleOpen(false);
                        setDraftRule(splitRule);
                      }}
                      className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#8A94A6] transition hover:bg-white/5 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!isRuleValid}
                      className="rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                    >
                      Apply Rule
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}
        </div>
        </div>) : <div />}
      </div>
    </header>
  );
}
