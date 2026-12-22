import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/validate.js';
import { NotFoundError } from '../utils/errors.js';

export const notificationRouter = Router();
notificationRouter.use(requireAuth);

notificationRouter.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.userId! },
      orderBy: [{ isRead: 'asc' }, { createdAt: 'desc' }],
      take: 50,
    });

    res.json({
      success: true,
      data: {
        unreadCount: notifications.filter((n) => !n.isRead).length,
        items: notifications.map((n) => ({
          id: n.id,
          type: n.type,
          title: n.title,
          message: n.message,
          actionUrl: n.actionUrl,
          referenceDate: n.referenceDate?.toISOString().slice(0, 10) ?? null,
          isRead: n.isRead,
          readAt: n.readAt?.toISOString() ?? null,
          createdAt: n.createdAt.toISOString(),
        })),
      },
    });
  }),
);

notificationRouter.patch(
  '/:id/read',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const existing = await prisma.notification.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
    });
    if (!existing) throw new NotFoundError('Notification not found.');

    const updated = await prisma.notification.update({
      where: { id: existing.id },
      data: { isRead: true, readAt: new Date() },
    });

    res.json({
      success: true,
      data: { id: updated.id, isRead: updated.isRead, readAt: updated.readAt?.toISOString() ?? null },
    });
  }),
);
