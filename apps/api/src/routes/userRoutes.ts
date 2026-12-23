import { Router } from 'express';
import { updateProfileSchema } from '@scoresaathi/shared';
import { prisma } from '../config/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, validateBody } from '../middleware/validate.js';
import { NotFoundError } from '../utils/errors.js';
import { encryptField } from '../utils/crypto.js';
import { storageService } from '../integrations/storage.js';
import { recordAuditLog } from '../services/auditService.js';

export const userRouter = Router();
userRouter.use(requireAuth);

userRouter.get(
  '/me',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      include: {
        profile: true,
        consents: { orderBy: { consentType: 'asc' } },
      },
    });
    if (!user) throw new NotFoundError('User not found');

    res.json({
      success: true,
      data: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        preferredLanguage: user.preferredLanguage,
        isDemoAccount: user.isDemoAccount,
        emailVerified: user.emailVerified,
        createdAt: user.createdAt.toISOString(),
        profile: {
          phone: user.profile?.phone ?? null,
          city: user.profile?.city ?? null,
          state: user.profile?.state ?? null,
          panLastFour: user.profile?.panLastFour ?? null,
          monthlyIncomeInr: user.profile?.monthlyIncomeInr ? Number(user.profile.monthlyIncomeInr) : null,
          monthlyBudgetInr: user.profile?.monthlyBudgetInr ? Number(user.profile.monthlyBudgetInr) : null,
          targetUtilisationPct: user.profile ? Number(user.profile.targetUtilisationPct) : 30,
          reminderDaysBefore: user.profile?.reminderDaysBefore ?? 3,
          salaryDayOfMonth: user.profile?.salaryDayOfMonth ?? null,
        },
        consents: user.consents.map((c) => ({
          consentType: c.consentType,
          version: c.version,
          granted: c.granted,
          grantedAt: c.grantedAt?.toISOString() ?? null,
          revokedAt: c.revokedAt?.toISOString() ?? null,
        })),
      },
    });
  }),
);

userRouter.patch(
  '/me',
  validateBody(updateProfileSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const body = req.body;

    await prisma.$transaction(async (tx) => {
      if (body.fullName !== undefined || body.preferredLanguage !== undefined) {
        await tx.user.update({
          where: { id: userId },
          data: {
            ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
            ...(body.preferredLanguage !== undefined ? { preferredLanguage: body.preferredLanguage } : {}),
          },
        });
      }

      const profileData: Record<string, unknown> = {};
      if (body.phone !== undefined) profileData.phone = body.phone;
      if (body.city !== undefined) profileData.city = body.city;
      if (body.state !== undefined) profileData.state = body.state;
      if (body.monthlyIncomeInr !== undefined) profileData.monthlyIncomeInr = body.monthlyIncomeInr;
      if (body.monthlyBudgetInr !== undefined) profileData.monthlyBudgetInr = body.monthlyBudgetInr;
      if (body.targetUtilisationPct !== undefined) profileData.targetUtilisationPct = body.targetUtilisationPct;
      if (body.reminderDaysBefore !== undefined) profileData.reminderDaysBefore = body.reminderDaysBefore;
      if (body.salaryDayOfMonth !== undefined) profileData.salaryDayOfMonth = body.salaryDayOfMonth;
      if (body.panLastFour !== undefined) {
        profileData.panLastFour = body.panLastFour;
        profileData.encryptedPan = body.panLastFour ? encryptField(`XXXXXX${body.panLastFour}`) : null;
      }

      if (Object.keys(profileData).length > 0) {
        await tx.userProfile.upsert({
          where: { userId },
          create: { userId, ...profileData },
          update: profileData,
        });
      }

      if (body.consents && Array.isArray(body.consents)) {
        const now = new Date();
        for (const item of body.consents) {
          await tx.consent.upsert({
            where: { userId_consentType: { userId, consentType: item.consentType } },
            create: {
              userId,
              consentType: item.consentType,
              granted: item.granted,
              grantedAt: item.granted ? now : null,
              revokedAt: item.granted ? null : now,
              ipAddress: req.ip ?? null,
              userAgent: req.headers['user-agent']?.slice(0, 255) ?? null,
            },
            update: {
              granted: item.granted,
              grantedAt: item.granted ? now : undefined,
              revokedAt: item.granted ? null : now,
              ipAddress: req.ip ?? null,
              userAgent: req.headers['user-agent']?.slice(0, 255) ?? null,
            },
          });
        }
      }
    });

    await recordAuditLog({
      userId,
      action: 'USER_PROFILE_UPDATED',
      resourceType: 'user',
      resourceId: userId,
      ipAddress: req.ip,
    });

    const updated = await prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true, consents: { orderBy: { consentType: 'asc' } } },
    });

    res.json({
      success: true,
      message: 'Profile and preferences updated.',
      data: updated
        ? {
            id: updated.id,
            email: updated.email,
            fullName: updated.fullName,
            preferredLanguage: updated.preferredLanguage,
            profile: {
              phone: updated.profile?.phone ?? null,
              city: updated.profile?.city ?? null,
              state: updated.profile?.state ?? null,
              panLastFour: updated.profile?.panLastFour ?? null,
              monthlyIncomeInr: updated.profile?.monthlyIncomeInr ? Number(updated.profile.monthlyIncomeInr) : null,
              monthlyBudgetInr: updated.profile?.monthlyBudgetInr ? Number(updated.profile.monthlyBudgetInr) : null,
              targetUtilisationPct: updated.profile ? Number(updated.profile.targetUtilisationPct) : 30,
              reminderDaysBefore: updated.profile?.reminderDaysBefore ?? 3,
              salaryDayOfMonth: updated.profile?.salaryDayOfMonth ?? null,
            },
            consents: updated.consents.map((c) => ({
              consentType: c.consentType,
              granted: c.granted,
              grantedAt: c.grantedAt?.toISOString() ?? null,
              revokedAt: c.revokedAt?.toISOString() ?? null,
            })),
          }
        : null,
    });
  }),
);

userRouter.delete(
  '/me',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;

    // Delete stored PDFs from private object storage first
    const reports = await prisma.creditReport.findMany({
      where: { userId },
      select: { storageProvider: true, storageKey: true },
    });
    for (const r of reports) {
      await storageService.deleteObject(r.storageProvider, r.storageKey);
    }

    await recordAuditLog({
      userId: null,
      action: 'USER_ACCOUNT_DELETED',
      resourceType: 'user',
      resourceId: userId,
      ipAddress: req.ip,
    });

    await prisma.user.delete({ where: { id: userId } });

    res.clearCookie('ss_refresh_token', { path: '/' });
    res.clearCookie('ss_access_token', { path: '/' });
    res.json({ success: true, message: 'Your account and associated data have been permanently deleted.' });
  }),
);
