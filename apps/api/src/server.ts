import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma } from './config/prisma.js';
import { startReminderScheduler } from './jobs/reminderScheduler.js';

const app = createApp();

// Always bind to 0.0.0.0 and platform-provided PORT (required by Render)
const server = app.listen(env.PORT, '0.0.0.0', () => {
  logger.info('ScoreSaathi API server started', {
    port: env.PORT,
    env: env.NODE_ENV,
    host: '0.0.0.0',
  });
  if (env.REMINDER_CRON_ENABLED) {
    startReminderScheduler();
  }
});

async function shutdown(signal: string) {
  logger.info('Graceful shutdown initiated', { signal });
  server.close(async () => {
    await prisma.$disconnect().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
