import type {
  ACCOUNT_STATUSES,
  ACCOUNT_TYPES,
  CONSENT_TYPES,
  CREDIT_BUREAUS,
  DISPUTE_STATUSES,
  PRIORITY_LEVELS,
  SupportedLanguage,
  VERIFICATION_STATUSES,
} from './constants.js';

export type CreditBureau = (typeof CREDIT_BUREAUS)[number];
export type AccountType = (typeof ACCOUNT_TYPES)[number];
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];
export type ConsentType = (typeof CONSENT_TYPES)[number];

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  preferredLanguage: SupportedLanguage;
  monthlyIncomeInr: number | null;
  monthlyBudgetInr: number | null;
  targetUtilisationPct: number;
  emailVerified: boolean;
  createdAt: string;
}

export interface ParsedAccountPayload {
  lenderName: string;
  maskedAccountNumber: string;
  accountType: AccountType;
  ownershipType?: 'INDIVIDUAL' | 'JOINT' | 'GUARANTOR' | 'OTHER';
  currentBalance: number;
  creditLimit: number | null;
  overdueAmount: number;
  minimumDue: number | null;
  emiAmount: number | null;
  interestRateApr: number | null;
  dueDayOfMonth: number | null;
  nextDueDate: string | null;
  openedDate: string | null;
  closedDate: string | null;
  lastPaymentDate: string | null;
  lastPaymentAmount: number | null;
  accountStatus: AccountStatus;
  paymentStatusText: string | null;
  daysPastDue: number;
  dpdHistory?: Array<{
    month: string; // YYYY-MM
    dpdCode: string; // e.g., STD, 000, 030, 060, SMA
    dpdDays: number;
  }>;
  extractionConfidence?: number;
}

export interface ParsedEnquiryPayload {
  enquirerName: string;
  enquiryDate: string;
  enquiryPurpose: string;
  enquiryAmount: number | null;
}

export interface ParsedReportPayload {
  bureauName: CreditBureau;
  bureauLabel: string | null;
  reportDate: string | null;
  reportedScore: number | null;
  scoreRangeMin: number | null;
  scoreRangeMax: number | null;
  isSynthetic: boolean;
  consumerName: string | null;
  maskedPan: string | null;
  extractionMethod: 'pdfplumber' | 'manual' | 'fallback';
  parserUsed: string;
  confidenceScore: number;
  warnings: string[];
  accounts: ParsedAccountPayload[];
  enquiries: ParsedEnquiryPayload[];
  rawTextPreview?: string;
}

export interface CreditObservation {
  id: string;
  code: string;
  category: 'PAYMENT_HISTORY' | 'UTILISATION' | 'CREDIT_AGE' | 'ENQUIRIES' | 'DATA_QUALITY' | 'ACCOUNT_MIX';
  title: string;
  accountId: string | null;
  accountLabel: string | null;
  actualValue: string;
  whyItMatters: string;
  recommendedAction: string;
  priority: PriorityLevel;
  limitations: string;
}

export interface CreditAnalysisSummary {
  reportId: string;
  reportDate: string;
  bureauName: CreditBureau;
  reportedScore: number | null;
  isSynthetic: boolean;
  totalOutstanding: number;
  totalCardOutstanding: number;
  totalCreditLimit: number;
  overallUtilisationPct: number | null;
  activeAccountsCount: number;
  closedAccountsCount: number;
  overdueAccountsCount: number;
  totalOverdueAmount: number;
  totalUpcomingEmi: number;
  totalUpcomingMinDue: number;
  recentEnquiries90d: number;
  oldestAccountAgeMonths: number | null;
  averageAccountAgeMonths: number | null;
  onTimePaymentRatioPct: number | null;
  observations: CreditObservation[];
  disclaimers: string[];
}

export interface PlannerAccountInput {
  id: string;
  lenderName: string;
  maskedAccountNumber: string;
  accountType: AccountType;
  currentBalance: number;
  creditLimit: number | null;
  overdueAmount: number;
  minimumDue: number;
  emiAmount: number;
  interestRateApr: number | null;
  dueDate: string | null; // ISO YYYY-MM-DD
  dueDayOfMonth: number | null;
  accountStatus: AccountStatus;
}

export interface PlannedActionItem {
  accountId: string;
  lenderName: string;
  maskedAccountNumber: string;
  accountType: AccountType;
  stepCategory: 'MANDATORY_EMI' | 'MANDATORY_MIN_DUE' | 'OVERDUE_CLEARANCE' | 'UTILISATION_REDUCTION' | 'HIGH_INTEREST';
  recommendedAmount: number;
  reason: string;
  dueDate: string | null;
  suggestedPaymentDate: string;
  reportingReferenceDate: string | null;
  balanceBefore: number;
  remainingBalanceAfter: number;
  utilisationBeforePct: number | null;
  expectedUtilisationAfterPct: number | null;
  priority: PriorityLevel;
  sequenceOrder: number;
}

export interface PaymentPlanResult {
  monthlyBudget: number;
  targetUtilisationPct: number;
  mandatoryTotal: number;
  surplusAfterMandatory: number;
  isBudgetSufficient: boolean;
  shortfallAmount: number;
  totalPlannedPayment: number;
  unallocatedAmount: number;
  projectedTotalOutstanding: number;
  projectedCardUtilisationPct: number | null;
  currentCardUtilisationPct: number | null;
  warnings: string[];
  disclaimers: string[];
  actions: PlannedActionItem[];
  reportingReferenceDates: string[];
}

export interface ReportChangeItem {
  accountMatchKey: string | null;
  matchConfidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNMATCHED';
  changeType:
    | 'BALANCE_CHANGE'
    | 'UTILISATION_CHANGE'
    | 'OVERDUE_CHANGE'
    | 'STATUS_CHANGE'
    | 'PAYMENT_HISTORY_CHANGE'
    | 'NEW_ACCOUNT'
    | 'CLOSED_ACCOUNT'
    | 'MISSING_ACCOUNT'
    | 'ENQUIRY_CHANGE'
    | 'SCORE_CHANGE'
    | 'MISMATCHED_IDENTIFIER';
  fieldName: string;
  accountLabel: string;
  previousValue: string | null;
  latestValue: string | null;
  expectedValue: string | null;
  observedDelta: string | null;
  verificationStatus: VerificationStatus;
  explanation: string;
}

export interface DisputeEligibilityInfo {
  daysSinceSubmission: number | null;
  lenderWindowDueDate: string | null;
  totalWindowDueDate: string | null;
  isPastLenderWindow: boolean;
  isPastTotalWindow: boolean;
  delayDaysBeyond30: number;
  potentialCompensationInr: number;
  label: string;
  disclaimer: string;
}
