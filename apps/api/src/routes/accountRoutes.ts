import { Router } from 'express';
import {
  computePortfolioSafeToSpend,
  evaluatePurchase,
  updateAccountSchema,
} from '@scoresaathi/shared';
import { prisma } from '../config/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, validateBody } from '../middleware/validate.js';
import { NotFoundError } from '../utils/errors.js';
import { calcUtilisationPct, decimalToNullableNumber, decimalToNumber } from '../utils/money.js';

export const accountRouter = Router();
accountRouter.use(requireAuth);

accountRouter.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const reportIdQuery = typeof req.query.reportId === 'string' ? req.query.reportId : undefined;

    let targetReportId = reportIdQuery;
    if (!targetReportId) {
      const latest = await prisma.creditReport.findFirst({
        where: { userId, status: 'CONFIRMED' },
        orderBy: [{ reportDate: 'desc' }, { createdAt: 'desc' }],
        select: { id: true },
      });
      targetReportId = latest?.id;
    }

    if (!targetReportId) {
      res.json({ success: true, data: [] });
      return;
    }

    const accounts = await prisma.creditAccount.findMany({
      where: { userId, reportId: targetReportId },
      include: { paymentHistories: { orderBy: { monthYear: 'desc' } } },
      orderBy: [{ accountStatus: 'asc' }, { currentBalance: 'desc' }],
    });

    res.json({
      success: true,
      data: accounts.map((a) => ({
        id: a.id,
        reportId: a.reportId,
        lenderName: a.lenderName,
        maskedAccountNumber: a.maskedAccountNumber,
        accountType: a.accountType,
        ownershipType: a.ownershipType,
        currentBalance: decimalToNumber(a.currentBalance),
        creditLimit: decimalToNullableNumber(a.creditLimit),
        overdueAmount: decimalToNumber(a.overdueAmount),
        minimumDue: decimalToNullableNumber(a.minimumDue),
        emiAmount: decimalToNullableNumber(a.emiAmount),
        interestRateApr: decimalToNullableNumber(a.interestRateApr),
        utilisationPct: decimalToNullableNumber(a.utilisationPct),
        dueDayOfMonth: a.dueDayOfMonth,
        nextDueDate: a.nextDueDate?.toISOString().slice(0, 10) ?? null,
        openedDate: a.openedDate?.toISOString().slice(0, 10) ?? null,
        closedDate: a.closedDate?.toISOString().slice(0, 10) ?? null,
        lastPaymentDate: a.lastPaymentDate?.toISOString().slice(0, 10) ?? null,
        lastPaymentAmount: decimalToNullableNumber(a.lastPaymentAmount),
        accountStatus: a.accountStatus,
        paymentStatusText: a.paymentStatusText,
        daysPastDue: a.daysPastDue,
        userNotes: a.userNotes,
        paymentHistories: a.paymentHistories,
      })),
    });
  }),
);

// GET /api/accounts/card-advisor?amount=15000&targetPct=30
// MUST be declared before /:id so Express never matches "card-advisor" as an account UUID.
accountRouter.get(
  '/card-advisor',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const [profile, latestReport] = await Promise.all([
      prisma.userProfile.findUnique({ where: { userId } }),
      prisma.creditReport.findFirst({
        where: { userId, status: 'CONFIRMED' },
        orderBy: [{ reportDate: 'desc' }, { createdAt: 'desc' }],
        include: { accounts: { orderBy: [{ accountStatus: 'asc' }, { currentBalance: 'desc' }] } },
      }),
    ]);

    const queryTarget =
      typeof req.query.targetPct === 'string' && req.query.targetPct.trim() !== ''
        ? Number(req.query.targetPct)
        : undefined;
    const defaultTarget = profile ? Number(profile.targetUtilisationPct) : 30;
    const targetUtilisationPct =
      queryTarget !== undefined && Number.isFinite(queryTarget) ? queryTarget : defaultTarget;

    const advisorInputs = (latestReport?.accounts ?? []).map((a) => ({
      id: a.id,
      lenderName: a.lenderName,
      maskedAccountNumber: a.maskedAccountNumber,
      accountType: a.accountType,
      accountStatus: a.accountStatus,
      currentBalance: decimalToNumber(a.currentBalance),
      creditLimit: decimalToNullableNumber(a.creditLimit),
      overdueAmount: decimalToNumber(a.overdueAmount),
      daysPastDue: a.daysPastDue,
      interestRateApr: decimalToNullableNumber(a.interestRateApr),
      dueDayOfMonth: a.dueDayOfMonth,
    }));

    const portfolio = computePortfolioSafeToSpend(advisorInputs, targetUtilisationPct);
    const amountRaw =
      typeof req.query.amount === 'string' && req.query.amount.trim() !== ''
        ? Number(req.query.amount)
        : undefined;
    const purchaseEvaluation =
      amountRaw !== undefined ? evaluatePurchase(advisorInputs, amountRaw, targetUtilisationPct) : null;

    res.json({
      success: true,
      data: {
        reportId: latestReport?.id ?? null,
        reportDate: latestReport?.reportDate?.toISOString().slice(0, 10) ?? null,
        isSynthetic: latestReport?.isSynthetic ?? false,
        portfolio,
        purchaseEvaluation,
      },
    });
  }),
);

accountRouter.get(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const account = await prisma.creditAccount.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
      include: {
        paymentHistories: { orderBy: { monthYear: 'desc' } },
        report: { select: { id: true, reportDate: true, bureauName: true, isSynthetic: true } },
        disputes: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!account) throw new NotFoundError('Account not found.');

    res.json({
      success: true,
      data: {
        id: account.id,
        reportId: account.reportId,
        reportDate: account.report.reportDate?.toISOString().slice(0, 10) ?? null,
        bureauName: account.report.bureauName,
        isSynthetic: account.report.isSynthetic,
        lenderName: account.lenderName,
        maskedAccountNumber: account.maskedAccountNumber,
        accountType: account.accountType,
        ownershipType: account.ownershipType,
        currentBalance: decimalToNumber(account.currentBalance),
        creditLimit: decimalToNullableNumber(account.creditLimit),
        overdueAmount: decimalToNumber(account.overdueAmount),
        minimumDue: decimalToNullableNumber(account.minimumDue),
        emiAmount: decimalToNullableNumber(account.emiAmount),
        interestRateApr: decimalToNullableNumber(account.interestRateApr),
        utilisationPct: decimalToNullableNumber(account.utilisationPct),
        dueDayOfMonth: account.dueDayOfMonth,
        nextDueDate: account.nextDueDate?.toISOString().slice(0, 10) ?? null,
        openedDate: account.openedDate?.toISOString().slice(0, 10) ?? null,
        closedDate: account.closedDate?.toISOString().slice(0, 10) ?? null,
        lastPaymentDate: account.lastPaymentDate?.toISOString().slice(0, 10) ?? null,
        lastPaymentAmount: decimalToNullableNumber(account.lastPaymentAmount),
        accountStatus: account.accountStatus,
        paymentStatusText: account.paymentStatusText,
        daysPastDue: account.daysPastDue,
        userNotes: account.userNotes,
        paymentHistories: account.paymentHistories,
        disputes: account.disputes.map((d) => ({
          id: d.id,
          issueCategory: d.issueCategory,
          status: d.status,
          createdAt: d.createdAt.toISOString(),
        })),
      },
    });
  }),
);

accountRouter.patch(
  '/:id',
  validateBody(updateAccountSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const existing = await prisma.creditAccount.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
    });
    if (!existing) throw new NotFoundError('Account not found.');

    const body = req.body;
    const newLimit = body.creditLimit !== undefined ? body.creditLimit : decimalToNullableNumber(existing.creditLimit);
    const utilPct =
      existing.accountType === 'CREDIT_CARD'
        ? calcUtilisationPct(decimalToNumber(existing.currentBalance), newLimit)
        : null;

    const updated = await prisma.creditAccount.update({
      where: { id: existing.id },
      data: {
        ...(body.minimumDue !== undefined ? { minimumDue: body.minimumDue } : {}),
        ...(body.emiAmount !== undefined ? { emiAmount: body.emiAmount } : {}),
        ...(body.interestRateApr !== undefined ? { interestRateApr: body.interestRateApr } : {}),
        ...(body.dueDayOfMonth !== undefined ? { dueDayOfMonth: body.dueDayOfMonth } : {}),
        ...(body.nextDueDate !== undefined
          ? { nextDueDate: body.nextDueDate ? new Date(`${body.nextDueDate.slice(0, 10)}T00:00:00Z`) : null }
          : {}),
        ...(body.creditLimit !== undefined ? { creditLimit: body.creditLimit, utilisationPct: utilPct } : {}),
        ...(body.userNotes !== undefined ? { userNotes: body.userNotes } : {}),
      },
    });

    res.json({
      success: true,
      message: 'Account details updated.',
      data: {
        id: updated.id,
        creditLimit: decimalToNullableNumber(updated.creditLimit),
        utilisationPct: decimalToNullableNumber(updated.utilisationPct),
        minimumDue: decimalToNullableNumber(updated.minimumDue),
        emiAmount: decimalToNullableNumber(updated.emiAmount),
        interestRateApr: decimalToNullableNumber(updated.interestRateApr),
        dueDayOfMonth: updated.dueDayOfMonth,
        nextDueDate: updated.nextDueDate?.toISOString().slice(0, 10) ?? null,
        userNotes: updated.userNotes,
      },
    });
  }),
);
