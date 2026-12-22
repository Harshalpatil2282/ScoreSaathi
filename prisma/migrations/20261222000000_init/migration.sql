-- ScoreSaathi Initial PostgreSQL Schema Migration
-- Matches prisma/schema.prisma exactly. Safe for Neon and Render PostgreSQL.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE "PreferredLanguage" AS ENUM ('en', 'hi', 'mr');
CREATE TYPE "ConsentType" AS ENUM ('DATA_PROCESSING', 'PDF_STORAGE', 'AI_ANALYSIS', 'REMINDERS', 'MARKETING_COMMUNICATIONS');
CREATE TYPE "CreditBureau" AS ENUM ('CIBIL', 'EXPERIAN', 'EQUIFAX', 'CRIF_HIGH_MARK', 'SYNTHETIC_DEMO', 'OTHER');
CREATE TYPE "ReportStatus" AS ENUM ('UPLOADED', 'PROCESSING', 'EXTRACTED', 'NEEDS_MANUAL_ENTRY', 'CONFIRMED', 'FAILED');
CREATE TYPE "AccountType" AS ENUM ('CREDIT_CARD', 'PERSONAL_LOAN', 'HOME_LOAN', 'AUTO_LOAN', 'EDUCATION_LOAN', 'GOLD_LOAN', 'CONSUMER_DURABLE_LOAN', 'BUSINESS_LOAN', 'OVERDRAFT', 'OTHER');
CREATE TYPE "OwnershipType" AS ENUM ('INDIVIDUAL', 'JOINT', 'GUARANTOR', 'OTHER');
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'CLOSED', 'OVERDUE', 'SETTLED', 'WRITTEN_OFF', 'RESTRUCTURED', 'UNKNOWN');
CREATE TYPE "PriorityLevel" AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');
CREATE TYPE "PaymentStepCategory" AS ENUM ('MANDATORY_EMI', 'MANDATORY_MIN_DUE', 'OVERDUE_CLEARANCE', 'UTILISATION_REDUCTION', 'HIGH_INTEREST');
CREATE TYPE "ActionCompletionStatus" AS ENUM ('PENDING', 'COMPLETED', 'PARTIAL', 'SKIPPED');
CREATE TYPE "VerificationStatus" AS ENUM ('VERIFIED', 'PARTIALLY_VERIFIED', 'NOT_YET_REFLECTED', 'NO_EXPECTED_CHANGE', 'REQUIRES_MANUAL_REVIEW');
CREATE TYPE "DisputeStatus" AS ENUM ('DRAFT', 'READY_TO_SUBMIT', 'SUBMITTED_TO_LENDER', 'SUBMITTED_TO_BUREAU', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED', 'ESCALATED_OMBUDSMAN');
CREATE TYPE "NotificationType" AS ENUM ('PAYMENT_DUE', 'RECOMMENDED_PAYMENT', 'OVERDUE_ALERT', 'REPORTING_REFERENCE', 'DISPUTE_TIMELINE', 'VERIFICATION_READY', 'SYSTEM');

CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(255) NOT NULL,
    "passwordHash" VARCHAR(255) NOT NULL,
    "fullName" VARCHAR(120) NOT NULL,
    "preferredLanguage" "PreferredLanguage" NOT NULL DEFAULT 'en',
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "isDemoAccount" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE INDEX "users_email_idx" ON "users"("email");

CREATE TABLE "user_profiles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "phone" VARCHAR(20),
    "city" VARCHAR(80),
    "state" VARCHAR(80),
    "encryptedPan" TEXT,
    "panLastFour" VARCHAR(4),
    "monthlyIncomeInr" DECIMAL(14,2),
    "monthlyBudgetInr" DECIMAL(14,2),
    "targetUtilisationPct" DECIMAL(5,2) NOT NULL DEFAULT 30.00,
    "reminderDaysBefore" INTEGER NOT NULL DEFAULT 3,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "user_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "user_profiles_userId_key" ON "user_profiles"("userId");

CREATE TABLE "consents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "consentType" "ConsentType" NOT NULL,
    "version" VARCHAR(20) NOT NULL DEFAULT '1.0',
    "granted" BOOLEAN NOT NULL DEFAULT false,
    "grantedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "ipAddress" VARCHAR(64),
    "userAgent" VARCHAR(255),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "consents_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "consents_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "consents_userId_consentType_key" ON "consents"("userId", "consentType");
CREATE INDEX "consents_userId_idx" ON "consents"("userId");

CREATE TABLE "refresh_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "tokenHash" VARCHAR(128) NOT NULL,
    "userAgent" VARCHAR(255),
    "ipAddress" VARCHAR(64),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "refresh_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "refresh_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "refresh_sessions_tokenHash_key" ON "refresh_sessions"("tokenHash");
CREATE INDEX "refresh_sessions_userId_idx" ON "refresh_sessions"("userId");
CREATE INDEX "refresh_sessions_expiresAt_idx" ON "refresh_sessions"("expiresAt");

CREATE TABLE "password_reset_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "tokenHash" VARCHAR(128) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "password_reset_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "password_reset_tokens_tokenHash_key" ON "password_reset_tokens"("tokenHash");
CREATE INDEX "password_reset_tokens_userId_idx" ON "password_reset_tokens"("userId");
CREATE INDEX "password_reset_tokens_expiresAt_idx" ON "password_reset_tokens"("expiresAt");

CREATE TABLE "reporting_calendars" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(150) NOT NULL,
    "circularRef" VARCHAR(120) NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "effectiveUntil" DATE,
    "referenceDaysJson" JSONB NOT NULL,
    "submissionDueDay" INTEGER,
    "isActiveDefault" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "reporting_calendars_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "reporting_calendars_isActiveDefault_idx" ON "reporting_calendars"("isActiveDefault");

CREATE TABLE "credit_reports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "bureauName" "CreditBureau" NOT NULL DEFAULT 'OTHER',
    "reportDate" DATE,
    "reportedScore" INTEGER,
    "scoreRangeMin" INTEGER DEFAULT 300,
    "scoreRangeMax" INTEGER DEFAULT 900,
    "isSynthetic" BOOLEAN NOT NULL DEFAULT false,
    "status" "ReportStatus" NOT NULL DEFAULT 'UPLOADED',
    "originalFilename" VARCHAR(255) NOT NULL,
    "storageProvider" VARCHAR(40) NOT NULL,
    "storageKey" VARCHAR(500) NOT NULL,
    "mimeType" VARCHAR(100) NOT NULL DEFAULT 'application/pdf',
    "fileSizeBytes" INTEGER NOT NULL,
    "fileSha256" VARCHAR(64) NOT NULL,
    "extractionMethod" VARCHAR(40),
    "parserUsed" VARCHAR(80),
    "confidenceScore" DECIMAL(5,2),
    "warningsJson" JSONB,
    "extractedDraftJson" JSONB,
    "encryptedPanRef" TEXT,
    "maskedPan" VARCHAR(20),
    "confirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "credit_reports_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "credit_reports_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "credit_reports_userId_createdAt_idx" ON "credit_reports"("userId", "createdAt" DESC);
CREATE INDEX "credit_reports_userId_reportDate_idx" ON "credit_reports"("userId", "reportDate" DESC);

CREATE TABLE "credit_accounts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "reportId" UUID NOT NULL,
    "lenderName" VARCHAR(150) NOT NULL,
    "maskedAccountNumber" VARCHAR(64) NOT NULL,
    "encryptedAccountRef" TEXT,
    "accountMatchKey" VARCHAR(255) NOT NULL,
    "accountType" "AccountType" NOT NULL,
    "ownershipType" "OwnershipType" NOT NULL DEFAULT 'INDIVIDUAL',
    "currentBalance" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "creditLimit" DECIMAL(14,2),
    "overdueAmount" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "minimumDue" DECIMAL(14,2),
    "emiAmount" DECIMAL(14,2),
    "interestRateApr" DECIMAL(6,2),
    "utilisationPct" DECIMAL(7,2),
    "lastPaymentAmount" DECIMAL(14,2),
    "dueDayOfMonth" INTEGER,
    "nextDueDate" DATE,
    "openedDate" DATE,
    "closedDate" DATE,
    "lastPaymentDate" DATE,
    "accountStatus" "AccountStatus" NOT NULL DEFAULT 'UNKNOWN',
    "paymentStatusText" VARCHAR(120),
    "daysPastDue" INTEGER NOT NULL DEFAULT 0,
    "extractionConfidence" DECIMAL(5,2),
    "userNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "credit_accounts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "credit_accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "credit_accounts_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "credit_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "credit_accounts_userId_reportId_idx" ON "credit_accounts"("userId", "reportId");
CREATE INDEX "credit_accounts_userId_accountMatchKey_idx" ON "credit_accounts"("userId", "accountMatchKey");
CREATE INDEX "credit_accounts_accountStatus_idx" ON "credit_accounts"("accountStatus");

CREATE TABLE "payment_histories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "accountId" UUID NOT NULL,
    "monthYear" VARCHAR(7) NOT NULL,
    "dpdCode" VARCHAR(16) NOT NULL,
    "dpdDays" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payment_histories_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "payment_histories_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "credit_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "payment_histories_accountId_monthYear_key" ON "payment_histories"("accountId", "monthYear");
CREATE INDEX "payment_histories_accountId_idx" ON "payment_histories"("accountId");

CREATE TABLE "credit_enquiries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reportId" UUID NOT NULL,
    "enquirerName" VARCHAR(150) NOT NULL,
    "enquiryDate" DATE NOT NULL,
    "enquiryPurpose" VARCHAR(120) NOT NULL,
    "enquiryAmount" DECIMAL(14,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "credit_enquiries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "credit_enquiries_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "credit_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "credit_enquiries_reportId_enquiryDate_idx" ON "credit_enquiries"("reportId", "enquiryDate" DESC);

CREATE TABLE "payment_plans" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "reportId" UUID NOT NULL,
    "reportingCalendarId" UUID,
    "name" VARCHAR(120) NOT NULL,
    "monthlyBudget" DECIMAL(14,2) NOT NULL,
    "targetUtilisationPct" DECIMAL(5,2) NOT NULL DEFAULT 30.00,
    "mandatoryTotal" DECIMAL(14,2) NOT NULL,
    "surplusAfterMandatory" DECIMAL(14,2) NOT NULL,
    "isBudgetSufficient" BOOLEAN NOT NULL DEFAULT true,
    "shortfallAmount" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "totalPlannedPayment" DECIMAL(14,2) NOT NULL,
    "unallocatedAmount" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "currentCardUtilisationPct" DECIMAL(7,2),
    "projectedCardUtilisationPct" DECIMAL(7,2),
    "projectedTotalOutstanding" DECIMAL(14,2) NOT NULL,
    "warningsJson" JSONB,
    "calculationSnapshotJson" JSONB,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "planningStartDate" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "payment_plans_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "payment_plans_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "payment_plans_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "credit_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "payment_plans_reportingCalendarId_fkey" FOREIGN KEY ("reportingCalendarId") REFERENCES "reporting_calendars"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "payment_plans_userId_createdAt_idx" ON "payment_plans"("userId", "createdAt" DESC);

CREATE TABLE "payment_actions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "planId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "stepCategory" "PaymentStepCategory" NOT NULL,
    "sequenceOrder" INTEGER NOT NULL,
    "recommendedAmount" DECIMAL(14,2) NOT NULL,
    "actualPaidAmount" DECIMAL(14,2),
    "balanceBefore" DECIMAL(14,2) NOT NULL,
    "remainingBalanceAfter" DECIMAL(14,2) NOT NULL,
    "utilisationBeforePct" DECIMAL(7,2),
    "expectedUtilisationAfterPct" DECIMAL(7,2),
    "dueDate" DATE,
    "suggestedPaymentDate" DATE NOT NULL,
    "reportingReferenceDate" DATE,
    "priority" "PriorityLevel" NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "ActionCompletionStatus" NOT NULL DEFAULT 'PENDING',
    "paidDate" DATE,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "payment_actions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "payment_actions_planId_fkey" FOREIGN KEY ("planId") REFERENCES "payment_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "payment_actions_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "credit_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "payment_actions_planId_sequenceOrder_idx" ON "payment_actions"("planId", "sequenceOrder");
CREATE INDEX "payment_actions_accountId_idx" ON "payment_actions"("accountId");
CREATE INDEX "payment_actions_suggestedPaymentDate_idx" ON "payment_actions"("suggestedPaymentDate");

CREATE TABLE "report_comparisons" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "previousReportId" UUID NOT NULL,
    "latestReportId" UUID NOT NULL,
    "paymentPlanId" UUID,
    "previousScore" INTEGER,
    "latestScore" INTEGER,
    "scoreDelta" INTEGER,
    "previousTotalBal" DECIMAL(14,2) NOT NULL,
    "latestTotalBal" DECIMAL(14,2) NOT NULL,
    "previousUtilPct" DECIMAL(7,2),
    "latestUtilPct" DECIMAL(7,2),
    "verifiedCount" INTEGER NOT NULL DEFAULT 0,
    "partialCount" INTEGER NOT NULL DEFAULT 0,
    "notReflectedCount" INTEGER NOT NULL DEFAULT 0,
    "manualReviewCount" INTEGER NOT NULL DEFAULT 0,
    "summaryText" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "report_comparisons_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "report_comparisons_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "report_comparisons_previousReportId_fkey" FOREIGN KEY ("previousReportId") REFERENCES "credit_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "report_comparisons_latestReportId_fkey" FOREIGN KEY ("latestReportId") REFERENCES "credit_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "report_comparisons_paymentPlanId_fkey" FOREIGN KEY ("paymentPlanId") REFERENCES "payment_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "report_comparisons_userId_createdAt_idx" ON "report_comparisons"("userId", "createdAt" DESC);

CREATE TABLE "report_changes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "comparisonId" UUID NOT NULL,
    "accountMatchKey" VARCHAR(255),
    "matchConfidence" VARCHAR(20) NOT NULL,
    "changeType" VARCHAR(50) NOT NULL,
    "fieldName" VARCHAR(80) NOT NULL,
    "accountLabel" VARCHAR(200) NOT NULL,
    "previousValue" VARCHAR(255),
    "latestValue" VARCHAR(255),
    "expectedValue" VARCHAR(255),
    "observedDelta" VARCHAR(120),
    "verificationStatus" "VerificationStatus" NOT NULL,
    "explanation" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "report_changes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "report_changes_comparisonId_fkey" FOREIGN KEY ("comparisonId") REFERENCES "report_comparisons"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "report_changes_comparisonId_idx" ON "report_changes"("comparisonId");
CREATE INDEX "report_changes_verificationStatus_idx" ON "report_changes"("verificationStatus");

CREATE TABLE "disputes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "accountId" UUID,
    "reportId" UUID,
    "bureauName" "CreditBureau" NOT NULL,
    "lenderName" VARCHAR(150) NOT NULL,
    "maskedAccountNumber" VARCHAR(64),
    "issueCategory" VARCHAR(120) NOT NULL,
    "issueSummary" TEXT NOT NULL,
    "reportedValue" VARCHAR(255),
    "expectedValue" VARCHAR(255),
    "draftLetter" TEXT,
    "status" "DisputeStatus" NOT NULL DEFAULT 'DRAFT',
    "submittedTo" VARCHAR(20),
    "complaintReferenceNumber" VARCHAR(120),
    "submittedDate" DATE,
    "resolutionDate" DATE,
    "resolutionNotes" TEXT,
    "accuracyAttestedAt" TIMESTAMP(3),
    "historyJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "disputes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "disputes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "disputes_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "credit_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "disputes_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "credit_reports"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "disputes_userId_createdAt_idx" ON "disputes"("userId", "createdAt" DESC);
CREATE INDEX "disputes_status_idx" ON "disputes"("status");

CREATE TABLE "notifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "message" TEXT NOT NULL,
    "actionUrl" VARCHAR(255),
    "referenceDate" DATE,
    "dedupeKey" VARCHAR(160),
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "notifications_userId_dedupeKey_key" ON "notifications"("userId", "dedupeKey");
CREATE INDEX "notifications_userId_isRead_createdAt_idx" ON "notifications"("userId", "isRead", "createdAt" DESC);

CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID,
    "action" VARCHAR(100) NOT NULL,
    "resourceType" VARCHAR(60) NOT NULL,
    "resourceId" VARCHAR(120),
    "ipAddress" VARCHAR(64),
    "userAgent" VARCHAR(255),
    "metadataJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "audit_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "audit_logs_userId_createdAt_idx" ON "audit_logs"("userId", "createdAt" DESC);
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");
