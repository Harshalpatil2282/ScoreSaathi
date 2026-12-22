import { Router, type CookieOptions, type Response } from 'express';
import bcrypt from 'bcryptjs';
import { ConsentType } from '@prisma/client';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '@scoresaathi/shared';
import { prisma } from '../config/prisma.js';
import { env, isProduction } from '../config/env.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { asyncHandler, validateBody } from '../middleware/validate.js';
import { BadRequestError, ConflictError, UnauthorizedError } from '../utils/errors.js';
import { generateOpaqueToken, sha256Hex } from '../utils/crypto.js';
import { signAccessToken } from '../utils/jwt.js';
import { recordAuditLog } from '../services/auditService.js';

export const authRouter = Router();

const REFRESH_COOKIE_NAME = 'ss_refresh_token';
const ACCESS_COOKIE_NAME = 'ss_access_token';

function getCookieOptions(maxAgeMs: number): CookieOptions {
  return {
    httpOnly: true,
    secure: isProduction || env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    domain: env.COOKIE_DOMAIN || undefined,
    maxAge: maxAgeMs,
    path: '/',
  };
}

async function issueAuthSession(res: Response, user: { id: string; email: string }, reqMeta: { ip?: string; ua?: string }) {
  const accessToken = signAccessToken(user.id, user.email);
  const rawRefresh = generateOpaqueToken(48);
  const tokenHash = sha256Hex(rawRefresh);
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

  await prisma.refreshSession.create({
    data: {
      userId: user.id,
      tokenHash,
      ipAddress: reqMeta.ip ?? null,
      userAgent: reqMeta.ua ? reqMeta.ua.slice(0, 255) : null,
      expiresAt,
    },
  });

  res.cookie(REFRESH_COOKIE_NAME, rawRefresh, getCookieOptions(env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000));
  res.cookie(ACCESS_COOKIE_NAME, accessToken, getCookieOptions(15 * 60 * 1000));
  return accessToken;
}

authRouter.post(
  '/register',
  authLimiter,
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { fullName, email, password, preferredLanguage, acceptPrivacyConsent, acceptAiConsent } = req.body;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictError('An account with this email already exists.', 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
    const now = new Date();

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email,
          passwordHash,
          fullName,
          preferredLanguage,
          profile: {
            create: {
              targetUtilisationPct: 30,
              reminderDaysBefore: 3,
            },
          },
          consents: {
            createMany: {
              data: [
                {
                  consentType: ConsentType.DATA_PROCESSING,
                  granted: acceptPrivacyConsent,
                  grantedAt: now,
                  ipAddress: req.ip ?? null,
                  userAgent: req.headers['user-agent']?.slice(0, 255) ?? null,
                },
                {
                  consentType: ConsentType.PDF_STORAGE,
                  granted: acceptPrivacyConsent,
                  grantedAt: now,
                  ipAddress: req.ip ?? null,
                  userAgent: req.headers['user-agent']?.slice(0, 255) ?? null,
                },
                {
                  consentType: ConsentType.AI_ANALYSIS,
                  granted: Boolean(acceptAiConsent),
                  grantedAt: acceptAiConsent ? now : null,
                  ipAddress: req.ip ?? null,
                  userAgent: req.headers['user-agent']?.slice(0, 255) ?? null,
                },
                {
                  consentType: ConsentType.REMINDERS,
                  granted: true,
                  grantedAt: now,
                  ipAddress: req.ip ?? null,
                  userAgent: req.headers['user-agent']?.slice(0, 255) ?? null,
                },
              ],
            },
          },
        },
        include: { profile: true },
      });
      return created;
    });

    const accessToken = await issueAuthSession(res, user, {
      ip: req.ip,
      ua: req.headers['user-agent'],
    });

    await recordAuditLog({
      userId: user.id,
      action: 'AUTH_REGISTER',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json({
      success: true,
      data: {
        accessToken,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          preferredLanguage: user.preferredLanguage,
          monthlyIncomeInr: null,
          monthlyBudgetInr: null,
          targetUtilisationPct: 30,
          emailVerified: user.emailVerified,
          createdAt: user.createdAt.toISOString(),
        },
      },
    });
  }),
);

authRouter.post(
  '/login',
  authLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({
      where: { email },
      include: { profile: true },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedError('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      throw new UnauthorizedError('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const accessToken = await issueAuthSession(res, user, {
      ip: req.ip,
      ua: req.headers['user-agent'],
    });

    await recordAuditLog({
      userId: user.id,
      action: 'AUTH_LOGIN',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      data: {
        accessToken,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          preferredLanguage: user.preferredLanguage,
          monthlyIncomeInr: user.profile?.monthlyIncomeInr ? Number(user.profile.monthlyIncomeInr) : null,
          monthlyBudgetInr: user.profile?.monthlyBudgetInr ? Number(user.profile.monthlyBudgetInr) : null,
          targetUtilisationPct: user.profile ? Number(user.profile.targetUtilisationPct) : 30,
          emailVerified: user.emailVerified,
          createdAt: user.createdAt.toISOString(),
        },
      },
    });
  }),
);

authRouter.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (!rawRefresh) {
      throw new UnauthorizedError('Refresh session missing.', 'MISSING_REFRESH');
    }

    const tokenHash = sha256Hex(rawRefresh);
    const session = await prisma.refreshSession.findUnique({
      where: { tokenHash },
      include: { user: { include: { profile: true } } },
    });

    if (!session || session.revokedAt || session.expiresAt < new Date() || !session.user.isActive) {
      res.clearCookie(REFRESH_COOKIE_NAME, { path: '/' });
      res.clearCookie(ACCESS_COOKIE_NAME, { path: '/' });
      throw new UnauthorizedError('Refresh session expired or revoked.', 'INVALID_REFRESH');
    }

    // Rotate refresh token
    await prisma.refreshSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    const accessToken = await issueAuthSession(res, session.user, {
      ip: req.ip,
      ua: req.headers['user-agent'],
    });

    res.json({
      success: true,
      data: {
        accessToken,
        user: {
          id: session.user.id,
          email: session.user.email,
          fullName: session.user.fullName,
          preferredLanguage: session.user.preferredLanguage,
          monthlyIncomeInr: session.user.profile?.monthlyIncomeInr
            ? Number(session.user.profile.monthlyIncomeInr)
            : null,
          monthlyBudgetInr: session.user.profile?.monthlyBudgetInr
            ? Number(session.user.profile.monthlyBudgetInr)
            : null,
          targetUtilisationPct: session.user.profile ? Number(session.user.profile.targetUtilisationPct) : 30,
          emailVerified: session.user.emailVerified,
          createdAt: session.user.createdAt.toISOString(),
        },
      },
    });
  }),
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (rawRefresh) {
      const tokenHash = sha256Hex(rawRefresh);
      await prisma.refreshSession.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/' });
    res.clearCookie(ACCESS_COOKIE_NAME, { path: '/' });

    res.json({ success: true, message: 'Logged out successfully.' });
  }),
);

authRouter.post(
  '/forgot-password',
  authLimiter,
  validateBody(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    const { email } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });

    let devResetToken: string | undefined;
    if (user && user.isActive) {
      const rawToken = generateOpaqueToken(32);
      const tokenHash = sha256Hex(rawToken);
      const expiresAt = new Date(Date.now() + env.PASSWORD_RESET_EXPIRES_MINUTES * 60 * 1000);

      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      await recordAuditLog({
        userId: user.id,
        action: 'AUTH_PASSWORD_RESET_REQUEST',
        resourceType: 'user',
        resourceId: user.id,
        ipAddress: req.ip,
      });

      if (!isProduction && env.EXPOSE_DEV_RESET_TOKEN) {
        devResetToken = rawToken;
      }
    }

    // Always return identical message to prevent email enumeration
    res.json({
      success: true,
      message: 'If an account matches that email, password reset instructions have been prepared.',
      data: devResetToken ? { devResetToken, note: 'Shown only in non-production mode without SMTP configured.' } : {},
    });
  }),
);

authRouter.post(
  '/reset-password',
  authLimiter,
  validateBody(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const { token, newPassword } = req.body;
    const tokenHash = sha256Hex(token);

    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestError('Reset token is invalid or has expired.', 'INVALID_RESET_TOKEN');
    }

    const passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      });
      await tx.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      });
      // Revoke all existing sessions on password reset
      await tx.refreshSession.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    await recordAuditLog({
      userId: record.userId,
      action: 'AUTH_PASSWORD_RESET_COMPLETE',
      resourceType: 'user',
      resourceId: record.userId,
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: 'Password updated successfully. Please sign in with your new password.',
    });
  }),
);
