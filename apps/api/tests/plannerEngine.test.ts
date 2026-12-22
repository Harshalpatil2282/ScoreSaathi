import { describe, expect, it } from 'vitest';
import type { PlannerAccountInput } from '@scoresaathi/shared';
import { buildReportingReferenceDates, generatePaymentPlan } from '../src/services/plannerEngine.js';

const baseCard = (overrides: Partial<PlannerAccountInput> = {}): PlannerAccountInput => ({
  id: 'card-1',
  lenderName: 'HDFC Bank',
  maskedAccountNumber: 'XXXX-4521',
  accountType: 'CREDIT_CARD',
  currentBalance: 60000,
  creditLimit: 100000,
  overdueAmount: 0,
  minimumDue: 3000,
  emiAmount: 0,
  interestRateApr: 42,
  dueDate: '2026-11-05',
  dueDayOfMonth: 5,
  accountStatus: 'ACTIVE',
  ...overrides,
});

describe('Smart Budget-Based Payment Planner', () => {
  it('1. Single credit card allocates min due then utilisation reduction', () => {
    const plan = generatePaymentPlan({
      monthlyBudget: 25000,
      targetUtilisationPct: 30,
      planningStartDate: '2026-11-01',
      accounts: [baseCard()],
    });
    expect(plan.isBudgetSufficient).toBe(true);
    expect(plan.mandatoryTotal).toBe(3000);
    expect(plan.totalPlannedPayment).toBe(25000);
    expect(plan.projectedTotalOutstanding).toBe(35000);
    expect(plan.projectedCardUtilisationPct).toBe(35);
    expect(plan.actions[0].stepCategory).toBe('MANDATORY_MIN_DUE');
    expect(plan.actions[1].stepCategory).toBe('UTILISATION_REDUCTION');
  });

  it('2. Multiple credit cards prioritise highest utilisation first', () => {
    const plan = generatePaymentPlan({
      monthlyBudget: 20000,
      targetUtilisationPct: 30,
      planningStartDate: '2026-11-01',
      accounts: [
        baseCard({ id: 'low', lenderName: 'ICICI', currentBalance: 40000, creditLimit: 100000, minimumDue: 2000 }),
        baseCard({ id: 'high', lenderName: 'HDFC', currentBalance: 80000, creditLimit: 100000, minimumDue: 4000 }),
      ],
    });
    expect(plan.isBudgetSufficient).toBe(true);
    const utilAction = plan.actions.find((a) => a.stepCategory === 'UTILISATION_REDUCTION');
    expect(utilAction?.accountId).toBe('high');
  });

  it('3. Multiple EMIs are reserved ordered by earliest due date', () => {
    const plan = generatePaymentPlan({
      monthlyBudget: 25000,
      planningStartDate: '2026-11-01',
      accounts: [
        baseCard({ id: 'loan-late', accountType: 'PERSONAL_LOAN', lenderName: 'Axis', creditLimit: null, currentBalance: 200000, minimumDue: 0, emiAmount: 10000, dueDate: '2026-11-18' }),
        baseCard({ id: 'loan-early', accountType: 'AUTO_LOAN', lenderName: 'SBI', creditLimit: null, currentBalance: 300000, minimumDue: 0, emiAmount: 8000, dueDate: '2026-11-05' }),
      ],
    });
    expect(plan.isBudgetSufficient).toBe(true);
    expect(plan.actions[0].accountId).toBe('loan-early');
    expect(plan.actions[1].accountId).toBe('loan-late');
    expect(plan.mandatoryTotal).toBe(18000);
  });

  it('4. Insufficient repayment budget stops allocation and emits clear shortfall warning', () => {
    const plan = generatePaymentPlan({
      monthlyBudget: 5000,
      planningStartDate: '2026-11-01',
      accounts: [
        baseCard({ id: 'c1', minimumDue: 3500 }),
        baseCard({ id: 'l1', accountType: 'PERSONAL_LOAN', creditLimit: null, minimumDue: 0, emiAmount: 6500 }),
      ],
    });
    expect(plan.isBudgetSufficient).toBe(false);
    expect(plan.shortfallAmount).toBe(5000);
    expect(plan.actions).toHaveLength(0);
    expect(plan.warnings[0]).toMatch(/SHORTFALL/i);
  });

  it('5. Overdue amounts are cleared before utilisation reduction', () => {
    const plan = generatePaymentPlan({
      monthlyBudget: 15000,
      planningStartDate: '2026-11-01',
      accounts: [
        baseCard({ id: 'ov', lenderName: 'HDFC', overdueAmount: 4500, minimumDue: 2000, currentBalance: 50000 }),
        baseCard({ id: 'hi', lenderName: 'ICICI', overdueAmount: 0, minimumDue: 2000, currentBalance: 90000 }),
      ],
    });
    const nonMandatory = plan.actions.filter((a) => !a.stepCategory.startsWith('MANDATORY'));
    expect(nonMandatory[0].stepCategory).toBe('OVERDUE_CLEARANCE');
    expect(nonMandatory[0].accountId).toBe('ov');
    expect(nonMandatory[0].recommendedAmount).toBe(4500);
  });

  it('6. Remaining surplus after reaching target utilisation goes to highest APR', () => {
    const plan = generatePaymentPlan({
      monthlyBudget: 50000,
      targetUtilisationPct: 30,
      planningStartDate: '2026-11-01',
      accounts: [
        baseCard({ id: 'low-apr', accountType: 'PERSONAL_LOAN', creditLimit: null, currentBalance: 100000, minimumDue: 0, emiAmount: 5000, interestRateApr: 12 }),
        baseCard({ id: 'high-apr', lenderName: 'Kotak', currentBalance: 20000, creditLimit: 100000, minimumDue: 1000, interestRateApr: 42 }),
      ],
    });
    const aprActions = plan.actions.filter((a) => a.stepCategory === 'HIGH_INTEREST');
    expect(aprActions[0].accountId).toBe('high-apr');
    expect(aprActions[0].recommendedAmount).toBe(19000); // clears remaining card balance
    expect(aprActions[1].accountId).toBe('low-apr');
  });

  it('7. Zero or missing credit limit generates warning and avoids NaN/Infinity', () => {
    const plan = generatePaymentPlan({
      monthlyBudget: 10000,
      planningStartDate: '2026-11-01',
      accounts: [baseCard({ creditLimit: 0, currentBalance: 15000, minimumDue: 1000 })],
    });
    expect(plan.isBudgetSufficient).toBe(true);
    expect(plan.currentCardUtilisationPct).toBeNull();
    expect(plan.warnings.some((w) => w.includes('zero or missing credit limit'))).toBe(true);
  });

  it('8. No outstanding balance returns zero planned payment gracefully', () => {
    const plan = generatePaymentPlan({
      monthlyBudget: 20000,
      planningStartDate: '2026-11-01',
      accounts: [baseCard({ currentBalance: 0, minimumDue: 0, emiAmount: 0, overdueAmount: 0 })],
    });
    expect(plan.isBudgetSufficient).toBe(true);
    expect(plan.totalPlannedPayment).toBe(0);
    expect(plan.unallocatedAmount).toBe(20000);
    expect(plan.actions).toHaveLength(0);
  });

  it('9. Verified July 2026 RBI weekly reporting reference dates are computed accurately', () => {
    const dates = buildReportingReferenceDates('2026-12-01', [9, 16, 23, -1], 1);
    expect(dates).toEqual(['2026-12-09', '2026-12-16', '2026-12-23', '2026-12-31']);
  });

  it('10. Currency precision & rounding avoids IEEE-754 drift', () => {
    const plan = generatePaymentPlan({
      monthlyBudget: 1000.3,
      planningStartDate: '2026-11-01',
      accounts: [
        baseCard({ id: 'a', minimumDue: 333.1, currentBalance: 5000 }),
        baseCard({ id: 'b', minimumDue: 333.2, currentBalance: 5000 }),
      ],
    });
    expect(plan.mandatoryTotal).toBe(666.3);
    expect(plan.surplusAfterMandatory).toBe(334);
    expect(plan.totalPlannedPayment).toBe(1000.3);
    expect(plan.unallocatedAmount).toBe(0);
  });

  it('11. Emits uncovered overdue warning when budget matches mandatory dues with zero surplus', () => {
    const plan = generatePaymentPlan({
      monthlyBudget: 5000,
      planningStartDate: '2026-11-01',
      accounts: [baseCard({ minimumDue: 5000, overdueAmount: 4500, currentBalance: 50000 })],
    });
    expect(plan.isBudgetSufficient).toBe(true);
    expect(plan.surplusAfterMandatory).toBe(0);
    expect(plan.warnings.some((w) => /UNCOVERED OVERDUE/i.test(w))).toBe(true);
  });
});
