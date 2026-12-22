import { describe, expect, it } from 'vitest';
import { compareCreditReports, type ComparableAccount } from '../src/services/comparisonEngine.js';

const acc = (overrides: Partial<ComparableAccount> = {}): ComparableAccount => ({
  id: 'a1',
  lenderName: 'HDFC Bank',
  maskedAccountNumber: 'XXXX-4521',
  accountType: 'CREDIT_CARD',
  accountStatus: 'ACTIVE',
  currentBalance: 60000,
  creditLimit: 100000,
  overdueAmount: 0,
  daysPastDue: 0,
  ...overrides,
});

describe('Report-to-Report Verification Engine', () => {
  it('1. Marks balance reduction matching planned target as VERIFIED', () => {
    const result = compareCreditReports({
      previousScore: 680,
      latestScore: 710,
      previousAccounts: [acc({ currentBalance: 60000 })],
      latestAccounts: [acc({ currentBalance: 40000 })],
      plannedActions: [
        {
          accountId: 'a1',
          accountMatchKey: 'HDFCBANK|CREDIT_CARD|4521',
          recommendedAmount: 20000,
          actualPaidAmount: 20000,
          expectedBalanceAfter: 40000,
          stepCategory: 'UTILISATION_REDUCTION',
          status: 'COMPLETED',
        },
      ],
    });
    const bal = result.changes.find((c) => c.changeType === 'BALANCE_CHANGE');
    expect(bal?.verificationStatus).toBe('VERIFIED');
    expect(result.scoreDelta).toBe(30);
    // Must not claim causation
    expect(result.summaryText).toMatch(/does not prove/i);
  });

  it('2. Unchanged balance when reduction was planned is NOT_YET_REFLECTED', () => {
    const result = compareCreditReports({
      previousScore: 700,
      latestScore: 700,
      previousAccounts: [acc({ currentBalance: 50000 })],
      latestAccounts: [acc({ currentBalance: 50000 })],
      plannedActions: [
        {
          accountId: 'a1',
          accountMatchKey: 'HDFCBANK|CREDIT_CARD|4521',
          recommendedAmount: 10000,
          actualPaidAmount: 10000,
          expectedBalanceAfter: 40000,
          stepCategory: 'UTILISATION_REDUCTION',
          status: 'COMPLETED',
        },
      ],
    });
    const bal = result.changes.find((c) => c.changeType === 'BALANCE_CHANGE');
    expect(bal?.verificationStatus).toBe('NOT_YET_REFLECTED');
  });

  it('3. Detects new account and flags for manual review', () => {
    const result = compareCreditReports({
      previousScore: 700,
      latestScore: 695,
      previousAccounts: [acc()],
      latestAccounts: [acc(), acc({ id: 'a2', lenderName: 'SBI Card', maskedAccountNumber: 'XXXX-9988' })],
    });
    const added = result.changes.find((c) => c.changeType === 'NEW_ACCOUNT');
    expect(added).toBeDefined();
    expect(added?.verificationStatus).toBe('REQUIRES_MANUAL_REVIEW');
  });

  it('4. Detects closed account and flags non-zero balance on closed account', () => {
    const result = compareCreditReports({
      previousScore: 700,
      latestScore: 705,
      previousAccounts: [acc({ accountStatus: 'ACTIVE', currentBalance: 5000 })],
      latestAccounts: [acc({ accountStatus: 'CLOSED', currentBalance: 5000 })],
    });
    const closed = result.changes.find((c) => c.changeType === 'CLOSED_ACCOUNT');
    expect(closed).toBeDefined();
    expect(closed?.verificationStatus).toBe('REQUIRES_MANUAL_REVIEW');
  });

  it('5. Detects missing account from latest report', () => {
    const result = compareCreditReports({
      previousScore: 700,
      latestScore: 700,
      previousAccounts: [acc(), acc({ id: 'a2', lenderName: 'Axis Bank', maskedAccountNumber: 'PL-3319', accountType: 'PERSONAL_LOAN' })],
      latestAccounts: [acc()],
    });
    const missing = result.changes.find((c) => c.changeType === 'MISSING_ACCOUNT');
    expect(missing).toBeDefined();
    expect(missing?.verificationStatus).toBe('REQUIRES_MANUAL_REVIEW');
  });

  it('6. Refuses to auto-match accounts with mismatched masked identifiers', () => {
    const result = compareCreditReports({
      previousScore: 700,
      latestScore: 705,
      previousAccounts: [acc({ lenderName: 'HDFC Bank', maskedAccountNumber: 'XXXX-4521' })],
      latestAccounts: [acc({ lenderName: 'HDFC Bank', maskedAccountNumber: 'XXXX-7788' })],
    });
    const mismatch = result.changes.find((c) => c.changeType === 'MISMATCHED_IDENTIFIER');
    expect(mismatch).toBeDefined();
    expect(mismatch?.verificationStatus).toBe('REQUIRES_MANUAL_REVIEW');
    expect(mismatch?.matchConfidence).toBe('LOW');
  });

  it('7. Recognises recovery from OVERDUE to ACTIVE status as VERIFIED', () => {
    const result = compareCreditReports({
      previousScore: 650,
      latestScore: 690,
      previousAccounts: [acc({ accountStatus: 'OVERDUE', overdueAmount: 4500 })],
      latestAccounts: [acc({ accountStatus: 'ACTIVE', overdueAmount: 0 })],
    });
    const statusChange = result.changes.find((c) => c.changeType === 'STATUS_CHANGE');
    expect(statusChange?.verificationStatus).toBe('VERIFIED');
  });

  it('8. Flags unreadable/incomplete latest report cleanly', () => {
    const result = compareCreditReports({
      previousScore: 700,
      latestScore: null,
      previousAccounts: [acc()],
      latestAccounts: [],
      latestReportIncomplete: true,
    });
    expect(result.changes[0].verificationStatus).toBe('REQUIRES_MANUAL_REVIEW');
    expect(result.manualReviewCount).toBeGreaterThanOrEqual(1);
  });

  it('9. Detects DPD payment history improvement and lender suffix mismatch normalization', () => {
    const res = compareCreditReports({
      previousScore: 670,
      latestScore: 700,
      previousAccounts: [acc({ daysPastDue: 30, overdueAmount: 4500 })],
      latestAccounts: [acc({ daysPastDue: 0, overdueAmount: 0 })],
    });
    const dpdChange = res.changes.find((c) => c.changeType === 'PAYMENT_HISTORY_CHANGE');
    expect(dpdChange?.verificationStatus).toBe('VERIFIED');
    expect(dpdChange?.previousValue).toBe('30 DPD');
    expect(dpdChange?.latestValue).toBe('0 DPD');

    const mismatch = compareCreditReports({
      previousScore: 670,
      latestScore: 670,
      previousAccounts: [acc({ lenderName: 'Bajaj Finance', maskedAccountNumber: 'PL-1111', accountType: 'PERSONAL_LOAN' })],
      latestAccounts: [acc({ lenderName: 'Bajaj Finance Ltd', maskedAccountNumber: 'PL-2222', accountType: 'PERSONAL_LOAN' })],
    });
    expect(mismatch.changes.some((c) => c.changeType === 'MISMATCHED_IDENTIFIER')).toBe(true);
  });
});
