import {
  MANDATORY_DISCLAIMERS,
  type AccountStatus,
  type AccountType,
  type ReportChangeItem,
  type VerificationStatus,
} from '@scoresaathi/shared';
import { buildAccountMatchKey } from '../utils/crypto.js';
import { calcUtilisationPct, formatInr, fromPaise, roundPercent, toPaise } from '../utils/money.js';

export interface ComparableAccount {
  id: string;
  lenderName: string;
  maskedAccountNumber: string;
  accountMatchKey?: string;
  accountType: AccountType;
  accountStatus: AccountStatus;
  currentBalance: number;
  creditLimit: number | null;
  overdueAmount: number;
  daysPastDue: number;
}

export interface ComparableEnquiry {
  enquirerName: string;
  enquiryDate: string;
  enquiryPurpose: string;
}

export interface ComparablePlanAction {
  accountId: string;
  accountMatchKey: string;
  recommendedAmount: number;
  actualPaidAmount: number | null;
  expectedBalanceAfter: number;
  stepCategory: string;
  status: string;
}

export interface ComparisonOutput {
  previousScore: number | null;
  latestScore: number | null;
  scoreDelta: number | null;
  previousTotalBal: number;
  latestTotalBal: number;
  previousUtilPct: number | null;
  latestUtilPct: number | null;
  verifiedCount: number;
  partialCount: number;
  notReflectedCount: number;
  manualReviewCount: number;
  summaryText: string;
  changes: ReportChangeItem[];
}

function normalizeLenderForCompare(name: string): string {
  return name
    .toUpperCase()
    .replace(/\b(LTD|LIMITED|INDIA|FINANCE|FINSERV)\b/g, '')
    .replace(/[^A-Z0-9]/g, '');
}

function getKey(a: ComparableAccount): string {
  return a.accountMatchKey || buildAccountMatchKey(a.lenderName, a.maskedAccountNumber, a.accountType);
}

function totalCardUtil(accounts: ComparableAccount[]): number | null {
  let bal = 0;
  let lim = 0;
  for (const a of accounts) {
    if (a.accountStatus !== 'CLOSED' && a.accountType === 'CREDIT_CARD' && a.creditLimit && a.creditLimit > 0) {
      bal += toPaise(a.currentBalance);
      lim += toPaise(a.creditLimit);
    }
  }
  return lim > 0 ? roundPercent((bal / lim) * 100) : null;
}

/**
 * Deterministic Report-to-Report Verification Engine.
 * Matches accounts strictly by lender + type + masked tail — NEVER assumes similar accounts match.
 * Distinguishes planned actions from actually observed report updates.
 */
export function compareCreditReports(params: {
  previousScore: number | null;
  latestScore: number | null;
  previousAccounts: ComparableAccount[];
  latestAccounts: ComparableAccount[];
  previousEnquiries?: ComparableEnquiry[];
  latestEnquiries?: ComparableEnquiry[];
  latestReportIncomplete?: boolean;
  plannedActions?: ComparablePlanAction[];
}): ComparisonOutput {
  const changes: ReportChangeItem[] = [];
  const prevByKey = new Map<string, ComparableAccount>();
  const latestByKey = new Map<string, ComparableAccount>();
  const expectedBalByKey = new Map<string, number>();
  const expectedOverdueCleared = new Set<string>();

  for (const a of params.previousAccounts) prevByKey.set(getKey(a), a);
  for (const a of params.latestAccounts) latestByKey.set(getKey(a), a);

  for (const act of params.plannedActions ?? []) {
    if (act.status === 'SKIPPED') continue;
    const prev = expectedBalByKey.get(act.accountMatchKey);
    if (prev === undefined || act.expectedBalanceAfter < prev) {
      expectedBalByKey.set(act.accountMatchKey, act.expectedBalanceAfter);
    }
    if (act.stepCategory === 'OVERDUE_CLEARANCE') {
      expectedOverdueCleared.add(act.accountMatchKey);
    }
  }

  // Flag incomplete latest report immediately
  if (params.latestReportIncomplete || params.latestAccounts.length === 0) {
    changes.push({
      accountMatchKey: null,
      matchConfidence: 'UNMATCHED',
      changeType: 'MISMATCHED_IDENTIFIER',
      fieldName: 'reportCompleteness',
      accountLabel: 'Latest Uploaded Report',
      previousValue: `${params.previousAccounts.length} accounts`,
      latestValue: `${params.latestAccounts.length} accounts`,
      expectedValue: null,
      observedDelta: null,
      verificationStatus: 'REQUIRES_MANUAL_REVIEW',
      explanation:
        'The latest report appears incomplete or unreadable (0 accounts confirmed). Automated account verification cannot conclude safely until missing accounts are reviewed or entered manually.',
    });
  }

  // Compare score (NEVER claim causation!)
  const scoreDelta =
    params.previousScore !== null && params.latestScore !== null
      ? params.latestScore - params.previousScore
      : null;

  if (params.previousScore !== null || params.latestScore !== null) {
    changes.push({
      accountMatchKey: null,
      matchConfidence: 'HIGH',
      changeType: 'SCORE_CHANGE',
      fieldName: 'reportedScore',
      accountLabel: 'Reported Credit Score',
      previousValue: params.previousScore !== null ? String(params.previousScore) : 'Not reported',
      latestValue: params.latestScore !== null ? String(params.latestScore) : 'Not reported',
      expectedValue: null,
      observedDelta: scoreDelta !== null ? `${scoreDelta >= 0 ? '+' : ''}${scoreDelta} pts` : null,
      verificationStatus: scoreDelta === null ? 'REQUIRES_MANUAL_REVIEW' : 'NO_EXPECTED_CHANGE',
      explanation:
        scoreDelta !== null
          ? `Reported score changed by ${scoreDelta >= 0 ? '+' : ''}${scoreDelta} points between reports. Note: ScoreSaathi does not claim that any specific payment action caused this change.`
          : 'Score unavailable in one of the reports; cannot compare score delta.',
    });
  }

  // Check matched and missing accounts
  for (const [key, prev] of prevByKey.entries()) {
    const label = `${prev.lenderName} • ${prev.maskedAccountNumber}`;
    const latest = latestByKey.get(key);

    if (!latest) {
      // Check if there is an unmatched account with same normalized lender + type (possible masked identifier mismatch)
      const similarUnmatched = Array.from(latestByKey.entries()).find(
        ([k, acc]) =>
          !prevByKey.has(k) &&
          acc.accountType === prev.accountType &&
          normalizeLenderForCompare(acc.lenderName) === normalizeLenderForCompare(prev.lenderName),
      );

      if (similarUnmatched) {
        changes.push({
          accountMatchKey: key,
          matchConfidence: 'LOW',
          changeType: 'MISMATCHED_IDENTIFIER',
          fieldName: 'maskedAccountNumber',
          accountLabel: label,
          previousValue: prev.maskedAccountNumber,
          latestValue: similarUnmatched[1].maskedAccountNumber,
          expectedValue: prev.maskedAccountNumber,
          observedDelta: 'Identifier changed',
          verificationStatus: 'REQUIRES_MANUAL_REVIEW',
          explanation:
            'A similarly named account exists with a different masked identifier. ScoreSaathi refuses to assume they are the same account—please verify manually.',
        });
      } else {
        changes.push({
          accountMatchKey: key,
          matchConfidence: 'UNMATCHED',
          changeType: 'MISSING_ACCOUNT',
          fieldName: 'accountPresence',
          accountLabel: label,
          previousValue: `${prev.accountStatus} (${formatInr(prev.currentBalance)})`,
          latestValue: 'Not found in latest report',
          expectedValue: null,
          observedDelta: 'Missing',
          verificationStatus: 'REQUIRES_MANUAL_REVIEW',
          explanation:
            'This account appeared in the previous report but is absent from the latest report. It could be omitted by extraction, re-indexed, or removed—manual review recommended.',
        });
      }
      continue;
    }

    // 1. Overdue comparison
    const prevOverdue = toPaise(prev.overdueAmount);
    const latestOverdue = toPaise(latest.overdueAmount);
    if (prevOverdue !== latestOverdue || expectedOverdueCleared.has(key)) {
      const deltaPaise = latestOverdue - prevOverdue;
      let status: VerificationStatus = 'NO_EXPECTED_CHANGE';
      let explanation = '';

      if (expectedOverdueCleared.has(key)) {
        if (latestOverdue === 0) {
          status = 'VERIFIED';
          explanation = 'Planned overdue clearance is fully reflected (₹0.00 overdue) in the latest report.';
        } else if (latestOverdue < prevOverdue) {
          status = 'PARTIALLY_VERIFIED';
          explanation = `Overdue amount decreased from ${formatInr(prev.overdueAmount)} to ${formatInr(latest.overdueAmount)}, but has not reached ₹0.00 yet.`;
        } else {
          status = 'NOT_YET_REFLECTED';
          explanation = 'Overdue clearance was planned, but the latest report still shows the previous overdue balance or higher.';
        }
      } else {
        status = latestOverdue < prevOverdue ? 'VERIFIED' : latestOverdue > prevOverdue ? 'REQUIRES_MANUAL_REVIEW' : 'NO_EXPECTED_CHANGE';
        explanation =
          latestOverdue < prevOverdue
            ? 'Overdue balance decreased compared with the previous report.'
            : latestOverdue > prevOverdue
              ? 'Overdue balance increased. Review lender statements immediately.'
              : 'No change in overdue balance.';
      }

      changes.push({
        accountMatchKey: key,
        matchConfidence: 'HIGH',
        changeType: 'OVERDUE_CHANGE',
        fieldName: 'overdueAmount',
        accountLabel: label,
        previousValue: formatInr(prev.overdueAmount),
        latestValue: formatInr(latest.overdueAmount),
        expectedValue: expectedOverdueCleared.has(key) ? formatInr(0) : null,
        observedDelta: `${deltaPaise >= 0 ? '+' : '-'}${formatInr(Math.abs(fromPaise(deltaPaise)))}`,
        verificationStatus: status,
        explanation,
      });
    }

    // 2. Balance comparison
    const prevBal = toPaise(prev.currentBalance);
    const latestBal = toPaise(latest.currentBalance);
    const expectedBal = expectedBalByKey.has(key) ? toPaise(expectedBalByKey.get(key)!) : null;
    const balDeltaPaise = latestBal - prevBal;

    let balStatus: VerificationStatus;
    let balExplanation: string;

    if (expectedBal !== null) {
      const tolerancePaise = 10000; // ₹100 rounding/accrued interest tolerance
      if (latestBal <= expectedBal + tolerancePaise) {
        balStatus = 'VERIFIED';
        balExplanation =
          latestBal < expectedBal
            ? `Balance dropped further than planned target (${formatInr(fromPaise(expectedBal))}).`
            : 'Observed balance matches the planned post-payment target.';
      } else if (latestBal < prevBal) {
        balStatus = 'PARTIALLY_VERIFIED';
        balExplanation = `Balance decreased by ${formatInr(fromPaise(prevBal - latestBal))}, but remains above the planned target of ${formatInr(fromPaise(expectedBal))}.`;
      } else {
        balStatus = 'NOT_YET_REFLECTED';
        balExplanation = `Expected balance reduction toward ${formatInr(fromPaise(expectedBal))} is not yet reflected in this report (possibly due to new spends or reporting cut-off date).`;
      }
    } else if (balDeltaPaise < 0) {
      balStatus = 'VERIFIED';
      balExplanation = `Balance decreased by ${formatInr(fromPaise(Math.abs(balDeltaPaise)))}.`;
    } else if (balDeltaPaise === 0) {
      balStatus = 'NO_EXPECTED_CHANGE';
      balExplanation = 'Balance remained unchanged between reports.';
    } else {
      balStatus = 'REQUIRES_MANUAL_REVIEW';
      balExplanation = `Balance increased by ${formatInr(fromPaise(balDeltaPaise))}. Confirm whether this reflects new spending, fees, or interest.`;
    }

    changes.push({
      accountMatchKey: key,
      matchConfidence: 'HIGH',
      changeType: 'BALANCE_CHANGE',
      fieldName: 'currentBalance',
      accountLabel: label,
      previousValue: formatInr(prev.currentBalance),
      latestValue: formatInr(latest.currentBalance),
      expectedValue: expectedBal !== null ? formatInr(fromPaise(expectedBal)) : null,
      observedDelta: `${balDeltaPaise >= 0 ? '+' : '-'}${formatInr(Math.abs(fromPaise(balDeltaPaise)))}`,
      verificationStatus: balStatus,
      explanation: balExplanation,
    });

    // 3. Utilisation change for credit cards
    if (prev.accountType === 'CREDIT_CARD' && (prev.creditLimit || latest.creditLimit)) {
      const pUtil = calcUtilisationPct(prev.currentBalance, prev.creditLimit);
      const lUtil = calcUtilisationPct(latest.currentBalance, latest.creditLimit);
      if (pUtil !== null && lUtil !== null && pUtil !== lUtil) {
        const diff = roundPercent(lUtil - pUtil);
        changes.push({
          accountMatchKey: key,
          matchConfidence: 'HIGH',
          changeType: 'UTILISATION_CHANGE',
          fieldName: 'utilisationPct',
          accountLabel: label,
          previousValue: `${pUtil.toFixed(2)}%`,
          latestValue: `${lUtil.toFixed(2)}%`,
          expectedValue:
            expectedBal !== null && latest.creditLimit
              ? `${(calcUtilisationPct(fromPaise(expectedBal), latest.creditLimit) ?? 0).toFixed(2)}%`
              : null,
          observedDelta: `${diff >= 0 ? '+' : ''}${diff.toFixed(2)}%`,
          verificationStatus: diff < 0 ? 'VERIFIED' : 'REQUIRES_MANUAL_REVIEW',
          explanation:
            diff < 0
              ? `Credit utilisation improved by ${Math.abs(diff).toFixed(2)} percentage points.`
              : `Credit utilisation rose by ${diff.toFixed(2)} percentage points.`,
        });
      }
    }

    // 4. Status / closed account changes
    if (prev.accountStatus !== latest.accountStatus) {
      const isClosure = latest.accountStatus === 'CLOSED';
      changes.push({
        accountMatchKey: key,
        matchConfidence: 'HIGH',
        changeType: isClosure ? 'CLOSED_ACCOUNT' : 'STATUS_CHANGE',
        fieldName: 'accountStatus',
        accountLabel: label,
        previousValue: prev.accountStatus,
        latestValue: latest.accountStatus,
        expectedValue: null,
        observedDelta: `${prev.accountStatus} → ${latest.accountStatus}`,
        verificationStatus:
          isClosure && toPaise(latest.currentBalance) > 0
            ? 'REQUIRES_MANUAL_REVIEW'
            : latest.accountStatus === 'ACTIVE' && prev.accountStatus === 'OVERDUE'
              ? 'VERIFIED'
              : 'NO_EXPECTED_CHANGE',
        explanation:
          isClosure && toPaise(latest.currentBalance) > 0
            ? 'Account changed to CLOSED but still reports a non-zero balance. Review closure documentation.'
            : latest.accountStatus === 'ACTIVE' && prev.accountStatus === 'OVERDUE'
              ? 'Account status recovered from OVERDUE to ACTIVE.'
              : `Account status changed from ${prev.accountStatus} to ${latest.accountStatus}.`,
      });
    }
    // 5. Days past due / payment history status comparison
    if (prev.daysPastDue !== latest.daysPastDue) {
      const improved = latest.daysPastDue < prev.daysPastDue;
      changes.push({
        accountMatchKey: key,
        matchConfidence: 'HIGH',
        changeType: 'PAYMENT_HISTORY_CHANGE',
        fieldName: 'daysPastDue',
        accountLabel: label,
        previousValue: `${prev.daysPastDue} DPD`,
        latestValue: `${latest.daysPastDue} DPD`,
        expectedValue: improved ? '0 DPD' : null,
        observedDelta: `${latest.daysPastDue - prev.daysPastDue} DPD`,
        verificationStatus: improved ? (latest.daysPastDue === 0 ? 'VERIFIED' : 'PARTIALLY_VERIFIED') : 'REQUIRES_MANUAL_REVIEW',
        explanation: improved
          ? `Reported days past due improved from ${prev.daysPastDue} to ${latest.daysPastDue}.`
          : `Reported days past due increased from ${prev.daysPastDue} to ${latest.daysPastDue}. Review lender statement promptly.`,
      });
    }
  }

  // Detect newly added accounts in latest report
  for (const [key, latest] of latestByKey.entries()) {
    if (!prevByKey.has(key)) {
      const alreadyFlaggedMismatch = changes.some(
        (c) =>
          c.changeType === 'MISMATCHED_IDENTIFIER' &&
          c.latestValue === latest.maskedAccountNumber &&
          c.accountLabel.toUpperCase().startsWith(latest.lenderName.toUpperCase().slice(0, 8)),
      );
      if (alreadyFlaggedMismatch) continue;

      changes.push({
        accountMatchKey: key,
        matchConfidence: 'HIGH',
        changeType: 'NEW_ACCOUNT',
        fieldName: 'accountPresence',
        accountLabel: `${latest.lenderName} • ${latest.maskedAccountNumber}`,
        previousValue: 'Not present',
        latestValue: `${latest.accountStatus} (${formatInr(latest.currentBalance)})`,
        expectedValue: null,
        observedDelta: 'New account',
        verificationStatus: 'REQUIRES_MANUAL_REVIEW',
        explanation:
          'New account detected in the latest report. Confirm you opened this facility; if unrecognised, investigate immediately.',
      });
    }
  }

  // Detect new credit enquiries
  if (params.previousEnquiries && params.latestEnquiries) {
    const prevEnqSet = new Set(
      params.previousEnquiries.map((e) => `${e.enquirerName.toUpperCase()}|${e.enquiryDate}`),
    );
    const newEnquiries = params.latestEnquiries.filter(
      (e) => !prevEnqSet.has(`${e.enquirerName.toUpperCase()}|${e.enquiryDate}`),
    );
    if (newEnquiries.length > 0) {
      changes.push({
        accountMatchKey: null,
        matchConfidence: 'HIGH',
        changeType: 'ENQUIRY_CHANGE',
        fieldName: 'enquiries',
        accountLabel: 'Credit Enquiries',
        previousValue: `${params.previousEnquiries.length} total`,
        latestValue: `${params.latestEnquiries.length} total`,
        expectedValue: null,
        observedDelta: `+${newEnquiries.length} new`,
        verificationStatus: 'REQUIRES_MANUAL_REVIEW',
        explanation: `${newEnquiries.length} new enquiry entry(ies) appeared: ${newEnquiries.map((e) => e.enquirerName).join(', ')}. Verify you authorised each enquiry.`,
      });
    }
  }

  const verifiedCount = changes.filter((c) => c.verificationStatus === 'VERIFIED').length;
  const partialCount = changes.filter((c) => c.verificationStatus === 'PARTIALLY_VERIFIED').length;
  const notReflectedCount = changes.filter((c) => c.verificationStatus === 'NOT_YET_REFLECTED').length;
  const manualReviewCount = changes.filter((c) => c.verificationStatus === 'REQUIRES_MANUAL_REVIEW').length;

  const previousTotalBal = fromPaise(
    params.previousAccounts.filter((a) => a.accountStatus !== 'CLOSED').reduce((s, a) => s + toPaise(a.currentBalance), 0),
  );
  const latestTotalBal = fromPaise(
    params.latestAccounts.filter((a) => a.accountStatus !== 'CLOSED').reduce((s, a) => s + toPaise(a.currentBalance), 0),
  );
  const previousUtilPct = totalCardUtil(params.previousAccounts);
  const latestUtilPct = totalCardUtil(params.latestAccounts);

  const summaryText = [
    `Compared reports: ${verifiedCount} verified, ${partialCount} partially verified, ${notReflectedCount} not yet reflected, ${manualReviewCount} requiring manual review.`,
    previousUtilPct !== null && latestUtilPct !== null
      ? `Overall card utilisation moved from ${previousUtilPct.toFixed(2)}% to ${latestUtilPct.toFixed(2)}%.`
      : '',
    scoreDelta !== null
      ? `Reported score changed by ${scoreDelta >= 0 ? '+' : ''}${scoreDelta} pts.`
      : '',
    MANDATORY_DISCLAIMERS.VERIFICATION,
  ]
    .filter(Boolean)
    .join(' ');

  return {
    previousScore: params.previousScore,
    latestScore: params.latestScore,
    scoreDelta,
    previousTotalBal,
    latestTotalBal,
    previousUtilPct,
    latestUtilPct,
    verifiedCount,
    partialCount,
    notReflectedCount,
    manualReviewCount,
    summaryText,
    changes,
  };
}
