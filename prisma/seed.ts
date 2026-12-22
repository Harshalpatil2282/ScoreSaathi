import 'dotenv/config';
import { PrismaClient, ConsentType, CreditBureau, ReportStatus, AccountType, AccountStatus, PriorityLevel, PaymentStepCategory, ActionCompletionStatus, VerificationStatus, DisputeStatus, NotificationType } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';

const prisma = new PrismaClient();

function buildMatchKey(lender: string, masked: string, type: AccountType): string {
  const cleanLender = lender
    .toUpperCase()
    .replace(/\b(LTD|LIMITED|BANK|INDIA|FINANCE|FINSERV)\b/g, (m) => (m === 'BANK' ? 'BANK' : ''))
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 24);
  const digits = masked.replace(/\D/g, '').slice(-4);
  const suffix = digits || masked.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-6);
  return `${cleanLender}|${type}|${suffix}`;
}

async function seed() {
  console.log('Seeding ScoreSaathi synthetic demo database...');

  // 1. Seed verified RBI Reporting Calendars
  const weeklyCalendar = await prisma.reportingCalendar.upsert({
    where: { id: '00000000-0000-4000-8000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-4000-8000-000000000001',
      name: 'RBI Weekly Incremental Reporting Reference Calendar (Effective July 1, 2026)',
      circularRef: 'RBI/DOR/2025-26/119 & 117 (dated Dec 4, 2025)',
      effectiveFrom: new Date('2026-07-01'),
      referenceDaysJson: [9, 16, 23, -1],
      submissionDueDay: 5,
      isActiveDefault: true,
      notes:
        'Credit institutions submit month-end full files (due by 5th of next month) and weekly incremental updates for the 9th, 16th, and 23rd. Reference only — actual lender/bureau posting timelines vary.',
    },
  });

  await prisma.reportingCalendar.upsert({
    where: { id: '00000000-0000-4000-8000-000000000002' },
    update: {},
    create: {
      id: '00000000-0000-4000-8000-000000000002',
      name: 'RBI Fortnightly Reporting Reference Calendar (Legacy Jan 2025)',
      circularRef: 'RBI/2024-25/60',
      effectiveFrom: new Date('2025-01-01'),
      effectiveUntil: new Date('2026-06-30'),
      referenceDaysJson: [15, -1],
      submissionDueDay: 7,
      isActiveDefault: false,
      notes: 'Legacy schedule retained for historical report context.',
    },
  });

  // 2. Demo user (strictly synthetic)
  const demoEmail = 'demo@scoresaathi.in';
  const passwordHash = await bcrypt.hash('DemoPass@123', 10);

  const demoUser = await prisma.user.upsert({
    where: { email: demoEmail },
    update: {},
    create: {
      id: '00000000-0000-4000-8000-000000000010',
      email: demoEmail,
      passwordHash,
      fullName: 'Aarav Kulkarni (Synthetic Demo)',
      preferredLanguage: 'en',
      emailVerified: true,
      isDemoAccount: true,
    },
  });

  await prisma.userProfile.upsert({
    where: { userId: demoUser.id },
    update: {},
    create: {
      userId: demoUser.id,
      phone: '+91 98XXXXXX10',
      city: 'Pune',
      state: 'Maharashtra',
      panLastFour: '9X4K',
      monthlyIncomeInr: '95000.00',
      monthlyBudgetInr: '35000.00',
      targetUtilisationPct: '30.00',
      reminderDaysBefore: 3,
    },
  });

  const consentTypes: ConsentType[] = [
    ConsentType.DATA_PROCESSING,
    ConsentType.PDF_STORAGE,
    ConsentType.AI_ANALYSIS,
    ConsentType.REMINDERS,
  ];
  for (const consentType of consentTypes) {
    await prisma.consent.upsert({
      where: { userId_consentType: { userId: demoUser.id, consentType } },
      update: {},
      create: {
        userId: demoUser.id,
        consentType,
        version: '1.0',
        granted: true,
        grantedAt: new Date('2026-10-15T10:00:00Z'),
      },
    });
  }

  // 3. Previous Synthetic Credit Report (October 2026)
  const prevReportId = '00000000-0000-4000-8000-000000000101';
  const prevReport = await prisma.creditReport.upsert({
    where: { id: prevReportId },
    update: {},
    create: {
      id: prevReportId,
      userId: demoUser.id,
      bureauName: CreditBureau.SYNTHETIC_DEMO,
      reportDate: new Date('2026-10-18'),
      reportedScore: 684,
      scoreRangeMin: 300,
      scoreRangeMax: 900,
      isSynthetic: true,
      status: ReportStatus.CONFIRMED,
      originalFilename: 'SYNTHETIC_DEMO_REPORT_OCT_2026.pdf',
      storageProvider: 'synthetic_seed',
      storageKey: 'synthetic/demo-oct-2026.pdf',
      fileSizeBytes: 48200,
      fileSha256: crypto.createHash('sha256').update('synthetic-oct-2026').digest('hex'),
      extractionMethod: 'pdfplumber',
      parserUsed: 'synthetic_demo_v1',
      confidenceScore: '98.00',
      maskedPan: 'XXXXXX9X4K',
      warningsJson: [
        'SYNTHETIC DEMONSTRATION REPORT – NOT ISSUED BY ANY CREDIT BUREAU.',
      ],
      confirmedAt: new Date('2026-10-18T11:30:00Z'),
    },
  });

  // Accounts for Previous Report
  const hdfcPrev = await prisma.creditAccount.upsert({
    where: { id: '00000000-0000-4000-8000-000000001001' },
    update: {},
    create: {
      id: '00000000-0000-4000-8000-000000001001',
      userId: demoUser.id,
      reportId: prevReport.id,
      lenderName: 'HDFC Bank',
      maskedAccountNumber: 'XXXX-XXXX-4521',
      accountMatchKey: buildMatchKey('HDFC Bank', 'XXXX-XXXX-4521', AccountType.CREDIT_CARD),
      accountType: AccountType.CREDIT_CARD,
      currentBalance: '76500.00',
      creditLimit: '100000.00',
      overdueAmount: '4500.00',
      minimumDue: '5200.00',
      emiAmount: '0.00',
      interestRateApr: '42.00',
      utilisationPct: '76.50',
      dueDayOfMonth: 5,
      nextDueDate: new Date('2026-11-05'),
      openedDate: new Date('2022-04-12'),
      accountStatus: AccountStatus.OVERDUE,
      paymentStatusText: 'SMA / 30 DPD in Sep 2026',
      daysPastDue: 30,
      extractionConfidence: '99.00',
    },
  });

  const iciciPrev = await prisma.creditAccount.upsert({
    where: { id: '00000000-0000-4000-8000-000000001002' },
    update: {},
    create: {
      id: '00000000-0000-4000-8000-000000001002',
      userId: demoUser.id,
      reportId: prevReport.id,
      lenderName: 'ICICI Bank',
      maskedAccountNumber: 'XXXX-XXXX-8890',
      accountMatchKey: buildMatchKey('ICICI Bank', 'XXXX-XXXX-8890', AccountType.CREDIT_CARD),
      accountType: AccountType.CREDIT_CARD,
      currentBalance: '34200.00',
      creditLimit: '80000.00',
      overdueAmount: '0.00',
      minimumDue: '1710.00',
      emiAmount: '0.00',
      interestRateApr: '38.40',
      utilisationPct: '42.75',
      dueDayOfMonth: 18,
      nextDueDate: new Date('2026-11-18'),
      openedDate: new Date('2023-08-05'),
      accountStatus: AccountStatus.ACTIVE,
      paymentStatusText: 'STD / Current',
      daysPastDue: 0,
      extractionConfidence: '98.50',
    },
  });

  const axisPrev = await prisma.creditAccount.upsert({
    where: { id: '00000000-0000-4000-8000-000000001003' },
    update: {},
    create: {
      id: '00000000-0000-4000-8000-000000001003',
      userId: demoUser.id,
      reportId: prevReport.id,
      lenderName: 'Axis Bank',
      maskedAccountNumber: 'PL-XXXX-3319',
      accountMatchKey: buildMatchKey('Axis Bank', 'PL-XXXX-3319', AccountType.PERSONAL_LOAN),
      accountType: AccountType.PERSONAL_LOAN,
      currentBalance: '245000.00',
      creditLimit: '300000.00',
      overdueAmount: '0.00',
      minimumDue: '0.00',
      emiAmount: '11250.00',
      interestRateApr: '13.50',
      dueDayOfMonth: 10,
      nextDueDate: new Date('2026-11-10'),
      openedDate: new Date('2024-02-20'),
      accountStatus: AccountStatus.ACTIVE,
      paymentStatusText: 'STD / Regular',
      daysPastDue: 0,
      extractionConfidence: '97.00',
    },
  });

  // 4. Newer Synthetic Credit Report (December 2026)
  const latestReportId = '00000000-0000-4000-8000-000000000102';
  const latestReport = await prisma.creditReport.upsert({
    where: { id: latestReportId },
    update: {},
    create: {
      id: latestReportId,
      userId: demoUser.id,
      bureauName: CreditBureau.SYNTHETIC_DEMO,
      reportDate: new Date('2026-12-18'),
      reportedScore: 718,
      scoreRangeMin: 300,
      scoreRangeMax: 900,
      isSynthetic: true,
      status: ReportStatus.CONFIRMED,
      originalFilename: 'SYNTHETIC_DEMO_REPORT_DEC_2026.pdf',
      storageProvider: 'synthetic_seed',
      storageKey: 'synthetic/demo-dec-2026.pdf',
      fileSizeBytes: 51400,
      fileSha256: crypto.createHash('sha256').update('synthetic-dec-2026').digest('hex'),
      extractionMethod: 'pdfplumber',
      parserUsed: 'synthetic_demo_v1',
      confidenceScore: '99.00',
      maskedPan: 'XXXXXX9X4K',
      warningsJson: [
        'SYNTHETIC DEMONSTRATION REPORT – NOT ISSUED BY ANY CREDIT BUREAU.',
      ],
      confirmedAt: new Date('2026-12-18T14:15:00Z'),
    },
  });

  const hdfcLatest = await prisma.creditAccount.upsert({
    where: { id: '00000000-0000-4000-8000-000000002001' },
    update: {},
    create: {
      id: '00000000-0000-4000-8000-000000002001',
      userId: demoUser.id,
      reportId: latestReport.id,
      lenderName: 'HDFC Bank',
      maskedAccountNumber: 'XXXX-XXXX-4521',
      accountMatchKey: buildMatchKey('HDFC Bank', 'XXXX-XXXX-4521', AccountType.CREDIT_CARD),
      accountType: AccountType.CREDIT_CARD,
      currentBalance: '51960.00',
      creditLimit: '100000.00',
      overdueAmount: '0.00',
      minimumDue: '2600.00',
      emiAmount: '0.00',
      interestRateApr: '42.00',
      utilisationPct: '51.96',
      dueDayOfMonth: 5,
      nextDueDate: new Date('2027-01-05'),
      openedDate: new Date('2022-04-12'),
      lastPaymentDate: new Date('2026-11-28'),
      lastPaymentAmount: '24540.00',
      accountStatus: AccountStatus.ACTIVE,
      paymentStatusText: 'STD / Overdue Cleared',
      daysPastDue: 0,
      extractionConfidence: '99.00',
    },
  });

  const iciciLatest = await prisma.creditAccount.upsert({
    where: { id: '00000000-0000-4000-8000-000000002002' },
    update: {},
    create: {
      id: '00000000-0000-4000-8000-000000002002',
      userId: demoUser.id,
      reportId: latestReport.id,
      lenderName: 'ICICI Bank',
      maskedAccountNumber: 'XXXX-XXXX-8890',
      accountMatchKey: buildMatchKey('ICICI Bank', 'XXXX-XXXX-8890', AccountType.CREDIT_CARD),
      accountType: AccountType.CREDIT_CARD,
      currentBalance: '29900.00',
      creditLimit: '80000.00',
      overdueAmount: '0.00',
      minimumDue: '1495.00',
      emiAmount: '0.00',
      interestRateApr: '38.40',
      utilisationPct: '37.38',
      dueDayOfMonth: 18,
      nextDueDate: new Date('2027-01-18'),
      openedDate: new Date('2023-08-05'),
      lastPaymentDate: new Date('2026-12-10'),
      lastPaymentAmount: '4300.00',
      accountStatus: AccountStatus.ACTIVE,
      paymentStatusText: 'STD / Current',
      daysPastDue: 0,
      extractionConfidence: '98.50',
    },
  });

  const axisLatest = await prisma.creditAccount.upsert({
    where: { id: '00000000-0000-4000-8000-000000002003' },
    update: {},
    create: {
      id: '00000000-0000-4000-8000-000000002003',
      userId: demoUser.id,
      reportId: latestReport.id,
      lenderName: 'Axis Bank',
      maskedAccountNumber: 'PL-XXXX-3319',
      accountMatchKey: buildMatchKey('Axis Bank', 'PL-XXXX-3319', AccountType.PERSONAL_LOAN),
      accountType: AccountType.PERSONAL_LOAN,
      currentBalance: '229150.00',
      creditLimit: '300000.00',
      overdueAmount: '0.00',
      minimumDue: '0.00',
      emiAmount: '11250.00',
      interestRateApr: '13.50',
      dueDayOfMonth: 10,
      nextDueDate: new Date('2027-01-10'),
      openedDate: new Date('2024-02-20'),
      lastPaymentDate: new Date('2026-12-09'),
      lastPaymentAmount: '11250.00',
      accountStatus: AccountStatus.ACTIVE,
      paymentStatusText: 'STD / Regular',
      daysPastDue: 0,
      extractionConfidence: '98.00',
    },
  });

  // Payment history rows
  const months = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
  for (const monthYear of months) {
    const hdfcDpd = monthYear === '2026-09' ? { code: '030', days: 30 } : { code: '000', days: 0 };
    await prisma.paymentHistory.upsert({
      where: { accountId_monthYear: { accountId: hdfcLatest.id, monthYear } },
      update: {},
      create: { accountId: hdfcLatest.id, monthYear, dpdCode: hdfcDpd.code, dpdDays: hdfcDpd.days },
    });
    await prisma.paymentHistory.upsert({
      where: { accountId_monthYear: { accountId: iciciLatest.id, monthYear } },
      update: {},
      create: { accountId: iciciLatest.id, monthYear, dpdCode: '000', dpdDays: 0 },
    });
    await prisma.paymentHistory.upsert({
      where: { accountId_monthYear: { accountId: axisLatest.id, monthYear } },
      update: {},
      create: { accountId: axisLatest.id, monthYear, dpdCode: '000', dpdDays: 0 },
    });
    if (monthYear <= '2026-10') {
      await prisma.paymentHistory.upsert({
        where: { accountId_monthYear: { accountId: hdfcPrev.id, monthYear } },
        update: {},
        create: { accountId: hdfcPrev.id, monthYear, dpdCode: hdfcDpd.code, dpdDays: hdfcDpd.days },
      });
      await prisma.paymentHistory.upsert({
        where: { accountId_monthYear: { accountId: iciciPrev.id, monthYear } },
        update: {},
        create: { accountId: iciciPrev.id, monthYear, dpdCode: '000', dpdDays: 0 },
      });
      await prisma.paymentHistory.upsert({
        where: { accountId_monthYear: { accountId: axisPrev.id, monthYear } },
        update: {},
        create: { accountId: axisPrev.id, monthYear, dpdCode: '000', dpdDays: 0 },
      });
    }
  }

  // Credit enquiries
  const existingEnquiries = await prisma.creditEnquiry.count({ where: { reportId: latestReport.id } });
  if (existingEnquiries === 0) {
    await prisma.creditEnquiry.createMany({
      data: [
        {
          reportId: prevReport.id,
          enquirerName: 'Bajaj Finserv',
          enquiryDate: new Date('2026-09-14'),
          enquiryPurpose: 'Personal Loan',
          enquiryAmount: '200000.00',
        },
        {
          reportId: prevReport.id,
          enquirerName: 'Kotak Mahindra Bank',
          enquiryDate: new Date('2026-10-02'),
          enquiryPurpose: 'Credit Card',
          enquiryAmount: '150000.00',
        },
        {
          reportId: latestReport.id,
          enquirerName: 'Bajaj Finserv',
          enquiryDate: new Date('2026-09-14'),
          enquiryPurpose: 'Personal Loan',
          enquiryAmount: '200000.00',
        },
        {
          reportId: latestReport.id,
          enquirerName: 'Kotak Mahindra Bank',
          enquiryDate: new Date('2026-10-02'),
          enquiryPurpose: 'Credit Card',
          enquiryAmount: '150000.00',
        },
      ],
    });
  }

  // 5. Sample Payment Plan (built against Previous Report so comparison verifies actions!)
  const planId = '00000000-0000-4000-8000-000000003001';
  const plan = await prisma.paymentPlan.upsert({
    where: { id: planId },
    update: {},
    create: {
      id: planId,
      userId: demoUser.id,
      reportId: prevReport.id,
      reportingCalendarId: weeklyCalendar.id,
      name: 'November 2026 Recovery Plan (₹35,000 Budget)',
      monthlyBudget: '35000.00',
      targetUtilisationPct: '30.00',
      mandatoryTotal: '18160.00',
      surplusAfterMandatory: '16840.00',
      isBudgetSufficient: true,
      shortfallAmount: '0.00',
      totalPlannedPayment: '35000.00',
      unallocatedAmount: '0.00',
      currentCardUtilisationPct: '61.50',
      projectedCardUtilisationPct: '48.31',
      projectedTotalOutstanding: '320700.00',
      planningStartDate: new Date('2026-11-01'),
      warningsJson: [
        'HDFC Bank card (XXXX-XXXX-4521) has ₹4,500 overdue. Overdue clearance is prioritised immediately after mandatory minimums.',
      ],
      calculationSnapshotJson: {
        ruleVersion: '1.0.0',
        targetUtilisationPct: 30,
        note: 'Synthetic demo plan demonstrating deterministic 5-step allocation.',
      },
    },
  });

  const existingActions = await prisma.paymentAction.count({ where: { planId: plan.id } });
  if (existingActions === 0) {
    await prisma.paymentAction.createMany({
      data: [
        {
          planId: plan.id,
          accountId: hdfcPrev.id,
          stepCategory: PaymentStepCategory.MANDATORY_MIN_DUE,
          sequenceOrder: 1,
          recommendedAmount: '5200.00',
          actualPaidAmount: '5200.00',
          balanceBefore: '76500.00',
          remainingBalanceAfter: '71300.00',
          utilisationBeforePct: '76.50',
          expectedUtilisationAfterPct: '71.30',
          dueDate: new Date('2026-11-05'),
          suggestedPaymentDate: new Date('2026-11-02'),
          reportingReferenceDate: new Date('2026-11-09'),
          priority: PriorityLevel.CRITICAL,
          reason: 'Mandatory minimum due reserved first, ordered by earliest due date (5 Nov).',
          status: ActionCompletionStatus.COMPLETED,
          paidDate: new Date('2026-11-02'),
        },
        {
          planId: plan.id,
          accountId: axisPrev.id,
          stepCategory: PaymentStepCategory.MANDATORY_EMI,
          sequenceOrder: 2,
          recommendedAmount: '11250.00',
          actualPaidAmount: '11250.00',
          balanceBefore: '245000.00',
          remainingBalanceAfter: '233750.00',
          dueDate: new Date('2026-11-10'),
          suggestedPaymentDate: new Date('2026-11-07'),
          reportingReferenceDate: new Date('2026-11-09'),
          priority: PriorityLevel.CRITICAL,
          reason: 'Mandatory personal loan EMI reserved before surplus allocation.',
          status: ActionCompletionStatus.COMPLETED,
          paidDate: new Date('2026-11-07'),
        },
        {
          planId: plan.id,
          accountId: iciciPrev.id,
          stepCategory: PaymentStepCategory.MANDATORY_MIN_DUE,
          sequenceOrder: 3,
          recommendedAmount: '1710.00',
          actualPaidAmount: '1710.00',
          balanceBefore: '34200.00',
          remainingBalanceAfter: '32490.00',
          utilisationBeforePct: '42.75',
          expectedUtilisationAfterPct: '40.61',
          dueDate: new Date('2026-11-18'),
          suggestedPaymentDate: new Date('2026-11-15'),
          reportingReferenceDate: new Date('2026-11-16'),
          priority: PriorityLevel.CRITICAL,
          reason: 'Mandatory minimum due reserved for ICICI Bank card.',
          status: ActionCompletionStatus.COMPLETED,
          paidDate: new Date('2026-11-15'),
        },
        {
          planId: plan.id,
          accountId: hdfcPrev.id,
          stepCategory: PaymentStepCategory.OVERDUE_CLEARANCE,
          sequenceOrder: 4,
          recommendedAmount: '4500.00',
          actualPaidAmount: '4500.00',
          balanceBefore: '71300.00',
          remainingBalanceAfter: '66800.00',
          utilisationBeforePct: '71.30',
          expectedUtilisationAfterPct: '66.80',
          dueDate: new Date('2026-11-05'),
          suggestedPaymentDate: new Date('2026-11-02'),
          reportingReferenceDate: new Date('2026-11-09'),
          priority: PriorityLevel.CRITICAL,
          reason: 'Clears reported ₹4,500 overdue balance to bring account back to current status.',
          status: ActionCompletionStatus.COMPLETED,
          paidDate: new Date('2026-11-02'),
        },
        {
          planId: plan.id,
          accountId: hdfcPrev.id,
          stepCategory: PaymentStepCategory.UTILISATION_REDUCTION,
          sequenceOrder: 5,
          recommendedAmount: '12340.00',
          actualPaidAmount: '14840.00',
          balanceBefore: '66800.00',
          remainingBalanceAfter: '54460.00',
          utilisationBeforePct: '66.80',
          expectedUtilisationAfterPct: '54.46',
          dueDate: new Date('2026-11-05'),
          suggestedPaymentDate: new Date('2026-11-28'),
          reportingReferenceDate: new Date('2026-11-30'),
          priority: PriorityLevel.HIGH,
          reason: 'Highest card utilisation (76.5%) targeted toward the 30% planning guideline.',
          status: ActionCompletionStatus.COMPLETED,
          paidDate: new Date('2026-11-28'),
        },
      ],
    });
  }

  // 6. Sample Report Comparison
  const comparisonId = '00000000-0000-4000-8000-000000004001';
  const existingComparison = await prisma.reportComparison.findUnique({ where: { id: comparisonId } });
  if (!existingComparison) {
    await prisma.reportComparison.create({
      data: {
        id: comparisonId,
        userId: demoUser.id,
        previousReportId: prevReport.id,
        latestReportId: latestReport.id,
        paymentPlanId: plan.id,
        previousScore: 684,
        latestScore: 718,
        scoreDelta: 34,
        previousTotalBal: '355700.00',
        latestTotalBal: '311010.00',
        previousUtilPct: '61.50',
        latestUtilPct: '45.48',
        verifiedCount: 3,
        partialCount: 1,
        notReflectedCount: 0,
        manualReviewCount: 0,
        summaryText:
          'Synthetic verification shows HDFC overdue amount cleared (₹4,500 → ₹0), overall card utilisation fell from 61.50% to 45.48%, and Axis Bank balance dropped by ₹15,850. Note: score movement from 684 to 718 occurred alongside these changes, but ScoreSaathi does not claim direct causation.',
        changes: {
          create: [
            {
              accountMatchKey: hdfcLatest.accountMatchKey,
              matchConfidence: 'HIGH',
              changeType: 'OVERDUE_CHANGE',
              fieldName: 'overdueAmount',
              accountLabel: 'HDFC Bank • XXXX-XXXX-4521',
              previousValue: '₹4,500.00',
              latestValue: '₹0.00',
              expectedValue: '₹0.00',
              observedDelta: '-₹4,500.00',
              verificationStatus: VerificationStatus.VERIFIED,
              explanation: 'Planned overdue clearance of ₹4,500 is reflected in the latest uploaded report.',
            },
            {
              accountMatchKey: hdfcLatest.accountMatchKey,
              matchConfidence: 'HIGH',
              changeType: 'BALANCE_CHANGE',
              fieldName: 'currentBalance',
              accountLabel: 'HDFC Bank • XXXX-XXXX-4521',
              previousValue: '₹76,500.00',
              latestValue: '₹51,960.00',
              expectedValue: '₹54,460.00',
              observedDelta: '-₹24,540.00',
              verificationStatus: VerificationStatus.VERIFIED,
              explanation: 'Balance dropped below planned target by ₹2,500 (utilisation reduced from 76.50% to 51.96%).',
            },
            {
              accountMatchKey: iciciLatest.accountMatchKey,
              matchConfidence: 'HIGH',
              changeType: 'UTILISATION_CHANGE',
              fieldName: 'utilisationPct',
              accountLabel: 'ICICI Bank • XXXX-XXXX-8890',
              previousValue: '42.75%',
              latestValue: '37.38%',
              expectedValue: '40.61%',
              observedDelta: '-5.37%',
              verificationStatus: VerificationStatus.VERIFIED,
              explanation: 'Observed utilisation decrease matches/exceeds the minimum planned payment reduction.',
            },
            {
              accountMatchKey: axisLatest.accountMatchKey,
              matchConfidence: 'HIGH',
              changeType: 'BALANCE_CHANGE',
              fieldName: 'currentBalance',
              accountLabel: 'Axis Bank • PL-XXXX-3319',
              previousValue: '₹2,45,000.00',
              latestValue: '₹2,29,150.00',
              expectedValue: '₹2,33,750.00',
              observedDelta: '-₹15,850.00',
              verificationStatus: VerificationStatus.PARTIALLY_VERIFIED,
              explanation: 'Principal decreased by ₹15,850 (slightly larger than single EMI estimate; verify statement principal vs interest breakup).',
            },
          ],
        },
      },
    });
  }

  // 7. Sample Dispute
  const disputeId = '00000000-0000-4000-8000-000000005001';
  await prisma.dispute.upsert({
    where: { id: disputeId },
    update: {},
    create: {
      id: disputeId,
      userId: demoUser.id,
      accountId: hdfcLatest.id,
      reportId: latestReport.id,
      bureauName: CreditBureau.SYNTHETIC_DEMO,
      lenderName: 'HDFC Bank',
      maskedAccountNumber: 'XXXX-XXXX-4521',
      issueCategory: 'Payment History Discrepancy',
      issueSummary:
        'Synthetic demo record: September 2026 shows 30 DPD marker even though user claims payment was made within grace period. Requires checking bank statement before raising any formal dispute.',
      reportedValue: '030 DPD (Sep 2026)',
      expectedValue: '000 / STD (if confirmed by statement)',
      draftLetter:
        'To the Nodal Officer,\nHDFC Bank Ltd.\n\nSubject: Request for Verification of Reported Payment Status — Account XXXX-XXXX-4521\n\nDear Sir/Madam,\n\nUpon reviewing my credit report dated 18 Dec 2026, I noticed a 30 DPD status reported for September 2026 on my credit card ending 4521. I request your team to verify the payment posting date against my statement records and, if inaccurately reported, update the concerned credit information company.\n\nNote: This is a synthetic draft generated for demonstration. Review all facts and attach supporting payment receipts before submission.\n\nSincerely,\nAarav Kulkarni',
      status: DisputeStatus.DRAFT,
      accuracyAttestedAt: new Date('2026-12-19T09:00:00Z'),
      historyJson: [
        { date: '2026-12-19', status: 'DRAFT', note: 'Synthetic draft created for review.' },
      ],
    },
  });

  // 8. Sample Notifications
  await prisma.notification.upsert({
    where: { userId_dedupeKey: { userId: demoUser.id, dedupeKey: 'seed-welcome-demo' } },
    update: {},
    create: {
      userId: demoUser.id,
      type: NotificationType.VERIFICATION_READY,
      title: 'Verification Complete: Dec 2026 vs Oct 2026',
      message: '3 of 4 tracked account changes are marked Verified in your synthetic demo comparison. Review the Progress & Verification tab for details.',
      actionUrl: '/verification',
      dedupeKey: 'seed-welcome-demo',
    },
  });

  await prisma.notification.upsert({
    where: { userId_dedupeKey: { userId: demoUser.id, dedupeKey: 'seed-upcoming-hdfc' } },
    update: {},
    create: {
      userId: demoUser.id,
      type: NotificationType.PAYMENT_DUE,
      title: 'Upcoming Credit Card Due: HDFC Bank',
      message: 'HDFC Bank card (XXXX-XXXX-4521) has a minimum due of ₹2,600 due on 5 Jan 2027. Suggested payment window: before 2 Jan 2027.',
      actionUrl: '/calendar',
      referenceDate: new Date('2027-01-05'),
      dedupeKey: 'seed-upcoming-hdfc',
    },
  });

  await prisma.notification.upsert({
    where: { userId_dedupeKey: { userId: demoUser.id, dedupeKey: 'seed-reporting-ref' } },
    update: {},
    create: {
      userId: demoUser.id,
      type: NotificationType.REPORTING_REFERENCE,
      title: 'RBI Reporting Reference Date: 23 Dec 2026',
      message: 'Under RBI weekly incremental reporting directions (effective July 1, 2026), lenders reference the 9th, 16th, 23rd, and month-end. Individual lender update times vary.',
      actionUrl: '/calendar',
      referenceDate: new Date('2026-12-23'),
      dedupeKey: 'seed-reporting-ref',
    },
  });

  console.log(`Seed complete! Demo login: ${demoEmail} / DemoPass@123`);
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
