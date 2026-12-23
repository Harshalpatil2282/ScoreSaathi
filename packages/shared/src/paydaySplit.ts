export type PaydayBucketKey =
  | 'PAY_NOW'
  | 'SET_ASIDE_AUTOPAY'
  | 'CREDIT_HEALTH_BOOST';

export interface PaydayActionInput {
  id: string;
  accountId?: string;
  lenderName: string;
  maskedAccountNumber: string;
  accountType?: string;
  stepCategory: string;
  recommendedAmount: number;
  actualPaidAmount?: number | null;
  dueDate: string | null;
  suggestedPaymentDate: string;
  priority: string;
  status: 'PENDING' | 'COMPLETED' | 'PARTIAL' | 'SKIPPED';
}

export interface PaydayChecklistItem {
  id: string;
  lenderName: string;
  maskedAccountNumber: string;
  stepCategory: string;
  recommendedAmount: number;
  remainingToPay: number;
  alreadyPaidAmount: number;
  dueDate: string | null;
  suggestedPaymentDate: string;
  priority: string;
  status: 'PENDING' | 'COMPLETED' | 'PARTIAL' | 'SKIPPED';
  bucket: PaydayBucketKey;
  timingNote: string;
  copyText: string;
}

export interface PaydayBucketSummary {
  key: PaydayBucketKey;
  title: string;
  subtitle: string;
  totalRecommended: number;
  totalRemaining: number;
  itemCount: number;
  pendingCount: number;
  items: PaydayChecklistItem[];
}

export interface PaydaySplitResult {
  salaryDayOfMonth: number;
  currentPaydayDate: string; // YYYY-MM-DD
  nextPaydayDate: string; // YYYY-MM-DD (exclusive next salary date)
  cycleEndDate: string; // YYYY-MM-DD (day before next payday)
  daysUntilNextPayday: number;
  monthlyBudget: number;
  mandatoryTotal: number;
  isBudgetSufficient: boolean;
  shortfallAmount: number;
  totalPlannedActive: number;
  totalAlreadyPaid: number;
  totalRemainingToPay: number;
  unallocatedBudgetBuffer: number;
  completionPct: number;
  reconciled: boolean;
  buckets: PaydayBucketSummary[];
  warnings: string[];
  copySummaryText: string;
}

function toPaise(amount: number | null | undefined): number {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return 0;
  return Math.max(0, Math.round(amount * 100));
}

function fromPaise(paise: number): number {
  if (!Number.isFinite(paise)) return 0;
  const val = Math.round(paise) / 100;
  return val === 0 ? 0 : val;
}

function daysInMonthUtc(year: number, monthIndex0: number): number {
  return new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
}

function formatIsoUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDaysIso(iso: string, days: number): string {
  const dt = new Date(`${iso}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatIsoUtc(dt);
}

function diffCalendarDays(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

function clampSalaryDay(day?: number | null): number {
  if (day === undefined || day === null || !Number.isFinite(day)) return 1;
  return Math.min(31, Math.max(1, Math.round(day)));
}

/**
 * Resolves the actual salary date for a given year/month, clamping 29/30/31
 * safely to the last valid day of shorter months (e.g., Feb 28 or leap Feb 29).
 */
export function resolvePaydayInMonth(year: number, monthIndex0: number, salaryDay: number): string {
  const clamped = clampSalaryDay(salaryDay);
  const actualDay = Math.min(clamped, daysInMonthUtc(year, monthIndex0));
  return formatIsoUtc(new Date(Date.UTC(year, monthIndex0, actualDay)));
}

/**
 * Computes the active salary cycle window [currentPaydayDate, nextPaydayDate)
 * containing `asOfDateIso`.
 */
export function resolveSalaryCycle(
  salaryDayOfMonth: number,
  asOfDateIso: string,
): {
  salaryDayOfMonth: number;
  currentPaydayDate: string;
  nextPaydayDate: string;
  cycleEndDate: string;
  daysUntilNextPayday: number;
} {
  const day = clampSalaryDay(salaryDayOfMonth);
  const cleanAsOf = /^\d{4}-\d{2}-\d{2}$/.test(asOfDateIso.slice(0, 10))
    ? asOfDateIso.slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const ref = new Date(`${cleanAsOf}T00:00:00Z`);
  const y = ref.getUTCFullYear();
  const m = ref.getUTCMonth();

  const thisMonthPayday = resolvePaydayInMonth(y, m, day);
  let currentPaydayDate: string;
  let nextPaydayDate: string;

  if (cleanAsOf >= thisMonthPayday) {
    currentPaydayDate = thisMonthPayday;
    const ny = m === 11 ? y + 1 : y;
    const nm = m === 11 ? 0 : m + 1;
    nextPaydayDate = resolvePaydayInMonth(ny, nm, day);
  } else {
    nextPaydayDate = thisMonthPayday;
    const py = m === 0 ? y - 1 : y;
    const pm = m === 0 ? 11 : m - 1;
    currentPaydayDate = resolvePaydayInMonth(py, pm, day);
  }

  return {
    salaryDayOfMonth: day,
    currentPaydayDate,
    nextPaydayDate,
    cycleEndDate: addDaysIso(nextPaydayDate, -1),
    daysUntilNextPayday: Math.max(0, diffCalendarDays(cleanAsOf, nextPaydayDate)),
  };
}

function humanizeStep(step: string): string {
  return step
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatInrPlain(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

/**
 * Feature #5: Deterministic "Payday Split Checklist" (Salary-Date Auto-Pilot).
 *
 * Groups a PaymentPlan's actions into 3 crystal-clear salary-day buckets:
 *   1. PAY_NOW             — Overdue clearance OR mandatory/suggested date within 7 days of today
 *   2. SET_ASIDE_AUTOPAY   — Mandatory EMIs & minimum dues scheduled later in this cycle
 *   3. CREDIT_HEALTH_BOOST — Surplus utilisation-reduction & high-APR extra payments
 *
 * Reconciles every rupee in exact integer paise (zero floating-point drift).
 */
export function buildPaydaySplitChecklist(params: {
  planName: string;
  monthlyBudget: number;
  mandatoryTotal?: number;
  isBudgetSufficient?: boolean;
  shortfallAmount?: number;
  salaryDayOfMonth: number;
  asOfDate?: string; // YYYY-MM-DD override for deterministic testing
  payNowWindowDays?: number;
  actions: PaydayActionInput[];
}): PaydaySplitResult {
  const asOfIso = (params.asOfDate ?? new Date().toISOString().slice(0, 10)).slice(0, 10);
  const windowDays = Math.min(20, Math.max(1, Math.round(params.payNowWindowDays ?? 7)));
  const payNowCutoffIso = addDaysIso(asOfIso, windowDays);
  const cycle = resolveSalaryCycle(params.salaryDayOfMonth, asOfIso);

  const budgetPaise = toPaise(params.monthlyBudget);
  const mandatoryPaise = toPaise(params.mandatoryTotal);
  const shortfallPaise = toPaise(params.shortfallAmount);
  const isBudgetSufficient = params.isBudgetSufficient ?? budgetPaise >= mandatoryPaise;

  const warnings: string[] = [];
  if (!isBudgetSufficient && shortfallPaise > 0) {
    warnings.push(
      `Budget shortfall of ${formatInrPlain(fromPaise(shortfallPaise))}: your monthly budget (${formatInrPlain(fromPaise(budgetPaise))}) does not cover mandatory dues (${formatInrPlain(fromPaise(mandatoryPaise))}). Contact lenders promptly before payday.`,
    );
  }

  const bucketItems: Record<PaydayBucketKey, PaydayChecklistItem[]> = {
    PAY_NOW: [],
    SET_ASIDE_AUTOPAY: [],
    CREDIT_HEALTH_BOOST: [],
  };

  let totalPlannedActivePaise = 0;
  let totalAlreadyPaidPaise = 0;
  let totalRemainingPaise = 0;

  for (const act of params.actions) {
    if (act.status === 'SKIPPED') continue;

    const recPaise = toPaise(act.recommendedAmount);
    if (recPaise <= 0) continue;

    let paidPaise = 0;
    if (act.status === 'COMPLETED') {
      paidPaise = act.actualPaidAmount !== null && act.actualPaidAmount !== undefined
        ? Math.min(recPaise, toPaise(act.actualPaidAmount))
        : recPaise;
    } else if (act.status === 'PARTIAL') {
      paidPaise = Math.min(recPaise, toPaise(act.actualPaidAmount));
    }

    const remPaise = Math.max(0, recPaise - paidPaise);

    totalPlannedActivePaise += recPaise;
    totalAlreadyPaidPaise += paidPaise;
    totalRemainingPaise += remPaise;

    const isOverdue = act.stepCategory === 'OVERDUE_CLEARANCE';
    const isMandatory =
      act.stepCategory === 'MANDATORY_EMI' || act.stepCategory === 'MANDATORY_MIN_DUE';
    const effectiveDate = (act.suggestedPaymentDate || act.dueDate || asOfIso).slice(0, 10);

    let bucket: PaydayBucketKey;
    let timingNote: string;

    if (isOverdue) {
      bucket = 'PAY_NOW';
      timingNote = 'Overdue clearance — pay first on payday';
    } else if (!isMandatory) {
      bucket = 'CREDIT_HEALTH_BOOST';
      timingNote = act.stepCategory === 'UTILISATION_REDUCTION'
        ? 'Extra card payment to reduce utilisation toward target'
        : 'Extra payment toward highest interest-rate balance';
    } else if (effectiveDate <= payNowCutoffIso) {
      bucket = 'PAY_NOW';
      timingNote = effectiveDate < asOfIso
        ? `Past suggested date (${effectiveDate}) — pay right away`
        : `Scheduled within next ${windowDays} days (${effectiveDate})`;
    } else {
      bucket = 'SET_ASIDE_AUTOPAY';
      timingNote = act.dueDate
        ? `Keep aside for due date ${act.dueDate}`
        : `Keep aside for ${effectiveDate}`;
    }

    const amountDisplay = formatInrPlain(fromPaise(remPaise > 0 ? remPaise : recPaise));
    bucketItems[bucket].push({
      id: act.id,
      lenderName: act.lenderName,
      maskedAccountNumber: act.maskedAccountNumber,
      stepCategory: act.stepCategory,
      recommendedAmount: fromPaise(recPaise),
      remainingToPay: fromPaise(remPaise),
      alreadyPaidAmount: fromPaise(paidPaise),
      dueDate: act.dueDate,
      suggestedPaymentDate: act.suggestedPaymentDate,
      priority: act.priority,
      status: act.status,
      bucket,
      timingNote,
      copyText: `${act.lenderName} (${act.maskedAccountNumber}) — ${humanizeStep(act.stepCategory)}: ${amountDisplay}${act.dueDate ? ` | Due: ${act.dueDate}` : ''}`,
    });
  }

  const bucketDefs: Array<{ key: PaydayBucketKey; title: string; subtitle: string }> = [
    {
      key: 'PAY_NOW',
      title: '1. Pay Immediately on Payday',
      subtitle: `Overdue items and dues within the next ${windowDays} days`,
    },
    {
      key: 'SET_ASIDE_AUTOPAY',
      title: '2. Keep Aside / Auto-Pay Later',
      subtitle: 'Mandatory EMIs and minimum dues coming up later in the cycle',
    },
    {
      key: 'CREDIT_HEALTH_BOOST',
      title: '3. Extra Credit-Health Boost',
      subtitle: 'Surplus transfers targeting high utilisation and high-APR debt',
    },
  ];

  const buckets: PaydayBucketSummary[] = bucketDefs.map((def) => {
    const items = bucketItems[def.key].sort((a, b) => {
      // Pending first, then earliest suggested date, then highest remaining amount
      const aDone = a.status === 'COMPLETED' ? 1 : 0;
      const bDone = b.status === 'COMPLETED' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      if (a.suggestedPaymentDate !== b.suggestedPaymentDate) {
        return a.suggestedPaymentDate.localeCompare(b.suggestedPaymentDate);
      }
      return b.remainingToPay - a.remainingToPay;
    });

    const totalRecP = items.reduce((s, i) => s + toPaise(i.recommendedAmount), 0);
    const totalRemP = items.reduce((s, i) => s + toPaise(i.remainingToPay), 0);

    return {
      key: def.key,
      title: def.title,
      subtitle: def.subtitle,
      totalRecommended: fromPaise(totalRecP),
      totalRemaining: fromPaise(totalRemP),
      itemCount: items.length,
      pendingCount: items.filter((i) => i.status !== 'COMPLETED').length,
      items,
    };
  });

  // Strict paise reconciliation invariant
  const bucketSumRemainingPaise = buckets.reduce((s, b) => s + toPaise(b.totalRemaining), 0);
  const reconciled =
    bucketSumRemainingPaise === totalRemainingPaise &&
    totalAlreadyPaidPaise + totalRemainingPaise === totalPlannedActivePaise;

  const unallocatedBufferPaise = Math.max(0, budgetPaise - totalPlannedActivePaise);
  const completionPct =
    totalPlannedActivePaise > 0
      ? Math.round((totalAlreadyPaidPaise / totalPlannedActivePaise) * 100)
      : 100;

  if (totalPlannedActivePaise === 0 && isBudgetSufficient) {
    warnings.push('No active pending or completed payments were found in this plan.');
  }

  // Build crisp copyable plain-text checklist for Notes / WhatsApp
  const summaryLines: string[] = [
    `ScoreSaathi Payday Split Checklist — ${params.planName}`,
    `Salary Day: ${cycle.salaryDayOfMonth} | Cycle: ${cycle.currentPaydayDate} to ${cycle.cycleEndDate}`,
    `Monthly Budget: ${formatInrPlain(fromPaise(budgetPaise))} | Still to Transfer: ${formatInrPlain(fromPaise(totalRemainingPaise))}`,
    '',
  ];

  for (const b of buckets) {
    if (b.items.length === 0) continue;
    summaryLines.push(`${b.title} (Remaining: ${formatInrPlain(b.totalRemaining)})`);
    for (const item of b.items) {
      const mark = item.status === 'COMPLETED' ? '[PAID]' : '[ ]';
      summaryLines.push(`  ${mark} ${item.copyText}`);
    }
    summaryLines.push('');
  }

  if (unallocatedBufferPaise > 0) {
    summaryLines.push(`Safe Leftover Buffer: ${formatInrPlain(fromPaise(unallocatedBufferPaise))}`);
  }
  summaryLines.push('Always verify final payable amounts on official lender statements.');

  return {
    salaryDayOfMonth: cycle.salaryDayOfMonth,
    currentPaydayDate: cycle.currentPaydayDate,
    nextPaydayDate: cycle.nextPaydayDate,
    cycleEndDate: cycle.cycleEndDate,
    daysUntilNextPayday: cycle.daysUntilNextPayday,
    monthlyBudget: fromPaise(budgetPaise),
    mandatoryTotal: fromPaise(mandatoryPaise),
    isBudgetSufficient,
    shortfallAmount: fromPaise(shortfallPaise),
    totalPlannedActive: fromPaise(totalPlannedActivePaise),
    totalAlreadyPaid: fromPaise(totalAlreadyPaidPaise),
    totalRemainingToPay: fromPaise(totalRemainingPaise),
    unallocatedBudgetBuffer: fromPaise(unallocatedBufferPaise),
    completionPct,
    reconciled,
    buckets,
    warnings,
    copySummaryText: summaryLines.join('\n'),
  };
}
