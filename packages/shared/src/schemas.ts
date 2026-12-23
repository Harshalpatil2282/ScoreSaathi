import { z } from 'zod';
import {
  ACCOUNT_STATUSES,
  ACCOUNT_TYPES,
  CONSENT_TYPES,
  CREDIT_BUREAUS,
  DISPUTE_STATUSES,
  SUPPORTED_LANGUAGES,
} from './constants.js';

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number');

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: passwordSchema,
  preferredLanguage: z.enum(SUPPORTED_LANGUAGES).default('en'),
  acceptPrivacyConsent: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the privacy and data processing notice' }),
  }),
  acceptAiConsent: z.boolean().default(true),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16, 'Invalid reset token'),
  newPassword: passwordSchema,
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(20).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  state: z.string().trim().max(80).optional().nullable(),
  preferredLanguage: z.enum(SUPPORTED_LANGUAGES).optional(),
  monthlyIncomeInr: z.number().nonnegative().max(100000000).optional().nullable(),
  monthlyBudgetInr: z.number().nonnegative().max(100000000).optional().nullable(),
  targetUtilisationPct: z.number().min(5).max(80).optional(),
  reminderDaysBefore: z.number().int().min(1).max(15).optional(),
  salaryDayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
  panLastFour: z.string().regex(/^[A-Z0-9]{4}$/, 'Only last 4 characters allowed').optional().nullable(),
  consents: z
    .array(
      z.object({
        consentType: z.enum(CONSENT_TYPES),
        granted: z.boolean(),
      }),
    )
    .optional(),
});

export const accountConfirmSchema = z.object({
  lenderName: z.string().trim().min(1, 'Lender name is required').max(150),
  maskedAccountNumber: z.string().trim().min(2, 'Masked account number is required').max(64),
  accountType: z.enum(ACCOUNT_TYPES),
  ownershipType: z.enum(['INDIVIDUAL', 'JOINT', 'GUARANTOR', 'OTHER']).default('INDIVIDUAL'),
  currentBalance: z.number().finite().min(0).max(1000000000),
  creditLimit: z.number().finite().min(0).max(1000000000).nullable().optional(),
  overdueAmount: z.number().finite().min(0).max(1000000000).default(0),
  minimumDue: z.number().finite().min(0).max(1000000000).nullable().optional(),
  emiAmount: z.number().finite().min(0).max(1000000000).nullable().optional(),
  interestRateApr: z.number().finite().min(0).max(120).nullable().optional(),
  dueDayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
  nextDueDate: z.string().nullable().optional(),
  openedDate: z.string().nullable().optional(),
  closedDate: z.string().nullable().optional(),
  lastPaymentDate: z.string().nullable().optional(),
  lastPaymentAmount: z.number().finite().min(0).nullable().optional(),
  accountStatus: z.enum(ACCOUNT_STATUSES),
  paymentStatusText: z.string().max(120).nullable().optional(),
  daysPastDue: z.number().int().min(0).max(3650).default(0),
  dpdHistory: z
    .array(
      z.object({
        month: z.string().regex(/^\d{4}-\d{2}$/),
        dpdCode: z.string().max(16),
        dpdDays: z.number().int().min(0).max(3650),
      }),
    )
    .optional(),
});

export const confirmReportSchema = z.object({
  bureauName: z.enum(CREDIT_BUREAUS),
  reportDate: z.string().min(8, 'Report date is required'),
  reportedScore: z.number().int().min(300).max(900).nullable().optional(),
  isSynthetic: z.boolean().default(false),
  maskedPan: z.string().max(20).nullable().optional(),
  accounts: z.array(accountConfirmSchema).min(0).max(200),
  enquiries: z
    .array(
      z.object({
        enquirerName: z.string().trim().min(1).max(150),
        enquiryDate: z.string(),
        enquiryPurpose: z.string().trim().max(120),
        enquiryAmount: z.number().finite().min(0).nullable().optional(),
      }),
    )
    .default([]),
});

export const updateAccountSchema = z.object({
  minimumDue: z.number().finite().min(0).nullable().optional(),
  emiAmount: z.number().finite().min(0).nullable().optional(),
  interestRateApr: z.number().finite().min(0).max(120).nullable().optional(),
  dueDayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
  nextDueDate: z.string().nullable().optional(),
  creditLimit: z.number().finite().min(0).nullable().optional(),
  userNotes: z.string().max(500).nullable().optional(),
});

export const createPlanSchema = z.object({
  name: z.string().trim().min(2).max(120).default('Monthly Repayment Plan'),
  reportId: z.string().uuid().optional(),
  monthlyBudget: z.number().finite().positive('Monthly budget must be greater than zero').max(100000000),
  targetUtilisationPct: z.number().min(5).max(80).default(30),
  planningStartDate: z.string().optional(),
  accountOverrides: z
    .array(
      z.object({
        accountId: z.string().uuid(),
        interestRateApr: z.number().min(0).max(120).optional(),
        minimumDue: z.number().min(0).optional(),
        emiAmount: z.number().min(0).optional(),
        dueDayOfMonth: z.number().int().min(1).max(31).optional(),
      }),
    )
    .optional(),
});

export const updatePlanActionSchema = z.object({
  status: z.enum(['PENDING', 'COMPLETED', 'SKIPPED', 'PARTIAL']),
  actualPaidAmount: z.number().finite().min(0).optional(),
  paidDate: z.string().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export const compareReportsSchema = z.object({
  previousReportId: z.string().uuid(),
  latestReportId: z.string().uuid(),
  paymentPlanId: z.string().uuid().optional().nullable(),
});

export const aiChatSchema = z.object({
  message: z.string().trim().min(2, 'Please enter a question').max(1500),
  language: z.enum(SUPPORTED_LANGUAGES).default('en'),
  reportId: z.string().uuid().optional(),
  planId: z.string().uuid().optional(),
  conversationHistory: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(2000),
      }),
    )
    .max(10)
    .optional(),
});

export const aiExplainSchema = z.object({
  type: z.enum(['REPORT_SUMMARY', 'PAYMENT_PLAN', 'OBSERVATION', 'TERM', 'DISPUTE_DRAFT']),
  language: z.enum(SUPPORTED_LANGUAGES).default('en'),
  reportId: z.string().uuid().optional(),
  planId: z.string().uuid().optional(),
  term: z.string().max(120).optional(),
  observationCode: z.string().max(80).optional(),
  disputeContext: z
    .object({
      lenderName: z.string().max(150),
      maskedAccountNumber: z.string().max(64),
      bureauName: z.string().max(64),
      issueCategory: z.string().max(120),
      userConfirmedFacts: z.string().max(1500),
      reportedValue: z.string().max(200).optional(),
      expectedValue: z.string().max(200).optional(),
    })
    .optional(),
});

export const createDisputeSchema = z.object({
  accountId: z.string().uuid().optional().nullable(),
  reportId: z.string().uuid().optional().nullable(),
  bureauName: z.enum(CREDIT_BUREAUS),
  lenderName: z.string().trim().min(2).max(150),
  maskedAccountNumber: z.string().trim().max(64).optional().nullable(),
  issueCategory: z.string().trim().min(2).max(120),
  issueSummary: z.string().trim().min(10, 'Describe the suspected inaccuracy clearly').max(2000),
  reportedValue: z.string().max(250).optional().nullable(),
  expectedValue: z.string().max(250).optional().nullable(),
  draftLetter: z.string().max(8000).optional().nullable(),
  confirmAccuracyAttestation: z.literal(true, {
    errorMap: () => ({
      message: 'Please confirm that you are disputing only information you genuinely believe is inaccurate.',
    }),
  }),
});

export const updateDisputeSchema = z.object({
  status: z.enum(DISPUTE_STATUSES).optional(),
  draftLetter: z.string().max(8000).optional().nullable(),
  complaintReferenceNumber: z.string().max(120).optional().nullable(),
  submittedTo: z.enum(['LENDER', 'BUREAU', 'BOTH']).optional().nullable(),
  submittedDate: z.string().optional().nullable(),
  resolutionDate: z.string().optional().nullable(),
  resolutionNotes: z.string().max(2000).optional().nullable(),
});
