import { Router } from 'express';
import { createDisputeSchema, updateDisputeSchema } from '@scoresaathi/shared';
import { prisma } from '../config/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, validateBody } from '../middleware/validate.js';
import { NotFoundError } from '../utils/errors.js';
import { computeDisputeEligibility } from '../services/disputeService.js';
import { recordAuditLog } from '../services/auditService.js';

export const disputeRouter = Router();
disputeRouter.use(requireAuth);

function serializeDispute(d: {
  id: string;
  accountId: string | null;
  reportId: string | null;
  bureauName: string;
  lenderName: string;
  maskedAccountNumber: string | null;
  issueCategory: string;
  issueSummary: string;
  reportedValue: string | null;
  expectedValue: string | null;
  draftLetter: string | null;
  status: string;
  submittedTo: string | null;
  complaintReferenceNumber: string | null;
  submittedDate: Date | null;
  resolutionDate: Date | null;
  resolutionNotes: string | null;
  historyJson: unknown;
  createdAt: Date;
  updatedAt: Date;
}) {
  const submittedIso = d.submittedDate?.toISOString().slice(0, 10) ?? null;
  const resolvedIso = d.resolutionDate?.toISOString().slice(0, 10) ?? null;
  return {
    id: d.id,
    accountId: d.accountId,
    reportId: d.reportId,
    bureauName: d.bureauName,
    lenderName: d.lenderName,
    maskedAccountNumber: d.maskedAccountNumber,
    issueCategory: d.issueCategory,
    issueSummary: d.issueSummary,
    reportedValue: d.reportedValue,
    expectedValue: d.expectedValue,
    draftLetter: d.draftLetter,
    status: d.status,
    submittedTo: d.submittedTo,
    complaintReferenceNumber: d.complaintReferenceNumber,
    submittedDate: submittedIso,
    resolutionDate: resolvedIso,
    resolutionNotes: d.resolutionNotes,
    history: Array.isArray(d.historyJson) ? d.historyJson : [],
    eligibility: computeDisputeEligibility(submittedIso, resolvedIso),
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

disputeRouter.post(
  '/',
  validateBody(createDisputeSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const body = req.body;

    // Verify ownership of optional linked account/report
    if (body.accountId) {
      const acc = await prisma.creditAccount.findFirst({ where: { id: body.accountId, userId }, select: { id: true } });
      if (!acc) throw new NotFoundError('Referenced credit account not found.');
    }
    if (body.reportId) {
      const rep = await prisma.creditReport.findFirst({ where: { id: body.reportId, userId }, select: { id: true } });
      if (!rep) throw new NotFoundError('Referenced credit report not found.');
    }

    const now = new Date();
    const dispute = await prisma.dispute.create({
      data: {
        userId,
        accountId: body.accountId ?? null,
        reportId: body.reportId ?? null,
        bureauName: body.bureauName,
        lenderName: body.lenderName,
        maskedAccountNumber: body.maskedAccountNumber ?? null,
        issueCategory: body.issueCategory,
        issueSummary: body.issueSummary,
        reportedValue: body.reportedValue ?? null,
        expectedValue: body.expectedValue ?? null,
        draftLetter: body.draftLetter ?? null,
        status: 'DRAFT',
        accuracyAttestedAt: now,
        historyJson: [
          {
            date: now.toISOString().slice(0, 10),
            status: 'DRAFT',
            note: 'Dispute draft created after user accuracy attestation.',
          },
        ],
      },
    });

    await recordAuditLog({
      userId,
      action: 'DISPUTE_CREATED',
      resourceType: 'dispute',
      resourceId: dispute.id,
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, data: serializeDispute(dispute) });
  }),
);

disputeRouter.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const disputes = await prisma.dispute.findMany({
      where: { userId: req.userId! },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: disputes.map(serializeDispute) });
  }),
);

disputeRouter.get(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const dispute = await prisma.dispute.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
    });
    if (!dispute) throw new NotFoundError('Dispute record not found.');
    res.json({ success: true, data: serializeDispute(dispute) });
  }),
);

disputeRouter.patch(
  '/:id',
  validateBody(updateDisputeSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const existing = await prisma.dispute.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
    });
    if (!existing) throw new NotFoundError('Dispute record not found.');

    const body = req.body;
    const prevHistory = Array.isArray(existing.historyJson)
      ? [...(existing.historyJson as Array<Record<string, string>>)]
      : [];

    if (body.status && body.status !== existing.status) {
      prevHistory.push({
        date: new Date().toISOString().slice(0, 10),
        status: body.status,
        note: body.resolutionNotes || `Status updated from ${existing.status} to ${body.status}.`,
      });
    }

    const updated = await prisma.dispute.update({
      where: { id: existing.id },
      data: {
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.draftLetter !== undefined ? { draftLetter: body.draftLetter } : {}),
        ...(body.complaintReferenceNumber !== undefined
          ? { complaintReferenceNumber: body.complaintReferenceNumber }
          : {}),
        ...(body.submittedTo !== undefined ? { submittedTo: body.submittedTo } : {}),
        ...(body.submittedDate !== undefined
          ? { submittedDate: body.submittedDate ? new Date(`${body.submittedDate.slice(0, 10)}T00:00:00Z`) : null }
          : {}),
        ...(body.resolutionDate !== undefined
          ? { resolutionDate: body.resolutionDate ? new Date(`${body.resolutionDate.slice(0, 10)}T00:00:00Z`) : null }
          : {}),
        ...(body.resolutionNotes !== undefined ? { resolutionNotes: body.resolutionNotes } : {}),
        historyJson: prevHistory,
      },
    });

    await recordAuditLog({
      userId: req.userId!,
      action: 'DISPUTE_UPDATED',
      resourceType: 'dispute',
      resourceId: updated.id,
      ipAddress: req.ip,
      metadata: { status: updated.status },
    });

    res.json({ success: true, data: serializeDispute(updated) });
  }),
);
