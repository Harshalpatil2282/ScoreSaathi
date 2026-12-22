import { UTILISATION_GUIDELINES } from './constants.js';
import type { AccountStatus, AccountType } from './types.js';

export interface AdvisorCardInput {
  id: string;
  lenderName: string;
  maskedAccountNumber: string;
  accountType: AccountType;
  accountStatus: AccountStatus;
  currentBalance: number;
  creditLimit: number | null;
  overdueAmount: number;
  daysPastDue: number;
  interestRateApr: number | null;
  dueDayOfMonth?: number | null;
}

export type SafeToSpendStatus =
  | 'SAFE'
  | 'AT_TARGET'
  | 'OVER_TARGET'
  | 'OVER_LIMIT'
  | 'PAUSE_OVERDUE'
  | 'MISSING_LIMIT'
  | 'NOT_USABLE';

export interface CardSafeToSpend {
  accountId: string;
  lenderName: string;
  maskedAccountNumber: string;
  accountStatus: AccountStatus;
  interestRateApr: number | null;
  dueDayOfMonth: number | null;
  currentBalance: number;
  creditLimit: number | null;
  overdueAmount: number;
  daysPastDue: number;
  targetUtilisationPct: number;
  targetBalanceInr: number | null;
  currentUtilisationPct: number | null;
  availableCreditInr: number | null;
  safeToSpendInr: number | null;
  amountOverTargetInr: number | null;
  amountOverLimitInr: number;
  status: SafeToSpendStatus;
  headline: string;
  note: string;
}

export type PurchaseVerdict =
  | 'BEST_CHOICE'
  | 'GOOD_OPTION'
  | 'CAUTION_ABOVE_TARGET'
  | 'AVOID_OVERDUE'
  | 'OVER_LIMIT'
  | 'NEEDS_LIMIT'
  | 'UNAVAILABLE';

export interface CardPurchaseEvaluation {
  accountId: string;
  lenderName: string;
  maskedAccountNumber: string;
  verdict: PurchaseVerdict;
  currentBalance: number;
  projectedBalance: number;
  creditLimit: number | null;
  currentUtilisationPct: number | null;
  projectedUtilisationPct: number | null;
  safeToSpendBeforeInr: number | null;
  safeToSpendAfterInr: number | null;
  interestRateApr: number | null;
  staysUnderTarget: boolean;
  reason: string;
}

export type OverallPurchaseRecommendationType =
  | 'INVALID_AMOUNT'
  | 'NO_ELIGIBLE_CARDS'
  | 'USE_CARD'
  | 'SPLIT_CARD_AND_UPI'
  | 'USE_UPI_DEBIT'
  | 'CAUTION_CARD_OR_UPI';

export interface SplitSuggestion {
  accountId: string;
  lenderName: string;
  maskedAccountNumber: string;
  cardAmountInr: number;
  upiDebitAmountInr: number;
  projectedCardUtilisationPct: number;
  explanation: string;
}

export interface PurchaseAdvisorResult {
  purchaseAmountInr: number;
  targetUtilisationPct: number;
  recommendationType: OverallPurchaseRecommendationType;
  headline: string;
  summary: string;
  recommendedCardId: string | null;
  splitSuggestion: SplitSuggestion | null;
  portfolioCurrentUtilisationPct: number | null;
  portfolioProjectedUtilisationPct: number | null;
  portfolioWarning: string | null;
  totalSafeToSpendInr: number;
  evaluations: CardPurchaseEvaluation[];
  disclaimer: string;
}

export interface PortfolioSafeToSpendSummary {
  targetUtilisationPct: number;
  totalCardBalance: number;
  totalCreditLimit: number;
  overallUtilisationPct: number | null;
  totalSafeToSpendInr: number;
  usableCardCount: number;
  overdueCardCount: number;
  missingLimitCount: number;
  cards: CardSafeToSpend[];
}

// ============================================================================
// Exact integer-paise arithmetic (zero floating-point drift)
// ============================================================================

function toPaise(amount: number | null | undefined): number {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

function fromPaise(paise: number): number {
  if (!Number.isFinite(paise) || Object.is(paise, -0)) return 0;
  const rounded = Math.round(paise) / 100;
  return rounded === 0 ? 0 : rounded;
}

function clampTargetPct(targetPct?: number): number {
  if (targetPct === undefined || !Number.isFinite(targetPct)) {
    return UTILISATION_GUIDELINES.DEFAULT_TARGET_PERCENT;
  }
  return Math.min(80, Math.max(5, Math.round(targetPct * 100) / 100));
}

function calcUtilPctFromPaise(balancePaise: number, limitPaise: number): number {
  if (limitPaise <= 0) return 0;
  const safeBal = Math.max(0, balancePaise);
  return Math.round((safeBal / limitPaise) * 10000) / 100;
}

/**
 * Computes exact floor of (limit * targetPct / 100) in integer paise so
 * spending the returned Safe-to-Spend amount NEVER pushes utilisation over targetPct.
 */
function calcTargetLimitPaise(limitPaise: number, targetPct: number): number {
  const targetBps = Math.round(targetPct * 100); // e.g., 30% => 3000 bps
  return Math.floor((limitPaise * targetBps) / 10000);
}

function formatInrSimple(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

function isNonUsableStatus(status: AccountStatus): boolean {
  return (
    status === 'CLOSED' ||
    status === 'SETTLED' ||
    status === 'WRITTEN_OFF' ||
    status === 'RESTRUCTURED'
  );
}

/**
 * Feature #2: Compute Safe-to-Spend rupee headroom for a single credit card.
 */
export function computeCardSafeToSpend(
  card: AdvisorCardInput,
  rawTargetUtilisationPct: number = UTILISATION_GUIDELINES.DEFAULT_TARGET_PERCENT,
): CardSafeToSpend {
  const targetPct = clampTargetPct(rawTargetUtilisationPct);
  const balPaise = Math.max(0, toPaise(card.currentBalance));
  const limitPaise = card.creditLimit !== null && Number.isFinite(card.creditLimit) ? toPaise(card.creditLimit) : 0;
  const overduePaise = Math.max(0, toPaise(card.overdueAmount));
  const hasOverdue = overduePaise > 0 || card.daysPastDue > 0 || card.accountStatus === 'OVERDUE';

  const base = {
    accountId: card.id,
    lenderName: card.lenderName,
    maskedAccountNumber: card.maskedAccountNumber,
    accountStatus: card.accountStatus,
    interestRateApr: card.interestRateApr !== null && Number.isFinite(card.interestRateApr) ? card.interestRateApr : null,
    dueDayOfMonth: card.dueDayOfMonth ?? null,
    currentBalance: fromPaise(balPaise),
    creditLimit: limitPaise > 0 ? fromPaise(limitPaise) : null,
    overdueAmount: fromPaise(overduePaise),
    daysPastDue: Math.max(0, Math.round(card.daysPastDue || 0)),
    targetUtilisationPct: targetPct,
  };

  if (isNonUsableStatus(card.accountStatus)) {
    return {
      ...base,
      targetBalanceInr: limitPaise > 0 ? fromPaise(calcTargetLimitPaise(limitPaise, targetPct)) : null,
      currentUtilisationPct: limitPaise > 0 ? calcUtilPctFromPaise(balPaise, limitPaise) : null,
      availableCreditInr: 0,
      safeToSpendInr: 0,
      amountOverTargetInr: null,
      amountOverLimitInr: 0,
      status: 'NOT_USABLE',
      headline: 'Not available for spending',
      note: `Account status is ${card.accountStatus.replace(/_/g, ' ')}.`,
    };
  }

  if (limitPaise <= 0) {
    return {
      ...base,
      targetBalanceInr: null,
      currentUtilisationPct: null,
      availableCreditInr: null,
      safeToSpendInr: null,
      amountOverTargetInr: null,
      amountOverLimitInr: 0,
      status: hasOverdue ? 'PAUSE_OVERDUE' : 'MISSING_LIMIT',
      headline: hasOverdue ? 'Pause spending — overdue balance reported' : 'Credit limit needed',
      note: hasOverdue
        ? `Clear ${formatInrSimple(fromPaise(overduePaise))} overdue first and add the credit limit to track Safe-to-Spend.`
        : 'Add this card’s credit limit in Account Details to calculate Safe-to-Spend.',
    };
  }

  const currentUtil = calcUtilPctFromPaise(balPaise, limitPaise);
  const targetLimitPaise = calcTargetLimitPaise(limitPaise, targetPct);
  const availablePaise = Math.max(0, limitPaise - balPaise);
  const overLimitPaise = Math.max(0, balPaise - limitPaise);
  const overTargetPaise = Math.max(0, balPaise - targetLimitPaise);
  const safePaise = Math.max(0, targetLimitPaise - balPaise);

  if (hasOverdue) {
    return {
      ...base,
      targetBalanceInr: fromPaise(targetLimitPaise),
      currentUtilisationPct: currentUtil,
      availableCreditInr: fromPaise(availablePaise),
      safeToSpendInr: 0,
      amountOverTargetInr: overTargetPaise > 0 ? fromPaise(overTargetPaise) : 0,
      amountOverLimitInr: fromPaise(overLimitPaise),
      status: 'PAUSE_OVERDUE',
      headline: 'Pause spending — overdue reported',
      note:
        overduePaise > 0
          ? `Clear ${formatInrSimple(fromPaise(overduePaise))} overdue before adding new spends on this card.`
          : `Account shows ${base.daysPastDue} DPD / overdue status. Resolve with lender before spending.`,
    };
  }

  if (overLimitPaise > 0) {
    return {
      ...base,
      targetBalanceInr: fromPaise(targetLimitPaise),
      currentUtilisationPct: currentUtil,
      availableCreditInr: 0,
      safeToSpendInr: 0,
      amountOverTargetInr: fromPaise(overTargetPaise),
      amountOverLimitInr: fromPaise(overLimitPaise),
      status: 'OVER_LIMIT',
      headline: `Over credit limit by ${formatInrSimple(fromPaise(overLimitPaise))}`,
      note: `Reduce balance by ${formatInrSimple(fromPaise(overTargetPaise))} to return within your ${targetPct}% target.`,
    };
  }

  if (overTargetPaise > 0) {
    return {
      ...base,
      targetBalanceInr: fromPaise(targetLimitPaise),
      currentUtilisationPct: currentUtil,
      availableCreditInr: fromPaise(availablePaise),
      safeToSpendInr: 0,
      amountOverTargetInr: fromPaise(overTargetPaise),
      amountOverLimitInr: 0,
      status: 'OVER_TARGET',
      headline: `Over ${targetPct}% target by ${formatInrSimple(fromPaise(overTargetPaise))}`,
      note: `Pause new spending here if possible. Pay ${formatInrSimple(fromPaise(overTargetPaise))} to reach ${targetPct}%.`,
    };
  }

  if (safePaise === 0) {
    return {
      ...base,
      targetBalanceInr: fromPaise(targetLimitPaise),
      currentUtilisationPct: currentUtil,
      availableCreditInr: fromPaise(availablePaise),
      safeToSpendInr: 0,
      amountOverTargetInr: 0,
      amountOverLimitInr: 0,
      status: 'AT_TARGET',
      headline: `At your ${targetPct}% guideline limit`,
      note: `Additional spending on this card will push utilisation above ${targetPct}%.`,
    };
  }

  return {
    ...base,
    targetBalanceInr: fromPaise(targetLimitPaise),
    currentUtilisationPct: currentUtil,
    availableCreditInr: fromPaise(availablePaise),
    safeToSpendInr: fromPaise(safePaise),
    amountOverTargetInr: 0,
    amountOverLimitInr: 0,
    status: 'SAFE',
    headline: `${formatInrSimple(fromPaise(safePaise))} safe to spend`,
    note: `Headroom remaining before reaching your ${targetPct}% planning guideline (${formatInrSimple(fromPaise(targetLimitPaise))}).`,
  };
}

/**
 * Computes Safe-to-Spend across all credit cards in a portfolio.
 */
export function computePortfolioSafeToSpend(
  accounts: AdvisorCardInput[],
  rawTargetUtilisationPct: number = UTILISATION_GUIDELINES.DEFAULT_TARGET_PERCENT,
): PortfolioSafeToSpendSummary {
  const targetPct = clampTargetPct(rawTargetUtilisationPct);
  const creditCards = accounts.filter((a) => a.accountType === 'CREDIT_CARD');
  const cards = creditCards.map((c) => computeCardSafeToSpend(c, targetPct));

  let totalBalPaise = 0;
  let totalLimitPaise = 0;
  let totalSafePaise = 0;
  let usableCardCount = 0;
  let overdueCardCount = 0;
  let missingLimitCount = 0;

  for (const c of cards) {
    if (c.status === 'NOT_USABLE') continue;
    if (c.status === 'PAUSE_OVERDUE') overdueCardCount += 1;
    if (c.status === 'MISSING_LIMIT') missingLimitCount += 1;
    if (c.creditLimit !== null && c.creditLimit > 0) {
      totalBalPaise += toPaise(c.currentBalance);
      totalLimitPaise += toPaise(c.creditLimit);
      if (c.status !== 'PAUSE_OVERDUE') {
        usableCardCount += 1;
        totalSafePaise += toPaise(c.safeToSpendInr);
      }
    }
  }

  return {
    targetUtilisationPct: targetPct,
    totalCardBalance: fromPaise(totalBalPaise),
    totalCreditLimit: fromPaise(totalLimitPaise),
    overallUtilisationPct: totalLimitPaise > 0 ? calcUtilPctFromPaise(totalBalPaise, totalLimitPaise) : null,
    totalSafeToSpendInr: fromPaise(totalSafePaise),
    usableCardCount,
    overdueCardCount,
    missingLimitCount,
    cards,
  };
}

/**
 * Feature #1: "Should I Swipe This?" — Deterministic Pre-Purchase Card Picker.
 * Never recommends overdue, closed, or over-limit cards.
 * Never uses AI for calculations or ranking.
 */
export function evaluatePurchase(
  accounts: AdvisorCardInput[],
  rawPurchaseAmountInr: number,
  rawTargetUtilisationPct: number = UTILISATION_GUIDELINES.DEFAULT_TARGET_PERCENT,
): PurchaseAdvisorResult {
  const targetPct = clampTargetPct(rawTargetUtilisationPct);
  const portfolio = computePortfolioSafeToSpend(accounts, targetPct);
  const disclaimer =
    'Estimates use your latest confirmed report balances and an adjustable general utilisation guideline (not an official CIBIL rule). Account for any unbilled spends since your report date.';

  const purchasePaise = Number.isFinite(rawPurchaseAmountInr) ? toPaise(rawPurchaseAmountInr) : 0;
  if (purchasePaise <= 0) {
    return {
      purchaseAmountInr: 0,
      targetUtilisationPct: targetPct,
      recommendationType: 'INVALID_AMOUNT',
      headline: 'Enter a purchase amount to compare your cards',
      summary: 'Type any planned expense in INR to see which credit card keeps your utilisation safest.',
      recommendedCardId: null,
      splitSuggestion: null,
      portfolioCurrentUtilisationPct: portfolio.overallUtilisationPct,
      portfolioProjectedUtilisationPct: portfolio.overallUtilisationPct,
      portfolioWarning: null,
      totalSafeToSpendInr: portfolio.totalSafeToSpendInr,
      evaluations: [],
      disclaimer,
    };
  }

  const purchaseAmountInr = fromPaise(purchasePaise);
  const totalLimitPaise = toPaise(portfolio.totalCreditLimit);
  const totalBalPaise = toPaise(portfolio.totalCardBalance);
  const portfolioProjectedUtil =
    totalLimitPaise > 0 ? calcUtilPctFromPaise(totalBalPaise + purchasePaise, totalLimitPaise) : null;

  if (portfolio.cards.length === 0) {
    return {
      purchaseAmountInr,
      targetUtilisationPct: targetPct,
      recommendationType: 'NO_ELIGIBLE_CARDS',
      headline: 'Use UPI or Debit Card',
      summary: 'No active credit cards were found in your latest report.',
      recommendedCardId: null,
      splitSuggestion: null,
      portfolioCurrentUtilisationPct: null,
      portfolioProjectedUtilisationPct: null,
      portfolioWarning: null,
      totalSafeToSpendInr: 0,
      evaluations: [],
      disclaimer,
    };
  }

  const evaluations: CardPurchaseEvaluation[] = portfolio.cards.map((card) => {
    const balPaise = toPaise(card.currentBalance);
    const projectedBalPaise = balPaise + purchasePaise;

    if (card.status === 'NOT_USABLE') {
      return {
        accountId: card.accountId,
        lenderName: card.lenderName,
        maskedAccountNumber: card.maskedAccountNumber,
        verdict: 'UNAVAILABLE',
        currentBalance: card.currentBalance,
        projectedBalance: fromPaise(projectedBalPaise),
        creditLimit: card.creditLimit,
        currentUtilisationPct: card.currentUtilisationPct,
        projectedUtilisationPct: card.creditLimit ? calcUtilPctFromPaise(projectedBalPaise, toPaise(card.creditLimit)) : null,
        safeToSpendBeforeInr: 0,
        safeToSpendAfterInr: 0,
        interestRateApr: card.interestRateApr,
        staysUnderTarget: false,
        reason: `Account is ${card.accountStatus.replace(/_/g, ' ')} and cannot be used.`,
      };
    }

    if (card.status === 'PAUSE_OVERDUE') {
      return {
        accountId: card.accountId,
        lenderName: card.lenderName,
        maskedAccountNumber: card.maskedAccountNumber,
        verdict: 'AVOID_OVERDUE',
        currentBalance: card.currentBalance,
        projectedBalance: fromPaise(projectedBalPaise),
        creditLimit: card.creditLimit,
        currentUtilisationPct: card.currentUtilisationPct,
        projectedUtilisationPct: card.creditLimit ? calcUtilPctFromPaise(projectedBalPaise, toPaise(card.creditLimit)) : null,
        safeToSpendBeforeInr: 0,
        safeToSpendAfterInr: 0,
        interestRateApr: card.interestRateApr,
        staysUnderTarget: false,
        reason: 'Avoid spending on a card with overdue dues or active DPD markers.',
      };
    }

    if (card.status === 'MISSING_LIMIT' || card.creditLimit === null || card.creditLimit <= 0) {
      return {
        accountId: card.accountId,
        lenderName: card.lenderName,
        maskedAccountNumber: card.maskedAccountNumber,
        verdict: 'NEEDS_LIMIT',
        currentBalance: card.currentBalance,
        projectedBalance: fromPaise(projectedBalPaise),
        creditLimit: null,
        currentUtilisationPct: null,
        projectedUtilisationPct: null,
        safeToSpendBeforeInr: null,
        safeToSpendAfterInr: null,
        interestRateApr: card.interestRateApr,
        staysUnderTarget: false,
        reason: 'Credit limit is missing — add it in Account Details before using this card for planning.',
      };
    }

    const limitPaise = toPaise(card.creditLimit);
    const targetLimitPaise = calcTargetLimitPaise(limitPaise, targetPct);
    const projectedUtil = calcUtilPctFromPaise(projectedBalPaise, limitPaise);
    const safeBefore = toPaise(card.safeToSpendInr);
    const safeAfter = Math.max(0, targetLimitPaise - projectedBalPaise);

    if (projectedBalPaise > limitPaise) {
      const overBy = fromPaise(projectedBalPaise - limitPaise);
      return {
        accountId: card.accountId,
        lenderName: card.lenderName,
        maskedAccountNumber: card.maskedAccountNumber,
        verdict: 'OVER_LIMIT',
        currentBalance: card.currentBalance,
        projectedBalance: fromPaise(projectedBalPaise),
        creditLimit: card.creditLimit,
        currentUtilisationPct: card.currentUtilisationPct,
        projectedUtilisationPct: projectedUtil,
        safeToSpendBeforeInr: fromPaise(safeBefore),
        safeToSpendAfterInr: 0,
        interestRateApr: card.interestRateApr,
        staysUnderTarget: false,
        reason: `Exceeds reported credit limit by ${formatInrSimple(overBy)} (decline / over-limit fee risk).`,
      };
    }

    const staysUnderTarget = projectedBalPaise <= targetLimitPaise;
    if (staysUnderTarget) {
      return {
        accountId: card.accountId,
        lenderName: card.lenderName,
        maskedAccountNumber: card.maskedAccountNumber,
        verdict: 'GOOD_OPTION',
        currentBalance: card.currentBalance,
        projectedBalance: fromPaise(projectedBalPaise),
        creditLimit: card.creditLimit,
        currentUtilisationPct: card.currentUtilisationPct,
        projectedUtilisationPct: projectedUtil,
        safeToSpendBeforeInr: fromPaise(safeBefore),
        safeToSpendAfterInr: fromPaise(safeAfter),
        interestRateApr: card.interestRateApr,
        staysUnderTarget: true,
        reason: `Stays within your ${targetPct}% target (${card.currentUtilisationPct?.toFixed(1)}% → ${projectedUtil.toFixed(1)}%), leaving ${formatInrSimple(fromPaise(safeAfter))} safe headroom.`,
      };
    }

    return {
      accountId: card.accountId,
      lenderName: card.lenderName,
      maskedAccountNumber: card.maskedAccountNumber,
      verdict: 'CAUTION_ABOVE_TARGET',
      currentBalance: card.currentBalance,
      projectedBalance: fromPaise(projectedBalPaise),
      creditLimit: card.creditLimit,
      currentUtilisationPct: card.currentUtilisationPct,
      projectedUtilisationPct: projectedUtil,
      safeToSpendBeforeInr: fromPaise(safeBefore),
      safeToSpendAfterInr: 0,
      interestRateApr: card.interestRateApr,
      staysUnderTarget: false,
      reason: `Would push utilisation from ${card.currentUtilisationPct?.toFixed(1)}% to ${projectedUtil.toFixed(1)}% (above ${targetPct}% target).`,
    };
  });

  // Sort deterministically:
  // 1) Stays under target first
  // 2) Within-limit caution cards next
  // 3) Needs limit, overdue, over-limit, unavailable last
  const verdictRank: Record<PurchaseVerdict, number> = {
    BEST_CHOICE: 0,
    GOOD_OPTION: 1,
    CAUTION_ABOVE_TARGET: 2,
    NEEDS_LIMIT: 3,
    AVOID_OVERDUE: 4,
    OVER_LIMIT: 5,
    UNAVAILABLE: 6,
  };

  evaluations.sort((a, b) => {
    const rankDiff = verdictRank[a.verdict] - verdictRank[b.verdict];
    if (rankDiff !== 0) return rankDiff;

    const utilA = a.projectedUtilisationPct ?? Number.POSITIVE_INFINITY;
    const utilB = b.projectedUtilisationPct ?? Number.POSITIVE_INFINITY;
    if (utilA !== utilB) return utilA - utilB;

    const aprA = a.interestRateApr ?? Number.POSITIVE_INFINITY;
    const aprB = b.interestRateApr ?? Number.POSITIVE_INFINITY;
    if (aprA !== aprB) return aprA - aprB;

    const headA = a.safeToSpendAfterInr ?? -1;
    const headB = b.safeToSpendAfterInr ?? -1;
    if (headB !== headA) return headB - headA;

    return a.lenderName.localeCompare(b.lenderName);
  });

  const portfolioWarning =
    portfolioProjectedUtil !== null && portfolioProjectedUtil > targetPct
      ? `Note: combined card utilisation across all active cards would rise from ${portfolio.overallUtilisationPct?.toFixed(1)}% to ${portfolioProjectedUtil.toFixed(1)}% (above your ${targetPct}% target).`
      : null;

  // Case 1: At least one card stays safely at or under target!
  const underTargetCards = evaluations.filter((e) => e.staysUnderTarget);
  if (underTargetCards.length > 0) {
    underTargetCards[0].verdict = 'BEST_CHOICE';
    const best = underTargetCards[0];
    return {
      purchaseAmountInr,
      targetUtilisationPct: targetPct,
      recommendationType: 'USE_CARD',
      headline: `Use ${best.lenderName} (${best.maskedAccountNumber})`,
      summary: `Keeps card utilisation at ${best.projectedUtilisationPct?.toFixed(1)}% (within your ${targetPct}% guideline) with ${formatInrSimple(best.safeToSpendAfterInr ?? 0)} headroom left.`,
      recommendedCardId: best.accountId,
      splitSuggestion: null,
      portfolioCurrentUtilisationPct: portfolio.overallUtilisationPct,
      portfolioProjectedUtilisationPct: portfolioProjectedUtil,
      portfolioWarning,
      totalSafeToSpendInr: portfolio.totalSafeToSpendInr,
      evaluations,
      disclaimer,
    };
  }

  // Case 2: No single card stays under target, check if a Card + UPI/Debit split preserves target!
  const splitCandidates = portfolio.cards
    .filter((c) => c.status === 'SAFE' && c.safeToSpendInr !== null && c.safeToSpendInr > 0 && c.creditLimit !== null)
    .sort((a, b) => (b.safeToSpendInr ?? 0) - (a.safeToSpendInr ?? 0));

  if (splitCandidates.length > 0) {
    const bestSplitCard = splitCandidates[0];
    const cardPartPaise = Math.min(purchasePaise, toPaise(bestSplitCard.safeToSpendInr));
    const upiPartPaise = Math.max(0, purchasePaise - cardPartPaise);
    const projectedUtil = calcUtilPctFromPaise(
      toPaise(bestSplitCard.currentBalance) + cardPartPaise,
      toPaise(bestSplitCard.creditLimit),
    );
    const splitSuggestion: SplitSuggestion = {
      accountId: bestSplitCard.accountId,
      lenderName: bestSplitCard.lenderName,
      maskedAccountNumber: bestSplitCard.maskedAccountNumber,
      cardAmountInr: fromPaise(cardPartPaise),
      upiDebitAmountInr: fromPaise(upiPartPaise),
      projectedCardUtilisationPct: projectedUtil,
      explanation: `Put ${formatInrSimple(fromPaise(cardPartPaise))} on ${bestSplitCard.lenderName} (reaches ${projectedUtil.toFixed(1)}%) and pay ${formatInrSimple(fromPaise(upiPartPaise))} via UPI / Debit to stay within ${targetPct}%.`,
    };

    return {
      purchaseAmountInr,
      targetUtilisationPct: targetPct,
      recommendationType: 'SPLIT_CARD_AND_UPI',
      headline: `Split: ${formatInrSimple(splitSuggestion.cardAmountInr)} on ${splitSuggestion.lenderName} + ${formatInrSimple(splitSuggestion.upiDebitAmountInr)} UPI/Debit`,
      summary: `No single card can take ${formatInrSimple(purchaseAmountInr)} within ${targetPct}%. Splitting keeps every card at or below your guideline.`,
      recommendedCardId: bestSplitCard.accountId,
      splitSuggestion,
      portfolioCurrentUtilisationPct: portfolio.overallUtilisationPct,
      portfolioProjectedUtilisationPct: portfolioProjectedUtil,
      portfolioWarning,
      totalSafeToSpendInr: portfolio.totalSafeToSpendInr,
      evaluations,
      disclaimer,
    };
  }

  // Case 3: No safe headroom at all — advise UPI/Debit!
  const hasCautionCard = evaluations.some((e) => e.verdict === 'CAUTION_ABOVE_TARGET');
  const lowestCaution = evaluations.find((e) => e.verdict === 'CAUTION_ABOVE_TARGET');

  return {
    purchaseAmountInr,
    targetUtilisationPct: targetPct,
    recommendationType: hasCautionCard ? 'CAUTION_CARD_OR_UPI' : 'USE_UPI_DEBIT',
    headline: 'Pay via UPI or Debit Card instead',
    summary: hasCautionCard && lowestCaution
      ? `All usable cards are already above your ${targetPct}% target (or overdue). Using UPI/Debit protects utilisation. If you must use a card, ${lowestCaution.lenderName} has the lowest projected utilisation (${lowestCaution.projectedUtilisationPct?.toFixed(1)}%).`
      : 'Every active card is overdue, maxed out, or missing a credit limit. Use UPI or Debit Card to protect your credit profile.',
    recommendedCardId: null,
    splitSuggestion: null,
    portfolioCurrentUtilisationPct: portfolio.overallUtilisationPct,
    portfolioProjectedUtilisationPct: portfolioProjectedUtil,
    portfolioWarning,
    totalSafeToSpendInr: portfolio.totalSafeToSpendInr,
    evaluations,
    disclaimer,
  };
}
