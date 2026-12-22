import { describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  computeCardSafeToSpend,
  computePortfolioSafeToSpend,
  evaluatePurchase,
  type AdvisorCardInput,
} from '@scoresaathi/shared';
import { createApp } from '../src/app.js';

const card = (overrides: Partial<AdvisorCardInput> = {}): AdvisorCardInput => ({
  id: 'c1',
  lenderName: 'HDFC Bank',
  maskedAccountNumber: 'XXXX-4521',
  accountType: 'CREDIT_CARD',
  accountStatus: 'ACTIVE',
  currentBalance: 10000,
  creditLimit: 100000,
  overdueAmount: 0,
  daysPastDue: 0,
  interestRateApr: 42,
  dueDayOfMonth: 5,
  ...overrides,
});

describe('Feature #2: Safe-to-Spend Rupee Limit per Card', () => {
  it('1. Computes exact headroom below 30% target', () => {
    const res = computeCardSafeToSpend(card({ currentBalance: 10000, creditLimit: 100000 }), 30);
    expect(res.status).toBe('SAFE');
    expect(res.targetBalanceInr).toBe(30000);
    expect(res.safeToSpendInr).toBe(20000);
    expect(res.currentUtilisationPct).toBe(10);
    expect(res.availableCreditInr).toBe(90000);
  });

  it('2. Card exactly at 30% returns AT_TARGET and ₹0 safe-to-spend', () => {
    const res = computeCardSafeToSpend(card({ currentBalance: 30000, creditLimit: 100000 }), 30);
    expect(res.status).toBe('AT_TARGET');
    expect(res.safeToSpendInr).toBe(0);
    expect(res.amountOverTargetInr).toBe(0);
  });

  it('3. Card ₹0.01 over 30% returns OVER_TARGET accurately', () => {
    const res = computeCardSafeToSpend(card({ currentBalance: 30000.01, creditLimit: 100000 }), 30);
    expect(res.status).toBe('OVER_TARGET');
    expect(res.safeToSpendInr).toBe(0);
    expect(res.amountOverTargetInr).toBe(0.01);
  });

  it('4. Card above 100% credit limit returns OVER_LIMIT with ₹0 available', () => {
    const res = computeCardSafeToSpend(card({ currentBalance: 105000, creditLimit: 100000 }), 30);
    expect(res.status).toBe('OVER_LIMIT');
    expect(res.safeToSpendInr).toBe(0);
    expect(res.availableCreditInr).toBe(0);
    expect(res.amountOverLimitInr).toBe(5000);
    expect(res.amountOverTargetInr).toBe(75000);
  });

  it('5. Overdue card below 30% is strictly PAUSED (₹0 safe-to-spend)', () => {
    const res = computeCardSafeToSpend(
      card({ currentBalance: 5000, creditLimit: 100000, overdueAmount: 1500, daysPastDue: 30 }),
      30,
    );
    expect(res.status).toBe('PAUSE_OVERDUE');
    expect(res.safeToSpendInr).toBe(0);
  });

  it('6. Closed, Settled, and Written-off cards are NOT_USABLE', () => {
    for (const status of ['CLOSED', 'SETTLED', 'WRITTEN_OFF', 'RESTRUCTURED'] as const) {
      const res = computeCardSafeToSpend(card({ accountStatus: status, currentBalance: 0 }), 30);
      expect(res.status).toBe('NOT_USABLE');
      expect(res.safeToSpendInr).toBe(0);
    }
  });

  it('7. Missing or zero credit limit returns MISSING_LIMIT without NaN/Infinity', () => {
    const zero = computeCardSafeToSpend(card({ creditLimit: 0 }), 30);
    const missing = computeCardSafeToSpend(card({ creditLimit: null }), 30);
    expect(zero.status).toBe('MISSING_LIMIT');
    expect(zero.safeToSpendInr).toBeNull();
    expect(missing.status).toBe('MISSING_LIMIT');
    expect(missing.currentUtilisationPct).toBeNull();
  });

  it('8. Floor rounding guarantees spending Safe-to-Spend never exceeds targetPct', () => {
    const res = computeCardSafeToSpend(card({ currentBalance: 0, creditLimit: 999 }), 33.33);
    expect(res.safeToSpendInr).toBe(332.96);
    const resultingUtil = (res.safeToSpendInr! / 999) * 100;
    expect(resultingUtil).toBeLessThanOrEqual(33.33);
  });

  it('9. Portfolio summary excludes loans, closed cards, and overdue cards from Safe-to-Spend total', () => {
    const portfolio = computePortfolioSafeToSpend(
      [
        card({ id: 'ok', currentBalance: 10000, creditLimit: 100000 }), // ₹20,000 safe
        card({ id: 'ov', currentBalance: 5000, creditLimit: 100000, overdueAmount: 500 }), // excluded
        card({ id: 'cl', accountStatus: 'CLOSED', currentBalance: 0, creditLimit: 100000 }), // excluded
        card({ id: 'ln', accountType: 'PERSONAL_LOAN', currentBalance: 200000, creditLimit: 300000 }), // excluded
      ],
      30,
    );
    expect(portfolio.totalSafeToSpendInr).toBe(20000);
    expect(portfolio.usableCardCount).toBe(1);
    expect(portfolio.overdueCardCount).toBe(1);
    expect(portfolio.cards).toHaveLength(3);
  });
});

describe('Feature #1: Pre-Purchase Card Picker ("Should I Swipe This?")', () => {
  it('10. Recommends card with lowest projected utilisation and tie-breaks by APR', () => {
    const res = evaluatePurchase(
      [
        card({ id: 'high-apr', lenderName: 'HDFC', currentBalance: 10000, creditLimit: 100000, interestRateApr: 42 }),
        card({ id: 'low-apr', lenderName: 'ICICI', currentBalance: 10000, creditLimit: 100000, interestRateApr: 36 }),
      ],
      5000,
      30,
    );
    expect(res.recommendationType).toBe('USE_CARD');
    expect(res.recommendedCardId).toBe('low-apr');
    expect(res.evaluations[0].verdict).toBe('BEST_CHOICE');
    expect(res.evaluations[0].projectedUtilisationPct).toBe(15);
  });

  it('11. Never recommends an overdue card even if it has lower utilisation', () => {
    const res = evaluatePurchase(
      [
        card({ id: 'overdue', lenderName: 'HDFC', currentBalance: 0, creditLimit: 100000, overdueAmount: 2000 }),
        card({ id: 'clean', lenderName: 'ICICI', currentBalance: 15000, creditLimit: 100000 }),
      ],
      5000,
      30,
    );
    expect(res.recommendedCardId).toBe('clean');
    const overdueEval = res.evaluations.find((e) => e.accountId === 'overdue');
    expect(overdueEval?.verdict).toBe('AVOID_OVERDUE');
  });

  it('12. Surfaces portfolio warning when single card stays <=30% but combined crosses >30%', () => {
    const res = evaluatePurchase(
      [
        card({ id: 'c1', lenderName: 'HDFC', currentBalance: 50000, creditLimit: 100000 }),
        card({ id: 'c2', lenderName: 'ICICI', currentBalance: 0, creditLimit: 100000 }),
      ],
      15000,
      30,
    );
    // c2 goes 0% -> 15% (<=30%), combined goes 25% -> 32.5% (>30%)
    expect(res.recommendationType).toBe('USE_CARD');
    expect(res.recommendedCardId).toBe('c2');
    expect(res.portfolioWarning).toMatch(/32\.5%/);
  });

  it('13. Suggests exact Card + UPI/Debit split when no single card fits under target', () => {
    const res = evaluatePurchase(
      [
        card({ id: 'c1', lenderName: 'ICICI', currentBalance: 20000, creditLimit: 100000 }), // ₹10,000 safe
      ],
      25000,
      30,
    );
    expect(res.recommendationType).toBe('SPLIT_CARD_AND_UPI');
    expect(res.splitSuggestion?.cardAmountInr).toBe(10000);
    expect(res.splitSuggestion?.upiDebitAmountInr).toBe(15000);
    expect(res.splitSuggestion!.cardAmountInr + res.splitSuggestion!.upiDebitAmountInr).toBe(25000);
    expect(res.splitSuggestion?.projectedCardUtilisationPct).toBe(30);
  });

  it('14. Recommends UPI/Debit when all cards are above target or overdue', () => {
    const res = evaluatePurchase(
      [
        card({ id: 'c1', lenderName: 'HDFC', currentBalance: 70000, creditLimit: 100000 }),
        card({ id: 'c2', lenderName: 'ICICI', currentBalance: 40000, creditLimit: 100000 }),
      ],
      5000,
      30,
    );
    expect(res.recommendationType).toBe('CAUTION_CARD_OR_UPI');
    expect(res.recommendedCardId).toBeNull();
    expect(res.headline).toMatch(/UPI or Debit/i);
  });

  it('15. Handles zero, negative, and NaN purchase amounts safely', () => {
    for (const bad of [0, -500, Number.NaN, Number.POSITIVE_INFINITY]) {
      const res = evaluatePurchase([card()], bad, 30);
      expect(res.recommendationType).toBe('INVALID_AMOUNT');
      expect(res.evaluations).toHaveLength(0);
    }
  });

  it('16. Protects /api/accounts/card-advisor behind authentication (never collides with /:id)', async () => {
    const app = createApp();
    const res = await request(app).get('/api/accounts/card-advisor?amount=10000');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });
});
