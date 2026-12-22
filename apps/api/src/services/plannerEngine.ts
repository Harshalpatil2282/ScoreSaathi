import {
  MANDATORY_DISCLAIMERS,
  RBI_REPORTING_DEFAULTS,
  type PaymentPlanResult,
  type PlannedActionItem,
  type PlannerAccountInput,
} from '@scoresaathi/shared';
import { calcUtilisationPct, fromPaise, roundPercent, toPaise } from '../utils/money.js';

interface InternalAccountState {
  input: PlannerAccountInput;
  balancePaise: number;
  limitPaise: number;
  overduePaise: number;
  minDuePaise: number;
  emiPaise: number;
  apr: number;
  dueDateIso: string | null;
}

function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
}

function formatDateUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDaysUtc(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return formatDateUtc(d);
}

/**
 * Generates upcoming reporting reference dates based on configurable RBI calendar rules
 * (defaults to verified July 1, 2026 weekly incremental schedule: 9, 16, 23, month-end).
 */
export function buildReportingReferenceDates(
  startDateIso: string,
  referenceDays: readonly number[] = RBI_REPORTING_DEFAULTS.WEEKLY_SCHEDULE.referenceDays,
  monthsAhead = 2,
): string[] {
  const start = new Date(`${startDateIso}T00:00:00Z`);
  const dates: string[] = [];

  for (let mOffset = 0; mOffset < monthsAhead; mOffset++) {
    const base = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + mOffset, 1));
    const y = base.getUTCFullYear();
    const m = base.getUTCMonth();
    const maxDay = daysInMonth(y, m);

    for (const refDay of referenceDays) {
      const actualDay = refDay === -1 ? maxDay : Math.min(refDay, maxDay);
      const dt = new Date(Date.UTC(y, m, actualDay));
      const iso = formatDateUtc(dt);
      if (iso >= startDateIso) {
        dates.push(iso);
      }
    }
  }

  return Array.from(new Set(dates)).sort();
}

function resolveDueDate(acct: PlannerAccountInput, startDateIso: string): string | null {
  if (acct.dueDate) return acct.dueDate.slice(0, 10);
  if (!acct.dueDayOfMonth) return null;

  const start = new Date(`${startDateIso}T00:00:00Z`);
  let y = start.getUTCFullYear();
  let m = start.getUTCMonth();
  let d = Math.min(acct.dueDayOfMonth, daysInMonth(y, m));
  let candidate = new Date(Date.UTC(y, m, d));

  if (formatDateUtc(candidate) < startDateIso) {
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
    d = Math.min(acct.dueDayOfMonth, daysInMonth(y, m));
    candidate = new Date(Date.UTC(y, m, d));
  }
  return formatDateUtc(candidate);
}

function findNextReportingDate(targetIso: string, reportingDates: string[]): string | null {
  return reportingDates.find((d) => d >= targetIso) ?? reportingDates[reportingDates.length - 1] ?? null;
}

function suggestPaymentDate(dueDateIso: string | null, startDateIso: string, reportingDates: string[]): string {
  if (dueDateIso) {
    // Recommend paying 3 calendar days prior to due date, but never earlier than startDate
    const bufferDate = addDaysUtc(dueDateIso, -3);
    return bufferDate >= startDateIso ? bufferDate : startDateIso;
  }
  // If no explicit due date, suggest 3 days before the next reporting reference date
  const nextRef = findNextReportingDate(startDateIso, reportingDates);
  if (nextRef) {
    const bufferDate = addDaysUtc(nextRef, -3);
    return bufferDate >= startDateIso ? bufferDate : startDateIso;
  }
  return startDateIso;
}

/**
 * Deterministic 5-Step Smart Budget-Based Payment Planner.
 * Uses exact integer paise arithmetic — NEVER invokes Gemini for calculations.
 */
export function generatePaymentPlan(params: {
  monthlyBudget: number;
  targetUtilisationPct?: number;
  planningStartDate?: string;
  referenceDays?: readonly number[];
  accounts: PlannerAccountInput[];
}): PaymentPlanResult {
  const targetUtilPct = params.targetUtilisationPct ?? 30;
  const startDateIso = (params.planningStartDate ?? new Date().toISOString().slice(0, 10)).slice(0, 10);
  const referenceDays = params.referenceDays ?? RBI_REPORTING_DEFAULTS.WEEKLY_SCHEDULE.referenceDays;
  const reportingReferenceDates = buildReportingReferenceDates(startDateIso, referenceDays, 2);

  const warnings: string[] = [];
  const budgetPaise = Math.max(0, toPaise(params.monthlyBudget));

  // Filter active/non-closed accounts with balances, EMIs, minimums, or overdue amounts
  const states: InternalAccountState[] = params.accounts
    .filter((a) => a.accountStatus !== 'CLOSED')
    .filter(
      (a) =>
        toPaise(a.currentBalance) > 0 ||
        toPaise(a.overdueAmount) > 0 ||
        toPaise(a.minimumDue) > 0 ||
        toPaise(a.emiAmount) > 0,
    )
    .map((input) => ({
      input,
      balancePaise: Math.max(0, toPaise(input.currentBalance)),
      limitPaise: input.creditLimit !== null ? Math.max(0, toPaise(input.creditLimit)) : 0,
      overduePaise: Math.max(0, toPaise(input.overdueAmount)),
      minDuePaise: Math.max(0, toPaise(input.minimumDue)),
      emiPaise: Math.max(0, toPaise(input.emiAmount)),
      apr: input.interestRateApr !== null && Number.isFinite(input.interestRateApr) ? input.interestRateApr : 0,
      dueDateIso: resolveDueDate(input, startDateIso),
    }));

  // Baseline card utilisation
  const initialCardLimitPaise = states
    .filter((s) => s.input.accountType === 'CREDIT_CARD' && s.limitPaise > 0)
    .reduce((sum, s) => sum + s.limitPaise, 0);
  const initialCardBalancePaise = states
    .filter((s) => s.input.accountType === 'CREDIT_CARD' && s.limitPaise > 0)
    .reduce((sum, s) => sum + s.balancePaise, 0);
  const currentCardUtilisationPct =
    initialCardLimitPaise > 0 ? roundPercent((initialCardBalancePaise / initialCardLimitPaise) * 100) : null;

  const initialTotalOutstandingPaise = states.reduce((sum, s) => sum + s.balancePaise, 0);

  if (states.length === 0) {
    return {
      monthlyBudget: fromPaise(budgetPaise),
      targetUtilisationPct: targetUtilPct,
      mandatoryTotal: 0,
      surplusAfterMandatory: fromPaise(budgetPaise),
      isBudgetSufficient: true,
      shortfallAmount: 0,
      totalPlannedPayment: 0,
      unallocatedAmount: fromPaise(budgetPaise),
      projectedTotalOutstanding: 0,
      projectedCardUtilisationPct: initialCardLimitPaise > 0 ? 0 : null,
      currentCardUtilisationPct,
      warnings: ['No active outstanding balances, EMIs, or minimum dues were found to allocate.'],
      disclaimers: [MANDATORY_DISCLAIMERS.PLANNER],
      actions: [],
      reportingReferenceDates: reportingReferenceDates.slice(0, 6),
    };
  }

  // Flag missing credit limits clearly
  for (const s of states) {
    if (s.input.accountType === 'CREDIT_CARD' && s.limitPaise <= 0) {
      warnings.push(
        `${s.input.lenderName} (${s.input.maskedAccountNumber}) has a zero or missing credit limit. Utilisation reduction cannot be computed accurately for this card.`,
      );
    }
  }

  // -------------------------------------------------------------------------
  // STEP 1: Calculate mandatory EMIs and credit card minimum dues (ordered by due date)
  // -------------------------------------------------------------------------
  const mandatoryItems: Array<{
    state: InternalAccountState;
    amountPaise: number;
    category: 'MANDATORY_EMI' | 'MANDATORY_MIN_DUE';
  }> = [];

  for (const s of states) {
    if (s.emiPaise > 0) {
      const cap = s.balancePaise > 0 ? Math.min(s.emiPaise, s.balancePaise) : s.emiPaise;
      mandatoryItems.push({ state: s, amountPaise: cap, category: 'MANDATORY_EMI' });
    }
    if (s.minDuePaise > 0) {
      const remainingAfterEmi = Math.max(0, s.balancePaise - (s.emiPaise > 0 ? Math.min(s.emiPaise, s.balancePaise) : 0));
      const cap = s.balancePaise > 0 ? Math.min(s.minDuePaise, remainingAfterEmi) : s.minDuePaise;
      if (cap > 0) {
        mandatoryItems.push({ state: s, amountPaise: cap, category: 'MANDATORY_MIN_DUE' });
      }
    }
  }

  mandatoryItems.sort((a, b) => {
    const ad = a.state.dueDateIso ?? '9999-12-31';
    const bd = b.state.dueDateIso ?? '9999-12-31';
    if (ad !== bd) return ad.localeCompare(bd);
    return a.state.input.lenderName.localeCompare(b.state.input.lenderName);
  });

  const mandatoryTotalPaise = mandatoryItems.reduce((sum, item) => sum + item.amountPaise, 0);

  // -------------------------------------------------------------------------
  // STEP 2: Check budget sufficiency — STOP normal allocation if shortfall exists
  // -------------------------------------------------------------------------
  if (budgetPaise < mandatoryTotalPaise) {
    const shortfallPaise = mandatoryTotalPaise - budgetPaise;
    warnings.push(
      `BUDGET SHORTFALL: Your monthly budget of ₹${fromPaise(budgetPaise).toLocaleString('en-IN')} is ₹${fromPaise(shortfallPaise).toLocaleString('en-IN')} short of mandatory EMIs and minimum dues (₹${fromPaise(mandatoryTotalPaise).toLocaleString('en-IN')}). Normal surplus planning has stopped. Contact the relevant lender(s) immediately to discuss restructuring, moratorium, or payment options.`,
    );

    return {
      monthlyBudget: fromPaise(budgetPaise),
      targetUtilisationPct: targetUtilPct,
      mandatoryTotal: fromPaise(mandatoryTotalPaise),
      surplusAfterMandatory: 0,
      isBudgetSufficient: false,
      shortfallAmount: fromPaise(shortfallPaise),
      totalPlannedPayment: 0,
      unallocatedAmount: fromPaise(budgetPaise),
      projectedTotalOutstanding: fromPaise(initialTotalOutstandingPaise),
      projectedCardUtilisationPct: currentCardUtilisationPct,
      currentCardUtilisationPct,
      warnings,
      disclaimers: [MANDATORY_DISCLAIMERS.PLANNER],
      actions: [],
      reportingReferenceDates: reportingReferenceDates.slice(0, 6),
    };
  }

  let remainingBudgetPaise = budgetPaise;
  const actions: PlannedActionItem[] = [];
  let sequenceOrder = 1;

  const pushAction = (
    s: InternalAccountState,
    amountPaise: number,
    stepCategory: PlannedActionItem['stepCategory'],
    priority: PlannedActionItem['priority'],
    reason: string,
    overrideSuggestedDate?: string,
  ) => {
    if (amountPaise <= 0) return;
    const beforePaise = s.balancePaise;
    const afterPaise = Math.max(0, beforePaise - amountPaise);
    const utilBefore = s.limitPaise > 0 && s.input.accountType === 'CREDIT_CARD'
      ? calcUtilisationPct(fromPaise(beforePaise), fromPaise(s.limitPaise))
      : null;
    const utilAfter = s.limitPaise > 0 && s.input.accountType === 'CREDIT_CARD'
      ? calcUtilisationPct(fromPaise(afterPaise), fromPaise(s.limitPaise))
      : null;

    s.balancePaise = afterPaise;
    remainingBudgetPaise -= amountPaise;

    const suggestedPaymentDate =
      overrideSuggestedDate ?? suggestPaymentDate(s.dueDateIso, startDateIso, reportingReferenceDates);
    const reportingReferenceDate = findNextReportingDate(suggestedPaymentDate, reportingReferenceDates);

    actions.push({
      accountId: s.input.id,
      lenderName: s.input.lenderName,
      maskedAccountNumber: s.input.maskedAccountNumber,
      accountType: s.input.accountType,
      stepCategory,
      recommendedAmount: fromPaise(amountPaise),
      reason,
      dueDate: s.dueDateIso,
      suggestedPaymentDate,
      reportingReferenceDate,
      balanceBefore: fromPaise(beforePaise),
      remainingBalanceAfter: fromPaise(afterPaise),
      utilisationBeforePct: utilBefore,
      expectedUtilisationAfterPct: utilAfter,
      priority,
      sequenceOrder: sequenceOrder++,
    });
  };

  // Reserve Step 1 mandatory payments
  for (const item of mandatoryItems) {
    const label = item.category === 'MANDATORY_EMI' ? 'mandatory EMI' : 'mandatory credit card minimum due';
    const dueInfo = item.state.dueDateIso ? ` (due ${item.state.dueDateIso})` : '';
    pushAction(
      item.state,
      item.amountPaise,
      item.category,
      'CRITICAL',
      `Reserved first as ${label}${dueInfo} to protect timely repayment status.`,
    );
    // Reduce overdue counter if minimum due covers part of it
    if (item.category === 'MANDATORY_MIN_DUE' && item.state.overduePaise > 0) {
      // Overdue is tracked explicitly separately so we don't double-count against remaining balance
      item.state.overduePaise = Math.min(item.state.overduePaise, item.state.balancePaise);
    }
  }

  const surplusAfterMandatoryPaise = remainingBudgetPaise;

  // -------------------------------------------------------------------------
  // STEP 3: Allocate surplus toward overdue amounts (largest overdue / earliest due first)
  // -------------------------------------------------------------------------
  const overdueAccounts = states
    .filter((s) => s.overduePaise > 0 && s.balancePaise > 0)
    .sort((a, b) => b.overduePaise - a.overduePaise);

  for (const s of overdueAccounts) {
    const neededPaise = Math.min(s.overduePaise, s.balancePaise);
    if (remainingBudgetPaise <= 0) {
      warnings.push(
        `UNCOVERED OVERDUE: ${s.input.lenderName} (${s.input.maskedAccountNumber}) still has ₹${fromPaise(neededPaise).toLocaleString('en-IN')} overdue, but no surplus budget remains after mandatory dues. Contact the lender to discuss repayment options.`,
      );
      continue;
    }
    const payPaise = Math.min(remainingBudgetPaise, neededPaise);
    if (payPaise > 0) {
      warnings.push(
        `${s.input.lenderName} (${s.input.maskedAccountNumber}) has ₹${fromPaise(s.overduePaise).toLocaleString('en-IN')} overdue. Overdue clearance is prioritised right after mandatory dues.`,
      );
      pushAction(
        s,
        payPaise,
        'OVERDUE_CLEARANCE',
        'CRITICAL',
        `Clears reported overdue amount to stop ongoing delinquency progression.`,
        startDateIso,
      );
      s.overduePaise = Math.max(0, s.overduePaise - payPaise);
      if (s.overduePaise > 0) {
        warnings.push(
          `PARTIAL OVERDUE COVERAGE: ₹${fromPaise(s.overduePaise).toLocaleString('en-IN')} overdue remains on ${s.input.lenderName} (${s.input.maskedAccountNumber}) after allocating all available surplus.`,
        );
      }
    }
  }

  // -------------------------------------------------------------------------
  // STEP 4: Prioritise credit cards with highest utilisation toward targetUtilPct
  //         Iterative allocation so highest-utilisation card is always reduced first.
  // -------------------------------------------------------------------------
  while (remainingBudgetPaise > 0) {
    const candidates = states
      .filter((s) => s.input.accountType === 'CREDIT_CARD' && s.limitPaise > 0 && s.balancePaise > 0)
      .map((s) => {
        const currentUtil = (s.balancePaise / s.limitPaise) * 100;
        const targetBalPaise = Math.floor((s.limitPaise * targetUtilPct) / 100);
        const excessPaise = s.balancePaise - targetBalPaise;
        return { state: s, currentUtil, excessPaise };
      })
      .filter((c) => c.excessPaise > 0)
      .sort((a, b) => {
        if (b.currentUtil !== a.currentUtil) return b.currentUtil - a.currentUtil;
        return b.state.apr - a.state.apr;
      });

    if (candidates.length === 0) break;

    const top = candidates[0];
    // Pay down to targetUtilPct (or as much as remaining budget allows)
    const payPaise = Math.min(remainingBudgetPaise, top.excessPaise);
    if (payPaise <= 0) break;

    pushAction(
      top.state,
      payPaise,
      'UTILISATION_REDUCTION',
      top.currentUtil >= 50 ? 'HIGH' : 'MEDIUM',
      `Highest card utilisation (${top.currentUtil.toFixed(1)}%). Directing surplus to reduce usage toward the adjustable ${targetUtilPct}% planning guideline.`,
    );
  }

  // -------------------------------------------------------------------------
  // STEP 5: Allocate any remaining surplus toward highest interest rate (APR) balances
  // -------------------------------------------------------------------------
  const interestCandidates = states
    .filter((s) => s.balancePaise > 0)
    .sort((a, b) => {
      if (b.apr !== a.apr) return b.apr - a.apr;
      // Tie-break: credit cards first, then smallest balance (avoids lingering balances)
      if (a.input.accountType === 'CREDIT_CARD' && b.input.accountType !== 'CREDIT_CARD') return -1;
      if (b.input.accountType === 'CREDIT_CARD' && a.input.accountType !== 'CREDIT_CARD') return 1;
      return a.balancePaise - b.balancePaise;
    });

  for (const s of interestCandidates) {
    if (remainingBudgetPaise <= 0) break;
    const payPaise = Math.min(remainingBudgetPaise, s.balancePaise);
    if (payPaise > 0) {
      const rateNote = s.apr > 0 ? ` (${s.apr.toFixed(1)}% APR)` : ' (APR not provided; prioritised by account type)';
      pushAction(
        s,
        payPaise,
        'HIGH_INTEREST',
        s.apr >= 24 ? 'HIGH' : 'MEDIUM',
        `Remaining surplus allocated to highest interest-rate balance${rateNote} to lower ongoing finance charges.`,
      );
    }
  }

  // Projected totals
  const totalPlannedPaise = budgetPaise - remainingBudgetPaise;
  const projectedTotalOutstandingPaise = states.reduce((sum, s) => sum + s.balancePaise, 0);
  const projectedCardBalancePaise = states
    .filter((s) => s.input.accountType === 'CREDIT_CARD' && s.limitPaise > 0)
    .reduce((sum, s) => sum + s.balancePaise, 0);
  const projectedCardUtilisationPct =
    initialCardLimitPaise > 0 ? roundPercent((projectedCardBalancePaise / initialCardLimitPaise) * 100) : null;

  return {
    monthlyBudget: fromPaise(budgetPaise),
    targetUtilisationPct: targetUtilPct,
    mandatoryTotal: fromPaise(mandatoryTotalPaise),
    surplusAfterMandatory: fromPaise(surplusAfterMandatoryPaise),
    isBudgetSufficient: true,
    shortfallAmount: 0,
    totalPlannedPayment: fromPaise(totalPlannedPaise),
    unallocatedAmount: fromPaise(remainingBudgetPaise),
    projectedTotalOutstanding: fromPaise(projectedTotalOutstandingPaise),
    projectedCardUtilisationPct,
    currentCardUtilisationPct,
    warnings,
    disclaimers: [
      MANDATORY_DISCLAIMERS.PLANNER,
      RBI_REPORTING_DEFAULTS.WEEKLY_SCHEDULE.disclaimer,
    ],
    actions,
    reportingReferenceDates: reportingReferenceDates.slice(0, 6),
  };
}
