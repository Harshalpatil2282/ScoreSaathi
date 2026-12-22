import { Router } from 'express';
import { ReportStatus } from '@prisma/client';
import { confirmReportSchema } from '@scoresaathi/shared';
import { prisma } from '../config/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, validateBody } from '../middleware/validate.js';
import { uploadPdfMiddleware, verifyPdfMagicBytes } from '../middleware/upload.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { buildAccountMatchKey, encryptField, sha256Hex } from '../utils/crypto.js';
import { calcUtilisationPct, decimalToNullableNumber, decimalToNumber } from '../utils/money.js';
import { storageService } from '../integrations/storage.js';
import { invokePdfParser } from '../integrations/pdfParser.js';
import { runCreditAnalysis } from '../services/analysisEngine.js';
import { recordAuditLog } from '../services/auditService.js';

export const reportRouter = Router();
reportRouter.use(requireAuth);

// Upload PDF report (stores outside PostgreSQL in private object storage)
reportRouter.post(
  '/',
  uploadPdfMiddleware,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const file = req.file;
    const manualMode = req.body?.manualMode === 'true' || req.body?.manualMode === true;

    if (!file && !manualMode) {
      throw new BadRequestError('Please upload a PDF credit report or choose manual entry.', 'MISSING_PDF');
    }

    let storageProvider = 'local_dev';
    let storageKey = `manual/${userId}/${Date.now()}.manual`;
    let fileSizeBytes = 0;
    let fileSha256 = sha256Hex(`manual-${userId}-${Date.now()}`);
    let originalFilename = 'Manual Credit Report Entry';

    if (file) {
      if (!verifyPdfMagicBytes(file.buffer)) {
        throw new BadRequestError('The uploaded file does not appear to be a valid PDF document.', 'INVALID_PDF_HEADER');
      }
      const stored = await storageService.putPrivatePdf(userId, file.buffer, file.originalname);
      storageProvider = stored.provider;
      storageKey = stored.storageKey;
      fileSizeBytes = file.size;
      fileSha256 = sha256Hex(file.buffer);
      originalFilename = file.originalname.slice(0, 255);
    }

    const report = await prisma.creditReport.create({
      data: {
        userId,
        originalFilename,
        storageProvider,
        storageKey,
        fileSizeBytes,
        fileSha256,
        status: manualMode ? ReportStatus.NEEDS_MANUAL_ENTRY : ReportStatus.UPLOADED,
        extractionMethod: manualMode ? 'manual' : null,
      },
    });

    await recordAuditLog({
      userId,
      action: 'REPORT_UPLOADED',
      resourceType: 'credit_report',
      resourceId: report.id,
      ipAddress: req.ip,
      metadata: { originalFilename, fileSizeBytes, manualMode },
    });

    res.status(201).json({
      success: true,
      data: {
        id: report.id,
        status: report.status,
        originalFilename: report.originalFilename,
        fileSizeBytes: report.fileSizeBytes,
        createdAt: report.createdAt.toISOString(),
      },
    });
  }),
);

// List user's credit reports
reportRouter.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const reports = await prisma.creditReport.findMany({
      where: { userId },
      orderBy: [{ reportDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        _count: { select: { accounts: true, enquiries: true } },
      },
    });

    res.json({
      success: true,
      data: reports.map((r) => ({
        id: r.id,
        bureauName: r.bureauName,
        reportDate: r.reportDate?.toISOString().slice(0, 10) ?? null,
        reportedScore: r.reportedScore,
        isSynthetic: r.isSynthetic,
        status: r.status,
        originalFilename: r.originalFilename,
        extractionMethod: r.extractionMethod,
        confidenceScore: decimalToNullableNumber(r.confidenceScore),
        accountCount: r._count.accounts,
        enquiryCount: r._count.enquiries,
        confirmedAt: r.confirmedAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  }),
);

// Get single report with full analysis and accounts
reportRouter.get(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const report = await prisma.creditReport.findFirst({
      where: { id: String(req.params.id), userId },
      include: {
        accounts: {
          include: { paymentHistories: { orderBy: { monthYear: 'desc' } } },
          orderBy: [{ accountStatus: 'asc' }, { currentBalance: 'desc' }],
        },
        enquiries: { orderBy: { enquiryDate: 'desc' } },
      },
    });

    if (!report) throw new NotFoundError('Credit report not found.');

    const profile = await prisma.userProfile.findUnique({ where: { userId } });
    const targetUtilPct = profile ? Number(profile.targetUtilisationPct) : 30;

    const analysis =
      report.status === ReportStatus.CONFIRMED || report.accounts.length > 0
        ? runCreditAnalysis({
            reportId: report.id,
            reportDate: (report.reportDate ?? report.createdAt).toISOString().slice(0, 10),
            bureauName: report.bureauName,
            reportedScore: report.reportedScore,
            isSynthetic: report.isSynthetic,
            targetUtilisationPct: targetUtilPct,
            accounts: report.accounts.map((a) => ({
              id: a.id,
              lenderName: a.lenderName,
              maskedAccountNumber: a.maskedAccountNumber,
              accountType: a.accountType,
              accountStatus: a.accountStatus,
              currentBalance: decimalToNumber(a.currentBalance),
              creditLimit: decimalToNullableNumber(a.creditLimit),
              overdueAmount: decimalToNumber(a.overdueAmount),
              minimumDue: decimalToNullableNumber(a.minimumDue),
              emiAmount: decimalToNullableNumber(a.emiAmount),
              daysPastDue: a.daysPastDue,
              openedDate: a.openedDate?.toISOString().slice(0, 10) ?? null,
              paymentStatusText: a.paymentStatusText,
              paymentHistories: a.paymentHistories,
            })),
            enquiries: report.enquiries.map((e) => ({
              enquiryDate: e.enquiryDate.toISOString().slice(0, 10),
              enquirerName: e.enquirerName,
              enquiryPurpose: e.enquiryPurpose,
            })),
          })
        : null;

    const signedUrl = await storageService.getSignedDownloadUrl(report.storageProvider, report.storageKey);

    res.json({
      success: true,
      data: {
        id: report.id,
        bureauName: report.bureauName,
        reportDate: report.reportDate?.toISOString().slice(0, 10) ?? null,
        reportedScore: report.reportedScore,
        isSynthetic: report.isSynthetic,
        status: report.status,
        originalFilename: report.originalFilename,
        fileSizeBytes: report.fileSizeBytes,
        extractionMethod: report.extractionMethod,
        parserUsed: report.parserUsed,
        confidenceScore: decimalToNullableNumber(report.confidenceScore),
        maskedPan: report.maskedPan,
        warnings: report.warningsJson ?? [],
        extractedDraft: report.extractedDraftJson ?? null,
        signedDownloadUrl: signedUrl,
        confirmedAt: report.confirmedAt?.toISOString() ?? null,
        createdAt: report.createdAt.toISOString(),
        accounts: report.accounts.map((a) => ({
          id: a.id,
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
        enquiries: report.enquiries.map((e) => ({
          id: e.id,
          enquirerName: e.enquirerName,
          enquiryDate: e.enquiryDate.toISOString().slice(0, 10),
          enquiryPurpose: e.enquiryPurpose,
          enquiryAmount: decimalToNullableNumber(e.enquiryAmount),
        })),
        analysis,
      },
    });
  }),
);

// Trigger FastAPI PDF extraction
reportRouter.post(
  '/:id/process',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const report = await prisma.creditReport.findFirst({
      where: { id: String(req.params.id), userId },
    });
    if (!report) throw new NotFoundError('Credit report not found.');

    if (report.extractionMethod === 'manual' || report.storageProvider === 'synthetic_seed') {
      res.json({
        success: true,
        data: {
          status: report.status,
          extractedDraft: report.extractedDraftJson,
          warnings: report.warningsJson ?? [],
        },
      });
      return;
    }

    await prisma.creditReport.update({
      where: { id: report.id },
      data: { status: ReportStatus.PROCESSING },
    });

    const buffer = await storageService.getBuffer(report.storageProvider, report.storageKey);
    const parsed = await invokePdfParser(buffer, report.originalFilename);

    const nextStatus =
      parsed.needsManualEntry || parsed.accounts.length === 0
        ? ReportStatus.NEEDS_MANUAL_ENTRY
        : ReportStatus.EXTRACTED;

    const updated = await prisma.creditReport.update({
      where: { id: report.id },
      data: {
        status: nextStatus,
        bureauName: parsed.bureauName,
        reportDate: parsed.reportDate ? new Date(`${parsed.reportDate}T00:00:00Z`) : null,
        reportedScore: parsed.reportedScore,
        isSynthetic: parsed.isSynthetic,
        extractionMethod: parsed.extractionMethod,
        parserUsed: parsed.parserUsed,
        confidenceScore: parsed.confidenceScore,
        warningsJson: parsed.warnings,
        maskedPan: parsed.maskedPan,
        encryptedPanRef: parsed.maskedPan ? encryptField(parsed.maskedPan) : null,
        extractedDraftJson: parsed as unknown as object,
      },
    });

    await recordAuditLog({
      userId,
      action: 'REPORT_PROCESSED',
      resourceType: 'credit_report',
      resourceId: report.id,
      ipAddress: req.ip,
      metadata: {
        parserUsed: parsed.parserUsed,
        accountCount: parsed.accounts.length,
        status: nextStatus,
      },
    });

    res.json({
      success: true,
      data: {
        id: updated.id,
        status: updated.status,
        extractedDraft: parsed,
      },
    });
  }),
);

// Confirm reviewed/corrected report data and persist normalized accounts & enquiries
reportRouter.patch(
  '/:id/confirm',
  validateBody(confirmReportSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const report = await prisma.creditReport.findFirst({
      where: { id: String(req.params.id), userId },
    });
    if (!report) throw new NotFoundError('Credit report not found.');

    const body = req.body;
    const reportDateObj = new Date(`${body.reportDate.slice(0, 10)}T00:00:00Z`);

    await prisma.$transaction(async (tx) => {
      // Remove prior draft accounts/enquiries if re-confirming
      await tx.creditAccount.deleteMany({ where: { reportId: report.id, userId } });
      await tx.creditEnquiry.deleteMany({ where: { reportId: report.id } });

      await tx.creditReport.update({
        where: { id: report.id },
        data: {
          bureauName: body.bureauName,
          reportDate: reportDateObj,
          reportedScore: body.reportedScore ?? null,
          isSynthetic: Boolean(body.isSynthetic),
          maskedPan: body.maskedPan ?? report.maskedPan,
          encryptedPanRef: body.maskedPan ? encryptField(body.maskedPan) : report.encryptedPanRef,
          status: ReportStatus.CONFIRMED,
          confirmedAt: new Date(),
        },
      });

      for (const acc of body.accounts) {
        const matchKey = buildAccountMatchKey(acc.lenderName, acc.maskedAccountNumber, acc.accountType);
        const utilPct =
          acc.accountType === 'CREDIT_CARD'
            ? calcUtilisationPct(acc.currentBalance, acc.creditLimit ?? null)
            : null;

        const created = await tx.creditAccount.create({
          data: {
            userId,
            reportId: report.id,
            lenderName: acc.lenderName,
            maskedAccountNumber: acc.maskedAccountNumber,
            encryptedAccountRef: encryptField(`${acc.lenderName}|${acc.maskedAccountNumber}`),
            accountMatchKey: matchKey,
            accountType: acc.accountType,
            ownershipType: acc.ownershipType,
            currentBalance: acc.currentBalance,
            creditLimit: acc.creditLimit ?? null,
            overdueAmount: acc.overdueAmount ?? 0,
            minimumDue: acc.minimumDue ?? null,
            emiAmount: acc.emiAmount ?? null,
            interestRateApr: acc.interestRateApr ?? null,
            utilisationPct: utilPct,
            dueDayOfMonth: acc.dueDayOfMonth ?? null,
            nextDueDate: acc.nextDueDate ? new Date(`${acc.nextDueDate.slice(0, 10)}T00:00:00Z`) : null,
            openedDate: acc.openedDate ? new Date(`${acc.openedDate.slice(0, 10)}T00:00:00Z`) : null,
            closedDate: acc.closedDate ? new Date(`${acc.closedDate.slice(0, 10)}T00:00:00Z`) : null,
            lastPaymentDate: acc.lastPaymentDate ? new Date(`${acc.lastPaymentDate.slice(0, 10)}T00:00:00Z`) : null,
            lastPaymentAmount: acc.lastPaymentAmount ?? null,
            accountStatus: acc.accountStatus,
            paymentStatusText: acc.paymentStatusText ?? null,
            daysPastDue: acc.daysPastDue ?? 0,
          },
        });

        if (acc.dpdHistory && acc.dpdHistory.length > 0) {
          await tx.paymentHistory.createMany({
            data: acc.dpdHistory.map((h: { month: string; dpdCode: string; dpdDays: number }) => ({
              accountId: created.id,
              monthYear: h.month,
              dpdCode: h.dpdCode,
              dpdDays: h.dpdDays,
            })),
            skipDuplicates: true,
          });
        }
      }

      if (body.enquiries.length > 0) {
        await tx.creditEnquiry.createMany({
          data: body.enquiries.map(
            (e: { enquirerName: string; enquiryDate: string; enquiryPurpose: string; enquiryAmount?: number | null }) => ({
              reportId: report.id,
              enquirerName: e.enquirerName,
              enquiryDate: new Date(`${e.enquiryDate.slice(0, 10)}T00:00:00Z`),
              enquiryPurpose: e.enquiryPurpose,
              enquiryAmount: e.enquiryAmount ?? null,
            }),
          ),
        });
      }
    });

    await recordAuditLog({
      userId,
      action: 'REPORT_CONFIRMED',
      resourceType: 'credit_report',
      resourceId: report.id,
      ipAddress: req.ip,
      metadata: { accountCount: body.accounts.length, enquiryCount: body.enquiries.length },
    });

    res.json({
      success: true,
      message: 'Credit report confirmed and saved.',
      data: { id: report.id, status: ReportStatus.CONFIRMED },
    });
  }),
);

// Delete report + underlying private PDF object
reportRouter.delete(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const report = await prisma.creditReport.findFirst({
      where: { id: String(req.params.id), userId },
    });
    if (!report) throw new NotFoundError('Credit report not found.');

    await storageService.deleteObject(report.storageProvider, report.storageKey);
    await prisma.creditReport.delete({ where: { id: report.id } });

    await recordAuditLog({
      userId,
      action: 'REPORT_DELETED',
      resourceType: 'credit_report',
      resourceId: report.id,
      ipAddress: req.ip,
    });

    res.json({ success: true, message: 'Credit report deleted.' });
  }),
);
