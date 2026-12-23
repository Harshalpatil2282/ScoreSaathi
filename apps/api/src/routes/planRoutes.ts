import { Router } from 'express';
import {
  buildPaydaySplitChecklist,
  buildPlanIcsCalendar,
  createPlanSchema,
  updatePlanActionSchema,
} from '@scoresaathi/shared';
import { prisma } from '../config/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, validateBody } from '../middleware/validate.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { decimalToNullableNumber, decimalToNumber } from '../utils/money.js';
import { generatePaymentPlan } from '../services/plannerEngine.js';
import { recordAuditLog } from '../services/auditService.js';

export const planRouter = Router();
planRouter.use(requireAuth);

planRouter.post(
  '/',
  validateBody(createPlanSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const body = req.body;

    // Resolve report (specified or latest confirmed)
    const report = body.reportId
      ? await prisma.creditReport.findFirst({
          where: { id: body.reportId, userId },
          include: { accounts: true },
        })
      : await prisma.creditReport.findFirst({
          where: { userId, status: 'CONFIRMED' },
          orderBy: [{ reportDate: 'desc' }, { createdAt: 'desc' }],
          include: { accounts: true },
        });

    if (!report) {
      throw new BadRequestError('No confirmed credit report found. Please upload and confirm a report first.', 'NO_REPORT');
    }

    const overrideMap = new Map<string, { interestRateApr?: number; minimumDue?: number; emiAmount?: number; dueDayOfMonth?: number }>();
    for (const o of body.accountOverrides ?? []) {
      overrideMap.set(o.accountId, o);
    }

    // Load active configurable RBI reporting calendar
    const calendar = await prisma.reportingCalendar.findFirst({
      where: { isActiveDefault: true },
    });
    const refDays = Array.isArray(calendar?.referenceDaysJson)
      ? (calendar!.referenceDaysJson as number[])
      : undefined;

    const plannerInputs = report.accounts.map((a) => {
      const ov = overrideMap.get(a.id);
      return {
        id: a.id,
        lenderName: a.lenderName,
        maskedAccountNumber: a.maskedAccountNumber,
        accountType: a.accountType,
        currentBalance: decimalToNumber(a.currentBalance),
        creditLimit: decimalToNullableNumber(a.creditLimit),
        overdueAmount: decimalToNumber(a.overdueAmount),
        minimumDue: ov?.minimumDue ?? decimalToNumber(a.minimumDue),
        emiAmount: ov?.emiAmount ?? decimalToNumber(a.emiAmount),
        interestRateApr: ov?.interestRateApr ?? decimalToNullableNumber(a.interestRateApr),
        dueDate: a.nextDueDate?.toISOString().slice(0, 10) ?? null,
        dueDayOfMonth: ov?.dueDayOfMonth ?? a.dueDayOfMonth,
        accountStatus: a.accountStatus,
      };
    });

    const startDate = (body.planningStartDate ?? new Date().toISOString().slice(0, 10)).slice(0, 10);
    const result = generatePaymentPlan({
      monthlyBudget: body.monthlyBudget,
      targetUtilisationPct: body.targetUtilisationPct,
      planningStartDate: startDate,
      referenceDays: refDays,
      accounts: plannerInputs,
    });

    const saved = await prisma.$transaction(async (tx) => {
      // Save user's latest monthly budget & target utilisation preference
      await tx.userProfile.upsert({
        where: { userId },
        create: { userId, monthlyBudgetInr: body.monthlyBudget, targetUtilisationPct: body.targetUtilisationPct },
        update: { monthlyBudgetInr: body.monthlyBudget, targetUtilisationPct: body.targetUtilisationPct },
      });

      const createdPlan = await tx.paymentPlan.create({
        data: {
          userId,
          reportId: report.id,
          reportingCalendarId: calendar?.id ?? null,
          name: body.name,
          monthlyBudget: result.monthlyBudget,
          targetUtilisationPct: result.targetUtilisationPct,
          mandatoryTotal: result.mandatoryTotal,
          surplusAfterMandatory: result.surplusAfterMandatory,
          isBudgetSufficient: result.isBudgetSufficient,
          shortfallAmount: result.shortfallAmount,
          totalPlannedPayment: result.totalPlannedPayment,
          unallocatedAmount: result.unallocatedAmount,
          currentCardUtilisationPct: result.currentCardUtilisationPct,
          projectedCardUtilisationPct: result.projectedCardUtilisationPct,
          projectedTotalOutstanding: result.projectedTotalOutstanding,
          warningsJson: result.warnings,
          calculationSnapshotJson: {
            ruleVersion: '1.0.0',
            disclaimers: result.disclaimers,
            reportingReferenceDates: result.reportingReferenceDates,
          },
          planningStartDate: new Date(`${startDate}T00:00:00Z`),
          actions: {
            create: result.actions.map((act) => ({
              accountId: act.accountId,
              stepCategory: act.stepCategory,
              sequenceOrder: act.sequenceOrder,
              recommendedAmount: act.recommendedAmount,
              balanceBefore: act.balanceBefore,
              remainingBalanceAfter: act.remainingBalanceAfter,
              utilisationBeforePct: act.utilisationBeforePct,
              expectedUtilisationAfterPct: act.expectedUtilisationAfterPct,
              dueDate: act.dueDate ? new Date(`${act.dueDate}T00:00:00Z`) : null,
              suggestedPaymentDate: new Date(`${act.suggestedPaymentDate}T00:00:00Z`),
              reportingReferenceDate: act.reportingReferenceDate
                ? new Date(`${act.reportingReferenceDate}T00:00:00Z`)
                : null,
              priority: act.priority,
              reason: act.reason,
            })),
          },
        },
        include: {
          actions: {
            include: { account: { select: { lenderName: true, maskedAccountNumber: true, accountType: true } } },
            orderBy: { sequenceOrder: 'asc' },
          },
        },
      });
      return createdPlan;
    });

    await recordAuditLog({
      userId,
      action: 'PLAN_GENERATED',
      resourceType: 'payment_plan',
      resourceId: saved.id,
      ipAddress: req.ip,
      metadata: {
        monthlyBudget: result.monthlyBudget,
        isBudgetSufficient: result.isBudgetSufficient,
        actionCount: result.actions.length,
      },
    });

    res.status(201).json({
      success: true,
      data: {
        id: saved.id,
        name: saved.name,
        reportId: saved.reportId,
        planningStartDate: saved.planningStartDate.toISOString().slice(0, 10),
        ...result,
        actions: saved.actions.map((a) => ({
          id: a.id,
          accountId: a.accountId,
          lenderName: a.account.lenderName,
          maskedAccountNumber: a.account.maskedAccountNumber,
          accountType: a.account.accountType,
          stepCategory: a.stepCategory,
          sequenceOrder: a.sequenceOrder,
          recommendedAmount: decimalToNumber(a.recommendedAmount),
          actualPaidAmount: decimalToNullableNumber(a.actualPaidAmount),
          balanceBefore: decimalToNumber(a.balanceBefore),
          remainingBalanceAfter: decimalToNumber(a.remainingBalanceAfter),
          utilisationBeforePct: decimalToNullableNumber(a.utilisationBeforePct),
          expectedUtilisationAfterPct: decimalToNullableNumber(a.expectedUtilisationAfterPct),
          dueDate: a.dueDate?.toISOString().slice(0, 10) ?? null,
          suggestedPaymentDate: a.suggestedPaymentDate.toISOString().slice(0, 10),
          reportingReferenceDate: a.reportingReferenceDate?.toISOString().slice(0, 10) ?? null,
          priority: a.priority,
          reason: a.reason,
          status: a.status,
          paidDate: a.paidDate?.toISOString().slice(0, 10) ?? null,
          notes: a.notes,
        })),
      },
    });
  }),
);

planRouter.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const plans = await prisma.paymentPlan.findMany({
      where: { userId: req.userId! },
      orderBy: { createdAt: 'desc' },
      include: {
        actions: { select: { status: true, recommendedAmount: true } },
      },
    });

    res.json({
      success: true,
      data: plans.map((p) => {
        const completedCount = p.actions.filter((a) => a.status === 'COMPLETED').length;
        return {
          id: p.id,
          name: p.name,
          reportId: p.reportId,
          monthlyBudget: decimalToNumber(p.monthlyBudget),
          targetUtilisationPct: decimalToNumber(p.targetUtilisationPct),
          mandatoryTotal: decimalToNumber(p.mandatoryTotal),
          isBudgetSufficient: p.isBudgetSufficient,
          shortfallAmount: decimalToNumber(p.shortfallAmount),
          totalPlannedPayment: decimalToNumber(p.totalPlannedPayment),
          currentCardUtilisationPct: decimalToNullableNumber(p.currentCardUtilisationPct),
          projectedCardUtilisationPct: decimalToNullableNumber(p.projectedCardUtilisationPct),
          planningStartDate: p.planningStartDate.toISOString().slice(0, 10),
          totalActions: p.actions.length,
          completedActions: completedCount,
          isActive: p.isActive,
          createdAt: p.createdAt.toISOString(),
        };
      }),
    });
  }),
);

planRouter.get(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const plan = await prisma.paymentPlan.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
      include: {
        reportingCalendar: true,
        actions: {
          include: { account: { select: { lenderName: true, maskedAccountNumber: true, accountType: true } } },
          orderBy: { sequenceOrder: 'asc' },
        },
      },
    });
    if (!plan) throw new NotFoundError('Payment plan not found.');

    res.json({
      success: true,
      data: {
        id: plan.id,
        name: plan.name,
        reportId: plan.reportId,
        monthlyBudget: decimalToNumber(plan.monthlyBudget),
        targetUtilisationPct: decimalToNumber(plan.targetUtilisationPct),
        mandatoryTotal: decimalToNumber(plan.mandatoryTotal),
        surplusAfterMandatory: decimalToNumber(plan.surplusAfterMandatory),
        isBudgetSufficient: plan.isBudgetSufficient,
        shortfallAmount: decimalToNumber(plan.shortfallAmount),
        totalPlannedPayment: decimalToNumber(plan.totalPlannedPayment),
        unallocatedAmount: decimalToNumber(plan.unallocatedAmount),
        currentCardUtilisationPct: decimalToNullableNumber(plan.currentCardUtilisationPct),
        projectedCardUtilisationPct: decimalToNullableNumber(plan.projectedCardUtilisationPct),
        projectedTotalOutstanding: decimalToNumber(plan.projectedTotalOutstanding),
        warnings: plan.warningsJson ?? [],
        snapshot: plan.calculationSnapshotJson ?? null,
        reportingCalendar: plan.reportingCalendar
          ? {
              name: plan.reportingCalendar.name,
              circularRef: plan.reportingCalendar.circularRef,
              referenceDays: plan.reportingCalendar.referenceDaysJson,
              notes: plan.reportingCalendar.notes,
            }
          : null,
        planningStartDate: plan.planningStartDate.toISOString().slice(0, 10),
        createdAt: plan.createdAt.toISOString(),
        actions: plan.actions.map((a) => ({
          id: a.id,
          accountId: a.accountId,
          lenderName: a.account.lenderName,
          maskedAccountNumber: a.account.maskedAccountNumber,
          accountType: a.account.accountType,
          stepCategory: a.stepCategory,
          sequenceOrder: a.sequenceOrder,
          recommendedAmount: decimalToNumber(a.recommendedAmount),
          actualPaidAmount: decimalToNullableNumber(a.actualPaidAmount),
          balanceBefore: decimalToNumber(a.balanceBefore),
          remainingBalanceAfter: decimalToNumber(a.remainingBalanceAfter),
          utilisationBeforePct: decimalToNullableNumber(a.utilisationBeforePct),
          expectedUtilisationAfterPct: decimalToNullableNumber(a.expectedUtilisationAfterPct),
          dueDate: a.dueDate?.toISOString().slice(0, 10) ?? null,
          suggestedPaymentDate: a.suggestedPaymentDate.toISOString().slice(0, 10),
          reportingReferenceDate: a.reportingReferenceDate?.toISOString().slice(0, 10) ?? null,
          priority: a.priority,
          reason: a.reason,
          status: a.status,
          paidDate: a.paidDate?.toISOString().slice(0, 10) ?? null,
          notes: a.notes,
        })),
      },
    });
  }),
);

// GET /api/plans/:id/payday-split?salaryDay=1 — Deterministic Payday Split Checklist
planRouter.get(
  '/:id/payday-split',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const [plan, profile] = await Promise.all([
      prisma.paymentPlan.findFirst({
        where: { id: String(req.params.id), userId },
        include: {
          actions: {
            include: { account: { select: { lenderName: true, maskedAccountNumber: true, accountType: true } } },
            orderBy: { sequenceOrder: 'asc' },
          },
        },
      }),
      prisma.userProfile.findUnique({ where: { userId }, select: { salaryDayOfMonth: true } }),
    ]);

    if (!plan) throw new NotFoundError('Payment plan not found.');

    const salaryDayQuery =
      typeof req.query.salaryDay === 'string' && req.query.salaryDay.trim() !== ''
        ? Number(req.query.salaryDay)
        : undefined;
    const salaryDayOfMonth =
      salaryDayQuery !== undefined && Number.isFinite(salaryDayQuery) && salaryDayQuery >= 1 && salaryDayQuery <= 31
        ? Math.round(salaryDayQuery)
        : (profile?.salaryDayOfMonth ?? 1);

    const asOfQuery =
      typeof req.query.asOfDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.asOfDate)
        ? req.query.asOfDate
        : undefined;

    const split = buildPaydaySplitChecklist({
      planName: plan.name,
      monthlyBudget: decimalToNumber(plan.monthlyBudget),
      mandatoryTotal: decimalToNumber(plan.mandatoryTotal),
      isBudgetSufficient: plan.isBudgetSufficient,
      shortfallAmount: decimalToNumber(plan.shortfallAmount),
      salaryDayOfMonth,
      asOfDate: asOfQuery,
      actions: plan.actions.map((a) => ({
        id: a.id,
        accountId: a.accountId,
        lenderName: a.account.lenderName,
        maskedAccountNumber: a.account.maskedAccountNumber,
        accountType: a.account.accountType,
        stepCategory: a.stepCategory,
        recommendedAmount: decimalToNumber(a.recommendedAmount),
        actualPaidAmount: decimalToNullableNumber(a.actualPaidAmount),
        dueDate: a.dueDate?.toISOString().slice(0, 10) ?? null,
        suggestedPaymentDate: a.suggestedPaymentDate.toISOString().slice(0, 10),
        priority: a.priority,
        status: a.status,
      })),
    });

    res.json({
      success: true,
      data: {
        planId: plan.id,
        planName: plan.name,
        savedSalaryDay: profile?.salaryDayOfMonth ?? null,
        ...split,
      },
    });
  }),
);

// GET /api/plans/:id/calendar.ics — Download RFC 5545 .ics calendar for Google/Apple/Outlook
planRouter.get(
  '/:id/calendar.ics',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const [plan, profile] = await Promise.all([
      prisma.paymentPlan.findFirst({
        where: { id: String(req.params.id), userId },
        include: {
          actions: {
            include: { account: { select: { lenderName: true, maskedAccountNumber: true } } },
            orderBy: { sequenceOrder: 'asc' },
          },
        },
      }),
      prisma.userProfile.findUnique({ where: { userId }, select: { reminderDaysBefore: true } }),
    ]);

    if (!plan) throw new NotFoundError('Payment plan not found.');

    const parseBool = (val: unknown, fallback: boolean): boolean => {
      if (val === 'false' || val === '0') return false;
      if (val === 'true' || val === '1') return true;
      return fallback;
    };

    const reminderParam =
      typeof req.query.reminderDaysBefore === 'string' ? Number(req.query.reminderDaysBefore) : undefined;
    const reminderDaysBefore =
      reminderParam !== undefined && Number.isFinite(reminderParam)
        ? reminderParam
        : (profile?.reminderDaysBefore ?? 3);

    const snapshot = plan.calculationSnapshotJson as { reportingReferenceDates?: string[] } | null;
    const reportingReferenceDates = Array.isArray(snapshot?.reportingReferenceDates)
      ? snapshot!.reportingReferenceDates
      : [];

    const { ics } = buildPlanIcsCalendar({
      planId: plan.id,
      planName: plan.name,
      actions: plan.actions.map((a) => ({
        id: a.id,
        lenderName: a.account.lenderName,
        maskedAccountNumber: a.account.maskedAccountNumber,
        stepCategory: a.stepCategory,
        recommendedAmount: decimalToNumber(a.recommendedAmount),
        dueDate: a.dueDate?.toISOString().slice(0, 10) ?? null,
        suggestedPaymentDate: a.suggestedPaymentDate.toISOString().slice(0, 10),
        reportingReferenceDate: a.reportingReferenceDate?.toISOString().slice(0, 10) ?? null,
        status: a.status,
      })),
      reportingReferenceDates,
      includeSuggested: parseBool(req.query.includeSuggested, true),
      includeDueDates: parseBool(req.query.includeDueDates, true),
      includeReportingDates: parseBool(req.query.includeReportingDates, true),
      includeCompleted: parseBool(req.query.includeCompleted, false),
      includeVerifyReminder: parseBool(req.query.includeVerifyReminder, true),
      reminderDaysBefore,
      baseDate: plan.planningStartDate.toISOString().slice(0, 10),
    });

    const slug = plan.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'payment-plan';

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="scoresaathi-${slug}.ics"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(ics);
  }),
);

planRouter.patch(
  '/:id/actions/:actionId',
  validateBody(updatePlanActionSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const plan = await prisma.paymentPlan.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
      select: { id: true },
    });
    if (!plan) throw new NotFoundError('Payment plan not found.');

    const action = await prisma.paymentAction.findFirst({
      where: { id: String(req.params.actionId), planId: plan.id },
    });
    if (!action) throw new NotFoundError('Payment action not found.');

    const body = req.body;
    const updated = await prisma.paymentAction.update({
      where: { id: action.id },
      data: {
        status: body.status,
        actualPaidAmount:
          body.actualPaidAmount !== undefined
            ? body.actualPaidAmount
            : body.status === 'COMPLETED'
              ? action.recommendedAmount
              : undefined,
        paidDate:
          body.paidDate !== undefined
            ? body.paidDate
              ? new Date(`${body.paidDate.slice(0, 10)}T00:00:00Z`)
              : null
            : body.status === 'COMPLETED'
              ? new Date()
              : undefined,
        notes: body.notes !== undefined ? body.notes : undefined,
      },
    });

    res.json({
      success: true,
      message: 'Payment action updated.',
      data: {
        id: updated.id,
        status: updated.status,
        actualPaidAmount: decimalToNullableNumber(updated.actualPaidAmount),
        paidDate: updated.paidDate?.toISOString().slice(0, 10) ?? null,
        notes: updated.notes,
      },
    });
  }),
);
