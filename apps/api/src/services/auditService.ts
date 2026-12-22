import { prisma } from '../config/prisma.js';
import { logger } from '../config/logger.js';

export async function recordAuditLog(params: {
  userId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.userId ?? null,
        action: params.action,
        resourceType: params.resourceType,
        resourceId: params.resourceId ?? null,
        ipAddress: params.ipAddress ?? null,
        userAgent: params.userAgent ? params.userAgent.slice(0, 255) : null,
        metadataJson: params.metadata ? (params.metadata as object) : undefined,
      },
    });
  } catch (err) {
    logger.warn('Failed to write audit log entry', {
      action: params.action,
      error: err instanceof Error ? err.message : 'Unknown error',
    });
  }
}
