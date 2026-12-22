import { NotificationType, ActionCompletionStatus } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { logger } from '../config/logger.js';

/**
 * Generates idempotent in-app reminders for upcoming planned payments and due dates.
 * Designed so email/SMS/WhatsApp providers can plug into this exact event feed later.
 */
export async function generateUpcomingReminders(): Promise<number> {
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const horizon = new Date(today);
  horizon.setUTCDate(horizon.getUTCDate() + 7);

  let createdCount = 0;

  try {
    const pendingActions = await prisma.paymentAction.findMany({
      where: {
        status: ActionCompletionStatus.PENDING,
        suggestedPaymentDate: {
          gte: new Date(`${todayIso}T00:00:00Z`),
          lte: horizon,
        },
        plan: {
          isActive: true,
        },
      },
      include: {
        plan: { select: { userId: true } },
        account: { select: { lenderName: true, maskedAccountNumber: true } },
      },
      take: 200,
    });

    for (const action of pendingActions) {
      const refDateStr = action.suggestedPaymentDate.toISOString().slice(0, 10);
      const dedupeKey = `pay-action-${action.id}-${refDateStr}`;

      const exists = await prisma.notification.findUnique({
        where: {
          userId_dedupeKey: {
            userId: action.plan.userId,
            dedupeKey,
          },
        },
      });
      if (exists) continue;

      await prisma.notification.create({
        data: {
          userId: action.plan.userId,
          type:
            action.stepCategory === 'OVERDUE_CLEARANCE'
              ? NotificationType.OVERDUE_ALERT
              : NotificationType.RECOMMENDED_PAYMENT,
          title: `Upcoming Payment: ${action.account.lenderName}`,
          message: `Planned ₹${Number(action.recommendedAmount).toLocaleString('en-IN')} payment for ${action.account.lenderName} (${action.account.maskedAccountNumber}) is suggested on ${refDateStr}.`,
          actionUrl: '/calendar',
          referenceDate: action.suggestedPaymentDate,
          dedupeKey,
        },
      });
      createdCount += 1;
    }
  } catch (err) {
    logger.warn('Reminder scheduler skipped run (database may not be reachable yet)', {
      error: err instanceof Error ? err.message : 'Unknown error',
    });
  }

  return createdCount;
}

let schedulerTimer: NodeJS.Timeout | null = null;

export function startReminderScheduler(intervalMs = 60 * 60 * 1000): void {
  if (schedulerTimer) return;
  schedulerTimer = setInterval(() => {
    void generateUpcomingReminders();
  }, intervalMs);
  schedulerTimer.unref();
  logger.info('In-app payment reminder scheduler started', { intervalMs });
}
