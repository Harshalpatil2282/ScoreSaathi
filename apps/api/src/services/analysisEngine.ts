import {
  MANDATORY_DISCLAIMERS,
  UTILISATION_GUIDELINES,
  type AccountStatus,
  type AccountType,
  type CreditAnalysisSummary,
  type CreditBureau,
  type CreditObservation,
} from '@scoresaathi/shared';
import { fromPaise, roundPercent, toPaise } from '../utils/money.js';

export interface AnalysisAccountInput {
  id: string;
  lenderName: string;
  maskedAccountNumber: string;
  accountType: AccountType;
  accountStatus: AccountStatus;
  currentBalance: number;
  creditLimit: number | null;
  overdueAmount: number;
  minimumDue: number | null;
  emiAmount: number | null;
  daysPastDue: number;
  openedDate: string | null;
  paymentStatusText: string | null;
  paymentHistories?: Array<{ monthYear: string; dpdCode: string; dpdDays: number }>;
}

export interface AnalysisEnquiryInput {
  enquiryDate: string;
  enquirerName: string;
  enquiryPurpose: string;
}

function monthsBetween(fromIso: string, toIso: string): number {
  const start = new Date(fromIso);
  const end = new Date(toIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  return Math.max(0, (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth()));
}

/**
 * Deterministic Credit Analysis Engine.
 * Uses transparent, auditable rules — NEVER invents a proprietary CIBIL formula
 * and NEVER guarantees specific credit score point changes.
 */
export function runCreditAnalysis(params: {
  reportId: string;
  reportDate: string;
  bureauName: CreditBureau;
  reportedScore: number | null;
  isSynthetic: boolean;
  targetUtilisationPct?: number;
  accounts: AnalysisAccountInput[];
  enquiries: AnalysisEnquiryInput[];
}): CreditAnalysisSummary {
  const targetUtil = params.targetUtilisationPct ?? UTILISATION_GUIDELINES.DEFAULT_TARGET_PERCENT;
  const observations: CreditObservation[] = [];

  let totalOutstandingPaise = 0;
  let totalCardBalancePaise = 0;
  let totalCardLimitPaise = 0;
  let totalOverduePaise = 0;
  let totalUpcomingEmiPaise = 0;
  let totalUpcomingMinDuePaise = 0;
  let activeAccountsCount = 0;
  let closedAccountsCount = 0;
  let overdueAccountsCount = 0;
  let totalHistoryMonths = 0;
  let onTimeHistoryMonths = 0;
  const accountAges: number[] = [];

  const isClosed = (s: AccountStatus) => s === 'CLOSED';
  const isCard = (t: AccountType) => t === 'CREDIT_CARD';

  for (const acct of params.accounts) {
    const label = `${acct.lenderName} (${acct.maskedAccountNumber})`;
    const balPaise = toPaise(acct.currentBalance);
    const limitPaise = acct.creditLimit !== null ? toPaise(acct.creditLimit) : 0;
    const overduePaise = toPaise(acct.overdueAmount);

    if (isClosed(acct.accountStatus)) {
      closedAccountsCount += 1;
    } else {
      activeAccountsCount += 1;
      totalOutstandingPaise += balPaise;
      totalOverduePaise += overduePaise;
      totalUpcomingEmiPaise += toPaise(acct.emiAmount);
      totalUpcomingMinDuePaise += toPaise(acct.minimumDue);
    }

    if (acct.openedDate) {
      accountAges.push(monthsBetween(acct.openedDate, params.reportDate));
    }

    // Payment history tracking
    if (acct.paymentHistories && acct.paymentHistories.length > 0) {
      for (const h of acct.paymentHistories) {
        totalHistoryMonths += 1;
        if (h.dpdDays === 0 && (h.dpdCode === '000' || h.dpdCode.toUpperCase() === 'STD')) {
          onTimeHistoryMonths += 1;
        }
      }
    }

    // RULE 1: Overdue / delinquent balance
    if (overduePaise > 0 || acct.accountStatus === 'OVERDUE' || acct.daysPastDue > 0) {
      overdueAccountsCount += 1;
      observations.push({
        id: `obs-overdue-${acct.id}`,
        code: 'OVERDUE_BALANCE',
        category: 'PAYMENT_HISTORY',
        title: `Overdue payment reported on ${acct.lenderName}`,
        accountId: acct.id,
        accountLabel: label,
        actualValue: `₹${fromPaise(overduePaise).toLocaleString('en-IN')} overdue${acct.daysPastDue > 0 ? ` (${acct.daysPastDue} DPD)` : ''}`,
        whyItMatters:
          'Reported delinquencies and days-past-due (DPD) markers are among the strongest negative signals lenders review.',
        recommendedAction:
          'Prioritise clearing the overdue balance after covering mandatory EMIs and minimum dues. If you believe this overdue marker is inaccurate, verify your bank statement before considering a formal dispute.',
        priority: 'CRITICAL',
        limitations:
          'Bureau update lag varies by lender; even after clearing dues, historical DPD entries may remain visible on reports.',
      });
    }

    // RULE 2: Written-off / Settled status
    if (acct.accountStatus === 'WRITTEN_OFF' || acct.accountStatus === 'SETTLED') {
      observations.push({
        id: `obs-status-${acct.id}`,
        code: acct.accountStatus === 'WRITTEN_OFF' ? 'ACCOUNT_WRITTEN_OFF' : 'ACCOUNT_SETTLED',
        category: 'PAYMENT_HISTORY',
        title: `Account marked ${acct.accountStatus.replace(/_/g, ' ')}`,
        accountId: acct.id,
        accountLabel: label,
        actualValue: acct.accountStatus.replace(/_/g, ' '),
        whyItMatters:
          'Lenders treat settled or written-off accounts as past repayment shortfalls, which can affect future credit approvals.',
        recommendedAction:
          'Confirm with the lender whether any residual balance remains payable and obtain a No Objection Certificate (NOC) once closed accurately.',
        priority: 'HIGH',
        limitations:
          'Only the reporting lender can update account status after verifying repayment or closure terms.',
      });
    }

    // RULE 3: Closed account showing positive balance (potential reporting error)
    if (isClosed(acct.accountStatus) && balPaise > 0) {
      observations.push({
        id: `obs-closed-bal-${acct.id}`,
        code: 'CLOSED_WITH_BALANCE',
        category: 'DATA_QUALITY',
        title: `Closed account still reports a balance`,
        accountId: acct.id,
        accountLabel: label,
        actualValue: `₹${fromPaise(balPaise).toLocaleString('en-IN')} on CLOSED account`,
        whyItMatters:
          'A closed loan or card normally shows a zero balance. A non-zero figure may indicate stale reporting or residual charges.',
        recommendedAction:
          'Cross-check your closure letter/NOC. If paid in full, consider logging a dispute draft to verify with the lender and bureau.',
        priority: 'HIGH',
        limitations:
          'Sometimes a closure update lags one reporting cycle; verify the reporting date before escalating.',
      });
    }

    // RULE 4: Credit card utilisation
    if (!isClosed(acct.accountStatus) && isCard(acct.accountType)) {
      totalCardBalancePaise += balPaise;
      totalCardLimitPaise += limitPaise;

      if (limitPaise <= 0) {
        observations.push({
          id: `obs-nolimit-${acct.id}`,
          code: 'MISSING_CREDIT_LIMIT',
          category: 'DATA_QUALITY',
          title: `Credit limit missing for ${acct.lenderName} card`,
          accountId: acct.id,
          accountLabel: label,
          actualValue: 'No credit limit reported',
          whyItMatters:
            'Without a valid credit limit, accurate utilisation cannot be calculated in your repayment plan.',
          recommendedAction:
            'Enter your latest statement credit limit manually on the Account Details page so utilisation planning works accurately.',
          priority: 'MEDIUM',
          limitations: 'Missing limits often occur due to PDF extraction gaps or lender reporting omissions.',
        });
      } else {
        const utilPct = roundPercent((balPaise / limitPaise) * 100);
        if (utilPct > 100) {
          observations.push({
            id: `obs-overlimit-${acct.id}`,
            code: 'BALANCE_EXCEEDS_LIMIT',
            category: 'UTILISATION',
            title: `Card balance exceeds reported credit limit`,
            accountId: acct.id,
            accountLabel: label,
            actualValue: `${utilPct.toFixed(1)}% (₹${fromPaise(balPaise).toLocaleString('en-IN')} / ₹${fromPaise(limitPaise).toLocaleString('en-IN')})`,
            whyItMatters:
              'Exceeding your credit limit may trigger over-limit fees and indicates very high revolving credit usage.',
            recommendedAction:
              'Verify your latest credit limit and prioritize paying down the balance below your limit and toward your planning target.',
            priority: 'CRITICAL',
            limitations: 'Check whether a recent limit revision has not yet reflected in the uploaded report.',
          });
        } else if (utilPct > targetUtil) {
          const excessPaise = Math.max(0, balPaise - Math.round((limitPaise * targetUtil) / 100));
          observations.push({
            id: `obs-util-${acct.id}`,
            code: 'HIGH_CARD_UTILISATION',
            category: 'UTILISATION',
            title: `High utilisation on ${acct.lenderName} card`,
            accountId: acct.id,
            accountLabel: label,
            actualValue: `${utilPct.toFixed(1)}% (₹${fromPaise(excessPaise).toLocaleString('en-IN')} above ${targetUtil}% target)`,
            whyItMatters:
              'High revolving balance relative to credit limit is commonly monitored by lenders when assessing credit risk.',
            recommendedAction:
              `Consider allocating surplus monthly budget to bring this card toward your adjustable ${targetUtil}% planning guideline.`,
            priority: utilPct >= UTILISATION_GUIDELINES.CRITICAL_PERCENT ? 'HIGH' : 'MEDIUM',
            limitations:
              `The ${targetUtil}% guideline is an adjustable planning reference—not an official CIBIL or bureau cut-off.`,
          });
        }
      }
    }
  }

  // RULE 5: Overall credit card utilisation
  const overallUtilPct =
    totalCardLimitPaise > 0 ? roundPercent((totalCardBalancePaise / totalCardLimitPaise) * 100) : null;

  if (overallUtilPct !== null && overallUtilPct > targetUtil) {
    observations.push({
      id: 'obs-overall-util',
      code: 'OVERALL_UTILISATION_HIGH',
      category: 'UTILISATION',
      title: 'Overall credit card utilisation above planning target',
      accountId: null,
      accountLabel: 'All Active Credit Cards',
      actualValue: `${overallUtilPct.toFixed(2)}% (target: ${targetUtil}%)`,
      whyItMatters:
        'Both individual card utilisation and combined revolving utilisation give lenders insight into short-term borrowing pressure.',
      recommendedAction:
        'Use the Smart Payment Planner to calculate a realistic monthly reduction schedule within your budget.',
      priority: overallUtilPct >= UTILISATION_GUIDELINES.HIGH_WARNING_PERCENT ? 'HIGH' : 'MEDIUM',
      limitations: 'Does not guarantee any specific credit score movement; bureaus compute scores using proprietary models.',
    });
  }

  // RULE 6: Recent credit enquiries (within 90 days of reportDate)
  const reportTime = new Date(params.reportDate).getTime();
  const recentEnquiries90d = params.enquiries.filter((enq) => {
    const t = new Date(enq.enquiryDate).getTime();
    if (Number.isNaN(t) || Number.isNaN(reportTime)) return false;
    const diffDays = (reportTime - t) / (1000 * 60 * 60 * 24);
    return diffDays >= 0 && diffDays <= 90;
  }).length;

  if (recentEnquiries90d >= 3) {
    observations.push({
      id: 'obs-enquiries-90d',
      code: 'FREQUENT_RECENT_ENQUIRIES',
      category: 'ENQUIRIES',
      title: `${recentEnquiries90d} hard enquiries within 90 days`,
      accountId: null,
      accountLabel: 'Recent Credit Applications',
      actualValue: `${recentEnquiries90d} enquiries in 90 days`,
      whyItMatters:
        'Multiple applications in a short period can look like urgent credit seeking to lenders.',
      recommendedAction:
        'Pause non-essential new card or loan applications while stabilising existing accounts. Review each enquiry to confirm you authorised it.',
      priority: recentEnquiries90d >= 5 ? 'HIGH' : 'MEDIUM',
      limitations:
        'Not all enquiries carry equal weight across bureaus; soft self-checks should not be confused with hard enquiries.',
    });
  }

  // RULE 7: Credit age
  const oldestAccountAgeMonths = accountAges.length > 0 ? Math.max(...accountAges) : null;
  const averageAccountAgeMonths =
    accountAges.length > 0
      ? Math.round(accountAges.reduce((acc, m) => acc + m, 0) / accountAges.length)
      : null;

  if (oldestAccountAgeMonths !== null && oldestAccountAgeMonths < 18 && activeAccountsCount > 0) {
    observations.push({
      id: 'obs-credit-age-young',
      code: 'YOUNG_CREDIT_HISTORY',
      category: 'CREDIT_AGE',
      title: 'Relatively short credit history',
      accountId: null,
      accountLabel: 'Portfolio Age',
      actualValue: `Oldest account: ${oldestAccountAgeMonths} months`,
      whyItMatters:
        'A longer history of consistent repayments gives lenders more confidence in repayment reliability.',
      recommendedAction:
        'Keep your oldest fee-free accounts active and in good standing over time rather than closing them unnecessarily.',
      priority: 'LOW',
      limitations: 'Credit age naturally improves over time and cannot be accelerated artificially.',
    });
  }

  // RULE 8: Account mix check
  if (activeAccountsCount > 0 && totalCardLimitPaise > 0 && totalCardBalancePaise === totalOutstandingPaise) {
    observations.push({
      id: 'obs-single-mix',
      code: 'REVOLVING_ONLY_MIX',
      category: 'ACCOUNT_MIX',
      title: 'All active balances are revolving credit cards',
      accountId: null,
      accountLabel: 'Account Mix',
      actualValue: '100% Credit Cards',
      whyItMatters:
        'Some lenders review mix of credit types, though payment consistency and utilisation matter much more.',
      recommendedAction:
        'Do not take an unnecessary loan solely for credit mix. Focus on keeping card utilisation low and paying on time.',
      priority: 'LOW',
      limitations: 'Never borrow money purely to chase a credit mix indicator.',
    });
  }

  // Sort observations by priority
  const priorityWeight: Record<string, number> = {
    CRITICAL: 0,
    HIGH: 1,
    MEDIUM: 2,
    LOW: 3,
  };
  observations.sort((a, b) => priorityWeight[a.priority] - priorityWeight[b.priority]);

  const onTimePaymentRatioPct =
    totalHistoryMonths > 0 ? roundPercent((onTimeHistoryMonths / totalHistoryMonths) * 100) : null;

  return {
    reportId: params.reportId,
    reportDate: params.reportDate,
    bureauName: params.bureauName,
    reportedScore: params.reportedScore,
    isSynthetic: params.isSynthetic,
    totalOutstanding: fromPaise(totalOutstandingPaise),
    totalCardOutstanding: fromPaise(totalCardBalancePaise),
    totalCreditLimit: fromPaise(totalCardLimitPaise),
    overallUtilisationPct: overallUtilPct,
    activeAccountsCount,
    closedAccountsCount,
    overdueAccountsCount,
    totalOverdueAmount: fromPaise(totalOverduePaise),
    totalUpcomingEmi: fromPaise(totalUpcomingEmiPaise),
    totalUpcomingMinDue: fromPaise(totalUpcomingMinDuePaise),
    recentEnquiries90d,
    oldestAccountAgeMonths,
    averageAccountAgeMonths,
    onTimePaymentRatioPct,
    observations,
    disclaimers: [
      MANDATORY_DISCLAIMERS.SCORE,
      `Utilisation target of ${targetUtil}% is an adjustable planning guideline, not an official CIBIL requirement.`,
    ],
  };
}
