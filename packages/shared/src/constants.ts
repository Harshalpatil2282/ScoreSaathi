export const APP_NAME = 'ScoreSaathi';
export const APP_TAGLINE = 'Understand Your Credit. Plan Your Payments. Track Your Progress.';

export const CURRENCY = {
  CODE: 'INR',
  SYMBOL: '₹',
  LOCALE: 'en-IN',
} as const;

export const UTILISATION_GUIDELINES = {
  /** Adjustable planning guideline (NOT an official CIBIL/bureau threshold) */
  DEFAULT_TARGET_PERCENT: 30,
  HIGH_WARNING_PERCENT: 50,
  CRITICAL_PERCENT: 75,
  IDEAL_GUIDE_PERCENT: 10,
} as const;

/**
 * Verified RBI Credit Information Reporting schedule (as of 2026).
 * Source: RBI Amendment Directions dated December 4, 2025 (effective July 1, 2026),
 * transitioning from fortnightly (RBI/2024-25/60, Jan 1, 2025) to weekly incremental reporting.
 * Always treated as configurable reference data — never guaranteed for a specific lender or bureau.
 */
export const RBI_REPORTING_DEFAULTS = {
  WEEKLY_SCHEDULE: {
    name: 'RBI Weekly Incremental Reporting Reference Calendar (Effective July 1, 2026)',
    circularRef: 'RBI/DOR/2025-26/119 & 117 (dated Dec 4, 2025)',
    referenceDays: [9, 16, 23, -1] as readonly number[], // -1 represents last day of month
    monthEndSubmissionDueDay: 5, // Full file due by 5th of succeeding month
    incrementalSubmissionLeadDays: 3, // Advisory buffer only
    disclaimer:
      'Reference dates are based on RBI amendment directions effective July 1, 2026 (9th, 16th, 23rd, and last day of the month). Actual lender reporting and bureau update timelines vary and are never guaranteed.',
  },
  FORTNIGHTLY_LEGACY_SCHEDULE: {
    name: 'RBI Fortnightly Reporting Reference Calendar (Effective Jan 1, 2025 – Legacy)',
    circularRef: 'RBI/2024-25/60 (DoR.FIN.REC.No.32/20.16.056/2024-25)',
    referenceDays: [15, -1] as readonly number[],
    disclaimer:
      'Legacy fortnightly reference schedule. Lenders moved to weekly incremental reporting from July 1, 2026.',
  },
} as const;

/**
 * Verified RBI Dispute Resolution & Delayed Resolution Compensation Framework.
 * Source: RBI/2023-24/72 (DoR.FIN.REC.48/20.16.003/2023-24), effective April 26, 2024.
 * Always display as POTENTIAL eligibility, never confirmed entitlement.
 */
export const RBI_DISPUTE_RULES = {
  CIRCULAR_REF: 'RBI/2023-24/72 (DoR.FIN.REC.48/20.16.003/2023-24)',
  EFFECTIVE_DATE: '2024-04-26',
  TOTAL_RESOLUTION_DAYS: 30,
  LENDER_RESOLUTION_DAYS: 21,
  BUREAU_UPDATE_DAYS: 9,
  COMPENSATION_PER_DELAY_DAY_INR: 100,
  PAYOUT_WORKING_DAYS: 5,
  OMBUDSMAN_NAME: 'RBI Integrated Ombudsman Scheme',
  DISCLAIMER:
    'Figures represent general regulatory timelines for reference only. Actual eligibility for compensation depends on verified facts, dispute validity, and institutional accountability—ScoreSaathi indicates potential eligibility only, not confirmed entitlement.',
} as const;

export const SCORE_CATEGORIES = [
  { min: 780, max: 900, label: 'Strong', colorToken: 'positive', note: 'Illustrative band — bureaus set their own proprietary cut-offs.' },
  { min: 720, max: 779, label: 'Good', colorToken: 'positive', note: 'Illustrative band — actual lending terms vary by institution.' },
  { min: 650, max: 719, label: 'Fair', colorToken: 'warning', note: 'Illustrative band — room to strengthen payment and utilisation consistency.' },
  { min: 300, max: 649, label: 'Needs Attention', colorToken: 'danger', note: 'Illustrative band — prioritise overdue dues and high utilisation.' },
] as const;

export const SUPPORTED_LANGUAGES = ['en', 'hi', 'mr'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  en: 'English',
  hi: 'हिन्दी (Hindi)',
  mr: 'मराठी (Marathi)',
};

export const CREDIT_BUREAUS = [
  'CIBIL',
  'EXPERIAN',
  'EQUIFAX',
  'CRIF_HIGH_MARK',
  'SYNTHETIC_DEMO',
  'OTHER',
] as const;

export const ACCOUNT_TYPES = [
  'CREDIT_CARD',
  'PERSONAL_LOAN',
  'HOME_LOAN',
  'AUTO_LOAN',
  'EDUCATION_LOAN',
  'GOLD_LOAN',
  'CONSUMER_DURABLE_LOAN',
  'BUSINESS_LOAN',
  'OVERDRAFT',
  'OTHER',
] as const;

export const ACCOUNT_STATUSES = [
  'ACTIVE',
  'CLOSED',
  'OVERDUE',
  'SETTLED',
  'WRITTEN_OFF',
  'RESTRUCTURED',
  'UNKNOWN',
] as const;

export const PRIORITY_LEVELS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const;

export const VERIFICATION_STATUSES = [
  'VERIFIED',
  'PARTIALLY_VERIFIED',
  'NOT_YET_REFLECTED',
  'NO_EXPECTED_CHANGE',
  'REQUIRES_MANUAL_REVIEW',
] as const;

export const DISPUTE_STATUSES = [
  'DRAFT',
  'READY_TO_SUBMIT',
  'SUBMITTED_TO_LENDER',
  'SUBMITTED_TO_BUREAU',
  'UNDER_REVIEW',
  'RESOLVED',
  'REJECTED',
  'ESCALATED_OMBUDSMAN',
] as const;

export const CONSENT_TYPES = [
  'DATA_PROCESSING',
  'PDF_STORAGE',
  'AI_ANALYSIS',
  'REMINDERS',
  'MARKETING_COMMUNICATIONS',
] as const;

export const MANDATORY_DISCLAIMERS = {
  SCORE:
    'Displayed scores are solely as reported in your uploaded document (or clearly labelled synthetic demo data). ScoreSaathi is not connected to any credit bureau and does not reproduce proprietary bureau scoring algorithms.',
  PLANNER:
    'Payment recommendations are generated using deterministic budgeting rules and general guidelines (such as an adjustable 30% utilisation reference). They do not replace lender-specific repayment terms, contracts, or professional financial advice.',
  AI:
    'AI explanations are powered by ScoreSaathi AI using de-identified financial summaries only (never your PAN, full account numbers, passwords, or raw PDFs). ScoreSaathi AI cannot modify your credit score, guarantee point improvements, or replace professional financial advice.',
  VERIFICATION:
    'Report-to-report comparisons distinguish planned actions from changes observed in subsequent uploaded reports. A concurrent score change does not prove that any single action caused that score change.',
  SYNTHETIC_PDF: 'SYNTHETIC DEMONSTRATION REPORT – NOT ISSUED BY ANY CREDIT BUREAU.',
} as const;
