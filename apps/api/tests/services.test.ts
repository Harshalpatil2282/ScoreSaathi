import { describe, expect, it } from 'vitest';
import { runCreditAnalysis } from '../src/services/analysisEngine.js';
import { computeDisputeEligibility } from '../src/services/disputeService.js';
import { redactSensitiveText } from '../src/utils/redactor.js';
import { decryptField, encryptField } from '../src/utils/crypto.js';

describe('Analysis, Disputes & Security Helpers', () => {
  it('flags overdue balance, closed-with-balance, and high utilisation', () => {
    const res = runCreditAnalysis({
      reportId: 'r1',
      reportDate: '2026-12-18',
      bureauName: 'SYNTHETIC_DEMO',
      reportedScore: 684,
      isSynthetic: true,
      targetUtilisationPct: 30,
      accounts: [
        {
          id: 'a1',
          lenderName: 'HDFC Bank',
          maskedAccountNumber: 'XXXX-4521',
          accountType: 'CREDIT_CARD',
          accountStatus: 'OVERDUE',
          currentBalance: 76500,
          creditLimit: 100000,
          overdueAmount: 4500,
          minimumDue: 5200,
          emiAmount: 0,
          daysPastDue: 30,
          openedDate: '2022-04-12',
          paymentStatusText: 'SMA',
        },
        {
          id: 'a2',
          lenderName: 'Old Loan',
          maskedAccountNumber: 'PL-1111',
          accountType: 'PERSONAL_LOAN',
          accountStatus: 'CLOSED',
          currentBalance: 1200,
          creditLimit: 100000,
          overdueAmount: 0,
          minimumDue: 0,
          emiAmount: 0,
          daysPastDue: 0,
          openedDate: '2021-01-01',
          paymentStatusText: 'CLOSED',
        },
      ],
      enquiries: [],
    });

    expect(res.overallUtilisationPct).toBe(76.5);
    expect(res.overdueAccountsCount).toBe(1);
    expect(res.observations.some((o) => o.code === 'OVERDUE_BALANCE')).toBe(true);
    expect(res.observations.some((o) => o.code === 'CLOSED_WITH_BALANCE')).toBe(true);
    expect(res.observations.some((o) => o.code === 'HIGH_CARD_UTILISATION')).toBe(true);
  });

  it('computes RBI 30-day dispute window & ₹100/day potential eligibility without claiming entitlement', () => {
    const info = computeDisputeEligibility('2026-11-01', null, '2026-12-06');
    expect(info.daysSinceSubmission).toBe(35);
    expect(info.isPastTotalWindow).toBe(true);
    expect(info.delayDaysBeyond30).toBe(5);
    expect(info.potentialCompensationInr).toBe(500);
    expect(info.label).toMatch(/NOT confirmed entitlement/i);
  });

  it('redacts PAN, card numbers, emails, and OTPs before sending context to Gemini', () => {
    const raw = 'My PAN is ABCDE1234F, card 4532 1234 5678 9012, email test@example.com, OTP is 123456';
    const safe = redactSensitiveText(raw);
    expect(safe).not.toContain('ABCDE1234F');
    expect(safe).not.toContain('4532 1234 5678 9012');
    expect(safe).not.toContain('test@example.com');
    expect(safe).not.toContain('123456');
  });

  it('encrypts and decrypts sensitive identifiers cleanly via AES-256-GCM', () => {
    const secret = 'XXXXXX9X4K';
    const cipher = encryptField(secret);
    expect(cipher).not.toContain(secret);
    expect(decryptField(cipher)).toBe(secret);
  });
});
