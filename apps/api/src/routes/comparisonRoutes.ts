import { Router } from 'express';
import { compareReportsSchema } from '@scoresaathi/shared';
import { prisma } from '../config/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, validateBody } from '../middleware/validate.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { decimalToNullableNumber, decimalToNumber } from '../utils/money.js';
import { compareCreditReports } from '../services/comparisonEngine.js';
import { recordAuditLog } from '../services/auditService.js';

export const comparisonRouter = Router();
comparisonRouter.use(requireAuth);

// POST /api/reports/compare (mounted separately at /api/reports/compare and /api/comparisons)
export async function handleCompareReports(req: AuthenticatedRequest, res: import('express').Response) {
  const userId = req.userId!;
  const { previousReportId, latestReportId, paymentPlanId } = req.body;

  if (previousReportId === latestReportId) {
    throw new BadRequestError('Please select two different reports to compare.', 'SAME_REPORT');
  }

  const [prev, latest] = await Promise.all([
    prisma.creditReport.findFirst({
      where: { id: previousReportId, userId },
      include: { accounts: true, enquiries: true },
    }),
    prisma.creditReport.findFirst({
      where: { id: latestReportId, userId },
      include: { accounts: true, enquiries: true },
    }),
  ]);

  if (!prev || !latest) {
    throw new NotFoundError('One or both selected credit reports were not found.');
  }

  const plan = paymentPlanId
    ? await prisma.paymentPlan.findFirst({
        where: { id: paymentPlanId, userId },
        include: { actions: { include: { account: { select: { accountMatchKey: true } } } } },
      })
    : await prisma.paymentPlan.findFirst({
        where: { userId, reportId: prev.id },
        orderBy: { createdAt: 'desc' },
        include: { actions: { include: { account: { select: { accountMatchKey: true } } } } },
      });

  const output = compareCreditReports({
    previousScore: prev.reportedScore,
    latestScore: latest.reportedScore,
    previousAccounts: prev.accounts.map((a) => ({
      id: a.id,
      lenderName: a.lenderName,
      maskedAccountNumber: a.maskedAccountNumber,
      accountMatchKey: a.accountMatchKey,
      accountType: a.accountType,
      accountStatus: a.accountStatus,
      currentBalance: decimalToNumber(a.currentBalance),
      creditLimit: decimalToNullableNumber(a.creditLimit),
      overdueAmount: decimalToNumber(a.overdueAmount),
      daysPastDue: a.daysPastDue,
    })),
    latestAccounts: latest.accounts.map((a) => ({
      id: a.id,
      lenderName: a.lenderName,
      maskedAccountNumber: a.maskedAccountNumber,
      accountMatchKey: a.accountMatchKey,
      accountType: a.accountType,
      accountStatus: a.accountStatus,
      currentBalance: decimalToNumber(a.currentBalance),
      creditLimit: decimalToNullableNumber(a.creditLimit),
      overdueAmount: decimalToNumber(a.overdueAmount),
      daysPastDue: a.daysPastDue,
    })),
    previousEnquiries: prev.enquiries.map((e) => ({
      enquirerName: e.enquirerName,
      enquiryDate: e.enquiryDate.toISOString().slice(0, 10),
      enquiryPurpose: e.enquiryPurpose,
    })),
    latestEnquiries: latest.enquiries.map((e) => ({
      enquirerName: e.enquirerName,
      enquiryDate: e.enquiryDate.toISOString().slice(0, 10),
      enquiryPurpose: e.enquiryPurpose,
    })),
    latestReportIncomplete: latest.status === 'NEEDS_MANUAL_ENTRY' || latest.accounts.length === 0,
    plannedActions: plan?.actions.map((act) => ({
      accountId: act.accountId,
      accountMatchKey: act.account.accountMatchKey,
      recommendedAmount: decimalToNumber(act.recommendedAmount),
      actualPaidAmount: decimalToNullableNumber(act.actualPaidAmount),
      expectedBalanceAfter: decimalToNumber(act.remainingBalanceAfter),
      stepCategory: act.stepCategory,
      status: act.status,
    })),
  });

  const saved = await prisma.reportComparison.create({
    data: {
      userId,
      previousReportId: prev.id,
      latestReportId: latest.id,
      paymentPlanId: plan?.id ?? null,
      previousScore: output.previousScore,
      latestScore: output.latestScore,
      scoreDelta: output.scoreDelta,
      previousTotalBal: output.previousTotalBal,
      latestTotalBal: output.latestTotalBal,
      previousUtilPct: output.previousUtilPct,
      latestUtilPct: output.latestUtilPct,
      verifiedCount: output.verifiedCount,
      partialCount: output.partialCount,
      notReflectedCount: output.notReflectedCount,
      manualReviewCount: output.manualReviewCount,
      summaryText: output.summaryText,
      changes: {
        create: output.changes.map((c) => ({
          accountMatchKey: c.accountMatchKey,
          matchConfidence: c.matchConfidence,
          changeType: c.changeType,
          fieldName: c.fieldName,
          accountLabel: c.accountLabel,
          previousValue: c.previousValue,
          latestValue: c.latestValue,
          expectedValue: c.expectedValue,
          observedDelta: c.observedDelta,
          verificationStatus: c.verificationStatus,
          explanation: c.explanation,
        })),
      },
    },
    include: {
      changes: true,
      previousReport: { select: { reportDate: true, bureauName: true, isSynthetic: true } },
      latestReport: { select: { reportDate: true, bureauName: true, isSynthetic: true } },
    },
  });

  await recordAuditLog({
    userId,
    action: 'REPORT_COMPARED',
    resourceType: 'report_comparison',
    resourceId: saved.id,
    ipAddress: req.ip,
    metadata: { verifiedCount: output.verifiedCount, manualReviewCount: output.manualReviewCount },
  });

  res.status(201).json({
    success: true,
    data: {
      id: saved.id,
      previousReportId: saved.previousReportId,
      latestReportId: saved.latestReportId,
      paymentPlanId: saved.paymentPlanId,
      previousReportDate: saved.previousReport.reportDate?.toISOString().slice(0, 10) ?? null,
      latestReportDate: saved.latestReport.reportDate?.toISOString().slice(0, 10) ?? null,
      isSynthetic: saved.previousReport.isSynthetic || saved.latestReport.isSynthetic,
      ...output,
      createdAt: saved.createdAt.toISOString(),
    },
  });
}

export const compareReportActionRouter = Router();
compareReportActionRouter.use(requireAuth);
compareReportActionRouter.post('/', validateBody(compareReportsSchema), asyncHandler(handleCompareReports));

comparisonRouter.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const comparisons = await prisma.reportComparison.findMany({
      where: { userId: req.userId! },
      orderBy: { createdAt: 'desc' },
      include: {
        previousReport: { select: { reportDate: true, bureauName: true, isSynthetic: true, originalFilename: true } },
        latestReport: { select: { reportDate: true, bureauName: true, isSynthetic: true, originalFilename: true } },
      },
    });

    res.json({
      success: true,
      data: comparisons.map((c) => ({
        id: c.id,
        previousReportId: c.previousReportId,
        latestReportId: c.latestReportId,
        previousReportDate: c.previousReport.reportDate?.toISOString().slice(0, 10) ?? null,
        latestReportDate: c.latestReport.reportDate?.toISOString().slice(0, 10) ?? null,
        isSynthetic: c.previousReport.isSynthetic || c.latestReport.isSynthetic,
        previousScore: c.previousScore,
        latestScore: c.latestScore,
        scoreDelta: c.scoreDelta,
        previousTotalBal: decimalToNumber(c.previousTotalBal),
        latestTotalBal: decimalToNumber(c.latestTotalBal),
        previousUtilPct: decimalToNullableNumber(c.previousUtilPct),
        latestUtilPct: decimalToNullableNumber(c.latestUtilPct),
        verifiedCount: c.verifiedCount,
        partialCount: c.partialCount,
        notReflectedCount: c.notReflectedCount,
        manualReviewCount: c.manualReviewCount,
        summaryText: c.summaryText,
        createdAt: c.createdAt.toISOString(),
      })),
    });
  }),
);

comparisonRouter.get(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const c = await prisma.reportComparison.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
      include: {
        changes: { orderBy: { createdAt: 'asc' } },
        previousReport: { select: { reportDate: true, bureauName: true, isSynthetic: true } },
        latestReport: { select: { reportDate: true, bureauName: true, isSynthetic: true } },
      },
    });
    if (!c) throw new NotFoundError('Report comparison not found.');

    res.json({
      success: true,
      data: {
        id: c.id,
        previousReportId: c.previousReportId,
        latestReportId: c.latestReportId,
        paymentPlanId: c.paymentPlanId,
        previousReportDate: c.previousReport.reportDate?.toISOString().slice(0, 10) ?? null,
        latestReportDate: c.latestReport.reportDate?.toISOString().slice(0, 10) ?? null,
        isSynthetic: c.previousReport.isSynthetic || c.latestReport.isSynthetic,
        previousScore: c.previousScore,
        latestScore: c.latestScore,
        scoreDelta: c.scoreDelta,
        previousTotalBal: decimalToNumber(c.previousTotalBal),
        latestTotalBal: decimalToNumber(c.latestTotalBal),
        previousUtilPct: decimalToNullableNumber(c.previousUtilPct),
        latestUtilPct: decimalToNullableNumber(c.latestUtilPct),
        verifiedCount: c.verifiedCount,
        partialCount: c.partialCount,
        notReflectedCount: c.notReflectedCount,
        manualReviewCount: c.manualReviewCount,
        summaryText: c.summaryText,
        createdAt: c.createdAt.toISOString(),
        changes: c.changes,
      },
    });
  }),
);
