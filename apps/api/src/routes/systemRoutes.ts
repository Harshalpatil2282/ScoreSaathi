import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { geminiService } from '../integrations/gemini.js';
import { env } from '../config/env.js';

export const systemRouter = Router();

systemRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'scoresaathi-api',
    timestamp: new Date().toISOString(),
    environment: env.NODE_ENV,
  });
});

systemRouter.get('/ready', async (_req, res) => {
  let dbHealthy = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbHealthy = true;
  } catch {
    dbHealthy = false;
  }

  res.status(dbHealthy ? 200 : 503).json({
    status: dbHealthy ? 'ready' : 'degraded',
    database: dbHealthy ? 'connected' : 'unreachable',
    aiConfigured: geminiService.isConfigured(),
    parserUrlConfigured: Boolean(env.PDF_PARSER_URL),
    timestamp: new Date().toISOString(),
  });
});
