import { describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  buildPaydaySplitChecklist,
  resolvePaydayInMonth,
  resolveSalaryCycle,
  type PaydayActionInput,
} from '@scoresaathi/shared';
import { createApp } from '../src/app.js';

const sampleActions: PaydayActionInput[] = [
  {
    id: 'a-overdue',
    lenderName: 'HDFC Bank',
    maskedAccountNumber: 'XXXX-4521',
    stepCategory: 'OVERDUE_CLEARANCE',
    recommendedAmount: 4500,
    dueDate: '2026-12-28',
    suggestedPaymentDate: '2026-12-28',
    priority: 'CRITICAL',
    status: 'PENDING',
  },
  {
    id: 'a-soon',
    lenderName: 'HDFC Bank',
    maskedAccountNumber: 'XXXX-4521',
    stepCategory: 'MANDATORY_MIN_DUE',
    recommendedAmount: 5200,
    dueDate: '2026-12-06',
    suggestedPaymentDate: '2026-12-03',
    priority: 'CRITICAL',
    status: 'PENDING',
  },
  {
    id: 'a-later',
    lenderName: 'Axis Bank',
    maskedAccountNumber: 'PL-3319',
    stepCategory: 'MANDATORY_EMI',
    recommendedAmount: 11250,
    dueDate: '2026-12-20',
    suggestedPaymentDate: '2026-12-17',
    priority: 'CRITICAL',
    status: 'PENDING',
  },
  {
    id: 'a-boost',
    lenderName: 'ICICI Bank',
    maskedAccountNumber: 'XXXX-8890',
    stepCategory: 'UTILISATION_REDUCTION',
    recommendedAmount: 9050,
    dueDate: '2026-12-18',
    suggestedPaymentDate: '2026-12-15',
    priority: 'HIGH',
    status: 'PENDING',
  },
];

describe('Feature #5: Payday Split Checklist (Salary-Date Auto-Pilot)', () => {
  it('1. Clamps 31st salary day safely in February (non-leap & leap years)', () => {
    expect(resolvePaydayInMonth(2026, 1, 31)).toBe('2026-02-28'); // Feb 2026 non-leap
    expect(resolvePaydayInMonth(2028, 1, 31)).toBe('2028-02-29'); // Feb 2028 leap
    expect(resolvePaydayInMonth(2026, 3, 31)).toBe('2026-04-30'); // Apr has 30 days
  });

  it('2. Computes active salary cycle window across year-end rollover', () => {
    const dec = resolveSalaryCycle(25, '2026-12-26');
    expect(dec.currentPaydayDate).toBe('2026-12-25');
    expect(dec.nextPaydayDate).toBe('2027-01-25');
    expect(dec.cycleEndDate).toBe('2027-01-24');
    expect(dec.daysUntilNextPayday).toBe(30);

    const beforePayday = resolveSalaryCycle(25, '2027-01-10');
    expect(beforePayday.currentPaydayDate).toBe('2026-12-25');
    expect(beforePayday.nextPaydayDate).toBe('2027-01-25');
    expect(beforePayday.daysUntilNextPayday).toBe(15);
  });

  it('3. Groups overdue + near-term mandatory into PAY_NOW, later mandatory into SET_ASIDE_AUTOPAY, surplus into CREDIT_HEALTH_BOOST', () => {
    const split = buildPaydaySplitChecklist({
      planName: 'December Plan',
      monthlyBudget: 35000,
      mandatoryTotal: 16450,
      salaryDayOfMonth: 1,
      asOfDate: '2026-12-01',
      payNowWindowDays: 7,
      actions: sampleActions,
    });

    const payNow = split.buckets.find((b) => b.key === 'PAY_NOW')!;
    const setAside = split.buckets.find((b) => b.key === 'SET_ASIDE_AUTOPAY')!;
    const boost = split.buckets.find((b) => b.key === 'CREDIT_HEALTH_BOOST')!;

    expect(payNow.items.map((i) => i.id)).toEqual(['a-soon', 'a-overdue']);
    expect(setAside.items.map((i) => i.id)).toEqual(['a-later']);
    expect(boost.items.map((i) => i.id)).toEqual(['a-boost']);
    expect(payNow.totalRemaining).toBe(9700);
    expect(setAside.totalRemaining).toBe(11250);
    expect(boost.totalRemaining).toBe(9050);
    expect(split.totalRemainingToPay).toBe(30000);
    expect(split.unallocatedBudgetBuffer).toBe(5000);
    expect(split.reconciled).toBe(true);
  });

  it('4. Always promotes OVERDUE_CLEARANCE to PAY_NOW even if due date is far away', () => {
    const split = buildPaydaySplitChecklist({
      planName: 'Test',
      monthlyBudget: 10000,
      salaryDayOfMonth: 1,
      asOfDate: '2026-12-01',
      actions: [
        {
          ...sampleActions[0],
          dueDate: '2027-01-25',
          suggestedPaymentDate: '2027-01-20',
        },
      ],
    });
    expect(split.buckets[0].items[0].id).toBe('a-overdue');
    expect(split.buckets[0].items[0].bucket).toBe('PAY_NOW');
  });

  it('5. Tracks COMPLETED and PARTIAL payments accurately without overpayment drift', () => {
    const split = buildPaydaySplitChecklist({
      planName: 'Partial Test',
      monthlyBudget: 25000,
      salaryDayOfMonth: 1,
      asOfDate: '2026-12-01',
      actions: [
        {
          id: 'p1',
          lenderName: 'HDFC',
          maskedAccountNumber: 'XXXX-1111',
          stepCategory: 'MANDATORY_MIN_DUE',
          recommendedAmount: 5000,
          actualPaidAmount: 7000, // overpaid by user — cap remaining at 0, paid at 5000 for exact reconciliation
          dueDate: '2026-12-05',
          suggestedPaymentDate: '2026-12-02',
          priority: 'CRITICAL',
          status: 'COMPLETED',
        },
        {
          id: 'p2',
          lenderName: 'ICICI',
          maskedAccountNumber: 'XXXX-2222',
          stepCategory: 'MANDATORY_EMI',
          recommendedAmount: 10000,
          actualPaidAmount: 4000,
          dueDate: '2026-12-20',
          suggestedPaymentDate: '2026-12-17',
          priority: 'CRITICAL',
          status: 'PARTIAL',
        },
      ],
    });
    expect(split.totalPlannedActive).toBe(15000);
    expect(split.totalAlreadyPaid).toBe(9000);
    expect(split.totalRemainingToPay).toBe(6000);
    expect(split.completionPct).toBe(60);
    expect(split.reconciled).toBe(true);
  });

  it('6. Excludes SKIPPED actions from totals and copy checklist', () => {
    const split = buildPaydaySplitChecklist({
      planName: 'Skip Test',
      monthlyBudget: 20000,
      salaryDayOfMonth: 5,
      asOfDate: '2026-12-05',
      actions: [
        { ...sampleActions[1], status: 'SKIPPED' },
        sampleActions[2],
      ],
    });
    expect(split.totalPlannedActive).toBe(11250);
    expect(split.copySummaryText).not.toContain('HDFC Bank');
    expect(split.copySummaryText).toContain('Axis Bank');
  });

  it('7. Surfaces clear shortfall warning when budget is insufficient', () => {
    const split = buildPaydaySplitChecklist({
      planName: 'Shortfall Plan',
      monthlyBudget: 10000,
      mandatoryTotal: 15000,
      isBudgetSufficient: false,
      shortfallAmount: 5000,
      salaryDayOfMonth: 1,
      asOfDate: '2026-12-01',
      actions: [],
    });
    expect(split.isBudgetSufficient).toBe(false);
    expect(split.warnings[0]).toMatch(/shortfall/i);
    expect(split.reconciled).toBe(true);
  });

  it('8. Reconciles fractional paise without IEEE-754 floating-point drift', () => {
    const split = buildPaydaySplitChecklist({
      planName: 'Paise Test',
      monthlyBudget: 1000.3,
      salaryDayOfMonth: 1,
      asOfDate: '2026-12-01',
      actions: [
        { ...sampleActions[1], id: 'f1', recommendedAmount: 333.1 },
        { ...sampleActions[2], id: 'f2', recommendedAmount: 333.2 },
        { ...sampleActions[3], id: 'f3', recommendedAmount: 334.0 },
      ],
    });
    expect(split.totalRemainingToPay).toBe(1000.3);
    expect(split.unallocatedBudgetBuffer).toBe(0);
    expect(split.reconciled).toBe(true);
  });

  it('9. Builds clean plain-text copySummaryText with masked account tails only', () => {
    const split = buildPaydaySplitChecklist({
      planName: 'Dec Copy Plan',
      monthlyBudget: 35000,
      salaryDayOfMonth: 1,
      asOfDate: '2026-12-01',
      actions: sampleActions,
    });
    expect(split.copySummaryText).toContain('ScoreSaathi Payday Split Checklist');
    expect(split.copySummaryText).toContain('XXXX-4521');
    expect(split.copySummaryText).toContain('Safe Leftover Buffer: ₹5,000');
  });

  it('10. Protects GET /api/plans/:id/payday-split behind authentication (401)', async () => {
    const app = createApp();
    const res = await request(app).get('/api/plans/00000000-0000-4000-8000-000000003001/payday-split?salaryDay=1');
    expect(res.status).toBe(401);
  });
});
